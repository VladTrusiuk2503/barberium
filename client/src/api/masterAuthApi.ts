//masterAuthApi.ts
import type { Booking, MasterAuthResponse } from '../components/types';
import { transformBackendBooking } from '../utils/bookingTransform';
import { guardedFetch } from '../utils/networkError';

const API_BASE_URL = `${import.meta.env.VITE_API_URL}/api`;
const MASTER_AUTH_URL = `${API_BASE_URL}/MasterAuth`;

/** @deprecated Masters authenticate via QR / magic link only. */
export const loginMaster = async (_payload: {
  login: string;
  password: string;
  locationId?: string;
}): Promise<MasterAuthResponse> => {
  throw new Error('Password login is not available. Use QR code login.');
};

export interface QrLoginResponse {
  success: boolean;
  token: string;
  refreshToken: string;
  name: string;
  role: string;
  locationId: string;
  masterId: number;
  avatarUrl?: string;
  email?: string | null;
  phoneNumber?: string | null;
  qrIdentifier: string;
  magicToken?: string;
}

export const qrLogin = async (qrIdentifier: string): Promise<QrLoginResponse> => {
  const response = await fetch(`${API_BASE_URL}/MasterAuth/qr-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ qrIdentifier }),
    credentials: 'include',
  });

  const responseText = await response.text();
  if (!response.ok) {
    let errorMessage = 'QR login failed';
    try { errorMessage = JSON.parse(responseText).message || errorMessage; } catch { errorMessage = responseText || errorMessage; }
    throw new Error(errorMessage);
  }

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error('Invalid JSON response from server');
  }
};

export const refreshMasterToken = async (): Promise<MasterAuthResponse | null> => {
  try {
    const response = await fetch(`${MASTER_AUTH_URL}/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data.token) localStorage.setItem('masterToken', data.token);
    return {
      token: data.token,
      login: data.login,
      name: data.name,
      role: data.role,
      locationId: data.locationId,
      masterId: data.masterId,
    };
  } catch {
    return null;
  }
};

export const checkMasterAuth = async (token: string): Promise<MasterAuthResponse | null> => {
  if (!token) return null;
  try {
    const response = await fetch(`${API_BASE_URL}/MasterAuth/me`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' },
      credentials: 'include',
    });

    if (response.status === 404) {
      try {
        const tokenParts = token.split('.');
        if (tokenParts.length === 3) {
          const base64 = tokenParts[1].replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(decodeURIComponent(atob(base64).split('').map(c =>
            '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
          ).join('')));
          let name = payload.name || 'Master';
          try { name = decodeURIComponent(escape(name)); } catch { /* leave as-is */ }
          return {
            token,
            name,
            role: 'Master',
            locationId: String(payload.LocationId || payload.locationId || ''),
            masterId: parseInt(payload.MasterId || payload.sub || '0'),
            avatarUrl: payload.avatarUrl || '',
            email: payload.email || null,
            phoneNumber: payload.phoneNumber || null,
            qrIdentifier: payload.qrIdentifier,
          };
        }
      } catch { /* fall through */ }
      return null;
    }

    if (!response.ok) return null;
    const userData = await response.json();
    return {
      token,
      login: userData.login,
      name: userData.name,
      role: 'Master',
      locationId: userData.locationId,
      masterId: userData.id,
      avatarUrl: userData.avatarUrl,
      email: userData.email,
      phoneNumber: userData.phoneNumber,
      qrIdentifier: userData.qrIdentifier,
    };
  } catch {
    return null;
  }
};

export const logoutMaster = async (): Promise<void> => {
  try {
    await fetch(`${MASTER_AUTH_URL}/logout`, { method: 'POST', credentials: 'include' });
  } catch { /* ignore */ } finally {
    localStorage.removeItem('masterToken');
    localStorage.removeItem('masterData');
    localStorage.removeItem('loginMethod');
  }
};

export class MasterApiInterceptor {
  private static instance: MasterApiInterceptor;
  private baseURL: string;
  private isRefreshing = false;
  private failedQueue: Array<{ resolve: (value?: any) => void; reject: (reason?: any) => void }> = [];

  private constructor() {
    this.baseURL = `${import.meta.env.VITE_API_URL}`;
  }

  public static getInstance(): MasterApiInterceptor {
    if (!MasterApiInterceptor.instance) MasterApiInterceptor.instance = new MasterApiInterceptor();
    return MasterApiInterceptor.instance;
  }

  private processQueue(error: any, token: string | null = null) {
    this.failedQueue.forEach(p => error ? p.reject(error) : p.resolve(token));
    this.failedQueue = [];
  }

