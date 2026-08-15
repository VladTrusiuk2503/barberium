import { formatPhoneForDisplay } from '../../utils/phoneDisplay';

export const formatPhoneNumber = (phone: string): string => formatPhoneForDisplay(phone);

export const cleanPhoneNumber = (formattedPhone: string): string => {
    if (!formattedPhone) return '';
    return formattedPhone.replace(/\D/g, '');
};

// Американський формат дати (MM/DD/YYYY)
export const formatDateUS = (dateString?: string): string => {
    if (!dateString) return 'No visits yet';
    try {
        const date = new Date(dateString);
        
        // Перевірка на валідну дату
        if (isNaN(date.getTime())) {
            return 'Invalid date';
        }

        // Американський формат: MM/DD/YYYY
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        const year = date.getFullYear();

        return `${month}/${day}/${year}`;
    } catch (error) {
        console.error('Error formatting date:', error);
        return 'Invalid date';
    }
};

// Розширений формат дати з днем тижня
export const formatDateUSLong = (dateString?: string): string => {
    if (!dateString) return '';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return 'Invalid date';

        return new Intl.DateTimeFormat('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        }).format(date);
    } catch (error) {
        console.error('Error formatting date:', error);
        return 'Invalid date';
    }
};

// Скорочений формат дати з днем тижня
export const formatDateUSShort = (dateString?: string): string => {
    if (!dateString) return '';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return 'Invalid date';

        return new Intl.DateTimeFormat('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
        }).format(date);
    } catch (error) {
        console.error('Error formatting date:', error);
        return 'Invalid date';
    }
};

// Оновлений formatLastVisit для американського формату
export const formatLastVisit = (dateString?: string): string => {
    if (!dateString) return 'No visits yet';
    try {
        const date = new Date(dateString);
        const now = new Date();
        const diffTime = Math.abs(now.getTime() - date.getTime());
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 0) {
            const diffHours = Math.floor(diffTime / (1000 * 60 * 60));
            if (diffHours < 1) {
                const diffMinutes = Math.floor(diffTime / (1000 * 60));
                return `${diffMinutes} min ago`;
            }
            return `${diffHours} hour ago`;
        }
        if (diffDays === 1) return 'Yesterday';
        if (diffDays < 7) return `${diffDays} days ago`;
        if (diffDays < 30) {
            const weeks = Math.floor(diffDays / 7);
            return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
        }
        if (diffDays < 365) {
            const months = Math.floor(diffDays / 30);
            return `${months} ${months === 1 ? 'month' : 'months'} ago`;
        }

        // Використовуємо американський формат для старих дат
        return formatDateUS(dateString);
    } catch (error) {
        console.error('Error formatting date:', error);
        return 'Unknown date';
    }
};

// Форматування часу в 12-годинному форматі з AM/PM
export const formatTime = (timeString: string): string => {
    if (!timeString) return '';
    try {
        const parts = timeString.split(':');
        if (parts.length >= 2) {
            const hours = parseInt(parts[0]);
            const minutes = parts[1].padStart(2, '0');
            const ampm = hours >= 12 ? 'PM' : 'AM';
            const hours12 = hours % 12 || 12;
            return `${hours12}:${minutes} ${ampm}`;
        }
        return timeString;
    } catch (error) {
        console.error('Error formatting time:', error);
        return timeString;
    }
};

// Форматування дати та часу в американському форматі
export const formatDateTime = (dateString: string, timeString: string): string => {
    if (!dateString) return '';
    try {
        const formattedDate = formatDateUS(dateString);
        const formattedTime = formatTime(timeString);
        return `${formattedDate} at ${formattedTime}`;
    } catch (error) {
        console.error('Error formatting datetime:', error);
        return '';
    }
};

// Форматування дати та часу з об'єкта Date
export const formatDateTimeUS = (date: Date): string => {
    if (!date) return '';
    try {
        return new Intl.DateTimeFormat('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        }).format(date);
    } catch (error) {
        console.error('Error formatting datetime:', error);
        return '';
    }
};

// Форматування суми в USD
export const formatAmount = (amount: number, currency: string = 'USD'): string => {
    if (amount === undefined || amount === null) return '';
    
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(amount);
};

// Форматування суми без символу валюти
export const formatAmountPlain = (amount: number): string => {
    if (amount === undefined || amount === null) return '';
    return amount.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const getStatusColor = (status: number): string => {
    const statusColors: Record<number, string> = {
        1: '#4CAF50', // Confirmed - зелений
        2: '#2196F3', // Completed - синій
        3: '#F44336', // Canceled - червоний
        4: '#9E9E9E', // No show - сірий
    };
    return statusColors[status] || '#FF9800';
};

export const getStatusText = (status: number): string => {
    const statusTexts: Record<number, string> = {
        1: 'Confirmed',
        2: 'Completed',
        3: 'Canceled',
        4: 'No Show',
    };
    return statusTexts[status] || 'Unknown Status';
};

export const formatClientName = (fullName: string, maxLength: number = 20): string => {
    if (!fullName) return '';
    if (fullName.length <= maxLength) return fullName;
    return fullName.substring(0, maxLength - 3) + '...';
};

export const getInitials = (fullName: string): string => {
    if (!fullName) return '';
    return fullName
        .split(' ')
        .map(word => word.charAt(0).toUpperCase())
        .join('')
        .substring(0, 2);
};

import { formatDurationMinutes } from '../../utils/durationFormat';

export const formatDuration = formatDurationMinutes;

export const formatPercentage = (value: number, isDecimal: boolean = true): string => {
    if (value === undefined || value === null) return '';
    const percentage = isDecimal ? value * 100 : value;
    return `${percentage.toFixed(1)}%`;
};

export const formatRating = (rating: number, maxStars: number = 5): string => {
    if (!rating) return 'No rating';
    const fullStars = Math.floor(rating);
    const hasHalfStar = rating % 1 >= 0.5;
    let stars = '★'.repeat(fullStars);
    if (hasHalfStar) stars += '½';
    stars += '☆'.repeat(maxStars - fullStars - (hasHalfStar ? 1 : 0));
    return `${stars} (${rating.toFixed(1)})`;
};

export default {
    formatPhoneNumber,
    cleanPhoneNumber,
    formatDateUS,
    formatDateUSLong,
    formatDateUSShort,
    formatLastVisit,
    formatTime,
    formatDateTime,
    formatDateTimeUS,
    formatAmount,
    formatAmountPlain,
    getStatusColor,
    getStatusText,
    formatClientName,
    getInitials,
    formatDuration,
    formatPercentage,
    formatRating
};