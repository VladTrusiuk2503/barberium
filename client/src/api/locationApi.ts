import type { LocationSettings, UpdatePasswordPayload, LocationListItem, CreateLocationPayload, LocationStatus } from '../components/types';
import { getAuthHeadersForFileUpload } from '../utils/auth';
import { api } from './interceptor';
import { handleResponse, throwApiError } from './errorHandler';

const BASE_URL = '/api/locations';

export const normalizeLocationSettings = (data: any, fallback?: Partial<LocationSettings>): LocationSettings => {
  let scheduleArray: any[] = [];
  if (Array.isArray(data.schedule)) {
    scheduleArray = data.schedule;
  } else if (data.schedule && Array.isArray(data.schedule.schedule)) {
    scheduleArray = data.schedule.schedule;
  }

  const normalizedSchedule = scheduleArray.map((day: any) => ({
    id: day.id || 0,
    day: day.day || '',
    locationSettingsId: day.locationSettingsId || data.id || '',
    isWorking: day.isWorking !== undefined ? day.isWorking : true,
    slots: Array.isArray(day.slots)
      ? day.slots.map((slot: any) => ({
          startTime: slot.startTime || '09:00',
          endTime: slot.endTime || '18:00',
          id: slot.id || 0,
        }))
      : [],
  }));

  return {
    id: data.id,
    name: data.name,
    address: data.address,
    logoUrl: data.logoUrl,
    status: data.status,
    ownerId: data.ownerId,
    createdAt: data.createdAt,
    userLocations: data.userLocations || [],
    schedule: normalizedSchedule,
    bookings: data.bookings || [],
    timeZone: data.timeZone || fallback?.timeZone || 'America/New_York',
    bufferTime: data.bufferTime ?? fallback?.bufferTime ?? 10,
    slug: data.slug,
    phone: data.phone ?? fallback?.phone ?? undefined,
    email: data.email ?? fallback?.email ?? undefined,
    bookingButtonColor: data.bookingButtonColor ?? fallback?.bookingButtonColor ?? null,
    bookingFont: data.bookingFont ?? fallback?.bookingFont ?? null,
  };
};
export interface ApiKeyResponse {
    locationId: string;
    apiKey: string;
    generatedAt: string;
    message: string;
}
export interface GenerateApiKeyRequest {
    regenerate: boolean;
}
export const fetchCurrentLocation = async (): Promise<LocationSettings> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/current`);
  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Current location not found. Please create or select a location.');
    }
    await throwApiError(response, 'Failed to fetch current location.');
  }
  try {
    const data = await response.json();
    return normalizeLocationSettings(data);
  } catch (error) {
    console.error('Error parsing response:', error);
    throw new Error('Incorrect response format from server.');
  }
};

/** @deprecated Use fetchCurrentLocation */
export const fetchLocationSettings = (): Promise<LocationSettings> => fetchCurrentLocation();

export interface UpdateLocationBasicSettingsPayload {
  name: string;
  address: string;
  bufferTime: number;
}

export const updateLocationSettings = async (
  locationId: string,
  settings: UpdateLocationBasicSettingsPayload
): Promise<LocationSettings> => {
  if (!locationId) {
    throw new Error('Location ID is required to update settings.');
  }
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}`, {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
  const data = await handleResponse<any>(response);
  return normalizeLocationSettings(data, { id: locationId, bufferTime: settings.bufferTime, timeZone: data.timeZone });
};

export const uploadLogo = async (file: File, locationId: string): Promise<{ logoUrl: string }> => {
  if (!locationId) {
    throw new Error('Location ID is required to upload a logo.');
  }
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/upload-logo`, {
    method: 'POST',
    headers: getAuthHeadersForFileUpload(),
    body: formData,
  });
  return handleResponse(response);
};

export const updatePassword = async (payload: UpdatePasswordPayload): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/change-password`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await handleResponse(response);
};

export const createLocation = async (payload: CreateLocationPayload): Promise<LocationSettings> => {
  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (response.status === 400) {
    const error = await response.json();
    throw new Error(error.message || 'Data validation error.');
  }
  if (!response.ok) {
    await throwApiError(response, 'Failed to create location.');
  }
  const data = await response.json();
  return normalizeLocationSettings(data);
};

export const fetchActiveLocations = async (): Promise<LocationListItem[]> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/active`);
  const data = await handleResponse<any[]>(response);
  return (Array.isArray(data) ? data : []).map((item) => ({
    id: String(item.id ?? item.Id ?? ''),
    name: item.name ?? item.Name ?? '',
    address: item.address ?? item.Address ?? '',
    status: item.status ?? item.Status,
    isDefault: Boolean(item.isDefault ?? item.IsDefault),
    logoUrl: item.logoUrl ?? item.LogoUrl ?? undefined,
  }));
};

export const setDefaultLocation = async (
  locationId: string
): Promise<{ token?: string; message?: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/set-default`, {
    method: 'PUT',
  });
  const data = await handleResponse<any>(response);
  return {
    token: data?.token ?? data?.Token,
    message: data?.message ?? data?.Message,
  };
};

export const setLocationStatus = async (id: string, status: LocationStatus): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify(status),
  });
  await handleResponse(response);
};

export const checkCanCreateLocation = async (): Promise<{
  canCreate: boolean;
  message: string;
  needsSubscription?: boolean;
  needsUpgrade?: boolean;
  currentCount?: number;
  limit?: number;
  remaining?: number;
}> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/can-create`);
  return handleResponse(response);
};

export const getLocationsInfo = async (): Promise<unknown> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/info`);
  return handleResponse(response);
};

export const getLocationApiKey = async (locationId: string): Promise<ApiKeyResponse> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/api-key`);
  if (!response.ok && response.status === 404) {
    throw new Error('API key not found');
  }
  return handleResponse(response);
};

export const generateLocationApiKey = async (
  locationId: string,
  regenerate: boolean = false
): Promise<ApiKeyResponse> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/generate-api-key`, {
    method: 'POST',
    body: JSON.stringify({ regenerate }),
  });
  return handleResponse(response);
};

export const fetchAvailableTimeZones = async (): Promise<string[]> => {
  const apiBase = api.getBaseURL();
  const response = await fetch(`${apiBase}/api/locations/timezones`);
  if (!response.ok) {
    throw new Error('Failed to fetch timezones');
  }
  return handleResponse<string[]>(response);
};

export const updateLocationTimeZone = async (
  locationId: string,
  timeZone: string
): Promise<LocationSettings> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/timezone`, {
    method: 'PUT',
    body: JSON.stringify({ timeZone }),
  });
  const data = await handleResponse<any>(response);
  return normalizeLocationSettings(data);
};

export const updateLocationBookingContact = async (
  locationId: string,
  contact: { phone?: string; email?: string }
): Promise<LocationSettings> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/booking-contact`, {
    method: 'PUT',
    body: JSON.stringify({
      phone: contact.phone?.trim() || null,
      email: contact.email?.trim() || null,
    }),
  });
  const data = await handleResponse<any>(response);
  return normalizeLocationSettings(data);
};

export const fetchLocationTimeZone = async (locationId: string): Promise<string> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}`);
  if (!response.ok) {
    return 'America/New_York';
  }
  const data = await handleResponse<any>(response);
  return data.timeZone || 'America/New_York';
};

export const requestLocationDeletion = async (
  locationId: string,
  locationName: string
): Promise<{
  message: string;
  requestSent: boolean;
  supportEmail: string;
}> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${locationId}/request-deletion`, {
    method: 'POST',
    body: JSON.stringify({ locationId, locationName }),
  });
  return handleResponse(response);
};