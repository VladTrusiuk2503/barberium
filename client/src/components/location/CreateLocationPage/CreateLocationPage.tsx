import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import BackHeader from '../../common/Header/BackHeader';
import Input from '../../common/Input/Input';
import Button from '../../common/Button/Button';
import LogoUploader from '../../location/LogoUploader/LogoUploader';
import styles from './CreateLocationPage.module.css';
import { createLocation, checkCanCreateLocation, uploadLogo } from '../../../api/locationApi';
import TimeZoneSelector from '../../location/TimeZoneSelector/TimeZoneSelector';
import type { CreateLocationPayload, LocationSettings } from '../../types';

const CreateLocationPage: React.FC = () => {
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(false);
    const [isChecking, setIsChecking] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [locationInfo, setLocationInfo] = useState<any>(null);
    const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
    const [formData, setFormData] = useState<Partial<LocationSettings>>({
        name: '',
        address: '',
        logoUrl: '',
        timeZone: 'America/New_York',
    });

    const goToFinance = (count = 1) => {
        navigate(`/finance?action=buy_locations&count=${count}`);
    };

    useEffect(() => {
        const checkLocationCreation = async () => {
            try {
                setIsChecking(true);
                const result = await checkCanCreateLocation();
                setLocationInfo(result);
            } catch (error: any) {
                console.error('Error checking location creation:', error);
                setError('Failed to check location creation possibility');
            } finally {
                setIsChecking(false);
            }
        };
        checkLocationCreation();
    }, []);

    const handleChange = (field: keyof LocationSettings, value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const handleLogoUploaded = (newLogoUrl: string) => {
        setFormData(prev => ({ ...prev, logoUrl: newLogoUrl }));
    };

    const handleSave = async () => {
        if (locationInfo?.needsUpgrade) {
            goToFinance(1);
            return;
        }

        if (!formData.name?.trim()) {
            setError('Barbershop name is required.');
            return;
        }

        if (!formData.address?.trim()) {
            setError('Street address is required.');
            return;
        }

        if (!formData.timeZone) {
            setError('Please select a time zone.');
            return;
        }

        setIsLoading(true);
        setError(null);
        try {
            const createPayload: CreateLocationPayload = {
                name: formData.name.trim(),
                address: formData.address.trim(),
                timeZone: formData.timeZone,
            };
            const newLocation = await createLocation(createPayload);
            if (pendingLogoFile && newLocation.id) {
                try {
                    await uploadLogo(pendingLogoFile, newLocation.id);
                } catch (logoError) {
                    console.error('Logo upload after create failed:', logoError);
                }
            }
            setTimeout(() => {
                navigate('/settings/manage-locations', {
                    state: {
                        showSuccess: true,
                        message: `Location "${newLocation.name}" successfully created!`
                    }
                });
            }, 100);
        } catch (error: any) {
            console.error('Creation error:', error);
            if (error.response?.data?.needsUpgrade) {
                goToFinance(1);
            } else if (error.response?.data?.needsSubscription) {
                setError('An active subscription is required to create locations. Please subscribe.');
            } else {
                setError(error.message || 'Failed to create location.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    const saveButton = (
        <Button
            onClick={handleSave}
            variant="primary"
            isLoading={isLoading}
            disabled={isChecking || (locationInfo && !locationInfo.canCreate && !locationInfo.needsUpgrade)}
            className={styles.desktopSaveButton}
        >
            {locationInfo?.needsUpgrade ? 'Buy more locations' : 'Create location'}
        </Button>
    );

    if (isChecking) {
        return (
            <div className={styles.pageContainer}>
                <BackHeader
                    title="Creating location"
                    onBackClick={() => navigate('/settings')}
                    searchActive={false}
                />
                <div className={styles.loadingContainer}>
                    <div className={styles.loadingSpinner}></div>
                    <p className={styles.loadingText}>Checking creation possibility...</p>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.pageContainer}>
            <BackHeader
                title="Creating location"
                onBackClick={() => navigate('/settings')}
                searchActive={false}
                desktopAction={saveButton}
            />
            <div className={styles.content}>
                <div className={styles.pageInner}>
                    <div className={styles.headerSection}>
                        <h1 className={styles.title}>New location</h1>
                        <p className={styles.subtitle}>Fill in the basic information about your barbershop</p>
                    </div>

                    {locationInfo && (
                        <div className={`${styles.locationInfoCard} ${locationInfo.needsUpgrade ? styles.warningCard : ''}`}>
                            <div className={styles.locationInfoHeader}>
                                <div className={styles.infoTitleSection}>
                                    <span className={styles.infoIcon}>
                                        {locationInfo.canCreate ? '✅' : '⚠️'}
                                    </span>
                                    <span className={styles.infoTitle}>Available locations</span>
                                </div>
                                <div className={styles.infoCounter}>
                                    <span className={styles.currentCount}>{locationInfo.currentCount}</span>
                                    <span className={styles.slash}>/</span>
                                    <span className={styles.totalCount}>{locationInfo.limit}</span>
                                </div>
                            </div>
                            <div className={styles.locationInfoBody}>
                                {locationInfo.canCreate ? (
                                    <div className={styles.successMessage}>
                                        <p>You can create <strong>{locationInfo.remaining}</strong> more locations</p>
                                        <div className={styles.progressBar}>
                                            <div
                                                className={styles.progressFill}
                                                style={{ width: `${(locationInfo.currentCount / locationInfo.limit) * 100}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                ) : locationInfo.needsUpgrade ? (
                                    <div className={styles.upgradeMessage}>
                                        <p className={styles.warningText}>
                                            You have used all available locations
                                        </p>
                                        <Button
                                            onClick={() => goToFinance(1)}
                                            variant="secondary"
                                            size="small"
                                            className={styles.upgradeButton}
                                        >
                                            Buy additional locations
                                        </Button>
                                    </div>
                                ) : (
                                    <div className={styles.errorMessage}>
                                        <p>{locationInfo.message}</p>
                                        <Button
                                            variant="secondary"
                                            size="small"
                                            onClick={() => navigate('/finance')}
                                        >
                                            Activate subscription
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {error && (
                        <div className={styles.formErrorBanner} role="alert">
                            {error}
                        </div>
                    )}

                    <div className={styles.formContainer}>
                        <div className={styles.formSection}>
                            <div className={styles.sectionHeader}>
                                <div className={styles.sectionIcon}>🏢</div>
                                <h2 className={styles.sectionTitle}>Barbershop information</h2>
                            </div>
                            <div className={styles.formGrid}>
                                <Input
                                    label="Barbershop name"
                                    value={formData.name || ''}
                                    onChange={(value: string) => {
                                        handleChange('name', value);
                                        setError(null);
                                    }}
                                    required
                                    placeholder="Barber Shop Name"
                                    disabled={!locationInfo?.canCreate && !locationInfo?.needsUpgrade}
                                    className={styles.formInput}
                                />
                                <Input
                                    label="Street Address"
                                    value={formData.address || ''}
                                    onChange={(value: string) => {
                                        handleChange('address', value);
                                        setError(null);
                                    }}
                                    required
                                    placeholder="123 Main St"
                                    disabled={!locationInfo?.canCreate && !locationInfo?.needsUpgrade}
                                    className={styles.formInput}
                                />
                                <div className={styles.fullWidthInput}>
                                    <TimeZoneSelector
                                        value={formData.timeZone || 'America/New_York'}
                                        onChange={(timeZone) => {
                                            setFormData(prev => ({ ...prev, timeZone }));
                                            setError(null);
                                        }}
                                        disabled={!locationInfo?.canCreate && !locationInfo?.needsUpgrade}
                                    />
                                    <p className={styles.timeZoneHint}>
                                        Select your local timezone for accurate scheduling
                                    </p>
                                </div>
                            </div>
                            <div className={styles.logoSection}>
                                <label className={styles.logoLabel}>Barbershop Logo (optional)</label>
                                <LogoUploader
                                    currentLogoUrl={formData.logoUrl || ''}
                                    onLogoUploaded={handleLogoUploaded}
                                    onPendingFile={(file) => {
                                        setPendingLogoFile(file);
                                        setError(null);
                                    }}
                                />
                                <p className={styles.logoHint}>JPG or PNG, max 5MB</p>
                            </div>
                        </div>
                    </div>

                    <div className={styles.mobileActionSection}>
                        <Button
                            onClick={handleSave}
                            isLoading={isLoading}
                            fullWidth
                            size="large"
                            disabled={!locationInfo?.canCreate && !locationInfo?.needsUpgrade}
                            className={styles.mobileSaveButton}
                        >
                            {locationInfo?.needsUpgrade ? 'Buy additional locations' : 'Create location'}
                        </Button>
                        {locationInfo?.canCreate && locationInfo.remaining > 0 && (
                            <p className={styles.remainingHint}>
                                Remaining to create: <strong>{locationInfo.remaining}</strong> locations
                            </p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CreateLocationPage;
