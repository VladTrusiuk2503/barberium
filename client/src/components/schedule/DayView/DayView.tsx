// DayView.tsx
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import styles from './DayView.module.css';
import type { Booking, Master, DaySchedule, TimeSlot, Holiday } from '../../types';
import BookingSlot from '../BookingSlot/BookingSlot';
import EmptyState from '../EmptyState'; 
import { LocationTime } from '../../../utils/locationTime';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../../config/apiBaseUrl';

interface DayViewProps {
  bookings: Booking[];
  masters: Master[];
  currentDate: Date;
  selectedMasterId: number | null;
  onBookingClick: (booking: Booking) => void;
  onCellClick: (time: Date, masterId: number) => void;
  schedule: DaySchedule[];
  holidays?: Holiday[];
  locationId?: string;
  locationTime?: LocationTime;
}

const getDaySchedule = (date: Date, schedule: DaySchedule[]): DaySchedule | undefined => {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[date.getDay()];
  return schedule.find(day => day.day === dayName);
};

const timeToMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

const getTimeSlotsByZoom = (zoomLevel: number, daySchedule?: DaySchedule): number[] => {
  const slots: number[] = [];
  
  if (!daySchedule || !daySchedule.isWorking || !daySchedule.slots || daySchedule.slots.length === 0) {
    return slots;
  }

  const step = zoomLevel === 150 ? 15 : zoomLevel === 100 ? 30 : 60;
  
  daySchedule.slots.forEach((slot: TimeSlot) => {
    const startMinutes = timeToMinutes(slot.startTime);
    const endMinutes = timeToMinutes(slot.endTime);
    
    for (let time = startMinutes; time < endMinutes; time += step) {
      slots.push(time);
    }
  });

  return slots.sort((a, b) => a - b);
};

const getTimeSlotClass = (time: number, zoomLevel: number): string => {
  const minutes = time % 60;
  if (zoomLevel === 150) {
    if (minutes === 0) return styles.dayView__timeSlot_hour;
    if (minutes === 30) return styles.dayView__timeSlot_halfHour;
    return styles.dayView__timeSlot_quarterHour;
  }
  if (zoomLevel === 100) {
    if (minutes === 0) return styles.dayView__timeSlot_hour;
    if (minutes === 30) return styles.dayView__timeSlot_halfHour;
    return '';
  }
  return minutes === 0 ? styles.dayView__timeSlot_hour : '';
};

const formatTimeLabel = (time: number, zoomLevel: number): string => {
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
  return holidays.some(h => 
    h.date === dateString && 
    h.masterId === null &&
    (!locationId || h.locationId === locationId)
  );
};

// Функція для перевірки вихідного для майстра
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

