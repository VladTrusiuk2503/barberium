import React, { useEffect, useState } from 'react';
import { IoLocationOutline, IoChevronUp, IoChevronDown } from 'react-icons/io5';
import { useNavigate } from 'react-router-dom';
import styles from './LocationDropdown.module.css';
import type { SimpleLocation } from '../../types';
import { resolveUploadUrl } from '../../../config/apiBaseUrl';
import { sameLocationId } from '../../../utils/auth';

interface LocationDropdownProps {
    locations: SimpleLocation[];
    currentLocationId?: string | null;
    onNavigate?: () => void;
    onSwitchLocation?: (locationId: string) => void;
}

const LocationDropdown: React.FC<LocationDropdownProps> = ({
    locations,
    currentLocationId,
    onNavigate,
    onSwitchLocation
}) => {
    const navigate = useNavigate();
    const [logoFailed, setLogoFailed] = useState(false);

    const currentIndex = (() => {
        if (currentLocationId) {
            const idx = locations.findIndex(l => sameLocationId(l.id, currentLocationId));
            if (idx !== -1) return idx;
        }
        const currentIdx = locations.findIndex(l => l.isCurrent);
        return currentIdx !== -1 ? currentIdx : 0;
    })();

    const current = locations[currentIndex];
    const canSwitch = locations.length > 1 && !!onSwitchLocation;
    const resolvedLogo = resolveUploadUrl(current?.logoUrl);
    const showLogo = Boolean(resolvedLogo) && !logoFailed;

    useEffect(() => {
        setLogoFailed(false);
    }, [resolvedLogo]);

    const handleClick = () => {
        navigate('/settings/manage-locations');
        onNavigate?.();
    };

    const goToOffset = (offset: number) => (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!canSwitch) return;
        const nextIndex = (currentIndex + offset + locations.length) % locations.length;
        const nextLocation = locations[nextIndex];
        if (nextLocation && !sameLocationId(nextLocation.id, current?.id)) {
            onSwitchLocation?.(nextLocation.id);
        }
    };

    return (
        <div className={styles.container}>
            <button
                className={styles.locationButton}
                onClick={handleClick}
                type="button"
            >
                <span className={styles.locationIcon}>
                    {showLogo ? (
                        <img
                            src={resolvedLogo!}
                            alt=""
                            className={styles.locationAvatar}
                            onError={() => setLogoFailed(true)}
                        />
                    ) : (
                        <IoLocationOutline />
                    )}
                </span>
                <span className={styles.locationName}>
                    {current?.name || 'Manage locations'}
                </span>
            </button>

            <div className={styles.arrowStack}>
                <button
                    className={styles.arrowButton}
                    onClick={goToOffset(-1)}
                    type="button"
                    aria-label="Previous location"
                    disabled={!canSwitch}
                >
                    <IoChevronUp />
                </button>
                <button
                    className={styles.arrowButton}
                    onClick={goToOffset(1)}
                    type="button"
                    aria-label="Next location"
                    disabled={!canSwitch}
                >
                    <IoChevronDown />
                </button>
            </div>
        </div>
    );
};

export default LocationDropdown;
