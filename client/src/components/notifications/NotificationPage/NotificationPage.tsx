import React, { useState, useEffect, useRef } from 'react';
import Header from '../../common/Header/Header';
import styles from './NotificationPage.module.css';
import Button from '../../common/Button/Button';
import { SettingsGridSkeleton } from '../../common/Skeleton';
import EmailTemplateEditor from '../EmailTemplateEditor/EmailTemplateEditor';
import {
    type AllNotificationSettings,
    type NotificationSetting,
} from '../../types';
import {
    fetchNotificationSettings,
    updateNotificationSetting,
    fetchReminderTime,
    updateReminderTime,
    updateGoogleReviewUrl,
    fetchEmailTemplateDefaults,
    updateEmailTemplate,
} from '../../../api/notificationApi';
import {
    type EmailTemplateDefaultItem,
    renderEmailTemplatePreview,
} from '../../../utils/emailTemplateUtils';

const PREVIEW_WHEN = 'Sat, May 30 · 2:00 PM';
const PREVIEW_CLIENT = 'Alex';

type EmailPreview = {
    subject: string;
    body: string;
};

function buildEmailPreview(
    notificationId: string,
    locationName: string,
    googleReviewUrl: string,
    setting: NotificationSetting,
    defaults: Record<string, EmailTemplateDefaultItem> | null
): EmailPreview {
    const shop = locationName || 'Your location';
    const defaultItem = defaults?.[notificationId];
    const subjectTemplate = setting.emailSubjectTemplate?.trim() || defaultItem?.subject || `${shop}`;
    const bodyTemplate = setting.emailBodyTemplate?.trim() || defaultItem?.body || '';

    if (defaultItem) {
        return renderEmailTemplatePreview(subjectTemplate, bodyTemplate, shop, googleReviewUrl || undefined);
    }

    switch (notificationId) {
        case 'Creation':
            return {
                subject: `${shop} — Confirmed · ${PREVIEW_WHEN}`,
                body: `Hi ${PREVIEW_CLIENT},\n\nConfirmed · ${PREVIEW_WHEN} · Mike · Haircut, Beard trim\nTotal $50.00 · Booking #1234 · ${shop}`,
            };
        case 'Cancellation':
            return {
                subject: `${shop} — Cancelled · ${PREVIEW_WHEN}`,
                body: `Hi ${PREVIEW_CLIENT},\n\nCancelled · ${PREVIEW_WHEN} · ${shop}\nRebook: …/online-booking`,
            };
        case 'Reminder':
            return {
                subject: `${shop} — Reminder · ${PREVIEW_WHEN}`,
                body: `Hi ${PREVIEW_CLIENT},\n\nReminder · ${PREVIEW_WHEN} · ${shop}\nManage booking: …/online-booking`,
            };
        case 'Completion':
            return {
                subject: `${shop} — Thanks for your visit`,
                body: googleReviewUrl
                    ? `Hi ${PREVIEW_CLIENT},\n\nThanks for visiting ${shop} · ${PREVIEW_WHEN} is complete.\nLeave a review: ${googleReviewUrl}`
                    : `Hi ${PREVIEW_CLIENT},\n\nThanks for visiting ${shop} · ${PREVIEW_WHEN} is complete.\nWe hope to see you again!`,
            };
        default:
            return { subject: shop, body: '' };
    }
}

interface ReminderTimePickerProps {
    value: number;
    type: string;
    onSave: (value: number, type: string) => void;
    isSaving: boolean;
}

const ReminderTimePicker: React.FC<ReminderTimePickerProps> = ({ value, type, onSave, isSaving }) => {
    const [localValue, setLocalValue] = useState(value);
    const [localType, setLocalType] = useState(type);
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setLocalValue(value);
        setLocalType(type);
    }, [value, type]);

    const scheduleSave = (newValue: number, newType: string) => {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
            onSave(newValue, newType);
        }, 800);
    };

    const handleValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const v = parseInt(e.target.value);
        const maxVal = localType === 'Days' ? 30 : 168;
        if (!isNaN(v) && v >= 1 && v <= maxVal) {
            setLocalValue(v);
            scheduleSave(v, localType);
        }
    };

    const handleTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const newType = e.target.value;
        const maxVal = newType === 'Days' ? 30 : 168;
        const adjustedValue = Math.min(localValue, maxVal);
        setLocalType(newType);
        if (adjustedValue !== localValue) setLocalValue(adjustedValue);
        scheduleSave(adjustedValue, newType);
    };

    return (
        <div className={styles.sendTimePicker}>
            <input
                type="number"
                min={1}
                max={localType === 'Days' ? 30 : 168}
                value={localValue}
                onChange={handleValueChange}
                className={styles.timeInput}
                disabled={isSaving}
            />
            <select
                value={localType}
                onChange={handleTypeChange}
                className={styles.timeUnitSelect}
                disabled={isSaving}
            >
                <option value="Hours">hours</option>
                <option value="Days">days</option>
            </select>
            <span className={styles.beforeText}>before appointment</span>
            {isSaving && <span className={styles.savingIndicator}>Saving...</span>}
        </div>
    );
};

