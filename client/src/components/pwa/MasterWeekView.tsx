import React, { useMemo, useRef, useEffect, useCallback } from 'react';
import styles from './MasterWeekView.module.css';
import type { Booking, DaySchedule, TimeSlot, Holiday } from '../types';
import { LocationTime } from '../../utils/locationTime';
import {
  formatTimeLabel,
  getSlotStepMinutes,
  isHalfHourSlot,
  isHourSlot,
  timeToMinutes,
} from './calendarTimeSlots';
import { useCalendarSwipe } from './useCalendarSwipe';

interface MasterWeekViewProps {
  bookings: Booking[];
  currentDate: Date;
  onBookingClick: (booking: Booking) => void;
  schedule: DaySchedule[];
  masterId: number;
  searchQuery?: string;
  locationId?: string;
  holidays?: Holiday[];
  locationTime?: LocationTime;
  onSwipeDate?: (direction: 'prev' | 'next') => void;
}

const getDaySchedule = (date: Date, schedule: DaySchedule[]): DaySchedule | undefined => {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[date.getDay()];
  return schedule.find(day => day.day === dayName);
};

const CELL_HEIGHT = 55;
const SLOT_STEP = getSlotStepMinutes();

const isTimeInWorkingHours = (timeSlotMinutes: number, daySchedule?: DaySchedule): boolean => {
  if (!daySchedule || !daySchedule.isWorking || !daySchedule.slots) {
    return false;
  }
  
  return daySchedule.slots.some((slot: TimeSlot) => {
    const start = timeToMinutes(slot.startTime);
    const end = timeToMinutes(slot.endTime);
    return timeSlotMinutes >= start && timeSlotMinutes < end;
  });
};

// Функція для перевірки загального вихідного
const isGeneralHoliday = (
  date: Date, 
  holidays: Holiday[], 
  locationId?: string,
  locationTime?: LocationTime
): boolean => {
  if (!locationTime) return false;
  const dateString = locationTime.getDateString(date);
  return holidays.some(h => {
    const holidayDate = typeof h.date === 'string' ? h.date.split('T')[0] : new Date(h.date).toISOString().split('T')[0];
    const checkDate = dateString.split('T')[0];
    return holidayDate === checkDate && (!locationId || h.locationId === locationId);
  });
};

