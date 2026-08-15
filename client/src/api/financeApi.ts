import type { SubscriptionStatus, PaddleConfig, PaddleTransaction } from '../components/types';
import { api } from './interceptor';
import { handleResponse } from './errorHandler';

const BASE_URL = '/api/paddle';

/** Paddle Checkout accepts customer id OR email details, never both. */
export function buildPaddleCustomer(
  paddleCustomerId?: string | null,
  email?: string | null
): { id: string } | { email: string } | undefined {
  const id = paddleCustomerId?.trim();
  if (id) return { id };
  const normalizedEmail = email?.trim();
  if (normalizedEmail) return { email: normalizedEmail };
  return undefined;
}

export const getPaddleConfig = async (): Promise<PaddleConfig> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/config`);
  return handleResponse<PaddleConfig>(response);
};

export const initializePaddle = async (): Promise<void> => {
  if (window.Paddle) return;

  const config = await getPaddleConfig();
  const script = document.createElement('script');
  script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
  script.async = true;
  document.head.appendChild(script);

  await new Promise<void>((resolve, reject) => {
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Paddle.js'));
    setTimeout(resolve, 3000);
  });

  if (config.environment === 'sandbox') {
    window.Paddle.Environment.set('sandbox');
  }
  window.Paddle.Initialize({
    token: config.token,
    checkout: {
      settings: {
        theme: 'light',
        displayMode: 'overlay',
        locale: 'en',
        allowLogout: true,
        frameTarget: null,
        frameInitialHeight: 450,
        frameStyle: 'min-width: 312px;',
      },
    },
    eventCallback: (event: { name?: string }) => {
      if (event?.name === 'checkout.closed') {
        window.location.reload();
      }
    },
  });
};

export const fetchSubscriptionStatus = async (): Promise<SubscriptionStatus> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/subscription-status`);
  return handleResponse<SubscriptionStatus>(response);
};

export const openPaddleCheckout = async (priceId: string): Promise<void> => {
  await initializePaddle();
  const prepared = await prepareSubscriptionCheckout();
  await window.Paddle.Checkout.open({
    items: [{ priceId, quantity: 1 }],
    customer: buildPaddleCustomer(prepared.paddleCustomerId, prepared.email),
    customData: { user_id: localStorage.getItem('userId') || '', type: 'subscription' },
  });
};

/** Opens Paddle checkout overlay (no redirect URL from backend). */
export const getSubscribeLink = async (priceId?: string): Promise<{ url: string }> => {
  const config = await getPaddleConfig();
  const resolvedPriceId = priceId || config.subscriptionPriceId;
  if (!resolvedPriceId) {
    throw new Error('Subscription price is not configured.');
  }
  await openPaddleCheckout(resolvedPriceId);
  return { url: '' };
};

/** @deprecated Use getSubscribeLink / Paddle overlay checkout. */
export const getSubscribeLinkWithLocations = async (
  _basePriceId: string = 'pro_monthly',
  _extraLocationPriceId: string = 'extra_location',
  extraLocationsCount: number = 0
): Promise<{ url: string }> => {
  const config = await getPaddleConfig();
  const priceId = config.subscriptionPriceId;
  if (!priceId) throw new Error('Subscription price is not configured.');
  await openPaddleCheckout(priceId);
  return { url: '' };
};

export interface CancelSubscriptionResult {
  message: string;
  status: string;
  canceledAt?: string;
  subscriptionEndsAt?: string;
}

export const cancelSubscription = async (
  effectiveFrom: 'next_billing_period' | 'immediately' = 'next_billing_period'
): Promise<CancelSubscriptionResult> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/cancel-subscription`, {
    method: 'POST',
    body: JSON.stringify({ effectiveFrom }),
  });
  return handleResponse<CancelSubscriptionResult>(response);
};

export const purchaseLocationSlots = async (
  quantity: number
): Promise<{ message: string; requiresCheckout?: boolean; transactionId?: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/purchase-location-slots`, {
    method: 'POST',
    body: JSON.stringify({ quantity }),
  });
  return handleResponse<{ message: string; requiresCheckout?: boolean; transactionId?: string }>(response);
};

/** Ensures a Paddle customer exists and returns ids for checkout. */
export const prepareSubscriptionCheckout = async (): Promise<{
  paddleCustomerId: string;
  email: string;
  discountPercent?: number;
  discountId?: string | null;
  message: string;
}> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/prepare-subscription-checkout`, {
    method: 'POST',
  });
  return handleResponse<{
    paddleCustomerId: string;
    email: string;
    discountPercent?: number;
    discountId?: string | null;
    message: string;
  }>(response);
};

/** Creates a Paddle transaction with custom_data, then open checkout with returned transactionId. */
export const prepareLocationCheckout = async (
  quantity: number
): Promise<{ transactionId: string; paddleCustomerId?: string; email?: string; message: string }> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/prepare-location-checkout`, {
    method: 'POST',
    body: JSON.stringify({ quantity }),
  });
  return handleResponse<{ transactionId: string; paddleCustomerId?: string; email?: string; message: string }>(response);
};

/** Reconcile PurchasedLocationSlots from completed Paddle location_addon transactions. */
export const syncLocationSlotsFromPaddle = async (): Promise<{
  message: string;
  purchasedLocationSlots: number;
  synced?: boolean;
}> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/sync-location-slots`, { method: 'POST' });
  return handleResponse<{ message: string; purchasedLocationSlots: number }>(response);
};

export const fetchTransactions = async (): Promise<PaddleTransaction[]> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/transactions`);
  return handleResponse<PaddleTransaction[]>(response);
};
