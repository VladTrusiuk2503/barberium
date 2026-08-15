import type { ExportRequest, LocationListItem, ExportDataType } from '../components/types';
import { api } from './interceptor';
import { getLocationIdFromToken } from '../utils/auth';
import { handleResponse, handleFileResponse } from './errorHandler';

const BASE_URL = '/api/export';

export const getCurrentLocationId = (): string | null => {
  try {
    return getLocationIdFromToken();
  } catch {
    return null;
  }
};

const triggerDownload = (blob: Blob, filename: string): void => {
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(downloadUrl);
};

export const exportData = async (dataType: ExportDataType): Promise<void> => {
  const locationId = getCurrentLocationId();
  if (!locationId) throw new Error('Failed to get location ID');

  const response = await api.fetchWithAuth(`${BASE_URL}/export/${dataType}`, { method: 'GET' });
  const blob = await handleFileResponse(response);
  const timestamp = new Date().toISOString().split('T')[0];
  triggerDownload(blob, `${dataType}-location${locationId}-${timestamp}.csv`);
};

export const exportDataWithFilters = async (request: ExportRequest): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/export`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
  const blob = await handleFileResponse(response);
  const timestamp = new Date().toISOString().split('T')[0];
  triggerDownload(blob, `${request.dataType}-location${request.locationId}-${timestamp}.csv`);
};

export const getExportLocations = async (): Promise<LocationListItem[]> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/locations`);
  return handleResponse<LocationListItem[]>(response);
};