interface GoogleReviewUrlFieldProps {
    value: string;
    onSave: (url: string) => void;
    isSaving: boolean;
}

const GoogleReviewUrlField: React.FC<GoogleReviewUrlFieldProps> = ({ value, onSave, isSaving }) => {
    const [localValue, setLocalValue] = useState(value);
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setLocalValue(value);
    }, [value]);

    const scheduleSave = (url: string) => {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
            onSave(url);
        }, 800);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const url = e.target.value;
        setLocalValue(url);
        scheduleSave(url);
    };

    return (
        <div className={styles.reviewUrlSection}>
            <div className={styles.sendTimeTitle}>Google review link:</div>
            <p className={styles.reviewUrlHint}>
                Paste your Google Maps review link. It will be included in the completed appointment email.
            </p>
            <input
                type="url"
                value={localValue}
                onChange={handleChange}
                className={styles.reviewUrlInput}
                placeholder="https://g.page/r/..."
                disabled={isSaving}
            />
            {isSaving && <span className={styles.savingIndicator}>Saving...</span>}
        </div>
    );
};

interface EmailInboxPreviewProps {
    locationName: string;
    preview: EmailPreview;
}

const EmailInboxPreview: React.FC<EmailInboxPreviewProps> = ({ locationName, preview }) => (
    <div className={styles.emailPreview}>
        <div className={styles.emailPreviewLabel}>Inbox preview</div>
        <div className={styles.emailPreviewRow}>
            <span className={styles.emailPreviewMetaKey}>From</span>
            <span className={styles.emailPreviewMetaValue}>{locationName || 'Your location'}</span>
        </div>
        <div className={styles.emailPreviewRow}>
            <span className={styles.emailPreviewMetaKey}>Subject</span>
            <span className={styles.emailPreviewSubject}>{preview.subject}</span>
        </div>
        <div className={styles.emailPreviewDivider} />
        <pre className={styles.emailPreviewBody}>{preview.body}</pre>
    </div>
);

interface NotificationCardProps {
    setting: NotificationSetting;
    onUpdate: (setting: NotificationSetting) => void;
    locationName: string;
    showTimeSettings?: boolean;
    reminderValue?: number;
    reminderType?: string;
    onReminderSave?: (value: number, type: string) => void;
    isSavingReminder?: boolean;
    showGoogleReviewUrl?: boolean;
    googleReviewUrl?: string;
    onGoogleReviewUrlSave?: (url: string) => void;
    isSavingGoogleReviewUrl?: boolean;
    templateDefaults: Record<string, EmailTemplateDefaultItem> | null;
    onTemplateSave: (notificationId: string, subject: string | null, body: string | null) => Promise<void>;
    isSavingTemplate: boolean;
}

