import { type Booking, BookingStatus, type BookingCreateUpdatePayload } from '../components/types';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';
import { transformBackendBooking } from '../utils/bookingTransform';

const BASE_URL = '/api/bookings';

export const fetchBookings = async (
  startDate: string,
  endDate: string,
  masterId?: number
): Promise<Booking[]> => {
  const params = new URLSearchParams({ startDate, endDate });
  if (masterId) params.append('masterId', String(masterId));

  const response = await api.fetchWithAuth(`${BASE_URL}?${params.toString()}`);
  const data: any[] = await handleResponse(response);
  return data.map(transformBackendBooking);
};

export const createBooking = async (payload: BookingCreateUpdatePayload): Promise<Booking> => {
  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<any>(response);
  if (data.bookingId != null && data.id == null) {
    return getBookingById(String(data.bookingId));
  }
  return transformBackendBooking(data);
};

export const updateBookingStatus = async (bookingId: string, status: BookingStatus): Promise<Booking> => {
  const response = await api.fetchWithAuth(
    `${BASE_URL}/${bookingId}/status?status=${status.toString()}`,
    { method: 'POST' }
  );
  const data = await handleResponse<any>(response);
  const bookingPayload = data?.booking ?? data;
  return transformBackendBooking(bookingPayload);
};

export const updateBooking = async (bookingId: string, payload: BookingCreateUpdatePayload): Promise<Booking> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${bookingId}`, {
    method: 'PUT',
    headers: { Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<any>(response);
  return transformBackendBooking(data);
};

export const getBookingById = async (bookingId: string): Promise<Booking> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${bookingId}`);
  const data = await handleResponse<any>(response);
  return transformBackendBooking(data);
};

export const getBookingsByClient = async (clientId: number, upcoming?: boolean): Promise<Booking[]> => {
  let url = `/api/clients/${clientId}/bookings`;
  if (upcoming !== undefined) url += `?upcoming=${upcoming}`;
  const response = await api.fetchWithAuth(url);
  const data: any[] = await handleResponse(response);
  return data.map(transformBackendBooking);
};

/** @deprecated Use fetchMasterBookings from masterAuthApi in the master PWA (read-only). */
export const fetchBookingsForMaster = async (
  startDate: string,
  endDate: string,
  masterId: number
): Promise<Booking[]> => {
  const response = await api.fetchWithAuth(
    `/api/bookings?startDate=${startDate}&endDate=${endDate}&masterId=${masterId}`
  );
  const data: any[] = await handleResponse(response);
  return data.map(transformBackendBooking);
};

export const deleteBooking = async (bookingId: string): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${bookingId}`, { method: 'DELETE' });
  await handleResponse(response);
};

export const checkTimeSlotAvailability = async (
  masterId: number,
  startTime: string,
  endTime: string,
  locationId: string,
  excludedBookingId?: string
): Promise<boolean> => {
  try {
    const params = new URLSearchParams({
      masterId: masterId.toString(),
      startTime,
      endTime,
      locationId: locationId.toString(),
    });
    if (excludedBookingId) params.append('excludedBookingId', excludedBookingId);

    const response = await api.fetchWithAuth(`${BASE_URL}/check-availability?${params.toString()}`);
    const data = await handleResponse<{ isAvailable: boolean }>(response);
    return data.isAvailable === true;
  } catch {
    return false;
  }
};
