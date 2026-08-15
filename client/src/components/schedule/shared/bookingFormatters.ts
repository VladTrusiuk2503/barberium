import { formatPhoneForDisplay } from '../../../utils/phoneDisplay';

export const formatPhoneNumber = (phoneNumber: string): string => formatPhoneForDisplay(phoneNumber);

export const formatDateTime = (date: Date): string =>
  new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour12: true,
  }).format(date);

export const formatTime = (date: Date): string =>
  new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