const NotificationCard: React.FC<NotificationCardProps> = ({
    setting,
    onUpdate,
    locationName,
    showTimeSettings = false,
    reminderValue = 1,
    reminderType = 'Hours',
    onReminderSave,
    isSavingReminder = false,
    showGoogleReviewUrl = false,
    googleReviewUrl = '',
    onGoogleReviewUrlSave,
    isSavingGoogleReviewUrl = false,
    templateDefaults,
    onTemplateSave,
    isSavingTemplate,
}) => {
    const { id, title, description, isActive } = setting;
    const preview = buildEmailPreview(id, locationName, googleReviewUrl, setting, templateDefaults);

    const handleToggleActive = () => {
        onUpdate({ ...setting, isActive: !isActive });
    };

    const getNotificationTypeName = (notificationId: string): string => {
        switch (notificationId) {
            case 'Creation': return 'Appointment created';
            case 'Cancellation': return 'Appointment cancelled';
            case 'Reminder': return 'Appointment reminder';
            case 'Completion': return 'Appointment completed';
            default: return title;
        }
    };

    return (
        <div className={`${styles.card} ${isActive ? styles.card__active : styles.card__inactive}`}>
            <div className={styles.card__header}>
                <div className={styles.header__info}>
                    <div className={styles.titleRow}>
                        <h3 className={styles.title}>{getNotificationTypeName(id)}</h3>
                    </div>
                    <p className={styles.description}>{description}</p>
                </div>
                <div className={styles.header__toggle}>
                    <label className={styles.toggleSwitch}>
                        <input
                            type="checkbox"
                            checked={isActive}
                            onChange={handleToggleActive}
                            className={styles.toggleSwitch__input}
                            aria-label={`Toggle ${getNotificationTypeName(id)}`}
                        />
                        <span className={styles.toggleSwitch__slider}></span>
                    </label>
                </div>
            </div>
            <div className={styles.card__body}>
                {showTimeSettings && onReminderSave && (
                    <div className={styles.sendTimeSection}>
                        <div className={styles.sendTimeTitle}>Send reminder:</div>
                        <ReminderTimePicker
                            value={reminderValue}
                            type={reminderType}
                            onSave={onReminderSave}
                            isSaving={isSavingReminder}
                        />
                    </div>
                )}
                {showGoogleReviewUrl && onGoogleReviewUrlSave && (
                    <GoogleReviewUrlField
                        value={googleReviewUrl}
                        onSave={onGoogleReviewUrlSave}
                        isSaving={isSavingGoogleReviewUrl}
                    />
                )}
                <EmailTemplateEditor
                    notificationId={id}
                    locationName={locationName}
                    googleReviewUrl={googleReviewUrl}
                    subjectTemplate={setting.emailSubjectTemplate}
                    bodyTemplate={setting.emailBodyTemplate}
                    defaults={templateDefaults?.[id] ?? null}
                    onSave={(subject, body) => onTemplateSave(id, subject, body)}
                    isSaving={isSavingTemplate}
                />
                <EmailInboxPreview locationName={locationName} preview={preview} />
            </div>
        </div>
    );
};

const settingKeyMap: Record<string, keyof AllNotificationSettings> = {
    Creation: 'creation',
    Cancellation: 'cancellation',
    Reminder: 'reminder',
    Completion: 'completion',
};

