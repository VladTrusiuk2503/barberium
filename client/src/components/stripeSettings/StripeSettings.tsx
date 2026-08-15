import React, { useState, useEffect } from 'react';
import {
    IoEyeOutline,
    IoEyeOffOutline,
    IoSaveOutline,
} from 'react-icons/io5';
import { useNavigate } from 'react-router-dom';
import { stripeSettingsApi } from '../../api/stripeSettingsApi';
import type { StripeSettings, PaymentSettingsViewModel } from '../types';
import { checkAuth } from '../../api/serviceApi';
import styles from './StripeSettings.module.css';
import BackHeader from '../common/Header/BackHeader';
import { FormSkeleton } from '../common/Skeleton';
import DataLoadError from '../common/DataLoadError/DataLoadError';
import { isNetworkError } from '../../utils/networkError';

const StripeSettingsPage: React.FC = () => {
    const navigate = useNavigate();
    const [settings, setSettings] = useState<PaymentSettingsViewModel>({
        locationId: '',
        publishableKey: '',
        secretKey: '',
        depositAmount: 10.0,
        isEnabled: false,
    });
    const [originalSettings, setOriginalSettings] = useState<StripeSettings | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(null);
    const [loadError, setLoadError] = useState<Error | null>(null);
    const [showSecretKey, setShowSecretKey] = useState(false);

    useEffect(() => {
        const loadSettings = async () => {
            try {
                if (!checkAuth()) {
                    navigate('/login');
                    return;
                }
                const data = await stripeSettingsApi.getSettings();
                setOriginalSettings(data);
                setSettings({
                    locationId: data.locationId,
                    publishableKey: data.publishableKey || '',
                    secretKey: '',
                    depositAmount: data.depositAmount,
                    isEnabled: data.isEnabled,
                });
            } catch (err: unknown) {
                const error = err instanceof Error ? err : new Error('Error loading settings');
                if (isNetworkError(error)) {
                    setLoadError(error);
                } else {
                    setFeedback({ type: 'error', text: error.message });
                }
                if (error.message.includes('Session expired') || error.message.includes('401')) {
                    navigate('/login');
                }
            } finally {
                setIsLoading(false);
            }
        };
        loadSettings();
    }, [navigate]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type, checked } = e.target;
        setSettings((prev) => ({
            ...prev,
            [name]:
                type === 'checkbox'
                    ? checked
                    : name === 'depositAmount'
                      ? parseFloat(value) || 0
                      : value,
        }));
        if (feedback) {
            setFeedback(null);
        }
    };

    const keysNeedVerification = (): boolean => {
        const publishableKey = settings.publishableKey.trim();
        const secretKey = settings.secretKey.trim();
        const savedPublishableKey = originalSettings?.publishableKey?.trim() || '';

        if (!publishableKey) {
            return false;
        }

        if (secretKey) {
            return true;
        }

        return !savedPublishableKey || publishableKey !== savedPublishableKey;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        setFeedback(null);

        try {
            if (settings.isEnabled && !settings.publishableKey.trim()) {
                setFeedback({
                    type: 'error',
                    text: 'Enter Stripe API keys to require card at online booking.',
                });
                return;
            }

            if (keysNeedVerification()) {
                const publishableKey = settings.publishableKey.trim();
                const secretKey = settings.secretKey.trim();

                if (!secretKey) {
                    setFeedback({
                        type: 'error',
                        text: 'Enter the secret key to verify and save your API keys.',
                    });
                    return;
                }

                const result = await stripeSettingsApi.testConnection({
                    locationId: settings.locationId,
                    publishableKey,
                    secretKey,
                });

                if (!result.isValid) {
                    setFeedback({ type: 'error', text: result.message });
                    return;
                }
            }

            const savedSettings = await stripeSettingsApi.saveSettings({
                ...settings,
                publishableKey: settings.publishableKey.trim(),
                secretKey: settings.secretKey.trim(),
            });
            setOriginalSettings(savedSettings);
            setSettings((prev) => ({
                ...prev,
                publishableKey: savedSettings.publishableKey || prev.publishableKey,
                secretKey: '',
            }));
            setFeedback({ type: 'success', text: 'Stripe connected. Settings saved.' });
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Error saving settings';
            setFeedback({ type: 'error', text: message });
            if (message.includes('401')) navigate('/login');
        } finally {
            setIsSaving(false);
        }
    };

    if (isLoading) {
        return <FormSkeleton fields={5} />;
    }

    if (loadError && !originalSettings) {
        return (
            <div className={styles.page}>
                <BackHeader
                    title="No show protection"
                    onBackClick={() => navigate('/settings')}
                    showSearch={false}
                />
                <DataLoadError
                    error={loadError}
                    onRetry={() => window.location.reload()}
                />
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <BackHeader
                title="No show protection"
                onBackClick={() => navigate('/settings')}
                showSearch={false}
            />

            <div className={styles.content}>
                {feedback && (
                    <div className={`${styles.alert} ${styles[`alert_${feedback.type}`]}`} role="status">
                        {feedback.text}
                    </div>
                )}

                <section className={styles.howto} aria-labelledby="noshow-howto-title">
                    <h2 id="noshow-howto-title" className={styles.howtoTitle}>
                        How it works
                    </h2>
                    <ol className={styles.howtoList}>
                        <li>
                            Paste your Stripe API keys from{' '}
                            <a
                                href="https://dashboard.stripe.com/apikeys"
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                Stripe Dashboard → Developers → API keys
                            </a>
                            .
                        </li>
                        <li>
                            Set the deposit amount and turn on &quot;Require card when booking online&quot;.
                        </li>
                        <li>
                            When a client books online, their card is held for that amount (not charged yet).
                        </li>
                        <li>
                            They show up — mark the booking completed; the hold is released.
                        </li>
                        <li>
                            They no-show — mark the booking as No Show in the schedule; the deposit is charged to your Stripe.
                        </li>
                    </ol>
                </section>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>API keys</h2>

                        <div className={styles.field}>
                            <label htmlFor="publishableKey" className={styles.label}>
                                Publishable key
                            </label>
                            <input
                                type="text"
                                id="publishableKey"
                                name="publishableKey"
                                value={settings.publishableKey}
                                onChange={handleInputChange}
                                className={styles.input}
                                placeholder="pk_test_..."
                                autoComplete="off"
                            />
                        </div>

                        <div className={styles.field}>
                            <label htmlFor="secretKey" className={styles.label}>
                                Secret key
                            </label>
                            <div className={styles.inputWithToggle}>
                                <input
                                    type={showSecretKey ? 'text' : 'password'}
                                    id="secretKey"
                                    name="secretKey"
                                    value={settings.secretKey}
                                    onChange={handleInputChange}
                                    className={styles.input}
                                    placeholder={
                                        originalSettings?.publishableKey
                                            ? 'Leave blank to keep saved key'
                                            : 'sk_test_...'
                                    }
                                    autoComplete="off"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowSecretKey((v) => !v)}
                                    className={styles.toggleButton}
                                    aria-label={showSecretKey ? 'Hide secret key' : 'Show secret key'}
                                >
                                    {showSecretKey ? <IoEyeOffOutline /> : <IoEyeOutline />}
                                </button>
                            </div>
                            <span className={styles.fieldHint}>
                                Keys are verified automatically when you save. Use matching test or live key pairs.
                            </span>
                        </div>
                    </section>

                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>Online booking</h2>

                        <div className={styles.toggleRow}>
                            <div className={styles.toggleText}>
                                <span className={styles.toggleLabel}>Require card when booking online</span>
                                <span className={styles.fieldHint}>
                                    Off: clients book without a card. <br /> On: they add a card for deposit and no-show protection.
                                </span>
                            </div>
                            <label className={styles.switch}>
                                <input
                                    type="checkbox"
                                    name="isEnabled"
                                    checked={settings.isEnabled}
                                    onChange={handleInputChange}
                                />
                                <span className={styles.slider} />
                            </label>
                        </div>

                        {settings.isEnabled && (
                            <div className={styles.field}>
                                <label htmlFor="depositAmount" className={styles.label}>
                                    No-show deposit ($)
                                </label>
                                <input
                                    type="number"
                                    id="depositAmount"
                                    name="depositAmount"
                                    value={settings.depositAmount}
                                    onChange={handleInputChange}
                                    step="0.01"
                                    min="0"
                                    max="10000"
                                    className={styles.input}
                                />
                                <span className={styles.fieldHint}>
                                    Amount held on the client&apos;s card at booking. 0 = card only, no hold.
                                </span>
                            </div>
                        )}
                    </section>

                    <div className={styles.actions}>
                        <button type="submit" disabled={isSaving} className={styles.btnPrimary}>
                            <IoSaveOutline />
                            {isSaving ? 'Saving…' : 'Save'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default StripeSettingsPage;
