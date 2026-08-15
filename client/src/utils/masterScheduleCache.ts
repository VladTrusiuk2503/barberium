const CACHE_PREFIX = 'masterScheduleCache:';

export function cacheMasterSchedule(key: string, data: unknown): void {
  try {
    localStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    /* quota / private mode */
  }
}

export function readCachedMasterSchedule<T>(key: string): { data: T; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; data: T };
    if (!parsed?.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function buildScheduleCacheKey(
  masterId: number,
  start: string,
  end: string
): string {
  return `${masterId}:${start}:${end}`;
}
