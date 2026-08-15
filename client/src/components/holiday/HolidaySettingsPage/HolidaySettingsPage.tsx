// HolidaySettingsPage.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import BackHeader from '../../common/Header/BackHeader';
import Button from '../../common/Button/Button';
import HolidayCalendar from '../Calendar/HolidayCalendar';
import styles from './HolidaySettingsPage.module.css';
import { AvatarListSkeleton, CalendarMonthSkeleton } from '../../common/Skeleton';
import { fetchMasters, fetchHolidays, updateHolidays } from '../../../api/holidayApi';
import type { Holiday } from '../../types';
import { useAuth } from '../../adminLoginPage/AuthContext';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import { useAsyncList } from '../../../hooks/useAsyncList';

interface UserWithLocation {
    Token: string;
    Username: string;
    Role: string;
    locationId?: string;
}

// Допоміжна функція для конвертації Date в UTC рядок
const toUTCDateString = (date: Date): string => {
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

// Допоміжна функція для отримання початку місяця в UTC
const getUTCMonthStart = (date: Date): Date => {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), 1));
};

// Допоміжна функція для отримання кінця місяця в UTC
const getUTCMonthEnd = (date: Date): Date => {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999));
};

const HolidaySettingsPage: React.FC = () => {
    const [selectedMasterId, setSelectedMasterId] = useState<number | null>(null);
    const [currentHolidays, setCurrentHolidays] = useState<Holiday[]>([]);
    const [holidaysToSave, setHolidaysToSave] = useState<Set<string>>(new Set());
    const [isSaving, setIsSaving] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const { user } = useAuth() as { user: UserWithLocation | null };

    const {
        data: masters,
        isLoading: isMastersLoading,
        showLoadError: mastersLoadFailed,
        loadError: mastersLoadError,
        retry: retryMasters,
    } = useAsyncList(fetchMasters, []);

    // Завантаження святкових днів
    const loadHolidays = useCallback(async () => {
        if (selectedMasterId === undefined) return;
        
        setIsLoading(true);
        try {
            const startOfMonth = getUTCMonthStart(currentMonth);
            const endOfMonth = getUTCMonthEnd(currentMonth);
            
            const fetchedHolidays = await fetchHolidays(
                selectedMasterId,
                startOfMonth.toISOString(),
                endOfMonth.toISOString()
            );
            
            setCurrentHolidays(fetchedHolidays);
            
            // Створюємо Set з дат (вони вже в UTC форматі від сервера)
            const initialSet = new Set(
                fetchedHolidays
                    .filter(h => !selectedMasterId || h.masterId === selectedMasterId)
                    .map(h => h.date) // Сервер повертає дати в UTC форматі YYYY-MM-DD
            );
            
            setHolidaysToSave(initialSet);
        } catch (error: any) {
            console.error('Failed to load holidays:', error);
            alert('Error loading holiday days.');
        } finally {
            setIsLoading(false);
        }
    }, [selectedMasterId, currentMonth]);

    useEffect(() => {
        loadHolidays();
    }, [loadHolidays]);

    const handleHolidayToggle = useCallback((dateString: string) => {
    const normalizedDate = dateString.split('T')[0];
    setHolidaysToSave(prev => {
        const newSet = new Set(prev);
        if (newSet.has(normalizedDate)) {
            newSet.delete(normalizedDate);
        } else {
            newSet.add(normalizedDate);
        }
        return newSet;
    });
}, [holidaysToSave]);
// В HolidaySettingsPage.tsx, оновіть handleSave
// В HolidaySettingsPage.tsx, оновіть handleSave
const handleSave = async () => {
    if (!selectedMasterId && selectedMasterId !== null) {
        alert('Please select a master first');
        return;
    }
    
    setIsSaving(true);
    try {
        const datesToSave = Array.from(holidaysToSave);
        
        const payload = {
            masterId: selectedMasterId,
            datesToSetAsHoliday: datesToSave,
            locationId: user?.locationId || GetCurrentLocationIdFromToken(),
            reason: "Holiday"
        };
        
        const result = await updateHolidays(payload);
        if (result && Array.isArray(result)) {
            const serverDates = result.map(h => h.date.split('T')[0]);
            
            // Оновлюємо стан з даними від сервера
            setHolidaysToSave(new Set(serverDates));
            setCurrentHolidays(result);
            
            // Показуємо повідомлення
            if (serverDates.length === 0) {
                alert('✅ All holidays have been removed successfully!');
            } else {
                alert(`✅ Holiday days successfully saved! (${serverDates.length} days)`);
            }
        }
        
        // Примусово перезавантажуємо дані
        await loadHolidays();
        
    } catch (error: any) {
        console.error('❌ Save error:', error);
        alert(`❌ Save error: ${error.message || 'Unknown error'}`);
    } finally {
        setIsSaving(false);
    }
};
    const GetCurrentLocationIdFromToken = (): string => {
        try {
            const token = localStorage.getItem('token') || localStorage.getItem('accessToken');
            if (!token) {
                throw new Error('Token not found');
            }
            const payload = JSON.parse(atob(token.split('.')[1]));
            const locationId = payload.DefaultLocationId;
            if (!locationId) {
                throw new Error('LocationId not found in token');
            }
            return String(locationId);
        } catch (error) {
            console.error('Error getting locationId:', error);
            return '';
        }
    };
const isModified = useMemo(() => {
    const normalizeDate = (date: string) => date.split('T')[0];
    
    const initialSet = new Set(
        currentHolidays
            .filter(h => !selectedMasterId || h.masterId === selectedMasterId)
            .map(h => normalizeDate(h.date))
    );
    
    // Порівнюємо розміри
    if (holidaysToSave.size !== initialSet.size) {
        return true;
    }
    
    // Перевіряємо кожну дату
    for (const date of holidaysToSave) {
        if (!initialSet.has(date)) {
            return true;
        }
    }
    
    return false;
}, [currentHolidays, holidaysToSave, selectedMasterId]);
    const handleMasterChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const value = e.target.value;
        setSelectedMasterId(value === '' ? null : parseInt(value, 10));
    };

    const handleCalendarMonthChange = useCallback((newMonth: Date) => {
        setCurrentMonth(newMonth);
    }, []);

    if (isMastersLoading) {
        return (
            <div className={styles.pageContainer}>
                <BackHeader
                    title="Holiday Schedule"
                    onBackClick={() => window.history.back()}
                    showSearch={false}
                />
                <AvatarListSkeleton rows={4} />
            </div>
        );
    }

    if (mastersLoadFailed) {
        return (
            <div className={styles.pageContainer}>
                <BackHeader
                    title="Holiday Schedule"
                    onBackClick={() => window.history.back()}
                    showSearch={false}
                />
                <DataLoadError error={mastersLoadError} onRetry={retryMasters} />
            </div>
        );
    }

    const saveButton = isModified && (
        <Button
            onClick={handleSave}
            variant="primary"
            isLoading={isSaving}
            disabled={isSaving}
        >
            {isSaving ? 'Saving...' : 'Save'}
        </Button>
    );

    return (
        <div className={styles.pageContainer}>
            <BackHeader
                title="Holiday Schedule"
                onBackClick={() => window.history.back()}
                showSearch={false}
                desktopAction={saveButton}
            />
            
            <div className={styles.content}>
                <div className={styles.filterSection}>
                    <span className={styles.filterLabel}>Mark holidays for:</span>
                    <select
                        className={styles.select}
                        value={selectedMasterId === null ? '' : selectedMasterId?.toString() || ''}
                        onChange={handleMasterChange}
                    >
                        <option value="">All barbers</option>
                        {masters.map(master => (
                            <option key={master.id} value={master.id.toString()}>
                                {master.name}
                            </option>
                        ))}
                    </select>
                </div>

                {isLoading ? (
                    <CalendarMonthSkeleton />
                ) : (
                    <HolidayCalendar
                        currentHolidays={Array.from(holidaysToSave).map(date => ({
                            date,
                            masterId: selectedMasterId,
                            locationId: user?.locationId || GetCurrentLocationIdFromToken()
                        }))}
                        onHolidayToggle={handleHolidayToggle}
                        currentMonth={currentMonth}
                        onMonthChange={handleCalendarMonthChange}
                        disabled={isSaving} 
                    />
                )}
            </div>
        </div>
    );
};

export default HolidaySettingsPage;