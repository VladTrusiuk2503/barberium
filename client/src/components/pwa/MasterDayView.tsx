import React, { useMemo, useRef, useEffect } from 'react';
import styles from './MasterDayView.module.css';
import type { Booking, DaySchedule, TimeSlot, Holiday } from '../types';
import type { MasterTimeBlock } from '../../api/masterAuthApi';
import { LocationTime } from '../../utils/locationTime';
import {
  formatTimeLabel,
  getPixelPerMinute,
  getTimeSlots,
  isHalfHourSlot,
  isHourSlot,
  timeToMinutes,
} from './calendarTimeSlots';
import { useCalendarSwipe } from './useCalendarSwipe';

interface MasterDayViewProps {
  bookings: Booking[];
  currentDate: Date;
  onBookingClick: (booking: Booking) => void;
  schedule: DaySchedule[];
  masterId: number;
  searchQuery?: string;
  locationId?: string;
  holidays?: Holiday[];
  locationTime?: LocationTime;
  timeBlocks?: MasterTimeBlock[];
  onBlockClick?: (block: MasterTimeBlock) => void;
  onSwipeDate?: (direction: 'prev' | 'next') => void;
}

const CELL_HEIGHT = 55;

const getDaySchedule = (date: Date, schedule: DaySchedule[]): DaySchedule | undefined => {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[date.getDay()];
  return schedule.find(day => day.day === dayName);
};

const isTimeInWorkingHours = (timeSlotMinutes: number, daySchedule?: DaySchedule): boolean => {
  if (!daySchedule?.isWorking || !daySchedule.slots) {
    return false;
  }

  return daySchedule.slots.some((slot: TimeSlot) => {
    const start = timeToMinutes(slot.startTime);
    const end = timeToMinutes(slot.endTime);
    return timeSlotMinutes >= start && timeSlotMinutes < end;
  });
};

const isGeneralHoliday = (
  date: Date,
  holidays: Holiday[],
  locationId?: string,
  locationTime?: LocationTime
): boolean => {
  if (!locationTime) return false;
  const dateString = locationTime.getDateString(date);
  const dateOnly = dateString.split('T')[0];
  return holidays.some(h => {
    const holidayDate = typeof h.date === 'string' ? h.date.split('T')[0] : new Date(h.date).toISOString().split('T')[0];
    return holidayDate === dateOnly && (!locationId || h.locationId === locationId);
  });
};