const NotificationPage: React.FC = () => {
    const [allSettings, setAllSettings] = useState<AllNotificationSettings | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [locationId, setLocationId] = useState<string | null>(null);
    const [locationName, setLocationName] = useState('');
    const [reminderValue, setReminderValue] = useState(1);
    const [reminderType, setReminderType] = useState('Hours');
    const [isSavingReminder, setIsSavingReminder] = useState(false);
    const [googleReviewUrl, setGoogleReviewUrl] = useState('');
    const [isSavingGoogleReviewUrl, setIsSavingGoogleReviewUrl] = useState(false);
    const [templateDefaults, setTemplateDefaults] = useState<Record<string, EmailTemplateDefaultItem> | null>(null);
    const [savingTemplateId, setSavingTemplateId] = useState<string | null>(null);

    const loadSettings = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const [data, defaultsResponse] = await Promise.all([
                fetchNotificationSettings(),
                fetchEmailTemplateDefaults().catch(() => null),
            ]);
            setAllSettings(data);
            setGoogleReviewUrl(data.googleReviewUrl ?? '');
            setLocationName(data.locationName ?? 'Your location');
            if (defaultsResponse?.templates) {
                setTemplateDefaults(defaultsResponse.templates);
            }

            if (data.locationId) {
                setLocationId(data.locationId);
                try {
                    const reminderTime = await fetchReminderTime(data.locationId);
                    setReminderValue(reminderTime.value ?? 1);
                    setReminderType(reminderTime.type ?? 'Hours');
                } catch {
                    setReminderValue(1);
                    setReminderType('Hours');
                }
            }
        } catch {
            setError('Failed to load notification settings');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadSettings();
    }, []);

    const handleUpdateSetting = async (updatedSetting: NotificationSetting) => {
        try {
            const savedSetting = await updateNotificationSetting(updatedSetting);
            setAllSettings(prev => {
                if (!prev) return null;
                const key = settingKeyMap[updatedSetting.id];
                if (!key) return prev;
                return { ...prev, [key]: savedSetting };
            });
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            alert(`Error saving settings: ${message}`);
        }
    };

    const handleReminderSave = async (value: number, type: string) => {
        if (!locationId || isSavingReminder) return;

        setIsSavingReminder(true);
        try {
            await updateReminderTime(locationId, value, type);
            setReminderValue(value);
            setReminderType(type);

            const toast = document.createElement('div');
            toast.className = styles.successToast;
            const unit = type === 'Days'
                ? (value === 1 ? 'day' : 'days')
                : (value === 1 ? 'hour' : 'hours');
            toast.textContent = `Reminder time updated: ${value} ${unit} before appointment`;
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 3000);
        } catch {
            alert('Failed to save reminder time. Please try again.');
            try {
                const prev = await fetchReminderTime(locationId);
                setReminderValue(prev.value ?? 1);
                setReminderType(prev.type ?? 'Hours');
            } catch {
                // keep current values
            }
        } finally {
            setIsSavingReminder(false);
        }
    };

    const handleGoogleReviewUrlSave = async (url: string) => {
        if (isSavingGoogleReviewUrl) return;

        setIsSavingGoogleReviewUrl(true);
        try {
            await updateGoogleReviewUrl(url.trim() || null);
            setGoogleReviewUrl(url);
            setAllSettings(prev => prev ? { ...prev, googleReviewUrl: url.trim() || null } : null);
        } catch {
            alert('Failed to save Google review link. Please try again.');
        } finally {
            setIsSavingGoogleReviewUrl(false);
        }
    };

    const handleTemplateSave = async (
        notificationId: string,
        subject: string | null,
        body: string | null
    ) => {
        if (savingTemplateId) return;

        setSavingTemplateId(notificationId);
        try {
            const saved = await updateEmailTemplate(notificationId, {
                emailSubjectTemplate: subject,
                emailBodyTemplate: body,
            });
            setAllSettings(prev => {
                if (!prev) return null;
                const key = settingKeyMap[notificationId];
                if (!key) return prev;
                return { ...prev, [key]: saved };
            });
        } catch {
            alert('Failed to save email template. Please try again.');
        } finally {
            setSavingTemplateId(null);
        }
    };

    const settingsArray = allSettings
        ? [
            allSettings.creation,
            allSettings.cancellation,
            allSettings.reminder,
            allSettings.completion,
        ]
        : [];

    const displayLocationName = locationName || 'Your location';

    return (
        <div className={styles.notificationsPage}>
            <Header title="Notifications" />
            <main className={styles.notificationsPage__main}>
                {error && (
                    <div className={styles.errorAlert}>
                        <p className={styles.errorText}>{error}</p>
                        <Button onClick={loadSettings} variant="primary" size="medium">
                            Try again
                        </Button>
                    </div>
                )}
                {isLoading ? (
                    <SettingsGridSkeleton count={4} />
                ) : !error && settingsArray.length === 0 ? (
                    <div className={styles.notificationsPage__emptyState}>
                        <div className={styles.notificationsPage__emptyStateContent}>
                            <p className={styles.notificationsPage__emptyStateText}>
                                Notification settings not found
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className={styles.notificationsPage__grid}>
                        {settingsArray.map((setting) => (
                            <NotificationCard
                                key={setting.id}
                                setting={setting}
                                onUpdate={handleUpdateSetting}
                                locationName={displayLocationName}
                                showTimeSettings={setting.id === 'Reminder'}
                                reminderValue={reminderValue}
                                reminderType={reminderType}
                                onReminderSave={handleReminderSave}
                                isSavingReminder={isSavingReminder}
                                showGoogleReviewUrl={setting.id === 'Completion'}
                                googleReviewUrl={googleReviewUrl}
                                onGoogleReviewUrlSave={handleGoogleReviewUrlSave}
                                isSavingGoogleReviewUrl={isSavingGoogleReviewUrl}
                                templateDefaults={templateDefaults}
                                onTemplateSave={handleTemplateSave}
                                isSavingTemplate={savingTemplateId === setting.id}
                            />
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
};

export default NotificationPage;
