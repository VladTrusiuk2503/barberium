import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { checkTimeSlotAvailability } from "../../../api/bookingApi";
import styles from "./RescheduleModal.module.css";
import Button from "../../common/Button/Button";
import { formatDurationMinutes } from "../../../utils/durationFormat";
import {
  type Booking,
  type BookingCreateUpdatePayload,
  type MasterListModel,
  BookingStatus,
  type Holiday,
  type DaySchedule,
} from "../../types";
import { fetchMasterList } from "../../../api/masterApi";
import { updateBooking } from "../../../api/bookingApi";
import { LocationTime } from "../../../utils/locationTime";

interface RescheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  onSave?: (updatedBooking: Booking) => void;
  onBookingUpdated?: (updatedBooking: Booking) => void;
  holidays?: Holiday[];
  locationId?: string;
  locationTime?: LocationTime;
  schedule?: DaySchedule[];
}

const isWithinWorkingHours = (
  date: Date,
  schedule: DaySchedule[],
  locationTime?: LocationTime
): boolean => {
  if (!locationTime || !schedule || schedule.length === 0) return true;
  
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[date.getDay()];
  
  const daySchedule = schedule.find(s => s.day === dayName);
  
  if (!daySchedule || !daySchedule.isWorking) {
    return false;
  }
  
  const timeInMinutes = locationTime.getHours(date) * 60 + locationTime.getMinutes(date);
  
  return daySchedule.slots.some(slot => {
    const [startHour, startMinute] = slot.startTime.split(':').map(Number);
    const [endHour, endMinute] = slot.endTime.split(':').map(Number);
    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    
    return timeInMinutes >= startMinutes && timeInMinutes < endMinutes;
  });
};

