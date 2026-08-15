import type {
  TestConnectionResponse,
  TestConnectionRequest,
  PaymentSettingsViewModel,
  StripeSettings,
} from '../components/types';
import { getLocationIdFromToken } from '../utils/auth';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';

const API_BASE_URL = '/api/stripesettings';

export const stripeSettingsApi = {
  async getSettings(locationId?: string): Promise<StripeSettings> {
    const finalLocationId = locationId || getLocationIdFromToken();
    const response = await api.fetchWithAuth(`${API_BASE_URL}/${finalLocationId}`);
    return handleResponse<StripeSettings>(response);
  },

  async saveSettings(settings: PaymentSettingsViewModel): Promise<StripeSettings> {
    const finalSettings = {
      ...settings,
      locationId: settings.locationId || getLocationIdFromToken(),
    };
    const response = await api.fetchWithAuth(`${API_BASE_URL}/save`, {
      method: 'POST',
      body: JSON.stringify(finalSettings),
    });
    return handleResponse<StripeSettings>(response);
  },

  async testConnection(request: TestConnectionRequest): Promise<TestConnectionResponse> {
    const finalRequest = {
      ...request,
      locationId: request.locationId || getLocationIdFromToken(),
    };
    const response = await api.fetchWithAuth(`${API_BASE_URL}/test-connection`, {
      method: 'POST',
      body: JSON.stringify(finalRequest),
    });
    return handleResponse<TestConnectionResponse>(response);
  },

  async disableStripe(locationId?: string): Promise<{ message: string }> {
    const finalLocationId = locationId || getLocationIdFromToken();
    const response = await api.fetchWithAuth(`${API_BASE_URL}/${finalLocationId}`, {
      method: 'DELETE',
    });
    return handleResponse<{ message: string }>(response);
  },
};

export default stripeSettingsApi;
