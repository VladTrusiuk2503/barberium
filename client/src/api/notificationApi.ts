import type {
  AllNotificationSettings,
  NotificationSetting,
  EmailTemplateUpdateRequest,
} from '../components/types';
import type { EmailTemplateDefaultsResponse } from '../utils/emailTemplateUtils';
import { api } from './interceptor';
import { handleResponse, parseErrorMessage } from './errorHandler';

const BASE_URL = '/api/notifications';

const getApiBase = () => import.meta.env.VITE_API_URL || '';

const publicFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
  const url = path.startsWith('http') ? path : `${getApiBase()}${path}`;
  return fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
};

const handlePublicResponse = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  if (response.status === 204) return {} as T;
  return response.json();
};

export const fetchNotificationSettings = async (): Promise<AllNotificationSettings> => {
  const response = await api.fetchWithAuth(BASE_URL);
  return handleResponse<AllNotificationSettings>(response);
};

export const updateNotificationSetting = async (
  setting: NotificationSetting
): Promise<NotificationSetting> => {
  const settingToSend = {
    id: setting.id,
    title: setting.title,
    description: setting.description,
    isActive: setting.isActive,
    isEmailEnabled: setting.isEmailEnabled,
    locationId: setting.locationId,
  };
  const response = await api.fetchWithAuth(`${BASE_URL}/${setting.id}`, {
    method: 'PUT',
    body: JSON.stringify(settingToSend),
  });
  return handleResponse<NotificationSetting>(response);
};

/** Public — no auth (email unsubscribe link). */
export const setClientEmailOptOutPublic = async (
  clientId: number,
  locationId: string,
  optOut: boolean
): Promise<{ success: boolean; message: string; optOutStatus?: boolean }> => {
  const response = await publicFetch(`${BASE_URL}/optout`, {
    method: 'POST',
    body: JSON.stringify({ clientId, locationId, optOut }),
  });
  return handlePublicResponse(response);
};

/** Public — no auth. */
export const getClientEmailOptOutStatusPublic = async (
  clientId: number,
  locationId: string
): Promise<{ clientId: number; isOptedOut: boolean; optOutDate?: string; optInDate?: string }> => {
  const response = await publicFetch(
    `${BASE_URL}/optout/status?clientId=${clientId}&locationId=${locationId}`
  );
  return handlePublicResponse(response);
};

/** Admin — uses auth token. */
export const setClientEmailOptOut = async (
  clientId: number,
  locationId: string,
  optOut: boolean
): Promise<{ success: boolean; message: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/optout`, {
    method: 'POST',
    body: JSON.stringify({ clientId, locationId, optOut }),
  });
  return handleResponse<{ success: boolean; message: string }>(response);
};

export const getClientEmailOptOutStatus = async (
  clientId: number,
  locationId: string
): Promise<{ clientId: number; isOptedOut: boolean; optOutDate?: string; optInDate?: string }> => {
  const response = await api.fetchWithAuth(
    `${BASE_URL}/optout/status?clientId=${clientId}&locationId=${locationId}`
  );
  return handleResponse(response);
};

export const fetchReminderTime = async (
  locationId: string
): Promise<{ value: number; type: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/reminder-time/${locationId}`);
  return handleResponse(response);
};

export const updateReminderTime = async (
  locationId: string,
  value: number,
  type: string
): Promise<{ value: number; type: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/reminder-time/${locationId}`, {
    method: 'PUT',
    body: JSON.stringify({ value, type }),
  });
  return handleResponse(response);
};

export const updateGoogleReviewUrl = async (
  googleReviewUrl: string | null
): Promise<{ success: boolean; googleReviewUrl?: string | null }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/google-review-url`, {
    method: 'PUT',
    body: JSON.stringify({ googleReviewUrl }),
  });
  return handleResponse(response);
};

export const fetchEmailTemplateDefaults = async (): Promise<EmailTemplateDefaultsResponse> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/email-template-defaults`);
  return handleResponse<EmailTemplateDefaultsResponse>(response);
};

export const updateEmailTemplate = async (
  notificationId: string,
  payload: EmailTemplateUpdateRequest
): Promise<NotificationSetting> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${notificationId}/email-template`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return handleResponse<NotificationSetting>(response);
};

export const isClientEmailOptedOut = async (clientId: number, locationId: string): Promise<boolean> => {
  try {
    const status = await getClientEmailOptOutStatus(clientId, locationId);
    return status.isOptedOut;
  } catch {
    return false;
  }
};
