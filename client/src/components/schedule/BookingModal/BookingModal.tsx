import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  IoClose,
  IoCalendarOutline,
  IoDocumentTextOutline,
  IoCheckmark,
  IoTimeOutline
} from 'react-icons/io5';
import styles from './BookingModal.module.css';
import Button from '../../common/Button/Button';
import type { Master, Service, Booking, BookingCreateUpdatePayload, Holiday, DaySchedule } from '../../types';
import { calculateFinalPrice, fetchAvailableBarbers } from '../../../api/bookingPageApi';
import type { MasterWithPrices } from '../../types';
import { LocationTime } from '../../../utils/locationTime';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../../config/apiBaseUrl';
import { formatDurationMinutes } from '../../../utils/durationFormat';
import { formatPromoCodeInput } from '../../../utils/promoCode';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: BookingCreateUpdatePayload, bookingId?: string) => void;
  masters: Master[];
  services: Service[];
  initialBooking: Booking | null;
  locationId: string;
  selectedTime?: Date | null;
  holidays?: Holiday[];
  currentDate?: Date;
  locationTime?: LocationTime;
  schedule?: DaySchedule[];
}

interface PriceDetails {
  totalPrice: number;
  basePrice?: number;
  discountAmount?: number;
  appliedRules?: string[];
}

type AvailableMaster = MasterWithPrices;

const TimePicker12Hour: React.FC<{
  value: string;
  onChange: (time24: string) => void;
  disabled?: boolean;
}> = ({ value, onChange, disabled }) => {
  const parseTime = (time24: string) => {
    if (!time24) return { hour12: 9, minute: 0, period: 'AM' as const };
    const [hours, minutes] = time24.split(':');
    const hour = parseInt(hours, 10);
    const period = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return { hour12, minute: parseInt(minutes, 10), period: period as 'AM' | 'PM' };
  };
  
  const [timeState, setTimeState] = useState(() => parseTime(value));
  const isInternalUpdate = useRef(false);
  
  useEffect(() => {
    if (!isInternalUpdate.current) {
      setTimeState(parseTime(value));
    }
    isInternalUpdate.current = false;
  }, [value]);
  
  const handleChange = (updates: Partial<typeof timeState>) => {
    const newState = { ...timeState, ...updates };
    setTimeState(newState);
    
    let hour24 = newState.hour12;
    if (newState.period === 'PM' && newState.hour12 !== 12) {
      hour24 = newState.hour12 + 12;
    } else if (newState.period === 'AM' && newState.hour12 === 12) {
      hour24 = 0;
    }
    
    const time24 = `${hour24.toString().padStart(2, '0')}:${newState.minute.toString().padStart(2, '0')}`;
    
    isInternalUpdate.current = true;
    onChange(time24);
  };
  
  const hours = Array.from({ length: 12 }, (_, i) => i + 1);
  const minutes = [0, 15, 30, 45];
  
  return (
    <div className={styles.timePickerContainer}>
      <select
        value={timeState.hour12}
        onChange={(e) => handleChange({ hour12: parseInt(e.target.value) })}
        disabled={disabled}
        className={styles.timeSelect}
      >
        {hours.map(h => (
          <option key={h} value={h}>{h}</option>
        ))}
      </select>
      <span className={styles.timeSeparator}>:</span>
      <select
        value={timeState.minute}
        onChange={(e) => handleChange({ minute: parseInt(e.target.value) })}
        disabled={disabled}
        className={styles.minuteSelect}
      >
        {minutes.map(m => (
          <option key={m} value={m}>{m.toString().padStart(2, '0')}</option>
        ))}
      </select>
      <select
        value={timeState.period}
        onChange={(e) => handleChange({ period: e.target.value as 'AM' | 'PM' })}
        disabled={disabled}
        className={styles.periodSelect}
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>
    </div>
  );
};

const formatAmericanDateTime = (date: Date): string => {
  const result = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(date);
  return result;
};

const formatAmericanCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount);
};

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