  private async refreshMasterToken(): Promise<string | null> {
    try {
      const response = await fetch(`${this.baseURL}/api/MasterAuth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      if (!response.ok) return null;
      const data = await response.json();
      localStorage.setItem('masterToken', data.Token || data.token);
      return data.Token || data.token;
    } catch {
      return null;
    }
  }

  private async handleUnauthorized(): Promise<boolean> {
    if (this.isRefreshing) {
      return new Promise((resolve, reject) => {
        this.failedQueue.push({ resolve, reject });
      }).then(() => true).catch(() => false);
    }
    this.isRefreshing = true;
    try {
      const newToken = await this.refreshMasterToken();
      if (newToken) {
        this.processQueue(null, newToken);
        return true;
      }
      await logoutMaster();
      localStorage.removeItem('masterToken');
      this.processQueue(new Error('Master session expired'), null);
      window.location.href = '/master/login';
      return false;
    } catch (error) {
      this.processQueue(error, null);
      throw error;
    } finally {
      this.isRefreshing = false;
    }
  }

  public async fetchWithMasterAuth(url: string, options: RequestInit = {}): Promise<Response> {
    let token = localStorage.getItem('masterToken');
    const fullUrl = url.startsWith('http') ? url : `${this.baseURL}${url}`;
    const requestOptions: RequestInit = {
      ...options,
      headers: {
        ...options.headers,
        'Authorization': token ? `Bearer ${token}` : '',
        'Content-Type': 'application/json',
      },
      credentials: 'include' as RequestCredentials,
    };

    let response = await guardedFetch(fullUrl, requestOptions);
    if (response.status === 401 && !url.includes('/MasterAuth/refresh')) {
      const refreshed = await this.handleUnauthorized();
      if (refreshed) {
        token = localStorage.getItem('masterToken');
        requestOptions.headers = { ...requestOptions.headers, 'Authorization': token ? `Bearer ${token}` : '' };
        response = await guardedFetch(fullUrl, requestOptions);
      }
    }
    return response;
  }
}

export const masterApi = MasterApiInterceptor.getInstance();

/** Read-only bookings for the authenticated master (PWA). */
export const fetchMasterBookings = async (
  startDate: string,
  endDate: string
): Promise<Booking[]> => {
  const response = await masterApi.fetchWithMasterAuth(
    `/api/master/MasterSchedule?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
  );
  if (!response.ok) {
    throw new Error(`Failed to load bookings: HTTP ${response.status}`);
  }
  const data = await response.json();
  const items = data.bookings ?? data.Bookings;
  if (!Array.isArray(items)) return [];
  return items.map((item: Record<string, unknown>) => transformBackendBooking(item));
};

export const getMasterSchedule = async (startDate: string, endDate: string): Promise<Response> => {
  const token = localStorage.getItem('masterToken');
  if (!token) throw new Error('No token found');
  return fetch(
    `${import.meta.env.VITE_API_URL}/api/master/MasterSchedule?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
    {
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'include',
    }
  );
};

export const getTodaySchedule = async (): Promise<any> =>
  masterApi.fetchWithMasterAuth(`/api/master/MasterSchedule/Today`);

const DEFAULT_MASTER_TIMEZONE = 'America/New_York';

export const fetchLocationTimeZoneAsMaster = async (_locationId: string): Promise<string> => {
  const response = await masterApi.fetchWithMasterAuth(`/api/MasterAuth/location`);
  if (!response.ok) {
    return DEFAULT_MASTER_TIMEZONE;
  }
  try {
    const data = await response.json();
    return data.timeZone || DEFAULT_MASTER_TIMEZONE;
  } catch {
    return DEFAULT_MASTER_TIMEZONE;
  }
};

export interface MasterWorkSchedule {
  id: number;
  day: string;
  isWorking: boolean;
  slots: { id: number; startTime: string; endTime: string }[];
}

export const fetchMasterWorkSchedule = async (_masterId: number): Promise<MasterWorkSchedule[]> => {
  const token = localStorage.getItem('masterToken');
  if (!token) throw new Error('No token found');
  const response = await fetch(`${import.meta.env.VITE_API_URL}/api/master/MasterSchedule/Schedule`, {
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error('Failed to fetch schedule');
  return response.json();
};

export const updateMasterBookingStatus = async (
  bookingId: string,
  status: string
): Promise<Booking> => {
  const response = await masterApi.fetchWithMasterAuth(
    `/api/master/MasterSchedule/${bookingId}/status?status=${encodeURIComponent(status)}`,
    { method: 'POST' }
  );
  if (!response.ok) {
    let message = 'Failed to update status';
    try {
      const data = await response.json();
      message = data.error || data.message || message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  const data = await response.json();
  const raw = data.booking ?? data;
  return transformBackendBooking(raw);
};

export type MasterServiceOption = {
  id: number;
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
};

export type MasterTimeBlock = {
  id: number;
  startTime: string;
  endTime: string;
  reason?: string | null;
  createdAt?: string;
  affectedBookings?: number;
};

export const fetchMasterTimeBlocks = async (
  startDate: string,
  endDate: string
): Promise<MasterTimeBlock[]> => {
  const response = await masterApi.fetchWithMasterAuth(
    `/api/master/MasterSchedule/blocks?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`
  );
  if (!response.ok) throw new Error('Failed to load blocked times');
  const data = await response.json();
  return Array.isArray(data) ? data : [];
};

export const createMasterTimeBlock = async (payload: {
  startTime: string;
  endTime: string;
  reason?: string;
}): Promise<MasterTimeBlock> => {
  const response = await masterApi.fetchWithMasterAuth('/api/master/MasterSchedule/blocks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = 'Failed to block time';
    try {
      const data = await response.json();
      message = data.error || data.message || message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  return response.json();
};

export const deleteMasterTimeBlock = async (id: number): Promise<void> => {
  const response = await masterApi.fetchWithMasterAuth(
    `/api/master/MasterSchedule/blocks/${id}`,
    { method: 'DELETE' }
  );
  if (!response.ok) {
    let message = 'Failed to remove blocked time';
    try {
      const data = await response.json();
      message = data.error || data.message || message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
};

export const fetchMasterServices = async (): Promise<MasterServiceOption[]> => {
  const response = await masterApi.fetchWithMasterAuth('/api/master/MasterSchedule/services');
  if (!response.ok) throw new Error('Failed to load services');
  const data = await response.json();
  return Array.isArray(data) ? data : [];
};

export type MasterWalkInPayload = {
  customerName?: string;
  customerPhone: string;
  customerEmail?: string;
  serviceIds: number[];
  startTime?: string;
};

export const createMasterWalkIn = async (payload: MasterWalkInPayload): Promise<Booking> => {
  const response = await masterApi.fetchWithMasterAuth('/api/master/MasterSchedule/walk-in', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    let message = 'Failed to create walk-in';
    try {
      const data = await response.json();
      message = data.error || data.message || message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
  const data = await response.json();
  return transformBackendBooking(data);
};

export const pinLoginMaster = async (masterId: number, pin: string): Promise<QrLoginResponse> => {
  const response = await fetch(`${API_BASE_URL}/MasterAuth/pin-login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ masterId, pin }),
    credentials: 'include',
  });
  const text = await response.text();
  if (!response.ok) {
    let message = 'PIN login failed';
    try { message = JSON.parse(text).message || message; } catch { message = text || message; }
    throw new Error(message);
  }
  return JSON.parse(text);
};

