import type { ImportConfirmResponse, ImportPreviewResponse, ImportTargetFieldKey } from '../components/types';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';

const BASE_URL = '/api/import';

export const previewImport = async (
  file: File,
  columnMapping?: Partial<Record<ImportTargetFieldKey, string | null>>
): Promise<ImportPreviewResponse> => {
  const formData = new FormData();
  formData.append('file', file);
  if (columnMapping) {
    formData.append('columnMapping', JSON.stringify(columnMapping));
  }

  const response = await api.fetchWithAuth(`${BASE_URL}/preview`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse<ImportPreviewResponse>(response);
};

export const confirmImport = async (
  file: File,
  columnMapping: Partial<Record<ImportTargetFieldKey, string | null>>
): Promise<ImportConfirmResponse> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('columnMapping', JSON.stringify(columnMapping));

  const response = await api.fetchWithAuth(`${BASE_URL}/confirm`, {
    method: 'POST',
    body: formData,
  });
  return handleResponse<ImportConfirmResponse>(response);
};
