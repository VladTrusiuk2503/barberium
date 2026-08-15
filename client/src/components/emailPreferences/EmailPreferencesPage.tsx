import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Button from '../common/Button/Button';
import LoadingSpinner from '../common/LoadingSpinner/LoadingSpinner';
import {
  getClientEmailOptOutStatusPublic,
  setClientEmailOptOutPublic,
} from '../../api/notificationApi';
import styles from './EmailPreferencesPage.module.css';

const EmailPreferencesPage: React.FC = () => {
  const [searchParams] = useSearchParams();

  const clientId = parseInt(searchParams.get('client') || '', 10);
  const locationId = (searchParams.get('location') || '').trim();

  const [isOptedOut, setIsOptedOut] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const paramsValid = Number.isFinite(clientId) && clientId > 0 && locationId.length > 0;

  const loadStatus = useCallback(async () => {
    if (!paramsValid) {
      setLoading(false);
      setError('Invalid link. Please use the link from your appointment email.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const status = await getClientEmailOptOutStatusPublic(clientId, locationId);
      setIsOptedOut(status.isOptedOut);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load preferences.');
    } finally {
      setLoading(false);
    }
  }, [clientId, locationId, paramsValid]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleToggle = async (optOut: boolean) => {
    if (!paramsValid) return;
    setSaving(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const result = await setClientEmailOptOutPublic(clientId, locationId, optOut);
      setIsOptedOut(optOut);
      setSuccessMessage(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update preferences.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Email notifications</h1>
        <p className={styles.subtitle}>
          Manage appointment confirmations, cancellations, and reminders for this salon.
        </p>

        {error && <p className={styles.error}>{error}</p>}
        {successMessage && <p className={styles.success}>{successMessage}</p>}

        {paramsValid && isOptedOut !== null && (
          <>
            <div
              className={`${styles.status} ${
                isOptedOut ? styles.statusUnsubscribed : styles.statusSubscribed
              }`}
            >
              {isOptedOut
                ? 'You are unsubscribed from email notifications.'
                : 'You are subscribed to email notifications.'}
            </div>

            <div className={styles.actions}>
              {isOptedOut ? (
                <Button
                  variant="primary"
                  size="large"
                  onClick={() => handleToggle(false)}
                  disabled={saving}
                >
                  {saving ? 'Saving…' : 'Subscribe again'}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="large"
                  onClick={() => handleToggle(true)}
                  disabled={saving}
                >
                  {saving ? 'Saving…' : 'Unsubscribe from emails'}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/** Legacy path from older email templates. */
export const EmailPreferencesRedirect: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  useEffect(() => {
    const q = searchParams.toString();
    navigate(q ? `/email-preferences?${q}` : '/email-preferences', { replace: true });
  }, [navigate, searchParams]);
  return (
    <div className={styles.page}>
      <LoadingSpinner />
    </div>
  );
};

export default EmailPreferencesPage;
