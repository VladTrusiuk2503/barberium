import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import BackHeader from '../../common/Header/BackHeader';
import Input from '../../common/Input/Input';
import Button from '../../common/Button/Button';
import LogoUploader from '../../location/LogoUploader/LogoUploader';
import styles from './LocationSettingsPage.module.css';
import TimeZoneSelector from '../../location/TimeZoneSelector/TimeZoneSelector';
import { FormSkeleton } from '../../common/Skeleton';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import { isNetworkError } from '../../../utils/networkError';
import {
    updatePassword,
    updateLocationSettings,
    fetchCurrentLocation,
    updateLocationTimeZone,
} from '../../../api/locationApi';
import type { LocationSettings } from '../../types';

const LocationSettingsPage: React.FC = () => {
    const navigate = useNavigate();
    const [settings, setSettings] = useState<LocationSettings | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [loadError, setLoadError] = useState<Error | null>(null);
    const [passwordFields, setPasswordFields] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });
    const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const loadCurrentLocation = useCallback(async () => {
        setIsLoading(true);
        setLoadError(null);
        try {
            const data = await fetchCurrentLocation();

            const extendedData: LocationSettings = {
                ...data,
                name: data.name || '',
                address: data.address || '',
                bufferTime: data.bufferTime ?? 10,
                timeZone: data.timeZone || 'America/New_York'
            };

            setSettings(extendedData);
        } catch (error: unknown) {
            console.error('Failed to load current location:', error);
            const err = error instanceof Error ? error : new Error('Failed to load location');
            setLoadError(err);
            if (!isNetworkError(err)) {
                setSettings(null);
            }
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadCurrentLocation();
    }, [loadCurrentLocation]);

    const handleChange = (field: keyof LocationSettings, value: string | number) => {
        setSaveMessage(null);
        setSettings(prev => prev ? { ...prev, [field]: value } : null);
    };

    const handleSave = async () => {
        if (!settings) return;
        setIsSaving(true);
        setSaveMessage(null);
        try {
            const settingsToSend = {
                name: settings.name || '',
                address: settings.address || '',
                bufferTime: settings.bufferTime ?? 10,
            };
            await updateLocationSettings(settings.id, settingsToSend);
            const updatedLocation = await updateLocationTimeZone(settings.id, settings.timeZone || 'America/New_York');
            setSettings(prev => prev ? { ...prev, timeZone: updatedLocation.timeZone } : null);
            setSaveMessage({ type: 'success', text: 'Location settings saved successfully.' });
        } catch (error: any) {
            setSaveMessage({ type: 'error', text: error.message || 'Failed to save settings.' });
        } finally {
            setIsSaving(false);
        }
    };

    const handlePasswordChange = async (e: React.FormEvent) => {
        e.preventDefault();
        const { currentPassword, newPassword, confirmPassword } = passwordFields;
        setPasswordMessage(null);

        if (newPassword !== confirmPassword) {
            setPasswordMessage({ type: 'error', text: 'New password and confirmation do not match.' });
            return;
        }

        if (newPassword.length < 8) {
            setPasswordMessage({ type: 'error', text: 'Password must be at least 8 characters long.' });
            return;
        }

        try {
            await updatePassword({ currentPassword, newPassword });
            setPasswordFields({ currentPassword: '', newPassword: '', confirmPassword: '' });
            setPasswordMessage({ type: 'success', text: 'Password changed successfully.' });
        } catch (error: any) {
            setPasswordMessage({ type: 'error', text: error.message || 'Failed to change password.' });
        }
    };

    const handleLogoUploaded = (newLogoUrl: string) => {
        setSettings(prev => prev ? { ...prev, logoUrl: newLogoUrl } : null);
    };

    const handleCreateLocation = () => {
        navigate('/create-location');
    };

    if (isLoading) {
        return <FormSkeleton fields={4} withAvatar />;
    }

    if (loadError && !settings) {
        if (isNetworkError(loadError)) {
            return (
                <div className={styles.pageContainer}>
                    <BackHeader
                        title="Location Settings"
                        onBackClick={() => navigate('/settings')}
                        showSearch={false}
                    />
                    <DataLoadError error={loadError} onRetry={loadCurrentLocation} />
                </div>
            );
        }

        return (
            <div className={styles.pageContainer}>
                <BackHeader
                    title="Location Settings"
                    onBackClick={() => navigate('/settings')}
                    showSearch={false}
                />
                <div className={styles.errorContainer}>
                    <div className={styles.errorContent}>
                        <h3 className={styles.errorTitle}>Loading Error</h3>
                        <p className={styles.errorText}>{loadError.message}</p>
                        <Button onClick={handleCreateLocation} className={styles.errorButton}>
                            Create New Location
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    if (!settings) {
        return (
            <div className={styles.pageContainer}>
                <BackHeader
                    title="Location Settings"
                    onBackClick={() => navigate('/settings')}
                    showSearch={false}
                />
                <div className={styles.noLocationContainer}>
                    <div className={styles.noLocationContent}>
                        <svg 
                            className={styles.noLocationIcon} 
                            width="64" 
                            height="64" 
                            viewBox="0 0 24 24" 
                            fill="none" 
                            stroke="currentColor" 
                            strokeWidth="1.5" 
                            strokeLinecap="round" 
                            strokeLinejoin="round"
                        >
                            <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                            <circle cx="12" cy="10" r="3" />
                        </svg>
                        <h3 className={styles.noLocationTitle}>Location Not Found</h3>
                        <p className={styles.noLocationText}>
                            You don't have an active location. Please create a new one.
                        </p>
                        <Button onClick={handleCreateLocation} className={styles.noLocationButton}>
                            Create Location
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.pageContainer}>
            <BackHeader
                title="Location Settings"
                onBackClick={() => navigate('/settings')}
                showSearch={false}
            />
            
            <div className={styles.content}>
                <div className={styles.settingsGroup}>
                    <h2 className={styles.groupTitle}>Basic Information</h2>
                    
                    <LogoUploader
                        locationId={settings.id}
                        currentLogoUrl={settings.logoUrl}
                        onLogoUploaded={handleLogoUploaded}
                    />
<form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className={styles.form}>
    <Input
        label="Barbershop Name"
        value={settings.name || ''}
        onChange={(value: string) => handleChange('name', value)}
        required
        placeholder="Barber Shop Name"
    />

    <Input
        label="Address"
        value={settings.address || ''}
        onChange={(value: string) => handleChange('address', value)}
        required
        placeholder="123 Example St"
    />

    <TimeZoneSelector
        value={settings.timeZone || 'America/New_York'}
        onChange={(value) => handleChange('timeZone', value)}
        disabled={isSaving}
    />

    <Input
        label="Buffer Time Between Bookings (minutes)"
        type="number"
        value={settings.bufferTime?.toString() || '10'}
        onChange={(value: string) => {
            const numValue = parseInt(value, 10);
            if (!isNaN(numValue) && numValue >= 0) {
                handleChange('bufferTime', numValue);
            }
        }}
        min="0"
        max="120"
        step="5"
        required
        placeholder="10"
        helperText="Minimum time required between appointments. Default value is 10 minutes. Set to 0 if no buffer is needed."
    />

    <Button
        type="submit"
        className={styles.saveButton}
        disabled={isSaving}
    >
        {isSaving ? 'Saving...' : 'Save Basic Information'}
    </Button>
    {saveMessage && (
        <p className={saveMessage.type === 'success' ? styles.successMessage : styles.inlineError}>
            {saveMessage.text}
        </p>
    )}
</form>
                </div>

                <div className={styles.separator} />

                <div className={styles.settingsGroup}>
                    <h2 className={styles.groupTitle}>Change Password</h2>
                    
                    <form onSubmit={handlePasswordChange} className={styles.form}>
                        <Input
                            label="Current Password"
                            value={passwordFields.currentPassword}
                            onChange={(value: string) => {
                                setPasswordMessage(null);
                                setPasswordFields(p => ({ ...p, currentPassword: value }));
                            }}
                            type="password"
                            required
                        />

                        <Input
                            label="New Password"
                            value={passwordFields.newPassword}
                            onChange={(value: string) => {
                                setPasswordMessage(null);
                                setPasswordFields(p => ({ ...p, newPassword: value }));
                            }}
                            type="password"
                            required
                            minLength={8}
                        />

                        <Input
                            label="Confirm Password"
                            value={passwordFields.confirmPassword}
                            onChange={(value: string) => {
                                setPasswordMessage(null);
                                setPasswordFields(p => ({ ...p, confirmPassword: value }));
                            }}
                            type="password"
                            required
                            minLength={8}
                        />

                        <Button type="submit" variant="secondary" className={styles.saveButton}>
                            Change Password
                        </Button>
                        {passwordMessage && (
                            <p className={passwordMessage.type === 'success' ? styles.successMessage : styles.inlineError}>
                                {passwordMessage.text}
                            </p>
                        )}
                    </form>
                </div>
            </div>
        </div>
    );
};

export default LocationSettingsPage;