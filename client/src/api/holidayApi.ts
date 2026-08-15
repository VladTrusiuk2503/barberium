import type { Master, Holiday, UpdateHolidaysPayload } from '../components/types';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';

const BASE_URL = '/api/holiday';

const formatDate = (isoString: string): string => {
  const d = new Date(isoString);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

export const fetchMasters = async (): Promise<Master[]> => {
  const response = await api.fetchWithAuth('/api/holiday/masters');
  return handleResponse<Master[]>(response);
};

export const fetchHolidays = async (
  masterId: number | null,
  startDate: string,
  endDate: string
): Promise<Holiday[]> => {
  const params = new URLSearchParams({
    startDate: formatDate(startDate),
    endDate: formatDate(endDate),
    _t: Date.now().toString(),
  });
  if (masterId !== null) params.append('masterId', masterId.toString());

  const response = await api.fetchWithAuth(`${BASE_URL}?${params.toString()}`, {
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
    },
  });
  const data = await handleResponse<Holiday[]>(response);
  return data.map(h => ({ ...h, date: h.date.split('T')[0] }));
};

export const fetchAllHolidays = async (startDate?: string, endDate?: string): Promise<Holiday[]> => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  const url = params.toString() ? `${BASE_URL}/all?${params.toString()}` : `${BASE_URL}/all`;

  const response = await api.fetchWithAuth(url);
  const data = await handleResponse<Holiday[]>(response);
  return data.map(h => ({ ...h, date: new Date(h.date).toISOString().split('T')[0] }));
};

export const updateHolidays = async (payload: UpdateHolidaysPayload): Promise<Holiday[]> => {
  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<Holiday[]>(response);
  return data.map(h => ({ ...h, date: h.date.split('T')[0] }));
};

export const copyHolidaysToLocation = async (targetLocationId: string, masterId?: number): Promise<void> => {
  const url = masterId !== undefined
    ? `${BASE_URL}/copy/${targetLocationId}?masterId=${masterId}`
    : `${BASE_URL}/copy/${targetLocationId}`;
  const response = await api.fetchWithAuth(url, { method: 'POST' });
  await handleResponse<void>(response);
};

export const deleteHoliday = async (id: number): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, { method: 'DELETE' });
  await handleResponse<void>(response);
};
