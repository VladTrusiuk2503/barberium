import type { Client, ClientDetails, ClientCreateUpdatePayload, Booking } from '../components/types';
import { api } from './interceptor';
import { handleDeleteResponse, handleResponse } from './errorHandler';

const BASE_URL = '/api/clients';

export const fetchClients = async (search?: string): Promise<Client[]> => {
  const url = search ? `${BASE_URL}?search=${encodeURIComponent(search)}` : BASE_URL;
  const response = await api.fetchWithAuth(url);
  return handleResponse<Client[]>(response);
};

export const fetchClientDetails = async (id: number): Promise<ClientDetails> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`);
  const data = await handleResponse<ClientDetails>(response);
  return {
    id: data.id,
    fullName: data.fullName,
    phoneNumber: data.phoneNumber,
    email: data.email,
    bookingsCount: data.bookingsCount,
    lastBookingDate: data.lastBookingDate,
    locationId: data.locationId,
    bookings: data.bookings,
  };
};

export const createClient = async (payload: ClientCreateUpdatePayload): Promise<Client> => {
  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return handleResponse<Client>(response);
};

export const updateClient = async (id: number, payload: ClientCreateUpdatePayload): Promise<Client> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return handleResponse<Client>(response);
};

export const deleteClient = async (id: number): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, { method: 'DELETE' });
  await handleDeleteResponse(response, 'Client deleted');
};

export const searchClients = async (phone: string, name?: string): Promise<Client[]> => {
  let url = `${BASE_URL}/search?phone=${encodeURIComponent(phone)}`;
  if (name) url += `&name=${encodeURIComponent(name)}`;
  const response = await api.fetchWithAuth(url);
  return handleResponse<Client[]>(response);
};

export const fetchClientBookings = async (id: number, upcoming?: boolean): Promise<Booking[]> => {
  let url = `${BASE_URL}/${id}/bookings`;
  if (upcoming !== undefined) url += `?upcoming=${upcoming}`;
  const response = await api.fetchWithAuth(url);
  return handleResponse<Booking[]>(response);
};

export const uploadClientAvatar = async (id: number, file: File): Promise<{ avatarUrl: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}/avatar`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse<{ avatarUrl: string }>(response);
};
