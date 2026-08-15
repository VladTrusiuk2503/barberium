import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import styles from './WeekView.module.css';
import type { Booking, Master, DaySchedule, Holiday } from '../../types';
import FreeMasterSlot from '../FreeMasterSlot/FreeMasterSlot';
import BookingSlot from '../BookingSlot/BookingSlot';
import EmptyState from '../EmptyState';
import { LocationTime } from '../../../utils/locationTime';

interface WeekViewProps {
  bookings: Booking[];
  masters: Master[];
  currentDate: Date;
  selectedMasterId: number | null;
  onBookingClick: (booking: Booking) => void;
  onCellClick: (time: Date, masterId: number | null) => void;
  schedule: DaySchedule[];
  holidays?: Holiday[];
  locationId?: string;
  locationTime?: LocationTime;
}

const getDaySchedule = (date: Date, schedule: DaySchedule[], dayNames: string[]): DaySchedule | undefined => {
  const dayName = dayNames[date.getDay()];
  return schedule.find(day => day.day === dayName);
};

const timeToMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const isTimeInWorkingHours = (timeSlotMinutes: number, daySchedule?: DaySchedule): boolean => {
  if (!daySchedule || !daySchedule.isWorking || !daySchedule.slots) {
    return false;
  }
  
  return daySchedule.slots.some((slot: any) => {
    const start = timeToMinutes(slot.startTime);
    const end = timeToMinutes(slot.endTime);
    return timeSlotMinutes >= start && timeSlotMinutes < end;
  });
};

// Функція для перевірки, чи є день загальним вихідним
const isGeneralHoliday = (
  date: Date, 
  holidays: Holiday[], 
  locationId?: string,
  locationTime?: LocationTime
): boolean => {
  if (!locationTime) return false;
  const dateString = locationTime.getDateString(date);
  return holidays.some(h => 
    h.date === dateString && 
    h.masterId === null &&
    (!locationId || h.locationId === locationId)
  );
};

// Функція для перевірки, чи майстер має вихідний
const isHolidayForMaster = (
  date: Date, 
  masterId: number, 
  holidays: Holiday[], 
  locationId?: string,
  locationTime?: LocationTime
): boolean => {
  if (!locationTime) return false;
  const dateString = locationTime.getDateString(date);
  return holidays.some(h => 
    h.date === dateString && 
    (h.masterId === null || h.masterId === masterId) &&
    (!locationId || h.locationId === locationId)
  );
};

const WeekView: React.FC<WeekViewProps> = ({
  bookings,
  masters,
  currentDate,
  selectedMasterId,
  onBookingClick,
  onCellClick,
  schedule,
  holidays = [],
  locationId,
  locationTime: propLocationTime
}) => {
  const [zoomLevel, setZoomLevel] = useState(100);
  const cellHeight = 55;
  const stepMinutes = zoomLevel === 150 ? 15 : zoomLevel === 100 ? 30 : 60;
  const pixelPerMinute = cellHeight / stepMinutes;
  const gridBodyRef = useRef<HTMLDivElement>(null);
  const timeLabelsRef = useRef<HTMLDivElement>(null);
  const [locationTime, setLocationTime] = useState<LocationTime | null>(propLocationTime ?? null);
  const [isLoadingTimeZone, setIsLoadingTimeZone] = useState(!propLocationTime);

  useEffect(() => {
    if (propLocationTime) {
      setLocationTime(propLocationTime);
      setIsLoadingTimeZone(false);
    }
  }, [propLocationTime]);

  const dayNames = useMemo(() => 
    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], 
  []);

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
    return getDaySchedule(date, schedule, dayNames);
  }, [schedule, dayNames]);

  const { allTimeSlots, slotsByDay } = useMemo(() => {
    const slotsByDayMap = new Map<string, number[]>();
    const allSlotsSet = new Set<number>();
    const step = zoomLevel === 150 ? 15 : zoomLevel === 100 ? 30 : 60;

    days.forEach(day => {
      const daySchedule = getDayScheduleCached(day);
      const daySlots: number[] = [];

      if (daySchedule?.isWorking && daySchedule.slots.length > 0) {
        daySchedule.slots.forEach(slot => {
          const startMinutes = timeToMinutes(slot.startTime);
          const endMinutes = timeToMinutes(slot.endTime);
          for (let time = startMinutes; time < endMinutes; time += step) {
            daySlots.push(time);
            allSlotsSet.add(time);
          }
        });
      }
      slotsByDayMap.set(day.toDateString(), daySlots);
    });

    // Fallback time axis only — do not mark days as working when schedule has no slots
    if (allSlotsSet.size === 0) {
      for (let time = 8 * 60; time <= 20 * 60; time += step) {
        allSlotsSet.add(time);
      }
    }

    return {
      allTimeSlots: Array.from(allSlotsSet).sort((a, b) => a - b),
      slotsByDay: slotsByDayMap
    };
  }, [days, getDayScheduleCached, zoomLevel]);

  const isSlotInDay = useCallback((day: Date, timeSlot: number): boolean => {
    const daySlots = slotsByDay.get(day.toDateString());
    return daySlots?.includes(timeSlot) || false;
  }, [slotsByDay]);

