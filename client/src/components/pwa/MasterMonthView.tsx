
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import styles from './MasterMonthView.module.css';
import type { Booking, Holiday, DaySchedule } from '../types';
import { BookingStatus } from '../types';
import { LocationTime } from '../../utils/locationTime';

interface MasterMonthViewProps {
  bookings: Booking[];
  currentDate: Date;
  onMonthDayClick: (date: Date) => void;
  schedule: DaySchedule[];
  holidays?: Holiday[];
  locationId?: string;
  locationTime?: LocationTime;
}

interface DailySummary {
  date: Date;
  total: number;
  statusCounts: Record<BookingStatus, number>;
  isHoliday: boolean;
  isWorking: boolean;
}

const getDaySchedule = (date: Date, schedule: DaySchedule[]): DaySchedule | undefined => {
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = dayNames[date.getDay()];
  return schedule.find(day => day.day === dayName);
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
    (!locationId || h.locationId === locationId)
  );
};

const MasterMonthView: React.FC<MasterMonthViewProps> = ({
  bookings,
  currentDate,
  onMonthDayClick,
  schedule,
  holidays = [],
  locationId,
  locationTime: propLocationTime
}) => {
  const [locationTime, setLocationTime] = useState<LocationTime | null>(propLocationTime || null);
  const [isLoadingTimeZone, setIsLoadingTimeZone] = useState(!propLocationTime);

  useEffect(() => {
    if (propLocationTime) {
      setLocationTime(propLocationTime);
      setIsLoadingTimeZone(false);
    }
  }, [propLocationTime]);

  // Функція перевірки, чи є день робочим
  const isDayWorking = useCallback((date: Date): boolean => {
    const daySchedule = getDaySchedule(date, schedule);
    return daySchedule?.isWorking === true && daySchedule.slots?.length > 0;
  }, [schedule]);

  // Функція перевірки, чи є день святковим
  const isDayHoliday = useCallback((date: Date): boolean => {
    if (!locationTime) return false;
    return isGeneralHoliday(date, holidays, locationId, locationTime);
  }, [holidays, locationId, locationTime]);

  // Отримуємо дати місяця з урахуванням часового поясу
  const daysInMonth = useMemo(() => {
    let year: number, month: number;
    
    if (locationTime) {
      year = locationTime.getFullYear(currentDate);
      month = locationTime.getMonth(currentDate);
    } else {
      year = currentDate.getFullYear();
      month = currentDate.getMonth();
    }
    
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    let startDayIndex = firstDay.getDay();
    startDayIndex = startDayIndex === 0 ? 6 : startDayIndex - 1;

    const days = [];

    for (let i = startDayIndex; i > 0; i--) {
      const prevDay = new Date(firstDay);
      prevDay.setDate(firstDay.getDate() - i);
      days.push({ date: prevDay, isCurrentMonth: false });
    }

    for (let i = 1; i <= lastDay.getDate(); i++) {
      const currentDay = new Date(year, month, i);
      days.push({ date: currentDay, isCurrentMonth: true });
    }

    while (days.length % 7 !== 0) {
      const nextDay: Date = new Date(days[days.length - 1].date);
      nextDay.setDate(nextDay.getDate() + 1);
      days.push({ date: nextDay, isCurrentMonth: false });
    }

    return days;
  }, [currentDate, locationTime]);

  const bookingSummary: Record<string, DailySummary> = useMemo(() => {
    const summary: Record<string, DailySummary> = {};
    
    if (!locationTime) return summary;
    
    bookings.forEach((b) => {
      const bookingDate = new Date(b.startTime);
      const dayKey = locationTime.getDateString(bookingDate);
      
      if (!summary[dayKey]) {
        summary[dayKey] = {
          date: new Date(
            locationTime.getFullYear(bookingDate),
            locationTime.getMonth(bookingDate),
            locationTime.getDate(bookingDate)
          ),
          total: 0,
          statusCounts: {
            [BookingStatus.Pending]: 0,
            [BookingStatus.Confirmed]: 0,
            [BookingStatus.Completed]: 0,
            [BookingStatus.Cancelled]: 0,
            [BookingStatus.NoShow]: 0,
          },
          isHoliday: isDayHoliday(bookingDate),
          isWorking: isDayWorking(bookingDate)
        };
      }
      
      summary[dayKey].total++;
      summary[dayKey].statusCounts[b.status]++;
    });
    
    // Додаємо дні, які є holidays або не робочі, але не мають бронювань
    daysInMonth.forEach(({ date }) => {
      if (!locationTime) return;
      const dayKey = locationTime.getDateString(date);
      if (!summary[dayKey]) {
        summary[dayKey] = {
          date: date,
          total: 0,
          statusCounts: {
            [BookingStatus.Pending]: 0,
            [BookingStatus.Confirmed]: 0,
            [BookingStatus.Completed]: 0,
            [BookingStatus.Cancelled]: 0,
            [BookingStatus.NoShow]: 0,
          },
          isHoliday: isDayHoliday(date),
          isWorking: isDayWorking(date)
        };
      }
    });
    
    return summary;
  }, [bookings, daysInMonth, isDayHoliday, isDayWorking, locationTime]);

  const getNonZeroStatuses = (statusCounts: Record<BookingStatus, number>) => {
    const allStatuses = [
      { status: BookingStatus.Confirmed, count: statusCounts[BookingStatus.Confirmed] },
      { status: BookingStatus.Completed, count: statusCounts[BookingStatus.Completed] },
      { status: BookingStatus.Pending, count: statusCounts[BookingStatus.Pending] },
      { status: BookingStatus.Cancelled, count: statusCounts[BookingStatus.Cancelled] },
      { status: BookingStatus.NoShow, count: statusCounts[BookingStatus.NoShow] },
    ];
    return allStatuses.filter(item => item.count > 0);
  };

  const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  
  // Отримуємо сьогоднішню дату в часовому поясі локації
  const getTodayKey = (): string => {
    if (!locationTime) return new Date().toDateString();
    const now = new Date();
    return locationTime.getDateString(now);
  };
  
  const todayKey = getTodayKey();

  if (isLoadingTimeZone) {
    return (
      <div className={styles.masterMonthView}>
        <div className={styles.masterMonthView__loading}>Loading timezone...</div>
      </div>
    );
  }

  return (
    <div className={styles.masterMonthView}>
      <div className={styles.masterMonthView__header}>
        {weekDays.map((day) => (
          <div key={day} className={styles.masterMonthView__weekday}>
            {day}
          </div>
        ))}
      </div>
      <div className={styles.masterMonthView__grid}>
        {daysInMonth.map(({ date, isCurrentMonth }, index) => {
          if (!locationTime) return null;
          
          const dayKey = locationTime.getDateString(date);
          const summary = bookingSummary[dayKey];
          const isToday = dayKey === todayKey;
          const isHolidayDay = summary?.isHoliday || false;
          const isWorkingDay = summary?.isWorking || false;
          const hasBookings = summary && summary.total > 0;
          const nonZeroStatuses = summary ? getNonZeroStatuses(summary.statusCounts) : [];
          
          // Визначаємо, чи день клікабельний (тільки якщо він робочий і не вихідний)
          const isClickable = isCurrentMonth && isWorkingDay && !isHolidayDay;

          return (
            <div
              key={index}
              className={`${styles.masterMonthView__cell} 
                ${!isCurrentMonth ? styles.masterMonthView__cell_inactive : ""}
                ${isToday ? styles.masterMonthView__cell_today : ""}
                ${isHolidayDay ? styles.masterMonthView__cell_holiday : ""}
                ${!isWorkingDay && !isHolidayDay && isCurrentMonth ? styles.masterMonthView__cell_nonWorking : ""}
                ${isClickable ? styles.masterMonthView__cell_clickable : ""}
              `}
              onClick={() => isClickable && onMonthDayClick(date)}
            >
              <div className={styles.masterMonthView__dateNumber}>
                {date.getDate()}
                {isHolidayDay && <span className={styles.masterMonthView__holidayBadge}>🎉</span>}
                {!isWorkingDay && !isHolidayDay && isCurrentMonth && (
                  <span className={styles.masterMonthView__offBadge}>🔴</span>
                )}
              </div>
              
              {isHolidayDay && !hasBookings && (
                <div className={styles.masterMonthView__holidayLabel}>
                  Holiday
                </div>
              )}
              
              {!isWorkingDay && !isHolidayDay && isCurrentMonth && !hasBookings && (
                <div className={styles.masterMonthView__offLabel}>
                  Day Off
                </div>
              )}
              
              {hasBookings && (
                <div className={styles.masterMonthView__summary}>
                  <div className={styles.masterMonthView__totalBookings}>
                    {summary.total} {summary.total === 1 ? 'booking' : 'bookings'}
                  </div>
                  {nonZeroStatuses.length > 0 && (
                    <div className={styles.masterMonthView__statusSquares}>
                      {nonZeroStatuses.map(({ status, count }) => (
                        <div
                          key={status}
                          className={`${styles.masterMonthView__statusSquare} ${
                            styles[`masterMonthView__statusSquare_status_${status.toLowerCase()}`]
                          }`}
                          title={`${status}: ${count}`}
                        >
                          {count}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MasterMonthView;