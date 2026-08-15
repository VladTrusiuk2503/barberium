import React from 'react';
import {
    IoChevronForward,
    IoLogOutOutline,
    IoSettingsOutline,
    IoLocationOutline,
    IoCashOutline,
    IoCalendarOutline,
    IoDocumentTextOutline,
    IoCloudUploadOutline,
    IoCloudDownloadOutline,
    IoKeyOutline,
    IoCodeSlashOutline
} from 'react-icons/io5';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../adminLoginPage/AuthContext';
import Header from '../common/Header/Header';
import styles from './SettingsPage.module.css';
import { tryGetLocationIdFromToken } from '../../utils/auth';

interface TSettingItem {
    id: string;
    name: string;
    path: string;
    isLogout: boolean;
}

const STATIC_SETTINGS_MENU: TSettingItem[] = [
    { id: 'location', name: 'Location', path: '/locations/edit/:id', isLogout: false },
    { id: 'finance', name: 'Finance', path: '/finance', isLogout: false },
    { id: 'holidays', name: 'Holidays', path: '/holidays', isLogout: false },
    { id: 'noshow', name: 'NoShow protection', path: '/stripe-settings', isLogout: false },
    { id: 'apikey', name: 'API key', path: '/locations/:id/api-key', isLogout: false },
    { id: 'export', name: 'Data export', path: '/export', isLogout: false },
    { id: 'import', name: 'Import appointments', path: '/import', isLogout: false },
    { id: 'embed', name: 'Booking Widget', path: '/embed-widget', isLogout: false },
    { id: 'logout', name: 'Logout', path: '/login', isLogout: true }
];

const getIcon = (id: string, className: string) => {
    switch (id) {
        case 'location': return <IoLocationOutline className={className} />;
        case 'finance': return <IoCashOutline className={className} />;
        case 'holidays': return <IoCalendarOutline className={className} />;
        case 'noshow': return <IoDocumentTextOutline className={className} />;
        case 'apikey': return <IoKeyOutline className={className} />;
        case 'export': return <IoCloudUploadOutline className={className} />;
        case 'import': return <IoCloudDownloadOutline className={className} />;
        case 'embed': return <IoCodeSlashOutline className={className} />;
        case 'superadmin': return <IoKeyOutline className={className} />;
        case 'logout': return <IoLogOutOutline className={`${className} ${styles.logoutIcon}`} />;
        default: return <IoSettingsOutline className={className} />;
    }
};

interface SettingItemProps {
    item: TSettingItem;
    onClick: (path: string, isLogout: boolean) => void;
}

const SettingItem: React.FC<SettingItemProps> = ({ item, onClick }) => {
    return (
        <div
            className={`${styles.settingItem} ${item.isLogout ? styles.logoutItem : ''}`}
            onClick={() => onClick(item.path, item.isLogout)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    onClick(item.path, item.isLogout);
                }
            }}
        >
            {getIcon(item.id, styles.settingItemIcon)}
            <div className={styles.settingItemContent}>
                <div className={styles.settingItemName}>{item.name}</div>
            </div>
            {!item.isLogout && (
                <IoChevronForward className={styles.settingItemArrow} />
            )}
        </div>
    );
};

const SettingsPage: React.FC = () => {
    const navigate = useNavigate();
    const { logout, user } = useAuth();
    const settings: TSettingItem[] =
        user?.Role === 'SuperAdmin'
            ? [
                { id: 'superadmin', name: 'Super Admin panel', path: '/superadmin', isLogout: false },
                ...STATIC_SETTINGS_MENU,
              ]
            : STATIC_SETTINGS_MENU;

    const handleItemClick = (path: string, isLogout: boolean) => {
        if (isLogout) {
            logout();
            navigate(path, { replace: true });
        } else {
            if (path.includes(':id') || path.includes(':locationId')) {
                const currentLocationId = getCurrentLocationId();
                if (!currentLocationId) {
                    console.error('Failed to get current location ID');
                    return;
                }
                const resolvedPath = path
                    .replace(':id', currentLocationId.toString())
                    .replace(':locationId', currentLocationId.toString());
                navigate(resolvedPath);
            } else {
                navigate(path);
            }
        }
    };

    const getCurrentLocationId = (): string | null => {
        try {
            const fromToken = tryGetLocationIdFromToken();
            if (fromToken) return fromToken;

            const savedLocationId = localStorage.getItem('currentLocationId');
            if (savedLocationId) return savedLocationId;

            return null;
        } catch (error) {
            console.error('Error getting location ID:', error);
            return null;
        }
    };

    return (
        <div className={styles.settingsPage}>
            <Header title="Settings" />
            <div className={styles.settingsListContainer}>
                <div className={styles.settingsList}>
                    {settings.map((item) => (
                        <SettingItem
                            key={item.id}
                            item={item}
                            onClick={handleItemClick}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default SettingsPage;