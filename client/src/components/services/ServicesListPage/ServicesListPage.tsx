import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { IoAdd } from 'react-icons/io5';
import styles from './ServicesListPage.module.css';
import Header from '../../common/Header/Header';
import { FaPlus } from 'react-icons/fa';
import Button from '../../common/Button/Button';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import { TableListSkeleton } from '../../common/Skeleton';
import type { Service } from '../../types';
import { fetchServices, checkAuth } from '../../../api/serviceApi';
import { useAsyncList } from '../../../hooks/useAsyncList';
import { getLoadErrorPresentation } from '../../../utils/networkError';
import { formatDurationMinutes } from '../../../utils/durationFormat';

const ServicesListPage: React.FC = () => {
    const navigate = useNavigate();

    const loadServices = useCallback(async () => {
        if (!checkAuth()) {
            navigate('/login');
            throw new Error('Not authenticated');
        }
        return fetchServices();
    }, [navigate]);

    const {
        data: services,
        isLoading,
        showLoadError,
        isEmpty,
        loadError,
        retry,
    } = useAsyncList(loadServices, [loadServices]);
    
    const handleAddServiceClick = () => {
        navigate('/services/new');
    };

    const handleServiceClick = (serviceId: number) => {
        navigate(`/services/edit/${serviceId}`);
    };

    const getDurationDisplay = formatDurationMinutes;

    const getDiscountInfo = (service: Service) => {
        if (service.serviceDiscounts && service.serviceDiscounts.length > 0) {
            const activeDiscounts = service.serviceDiscounts
                .filter(sd => sd.discount?.isActive)
                .map(sd => sd.discount);
            
            if (activeDiscounts.length > 0) {
                if (activeDiscounts.length === 1) {
                    const discount = activeDiscounts[0];
                    
                    return (
                        <div className={styles.discountChip}>
                            <span className={styles.discountChip__text}>{discount.name}</span>
                        </div>
                    );
                }
                
                return (
                    <div className={styles.discountChip}>
                        <span className={styles.discountChip__text}>
                            {activeDiscounts.length} {activeDiscounts.length === 1 ? 'discount' : 'discounts'}
                        </span>
                    </div>
                );
            }
        }
        return null;
    };
    
    const desktopAddButton = (
        <Button onClick={handleAddServiceClick} size="small">
            <IoAdd style={{ marginRight: '4px' }} />Add service
        </Button>
    );
    
    if (isLoading) {
        return (
            <div className={styles.servicesPage}>
                <Header title="Services" desktopAction={desktopAddButton} />
                <div className={styles.servicesPage__listContainer}>
                    <TableListSkeleton
                        rows={6}
                        columns={6}
                        columnWidths={['50%', '35%', '40%', '45%', '35%', '15%']}
                    />
                </div>
            </div>
        );
    }
    
    if (showLoadError) {
        return (
            <div className={styles.servicesPage}>
                <Header title="Services" desktopAction={desktopAddButton} />
                <div className={styles.servicesPage__listContainer}>
                    <DataLoadError error={loadError} onRetry={retry} />
                </div>
            </div>
        );
    }

    const staleErrorMessage = loadError
        ? getLoadErrorPresentation(loadError).message
        : null;

    return (
        <div className={styles.servicesPage}>
            <Header
                title="Services"
                desktopAction={desktopAddButton}
            />
            
            {staleErrorMessage && services.length > 0 && (
                <div className={styles.servicesPage__errorBanner}>
                    {staleErrorMessage}
                </div>
            )}

            <div className={styles.servicesPage__listContainer}>
                {isEmpty ? (
                    <div className={styles.servicesPage__emptyState}>
                        <div className={styles.servicesPage__emptyStateContent}>
                            <img
                                src="/empty-states/empty-no-services.png"
                                alt=""
                                className={styles.servicesPage__emptyStateIcon}
                            />
                            <p className={styles.servicesPage__emptyStateText}>No services found</p>
                            <Button 
                                onClick={handleAddServiceClick} 
                                size="medium"
                                className={styles.servicesPage__emptyStateButton}
                            >
                                <IoAdd /> Add first service
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Desktop Table View */}
                        <div className={styles.servicesPage__table}>
                            <div className={styles.servicesPage__tableHeader}>
                                <div className={styles.servicesPage__tableCell}>Name</div>
                                <div className={styles.servicesPage__tableCell}>Price</div>
                                <div className={styles.servicesPage__tableCell}>Duration</div>
                                <div className={styles.servicesPage__tableCell}>Discounts</div>
                                <div className={styles.servicesPage__tableCell}>Status</div>
                                <div className={styles.servicesPage__tableCell_actions}></div>
                            </div>
                            
                            {services.map(service => (
                                <div
                                    key={service.id}
                                    className={styles.servicesPage__tableRow}
                                    onClick={() => handleServiceClick(service.id)}
                                >
                                    <div className={styles.servicesPage__tableCell_name}>
                                        <div>{service.name}</div>
                                        {service.description && (
                                            <div className={styles.serviceDescription}>
                                                {service.description}
                                            </div>
                                        )}
                                    </div>
                                    <div className={styles.servicesPage__tableCell}>{service.price} USD</div>
                                    <div className={styles.servicesPage__tableCell}>{getDurationDisplay(service.durationMinutes)}</div>
                                    <div className={styles.servicesPage__tableCell}>
                                        {getDiscountInfo(service)}
                                    </div>
                                    <div className={styles.servicesPage__tableCell}>
                                        <span className={`${styles.statusBadge} ${service.isActive ? styles.statusActive : styles.statusInactive}`}>
                                            {service.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>
                                    <div className={styles.servicesPage__tableCell_actions}>&gt;</div>
                                </div>
                            ))}
                        </div>

                        {/* Mobile List View */}
                        <div className={styles.servicesPage__mobileList}>
                            {services.map(service => (
                                <div
                                    key={service.id}
                                    className={styles.servicesPage__mobileItem}
                                    onClick={() => handleServiceClick(service.id)}
                                >
                                    <div className={styles.servicesPage__mobileDetails}>
                                        <div className={styles.servicesPage__mobileHeader}>
                                            <div className={styles.servicesPage__mobileName}>{service.name}</div>
                                            <div className={styles.servicesPage__mobileStatus}>
                                                <span className={`${styles.statusDot} ${service.isActive ? styles.statusActive : styles.statusInactive}`}></span>
                                                {service.isActive ? 'Active' : 'Inactive'}
                                            </div>
                                        </div>
                                        
                                        {service.description && (
                                            <div className={styles.servicesPage__mobileDescription}>
                                                {service.description}
                                            </div>
                                        )}
                                        
                                        <div className={styles.servicesPage__mobileMeta}>
                                            <div className={styles.servicesPage__mobileDuration}>
                                                {getDurationDisplay(service.durationMinutes)}
                                            </div>
                                            {getDiscountInfo(service)}
                                        </div>
                                    </div>
                                    
                                    <div className={styles.servicesPage__mobileRight}>
                                        <div className={styles.servicesPage__mobilePrice}>{service.price} USD</div>
                                        <div className={styles.servicesPage__mobileArrow}>&gt;</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Floating button - only visible on mobile */}
            <div className={styles.servicesPage__floatingButton}>
                <Button variant="floating" onClick={handleAddServiceClick}>
                    <FaPlus />
                </Button>
            </div>
        </div>
    );
};

export default ServicesListPage;