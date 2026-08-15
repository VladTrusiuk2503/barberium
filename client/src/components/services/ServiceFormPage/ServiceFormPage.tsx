// ServiceFormPage.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styles from './ServiceFormPage.module.css';
import Button from '../../common/Button/Button';
import BackHeader from '../../common/Header/BackHeader';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal/DeleteConfirmationModal';
import { DiscountType as DiscountTypeEnum } from '../../types';
import type {
    Service,
    MasterListModel,
    ServiceCreateUpdatePayload,
    Master,
    Discount,
} from '../../types';
import {
    fetchServiceById,
    createService,
    updateService,
    deleteService
} from '../../../api/serviceApi';
import { fetchMasterList } from '../../../api/masterApi';
import { fetchDiscounts } from '../../../api/discountApi';
import { FormSkeleton } from '../../common/Skeleton';
import { dispatchOnboardingTipsRefresh } from '../../adminLoginPage/OnboardingTipsWidget';
import { getLocationIdFromToken } from '../../../utils/auth';
import {
    buildDurationMinutes,
    parseDurationMinutes,
} from '../../../utils/durationFormat';

interface ServiceFormProps {
    isNew: boolean;
}

const ServiceFormPage: React.FC<ServiceFormProps> = ({ isNew }) => {
    const { id } = useParams<{ id: string }>();
    const serviceId = id ? Number(id) : null;
    const navigate = useNavigate();

    const [initialService, setInitialService] = useState<Service | null>(null);
    const [formData, setFormData] = useState<ServiceCreateUpdatePayload>({
        name: '',
        price: 0,
        durationMinutes: 0,
        masterIds: [],
        description: '',
        isActive: true,
        discountIds: [],
        locationId: ''
    });
    const [allMasters, setAllMasters] = useState<(Master | MasterListModel)[]>([]);
    const [allDiscounts, setAllDiscounts] = useState<Discount[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [hasChanges, setHasChanges] = useState(false);
    const [saveLoading, setSaveLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const loadData = async () => {
            try {
                const currentLocationId = getLocationIdFromToken();
                const [masters, discounts] = await Promise.all([
                    fetchMasterList(),
                    fetchDiscounts(null)
                ]);
                setAllMasters(masters);
                setAllDiscounts(discounts.filter(d => d.isActive));

                if (!isNew && serviceId) {
                    const service = await fetchServiceById(serviceId);
                    setInitialService(service);
                    const discountIds = service.serviceDiscounts?.map(sd => sd.discountId) || [];
                    setFormData({
                        name: service.name,
                        price: service.price ?? 0,
                        durationMinutes: service.durationMinutes ?? 0,
                        masterIds: service.masterIds ?? [],
                        discountIds: discountIds,
                        isActive: service.isActive ?? true,
                        description: service.description || '',
                        locationId: currentLocationId
                    });
                } else {
                    setFormData(prev => ({ ...prev, locationId: currentLocationId }));
                }
            } catch (error) {
                console.error('Error loading data:', error);
                setError(`Error loading data: ${error instanceof Error ? error.message : 'Unknown error'}`);
            } finally {
                setIsLoading(false);
            }
        };
        loadData();
    }, [isNew, serviceId]);

    useEffect(() => {
        let changesDetected: boolean = false;
        if (initialService) {
            const initialMasterIds = initialService.masterIds ?? [];
            const currentMasterIds = formData.masterIds ?? [];
            const initialDiscountIds = initialService.serviceDiscounts?.map(sd => sd.discountId) || [];
            const currentDiscountIds = formData.discountIds ?? [];
            changesDetected =
                formData.name !== initialService.name ||
                formData.price !== (initialService.price ?? 0) ||
                formData.durationMinutes !== (initialService.durationMinutes ?? 0) ||
                formData.isActive !== initialService.isActive ||
                formData.description !== (initialService.description || '') ||
                JSON.stringify(currentMasterIds.sort()) !== JSON.stringify(initialMasterIds.sort()) ||
                JSON.stringify(currentDiscountIds.sort()) !== JSON.stringify(initialDiscountIds.sort());
        } else if (isNew) {
            // Define what "empty" state means for a new service
            const isEmptyState = 
                formData.name === '' &&
                formData.price === 0 &&
                formData.durationMinutes === 0 &&
                (formData.masterIds?.length ?? 0) === 0 &&
                (formData.discountIds?.length ?? 0) === 0;
            
            // Only detect changes if any field has been explicitly modified from empty state
            // We'll track this by comparing with initial empty values, not including locationId
            changesDetected = !isEmptyState;
        }
        setHasChanges(changesDetected);
    }, [formData, initialService, isNew]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;
        setFormData(prev => ({
            ...prev,
            [name]: type === 'number' ? Number(value) || 0 : value
        }));
    };

    const durationParts = parseDurationMinutes(formData.durationMinutes);

    const handleDurationPartChange = (field: 'hours' | 'minutes', rawValue: string) => {
        const parsed = rawValue === '' ? 0 : parseInt(rawValue, 10);
        const safeValue = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
        const hours = field === 'hours' ? safeValue : durationParts.hours;
        const minutes = field === 'minutes' ? Math.min(59, safeValue) : durationParts.minutes;

        setFormData(prev => ({
            ...prev,
            durationMinutes: buildDurationMinutes(hours, minutes),
        }));
    };

    const preventNumberInputScroll = (e: React.WheelEvent<HTMLInputElement>) => {
        e.currentTarget.blur();
    };

    const handleCancel = () => {
        if (hasChanges && !confirm('You have unsaved changes. Are you sure you want to leave?')) {
            return;
        }
        navigate('/services');
    };

    const handleSave = async () => {
        if (!formData.name || !formData.durationMinutes) {
            alert("Please fill in the Name and Duration of the service.");
            return;
        }
        if (!formData.locationId) {
            alert("Error: location not defined. Please try logging in again.");
            return;
        }

        const dataToSend = {
            ...formData,
            locationId: getLocationIdFromToken(),
            durationMinutes: buildDurationMinutes(durationParts.hours, durationParts.minutes),
            discountIds: formData.discountIds || []
        };

        setSaveLoading(true);
        try {
            if (isNew) {
                await createService(dataToSend);
                dispatchOnboardingTipsRefresh();
                navigate('/services');
            } else if (serviceId) {
                await updateService(serviceId, dataToSend);
                navigate('/services');
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            setError(`Error saving: ${errorMessage}`);
            alert(`Error saving: ${errorMessage}`);
        } finally {
            setSaveLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!serviceId) return;
        try {
            await deleteService(serviceId);
            setIsModalOpen(false);
            navigate('/services');
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';
            alert(`Error deleting: ${errorMessage}`);
        }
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

    const getDiscountTypeLabel = (type: number | string): string => {
        // Handle string values from API
        if (typeof type === 'string') {
            switch(type) {
                case 'GeneralDiscount':
                    return 'General';
                case 'PromoCode':
                    return 'Promo Code';
                default:
                    return 'Other';
            }
        }
        
        // Handle number values (if any)
        switch(type) {
            case DiscountTypeEnum.GeneralDiscount:
                return 'General';
            case DiscountTypeEnum.PromoCode:
                return 'Promo Code';
            default:
                return 'Other';
        }
    };

    if (isLoading) return <FormSkeleton fields={6} />;
    if (error && !isNew) return <div className={styles.error}>Error: {error}</div>;

    const pageTitle = isNew ? 'Create Service' : 'Edit Service';

    return (
        <div className={styles.formPage}>
            <BackHeader
                title={pageTitle}
                onBackClick={handleCancel}
                desktopAction={renderHeaderActions()}
                showMenu={true}
                showSearch={false}
            />
            <div className={styles.formPage__content}>
                <div className={styles.formSection}>
                    <label className={styles.formPage__label}>Service name:</label>
                    <input
                        type="text"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder="Enter name"
                        className={styles.formPage__input}
                    />

                    <label className={styles.formPage__label}>Service price</label>
                    <input
                        type="number"
                        name="price"
                        value={formData.price || ''}
                        onChange={handleChange}
                        placeholder="Enter value in USD"
                        className={styles.formPage__input}
                        min="0"
                    />

                    <label className={styles.formPage__label}>Service duration *</label>
                    <div className={styles.formPage__durationRow}>
                        <div className={styles.formPage__durationField}>
                            <input
                                type="number"
                                name="durationHours"
                                value={durationParts.hours === 0 ? '' : durationParts.hours}
                                onChange={(e) => handleDurationPartChange('hours', e.target.value)}
                                onWheel={preventNumberInputScroll}
                                placeholder="0"
                                className={styles.formPage__input}
                                min="0"
                                step="1"
                            />
                            <span className={styles.formPage__durationUnit}>hr</span>
                        </div>
                        <div className={styles.formPage__durationField}>
                            <input
                                type="number"
                                name="durationMinutesPart"
                                value={durationParts.minutes === 0 ? '' : durationParts.minutes}
                                onChange={(e) => handleDurationPartChange('minutes', e.target.value)}
                                onWheel={preventNumberInputScroll}
                                placeholder="0"
                                className={styles.formPage__input}
                                min="0"
                                max="59"
                                step="1"
                            />
                            <span className={styles.formPage__durationUnit}>min</span>
                        </div>
                    </div>
                    <label className={styles.formPage__label}>Service description (optional)</label>
                    <textarea
                        name="description"
                        value={formData.description || ''}
                        onChange={handleChange}
                        placeholder="Enter service description"
                        className={styles.formPage__textarea}
                        rows={3}
                    />
                    {/* Service status - only show when editing existing service */}
                    {!isNew && (
                        <div className={styles.formPage__toggleItem}>
                            <div className={styles.formPage__toggleLabelWrapper}>
                                <span className={styles.formPage__toggleLabel}>Service status</span>
                                <div className={styles.formPage__tooltipContainer}>
                                    <span className={styles.formPage__tooltipIconHighlight}>
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                            <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                            <path d="M12 16V12" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                            <path d="M12 8H12.01" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                        </svg>
                                    </span>
                                    <div className={styles.formPage__tooltipCard}>
                                        <div className={styles.formPage__tooltipCardTitle}>What is service status?</div>
                                        <div className={styles.formPage__tooltipCardText}>
                                            When status is <strong>Inactive</strong>, this service:
                                            <ul>
                                                <li>Won't appear in online booking</li>
                                                <li>Won't be available for appointments</li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <span className={styles.formPage__toggleStatus}>
                                {formData.isActive ? 'Active' : 'Inactive'}
                            </span>
                            <label className={styles.formPage__switch}>
                                <input 
                                    type="checkbox" 
                                    checked={formData.isActive}
                                    onChange={(e) => setFormData(prev => ({
                                        ...prev,
                                        isActive: e.target.checked
                                    }))}
                                />
                                <span className={styles.formPage__slider} />
                            </label>
                        </div>
                    )}
                </div>

                {!isNew && (
                    <>
                        <div className={styles.formSection}>
                            <h3 className={styles.formPage__subHeader}>Barbers providing this service</h3>
                            <div className={styles.formPage__masterList}>
                                {allMasters.length > 0 ? (
                                    allMasters.map(master => (
                                        <div key={master.id} className={styles.formPage__masterItem}>
                                            {master.name}
                                        </div>
                                    ))
                                ) : (
                                    <div className={styles.noItems}>
                                        No barbers available. Add barbers in the "Barbers" section.
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className={styles.formSection}>
                            <h3 className={styles.formPage__subHeader}>Available discounts for this service</h3>
                            {allDiscounts.length > 0 ? (
                                <div className={styles.formPage__discountList}>
                                    {allDiscounts.map(discount => (
                                        <div key={discount.id} className={styles.formPage__discountItem}>
                                            <div className={styles.discountInfo}>
                                                <span className={styles.discountName}>{discount.name}</span>
                                                <span className={styles.discountType}>
                                                    ({getDiscountTypeLabel(discount.type)})
                                                </span>
                                                {discount.promoCode && (
                                                    <span className={styles.discountCode}>
                                                        Code: {discount.promoCode}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className={styles.noDiscounts}>
                                    No discounts available. Create discounts in the "Discounts" section.
                                </div>
                            )}
                        </div>
                    </>
                )}

                {!isNew && (
                    <Button 
                        variant="danger" 
                        onClick={() => setIsModalOpen(true)}
                        size="large"
                        style={{ width: '100%' }}
                    >
                        Delete service
                    </Button>
                )}
            </div>
            <DeleteConfirmationModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                onConfirm={handleDelete}
            />
        </div>
    );
};

export default ServiceFormPage;