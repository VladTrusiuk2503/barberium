import type { AuthResponse, LoginPayload, RegisterResponse, RegisterFormData } from '../components/types';
import { getApiBaseUrl } from '../config/apiBaseUrl';
import { websocketClient } from './websocket';
import { clearAuthTokens, syncCurrentLocationIdFromToken } from '../utils/auth';

const BASE_URL = `${getApiBaseUrl()}/api/auth`;

let isRefreshing = false;
let refreshPromise: Promise<any> | null = null;

export const checkAuthStatus = async (accessToken: string): Promise<AuthResponse | null> => {
  if (!accessToken) return null;
  try {
    const response = await fetch(`${BASE_URL}/me`, {
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = await response.json();
    return { Token: accessToken, Username: data.username, Role: data.role };
  } catch {
    return null;
  }
};

export interface EmailAvailabilityResponse {
  available: boolean;
  message?: string;
}

export const checkEmailAvailability = async (email: string): Promise<EmailAvailabilityResponse> => {
  const response = await fetch(
    `${BASE_URL}/check-email?email=${encodeURIComponent(email.trim())}`,
    { credentials: 'include' }
  );

  if (!response.ok) {
    const errorText = await response.text();
    let errorMessage = 'Could not verify email. Please try again.';
    try {
      errorMessage = JSON.parse(errorText).message || errorMessage;
    } catch {
      errorMessage = errorText || errorMessage;
    }
    throw new Error(errorMessage);
  }

  return response.json();
};

export const registerUser = async (formData: RegisterFormData): Promise<RegisterResponse> => {
  const payload = new FormData();
  payload.append('Username', formData.username);
  payload.append('Password', formData.password);
  payload.append('ShopName', formData.shopName);
  payload.append('Address', formData.address);
  if (formData.timeZone) payload.append('TimeZone', formData.timeZone);
  if (formData.avatar) payload.append('Avatar', formData.avatar);

  const response = await fetch(`${BASE_URL}/register`, {
    method: 'POST',
    body: payload,
    credentials: 'include',
  });
  if (!response.ok) {
    const errorText = await response.text();
    let errorMessage = 'Registration error';
    try { errorMessage = JSON.parse(errorText).message || errorMessage; } catch { errorMessage = errorText || errorMessage; }
    throw new Error(errorMessage);
  }
  return response.json();
};

export const uploadAvatar = async (userId: number, file: File): Promise<{ avatarUrl: string; message: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetch(`${BASE_URL}/upload-avatar/${userId}`, {
    method: 'POST',
    body: formData,
    credentials: 'include',
  });
  if (!response.ok) {
    const errorText = await response.text();
    let errorMessage = 'Avatar upload error';
    try { errorMessage = JSON.parse(errorText).message || errorMessage; } catch { errorMessage = errorText || errorMessage; }
    throw new Error(errorMessage);
  }
  return response.json();
};

export const getSessionInfo = async (): Promise<{ username: string; role: string } | null> => {
  const token = localStorage.getItem('accessToken');
  if (!token) return null;
  try {
    const response = await fetch(`${BASE_URL}/me`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    if (!response.ok) return null;
    const data = await response.json();
    return { username: data.username, role: data.role };
  } catch {
    return null;
  }
};

/** Clears the current session (server has no multi-device revoke endpoint). */
export const logoutAllSessions = async (): Promise<boolean> => {
  try {
    await logoutUser();
    return true;
  } catch {
    return false;
  }
};

export const refreshAccessToken = async (force: boolean = false): Promise<any> => {
  if (!force) {
    const token = localStorage.getItem('accessToken');
    const lastRefresh = localStorage.getItem('lastTokenRefresh');
    if (lastRefresh && (Date.now() - parseInt(lastRefresh)) < 60 * 1000) {
      return { token };
    }
  }

  // Non-force callers can share an in-flight refresh.
  // Force must always issue a NEW token after awaiting any in-flight refresh
  // (otherwise switch-location can keep a pre-set-default DefaultLocationId).
  if (isRefreshing && refreshPromise) {
    if (!force) {
      return refreshPromise;
    }
    try {
      await refreshPromise;
    } catch {
      // ignore; we'll start a fresh refresh below
    }
  }

  isRefreshing = true;
  refreshPromise = (async () => {
    try {
      const response = await fetch(`${BASE_URL}/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      if (!response.ok) {
        if (response.status === 401) websocketClient.disconnect();
        throw new Error(`Refresh failed: ${response.status}`);
      }

      const data = await response.json();
      const token = data.Token || data.token;
      if (token) {
        localStorage.setItem('accessToken', token);
        localStorage.setItem('lastTokenRefresh', Date.now().toString());
        syncCurrentLocationIdFromToken(token);
        websocketClient.disconnect();
        setTimeout(() => websocketClient.connect(), 100);
      }
      return { token, username: data.Username || data.username, role: data.Role || data.role };
    } catch (error) {
      return null;
    } finally {
      isRefreshing = false;
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

let refreshInterval: number | null = null;

export const startAutoRefresh = (intervalHours: number = 6) => {
  if (refreshInterval) clearInterval(refreshInterval);
  const intervalMs = intervalHours * 60 * 60 * 1000;
  refreshInterval = setInterval(async () => {
    try { await refreshAccessToken(); } catch { /* ignore */ }
  }, intervalMs);
};

export const stopAutoRefresh = () => {
  if (refreshInterval) {
    clearInterval(refreshInterval);
    refreshInterval = null;
  }
};

export const loginAdmin = async (payload: LoginPayload): Promise<AuthResponse> => {
  const response = await fetch(`${BASE_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    credentials: 'include',
  });
  const responseText = await response.text();
  if (!response.ok) {
    let errorMessage = 'Login error. Invalid username or password.';
    try {
      const errorBody = JSON.parse(responseText);
      if (errorBody?.message) errorMessage = errorBody.message;
    } catch { /* ignore */ }
    throw new Error(errorMessage);
  }
  const data = JSON.parse(responseText);
  const token = data.Token || data.token;
  const username = data.Username || data.username;
  const role = data.Role || data.role;
  if (token) {
    localStorage.setItem('accessToken', token);
    localStorage.setItem('user', JSON.stringify({ username, role }));
    syncCurrentLocationIdFromToken(token);
    startAutoRefresh(6);
  }
  return { Token: token, Username: username, Role: role };
};

export const logoutUser = async (): Promise<void> => {
  try {
    await fetch(`${BASE_URL}/logout`, { method: 'POST', credentials: 'include' });
  } catch { /* ignore */ } finally {
    stopAutoRefresh();
    clearAuthTokens();
  }
};

export const initializeSession = async (): Promise<boolean> => {
  const token = localStorage.getItem('accessToken');
  if (!token) return false;
  try {
    const response = await fetch(`${BASE_URL}/me`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      credentials: 'include',
    });
    if (response.ok) {
      startAutoRefresh(6);
      return true;
    }
    if (response.status === 401) {
      const refreshResult = await refreshAccessToken();
      if (refreshResult?.token) return true;
      clearAuthTokens();
      return false;
    }
    clearAuthTokens();
    return false;
  } catch {
    return !!token;
  }
};

export interface ForgotPasswordRequest { email: string; }
export interface ResetPasswordRequest { token: string; newPassword: string; confirmPassword: string; }
export interface PasswordResetResponse { success: boolean; message: string; }

export const forgotPassword = async (email: string): Promise<PasswordResetResponse> => {
  const response = await fetch(`${BASE_URL}/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
    credentials: 'include',
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || 'Failed to send reset email');
  }
  return data;
};

export const resetPassword = async (
  token: string,
  newPassword: string,
  confirmPassword: string
): Promise<PasswordResetResponse> => {
  const response = await fetch(`${BASE_URL}/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, newPassword, confirmPassword }),
    credentials: 'include',
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Failed to reset password');
  return data;
};

export const isTokenExpiringSoon = (token: string): boolean => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return (payload.exp * 1000 - Date.now()) < 5 * 60 * 1000;
  } catch {
    return true;
  }
};