const MasterWeekView: React.FC<MasterWeekViewProps> = ({
  bookings,
  currentDate,
  onBookingClick,
  schedule,
  holidays = [],
  locationId,
  locationTime,
  onSwipeDate,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const gridBodyRef = useRef<HTMLDivElement>(null);
  const timeLabelsRef = useRef<HTMLDivElement>(null);
  const headerScrollRef = useRef<HTMLDivElement>(null);

  useCalendarSwipe(rootRef, onSwipeDate, !!onSwipeDate);

  const startOfWeek = useMemo(() => {
    const start = new Date(currentDate);
    const dayOfWeek = start.getDay();
    const diff = start.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    start.setDate(diff);
    start.setHours(0, 0, 0, 0);
    return start;
  }, [currentDate]);

  const days = useMemo(() => {
    return Array(7).fill(0).map((_, i) => {
      const day = new Date(startOfWeek);
      day.setDate(startOfWeek.getDate() + i);
      return day;
    });
  }, [startOfWeek]);

  const now = new Date();
  const endOfWeek = useMemo(() => {
    const end = new Date(startOfWeek);
    end.setDate(startOfWeek.getDate() + 7);
    return end;
  }, [startOfWeek]);

  const isCurrentWeek = now >= startOfWeek && now < endOfWeek;
  const currentDayIndex = days.findIndex(day => day.toDateString() === now.toDateString());

  const getDayScheduleCached = useCallback((date: Date): DaySchedule | undefined => {
    return getDaySchedule(date, schedule);
  }, [schedule]);

  // Отримуємо всі унікальні часові слоти з усіх робочих днів тижня
  const { allTimeSlots, slotsByDay, hasAnyWorkingDay } = useMemo(() => {
    const slotsByDayMap = new Map<string, number[]>();
    const allSlotsSet = new Set<number>();
    let hasWorkingDay = false;

    days.forEach(day => {
      const daySchedule = getDayScheduleCached(day);
      const daySlots: number[] = [];

      if (daySchedule?.isWorking && daySchedule.slots && daySchedule.slots.length > 0) {
        hasWorkingDay = true;
        daySchedule.slots.forEach(slot => {
          const startMinutes = timeToMinutes(slot.startTime);
          const endMinutes = timeToMinutes(slot.endTime);
          for (let time = startMinutes; time < endMinutes; time += SLOT_STEP) {
            daySlots.push(time);
            allSlotsSet.add(time);
          }
        });
      }
      slotsByDayMap.set(day.toDateString(), daySlots);
    });

    // Якщо немає жодного робочого дня, використовуємо стандартні години 9-18
    if (allSlotsSet.size === 0) {
      for (let time = 9 * 60; time <= 18 * 60; time += SLOT_STEP) {
        allSlotsSet.add(time);
      }
      days.forEach(day => {
        slotsByDayMap.set(day.toDateString(), Array.from(allSlotsSet).sort((a, b) => a - b));
      });
    }

    return {
      allTimeSlots: Array.from(allSlotsSet).sort((a, b) => a - b),
      slotsByDay: slotsByDayMap,
      hasAnyWorkingDay: hasWorkingDay
    };
  }, [days, getDayScheduleCached]);

  const isSlotInDay = useCallback((day: Date, timeSlot: number): boolean => {
    const daySlots = slotsByDay.get(day.toDateString());
    return daySlots?.includes(timeSlot) || false;
  }, [slotsByDay]);

  const getIsDayHoliday = useCallback((day: Date): boolean => {
    if (!locationTime) return false;
    return isGeneralHoliday(day, holidays, locationId, locationTime);
  }, [holidays, locationId, locationTime]);

  const getDayScheduleInfo = useCallback((day: Date) => {
    const daySchedule = getDayScheduleCached(day);
    const isHoliday = getIsDayHoliday(day);
    const isWorking = daySchedule?.isWorking === true && daySchedule.slots?.length > 0 && !isHoliday;
    
    return {
      daySchedule,
      isHoliday,
      isWorking
    };
  }, [getDayScheduleCached, getIsDayHoliday]);

  const getSlotPosition = useCallback((booking: Booking, day: Date): { top: string; height: string } | null => {
    if (!locationTime) return null;
    
    const startDate = new Date(booking.startTime);
    const endDate = new Date(booking.endTime);
    
    const bookingDateInLocation = locationTime.getDateString(startDate);
    const dayDateInLocation = locationTime.getDateString(day);
    
    if (bookingDateInLocation !== dayDateInLocation) return null;
    
    const startMinutes = locationTime.getTimeInMinutes(startDate);
    const endMinutes = locationTime.getTimeInMinutes(endDate);
    const durationMinutes = endMinutes - startMinutes;
    
    const slotIndex = allTimeSlots.findIndex(slot => slot === startMinutes);
    if (slotIndex === -1) return null;
    
    const top = slotIndex * CELL_HEIGHT;
    const height = (durationMinutes / SLOT_STEP) * CELL_HEIGHT;

    return { top: `${top}px`, height: `${height}px` };
  }, [allTimeSlots, locationTime]);

  const currentLinePosition = useMemo(() => {
    if (!isCurrentWeek || currentDayIndex < 0 || allTimeSlots.length === 0 || !locationTime) {
      return { top: -1 };
    }

    const nowInLocation = locationTime.getTimeInMinutes(now);
    const firstSlot = allTimeSlots[0] || 9 * 60;
    const lastSlot = allTimeSlots[allTimeSlots.length - 1] || 18 * 60;

    if (nowInLocation < firstSlot || nowInLocation > lastSlot) {
      return { top: -1 };
    }

    let prevSlot = firstSlot;
    for (const slot of allTimeSlots) {
      if (slot <= nowInLocation) {
        prevSlot = slot;
      } else {
        break;
      }
    }

    const slotIndex = allTimeSlots.indexOf(prevSlot);
    const nextSlot = allTimeSlots[slotIndex + 1] || prevSlot + SLOT_STEP;
    const progress = (nowInLocation - prevSlot) / (nextSlot - prevSlot);
    const top = (slotIndex * CELL_HEIGHT) + (progress * CELL_HEIGHT);

    return { top };
  }, [isCurrentWeek, currentDayIndex, allTimeSlots, now, locationTime]);

  useEffect(() => {
    const gridBody = gridBodyRef.current;
    const timeLabels = timeLabelsRef.current;
    if (!gridBody || !timeLabels) return;

    const handleScroll = () => {
      timeLabels.scrollTop = gridBody.scrollTop;
    };

    gridBody.addEventListener('scroll', handleScroll, { passive: true });
    return () => gridBody.removeEventListener('scroll', handleScroll);
  }, [allTimeSlots.length]);

  if (!locationTime) {
    return (
      <div className={styles.masterWeekView} ref={rootRef}>
        <div className={styles.masterWeekView__loading}>Loading timezone...</div>
      </div>
    );
  }

  if (!hasAnyWorkingDay && allTimeSlots.length === 0) {
    return (
      <div className={styles.masterWeekView} ref={rootRef}>
        <div className={styles.masterWeekView__emptyState}>
          <div className={styles.masterWeekView__emptyStateIcon}>📅</div>
          <h3>No working hours</h3>
          <p>No working hours configured for this week</p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.masterWeekView} ref={rootRef}>
      <div className={styles.masterWeekView__hScroll} ref={headerScrollRef}>
      <div className={styles.masterWeekView__contentWrapper}>
        <div className={styles.masterWeekView__timeColumn}>
          <div className={styles.masterWeekView__timeColumnHeader} aria-hidden />
          <div className={styles.masterWeekView__timeLabelsWrapper} ref={timeLabelsRef}>
            <div className={styles.masterWeekView__timeLabels}>
              {allTimeSlots.map((time) => {
                return (
                  <div 
                    key={time} 
                    className={`${styles.masterWeekView__timeLabel}
                      ${isHourSlot(time) ? styles.masterWeekView__timeSlot_hour : ''}
                      ${isHalfHourSlot(time) ? styles.masterWeekView__timeSlot_halfHour : ''}`}
                    style={{ height: `${CELL_HEIGHT}px` }}
                  >
                    <div className={styles.masterWeekView__timeText}>
                      {formatTimeLabel(time)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        
        <div className={styles.masterWeekView__gridContainer}>
          <div className={styles.masterWeekView__header}>
            {days.map((day, index) => {
              const { isHoliday, isWorking } = getDayScheduleInfo(day);
              const isToday = day.toDateString() === now.toDateString();
              
              return (
                <div 
                  key={index} 
                  className={`${styles.masterWeekView__dayHeader} 
                    ${isToday ? styles.masterWeekView__dayHeader_current : ''} 
                    ${isHoliday ? styles.masterWeekView__dayHeader_holiday : ''}
                    ${!isWorking && !isHoliday ? styles.masterWeekView__dayHeader_nonWorking : ''}
                  `}
                >
                  <span className={styles.masterWeekView__dayName}>
                    {day.toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                  <span className={styles.masterWeekView__dayDate}>
                    {day.getDate()}
                    {isHoliday && <span className={styles.masterWeekView__holidayIcon}>🎉</span>}
                  </span>
                </div>
              );
            })}
          </div>
          
          <div className={styles.masterWeekView__gridBody} ref={gridBodyRef}>
            {currentLinePosition.top >= 0 && (
              <div
                className={styles.masterWeekView__currentLine}
                style={{
                  top: `${currentLinePosition.top}px`,
                }}
              />
            )}
            
            {days.map((day, dayIndex) => {
              const { isHoliday, isWorking, daySchedule } = getDayScheduleInfo(day);
              const daySlots = slotsByDay.get(day.toDateString()) || [];
              
              return (
                <div 
                  key={dayIndex} 
                  className={`${styles.masterWeekView__dayColumn} 
                    ${!isWorking && !isHoliday ? styles.masterWeekView__dayColumn_nonWorking : ''}
                    ${isHoliday ? styles.masterWeekView__dayColumn_holiday : ''}
                  `}
                >
                  {allTimeSlots.map((time) => {
                    const hasSlot = daySlots.includes(time);
                    const isWorkingTime = isTimeInWorkingHours(time, daySchedule);
                    
                    return (
                      <div 
                        key={time} 
                        className={`${styles.masterWeekView__gridCell} 
                          ${!hasSlot || !isWorkingTime ? styles.masterWeekView__gridCell_nonWorking : ''}
                          ${isHoliday ? styles.masterWeekView__gridCell_holiday : ''}
                        `} 
                        style={{ height: `${CELL_HEIGHT}px` }}
                      >
                        {isHoliday && (
                          <div className={styles.masterWeekView__holidayText}>🎉 Holiday</div>
                        )}
                        {!isHoliday && !isWorking && !hasSlot && (
                          <div className={styles.masterWeekView__closedText}>Closed</div>
                        )}
                      </div>
                    );
                  })}
                  
                  {/* Бронювання */}
                  {locationTime && bookings.map(booking => {
                    const position = getSlotPosition(booking, day);
                    if (!position) return null;
                    
                    const startDate = new Date(booking.startTime);
                    const startHour = locationTime.getHours(startDate);
                    const startMinute = locationTime.getMinutes(startDate);
                    const endDate = new Date(booking.endTime);
                    const endHour = locationTime.getHours(endDate);
                    const endMinute = locationTime.getMinutes(endDate);
                    
                    return (
                      <div 
                        key={booking.id} 
                        className={`${styles.masterWeekView__bookingSlot} ${styles[`masterWeekView__bookingSlot_status_${booking.status.toLowerCase()}`]}`}
                        style={{ top: position.top, height: position.height }}
                        onClick={() => onBookingClick(booking)}
                      >
                        <div className={styles.masterWeekView__bookingTime}>
                          {`${startHour}:${String(startMinute).padStart(2, '0')} - ${endHour}:${String(endMinute).padStart(2, '0')}`}
                        </div>
                        <div className={styles.masterWeekView__bookingClient}>
                          {booking.customerName || 'Guest'}
                        </div>
                        <div className={styles.masterWeekView__bookingServices}>
                          {booking.services?.slice(0, 1).map(s => s.name).join(', ')}
                        </div>
                      </div>
                    );
                  })}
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

export default MasterWeekView;