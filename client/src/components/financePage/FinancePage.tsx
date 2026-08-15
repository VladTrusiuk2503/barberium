import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import BackHeader from '../../components/common/Header/BackHeader';
import styles from './FinancePage.module.css';
import {
  buildPaddleCustomer,
  cancelSubscription,
  getPaddleConfig,
  prepareLocationCheckout,
  prepareSubscriptionCheckout,
  purchaseLocationSlots,
  syncLocationSlotsFromPaddle,
} from '../../api/financeApi';
import { checkCanCreateLocation } from '../../api/locationApi';
import type { PaddleConfig } from '../../components/types';
import { SettingsGridSkeleton } from '../common/Skeleton';
import {
  SUBSCRIPTION_PRICE_USD,
  discountedSubscriptionPrice,
  formatUsd,
} from '../../constants/pricing';

declare global {
  interface Window {
    Paddle: any;
  }
}

const BASE_URL = `${import.meta.env.VITE_API_URL}/api/paddle`;

const getAuthToken = (): string | null => {
  return localStorage.getItem('accessToken') ||
         localStorage.getItem('token') ||
         sessionStorage.getItem('accessToken') ||
         sessionStorage.getItem('token') ||
         null;
};

const getAuthHeaders = (): Record<string, string> => {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };
};

const getUserIdFromToken = (): string | null => {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const decoded = JSON.parse(jsonPayload);
    return decoded.UserId || decoded.userId || decoded.sub || decoded.user_id || null;
  } catch {
    return null;
  }
};

const resolveLocationAddonPriceId = (config: PaddleConfig): string | null => {
  if (config.locationAddonPriceId) {
    const configured = findAddonPrice(config, config.locationAddonPriceId);
    if (configured && isRecurringAddonPrice(configured)) return configured.id;
  }

  const addonProduct = config.products?.find(p =>
    p.name.toLowerCase().includes('location') ||
    p.name.toLowerCase().includes('additional')
  );

  const recurringPrice = addonProduct?.prices?.find(isRecurringAddonPrice);
  if (recurringPrice) return recurringPrice.id;

  return config.locationAddonPriceId ?? addonProduct?.prices?.[0]?.id ?? null;
};

const isRecurringAddonPrice = (price: PaddleConfigPrice): boolean =>
  !!price.interval &&
  price.interval !== 'one_time';

const findAddonPrice = (config: PaddleConfig, priceId: string): PaddleConfigPrice | undefined => {
  for (const product of config.products ?? []) {
    const price = product.prices?.find(p => p.id === priceId) as PaddleConfigPrice | undefined;
    if (price) return price;
  }
  return undefined;
};

const resolveAddonUnitPrice = (config: PaddleConfig): number | null => {
  const priceId = resolveLocationAddonPriceId(config);
  if (!priceId) return null;
  for (const product of config.products ?? []) {
    const price = product.prices?.find(p => p.id === priceId) as PaddleConfigPrice | undefined;
    if (!price) continue;
    if (typeof price.amount === 'number') return price.amount;
    const rawAmount = price.unitPrice?.amount;
    if (rawAmount) return parseFloat(rawAmount) / 100;
  }
  return null;
};

type PaddleConfigPrice = {
  id: string;
  amount?: number;
  interval?: string;
  unitPrice?: { amount: string; currencyCode: string };
};

interface SubscriptionInfo {
  status: string;
  daysLeft: number;
  trialEndDate?: string;
  trialStartedAt?: string;
  nextPaymentDate?: string;
  subscriptionEndsAt?: string;
  canceledAt?: string;
  totalLocations: number;
  hasPaddleSubscription?: boolean;
  discountPercent?: number;
}

interface LocationInfo {
  canCreate: boolean;
  currentCount?: number;
  limit?: number;
  remaining?: number;
  needsUpgrade?: boolean;
}

type ActionBanner = {
  type: 'success' | 'error' | 'info';
  text: string;
};

