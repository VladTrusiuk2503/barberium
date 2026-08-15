export type CalendarViewType = 'Day' | 'Week' | 'Month';

export const getPeriodRange = (date: Date, view: CalendarViewType): { start: Date; end: Date } => {
  const d = new Date(date);
  let start: Date;
  let end: Date;

  if (view === 'Day') {
    start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  } else if (view === 'Week') {
    const dayOfWeek = d.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diffToMonday);
    start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 0, 0, 0, 0);
    end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);
  } else {
    start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0);
    end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
  }

  return { start, end };
};

export const getDisplayPeriod = (date: Date, view: CalendarViewType): string => {
  const { start, end } = getPeriodRange(date, view);
  if (view === 'Day') {
    return start.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }
  if (view === 'Week') {
    const options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' };
    return `${start.toLocaleDateString('en-US', options)} - ${end.toLocaleDateString('en-US', options)}`;
  }
  return start.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
};

export const formatTimeLabel = (time: number, zoomLevel: number): string => {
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