const MasterDayView: React.FC<MasterDayViewProps> = ({
  bookings,
  currentDate,
  onBookingClick,
  schedule,
  holidays = [],
  locationId,
  locationTime,
  timeBlocks = [],
  onBlockClick,
  onSwipeDate,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const gridBodyRef = useRef<HTMLDivElement>(null);
  const timeLabelsRef = useRef<HTMLDivElement>(null);

  useCalendarSwipe(rootRef, onSwipeDate, !!onSwipeDate);

  const daySchedule = useMemo(() => getDaySchedule(currentDate, schedule), [currentDate, schedule]);
  const timeSlots = useMemo(() => getTimeSlots(daySchedule), [daySchedule]);

  const isGeneralHolidayForDay = useMemo(() => {
    if (!locationTime) return false;
    return isGeneralHoliday(currentDate, holidays, locationId, locationTime);
  }, [currentDate, holidays, locationId, locationTime]);

  const minTimeMinutes = useMemo(() => {
    if (daySchedule?.slots?.length) {
      const startTimes = daySchedule.slots.map(slot => timeToMinutes(slot.startTime));
      return Math.min(...startTimes);
    }
    return 9 * 60;
  }, [daySchedule]);

  const maxTimeMinutes = useMemo(() => {
    if (daySchedule?.slots?.length) {
      const endTimes = daySchedule.slots.map(slot => timeToMinutes(slot.endTime));
      return Math.max(...endTimes);
    }
    return 21 * 60;
  }, [daySchedule]);

  const now = new Date();
  const isToday = now.toDateString() === currentDate.toDateString();
  const pixelPerMinute = getPixelPerMinute();

  const currentLinePosition = useMemo(() => {
    if (!isToday || !locationTime || !daySchedule?.isWorking || isGeneralHolidayForDay) {
      return { top: -1, show: false };
    }

    const nowInLocation = locationTime.getTimeInMinutes(now);
    if (nowInLocation < minTimeMinutes || nowInLocation > maxTimeMinutes) {
      return { top: -1, show: false };
    }

    const offsetMinutes = nowInLocation - minTimeMinutes;
    return { top: offsetMinutes * pixelPerMinute, show: true };
  }, [isToday, locationTime, daySchedule, isGeneralHolidayForDay, minTimeMinutes, maxTimeMinutes, pixelPerMinute, now]);

  useEffect(() => {
    const gridBody = gridBodyRef.current;
    const timeLabels = timeLabelsRef.current;
    if (!gridBody || !timeLabels) return;

    const handleScroll = () => {
      timeLabels.scrollTop = gridBody.scrollTop;
    };

    gridBody.addEventListener('scroll', handleScroll, { passive: true });
    return () => gridBody.removeEventListener('scroll', handleScroll);
  }, [timeSlots.length]);

  useEffect(() => {
    if (currentLinePosition.show && currentLinePosition.top > 0 && gridBodyRef.current) {
      const container = gridBodyRef.current;
      const scrollPosition = currentLinePosition.top - container.clientHeight / 2;
      container.scrollTo({
        top: Math.max(0, scrollPosition),
        behavior: 'smooth',
      });
    }
  }, [currentLinePosition.show, currentLinePosition.top]);

  if (!locationTime) {
    return (
      <div className={styles.masterDayView} ref={rootRef}>
        <div className={styles.masterDayView__stateMessage}>Loading timezone...</div>
      </div>
    );
  }

  if (isGeneralHolidayForDay) {
    return (
      <div className={styles.masterDayView} ref={rootRef}>
        <div className={styles.masterDayView__statePanel}>
          <div className={styles.masterDayView__stateIcon} aria-hidden>🎉</div>
          <h3 className={styles.masterDayView__stateTitle}>Holiday</h3>
          <p className={styles.masterDayView__stateSubtitle}>No working hours today</p>
        </div>
      </div>
    );
  }

  if (!daySchedule?.isWorking || timeSlots.length === 0) {
    return (
      <div className={styles.masterDayView} ref={rootRef}>
        <div className={`${styles.masterDayView__statePanel} ${styles.masterDayView__statePanel_off}`}>
          <div className={styles.masterDayView__stateIcon} aria-hidden>📅</div>
          <h3 className={styles.masterDayView__stateTitle}>Day off</h3>
          <p className={styles.masterDayView__stateSubtitle}>No working hours scheduled</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.masterDayView} ref={rootRef}>
      <div className={styles.masterDayView__contentWrapper}>
        <div className={styles.masterDayView__timeColumn}>
          <div className={styles.masterDayView__timeLabelsWrapper} ref={timeLabelsRef}>
            <div className={styles.masterDayView__timeLabels}>
              {timeSlots.map((time) => {
                const isWorkingSlot = isTimeInWorkingHours(time, daySchedule);
                return (
                  <div
                    key={time}
                    className={`${styles.masterDayView__timeLabel}
                      ${isHourSlot(time) ? styles.masterDayView__timeSlot_hour : ''}
                      ${isHalfHourSlot(time) ? styles.masterDayView__timeSlot_halfHour : ''}
                      ${!isWorkingSlot ? styles.masterDayView__timeLabel_nonWorking : ''}`}
                    style={{ height: `${CELL_HEIGHT}px` }}
                  >
                    <div className={`${styles.masterDayView__timeText} ${!isWorkingSlot ? styles.masterDayView__timeText_nonWorking : ''}`}>
                      {formatTimeLabel(time)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className={styles.masterDayView__gridContainer}>
          <div className={styles.masterDayView__gridBody} ref={gridBodyRef}>
            {currentLinePosition.show && (
              <div
                className={styles.masterDayView__currentLine}
                style={{ top: `${currentLinePosition.top}px` }}
              />
            )}

            <div className={styles.masterDayView__masterColumn}>
              {timeSlots.map(time => {
                const isWorkingSlot = isTimeInWorkingHours(time, daySchedule);
                return (
                  <div
                    key={time}
                    className={`${styles.masterDayView__gridCell}
                      ${!isWorkingSlot ? styles.masterDayView__gridCell_nonWorking : ''}`}
                    style={{ height: `${CELL_HEIGHT}px` }}
                  />
                );
              })}

              {timeBlocks.map((block) => {
                const startDate = new Date(block.startTime);
                const endDate = new Date(block.endTime);
                const startHourInLocation = locationTime.getHours(startDate);
                const startMinuteInLocation = locationTime.getMinutes(startDate);
                const startMinutesInLocation = startHourInLocation * 60 + startMinuteInLocation;
                const endHourInLocation = locationTime.getHours(endDate);
                const endMinuteInLocation = locationTime.getMinutes(endDate);
                const endMinutesInLocation = endHourInLocation * 60 + endMinuteInLocation;
                const blockDate = locationTime.getDateString(startDate);
                const currentDateInLocation = locationTime.getDateString(currentDate);
                if (blockDate !== currentDateInLocation) return null;

                const offsetMinutes = Math.max(0, startMinutesInLocation - minTimeMinutes);
                const durationMinutes = Math.max(15, endMinutesInLocation - startMinutesInLocation);
                const height = durationMinutes * pixelPerMinute;
                const top = offsetMinutes * pixelPerMinute;

                return (
                  <button
                    key={`block-${block.id}`}
                    type="button"
                    className={styles.masterDayView__blockSlot}
                    style={{ top: `${top}px`, height: `${height}px` }}
                    onClick={() => onBlockClick?.(block)}
                    title="Tap to reopen these hours"
                  >
                    <div className={styles.masterDayView__bookingTime}>
                      {`${startHourInLocation}:${String(startMinuteInLocation).padStart(2, '0')} - ${endHourInLocation}:${String(endMinuteInLocation).padStart(2, '0')}`}
                    </div>
                    <div className={styles.masterDayView__bookingClient}>
                      Blocked{block.reason ? ` · ${block.reason}` : ''}
                    </div>
                    <div className={styles.masterDayView__bookingServices}>Tap to reopen</div>
                  </button>
                );
              })}

              {bookings.map(booking => {
                const startDate = new Date(booking.startTime);
                const endDate = new Date(booking.endTime);

                const startHourInLocation = locationTime.getHours(startDate);
                const startMinuteInLocation = locationTime.getMinutes(startDate);
                const startMinutesInLocation = startHourInLocation * 60 + startMinuteInLocation;

                const endHourInLocation = locationTime.getHours(endDate);
                const endMinuteInLocation = locationTime.getMinutes(endDate);
                const endMinutesInLocation = endHourInLocation * 60 + endMinuteInLocation;

                const bookingDateInLocation = locationTime.getDateString(startDate);
                const currentDateInLocation = locationTime.getDateString(currentDate);

                if (bookingDateInLocation !== currentDateInLocation) return null;
                if (!isTimeInWorkingHours(startMinutesInLocation, daySchedule)) return null;

                const offsetMinutes = startMinutesInLocation - minTimeMinutes;
                const durationMinutes = endMinutesInLocation - startMinutesInLocation;
                const height = durationMinutes * pixelPerMinute;
                const top = offsetMinutes * pixelPerMinute;

                return (
                  <div
                    key={booking.id}
                    className={`${styles.masterDayView__bookingSlot} ${styles[`masterDayView__bookingSlot_status_${booking.status.toLowerCase()}`]}`}
                    style={{ top: `${top}px`, height: `${height}px` }}
                    onClick={() => onBookingClick(booking)}
                  >
                    <div className={styles.masterDayView__bookingTime}>
                      {`${startHourInLocation}:${String(startMinuteInLocation).padStart(2, '0')} - ${endHourInLocation}:${String(endMinuteInLocation).padStart(2, '0')}`}
                    </div>
                    <div className={styles.masterDayView__bookingClient}>
                      {booking.customerName || 'Guest'}
                    </div>
                    <div className={styles.masterDayView__bookingServices}>
                      {booking.services?.slice(0, 2).map(s => s.name).join(', ')}
                      {booking.services && booking.services.length > 2 && '...'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MasterDayView;
