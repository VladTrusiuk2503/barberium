import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styles from './ClientFormPage.module.css';
import Button from '../../common/Button/Button';
import BackHeader from '../../common/Header/BackHeader';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal/DeleteConfirmationModal';
import type { ClientDetails, ClientCreateUpdatePayload } from '../../types';
import { fetchClientDetails, createClient, updateClient, deleteClient } from '../../../api/clientApi';
import {
    getClientEmailOptOutStatus,
    setClientEmailOptOut,
} from '../../../api/notificationApi';
import { getLocationIdFromToken } from '../../../utils/auth';
import { formatPhoneNumber, formatDateUS } from '../formatters';
import { FormSkeleton } from '../../common/Skeleton';

interface ClientFormProps {
    isNew: boolean;
}

const ClientFormPage: React.FC<ClientFormProps> = ({ isNew }) => {
    const { id } = useParams<{ id: string }>();
    const clientId = id ? Number(id) : null;
    const navigate = useNavigate();
    const [initialData, setInitialData] = useState<ClientDetails | null>(null);
    const [fullName, setFullName] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [email, setEmail] = useState(''); // Додано стан для email
    const [isLoading, setIsLoading] = useState(true);
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saveLoading, setSaveLoading] = useState(false);
    const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(true);
    const [emailOptOutLoading, setEmailOptOutLoading] = useState(false);

    useEffect(() => {
        const loadClientData = async () => {
            if (!isNew && clientId) {
                try {
                    const data = await fetchClientDetails(clientId);
                    setInitialData(data);
                    setFullName(data.fullName);
                    setPhoneNumber(data.phoneNumber);
                    setEmail(data.email || '');
                    setError(null);
                    try {
                        const locationId = getLocationIdFromToken();
                        const optStatus = await getClientEmailOptOutStatus(clientId, locationId);
                        setEmailNotificationsEnabled(!optStatus.isOptedOut);
                    } catch {
                        setEmailNotificationsEnabled(true);
                    }
                } catch (err) {
                    console.error('Error loading client data:', err);
                    setError('Failed to load client data. The client might not exist.');
                }
            }
            setIsLoading(false);
        };
        loadClientData();
    }, [isNew, clientId]);

    const handleEmailNotificationsToggle = async (enabled: boolean) => {
        if (!clientId || isNew) return;
        setEmailOptOutLoading(true);
        try {
            const locationId = getLocationIdFromToken();
            await setClientEmailOptOut(clientId, locationId, !enabled);
            setEmailNotificationsEnabled(enabled);
        } catch (err) {
            console.error('Failed to update email preferences:', err);
            alert('Could not update email notification preference.');
        } finally {
            setEmailOptOutLoading(false);
        }
    };

    const hasChanges = useMemo(() => {
        if (isLoading) return false;
        if (isNew) return !!fullName || !!phoneNumber || !!email;
        if (!initialData) return false;
        return (
            fullName !== initialData.fullName ||
            phoneNumber !== initialData.phoneNumber ||
            email !== (initialData.email || '') // Додано порівняння email
        );
    }, [fullName, phoneNumber, email, initialData, isNew, isLoading]);

    const handleSave = async () => {
        if (!fullName.trim() || !phoneNumber.trim()) {
            alert("Name and phone are required.");
            return;
        }
        
        const payload: ClientCreateUpdatePayload = {
            fullName: fullName.trim(),
            phoneNumber: phoneNumber.trim(),
            email: email.trim() || undefined // Додаємо email, якщо він не порожній
        };
        
        setSaveLoading(true);
        try {
            if (isNew) {
                const newClient = await createClient(payload);
                navigate(`/clients/${newClient.id}`);
            } else if (clientId) {
                await updateClient(clientId, payload);
                navigate('/clients');
            }
        } catch (err) {
            setError(`Save error: ${err instanceof Error ? err.message : 'Unknown error'}`);
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!clientId) return;
        try {
            await deleteClient(clientId);
            setIsDeleteModalOpen(false);
            navigate('/clients');
        } catch (err) {
            setError(`Delete error: ${err instanceof Error ? err.message : 'Unknown error'}`);
        }
    };

    const handleCancel = () => {
        if (hasChanges && !confirm('You have unsaved changes. Are you sure you want to leave?')) {
            return;
        }
        navigate('/clients');
    };

    const renderHeaderActions = () => (
        <div className={styles.formPage__headerActions}>
            <Button
                variant="primary"
                onClick={handleSave}
                disabled={!hasChanges || saveLoading}
                size="small"
            >
                {isNew ? 'Create' : 'Save'}
            </Button>
        </div>
    );

    if (isLoading) return <FormSkeleton fields={5} />;
    if (error && !isNew) return <div className={styles.error}>Error: {error}</div>;

    const currentClientName = isNew ? 'New Client' : fullName || 'Client';

    return (
        <div className={styles.formPage}>
            <BackHeader
                title={currentClientName}
                onBackClick={handleCancel}
                desktopAction={renderHeaderActions()}
                showMenu={true}
                showSearch={false}
            />
            <div className={styles.formPage__content}>
                <div className={`${styles.formSection} ${styles.mainInfoSection}`}>
                    <div className={styles.formField}>
                        <label className={styles.formPage__label}>Full Name *</label>
                        <input
                            type="text"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className={styles.formPage__input}
                            placeholder="Enter full name"
                            disabled={saveLoading}
                        />
                    </div>
                    
                    <div className={styles.formField}>
                        <label className={styles.formPage__label}>Phone *</label>
                        <input
                            type="tel"
                            value={formatPhoneNumber(phoneNumber)}
                            onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                            className={styles.formPage__input}
                            placeholder="+380XXXXXXXXX"
                            disabled={saveLoading}
                        />
                    </div>
                    
                    {/* Додано поле для email */}
                    <div className={styles.formField}>
                        <label className={styles.formPage__label}>Email (optional)</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className={styles.formPage__input}
                            placeholder="client@example.com"
                            disabled={saveLoading}
                        />
                    </div>
                </div>

                {!isNew && clientId && email.trim() && (
                    <div className={styles.formSection}>
                        <h3 className={styles.formPage__subHeader}>Email notifications</h3>
                        <label className={styles.formPage__label} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                            <input
                                type="checkbox"
                                checked={emailNotificationsEnabled}
                                disabled={emailOptOutLoading}
                                onChange={(e) => handleEmailNotificationsToggle(e.target.checked)}
                            />
                            Send appointment emails to this client
                        </label>
                        <p style={{ margin: '8px 0 0', fontSize: '0.85rem', color: '#71717a' }}>
                            Uncheck to unsubscribe the client from confirmations, cancellations, and reminders.
                        </p>
                    </div>
                )}

                {!isNew && initialData && (
                    <div className={styles.formSection}>
                        <h3 className={styles.formPage__subHeader}>Statistics</h3>
                        <div className={styles.statsGrid}>
                            <div className={styles.statCard}>
                                <span className={styles.statLabel}>Bookings count:</span>
                                <span className={styles.statValue}>{initialData.bookingsCount || 0}</span>
                            </div>
                            <div className={styles.statCard}>
                                <span className={styles.statLabel}>Last booking:</span>
                                <span className={styles.statValue}>{formatDateUS(initialData.lastBookingDate)}</span>
                            </div>
                        </div>
                    </div>
                )}

                {!isNew && initialData?.bookings && initialData.bookings.length > 0 && (
                    <div className={styles.formSection}>
                        <h3 className={styles.formPage__subHeader}>Recent Bookings</h3>
                        <div className={styles.bookingsList}>
                            {initialData.bookings.slice(0, 5).map((booking) => (
                                <div key={booking.id} className={styles.bookingItem}>
                                    <div className={styles.bookingItem__date}>
                                        {formatDateUS(booking.startTime)}
                                    </div>
                                    <div className={styles.bookingItem__time}>
                                        {new Date(booking.startTime).toLocaleTimeString('en-US', { 
                                            hour: '2-digit', 
                                            minute: '2-digit',
                                            hour12: true
                                        })}
                                    </div>
                                    <div className={styles.bookingItem__master}>
                                        {booking.master?.name || 'Unknown master'}
                                    </div>
                                    <div className={styles.bookingItem__price}>
                                        {booking.totalPrice} USD
                                    </div>
                                </div>
                            ))}
                        </div>
                        {initialData.bookings.length > 5 && (
                            <Button
                                variant="text"
                                onClick={() => navigate(`/clients/${clientId}/bookings`)}
                                className={styles.viewAllButton}
                            >
                                View all bookings ({initialData.bookings.length})
                            </Button>
                        )}
                    </div>
                )}

                {!isNew && (
                    <div className={styles.actionButtons}>
                        <Button
                            variant="danger"
                            onClick={() => setIsDeleteModalOpen(true)}
                            size="large"
                        >
                            Delete Client
                        </Button>
                    </div>
                )}
            </div>

            <DeleteConfirmationModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={handleDelete}
            />
        </div>
    );
};

export default ClientFormPage;