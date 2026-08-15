import { api } from './interceptor';
import { handleResponse } from './errorHandler';

export type SupportCategory = 'Billing' | 'Booking' | 'Account' | 'Bug' | 'Other';

export interface SupportContactRequest {
  category: SupportCategory;
  message: string;
  pageUrl?: string;
  locationName?: string;
}

export interface SupportContactResponse {
  success: boolean;
  message: string;
  supportEmail?: string;
}

export const sendSupportMessage = async (
  payload: SupportContactRequest
): Promise<SupportContactResponse> => {
  const response = await api.fetchWithAuth('/api/support/contact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return handleResponse<SupportContactResponse>(response);
};
