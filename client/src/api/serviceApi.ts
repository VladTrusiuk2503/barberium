import type { Service, ServiceCreateUpdatePayload } from '../components/types';
import { api } from './interceptor';
import { getAuthToken, getAuthHeaders, getLocationIdFromToken } from '../utils/auth';
import { handleDeleteResponse, handleResponse } from './errorHandler';

const BASE_URL = '/api/services';

export const fetchServices = async (): Promise<Service[]> => {
  const response = await api.fetchWithAuth(BASE_URL);
  return handleResponse<Service[]>(response);
};

export const fetchServiceById = async (id: number): Promise<Service> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`);
  return handleResponse<Service>(response);
};

export const createService = async (payload: ServiceCreateUpdatePayload): Promise<Service> => {
  if (!payload.name?.trim()) throw new Error('Service name is required');
  if (payload.price <= 0) throw new Error('Price must be greater than 0');
  if (payload.durationMinutes <= 0) throw new Error('Duration must be greater than 0');

  const finalPayload = {
    ...payload,
    durationMinutes: Math.round(payload.durationMinutes),
    locationId: payload.locationId || getLocationIdFromToken(),
  };
  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(finalPayload),
  });
  return handleResponse<Service>(response);
};

export const updateService = async (id: number, payload: ServiceCreateUpdatePayload): Promise<Service> => {
  if (!payload.name?.trim()) throw new Error('Service name is required');
  if (payload.price <= 0) throw new Error('Price must be greater than 0');
  if (payload.durationMinutes <= 0) throw new Error('Duration must be greater than 0');

  const finalPayload = {
    ...payload,
    durationMinutes: Math.round(payload.durationMinutes),
    locationId: payload.locationId || getLocationIdFromToken(),
  };
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(finalPayload),
  });
  return handleResponse<Service>(response);
};

export const deleteService = async (id: number): Promise<{ success: boolean; message: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, { method: 'DELETE' });
  return handleDeleteResponse(response, 'Service successfully deactivated');
};

export const searchServices = async (searchTerm: string): Promise<Service[]> => {
  const allServices = await fetchServices();
  if (!searchTerm.trim()) return allServices;
  const term = searchTerm.toLowerCase();
  return allServices.filter(
    s => s.name.toLowerCase().includes(term) ||
         (s.description && s.description.toLowerCase().includes(term))
  );
};

export const fetchActiveServices = async (): Promise<Service[]> => {
  const allServices = await fetchServices();
  return allServices.filter(s => s.isActive);
};

export const fetchServicesByLocation = async (locationId?: string): Promise<Service[]> => {
  const allServices = await fetchServices();
  const id = locationId ?? getLocationIdFromToken();
  return allServices.filter(s => s.locationId === id);
};

export const checkAuth = (): boolean => !!getAuthToken();