const getDayBookings = useCallback((day: Date, timeSlotMinutes: number): Booking[] => {
  if (!locationTime) return [];
  
  const start = new Date(day);
  start.setHours(Math.floor(timeSlotMinutes / 60), timeSlotMinutes % 60, 0, 0);
  const end = new Date(start.getTime() + 30 * 60000);

  return bookings.filter(b => {
    const bookingStart = new Date(b.startTime);
    const bookingEnd = new Date(b.endTime);
    
    // Отримуємо дату бронювання в локальному часі
    const bookingDateInLocation = locationTime.getDateString(bookingStart);
    const dayDateInLocation = locationTime.getDateString(day);
    
    // Спочатку перевіряємо, чи це той самий день
    if (bookingDateInLocation !== dayDateInLocation) {
      return false;
    }
    
    // Потім перевіряємо час
    const bookingStartInLocation = locationTime.getTimeInMinutes(bookingStart);
    const bookingEndInLocation = locationTime.getTimeInMinutes(bookingEnd);
    const currentStartInLocation = timeSlotMinutes;
    const currentEndInLocation = currentStartInLocation + 30;
    
    return bookingStartInLocation < currentEndInLocation && bookingEndInLocation > currentStartInLocation;
  });
}, [bookings, locationTime]);

  const getCellInfo = useCallback((day: Date, timeSlotMinutes: number) => {
    const hasSlot = isSlotInDay(day, timeSlotMinutes);
    
    if (!hasSlot) {
      return {
        hasSlot: false,
        freeMasters: [],
        bookingsInSlot: [],
        isWorking: false,
        isHoliday: false
      };
    }

    const bookingsInSlot = getDayBookings(day, timeSlotMinutes);
    const busyMasterIds = new Set(bookingsInSlot.map(b => b.masterId));
    
    // Перевіряємо, чи день є загальним вихідним
    const isGeneralHolidayForDay = isGeneralHoliday(day, holidays, locationId, locationTime || undefined);
    
    // Фільтруємо майстрів, враховуючи holidays
    const freeMasters = masters.filter(m => {
      const isBusy = busyMasterIds.has(m.id);
      const isMasterHoliday = isHolidayForMaster(day, m.id, holidays, locationId, locationTime || undefined);
      return !isBusy && !isMasterHoliday;
    });

    // День вважається вихідним, якщо:
    const isHoliday = isGeneralHolidayForDay || 
      (selectedMasterId !== null && isHolidayForMaster(day, selectedMasterId, holidays, locationId, locationTime || undefined)) ||
      (freeMasters.length === 0 && masters.length > 0 && masters.every(m => isHolidayForMaster(day, m.id, holidays, locationId, locationTime || undefined)));

    return {
      hasSlot: true,
      freeMasters,
      bookingsInSlot,
      isWorking: true,
      isHoliday
    };
  }, [isSlotInDay, getDayBookings, masters, selectedMasterId, holidays, locationId, locationTime]);

  const getSlotPosition = useCallback((booking: Booking, day: Date): { top: string; height: string } | null => {
    if (!locationTime || allTimeSlots.length === 0) return null;

    const startDate = new Date(booking.startTime);
    const endDate = new Date(booking.endTime);

    const bookingDateInLocation = locationTime.getDateString(startDate);
    const dayDateInLocation = locationTime.getDateString(day);
    if (bookingDateInLocation !== dayDateInLocation) return null;

    const startMinutes = locationTime.getTimeInMinutes(startDate);
    const endMinutes = locationTime.getTimeInMinutes(endDate);
    const gridStart = allTimeSlots[0];
    const gridEnd = allTimeSlots[allTimeSlots.length - 1] + stepMinutes;

    if (startMinutes >= gridEnd || endMinutes <= gridStart) return null;

    const offsetMinutes = startMinutes - gridStart;
    const durationMinutes = endMinutes - startMinutes;

    return {
      top: `${offsetMinutes * pixelPerMinute}px`,
      height: `${Math.max(durationMinutes * pixelPerMinute, 22)}px`,
    };
  }, [allTimeSlots, locationTime, pixelPerMinute, stepMinutes]);

  const currentLinePosition = useMemo(() => {
    if (!isCurrentWeek || currentDayIndex < 0 || allTimeSlots.length === 0 || !locationTime) {
      return { top: -1 };
    }

    const nowInLocation = locationTime.getTimeInMinutes(now);
    const firstSlot = allTimeSlots[0];
    const lastSlot = allTimeSlots[allTimeSlots.length - 1] + stepMinutes;

    if (nowInLocation < firstSlot || nowInLocation > lastSlot) {
      return { top: -1 };
    }

    const top = (nowInLocation - firstSlot) * pixelPerMinute;
    return { top };
  }, [isCurrentWeek, currentDayIndex, allTimeSlots, now, locationTime, pixelPerMinute, stepMinutes]);

  const handleCellClick = useCallback((day: Date, timeSlotMinutes: number) => {
    if (!isSlotInDay(day, timeSlotMinutes)) return;
    
    const hours = Math.floor(timeSlotMinutes / 60);
    const minutes = timeSlotMinutes % 60;
    const selectedTime = new Date(day);
    selectedTime.setHours(hours, minutes, 0, 0);
    
    // Перевірка на holiday перед створенням бронювання
    if (selectedMasterId !== null && locationTime) {
      if (isHolidayForMaster(selectedTime, selectedMasterId, holidays, locationId, locationTime)) {
        alert('This is a holiday! Cannot create booking.');
        return;
      }
    }
    
    onCellClick(selectedTime, selectedMasterId);
  }, [isSlotInDay, onCellClick, selectedMasterId, holidays, locationId, locationTime]);

  const isCurrentDay = useCallback((day: Date) => {
    if (!locationTime) return day.toDateString() === now.toDateString();
    return locationTime.getDateString(day) === locationTime.getDateString(now);
  }, [now, locationTime]);

  useEffect(() => {
    const gridBody = gridBodyRef.current;
    const timeLabels = timeLabelsRef.current;
    if (!gridBody || !timeLabels) return;

    const handleScroll = () => {
      timeLabels.scrollTop = gridBody.scrollTop;
    };

    gridBody.addEventListener('scroll', handleScroll);
    return () => gridBody.removeEventListener('scroll', handleScroll);
  }, [isLoadingTimeZone, masters.length, allTimeSlots.length]);

  const handleZoom = useCallback((direction: 'in' | 'out') => {
    setZoomLevel(prev => {
      const allowedLevels = [50, 100, 150];
      if (direction === 'in') {
        return allowedLevels.find(level => level > prev) || allowedLevels[allowedLevels.length - 1];
      } else {
        return [...allowedLevels].reverse().find(level => level < prev) || allowedLevels[0];
      }
    });
  }, []);

  // Показуємо лоадер
  if (isLoadingTimeZone) {
    return (
      <div className={styles.weekView}>
        <div className={styles.weekView__contentWrapper}>
          <div className={styles.weekView__loading}>Loading timezone...</div>
        </div>
      </div>
    );
  }

  // Match DayView: empty state only when there are no barbers
  const isEmptyState = masters.length === 0;

  if (isEmptyState) {
    return (
      <div className={styles.weekView}>
        <div className={styles.weekView__contentWrapper}>
          <div className={styles.weekView__timeColumn}>
            <div className={styles.weekView__zoomHeader}>
              <div className={styles.weekView__zoomContainer}>
                <button
                  className={styles.weekView__zoomButton}
                  onClick={() => handleZoom('out')}
                  disabled={zoomLevel === 50}
                >
                  −
                </button>
                <div className={styles.weekView__zoomLevel}>
                  {zoomLevel}%
                </div>
                <button
                  className={styles.weekView__zoomButton}
                  onClick={() => handleZoom('in')}
                  disabled={zoomLevel === 150}
                >
                  +
                </button>
              </div>
            </div>
            {allTimeSlots.map((time) => (
              <div
                key={time}
                className={`
                  ${styles.weekView__timeLabel} 
                  ${getTimeSlotClass(time, zoomLevel)}
                `}
                style={{ height: `${cellHeight}px` }}
              >
                <div className={styles.weekView__timeText}>
                  {formatTimeLabel(time, zoomLevel)}
                </div>
              </div>
            ))}
          </div>
          <div className={styles.weekView__gridContainer}>
            <div className={styles.weekView__header}>
              {days.map((day, index) => {
                const daySchedule = getDayScheduleCached(day);
                const isHolidayDay = locationTime && isGeneralHoliday(day, holidays, locationId, locationTime);
                const isNonWorkingDay = !daySchedule?.isWorking && !isHolidayDay;
                
                return (
                  <div
                    key={index}
                    className={`
                      ${styles.weekView__dayHeader}
                      ${isCurrentDay(day) ? styles.weekView__dayHeader_current : ''}
                      ${!daySchedule?.isWorking ? styles.weekView__dayHeader_nonWorking : ''}
                      ${isHolidayDay ? styles.weekView__dayHeader_holiday : ''}
                    `}
                  >
                    <span className={styles.weekView__dayName}>
                      {day.toLocaleDateString('en-US', { weekday: 'short' })}
                    </span>
                    <span className={styles.weekView__dayDate}>
                      {day.getDate()}
                      {isHolidayDay && <span className={styles.weekView__holidayIcon}>🎉</span>}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className={styles.weekView__gridBody} ref={gridBodyRef}>
              <EmptyState />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.weekView}>
      <div className={styles.weekView__contentWrapper}>
        <div className={styles.weekView__timeColumn}>
          <div className={styles.weekView__zoomHeader}>
            <div className={styles.weekView__zoomContainer}>
              <button
                className={styles.weekView__zoomButton}
                onClick={() => handleZoom('out')}
                disabled={zoomLevel === 50}
              >
                −
              </button>
              <div className={styles.weekView__zoomLevel}>
                {zoomLevel}%
              </div>
              <button
                className={styles.weekView__zoomButton}
                onClick={() => handleZoom('in')}
                disabled={zoomLevel === 150}
              >
                +
              </button>
            </div>
          </div>
          <div className={styles.weekView__timeLabelsWrapper} ref={timeLabelsRef}>
            <div className={styles.weekView__timeLabels}>
          {allTimeSlots.map((time) => (
            <div
              key={time}
              className={`
                ${styles.weekView__timeLabel} 
                ${getTimeSlotClass(time, zoomLevel)}
              `}
              style={{ height: `${cellHeight}px` }}
            >
              <div className={styles.weekView__timeText}>
                {formatTimeLabel(time, zoomLevel)}
              </div>
            </div>
          ))}
            </div>
          </div>
        </div>
        <div className={styles.weekView__gridContainer}>
          <div className={styles.weekView__header}>
            {days.map((day, index) => {
              const daySchedule = getDayScheduleCached(day);
              const isHolidayDay = locationTime && isGeneralHoliday(day, holidays, locationId, locationTime);
              const isNonWorkingDay = !daySchedule?.isWorking && !isHolidayDay;
              
              return (
                <div
                  key={index}
                  className={`
                    ${styles.weekView__dayHeader}
                    ${isCurrentDay(day) ? styles.weekView__dayHeader_current : ''}
                    ${!daySchedule?.isWorking ? styles.weekView__dayHeader_nonWorking : ''}
                    ${isHolidayDay ? styles.weekView__dayHeader_holiday : ''}
                  `}
                >
                  <span className={styles.weekView__dayName}>
                    {day.toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                  <span className={styles.weekView__dayDate}>
                    {day.getDate()}
                    {isHolidayDay && <span className={styles.weekView__holidayIcon}>🎉</span>}
                  </span>
                </div>
              );
            })}
          </div>
          <div className={styles.weekView__gridBody} ref={gridBodyRef}>
            {currentLinePosition.top >= 0 && (
              <div
                className={styles.weekView__currentLine}
                style={{
                  top: `${currentLinePosition.top}px`,
                }}
              />
            )}
            {days.map((day, dayIndex) => {
              const daySchedule = getDayScheduleCached(day);
              const isHolidayDay = locationTime && isGeneralHoliday(day, holidays, locationId, locationTime);
              const isNonWorkingDay = !daySchedule?.isWorking && !isHolidayDay;
              
              return (
                <div
                  key={dayIndex}
                  className={`
                    ${styles.weekView__dayColumn}
                    ${!daySchedule?.isWorking ? styles.weekView__dayColumn_nonWorking : ''}
                    ${isHolidayDay ? styles.weekView__dayColumn_holiday : ''}
                  `}
                >
                  {allTimeSlots.map((timeSlot) => {
                    const cellInfo = getCellInfo(day, timeSlot);
                    
                    const showFreeMasterSlot = cellInfo.hasSlot && selectedMasterId === null;
                    const hasFreeMasters = cellInfo.freeMasters.length > 0;
                    const isBookable = cellInfo.hasSlot &&
                      hasFreeMasters &&
                      selectedMasterId !== null &&
                      !cellInfo.isHoliday &&
                      !isNonWorkingDay;
                    
                    const shouldShowNoFreeMasters = cellInfo.hasSlot && 
                                                    selectedMasterId === null && 
                                                    !hasFreeMasters && 
                                                    !cellInfo.isHoliday;

                    return (
                      <div
                        key={`${dayIndex}-${timeSlot}`}
                        className={`
                          ${styles.weekView__gridCell}
                          ${!cellInfo.hasSlot ? styles.weekView__gridCell_nonWorking : ''}
                          ${shouldShowNoFreeMasters ? styles.weekView__gridCell_noFreeMasters : ''}
                          ${isBookable ? styles.weekView__gridCell_bookable : ''}
                          ${cellInfo.isHoliday ? styles.weekView__gridCell_holiday : ''}
                          ${isNonWorkingDay ? styles.weekView__gridCell_nonWorkingDay : ''}
                        `}
                        style={{ height: `${cellHeight}px` }}
                        onClick={() => {
                          if (cellInfo.hasSlot && hasFreeMasters && !cellInfo.isHoliday && !isNonWorkingDay) {
                            handleCellClick(day, timeSlot);
                          }
                        }}
                      >
                        {cellInfo.isHoliday && (
                          <div className={styles.weekView__holidayText}>🎉 Holiday</div>
                        )}
                        
                        {showFreeMasterSlot && !cellInfo.isHoliday && !isNonWorkingDay && (
                          <FreeMasterSlot
                            masters={cellInfo.freeMasters}
                            count={cellInfo.freeMasters.length}
                            isEmpty={!hasFreeMasters}
                            onClick={(e) => { 
                              e.stopPropagation(); 
                              if (hasFreeMasters && !cellInfo.isHoliday && !isNonWorkingDay) {
                                handleCellClick(day, timeSlot); 
                              }
                            }}
                          />
                        )}
                      </div>
                    );
                  })}

                  {selectedMasterId !== null && locationTime && bookings
                    .filter(b => {
                      const bookingDate = new Date(b.startTime);
                      const bookingDateInLocation = locationTime.getDateString(bookingDate);
                      const dayDateInLocation = locationTime.getDateString(day);
                      return bookingDateInLocation === dayDateInLocation && 
                             b.masterId === selectedMasterId;
                    })
                    .map(booking => {
                      const position = getSlotPosition(booking, day);
                      if (!position) return null;

                      const startDate = new Date(booking.startTime);
                      const startHour = locationTime.getHours(startDate);
                      const startMinute = locationTime.getMinutes(startDate);
                      const formattedTime = `${startHour}:${String(startMinute).padStart(2, '0')}`;

                      return (
                        <BookingSlot
                          key={booking.id}
                          booking={booking}
                          onClick={onBookingClick}
                          top={position.top}
                          height={position.height}
                          formattedTime={formattedTime}
                        />
                      );
                    })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

const getTimeSlotClass = (time: number, zoomLevel: number) => {
  const minutes = time % 60;
  if (zoomLevel === 150) {
    if (minutes === 0) return styles.weekView__timeSlot_hour;
    if (minutes === 30) return styles.weekView__timeSlot_halfHour;
    return styles.weekView__timeSlot_quarterHour;
  }
  if (zoomLevel === 100) {
    if (minutes === 0) return styles.weekView__timeSlot_hour;
    if (minutes === 30) return styles.weekView__timeSlot_halfHour;
    return '';
  }
  return styles.weekView__timeSlot_hour;
};

const formatTimeLabel = (time: number, zoomLevel: number) => {
  const hours = Math.floor(time / 60);
  const minutes = time % 60;
  const period = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 || 12; 

  if (zoomLevel === 150) {
    if (minutes === 0) return `${hours12}:00 ${period}`;
    if (minutes === 15) return `${hours12}:15 ${period}`;
    if (minutes === 30) return `${hours12}:30 ${period}`;
    if (minutes === 45) return `${hours12}:45 ${period}`;
    return `${hours12}:${minutes.toString().padStart(2, '0')} ${period}`;
  }

  if (zoomLevel === 100) {
    if (minutes === 0) return `${hours12}:00 ${period}`;
    if (minutes === 30) return `${hours12}:30 ${period}`;
    return '';
  }

  return minutes === 0 ? `${hours12}:00 ${period}` : '';
};

export default WeekView;