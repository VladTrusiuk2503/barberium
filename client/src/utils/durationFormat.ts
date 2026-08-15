export function parseDurationMinutes(totalMinutes: number): { hours: number; minutes: number } {
  const total = Math.max(0, Math.round(Number(totalMinutes) || 0));
  return {
    hours: Math.floor(total / 60),
    minutes: total % 60,
  };
}

export function buildDurationMinutes(hours: number, minutes: number): number {
  const h = Math.max(0, Math.round(Number(hours) || 0));
  const m = Math.max(0, Math.min(59, Math.round(Number(minutes) || 0)));
  return h * 60 + m;
}

/** Compact display: "45 min", "1 hr", "1 hr 30 min" */
export function formatDurationMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total === 0) return '0 min';

  const { hours, minutes: mins } = parseDurationMinutes(total);
  if (hours > 0 && mins > 0) return `${hours} hr ${mins} min`;
  if (hours > 0) return `${hours} hr`;
  return `${mins} min`;
}

export function durationFromTimeRange(startTime: string | Date, endTime: string | Date): number {
  const start = startTime instanceof Date ? startTime : new Date(startTime);
  const end = endTime instanceof Date ? endTime : new Date(endTime);
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
}