const DayView: React.FC<DayViewProps> = ({
  bookings,
  masters,
  currentDate,
  selectedMasterId,
  onBookingClick,
  onCellClick,
  schedule,
  holidays: holidaysProp = [],
  locationId,
  locationTime: propLocationTime
}) => {
  const [zoomLevel, setZoomLevel] = useState(100);
  const gridBodyRef = useRef<HTMLDivElement>(null);
  const timeLabelsRef = useRef<HTMLDivElement>(null);
  const [locationTime, setLocationTime] = useState<LocationTime | null>(propLocationTime || null);
  const [isLoadingTimeZone, setIsLoadingTimeZone] = useState(!propLocationTime);
  const [holidays] = useState<Holiday[]>(holidaysProp);

  useEffect(() => {
    if (propLocationTime) {
      setLocationTime(propLocationTime);
      setIsLoadingTimeZone(false);
    }
  }, [propLocationTime]);

  const daySchedule = useMemo(() => {
    return getDaySchedule(currentDate, schedule);
  }, [currentDate, schedule]);
  
  const timeSlots = useMemo(() => {
    return getTimeSlotsByZoom(zoomLevel, daySchedule);
  }, [zoomLevel, daySchedule]);

  const visibleMasters = useMemo(() => {
    if (selectedMasterId) {
      const master = masters.find(m => m.id === selectedMasterId);
      return master ? [master] : [];
    }
    return masters;
  }, [masters, selectedMasterId]);

  // Перевірка чи день є вихідним для конкретного майстра
  const getMasterHolidayStatus = useCallback((masterId: number): boolean => {
    if (!locationTime) return false;
    return isHolidayForMaster(currentDate, masterId, holidays, locationId, locationTime);
  }, [currentDate, holidays, locationId, locationTime]);

  // Перевірка чи день є загальним вихідним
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
  
  const stepMinutes = zoomLevel === 150 ? 15 : zoomLevel === 100 ? 30 : 60;
  const pixelPerMinute = 40 / stepMinutes;

  const currentLinePosition = useMemo(() => {
    if (!isToday || !locationTime || !daySchedule?.isWorking || isGeneralHolidayForDay) {
      return { top: -1, show: false };
    }

    const nowInLocation = locationTime.getTimeInMinutes(now);
    
    if (nowInLocation < minTimeMinutes || nowInLocation > maxTimeMinutes) {
      return { top: -1, show: false };
    }

    const offsetMinutes = nowInLocation - minTimeMinutes;
    const top = offsetMinutes * pixelPerMinute;
    
    return { top, show: true };
  }, [isToday, locationTime, daySchedule, isGeneralHolidayForDay, minTimeMinutes, maxTimeMinutes, pixelPerMinute, now]);

  const handleGridClick = useCallback((timeSlotMinutes: number, masterId: number) => {
    // Якщо день загальний вихідний - не дозволяємо клікати
    if (isGeneralHolidayForDay) {
      return;
    }
    
    if (!isTimeInWorkingHours(timeSlotMinutes, daySchedule)) {
      return;
    }
    
    const isHoliday = getMasterHolidayStatus(masterId);
    if (isHoliday) {
      alert('This is a holiday! Cannot create booking.');
      return;
    }
    
    const hours = Math.floor(timeSlotMinutes / 60);
    const minutes = timeSlotMinutes % 60;
    
    const selectedTime = new Date(currentDate);
    selectedTime.setHours(hours, minutes, 0, 0);
    
    onCellClick(selectedTime, masterId);
  }, [isGeneralHolidayForDay, daySchedule, getMasterHolidayStatus, currentDate, onCellClick]);

  const handleZoom = useCallback((direction: 'in' | 'out') => {
    setZoomLevel(prev => {
      const levels = [50, 100, 150];
      if (direction === 'in') {
        return levels.find(level => level > prev) || levels[levels.length - 1];
      }
      return [...levels].reverse().find(level => level < prev) || levels[0];
    });
  }, []);

  useEffect(() => {
    const gridBody = gridBodyRef.current;
    const timeLabels = timeLabelsRef.current;
    if (!gridBody || !timeLabels) return;

    const handleScroll = () => {
      timeLabels.scrollTop = gridBody.scrollTop;
    };

    gridBody.addEventListener('scroll', handleScroll);
    return () => gridBody.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (currentLinePosition.show && currentLinePosition.top > 0 && gridBodyRef.current) {
      const container = gridBodyRef.current;
      const lineTop = currentLinePosition.top;
      const containerHeight = container.clientHeight;
      const scrollPosition = lineTop - containerHeight / 2;
      
      container.scrollTo({
        top: Math.max(0, scrollPosition),
        behavior: 'smooth'
      });
    }
  }, [currentLinePosition.show, currentLinePosition.top]);

  const getCellHeight = () => 55;

  if (isLoadingTimeZone) {
    return (
      <div className={styles.dayView}>
        <div className={styles.dayView__contentWrapper}>
          <div className={styles.dayView__loading}>Loading timezone...</div>
        </div>
      </div>
    );
  }

  // Тільки якщо немає майстрів - показуємо EmptyState
  if (masters.length === 0) {
    return (
      <div className={styles.dayView}>
        <div className={styles.dayView__contentWrapper}>
          <div className={styles.dayView__timeColumn}>
            <div className={styles.dayView__zoomHeader}>
              <div className={styles.dayView__zoomContainer}>
                <button 
                  className={styles.dayView__zoomButton} 
                  onClick={() => handleZoom('out')} 
                  disabled={zoomLevel === 50}
                >
                  −
                </button>
                <div className={styles.dayView__zoomLevel}>{zoomLevel}%</div>
                <button 
                  className={styles.dayView__zoomButton} 
                  onClick={() => handleZoom('in')} 
                  disabled={zoomLevel === 150}
                >
                  +
                </button>
              </div>
            </div>
          </div>
          <div className={styles.dayView__gridContainer}>
            <div className={styles.dayView__header} />
            <div className={`${styles.dayView__gridBody} ${styles.dayView__gridBody_empty}`} ref={gridBodyRef}>
              <EmptyState className={styles.dayView__emptyState} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.dayView}>
      <div className={styles.dayView__contentWrapper}>
        <div className={styles.dayView__timeColumn}>
          <div className={styles.dayView__zoomHeader}>
            <div className={styles.dayView__zoomContainer}>
              <button 
                className={styles.dayView__zoomButton} 
                onClick={() => handleZoom('out')} 
                disabled={zoomLevel === 50}
              >
                −
              </button>
              <div className={styles.dayView__zoomLevel}>{zoomLevel}%</div>
              <button 
                className={styles.dayView__zoomButton} 
                onClick={() => handleZoom('in')} 
                disabled={zoomLevel === 150}
              >
                +
              </button>
            </div>
          </div>
          <div className={styles.dayView__timeLabelsWrapper} ref={timeLabelsRef}>
            <div className={styles.dayView__timeLabels}>
              {timeSlots.length > 0 ? (
                timeSlots.map((time) => {
                  const isWorkingSlot = isTimeInWorkingHours(time, daySchedule);
                  return (
                    <div 
                      key={time} 
                      className={`${styles.dayView__timeLabel} ${getTimeSlotClass(time, zoomLevel)} ${!isWorkingSlot ? styles.dayView__timeLabel_nonWorking : ''}`} 
                      style={{ height: `${getCellHeight()}px` }}
                    >
                      <div className={`${styles.dayView__timeText} ${!isWorkingSlot ? styles.dayView__timeText_nonWorking : ''}`}>
                        {formatTimeLabel(time, zoomLevel)}
                      </div>
                    </div>
                  );
                })
              ) : (
                // Якщо немає time slots - показуємо стандартний час з 9 до 21
                Array.from({ length: 13 }, (_, i) => 9 * 60 + i * 60).map((time) => (
                  <div 
                    key={time} 
                    className={`${styles.dayView__timeLabel} ${styles.dayView__timeSlot_hour}`}
                    style={{ height: `${getCellHeight()}px` }}
                  >
                    <div className={styles.dayView__timeText}>
                      {formatTimeLabel(time, zoomLevel)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        
        <div className={styles.dayView__gridContainer}>
          <div className={styles.dayView__header}>
            {visibleMasters.map(master => {
              const isMasterHoliday = getMasterHolidayStatus(master.id);
              const showHoliday = isMasterHoliday || isGeneralHolidayForDay;
              
              return (
                <div 
                  key={master.id} 
                  className={`${styles.dayView__masterHeader} ${showHoliday ? styles.dayView__masterHeader_holiday : ''}`}
                >
                  <div className={styles.dayView__masterHeaderContent}>
                    <img 
                      src={resolveMediaUrl(master.avatarUrl, DEFAULT_AVATAR_PATH)} 
                      alt={master.name} 
                      className={styles.dayView__masterAvatar}
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_AVATAR_PATH;
                      }}
                    />
                    <div className={styles.dayView__masterName}>
                      {master.name}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          
          <div className={styles.dayView__gridBody} ref={gridBodyRef}>
            {currentLinePosition.show && (
              <div
                className={styles.dayView__currentLine}
                style={{
                  top: `${currentLinePosition.top}px`,
                }}
              />
            )}
            
            {visibleMasters.map(master => {
              const isMasterHoliday = getMasterHolidayStatus(master.id);
              const showHoliday = isMasterHoliday || isGeneralHolidayForDay;
              
              return (
                <div 
                  key={master.id} 
                  className={`${styles.dayView__masterColumn} ${showHoliday ? styles.dayView__masterColumn_holiday : ''}`}
                >
                  {timeSlots.length > 0 ? (
                    timeSlots.map(time => {
                      const isWorkingSlot = isTimeInWorkingHours(time, daySchedule);
                      const isBookable = isWorkingSlot && !showHoliday;
                      
                      return (
                        <div 
                          key={time} 
                          className={`${styles.dayView__gridCell} 
                            ${!isWorkingSlot || showHoliday ? styles.dayView__gridCell_nonWorking : ''} 
                            ${isBookable ? styles.dayView__gridCell_bookable : ''}
                            ${showHoliday ? styles.dayView__gridCell_holiday : ''}
                          `} 
                          style={{ height: `${getCellHeight()}px` }}
                          onClick={() => handleGridClick(time, master.id)}
                        >
                          {showHoliday && (
                            <div className={styles.dayView__holidayText}>🎉 Holiday</div>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    // Якщо немає time slots - показуємо стандартні години
                    Array.from({ length: 13 }, (_, i) => 9 * 60 + i * 60).map((time) => (
                      <div 
                        key={time} 
                        className={`${styles.dayView__gridCell} ${showHoliday ? styles.dayView__gridCell_holiday : styles.dayView__gridCell_nonWorking}`}
                        style={{ height: `${getCellHeight()}px` }}
                      >
                        {showHoliday && (
                          <div className={styles.dayView__holidayText}>🎉 Holiday</div>
                        )}
                      </div>
                    ))
                  )}
                  
                  {!showHoliday && locationTime && bookings
                    .filter(b => b.masterId === master.id)
                    .map(booking => {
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
                      
                      if (bookingDateInLocation !== currentDateInLocation) {
                        return null;
                      }
                      
                      if (!isTimeInWorkingHours(startMinutesInLocation, daySchedule)) {
                        return null;
                      }
                      
                      const offsetMinutes = startMinutesInLocation - minTimeMinutes;
                      const durationMinutes = endMinutesInLocation - startMinutesInLocation;
                      const height = durationMinutes * pixelPerMinute;
                      const top = offsetMinutes * pixelPerMinute;
                      
                      return (
                        <BookingSlot 
                          key={booking.id} 
                          booking={booking} 
                          onClick={onBookingClick} 
                          top={`${top}px`} 
                          height={`${height}px`}
                          formattedTime={`${startHourInLocation}:${String(startMinuteInLocation).padStart(2, '0')}`}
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

export default DayView;