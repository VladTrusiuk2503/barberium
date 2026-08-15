import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  IoMenu,
  IoCalendarOutline,
  IoCutOutline,
  IoPeopleOutline,
  IoBusinessOutline,
  IoTicketOutline,
  IoNotificationsOutline,
  IoBarChartOutline,
  IoPhonePortraitOutline,
  IoGlobeOutline,
  IoSettingsOutline,
  IoOpenOutline,
  IoWarningOutline,
  IoCheckmarkCircleOutline,
  IoMailOutline
} from 'react-icons/io5';
import { useSidebar } from './SidebarContext';
import styles from './Sidebar.module.css';
import type { SidebarData, SimpleLocation } from '../../types';
import { fetchSidebarData } from '../../../api/sidebarApi';
import { setDefaultLocation } from '../../../api/locationApi';
import { sameLocationId, syncCurrentLocationIdFromToken, tryGetLocationIdFromToken } from '../../../utils/auth';
import { getSidebarSections, getSettingsSection } from '../../../constants/sidebarSections';
import LocationDropdown from '../LocationDropdown/LocationDropdown';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSidebarData, invalidateSidebarCache } from '../../hooks/useSidebarData';
import SupportRequestModal from '../../common/SupportRequestModal/SupportRequestModal';

const iconMap: { [key: string]: React.ReactNode } = {
  '📅': <IoCalendarOutline />,
  '✂️': <IoCutOutline />,
  '👤': <IoPeopleOutline />,
  '💈': <IoBusinessOutline />,
  '🏷️': <IoTicketOutline />,
  '🔔': <IoNotificationsOutline />,
  '📊': <IoBarChartOutline />,
  '📱': <IoPhonePortraitOutline />,
  '🌐': <IoGlobeOutline />,
  '⚙️': <IoSettingsOutline />
};

interface SubscriptionStatus {
  status: string;
  daysLeft: number;
  trialEndDate?: string;
}

