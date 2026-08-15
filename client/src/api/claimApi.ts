import { getApiBaseUrl } from '../config/apiBaseUrl';
import { syncCurrentLocationIdFromToken } from '../utils/auth';
import { startAutoRefresh } from './authApi';

const BASE_URL = `${getApiBaseUrl()}/api/claim`;

export interface ClaimInvitePublic {
  shopName: string;
  address: string;
  timeZone: string;
  discountPercent: number;
  isValid: boolean;
  message?: string;
}

export interface ClaimOnboardingResponse {
  success: boolean;
  message: string;
  token?: string;
  refreshToken?: string;
  userId?: string;
  username?: string;
  role?: string;
  locationId?: string;
  shopName?: string;
  discountPercent?: number;
  trialEndDate?: string;
}

export const fetchClaimInvite = async (token: string): Promise<ClaimInvitePublic> => {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(token)}`, {
    credentials: 'include',
  });
  const data = (await response.json()) as ClaimInvitePublic;
  if (!response.ok && !data.shopName) {
    throw new Error(data.message || 'Invite not found.');
  }
  return data;
};

export const claimInvite = async (
  token: string,
  email: string,
  password: string
): Promise<ClaimOnboardingResponse> => {
  const response = await fetch(`${BASE_URL}/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const data = (await response.json().catch(() => null)) as ClaimOnboardingResponse | null;
  if (!response.ok || !data?.success) {
    throw new Error(data?.message || 'Could not claim this invite. Please try again.');
  }

  if (data.token) {
    localStorage.clear();
    localStorage.setItem('accessToken', data.token);
    localStorage.setItem('username', data.username || email.trim());
    localStorage.setItem('role', data.role || 'Admin');
    localStorage.setItem(
      'user',
      JSON.stringify({
        id: data.userId,
        username: data.username || email.trim(),
        role: data.role || 'Admin',
      })
    );
    localStorage.setItem('onboardingCompleted', 'true');
    sessionStorage.setItem('onboardingJustCompleted', 'true');
    sessionStorage.setItem('showClaimWelcomeModal', 'true');
    if (typeof data.discountPercent === 'number' && data.discountPercent > 0) {
      sessionStorage.setItem('claimWelcomeDiscountPercent', String(data.discountPercent));
    }
    syncCurrentLocationIdFromToken(data.token);
    startAutoRefresh(6);
  }

  return data;
};
