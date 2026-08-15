// ManageLocationsPage.tsx
import React, { useState, useEffect } from 'react';
import { IoAdd } from 'react-icons/io5';
import { FaPlus } from 'react-icons/fa';
import Header from '../../common/Header/Header';
import Button from '../../common/Button/Button';
import LocationListItem from '../../location/LocationListItem/LocationListItem';
import styles from './ManageLocationsPage.module.css';
import { useNavigate } from 'react-router-dom';
import {
    fetchActiveLocations,
    requestLocationDeletion,
    setDefaultLocation,
} from '../../../api/locationApi';
import {
    tryGetLocationIdFromToken,
    sameLocationId,
    syncCurrentLocationIdFromToken,
} from '../../../utils/auth';
import { invalidateSidebarCache } from '../../hooks/useSidebarData';
import type { LocationListItem as LocationType } from '../../types';
import { LocationCardsSkeleton } from '../../common/Skeleton';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import { useAsyncList } from '../../../hooks/useAsyncList';

/** JWT is the source of truth for API-scoped "current" location. */
const resolveActiveLocationId = (locations: LocationType[]): string | null => {
    const fromToken = tryGetLocationIdFromToken();
    if (fromToken && locations.some(loc => sameLocationId(loc.id, fromToken))) {
        return fromToken;
    }

    const fromApi = locations.find(loc => loc.isDefault);
    if (fromApi?.id) return String(fromApi.id);

    const saved = localStorage.getItem('currentLocationId');
    if (saved && locations.some(loc => sameLocationId(loc.id, saved))) {
        return saved;
    }

    return locations[0]?.id ? String(locations[0].id) : null;
};

const ManageLocationsPage: React.FC = () => {
    const [activeLocationId, setActiveLocationId] = useState<string | null>(null);
    const navigate = useNavigate();

    const {
        data: activeLocations,
        isLoading,
        showLoadError,
        isEmpty,
        loadError,
        retry: loadLocations,
    } = useAsyncList(fetchActiveLocations, []);

    useEffect(() => {
        if (activeLocations.length === 0) return;
        setActiveLocationId(resolveActiveLocationId(activeLocations));
    }, [activeLocations]);

    const handleSwitchLocation = async (id: string) => {
        const location = activeLocations.find(loc => sameLocationId(loc.id, id));
        if (!location || sameLocationId(id, activeLocationId)) return;

        const confirmed = window.confirm(
            `Switch to "${location.name}"?\n\nThe app will reload data for this location.`
        );
        if (!confirmed) return;

        try {
            const { token: newToken } = await setDefaultLocation(id);
            if (!newToken) {
                throw new Error('Server did not return a session token after switching location.');
            }

            localStorage.setItem('accessToken', newToken);
            syncCurrentLocationIdFromToken(newToken);
            invalidateSidebarCache();
            window.location.href = '/settings';
        } catch (error) {
            alert(
                error instanceof Error
                    ? `Failed to switch location: ${error.message}`
                    : 'Failed to switch location. Please try again.'
            );
        }
    };

    const handleDelete = async (location: LocationType) => {
        const confirmMessage = `Are you sure you want to request deletion of "${location.name}"? This will send a request to our support team at support@barberium.app. They will contact you to process the deletion.`;
        
        if (window.confirm(confirmMessage)) {
            try {
                const response = await requestLocationDeletion(location.id, location.name);
                
                alert(`✅ Deletion request sent to ${response.supportEmail}\n\n${response.message}`);
                
                loadLocations();
            } catch (error) {
                if (error instanceof Error) {
                    alert(`Failed to send deletion request: ${error.message}`);
                } else {
                    alert('Failed to send deletion request. Please try again later.');
                }
            }
        }
    };

    const handleCreateClick = () => navigate('/settings/create-location');

    const desktopAddButton = (
        <Button onClick={handleCreateClick} size="small">
            <IoAdd style={{ marginRight: '4px' }} />Add location
        </Button>
    );

    return (
        <div className={styles.pageContainer}>
            <Header title="Locations" desktopAction={desktopAddButton} />
            <div className={styles.content}>
                {isLoading ? (
                    <LocationCardsSkeleton count={3} />
                ) : showLoadError ? (
                    <DataLoadError error={loadError} onRetry={loadLocations} />
                ) : (
                    <div className={styles.list}>
                        {!isEmpty ? (
                            activeLocations.map(loc => (
                                <LocationListItem
                                    key={loc.id}
                                    location={loc}
                                    onSwitch={handleSwitchLocation}
                                    onDelete={handleDelete}
                                    isActive={sameLocationId(loc.id, activeLocationId)}
                                />
                            ))
                        ) : (
                            <div className={styles.emptyList}>No active locations found.</div>
                        )}
                    </div>
                )}
            </div>
            <div className={styles.floatingButton}>
                <Button variant="floating" onClick={handleCreateClick}>
                    <FaPlus />
                </Button>
            </div>
        </div>
    );
};

export default ManageLocationsPage;
