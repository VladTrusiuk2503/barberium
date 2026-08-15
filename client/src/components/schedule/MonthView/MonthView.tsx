import React, { useMemo, useState, useEffect } from "react";
import styles from "./MonthView.module.css";
import { type Booking, BookingStatus, type Holiday } from "../../types";
import EmptyState from '../EmptyState';
import { LocationTime } from '../../../utils/locationTime';
import { fetchCurrentLocation } from '../../../api/locationApi';

interface MonthViewProps {
  bookings: Booking[];
  currentDate: Date;
  onMonthDayClick: (date: Date) => void;
  hasBarbers?: boolean;
  hasServices?: boolean;
  holidays?: Holiday[];
  locationId?: string;
}

interface DailySummary {
  date: Date;
  total: number;
  statusCounts: Record<BookingStatus, number>;
  isHoliday: boolean;
}

const MonthView: React.FC<MonthViewProps> = ({
  bookings,
  currentDate,
  onMonthDayClick,
  hasBarbers = true,
  hasServices = true,
  holidays = [],
  locationId,
}) => {
  const [locationTime, setLocationTime] = useState<LocationTime | null>(null);
  const [isLoadingTimeZone, setIsLoadingTimeZone] = useState(true);

  // Завантажуємо часовий пояс локації
  useEffect(() => {
    const loadTimeZone = async () => {
      if (locationId) {
        try {
          const location = await fetchCurrentLocation();
          setLocationTime(new LocationTime(location.timeZone));
        } catch (error) {
          console.error('Failed to load location timezone:', error);
        } finally {
          setIsLoadingTimeZone(false);
        }
      } else {
        setIsLoadingTimeZone(false);
      }
    };
    
    loadTimeZone();
  }, [locationId]);

  // Функція перевірки, чи є день святковим (з урахуванням часового поясу)
  const isDayHoliday = useMemo(() => {
    return (date: Date): boolean => {
      if (!locationTime) return false;
      const dateString = locationTime.getDateString(date);
      return holidays.some(h => 
        h.date === dateString && 
        h.masterId === null &&
        (!locationId || h.locationId === locationId)
      );
    };
  }, [holidays, locationId, locationTime]);

  // Отримуємо дати місяця з урахуванням часового поясу
  const daysInMonth = useMemo(() => {
    // Отримуємо рік, місяць з currentDate в часовому поясі локації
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
        };
      }
      
      summary[dayKey].total++;
      summary[dayKey].statusCounts[b.status]++;
    });
    
    // Додаємо дні, які є holidays але не мають бронювань
    daysInMonth.forEach(({ date }) => {
      if (!locationTime) return;
      const dayKey = locationTime.getDateString(date);
      if (!summary[dayKey] && isDayHoliday(date)) {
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
          isHoliday: true,
        };
      }
    });
    
    return summary;
  }, [bookings, daysInMonth, isDayHoliday, locationTime]);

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

  const isCalendarNotReady = !hasBarbers || !hasServices;

  if (isLoadingTimeZone) {
    return (
      <div className={styles.monthView}>
        <div className={styles.monthView__loading}>Loading timezone...</div>
      </div>
    );
  }

  if (isCalendarNotReady) {
    return (
      <div className={styles.monthView}>
        <div className={styles.monthView__header}>
          {weekDays.map((day) => (
            <div key={day} className={styles.monthView__weekday}>
              {day}
            </div>
          ))}
        </div>
        <div className={styles.monthView__grid}>
          {daysInMonth.map(({ date, isCurrentMonth }, index) => (
            <div
              key={index}
              className={`${styles.monthView__cell} ${
                !isCurrentMonth ? styles.monthView__cell_inactive : ""
              }`}
            >
              <div className={styles.monthView__dateNumber}>
                {date.getDate()}
              </div>
            </div>
          ))}
          <EmptyState />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.monthView}>
      <div className={styles.monthView__header}>
        {weekDays.map((day) => (
          <div key={day} className={styles.monthView__weekday}>
            {day}
          </div>
        ))}
      </div>
      <div className={styles.monthView__grid}>
        {daysInMonth.map(({ date, isCurrentMonth }, index) => {
          if (!locationTime) return null;
          
          const dayKey = locationTime.getDateString(date);
          const summary = bookingSummary[dayKey] || null;
          const isToday = dayKey === todayKey;
          const nonZeroStatuses = summary ? getNonZeroStatuses(summary.statusCounts) : [];
          const isHolidayDay = summary?.isHoliday || false;

          return (
            <div
              key={index}
              className={`${styles.monthView__cell} ${
                !isCurrentMonth ? styles.monthView__cell_inactive : ""
              } ${isToday ? styles.monthView__cell_today : ""}
              ${isHolidayDay ? styles.monthView__cell_holiday : ""}`}
              onClick={() => isCurrentMonth && onMonthDayClick(date)}
            >
              <div className={styles.monthView__dateNumber}>
                {date.getDate()}
                {isHolidayDay && <span className={styles.monthView__holidayBadge}>🎉</span>}
              </div>
              {isHolidayDay && summary?.total === 0 && (
                <div className={styles.monthView__holidayLabel}>
                  Holiday
                </div>
              )}
              {summary && summary.total > 0 && (
                <div className={styles.monthView__summary}>
                  <div className={styles.monthView__totalBookings}>
                    {summary.total} {summary.total === 1 ? 'booking' : 'bookings'}
                  </div>
                  {nonZeroStatuses.length > 0 && (
                    <div className={styles.monthView__statusSquares}>
                      {nonZeroStatuses.map(({ status, count }) => (
                        <div
                          key={status}
                          className={`${styles.monthView__statusSquare} ${
                            styles[`monthView__statusSquare_status_${status.toLowerCase()}`]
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

export default MonthView;