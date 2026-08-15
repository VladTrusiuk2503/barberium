// LocationListItem.tsx
import React, { useState } from 'react';
import { IoTrash, IoLocationOutline } from 'react-icons/io5';
import styles from './LocationListItem.module.css';
import type { LocationListItem as LocationType } from '../../types';
import { resolveUploadUrl } from '../../../config/apiBaseUrl';

interface LocationItemProps {
    location: LocationType;
    onSwitch: (id: string) => void;
    onDelete: (location: LocationType) => void;
    isActive?: boolean;
}

const LocationListItem: React.FC<LocationItemProps> = ({ 
    location, 
    onSwitch, 
    onDelete,
    isActive = false
}) => {
    const resolvedLogo = resolveUploadUrl(location.logoUrl);
    const [logoFailed, setLogoFailed] = useState(false);
    const showLogo = Boolean(resolvedLogo) && !logoFailed;

    return (
        <div className={`${styles.card} ${isActive ? styles.activeCard : ''}`}>
            <div className={styles.cardContent}>
                <div className={`${styles.iconSection} ${showLogo ? styles.iconSectionWithLogo : ''}`}>
                    {showLogo ? (
                        <img
                            src={resolvedLogo!}
                            alt=""
                            className={styles.logoImage}
                            onError={() => setLogoFailed(true)}
                        />
                    ) : (
                        <IoLocationOutline />
                    )}
                </div>

                <div className={styles.infoSection}>
                    <div className={styles.nameRow}>
                        <span className={styles.name}>{location.name}</span>
                        {isActive && (
                            <span className={styles.activeBadge}>ACTIVE</span>
                        )}
                    </div>
                    <span className={styles.address}>{location.address}</span>
                </div>

                <div className={styles.actionsSection}>
                    <button
                        className={styles.deleteButton}
                        onClick={() => onDelete(location)}
                        title="Delete location"
                    >
                        <IoTrash />
                    </button>
                    
                    {!isActive && (
                        <button
                            className={styles.switchButton}
                            onClick={() => onSwitch(location.id)}
                            title={`Switch to ${location.name}`}
                        >
                            Switch
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default LocationListItem;