export const setMasterPin = async (pin: string): Promise<void> => {
  const response = await masterApi.fetchWithMasterAuth('/api/MasterAuth/set-pin', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  if (!response.ok) {
    let message = 'Failed to set PIN';
    try {
      const data = await response.json();
      message = data.message || message;
    } catch { /* ignore */ }
    throw new Error(message);
  }
};

export const clearMasterPin = async (): Promise<void> => {
  const response = await masterApi.fetchWithMasterAuth('/api/MasterAuth/clear-pin', {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to clear PIN');
};

export const fetchMasterHasPin = async (): Promise<boolean> => {
  const response = await masterApi.fetchWithMasterAuth('/api/MasterAuth/has-pin');
  if (!response.ok) return false;
  const data = await response.json();
  return !!data.hasPin;
};

export const fetchVapidPublicKey = async (): Promise<string | null> => {
  try {
    const response = await fetch(`${API_BASE_URL}/master/push/vapid-public-key`);
    if (!response.ok) return null;
    const data = await response.json();
    return data.publicKey || null;
  } catch {
    return null;
  }
};

export const subscribeMasterPush = async (subscription: PushSubscription): Promise<void> => {
  const json = subscription.toJSON();
  const response = await masterApi.fetchWithMasterAuth('/api/master/push/subscribe', {
    method: 'POST',
    body: JSON.stringify({
      endpoint: json.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
    }),
  });
  if (!response.ok) throw new Error('Failed to save push subscription');
};

export const unsubscribeMasterPush = async (endpoint: string): Promise<void> => {
  await masterApi.fetchWithMasterAuth('/api/master/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  });
};
