import React, { useMemo } from 'react';
import styles from './HolidayCalendar.module.css';
import type { Holiday } from '../../types';

interface HolidayCalendarProps {
    currentHolidays: Holiday[];
    onHolidayToggle: (date: string) => void;
    currentMonth: Date;
    onMonthChange: (newMonth: Date) => void;
    disabled?: boolean;
}

// Функція для отримання дати в UTC без зміщення
const getUTCDateString = (year: number, month: number, day: number): string => {
    // Створюємо дату в UTC (важливо: month від 0 до 11)
    const utcDate = new Date(Date.UTC(year, month, day));
    return utcDate.toISOString().split('T')[0];
};

// Функція для отримання локальної дати з UTC рядка
const getLocalDateFromUTCString = (utcDateString: string): Date => {
    const [year, month, day] = utcDateString.split('-').map(Number);
    // Створюємо дату в локальному часі, але з фіксованими значеннями
    return new Date(year, month - 1, day);
};

const generateCalendar = (year: number, month: number) => {
    // Використовуємо UTC для визначення першого дня місяця
    const firstDayOfMonth = new Date(Date.UTC(year, month, 1));
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    let startDayOfWeek = firstDayOfMonth.getUTCDay();
    // Конвертуємо з неділі (0) в понеділок (0)
    startDayOfWeek = startDayOfWeek === 0 ? 6 : startDayOfWeek - 1;
    
    const calendar = [];
    let day = 1;
    
    for (let i = 0; i < 6; i++) {
        const week = [];
        for (let j = 0; j < 7; j++) {
            if (i === 0 && j < startDayOfWeek) {
                week.push(null);
            } else if (day > daysInMonth) {
                week.push(null);
            } else {
                // Зберігаємо дату в UTC форматі YYYY-MM-DD
                const dateString = getUTCDateString(year, month, day);
                week.push({ day: day, dateString });
                day++;
            }
        }
        calendar.push(week);
        if (day > daysInMonth && i >= 3) break;
    }
    
    while (calendar.length < 6) {
        calendar.push(Array(7).fill(null));
    }
    
    return calendar;
};

const HolidayCalendar: React.FC<HolidayCalendarProps> = ({ 
    currentHolidays, 
    onHolidayToggle, 
    currentMonth, 
    onMonthChange,
    disabled = false // Додаємо disabled з значенням за замовчуванням false
}) => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const calendarData = useMemo(() => generateCalendar(year, month), [year, month]);
    
    // Створюємо Set з дат, які є вихідними (вже в UTC форматі)
    const holidaySet = useMemo(() => new Set(currentHolidays.map(h => h.date)), [currentHolidays]);
    
    const handleMonthChange = (direction: number) => {
        if (disabled) return; // Також блокуємо зміну місяця під час збереження
        const newDate = new Date(currentMonth);
        newDate.setMonth(currentMonth.getMonth() + direction);
        onMonthChange(newDate);
    };
    
    const monthName = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const dayNames = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    
    return (
        <div className={styles.calendarWrapper}>
            <div className={styles.header}>
                <button 
                    onClick={() => handleMonthChange(-1)} 
                    className={styles.navButton}
                    disabled={disabled} // Додаємо disabled для кнопок
                >
                    &lt;
                </button>
                <h3 className={styles.monthTitle}>{monthName}</h3>
                <button 
                    onClick={() => handleMonthChange(1)} 
                    className={styles.navButton}
                    disabled={disabled} // Додаємо disabled для кнопок
                >
                    &gt;
                </button>
            </div>
            <div className={styles.grid}>
                {dayNames.map(day => (
                    <div key={day} className={styles.dayOfWeek}>{day}</div>
                ))}
                {calendarData.map((week, weekIndex) => (
                    <React.Fragment key={weekIndex}>
                        {week.map((dayData, index) => {
                            if (!dayData) {
                                return <div key={`${weekIndex}-${index}`} className={styles.dayCellEmpty} />;
                            }
                            
                            const isHoliday = holidaySet.has(dayData.dateString);
                            
                            const cellClasses = [
                                styles.dayCell,
                                isHoliday ? styles.dayCellHoliday : '',
                                disabled ? styles.dayCellDisabled : '' // Додаємо клас для disabled
                            ].filter(Boolean).join(' ');
                            
                            const handleDayClick = () => {
                                if (disabled) return; // Забороняємо кліки під час збереження
                                onHolidayToggle(dayData.dateString);
                            };
                            
                            return (
                                <div
                                    key={`${weekIndex}-${index}`}
                                    className={cellClasses}
                                    onClick={handleDayClick}
                                >
                                    <span className={styles.dayNumber}>{dayData.day}</span>
                                </div>
                            );
                        })}
                    </React.Fragment>
                ))}
            </div>
            <div className={styles.hintSimple}>
                <div className={styles.hintItem}>
                    <div className={`${styles.hintExample} ${styles.hintExampleNormal}`}>
                        <span>15</span>
                    </div>
                    <span className={styles.hintText}>Normal day</span>
                </div>
                <span className={styles.hintArrow}>→</span>
                <div className={styles.hintItem}>
                    <div className={`${styles.hintExample} ${styles.hintExampleHoliday}`}>
                        <span>15</span>
                    </div>
                    <span className={styles.hintText}>Click to mark as holiday</span>
                </div>
            </div>
        </div>
    );
};

export default HolidayCalendar;