const Sidebar: React.FC = () => {
    const { sidebarData, isLoading, error } = useSidebarData(true);
    const [currentLocation, setCurrentLocation] = useState<SimpleLocation | null>(null);
    const [isDesktop, setIsDesktop] = useState<boolean>(() =>
        typeof window !== 'undefined' ? window.innerWidth > 992 : false
    );
    const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null);
    const [subscriptionLoading, setSubscriptionLoading] = useState(false);
    const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
    
    const location = useLocation();
    const navigate = useNavigate();
    const { isSidebarOpen, toggleSidebar, closeSidebar } = useSidebar();

    // Обробка зміни розміру вікна
    useEffect(() => {
        const handleResize = () => {
            setIsDesktop(window.innerWidth > 992);
        };
        
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Отримання статусу підписки
    useEffect(() => {
        const fetchSubscriptionStatus = async () => {
            setSubscriptionLoading(true);
            try {
                const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
                if (!token) return;
                
                const response = await fetch(`${import.meta.env.VITE_API_URL}/api/paddle/subscription-status`, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                });
                
                if (response.ok) {
                    const data = await response.json();
                    setSubscription({
                        status: data.status,
                        daysLeft: data.daysLeft || 0,
                        trialEndDate: data.trialEndDate
                    });
                }
            } catch (err) {
                console.error('Failed to fetch subscription status:', err);
            } finally {
                setSubscriptionLoading(false);
            }
        };
        
        fetchSubscriptionStatus();
        // Оновлюємо кожні 5 хвилин
        const interval = setInterval(fetchSubscriptionStatus, 5 * 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    // Мемоізуємо currentSlug
    const currentLocationSlugFromPath = useMemo(() => {
        const pathParts = location.pathname.split('/').filter(Boolean);
        if (pathParts[0] === 'online-booking' && pathParts.length >= 3) {
            return pathParts[2];
        }
        return undefined;
    }, [location.pathname]);

    // Оновлюємо currentLocation тільки коли змінюється slug або дані
    useEffect(() => {
        if (!sidebarData?.locations?.length) return;

        let foundLocation: SimpleLocation | undefined;

        if (currentLocationSlugFromPath) {
            foundLocation = sidebarData.locations.find(l => l.slug === currentLocationSlugFromPath);
        }

        if (!foundLocation) {
            const tokenLocationId = tryGetLocationIdFromToken();
            if (tokenLocationId) {
                foundLocation = sidebarData.locations.find(l =>
                    sameLocationId(l.id, tokenLocationId)
                );
            }
        }

        if (!foundLocation) {
            const savedId = localStorage.getItem('currentLocationId');
            if (savedId) {
                foundLocation = sidebarData.locations.find(l =>
                    sameLocationId(l.id, savedId)
                );
            }
        }

        if (!foundLocation) {
            foundLocation =
                sidebarData.locations.find(l => l.isCurrent) || sidebarData.locations[0];
        }

        if (foundLocation && (!currentLocation || !sameLocationId(currentLocation.id, foundLocation.id))) {
            setCurrentLocation(foundLocation);
        }
    }, [sidebarData, currentLocationSlugFromPath, currentLocation]);

    const handleNavigation = useCallback((path: string, external?: boolean) => {
        if (external) {
            window.open(path, '_blank');
        } else {
            navigate(path);
        }
        
        if (!isDesktop && isSidebarOpen) {
            closeSidebar();
        }
    }, [navigate, isDesktop, isSidebarOpen, closeSidebar]);

    const isActive = useCallback((path: string) => {
        if (path.startsWith('http')) {
            return false;
        }
        
        if (location.pathname === path) {
            return true;
        }
        if (path === '/') {
            return location.pathname === '/';
        }
        return location.pathname.startsWith(path) && 
               (location.pathname.length === path.length || 
                location.pathname[path.length] === '/');
    }, [location.pathname]);

    const handleAfterLocationNavigate = useCallback(() => {
        if (!isDesktop && isSidebarOpen) {
            closeSidebar();
        }
    }, [isDesktop, isSidebarOpen, closeSidebar]);

    // Швидке перемикання локації стрілочками
    const handleSwitchLocation = useCallback(async (locationId: string) => {
        try {
            const { token: newToken } = await setDefaultLocation(locationId);
            if (!newToken) {
                throw new Error('Server did not return a session token after switching location.');
            }
            localStorage.setItem('accessToken', newToken);
            syncCurrentLocationIdFromToken(newToken);
            invalidateSidebarCache();
            window.location.reload();
        } catch (err) {
            console.error('Failed to switch location:', err);
            alert(
                err instanceof Error
                    ? `Failed to switch location: ${err.message}`
                    : 'Failed to switch location. Please try again.'
            );
        }
    }, []);

    // Перехід на сторінку фінансів
    const handleFinanceClick = useCallback(() => {
        navigate('/finance');
        if (!isDesktop && isSidebarOpen) {
            closeSidebar();
        }
    }, [navigate, isDesktop, isSidebarOpen, closeSidebar]);

    const handleSupportClick = useCallback(() => {
        setIsSupportModalOpen(true);
        if (!isDesktop && isSidebarOpen) {
            closeSidebar();
        }
    }, [isDesktop, isSidebarOpen, closeSidebar]);

    // Отримання іконки та тексту статусу
    const getStatusInfo = useCallback(() => {
        if (!subscription) {
            return {
                icon: <IoWarningOutline />,
                text: 'No active plan',
                color: '#A0AEC0',
                bgColor: 'rgba(160, 174, 192, 0.1)'
            };
        }
        
        switch (subscription.status) {
            case 'active':
                return {
                    icon: <IoCheckmarkCircleOutline />,
                    text: 'Active',
                    color: '#48BB78',
                    bgColor: 'rgba(72, 187, 120, 0.1)'
                };
            case 'trial':
                // Форматуємо текст trial без "days left" якщо не влазить
                const trialText = subscription.daysLeft > 0 ? `Trial (${subscription.daysLeft}d)` : 'Trial';
                return {
                    icon: <IoCheckmarkCircleOutline />,
                    text: trialText,
                    color: '#ED8936',
                    bgColor: 'rgba(237, 137, 54, 0.1)'
                };
            case 'past_due':
                return {
                    icon: <IoWarningOutline />,
                    text: 'Payment due',
                    color: '#F56565',
                    bgColor: 'rgba(245, 101, 101, 0.1)'
                };
            case 'cancelled':
                return {
                    icon: <IoWarningOutline />,
                    text: 'Cancelled',
                    color: '#A0AEC0',
                    bgColor: 'rgba(160, 174, 192, 0.1)'
                };
            default:
                return {
                    icon: <IoWarningOutline />,
                    text: 'Expired',
                    color: '#F56565',
                    bgColor: 'rgba(245, 101, 101, 0.1)'
                };
        }
    }, [subscription]);

    // Мемоізуємо секції
    const sidebarSections = useMemo(() => getSidebarSections(), []);
    
    const settingsSection = useMemo(() => 
        getSettingsSection(currentLocation?.slug), 
        [currentLocation?.slug]
    );

    const statusInfo = getStatusInfo();

    // Показуємо loading тільки при першому завантаженні
    if (isLoading && !sidebarData) {
        return (
            <div className={styles.loadingContainer}>
                <div className={styles.spinner}>Loading...</div>
            </div>
        );
    }

    // Якщо немає даних, показуємо мінімальний сайдбар
    if (!sidebarData) {
        return (
            <nav className={[
                styles.sidebar,
                isSidebarOpen ? styles.sidebarOpen : styles.sidebarClosed,
                isDesktop ? styles.sidebarDesktop : styles.sidebarMobile
            ].join(' ')}>
                <div className={styles.header}>
                    {isSidebarOpen ? (
                        <button
                            className={styles.sidebarIconButton}
                            onClick={toggleSidebar}
                            aria-label="Close menu"
                            type="button"
                        >
                            <IoMenu className={styles.sidebarIcon} />
                        </button>
                    ) : (
                        <button
                            className={styles.hamburgerButton}
                            onClick={toggleSidebar}
                            aria-label="Open menu"
                            type="button"
                        >
                            <IoMenu />
                        </button>
                    )}
                </div>
            </nav>
        );
    }

    // Основний рендер
    const sidebarClasses = [
        styles.sidebar,
        isSidebarOpen ? styles.sidebarOpen : styles.sidebarClosed,
        isDesktop ? styles.sidebarDesktop : styles.sidebarMobile
    ].join(' ');

    return (
        <>
            {isSidebarOpen && !isDesktop && (
                <div className={styles.overlay} onClick={closeSidebar} />
            )}
            
            <nav className={sidebarClasses}>
                <div className={styles.header}>
                    {isSidebarOpen ? (
                        <>
                            <button
                                className={styles.sidebarIconButton}
                                onClick={toggleSidebar}
                                aria-label="Close menu"
                                type="button"
                            >
                                <IoMenu className={styles.sidebarIcon} />
                            </button>
                            <LocationDropdown
                                locations={sidebarData.locations}
                                currentLocationId={currentLocation?.id || null}
                                onNavigate={handleAfterLocationNavigate}
                                onSwitchLocation={handleSwitchLocation}
                            />
                        </>
                    ) : (
                        <button
                            className={styles.hamburgerButton}
                            onClick={toggleSidebar}
                            aria-label="Open menu"
                            type="button"
                        >
                            <IoMenu />
                        </button>
                    )}
                </div>

                {isSidebarOpen && (
                    <>
                        {error && (
                            <div className={styles.errorMessage}>
                                {error}
                            </div>
                        )}
                        
                        <div className={styles.sections}>
                            {sidebarSections.map((section) => {
                                const active = isActive(section.path);
                                
                                return (
                                    <button
                                        key={section.path}
                                        className={`${styles.sectionItem} ${active ? styles.sectionItemActive : ''} ${section.bgColor ? styles.sectionItemSpecial : ''}`}
                                        onClick={() => handleNavigation(section.path, section.external)}
                                        style={section.bgColor && !active ? { backgroundColor: section.bgColor } : undefined}
                                        type="button"
                                    >
                                        <span className={styles.icon}>{iconMap[section.icon]}</span>
                                        <span className={styles.name}>
                                            {section.name}
                                            {section.external && <IoOpenOutline className={styles.externalIcon} />}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        
                        {/* Блок підтримки */}
                        <button
                            className={styles.supportSection}
                            onClick={handleSupportClick}
                            type="button"
                            aria-label="Contact support"
                        >
                            <IoMailOutline className={styles.supportIcon} />
                            <div className={styles.supportTextGroup}>
                                <div className={styles.supportText}>Need support?</div>
                                <div className={styles.supportEmail}>Send a message</div>
                            </div>
                            <span className={styles.supportArrow} aria-hidden>
                                <IoOpenOutline />
                            </span>
                        </button>

                        {/* Блок статусу підписки */}
                        <div className={styles.subscriptionSection}>
                            <button
                                className={styles.subscriptionCard}
                                onClick={handleFinanceClick}
                                type="button"
                            >
                                <div className={styles.subscriptionInfo}>
                                    <div className={styles.subscriptionLabel}>Subscription</div>
                                    <div className={styles.subscriptionStatusRow}>
                                        <span className={styles.statusDot} style={{ backgroundColor: statusInfo.color }} />
                                        <span className={styles.subscriptionStatus} style={{ color: statusInfo.color }}>
                                            {subscriptionLoading ? 'Loading...' : statusInfo.text}
                                        </span>
                                    </div>
                                </div>
                                <div className={styles.subscriptionArrow}>
                                    <IoOpenOutline />
                                </div>
                            </button>
                        </div>
                        
                        <div className={styles.settingsSection}>
                            <button
                                className={[
                                    styles.sectionItem,
                                    isActive(settingsSection.path) ? styles.sectionItemActive : ''
                                ].filter(Boolean).join(' ')}
                                onClick={() => handleNavigation(settingsSection.path)}
                                type="button"
                            >
                                <span className={styles.icon}>{iconMap[settingsSection.icon]}</span>
                                <span className={styles.name}>{settingsSection.name}</span>
                            </button>
                        </div>
                    </>
                )}
            </nav>

            <SupportRequestModal
                isOpen={isSupportModalOpen}
                onClose={() => setIsSupportModalOpen(false)}
                locationName={currentLocation?.name}
            />
        </>
    );
};

export default React.memo(Sidebar);