const formatDateTimeLocal = (dateString: string): string => {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const canRescheduleBooking = (status: BookingStatus): boolean => {
  return status === BookingStatus.Pending || status === BookingStatus.Confirmed;
};

const calculateTotalDuration = (services: any[] = []): number => {
  if (!services || services.length === 0) {
    return 0;
  }

  return services.reduce((sum, service) => {
    let duration = 0;

    if (
      service.durationMinutes !== undefined &&
      service.durationMinutes !== null
    ) {
      duration = Number(service.durationMinutes);
    } else if (service.duration !== undefined && service.duration !== null) {
      duration = Number(service.duration);
    } else if (service.service?.durationMinutes !== undefined) {
      duration = Number(service.service.durationMinutes);
    } else if (service.service?.duration !== undefined) {
      duration = Number(service.service.duration);
    }

    return sum + (isNaN(duration) ? 0 : duration);
  }, 0);
};

const isHolidayForMaster = (
  date: Date,
  masterId: number,
  holidays: Holiday[],
  locationId: string,
  locationTime?: LocationTime
): boolean => {
  if (!locationTime) {
    const dateString = date.toISOString().split("T")[0];
    return holidays.some(
      (h) =>
        h.date === dateString &&
        (h.masterId === null || h.masterId === masterId) &&
        h.locationId === locationId,
    );
  }
  
  const dateString = locationTime.getDateString(date);
  return holidays.some(
    (h) =>
      h.date === dateString &&
      (h.masterId === null || h.masterId === masterId) &&
      h.locationId === locationId,
  );
};

const RescheduleModal: React.FC<RescheduleModalProps> = ({
  isOpen,
  onClose,
  booking,
  onSave,
  onBookingUpdated,
  holidays = [],
  locationId: propLocationId,
  locationTime,
  schedule = [],
}) => {
  const [masters, setMasters] = useState<MasterListModel[]>([]);
  const [formData, setFormData] = useState({
    masterId: booking.masterId,
    startTime: formatDateTimeLocal(booking.startTime),
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [holidayError, setHolidayError] = useState("");
  const [workingHoursError, setWorkingHoursError] = useState("");

  const lastCheckRef = useRef<string>("");
  const checkTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const locationId = propLocationId ?? booking.locationId;

  const totalServicesDuration = useMemo(() => {
    return calculateTotalDuration(booking.services);
  }, [booking.services]);

  const totalDurationWithBuffer = useMemo(() => {
    return totalServicesDuration + 10;
  }, [totalServicesDuration]);

  const calculateEndTime = useCallback(
    (startTime: Date): Date => {
      return new Date(startTime.getTime() + totalDurationWithBuffer * 60000);
    },
    [totalDurationWithBuffer],
  );

  const isCurrentTimeSlot = useMemo(() => {
    if (!formData.startTime || !formData.masterId) return false;
    
    const startDate = new Date(formData.startTime);
    const endDate = calculateEndTime(startDate);
    const currentStartTime = new Date(booking.startTime);
    const currentEndTime = new Date(booking.endTime);
    
    return startDate.getTime() === currentStartTime.getTime() &&
           endDate.getTime() === currentEndTime.getTime() &&
           formData.masterId === booking.masterId;
  }, [formData.startTime, formData.masterId, booking.startTime, booking.endTime, booking.masterId, calculateEndTime]);

  const checkWorkingHours = useCallback((startTime: string, masterId: number) => {
    if (!startTime || !masterId || !locationTime) {
      return true;
    }
    
    const selectedDate = new Date(startTime);
    const isWorking = isWithinWorkingHours(selectedDate, schedule, locationTime);
    
    if (!isWorking) {
      setWorkingHoursError("Selected time is outside working hours. Please choose another time.");
      setIsAvailable(false);
      return false;
    } else {
      setWorkingHoursError("");
      return true;
    }
  }, [locationTime, schedule]);

  const checkHoliday = useCallback(
    (startTime: string, masterId: number, locTime?: LocationTime) => {
      if (!startTime || !masterId) {
        return true;
      }

      const selectedDate = new Date(startTime);
      const isHoliday = isHolidayForMaster(
        selectedDate,
        masterId,
        holidays,
        locationId,
        locTime || locationTime
      );
      
      if (isHoliday) {
        setHolidayError(
          "This master is on holiday on the selected date. Please choose another date or master.",
        );
        setIsAvailable(false);
        return false;
      } else {
        setHolidayError("");
        return true;
      }
    },
    [holidays, locationId, locationTime]
  );

  const checkAvailability = useCallback(async () => {
    const { startTime, masterId } = formData;
    
    if (!startTime || !masterId) {
        setIsAvailable(null);
        return;
    }

    if (isCurrentTimeSlot) {
        setIsAvailable(null);
        return;
    }

    const checkKey = `${masterId}-${startTime}`;
    if (lastCheckRef.current === checkKey) {
        return;
    }
    lastCheckRef.current = checkKey;

    if (!checkWorkingHours(startTime, masterId)) {
        return;
    }

    if (!checkHoliday(startTime, masterId, locationTime)) {
        return;
    }

    setIsCheckingAvailability(true);
    try {
        const startDate = new Date(startTime);
        const endDate = calculateEndTime(startDate);
        
        const available = await checkTimeSlotAvailability(
            masterId,
            startDate.toISOString(),
            endDate.toISOString(),
            locationId,
            booking.id
        );
        
        setIsAvailable(available);
    } catch (error) {
        console.error('Error checking availability:', error);
        setIsAvailable(false);
    } finally {
        setIsCheckingAvailability(false);
    }
  }, [formData.startTime, formData.masterId, locationId, booking.id, calculateEndTime, checkHoliday, checkWorkingHours, isCurrentTimeSlot, locationTime]);

  useEffect(() => {
    if (checkTimeoutRef.current) {
      clearTimeout(checkTimeoutRef.current);
    }

    checkTimeoutRef.current = setTimeout(() => {
      if (formData.startTime && formData.masterId) {
        checkWorkingHours(formData.startTime, formData.masterId);
        checkHoliday(formData.startTime, formData.masterId, locationTime);
        checkAvailability();
      } else {
        setIsAvailable(null);
        setHolidayError("");
        setWorkingHoursError("");
      }
    }, 800);

    return () => {
      if (checkTimeoutRef.current) {
        clearTimeout(checkTimeoutRef.current);
      }
    };
  }, [formData.startTime, formData.masterId, checkAvailability, checkHoliday, checkWorkingHours, locationTime]);

  useEffect(() => {
    if (isOpen) {
      if (!canRescheduleBooking(booking.status)) {
        setStatusError(
          `Cannot reschedule booking with status: ${booking.status}. Allowed statuses: Pending, Confirmed`,
        );
      } else {
        setStatusError("");
      }
      setIsAvailable(null);
      setHolidayError("");
      setWorkingHoursError("");
      setError("");
      lastCheckRef.current = "";
    }
  }, [isOpen, booking.status]);

  useEffect(() => {
    const loadMasters = async () => {
      try {
        const mastersData = await fetchMasterList();
        setMasters(mastersData);
      } catch (err) {
        console.error("Failed to load masters:", err);
      }
    };

    if (isOpen) {
      loadMasters();
      setFormData({
        masterId: booking.masterId,
        startTime: formatDateTimeLocal(booking.startTime),
      });
    }
  }, [isOpen, booking.masterId, booking.startTime]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "masterId" ? Number(value) : value,
    }));
    setIsAvailable(null);
    setHolidayError("");
    setWorkingHoursError("");
    setError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canRescheduleBooking(booking.status)) {
      setError(`Cannot reschedule booking with status: ${booking.status}`);
      return;
    }

    if (isCheckingAvailability) {
      setError("Please wait, checking availability...");
      return;
    }

    if (!isCurrentTimeSlot && isAvailable !== true) {
      setError("Please select an available time slot");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const startTime = new Date(formData.startTime);

      if (!isWithinWorkingHours(startTime, schedule, locationTime)) {
        setError("Selected time is outside working hours.");
        setIsLoading(false);
        return;
      }

      if (isHolidayForMaster(startTime, Number(formData.masterId), holidays, locationId, locationTime)) {
        setError("Cannot reschedule to a holiday date. Please choose another date.");
        setIsLoading(false);
        return;
      }

      const endTime = calculateEndTime(startTime);

      let isTimeSlotAvailable = true;
      if (!isCurrentTimeSlot) {
        isTimeSlotAvailable = await checkTimeSlotAvailability(
          Number(formData.masterId),
          startTime.toISOString(),
          endTime.toISOString(),
          locationId,
          booking.id,
        );
      }

      if (!isTimeSlotAvailable) {
        setError("This time slot is no longer available. Please choose another time.");
        setIsLoading(false);
        return;
      }

      const payload: BookingCreateUpdatePayload = {
        masterId: Number(formData.masterId),
        locationId: locationId,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        totalPrice: booking.totalPrice,
        serviceIds: booking.services?.map((s) => s.id) || [],
        clientId: booking.clientId,
        customerName: booking.customerName || "",
        customerPhone: booking.customerPhone || "",
        promoCode: booking.promoCode,
      };

      const updatedBooking = await updateBooking(booking.id, payload);

      if (onSave) {
        onSave(updatedBooking);
      }
      
      if (onBookingUpdated) {
        onBookingUpdated(updatedBooking);
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reschedule booking");
      console.error("Reschedule error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const showCheckingIndicator =
    isCheckingAvailability && formData.startTime && formData.masterId && !isCurrentTimeSlot;

  if (!isOpen) return null;

  return (
    <div className={styles.modal} onClick={onClose}>
      <div className={styles.modal__content} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modal__scrollContent}>
          <h2 className={styles.modal__header}>
            Reschedule booking
            {totalServicesDuration === 0 && (
              <span className={styles.modal__warningBadge}>⚠️ No duration</span>
            )}
          </h2>
          <button
            type="button"
            className={styles.modal__close}
            onClick={onClose}
            aria-label="Close"
          >
            &times;
          </button>

          <form onSubmit={handleSubmit} className={styles.modal__form}>
            {statusError && (
              <div className={styles.modal__error} role="alert">
                ⚠️ {statusError}
              </div>
            )}

            {error && (
              <div className={styles.modal__error} role="alert">
                {error}
              </div>
            )}

            {holidayError && (
              <div className={styles.modal__error} role="alert">
                🎉 {holidayError}
              </div>
            )}

            {workingHoursError && (
              <div className={styles.modal__error} role="alert">
                ⏰ {workingHoursError}
              </div>
            )}

            <div className={styles.modal__formGroup}>
              <label htmlFor="startTime" className={styles.modal__label}>
                New date and time
                <span className={styles.modal__required}>*</span>
              </label>
              <input
                type="datetime-local"
                id="startTime"
                name="startTime"
                value={formData.startTime}
                onChange={handleChange}
                className={styles.modal__input}
                required
                min={new Date().toISOString().slice(0, 16)}
                disabled={!!statusError}
              />
            </div>

            {showCheckingIndicator && (
              <div className={styles.modal__availabilityChecking}>
                Checking availability...
              </div>
            )}

            {!showCheckingIndicator && isCurrentTimeSlot && (
              <div className={styles.modal__availabilityCurrent}>
                📌 This is your current booking time slot
              </div>
            )}

            {!showCheckingIndicator && !isCurrentTimeSlot && isAvailable === false && !holidayError && !workingHoursError && formData.startTime && formData.masterId && (
              <div className={styles.modal__availabilityError}>
                ⚠️ This time slot is already booked. Please choose another time.
              </div>
            )}

            {!showCheckingIndicator && !isCurrentTimeSlot && isAvailable === true && formData.startTime && formData.masterId && !holidayError && !workingHoursError && (
              <div className={styles.modal__availabilitySuccess}>
                ✓ This time slot is available
              </div>
            )}

            <div className={styles.modal__currentInfo}>
              <h3 className={styles.modal__subHeader}>Current booking details</h3>

              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Client</span>
                <span className={styles.modal__infoValue}>
                  {booking.customerName || "Not specified"}
                </span>
              </div>

              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Phone</span>
                <span className={styles.modal__infoValue}>
                  {booking.customerPhone || "Not specified"}
                </span>
              </div>

              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Date</span>
                <span className={styles.modal__infoValue}>
                  {new Date(booking.startTime).toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </div>

              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Time</span>
                <span className={styles.modal__infoValue}>
                  {new Date(booking.startTime).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}{" "}
                  -{" "}
                  {new Date(booking.endTime).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                  })}
                </span>
              </div>

              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Barber</span>
                <span className={styles.modal__infoValue}>
                  {booking.master?.name || "Not specified"}
                </span>
              </div>

              {booking.services && booking.services.length > 0 && (
                <div className={styles.modal__servicesDetails}>
                  <strong>Services breakdown:</strong>
                  {booking.services.map((service, index) => (
                    <div key={service.id} className={styles.modal__serviceDetail}>
                      <span>{index + 1}. {service.name}</span>
                      <span>{formatDurationMinutes(service.durationMinutes || 0)}</span>
                    </div>
                  ))}
                </div>
              )}
              
              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Total duration</span>
                <span className={`${styles.modal__infoValue} ${styles.totalDuration}`}>
                  {formatDurationMinutes(totalDurationWithBuffer)}
                </span>
              </div>
<div className={styles.modal__durationNote}>
  <span className={styles.modal__durationNoteText}>
    Includes buffer time
  </span>
</div>
              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Total price</span>
                <span className={styles.modal__infoValue}>
                  {booking.totalPrice} USD
                </span>
              </div>
            </div>

            {totalServicesDuration === 0 && (
              <div className={styles.modal__warning}>
                ⚠️ Warning: Services have no duration. End time will be set to start time + 10 min buffer.
              </div>
            )}

            <div className={styles.modal__actions}>
              <Button
                type="button"
                variant="secondary"
                onClick={onClose}
                disabled={isLoading}
                className={styles.modal__actionButton}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={
                  isLoading ||
                  !formData.startTime ||
                  !formData.masterId ||
                  !!statusError ||
                  isCheckingAvailability ||
                  (!isCurrentTimeSlot && isAvailable === false) ||
                  !!holidayError ||
                  !!workingHoursError
                }
                isLoading={isLoading}
                className={styles.modal__actionButton}
              >
                {isLoading ? "Rescheduling..." : "Reschedule booking"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default RescheduleModal;