const isHolidayForMaster = (
  date: Date, 
  masterId: number, 
  holidays: Holiday[], 
  locationId: string,
  locationTime?: LocationTime
): boolean => {
  if (!locationTime) {
    const dateString = date.toISOString().split('T')[0];
    return holidays.some(h => 
      h.date === dateString && 
      (h.masterId === null || h.masterId === masterId) &&
      h.locationId === locationId
    );
  }
  
  const dateString = locationTime.getDateString(date);
  return holidays.some(h => 
    h.date === dateString && 
    (h.masterId === null || h.masterId === masterId) &&
    h.locationId === locationId
  );
};

const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  onClose,
  onSave,
  masters,
  services,
  initialBooking,
  locationId,
  selectedTime,
  holidays = [],
  currentDate,
  locationTime,
  schedule = [],
}) => {
  // Стан для форми
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [selectedMasterId, setSelectedMasterId] = useState<number | null>(null);
  const [startTime, setStartTime] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [dateInput, setDateInput] = useState<string>('');
  const [timeInput, setTimeInput] = useState<string>('');
  
  // Стан для UI
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [priceDetails, setPriceDetails] = useState<PriceDetails | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<{[key: string]: string}>({});
  const [availableMasters, setAvailableMasters] = useState<AvailableMaster[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isLoadingInitialData, setIsLoadingInitialData] = useState(false);
  
  // Refs для відстеження оновлень
  const isUpdatingFromProps = useRef(false);
  const lastValidStartTime = useRef<string>('');
  const initialBookingRef = useRef(initialBooking);
  const isEditMode = !!initialBooking?.id;
  
  const handlePromoCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPromoCode(formatPromoCodeInput(e.target.value));
  };

  const combineDateTime = (dateStr: string, time24Str: string): string => {
    if (!dateStr || !time24Str) return '';
    
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hours, minutes] = time24Str.split(':').map(Number);
    
    const date = new Date(year, month - 1, day, hours, minutes, 0, 0);
    
    return date.toISOString();
  };

  const splitDateTime = (dateInput: Date | string) => {
    if (!dateInput) return { date: '', time: '' };
    
    const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(date.getTime())) return { date: '', time: '' };
    
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    
    return {
      date: `${year}-${month}-${day}`,
      time: `${hours}:${minutes}`
    };
  };

  // Функція для завантаження доступних майстрів
  const loadAvailableMasters = useCallback(async (serviceIds: number[], promo: string) => {
    if (serviceIds.length === 0 || !locationId) {
      setAvailableMasters([]);
      return;
    }

    setLoadingMasters(true);
    try {
      const data = await fetchAvailableBarbers(serviceIds, promo, locationId);
      setAvailableMasters(data as AvailableMaster[]);
      
      // Якщо це режим редагування і є збережений майстер, перевіряємо чи він є в списку
      if (isEditMode && initialBookingRef.current?.masterId) {
        const masterExists = (data as AvailableMaster[]).some(m => m.id === initialBookingRef.current?.masterId);
        if (masterExists && !selectedMasterId) {
          setSelectedMasterId(initialBookingRef.current.masterId);
        } else if (!masterExists && selectedMasterId) {
          // Якщо майстра немає в списку, скидаємо вибір
          setSelectedMasterId(null);
        }
      }
    } catch (error) {
      console.error('Error loading masters:', error);
      setAvailableMasters([]);
    } finally {
      setLoadingMasters(false);
    }
  }, [locationId, isEditMode, selectedMasterId]);

  // Ініціалізація форми при відкритті
  useEffect(() => {
    if (isOpen && !isInitialized) {
      isUpdatingFromProps.current = true;
      setIsLoadingInitialData(true);
      
      if (initialBooking) {
        initialBookingRef.current = initialBooking;
        
        // Встановлюємо послуги
        const serviceIds = initialBooking.services?.map(s => s.id) ?? [];
        setSelectedServiceIds(serviceIds);
        
        // Встановлюємо час
        const startTimeStr = initialBooking.startTime;
        setStartTime(startTimeStr);
        lastValidStartTime.current = startTimeStr;
        
        const { date, time } = splitDateTime(startTimeStr);
        setDateInput(date);
        setTimeInput(time);
        
        // Встановлюємо дані клієнта
        setCustomerName(initialBooking.customerName || '');
        setCustomerPhone(initialBooking.customerPhone || '');
        setPromoCode(initialBooking.promoCode?.toUpperCase() || '');
        
        // Завантажуємо майстрів для цих послуг
        loadAvailableMasters(serviceIds, initialBooking.promoCode?.toUpperCase() || '').then(() => {
          // Після завантаження майстрів, встановлюємо вибраного майстра
          setSelectedMasterId(initialBooking.masterId);
          setIsLoadingInitialData(false);
        });
        
      } else if (selectedTime) {
        setSelectedServiceIds([]);
        setSelectedMasterId(null);
        const startTimeStr = selectedTime.toISOString();
        setStartTime(startTimeStr);
        lastValidStartTime.current = startTimeStr;
        
        const { date, time } = splitDateTime(selectedTime);
        setDateInput(date);
        setTimeInput(time);
        
        setCustomerName('');
        setCustomerPhone('');
        setPromoCode('');
        setAvailableMasters([]);
        setIsLoadingInitialData(false);
      } else {
        setSelectedServiceIds([]);
        setSelectedMasterId(null);
        const defaultDate = new Date();
        const defaultTimeStr = defaultDate.toISOString();
        setStartTime(defaultTimeStr);
        lastValidStartTime.current = defaultTimeStr;
        
        const { date, time } = splitDateTime(defaultDate);
        setDateInput(date);
        setTimeInput(time);
        
        setCustomerName('');
        setCustomerPhone('');
        setPromoCode('');
        setAvailableMasters([]);
        setIsLoadingInitialData(false);
      }
      
      setPriceDetails(null);
      setPriceError(null);
      setFormErrors({});
      setIsInitialized(true);
      
      setTimeout(() => {
        isUpdatingFromProps.current = false;
      }, 100);
    }
    
    if (!isOpen) {
      setIsInitialized(false);
      lastValidStartTime.current = '';
      initialBookingRef.current = null;
    }
  }, [isOpen, initialBooking, selectedTime, isInitialized, loadAvailableMasters]);

  // Оновлення часу при зміні dateInput/timeInput
  useEffect(() => {
    if (isUpdatingFromProps.current) return;
    
    if (dateInput && timeInput) {
      const combined = combineDateTime(dateInput, timeInput);
      if (combined && combined !== startTime) {
        setStartTime(combined);
        lastValidStartTime.current = combined;
      }
    }
  }, [dateInput, timeInput, startTime]);

  // Завантаження майстрів при зміні послуг або промокоду
  useEffect(() => {
    if (!isInitialized) return;
    if (isUpdatingFromProps.current) return;
    
    const timeoutId = setTimeout(() => {
      loadAvailableMasters(selectedServiceIds, promoCode);
    }, 300);
    
    return () => clearTimeout(timeoutId);
  }, [selectedServiceIds, promoCode, isInitialized, loadAvailableMasters]);

  // Перевірка чи вибраний майстер досі доступний
  useEffect(() => {
    if (selectedMasterId && availableMasters.length > 0 && !availableMasters.some(m => m.id === selectedMasterId)) {
      setSelectedMasterId(null);
      setPriceDetails(null);
    }
  }, [availableMasters, selectedMasterId]);

  // Перевірка робочих годин
  useEffect(() => {
    if (startTime && selectedMasterId && locationTime && schedule.length > 0) {
      const selectedDate = new Date(startTime);
      const isWorking = isWithinWorkingHours(selectedDate, schedule, locationTime);
      
      if (!isWorking) {
        setFormErrors(prev => ({ ...prev, workingHours: "Selected time is outside working hours" }));
      } else {
        setFormErrors(prev => {
          const { workingHours, ...rest } = prev;
          return rest;
        });
      }
    }
  }, [startTime, selectedMasterId, locationTime, schedule]);

  // Перевірка holiday
  useEffect(() => {
    if (startTime && selectedMasterId && holidays.length > 0 && locationTime) {
      const selectedDate = new Date(startTime);
      if (isHolidayForMaster(selectedDate, selectedMasterId, holidays, locationId, locationTime)) {
        setFormErrors(prev => ({
          ...prev,
          holiday: "This master is on holiday on the selected date. Please choose another date or master."
        }));
        setPriceDetails(null);
      } else {
        setFormErrors(prev => {
          const { holiday, ...rest } = prev;
          return rest;
        });
      }
    }
  }, [startTime, selectedMasterId, holidays, locationId, locationTime]);

  // Розрахунок ціни
  useEffect(() => {
    const calculatePrice = async () => {
      if (!selectedMasterId || !startTime || selectedServiceIds.length === 0) {
        setPriceDetails(null);
        return;
      }

      const selectedDate = new Date(startTime);
      if (isHolidayForMaster(selectedDate, selectedMasterId, holidays, locationId, locationTime)) {
        setPriceError("Cannot book on holiday");
        setPriceDetails(null);
        return;
      }

      setPriceLoading(true);
      setPriceError(null);

      try {
        const result = await calculateFinalPrice(
          selectedMasterId,
          selectedServiceIds,
          new Date(startTime).toISOString(),
          new Date().toISOString(),
          promoCode || undefined,
          locationId
        );
        
        setPriceDetails({
          totalPrice: result.totalPrice,
          basePrice: result.basePrice,
          discountAmount: result.discountAmount,
        });
      } catch (error: any) {
        console.error('Price calculation error:', error);
        setPriceError(error.message || 'Failed to calculate price');
        setPriceDetails(null);
      } finally {
        setPriceLoading(false);
      }
    };

    const debounceTimer = setTimeout(() => {
      calculatePrice();
    }, 500);

    return () => clearTimeout(debounceTimer);
  }, [selectedMasterId, startTime, selectedServiceIds, promoCode, locationId, holidays, locationTime]);

  const totalDuration = useMemo(() => {
    return services
      .filter(s => selectedServiceIds.includes(s.id))
      .reduce((total, s) => total + (s.durationMinutes ?? 0), 0);
  }, [selectedServiceIds, services]);

  const baseTotalPrice = useMemo(() => {
    return services
      .filter(s => selectedServiceIds.includes(s.id))
      .reduce((total, s) => total + s.price, 0);
  }, [selectedServiceIds, services]);

  const finalPrice = useMemo(() => {
    if (priceDetails) {
      return priceDetails.totalPrice;
    }
    return baseTotalPrice;
  }, [priceDetails, baseTotalPrice]);

  const selectedMaster = useMemo(() => {
    return availableMasters.find(m => m.id === selectedMasterId) || masters.find(m => m.id === selectedMasterId);
  }, [selectedMasterId, availableMasters, masters]);

  const validatePhone = (phone: string): boolean => {
    if (!phone || phone.trim() === '') return false;
    const cleanPhone = phone.replace(/\D/g, '');
    return cleanPhone.length === 10 || (cleanPhone.length === 11 && cleanPhone[0] === '1');
  };

  const validateForm = (): boolean => {
    const errors: {[key: string]: string} = {};
    
    if (!customerName?.trim()) {
      errors.customerName = "Customer name is required";
    }
    
    if (!customerPhone?.trim()) {
      errors.customerPhone = "Phone is required";
    } else if (!validatePhone(customerPhone)) {
      errors.customerPhone = "Enter a valid US phone number";
    }
    
    if (selectedServiceIds.length === 0) {
      errors.services = "Select at least one service";
    }
    
    if (!selectedMasterId) {
      errors.master = "Select a master";
    }
    
    if (!startTime) {
      errors.startTime = "Select date and time";
    }
    
    if (startTime && selectedMasterId) {
      const selectedDate = new Date(startTime);
      if (isHolidayForMaster(selectedDate, selectedMasterId, holidays, locationId, locationTime)) {
        errors.holiday = "This master is on holiday on the selected date";
      }
    }
    
    if (startTime && selectedMasterId && schedule && locationTime) {
      const selectedDate = new Date(startTime);
      const isWorking = isWithinWorkingHours(selectedDate, schedule, locationTime);
      if (!isWorking) {
        errors.workingHours = "Selected time is outside working hours";
      }
    }
    
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleServiceToggle = (serviceId: number) => {
    setSelectedServiceIds(prev => 
      prev.includes(serviceId)
        ? prev.filter(id => id !== serviceId)
        : [...prev, serviceId]
    );
    // Скидаємо вибраного майстра при зміні послуг
    setSelectedMasterId(null);
    setPriceDetails(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);

    try {
      const cleanPhone = customerPhone.replace(/\D/g, '');
      let formattedPhone = '';
      
      if (cleanPhone.length === 10) {
        formattedPhone = `(${cleanPhone.slice(0, 3)}) ${cleanPhone.slice(3, 6)}-${cleanPhone.slice(6, 10)}`;
      } else if (cleanPhone.length === 11 && cleanPhone[0] === '1') {
        formattedPhone = `+1 (${cleanPhone.slice(1, 4)}) ${cleanPhone.slice(4, 7)}-${cleanPhone.slice(7, 11)}`;
      } else {
        formattedPhone = customerPhone;
      }
      
      if (!formattedPhone) {
        setFormErrors(prev => ({ ...prev, customerPhone: "Phone cannot be empty" }));
        setIsSubmitting(false);
        return;
      }

      const startTimeDate = new Date(startTime);
      const calculatedEndTime = new Date(startTimeDate.getTime() + totalDuration * 60000);

      const payload: BookingCreateUpdatePayload = {
        masterId: selectedMasterId!,
        locationId,
        startTime: startTimeDate.toISOString(),
        endTime: calculatedEndTime.toISOString(),
        customerName: customerName.trim(),
        customerPhone: formattedPhone,
        serviceIds: selectedServiceIds,
        totalPrice: finalPrice,
        promoCode: promoCode || undefined,
      };

      await onSave(payload, initialBooking?.id);
      
      handleClose();
      
    } catch (error) {
      console.error('Error saving booking:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSelectedServiceIds([]);
    setSelectedMasterId(null);
    setStartTime('');
    setDateInput('');
    setTimeInput('');
    setCustomerName('');
    setCustomerPhone('');
    setPromoCode('');
    setPriceDetails(null);
    setPriceError(null);
    setFormErrors({});
    setAvailableMasters([]);
    setIsInitialized(false);
    setIsLoadingInitialData(false);
    onClose();
  };

  if (!isOpen) return null;

  const getSelectedDateTimeDisplay = () => {
    const timeToUse = startTime || lastValidStartTime.current;
    if (timeToUse) {
      const date = new Date(timeToUse);
      if (!isNaN(date.getTime())) {
        return formatAmericanDateTime(date);
      }
    }
    return null;
  };

  const selectedDateTimeDisplay = getSelectedDateTimeDisplay();

  // Показуємо індикатор завантаження при ініціалізації
  if (isLoadingInitialData) {
    return (
      <div className={styles.modalOverlay} onClick={handleClose}>
        <div className={styles.modalContainer}>
          <div className={styles.modalHeader}>
            <h3 className={styles.modalTitle}>
              {isEditMode ? 'Edit booking' : 'Create new booking'}
            </h3>
            <button className={styles.closeButton} onClick={handleClose}>
              <IoClose size={20} />
            </button>
          </div>
          <div className={styles.modalContent}>
            <div className={styles.priceLoading}>
              <span>Loading booking data...</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.modalOverlay} onClick={handleClose}>
      <div className={styles.modalContainer} onClick={e => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <div className={styles.headerContent}>
            <div className={styles.titleContainer}>
              <h3 className={styles.modalTitle}>
                {isEditMode ? 'Edit booking' : 'Create new booking'}
              </h3>
              {selectedDateTimeDisplay && (
                <div className={styles.selectedDateTimeSide}>
                  <IoCalendarOutline className={styles.selectedDateTimeIcon} />
                  <span>{selectedDateTimeDisplay}</span>
                </div>
              )}
            </div>
          </div>
          <button
            className={styles.closeButton}
            onClick={handleClose}
            aria-label="Close"
          >
            <IoClose size={20} />
          </button>
        </div>

        <div className={styles.modalContent}>
          <form onSubmit={handleSubmit} className={styles.modalForm}>
            <div className={styles.formContent}>
              <div className={styles.formBlock}>
                <h4 className={styles.blockTitle}>
                  Select services *
                </h4>
                
                <div className={styles.servicesContainer}>
                  <div className={styles.servicesGrid}>
                    {services.map(service => {
                      const isSelected = selectedServiceIds.includes(service.id);
                      return (
                        <div
                          key={service.id}
                          className={`${styles.serviceCard} ${isSelected ? styles.serviceCardSelected : ''}`}
                          onClick={() => handleServiceToggle(service.id)}
                          role="button"
                          tabIndex={0}
                        >
                          {service.discountDisplayLabel && (
                            <span className={styles.serviceDiscountBadge}>
                              {service.discountDisplayLabel}
                            </span>
                          )}
                          <div className={styles.serviceHeader}>
                            <div className={styles.serviceCheckbox}>
                              <div className={`${styles.checkbox} ${isSelected ? styles.checkboxChecked : ''}`}>
                                {isSelected && <IoCheckmark size={12} />}
                              </div>
                            </div>
                            <div className={styles.serviceInfo}>
                              <h5 className={styles.serviceName}>{service.name}</h5>
                              {service.description && (
                                <p className={styles.serviceDescription}>{service.description}</p>
                              )}
                            </div>
                          </div>
                          <div className={styles.serviceFooter}>
                            <span className={styles.serviceDuration}>
                              <IoTimeOutline /> {formatDurationMinutes(service.durationMinutes)}
                            </span>
                            <span className={styles.servicePrice}>
                              {formatAmericanCurrency(service.price)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedServiceIds.length > 0 && (
                    <div className={styles.selectedServicesSummary}>
                      <div className={styles.summaryRow}>
                        <span>Selected services:</span>
                        <strong>{selectedServiceIds.length}</strong>
                      </div>
                      <div className={styles.summaryRow}>
                        <span>Total duration:</span>
                        <strong>{formatDurationMinutes(totalDuration)}</strong>
                      </div>
                      <div className={styles.summaryRow}>
                        <span>Base price:</span>
                        <strong>{formatAmericanCurrency(baseTotalPrice)}</strong>
                      </div>
                    </div>
                  )}

                  {formErrors.services && (
                    <div className={styles.errorText}>
                      {formErrors.services}
                    </div>
                  )}
                </div>
              </div>

              {selectedServiceIds.length > 0 && (
                <div className={styles.formBlock}>
                  <h4 className={styles.blockTitle}>
                    Select master *
                  </h4>
                  
                  {loadingMasters ? (
                    <div className={styles.priceLoading}>
                      <span>Loading available masters...</span>
                    </div>
                  ) : availableMasters.length === 0 ? (
                    <div className={styles.noMastersMessage}>
                      <p>No masters available for selected services</p>
                    </div>
                  ) : (
                    <>
                      <div className={styles.mastersGrid}>
                        {availableMasters.map(master => {
                          const isSelected = selectedMasterId === master.id;
                          const avatarUrl = resolveMediaUrl(master.avatarUrl, DEFAULT_AVATAR_PATH);
                          
                          return (
                            <div
                              key={master.id}
                              className={`${styles.masterCard} ${isSelected ? styles.masterCardSelected : ''}`}
                              onClick={() => setSelectedMasterId(master.id)}
                              role="button"
                              tabIndex={0}
                            >
                              <div className={styles.masterAvatar}>
                                <img 
                                  src={avatarUrl}
                                  alt={master.name}
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).src = DEFAULT_AVATAR_PATH;
                                  }}
                                />
                              </div>
                              <div className={styles.masterInfo}>
                                <h5 className={styles.masterName}>{master.name}</h5>
                                {master.hasPromoCode && (
                                  <span className={styles.masterPromoBadge}>Promo</span>
                                )}
                                <div className={styles.masterPrice}>
                                  {formatAmericanCurrency(master.totalPrice)}
                                </div>
                                {master.hasPromoCode && master.discountAmount > 0 && (
                                  <div className={styles.masterDiscount}>
                                    -{formatAmericanCurrency(master.discountAmount)}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {formErrors.master && (
                        <div className={styles.errorText}>{formErrors.master}</div>
                      )}
                    </>
                  )}
                </div>
              )}

              <div className={styles.formBlock}>
                <h4 className={styles.blockTitle}>
                  Date and time *
                </h4>
                <div className={styles.dateTimeInlineContainer}>
                  <div className={styles.dateInlineGroup}>
                    <label className={styles.formLabel}>Date</label>
                    <input
                      type="date"
                      value={dateInput}
                      onChange={(e) => setDateInput(e.target.value)}
                      className={`${styles.formInput} ${formErrors.startTime ? styles.inputError : ''}`}
                      required
                    />
                  </div>
                  
                  <div className={styles.timeInlineGroup}>
                    <label className={styles.formLabel}>Time</label>
                    <TimePicker12Hour
                      value={timeInput}
                      onChange={(newTime) => setTimeInput(newTime)}
                      disabled={false}
                    />
                  </div>
                </div>
                
                {formErrors.startTime && (
                  <div className={styles.errorText}>{formErrors.startTime}</div>
                )}
                
                {formErrors.holiday && (
                  <div className={`${styles.errorText} ${styles.holidayError}`}>
                    🎉 {formErrors.holiday}
                  </div>
                )}
                
                {formErrors.workingHours && (
                  <div className={`${styles.errorText} ${styles.workingHoursError}`}>
                    ⏰ {formErrors.workingHours}
                  </div>
                )}
              </div>

              <div className={styles.formBlock}>
                <h4 className={styles.blockTitle}>
                  Customer information
                </h4>
                
                <div className={styles.formGrid}>
                  <div className={styles.formGroup}>
                    <label htmlFor="customerName" className={styles.formLabel}>
                      Customer name *
                    </label>
                    <input
                      type="text"
                      id="customerName"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className={`${styles.formInput} ${formErrors.customerName ? styles.inputError : ''}`}
                      placeholder="Enter customer name"
                      required
                    />
                    {formErrors.customerName && (
                      <div className={styles.errorText}>{formErrors.customerName}</div>
                    )}
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="customerPhone" className={styles.formLabel}>
                      Phone *
                    </label>
                    <input
                      type="tel"
                      id="customerPhone"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className={`${styles.formInput} ${formErrors.customerPhone ? styles.inputError : ''}`}
                      placeholder="(123) 456-7890"
                      required
                    />
                    <div className={styles.phoneHint}>
                      Format: (123) 456-7890
                    </div>
                    {formErrors.customerPhone && (
                      <div className={styles.errorText}>{formErrors.customerPhone}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className={styles.formBlock}>
                <h4 className={styles.blockTitle}>
                  Additional options
                </h4>
                
                <div className={styles.formGroup}>
                  <label htmlFor="promoCode" className={styles.formLabel}>
                    Promo code (optional)
                  </label>
                  <input
                    type="text"
                    id="promoCode"
                    value={promoCode}
                    onChange={handlePromoCodeChange}
                    className={styles.formInput}
                    placeholder="Enter promo code"
                    style={{ textTransform: 'uppercase' }}
                  />
                </div>
              </div>

              {selectedServiceIds.length > 0 && (
                <div className={styles.summaryBlock}>
                  <h4 className={styles.blockTitle}>
                    <IoDocumentTextOutline className={styles.blockIcon} />
                    Booking summary
                  </h4>
                  
                  <div className={styles.summaryContent}>
                    <div className={styles.summaryRow}>
                      <span>Services:</span>
                      <span>
                        {services
                          .filter(s => selectedServiceIds.includes(s.id))
                          .map(s => s.name)
                          .join(', ')}
                      </span>
                    </div>
                    
                    <div className={styles.summaryRow}>
                      <span>Master:</span>
                      <span>{selectedMaster?.name || 'Not selected'}</span>
                    </div>
                    
                    <div className={styles.summaryRow}>
                      <span>Date & time:</span>
                      <span>
                        {startTime ? formatAmericanDateTime(new Date(startTime)) : 'Not selected'}
                      </span>
                    </div>
                    
                    <div className={styles.summaryRow}>
                      <span>Duration:</span>
                      <span>{formatDurationMinutes(totalDuration)}</span>
                    </div>
                    
                    <div className={styles.summaryTotal}>
                      <span>Total:</span>
                      <strong>{formatAmericanCurrency(finalPrice)}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className={styles.modalFooter}>
              <Button
                type="button"
                onClick={handleClose}
                variant="secondary"
                disabled={isSubmitting}
                className={styles.footerButton}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || selectedServiceIds.length === 0 || !selectedMasterId || !startTime || priceLoading || loadingMasters || !!formErrors.holiday || !!formErrors.workingHours || isLoadingInitialData}
                isLoading={isSubmitting}
                className={styles.footerButton}
              >
                {isSubmitting
                  ? 'Saving...'
                  : isEditMode
                    ? 'Update booking'
                    : 'Create booking'
                }
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default BookingModal;