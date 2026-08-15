import type { Master, MasterCreateUpdateModel, Service, MasterListModel } from '../components/types';
import { getAuthHeadersForFileUpload } from '../utils/auth';
import { api } from './interceptor';
import { handleDeleteResponse, handleResponse } from './errorHandler';

const BASE_URL = '/api/masters';
const SERVICE_URL = '/api/services';

export const fetchMasterList = async (): Promise<MasterListModel[]> => {
  const response = await api.fetchWithAuth(BASE_URL);
  return handleResponse<MasterListModel[]>(response);
};

export const fetchMasterDetails = async (id: number): Promise<Master> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/details/${id}`);
  return handleResponse<Master>(response);
};

export const createMaster = async (payload: MasterCreateUpdateModel): Promise<Master> => {
  if (!payload.name?.trim()) throw new Error('Master name is required');
  if (!payload.locationId) {
    throw new Error('LocationId is required to create a master');
  }

  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<any>(response);
  return data.master || data;
};

export const getMasterQrCode = async (masterId: number): Promise<Blob> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${masterId}/qrcode`);
  if (!response.ok) {
    const details = await response.text().catch(() => '');
    throw new Error(`Failed to fetch QR code (${response.status})${details ? `: ${details}` : ''}`);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('image')) {
    const details = await response.text().catch(() => '');
    throw new Error(`Invalid QR response${details ? `: ${details}` : ''}`);
  }
  return response.blob();
};

export const updateMaster = async (id: number, payload: MasterCreateUpdateModel): Promise<Master> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  const data = await handleResponse<any>(response);
  return data.master || data;
};

export const deleteMaster = async (id: number): Promise<{ success: boolean; message: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, { method: 'DELETE' });
  return handleDeleteResponse(response, 'Master deleted successfully');
};

export const fetchAllServices = async (): Promise<Service[]> => {
  const response = await api.fetchWithAuth(SERVICE_URL);
  return handleResponse<Service[]>(response);
};

export const uploadMasterAvatar = async (masterId: number, file: File): Promise<string> => {
  if (!masterId || isNaN(masterId) || masterId <= 0) {
    throw new Error(`Invalid master ID: ${masterId}`);
  }

  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
  const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));
  if (!allowedExtensions.includes(fileExtension)) {
    throw new Error('Invalid file type. Allowed: .jpg, .jpeg, .png, .gif, .webp');
  }
  if (file.size > 5 * 1024 * 1024) throw new Error('File size exceeds 5MB');

  const formData = new FormData();
  formData.append('file', file);
  const response = await api.fetchWithAuth(`${BASE_URL}/${masterId}/avatar`, {
    method: 'POST',
    headers: getAuthHeadersForFileUpload(),
    body: formData,
  });
  const data = await handleResponse<any>(response);
  return data.avatarUrl || data.url || data;
};