const formatAccessDate = (date?: string): string | null => {
  if (!date) return null;
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

const getAccessEndDate = (subscription: SubscriptionInfo | null): string | undefined =>
  subscription?.subscriptionEndsAt ?? subscription?.nextPaymentDate;

const getUserRole = (): string | null => localStorage.getItem('role');

const isSuperAdminBillingBypass = (): boolean =>
  getUserRole() === 'SuperAdmin' && localStorage.getItem('isImpersonating') !== 'true';

const FinancePage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdminAccount = isSuperAdminBillingBypass();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [locationInfo, setLocationInfo] = useState<LocationInfo | null>(null);
  const [paddleLoaded, setPaddleLoaded] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [locationProcessing, setLocationProcessing] = useState(false);
  const [previewPrice, setPreviewPrice] = useState<string>(formatUsd(SUBSCRIPTION_PRICE_USD));
  const [listPriceLabel, setListPriceLabel] = useState<string>(formatUsd(SUBSCRIPTION_PRICE_USD));
  const [claimDiscountId, setClaimDiscountId] = useState<string | null>(null);
  const [subscriptionPriceId, setSubscriptionPriceId] = useState<string | null>(null);
  const [locationAddonPriceId, setLocationAddonPriceId] = useState<string | null>(null);
  const [addonUnitPrice, setAddonUnitPrice] = useState<number | null>(null);
  const [enableTestLocationPurchase, setEnableTestLocationPurchase] = useState(false);
  const [locationPurchaseMessage, setLocationPurchaseMessage] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<ActionBanner | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showTrialCheckoutModal, setShowTrialCheckoutModal] = useState(false);
  const [canceling, setCanceling] = useState(false);

  const isSuccess = searchParams.get('payment') === 'success';
  const isCanceled = searchParams.get('payment') === 'canceled';
  const buyLocationsAction = searchParams.get('action') === 'buy_locations';

  const fetchSubscriptionStatus = async () => {
    try {
      const res = await fetch(`${BASE_URL}/subscription-status`, {
        headers: getAuthHeaders(),
      });
      if (res.status === 401) {
        setError('Authentication failed. Please log in again.');
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const hasPaddleSub = data.hasPaddleSubscription === true;

      setSubscription({ ...data, hasPaddleSubscription: hasPaddleSub });
      if (data.status === 'active' && hasPaddleSub) {
        localStorage.setItem('hasPaddleSubscription', 'true');
      } else if (data.status === 'cancelled') {
        localStorage.removeItem('hasPaddleSubscription');
      }
    } catch (err) {
      console.error('Failed to fetch subscription status:', err);
      setSubscription(null);
    }
  };

  const fetchLocationInfo = async () => {
    try {
      const info = await checkCanCreateLocation();
      setLocationInfo(info);
    } catch (err) {
      console.error('Failed to fetch location info:', err);
    }
  };

  const loadPaddleScript = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (window.Paddle) {
        resolve();
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Paddle script'));
      document.head.appendChild(script);
    });
  };

  const initializePaddleWithToken = async (token: string, environment: string) => {
    if (!window.Paddle) {
      throw new Error('Paddle script not loaded');
    }
    if (environment === 'sandbox') {
      window.Paddle.Environment.set('sandbox');
    }
    window.Paddle.Initialize({
      token,
      eventCallback: (event: { name?: string }) => {
        if (event?.name === 'checkout.closed') {
          window.location.reload();
        }
      },
    });
  };

  const openCheckout = async () => {
    if (!window.Paddle || !subscriptionPriceId) {
      setError('Payment system not ready. Please wait.');
      return;
    }

    setProcessing(true);
    try {
      const prepared = await prepareSubscriptionCheckout();
      const checkoutOptions: Record<string, unknown> = {
        items: [{ priceId: subscriptionPriceId, quantity: 1 }],
        customer: buildPaddleCustomer(prepared.paddleCustomerId, prepared.email),
        customData: { user_id: userId, type: 'subscription' },
      };
      const discountId = prepared.discountId?.trim() || claimDiscountId;
      if (discountId && (prepared.discountPercent ?? subscription?.discountPercent ?? 0) > 0) {
        checkoutOptions.discountId = discountId;
      }
      await window.Paddle.Checkout.open(checkoutOptions);
      setTimeout(() => setProcessing(false), 2000);
    } catch (err) {
      console.error('Checkout error:', err);
      setError(err instanceof Error ? err.message : 'Failed to open checkout. Try again.');
      setProcessing(false);
    }
  };

  const handlePurchase = async (endTrialEarly = false) => {
    if (!window.Paddle || !subscriptionPriceId) {
      setError('Payment system not ready. Please wait.');
      return;
    }

    const isOnValidTrial =
      subscription?.status === 'trial' && (subscription.daysLeft ?? 0) > 0;

    if (endTrialEarly || isOnValidTrial) {
      setShowTrialCheckoutModal(true);
      return;
    }

    await openCheckout();
  };

  const handleBuyLocation = useCallback(async () => {
    const isOnValidTrial =
      subscription?.status === 'trial' && (subscription.daysLeft ?? 0) > 0;

    if (subscription?.status !== 'active' && !isOnValidTrial) {
      setLocationPurchaseMessage('An active subscription or trial is required before buying additional locations.');
      return;
    }

    const checkoutDuringTrial =
      isOnValidTrial &&
      !enableTestLocationPurchase &&
      !subscription?.hasPaddleSubscription;

    if (checkoutDuringTrial) {
      if (!window.Paddle || !locationAddonPriceId) {
        setLocationPurchaseMessage('Payment system not ready. Please wait and try again.');
        return;
      }
      if (!userId) {
        setLocationPurchaseMessage('Could not identify your account. Please log in again.');
        return;
      }

      setLocationProcessing(true);
      setLocationPurchaseMessage(null);
      try {
        try {
          const prepared = await prepareLocationCheckout(1);
          await window.Paddle.Checkout.open({
            transactionId: prepared.transactionId,
            customer: buildPaddleCustomer(prepared.paddleCustomerId, prepared.email),
          });
        } catch (prepareErr) {
          console.warn('Prepare checkout failed, using direct Paddle checkout:', prepareErr);
          const message = prepareErr instanceof Error ? prepareErr.message : '';
          const prepared = await prepareSubscriptionCheckout();
          await window.Paddle.Checkout.open({
            items: [{ priceId: locationAddonPriceId, quantity: 1 }],
            customer: buildPaddleCustomer(prepared.paddleCustomerId, prepared.email),
            customData: { user_id: userId, type: 'location_addon', quantity: 1 },
          });
          if (message) {
            setLocationPurchaseMessage(`${message} — opened standard checkout.`);
          }
        }
        setLocationPurchaseMessage((prev) =>
          prev ?? 'Complete checkout to add the location. Your limit updates after payment.'
        );
      } catch (err) {
        console.error('Location checkout error:', err);
        const message = err instanceof Error ? err.message : 'Failed to open checkout. Try again.';
        setLocationPurchaseMessage(message);
      } finally {
        setLocationProcessing(false);
      }
      return;
    }

    if (!enableTestLocationPurchase && !subscription?.hasPaddleSubscription) {
      setLocationPurchaseMessage('An active paid Paddle subscription is required before buying additional locations.');
      return;
    }

    setLocationProcessing(true);
    setLocationPurchaseMessage(null);
    try {
      const result = await purchaseLocationSlots(1);

      if (result.requiresCheckout) {
        if (!window.Paddle) {
          setLocationPurchaseMessage('Payment system not ready. Please wait and try again.');
          return;
        }

        if (result.transactionId) {
          const prepared = await prepareSubscriptionCheckout();
          await window.Paddle.Checkout.open({
            transactionId: result.transactionId,
            customer: buildPaddleCustomer(prepared.paddleCustomerId, prepared.email),
          });
        } else {
          const prepared = await prepareLocationCheckout(1);
          await window.Paddle.Checkout.open({
            transactionId: prepared.transactionId,
            customer: buildPaddleCustomer(prepared.paddleCustomerId, prepared.email),
          });
        }

        setLocationPurchaseMessage(
          result.message || 'Complete checkout to add the location. Your limit updates after payment.'
        );
        return;
      }

      setLocationPurchaseMessage(result.message);
      await fetchLocationInfo();
      await fetchSubscriptionStatus();
    } catch (err: any) {
      setLocationPurchaseMessage(err.message || 'Failed to purchase additional location.');
    } finally {
      setLocationProcessing(false);
    }
  }, [
    subscription?.status,
    subscription?.daysLeft,
    subscription?.hasPaddleSubscription,
    enableTestLocationPurchase,
    locationAddonPriceId,
    userId,
  ]);

  const handleCancel = () => {
    if (!subscription?.hasPaddleSubscription) {
      setActionBanner({
        type: 'info',
        text: 'You are on a free trial. There is no paid subscription to cancel.',
      });
      return;
    }

    setShowCancelModal(true);
  };

  const confirmCancelSubscription = async () => {
    setShowCancelModal(false);
    setCanceling(true);
    setActionBanner(null);

    try {
      const result = await cancelSubscription('next_billing_period');
      const accessEndsAt = formatAccessDate(
        result.subscriptionEndsAt ?? getAccessEndDate(subscription) ?? undefined
      );
      const successText = result.message || 'Subscription cancelled successfully.';
      const accessNote = accessEndsAt
        ? ` You keep full access until ${accessEndsAt}.`
        : ' You keep full access until the end of your current billing period.';

      setActionBanner({
        type: 'success',
        text: successText + accessNote,
      });
      await fetchSubscriptionStatus();
      await fetchLocationInfo();
    } catch (err) {
      console.error('Cancel error:', err);
      const message =
        err instanceof Error ? err.message : 'Failed to cancel subscription. Please contact support.';

      if (message.toLowerCase().includes('subscription not found')) {
        localStorage.removeItem('hasPaddleSubscription');
        await fetchSubscriptionStatus();
        setActionBanner({
          type: 'info',
          text: 'No active paid subscription was found.',
        });
      } else {
        setActionBanner({
          type: 'error',
          text: message,
        });
      }
    } finally {
      setCanceling(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        if (isSuperAdminAccount) {
          return;
        }

        const config = await getPaddleConfig();

        if (!config.token) {
          throw new Error('No Paddle token received from backend');
        }

        const addonPriceId = resolveLocationAddonPriceId(config);
        setLocationAddonPriceId(addonPriceId);
        setAddonUnitPrice(resolveAddonUnitPrice(config));
        setEnableTestLocationPurchase(config.enableTestLocationPurchase === true);

        let foundPriceId = config.subscriptionPriceId ?? null;
        if (!foundPriceId && config.products?.length) {
          for (const product of config.products) {
            if (product.name.toLowerCase().includes('subscription') ||
                product.name.toLowerCase().includes('pro')) {
              if (product.prices?.length) {
                foundPriceId = product.prices[0].id;
                break;
              }
            }
          }
          if (!foundPriceId && config.products[0]?.prices?.[0]) {
            foundPriceId = config.products[0].prices[0].id;
          }
        }

        if (!foundPriceId) {
          throw new Error('No price ID found for subscription');
        }

        setSubscriptionPriceId(foundPriceId);
        setClaimDiscountId(config.claimDiscountId?.trim() || null);
        await loadPaddleScript();
        await initializePaddleWithToken(config.token, config.environment);
        setPaddleLoaded(true);

        try {
          const preview = await window.Paddle.PricePreview({
            items: [{ priceId: foundPriceId, quantity: 1 }],
          });
          if (preview?.data?.[0]) {
            const p = preview.data[0];
            const formatted = new Intl.NumberFormat('en-US', {
              style: 'currency',
              currency: p.currency,
            }).format(p.total);
            setListPriceLabel(formatted);
            setPreviewPrice(formatted);
          }
        } catch { /* optional */ }

        if (addonPriceId) {
          try {
            const addonPreview = await window.Paddle.PricePreview({
              items: [{ priceId: addonPriceId, quantity: 1 }],
            });
            if (addonPreview?.data?.[0]) {
              const p = addonPreview.data[0];
              setAddonUnitPrice(p.total);
            }
          } catch { /* optional */ }
        }
      } catch (err) {
        console.error('Init error:', err);
        setError('Failed to initialize payment system: ' + (err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [isSuperAdminAccount]);

  useEffect(() => {
    setUserId(getUserIdFromToken());
  }, []);

  useEffect(() => {
    fetchSubscriptionStatus();
    fetchLocationInfo();
  }, []);

  useEffect(() => {
    if (isSuperAdminAccount || !paddleLoaded) return;
    fetchSubscriptionStatus();
  }, [paddleLoaded, isSuperAdminAccount]);

  useEffect(() => {
    if (isSuperAdminAccount || !paddleLoaded || !subscription) return;
    if (!subscription.hasPaddleSubscription) return;

    void syncLocationSlotsFromPaddle()
      .then((result) => {
        if (result.synced !== false) {
          return fetchLocationInfo();
        }
      })
      .catch(() => { /* Paddle customer may not exist yet */ });
  }, [paddleLoaded, subscription?.hasPaddleSubscription, subscription?.status, isSuperAdminAccount]);

  useEffect(() => {
    const isOnValidTrial =
      subscription?.status === 'trial' && (subscription.daysLeft ?? 0) > 0;
    if (!loading && buyLocationsAction && (subscription?.status === 'active' || isOnValidTrial)) {
      handleBuyLocation();
      setSearchParams({}, { replace: true });
    }
  }, [loading, buyLocationsAction, subscription?.status, subscription?.daysLeft, handleBuyLocation, setSearchParams]);

  const isPaidActive = subscription?.status === 'active';
  const isOnValidTrial =
    subscription?.status === 'trial' && (subscription.daysLeft ?? 0) > 0;
  const canUpgradeFromTrial = !isSuperAdminAccount && isOnValidTrial && !subscription?.hasPaddleSubscription;

  const subscriptionAllowsLocationAddons =
    !isSuperAdminAccount &&
    (subscription?.status === 'active' || isOnValidTrial);

  const canBuyLocations =
    subscriptionAllowsLocationAddons &&
    (enableTestLocationPurchase || !!locationAddonPriceId);

  const formatAddonPrice = () => {
    if (addonUnitPrice == null) return null;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(addonUnitPrice);
  };

  const discountPercent = subscription?.discountPercent ?? 0;
  const hasClaimDiscount = discountPercent > 0;
  const discountedAmount = hasClaimDiscount
    ? discountedSubscriptionPrice(discountPercent)
    : null;
  const discountedPriceLabel = discountedAmount != null ? formatUsd(discountedAmount) : null;
  const displayPriceLabel = hasClaimDiscount && discountedPriceLabel
    ? discountedPriceLabel
    : previewPrice;

  if (isSuccess && !processing) {
    return (
      <div className={styles.successContainer}>
        <div className={styles.successCard}>
          <div className={styles.successIcon}>✓</div>
          <h1>Payment Successful!</h1>
          <p>Your subscription is now active. Thank you for your purchase!</p>
          <button className={styles.primaryButton} onClick={() => navigate('/schedule')}>
            Go to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (isCanceled) {
    return (
      <div className={styles.canceledContainer}>
        <div className={styles.canceledCard}>
          <div className={styles.canceledIcon}>⚠️</div>
          <h1>Payment Canceled</h1>
          <p>No charges were made. You can try again anytime.</p>
          <button className={styles.secondaryButton} onClick={() => navigate('/finance')}>
            Back
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className={styles.financePage}>
        <BackHeader title="Finance" onBackClick={() => navigate('/settings')} showSearch={false} />
        <div className={styles.content}>
          <SettingsGridSkeleton count={3} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.errorContainer}>
        <div className={styles.errorMessage}>{error}</div>
        <button className={styles.retryButton} onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className={styles.financePage}>
      <BackHeader title="Finance" onBackClick={() => navigate('/settings')} showSearch={false} />

      <div className={styles.content}>
        {isSuperAdminAccount && (
          <div className={`${styles.actionBanner} ${styles.actionBannerInfo}`}>
            Super admin accounts have full access without Paddle billing. Payment actions are hidden to keep your Paddle dashboard clean.
          </div>
        )}

        {actionBanner && (
          <div
            className={`${styles.actionBanner} ${
              actionBanner.type === 'success'
                ? styles.actionBannerSuccess
                : actionBanner.type === 'error'
                  ? styles.actionBannerError
                  : styles.actionBannerInfo
            }`}
          >
            {actionBanner.text}
          </div>
        )}

        <div className={styles.statusCard}>
          <div className={styles.statusHeader}>
            <div className={styles.statusHeaderLeft}>
              <h2>Current Status</h2>
              <div
                className={`${styles.statusPill} ${
                  subscription?.status === 'trial'
                    ? styles.statusPillTrial
                    : subscription?.status === 'active'
                      ? styles.statusPillActive
                      : subscription?.status === 'cancelled'
                        ? styles.statusPillCancelled
                        : styles.statusPillExpired
                }`}
              >
                {subscription?.status === 'trial' ? 'FREE TRIAL' :
                 subscription?.status === 'active' ? 'ACTIVE' :
                 subscription?.status === 'cancelled' ? 'CANCELLED' :
                 subscription?.status === 'expired' ? 'EXPIRED' :
                 subscription?.status?.toUpperCase() || 'NO PLAN'}
              </div>
            </div>

            {subscription?.status === 'trial' && (
              <div className={styles.statusHeaderRight}>
                <strong>{subscription.daysLeft} days left</strong>
                <span>
                  Trial ends{' '}
                  {subscription.trialEndDate
                    ? new Date(subscription.trialEndDate).toLocaleDateString('en-US')
                    : '—'}
                </span>
              </div>
            )}

            {subscription?.status === 'active' && (
              <div className={styles.statusHeaderRight}>
                <strong>
                  {subscription.nextPaymentDate
                    ? new Date(subscription.nextPaymentDate).toLocaleDateString('en-US')
                    : '—'}
                </strong>
                <span>Next payment</span>
              </div>
            )}

            {subscription?.status === 'cancelled' && getAccessEndDate(subscription) && (
              <div className={styles.statusHeaderRight}>
                <strong>{formatAccessDate(getAccessEndDate(subscription))}</strong>
                <span>Access until</span>
              </div>
            )}

            {subscription?.status === 'expired' && (
              <div className={styles.statusHeaderRight}>
                <strong>Expired</strong>
                <span>Subscribe anytime</span>
              </div>
            )}
          </div>

          {subscription?.status === 'cancelled' && (
            <div className={styles.cancelledBanner}>
              Your subscription has been cancelled. No further charges will be made.
            </div>
          )}

          {subscription?.status === 'expired' && (
            <div className={styles.expiredMessage}>
              <span>Your free trial has ended.</span>
              <span>You can keep using the app — subscribe below whenever you&apos;re ready.</span>
            </div>
          )}

          {!isSuperAdminAccount && (
            <div className={styles.planSection}>
              <div className={styles.planTop}>
                <div className={styles.planIntro}>
                  <h2 className={styles.planTitle}>Barberium</h2>
                  {hasClaimDiscount && (
                    <p className={styles.discountBadge}>
                      Your claim discount: {discountPercent}% off — locked in for life
                    </p>
                  )}
                </div>
                <div className={styles.planPrice}>
                  {hasClaimDiscount && discountedPriceLabel ? (
                    <>
                      <span className={styles.priceWas}>{listPriceLabel}</span>
                      <span className={styles.priceNow}>{discountedPriceLabel}</span>
                    </>
                  ) : (
                    previewPrice
                  )}
                  <span className={styles.pricePeriod}>/month</span>
                </div>
              </div>

              <div className={styles.metaGrid}>
                <div className={styles.metaBox}>
                  <span>Location limit</span>
                  <strong>
                    {locationInfo?.limit != null
                      ? `${locationInfo.limit} location${locationInfo.limit === 1 ? '' : 's'}`
                      : subscription?.status === 'active'
                        ? `${locationInfo?.currentCount ?? subscription.totalLocations} active`
                        : '—'}
                  </strong>
                </div>
                <div className={styles.metaBox}>
                  <span>Billing</span>
                  <strong>
                    {subscription?.status === 'trial'
                      ? 'Starts on subscribe'
                      : subscription?.status === 'active'
                        ? 'Active'
                        : subscription?.status === 'cancelled'
                          ? (subscription.daysLeft ?? 0) > 0
                            ? `${subscription.daysLeft} days left`
                            : 'Cancelled'
                          : subscription?.status === 'expired'
                            ? 'Inactive'
                            : 'Not started'}
                  </strong>
                </div>
              </div>

              {isPaidActive ? (
                <button className={styles.activeButton} disabled>
                  Active
                </button>
              ) : canUpgradeFromTrial ? (
                <button
                  type="button"
                  className={styles.subscribeButton}
                  onClick={() => handlePurchase(true)}
                  disabled={processing || !paddleLoaded || !subscriptionPriceId}
                >
                  {processing ? 'Processing...' : `Subscribe now — ${displayPriceLabel}/mo`}
                </button>
              ) : subscription?.status === 'cancelled' ? (
                <button
                  type="button"
                  className={styles.subscribeButton}
                  onClick={() => handlePurchase()}
                  disabled={processing || !paddleLoaded || !subscriptionPriceId}
                >
                  {processing ? 'Processing...' : 'Resubscribe'}
                </button>
              ) : subscription?.status === 'expired' ? (
                <button
                  type="button"
                  className={styles.subscribeButton}
                  onClick={() => handlePurchase()}
                  disabled={processing || !paddleLoaded || !subscriptionPriceId}
                >
                  {processing ? 'Processing...' : 'Reactivate Subscription'}
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.subscribeButton}
                  onClick={() => handlePurchase()}
                  disabled={processing || !paddleLoaded || !subscriptionPriceId}
                >
                  {processing ? 'Processing...' : 'Start Free Trial →'}
                </button>
              )}

              <div className={styles.planFooter}>
                {isPaidActive && subscription?.hasPaddleSubscription ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={processing || canceling}
                    className={styles.cancelLink}
                  >
                    {canceling ? 'Cancelling...' : 'Cancel subscription'}
                  </button>
                ) : canUpgradeFromTrial ? (
                  <button
                    type="button"
                    className={styles.endTrialLink}
                    onClick={() => handlePurchase(true)}
                    disabled={processing || !paddleLoaded || !subscriptionPriceId}
                  >
                    End trial early
                  </button>
                ) : (
                  <span />
                )}
                <span className={styles.footerNote}>
                  {subscription?.status !== 'active' && subscription?.status !== 'trial'
                    ? `14-day free trial • ${displayPriceLabel}/month (+ tax at checkout) • Cancel anytime`
                    : 'Cancel anytime, export data from Settings → Export.'}
                </span>
              </div>
            </div>
          )}

          {isSuperAdminAccount && (
            <div className={styles.statusInfo}>
              {subscription?.status === 'trial' && locationInfo?.limit != null && (
                <div className={styles.infoRow}>
                  <span>Location limit</span>
                  <strong>{locationInfo.limit}</strong>
                </div>
              )}
              {subscription?.status === 'active' && (
                <>
                  <div className={styles.infoRow}>
                    <span>Active locations</span>
                    <strong>{locationInfo?.currentCount ?? subscription.totalLocations}</strong>
                  </div>
                  {locationInfo?.limit != null && (
                    <div className={styles.infoRow}>
                      <span>Location limit</span>
                      <strong>{locationInfo.limit}</strong>
                    </div>
                  )}
                </>
              )}
              {!subscription && (
                <div className={styles.infoRow}>
                  <span>No active subscription</span>
                </div>
              )}
            </div>
          )}
        </div>

        {!isSuperAdminAccount && (canBuyLocations || locationInfo?.needsUpgrade) && (locationAddonPriceId || enableTestLocationPurchase) && (
          <div className={styles.locationsCard}>
            <h2 className={styles.locationsTitle}>Additional location</h2>
            <p className={styles.locationsDescription}>
              {canBuyLocations
                ? enableTestLocationPurchase
                  ? 'Test purchase: add one extra barbershop location to your plan.'
                  : subscription?.status === 'trial'
                    ? 'Add one extra barbershop location during your trial. Billing starts together with your main subscription.'
                    : 'Add one extra barbershop location to your subscription. It will be billed monthly with your main plan.'
                : 'An active subscription or trial is required to purchase additional locations.'}
            </p>

            {locationInfo && (
              <div className={styles.locationsUsage}>
                <span>Used</span>
                <strong>{locationInfo.currentCount ?? 0} / {locationInfo.limit ?? 1}</strong>
              </div>
            )}

            {locationPurchaseMessage && (
              <div className={styles.locationsMessage}>{locationPurchaseMessage}</div>
            )}

            <button
              type="button"
              className={styles.buyLocationButton}
              disabled={!canBuyLocations || locationProcessing || !paddleLoaded}
              onClick={handleBuyLocation}
            >
              {locationProcessing
                ? 'Processing...'
                : formatAddonPrice()
                  ? `Buy +1 location (${formatAddonPrice()}/mo)`
                  : 'Buy +1 location'}
            </button>

            {!canBuyLocations && (
              <p className={styles.locationsHint}>
                {subscription?.status === 'expired'
                  ? 'Your trial has ended. Subscribe above to add locations and keep billing active.'
                  : 'Location add-on pricing is not configured. Contact support.'}
              </p>
            )}

            {canBuyLocations && (
              <button
                type="button"
                className={styles.createLocationLink}
                onClick={() => navigate('/settings/create-location')}
              >
                Go to create location →
              </button>
            )}
          </div>
        )}
      </div>

      {showCancelModal && (
        <div className={styles.modalOverlay} onClick={() => setShowCancelModal(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h3 className={`${styles.modalTitle} ${styles.modalTitleDanger}`}>Cancel subscription?</h3>
            <p className={styles.modalMessage}>
              Your subscription will be cancelled at the end of the current billing period.
              {getAccessEndDate(subscription) && (
                <>
                  {' '}You keep full access until{' '}
                  <strong>{formatAccessDate(getAccessEndDate(subscription))}</strong>.
                </>
              )}
              {' '}No further charges will be made after that date.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalButtonSecondary}
                onClick={() => setShowCancelModal(false)}
                disabled={canceling}
              >
                Keep subscription
              </button>
              <button
                type="button"
                className={styles.modalButtonDanger}
                onClick={() => void confirmCancelSubscription()}
                disabled={canceling}
              >
                {canceling ? 'Cancelling...' : 'Yes, cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showTrialCheckoutModal && (
        <div className={styles.modalOverlay} onClick={() => setShowTrialCheckoutModal(false)}>
          <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h3 className={styles.modalTitle}>End free trial?</h3>
            <p className={styles.modalMessage}>
              Your free trial will end and billing starts today at {displayPriceLabel}/month (+ applicable sales tax at checkout).
              You can continue using Barberium without interruption.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalButtonSecondary}
                onClick={() => setShowTrialCheckoutModal(false)}
                disabled={processing}
              >
                Keep trial
              </button>
              <button
                type="button"
                className={styles.modalButtonPrimary}
                onClick={() => {
                  setShowTrialCheckoutModal(false);
                  void openCheckout();
                }}
                disabled={processing}
              >
                Continue to checkout
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.legalFooter}>
        <p>
          By subscribing you agree to our{' '}
          <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a>,{' '}
          <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>, and{' '}
          <a href="/refund" target="_blank" rel="noopener noreferrer">Refund Policy</a>.
          {' '}See also <a href="/" target="_blank" rel="noopener noreferrer">Home</a> and{' '}
          <a href="/pricing" target="_blank" rel="noopener noreferrer">Pricing</a>.
        </p>
        <p>
          Payments processed by{' '}
          <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">Paddle.com</a>{' '}
          (Merchant of Record). Prices are exclusive of applicable sales tax, calculated at checkout.
          {' '}Support:{' '}
          <a href="mailto:support@barberium.app">support@barberium.app</a>
        </p>
      </div>
    </div>
  );
};

export default FinancePage;
