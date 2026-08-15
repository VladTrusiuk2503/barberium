export const getAuthToken = (): string | null =>
  localStorage.getItem('accessToken') ||
  localStorage.getItem('token') ||
  sessionStorage.getItem('accessToken') ||
  sessionStorage.getItem('token') ||
  null;

export const getAuthHeaders = (): Record<string, string> => {
  const token = getAuthToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
};

export const getAuthHeadersForFileUpload = (): Record<string, string> => {
  const token = getAuthToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
};

export const clearAuthTokens = (): void => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('token');
  sessionStorage.removeItem('accessToken');
  sessionStorage.removeItem('token');
  localStorage.removeItem('user');
  sessionStorage.removeItem('user');
  localStorage.removeItem('currentLocationId');
};

export const getMasterLocationIdFromToken = (): string | null => {
  const token = localStorage.getItem('masterToken');
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const locationId = payload.LocationId ?? payload.locationId;
    return locationId != null ? String(locationId) : null;
  } catch {
    return null;
  }
};

const parseJwtPayload = (token: string): Record<string, unknown> | null => {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
};

/** Try read DefaultLocationId without redirecting. */
export const tryGetLocationIdFromToken = (): string | null => {
  const token = getAuthToken();
  if (!token) return null;
  const payload = parseJwtPayload(token);
  if (!payload) return null;
  const locationId =
    payload.DefaultLocationId ?? payload.defaultLocationId ?? payload.locationId;
  return locationId != null ? String(locationId) : null;
};

export const getLocationIdFromToken = (): string => {
  const locationId = tryGetLocationIdFromToken();
  if (!locationId) {
    if (!getAuthToken()) {
      window.location.href = '/login';
      throw new Error('Token not found');
    }
    throw new Error('Could not get location identifier');
  }
  return locationId;
};

/** Keep localStorage.currentLocationId in sync with JWT (source of truth for APIs). */
export const syncCurrentLocationIdFromToken = (token?: string | null): string | null => {
  const raw = token ?? getAuthToken();
  if (!raw) return null;
  const payload = parseJwtPayload(raw);
  if (!payload) return null;
  const locationId =
    payload.DefaultLocationId ?? payload.defaultLocationId ?? payload.locationId;
  if (locationId == null) return null;
  const id = String(locationId);
  localStorage.setItem('currentLocationId', id);
  return id;
};

export const sameLocationId = (
  a: string | null | undefined,
  b: string | null | undefined
): boolean => {
  if (a == null || b == null) return false;
  return String(a).toLowerCase() === String(b).toLowerCase();
};
