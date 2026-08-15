import { clearAuthTokens } from '../utils/auth';

export const handleAuthError = (status: number): void => {
  if (status === 401) {
    clearAuthTokens();
    window.location.href = '/login';
    throw new Error('Session expired. Please log in again.');
  }
  if (status === 403) {
    throw new Error('No access to this location');
  }
};

export const parseErrorMessage = async (response: Response): Promise<string> => {
  const errorText = await response.text();
  let message = `HTTP ${response.status}: ${response.statusText}`;
  try {
    const json = JSON.parse(errorText);
    message = json.message || json.error || json.details || message;
  } catch {
    message = errorText || message;
  }
  return message;
};

export const handleResponse = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    handleAuthError(response.status);
    throw new Error(await parseErrorMessage(response));
  }
  if (response.status === 204) return {} as T;
  return response.json();
};

export const handleFileResponse = async (response: Response): Promise<Blob> => {
  if (!response.ok) {
    handleAuthError(response.status);
    throw new Error(await parseErrorMessage(response));
  }
  return response.blob();
};

export const handleDeleteResponse = async (
  response: Response,
  successMessage: string
): Promise<{ success: boolean; message: string }> => {
  if (response.ok) {
    if (response.status === 204) {
      return { success: true, message: successMessage };
    }
    try {
      const data = await response.json();
      return { success: true, message: data.message || successMessage };
    } catch {
      return { success: true, message: successMessage };
    }
  }
  handleAuthError(response.status);
  throw new Error(await parseErrorMessage(response));
};

export const throwIfNotOk = async (response: Response): Promise<void> => {
  if (!response.ok) {
    handleAuthError(response.status);
    throw new Error(await parseErrorMessage(response));
  }
};

export const throwApiError = async (
  response: Response,
  fallbackMessage: string
): Promise<never> => {
  handleAuthError(response.status);
  const errorText = await response.text();
  let errorData: Record<string, unknown> = { message: fallbackMessage };
  try {
    errorData = JSON.parse(errorText);
  } catch {
    if (errorText) errorData = { message: errorText };
  }
  const message =
    (typeof errorData.message === 'string' && errorData.message) ||
    (typeof errorData.error === 'string' && errorData.error) ||
    fallbackMessage;
  const err = new Error(message);
  if (response.status === 400) {
    (err as Error & { response?: { data: unknown } }).response = { data: errorData };
  }
  throw err;
};
