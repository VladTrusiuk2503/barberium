import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchSubscriptionStatus } from '../../../api/financeApi';
import { isImpersonating } from '../../../api/superAdminApi';
import type { SubscriptionStatus } from '../../types';
import styles from './SubscriptionExpiredBanner.module.css';

const DISMISS_KEY = 'subscriptionSoftLockBannerDismissed';

type SoftLockStatus = Extract<
  SubscriptionStatus['status'],
  'expired' | 'past_due' | 'cancelled' | 'paused'
>;

const MESSAGES: Record<SoftLockStatus, string> = {
  expired: 'Your free trial has ended. You can keep using the app — subscribe anytime to stay uninterrupted.',
  past_due: 'Payment failed. Update billing to keep your subscription active.',
  cancelled: 'Your subscription is cancelled. Subscribe again anytime to restore full billing.',
  paused: 'Your subscription is paused. Resume billing to avoid losing access later.',
};

const CTA_LABELS: Record<SoftLockStatus, string> = {
  expired: 'Subscribe',
  past_due: 'Update billing',
  cancelled: 'Resubscribe',
  paused: 'Manage billing',
};

function isSoftLockStatus(status: string): status is SoftLockStatus {
  return status === 'expired' || status === 'past_due' || status === 'cancelled' || status === 'paused';
}

const SubscriptionExpiredBanner: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [status, setStatus] = useState<SoftLockStatus | null>(null);
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem(DISMISS_KEY) === '1'
  );

  useEffect(() => {
    if (
      !localStorage.getItem('accessToken') ||
      isImpersonating() ||
      localStorage.getItem('role') === 'SuperAdmin' ||
      location.pathname.startsWith('/finance') ||
      location.pathname.startsWith('/superadmin') ||
      location.pathname.startsWith('/master')
    ) {
      setStatus(null);
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const data = await fetchSubscriptionStatus();
        if (!cancelled && isSoftLockStatus(data.status)) {
          setStatus(data.status);
        } else if (!cancelled) {
          setStatus(null);
        }
      } catch {
        if (!cancelled) setStatus(null);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  if (!status || dismissed || location.pathname.startsWith('/finance')) {
    return null;
  }

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  return (
    <div className={styles.banner} role="status" aria-live="polite">
      <span className={styles.message}>{MESSAGES[status]}</span>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.cta}
          onClick={() => navigate('/finance')}
        >
          {CTA_LABELS[status]}
        </button>
        <button type="button" className={styles.dismiss} onClick={handleDismiss}>
          Later
        </button>
      </div>
    </div>
  );
};

export default SubscriptionExpiredBanner;
