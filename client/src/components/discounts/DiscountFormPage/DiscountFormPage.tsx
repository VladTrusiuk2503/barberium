import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import styles from './DiscountFormPage.module.css';
import Button from '../../common/Button/Button';
import BackHeader from '../../common/Header/BackHeader';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal/DeleteConfirmationModal';
import {
    DiscountType, DiscountValueType,
    type DiscountCreateUpdatePayload, type Service, type DiscountDetails
} from '../../types';
import { fetchDiscountDetails, createDiscount, updateDiscount, deleteDiscount } from '../../../api/discountApi';
import { fetchServices } from '../../../api/serviceApi';
import { FormSkeleton } from '../../common/Skeleton';
import { formatDurationMinutes } from '../../../utils/durationFormat';
import { formatPromoCodeInput, isValidPromoCode } from '../../../utils/promoCode';

interface DiscountFormProps {
    isNew: boolean;
}

// Helper functions
const formatDate = (dateString: string | Date | undefined | null): string => {
    if (!dateString) return '';
    try {
        return new Date(dateString).toISOString().split('T')[0];
    } catch {
        return '';
    }
};

const toNumberOrUndefined = (value: number | string | undefined): number | undefined => {
    if (value === '' || value === undefined) return undefined;
    const num = Number(value);
    return isNaN(num) ? undefined : num;
};

const formatPercentInputValue = (value: number): string => {
    const rounded = Math.round(value * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : String(rounded);
};

const DiscountFormPage: React.FC<DiscountFormProps> = ({ isNew }) => {
    const { id } = useParams();
    const discountId = id ? Number(id) : null;
    const navigate = useNavigate();
    const location = useLocation();
    
    // State
    const [services, setServices] = useState<Service[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    // Form fields
    const [type, setType] = useState<DiscountType>(DiscountType.PromoCode);
    const [name, setName] = useState('');
    const [isActive, setIsActive] = useState(true);
    const [value, setValue] = useState<string>('');
    const [promoCode, setPromoCode] = useState('');
    const [serviceIds, setServiceIds] = useState<number[]>([]);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    
    // Load data
    useEffect(() => {
        const loadData = async () => {
            try {
                setLoading(true);
                
                // Load services
                const servicesData = await fetchServices();
                setServices(servicesData);
                
                // Load discount if editing
                if (!isNew && discountId) {
                    const discount = await fetchDiscountDetails(discountId);
                    
                    // Convert type from string to number if needed
                    let discountType = discount.type;
                    if (typeof discountType === 'string') {
                        switch(discountType) {
                            case 'GeneralDiscount': discountType = DiscountType.GeneralDiscount; break;
                            case 'PromoCode': discountType = DiscountType.PromoCode; break;
                            default: discountType = DiscountType.PromoCode;
                        }
                    }
                    
                    // Set basic fields
                    setType(discountType as DiscountType);
                    setName(discount.name || '');
                    setIsActive(discount.isActive ?? true);
                    setPromoCode(formatPromoCodeInput(discount.promoCode || ''));
                    
                    // Get value from promotionDetails or direct
                    const discountValue = discount.promotionDetails?.value ?? discount.value;
                    setValue(
                        discountValue !== undefined && discountValue !== null
                            ? formatPercentInputValue(discountValue)
                            : ''
                    );
                    
                    // Get service IDs from promotionDetails
                    const ids = discount.promotionDetails?.applicableServiceIds || [];
                    setServiceIds(ids);
                    
                    // Get dates from promotionDetails or direct
                    const start = discount.promotionDetails?.startDate || discount.startDate;
                    const end = discount.promotionDetails?.endDate || discount.endDate;
                    setStartDate(formatDate(start));
                    setEndDate(formatDate(end));
                }
                
                // Set type from query param for new discount
                const typeParam = new URLSearchParams(location.search).get('type');
                if (isNew && typeParam) {
                    const parsedType = Number(typeParam) as DiscountType;
                    if (parsedType === DiscountType.GeneralDiscount || 
                        parsedType === DiscountType.PromoCode) {
                        setType(parsedType);
                    }
                }
                
            } catch (err) {
                console.error('Load error:', err);
                setError(err instanceof Error ? err.message : 'Failed to load data');
            } finally {
                setLoading(false);
            }
        };
        
        loadData();
    }, [isNew, discountId]);
    
    // Auto-set name from promo code
    useEffect(() => {
        if (type === DiscountType.PromoCode && promoCode) {
            setName(formatPromoCodeInput(promoCode));
        }
    }, [promoCode, type]);

    // Validate form
    const validate = (): boolean => {
        if (type === DiscountType.PromoCode) {
            if (!isValidPromoCode(promoCode)) {
                alert('Enter a promo code without spaces');
                return false;
            }
        }
        
        if (!name.trim()) {
            alert('Enter the discount name');
            return false;
        }
        
        const val = toNumberOrUndefined(value);
        if (!val || val <= 0 || val > 100) {
            alert('Enter a valid discount percentage between 1 and 100');
            return false;
        }
        
        return true;
    };

    // Save discount
    const handleSave = async () => {
        if (!validate()) return;
        
        const payload: DiscountCreateUpdatePayload = {
            type,
            name: name.trim(),
            isActive,
            valueType: DiscountValueType.Percentage,
            value: Math.round(toNumberOrUndefined(value)!),
        };
        
        payload.promoCode = type === DiscountType.PromoCode
            ? formatPromoCodeInput(promoCode)
            : undefined;
        payload.applicableServiceIds = serviceIds;
        payload.startDate = startDate || undefined;
        payload.endDate = endDate || undefined;
        
        setSaving(true);
        try {
            if (isNew) {
                await createDiscount(payload);
            } else if (discountId) {
                await updateDiscount(discountId, payload);
            }
            navigate('/discounts');
        } catch (err: any) {
            console.error('Save error:', err);
            const message = err.response?.data?.message || err.response?.data?.title || err.message || 'Failed to save discount';
            alert(message);
        } finally {
            setSaving(false);
        }
    };

    // Delete discount
    const handleDelete = async () => {
        if (!discountId) return;
        try {
            await deleteDiscount(discountId);
            navigate('/discounts');
        } catch (err: any) {
            alert(err.message || 'Failed to delete discount');
        }
    };

    // Cancel and go back
    const handleCancel = () => {
        navigate('/discounts');
    };

    // Toggle service selection
    const toggleService = (serviceId: number) => {
        setServiceIds(prev =>
            prev.includes(serviceId)
                ? prev.filter(id => id !== serviceId)
                : [...prev, serviceId]
        );
    };

    const selectAllServices = () => {
        setServiceIds(services.map(s => s.id));
    };

    const deselectAllServices = () => {
        setServiceIds([]);
    };

    if (loading) return <FormSkeleton fields={5} />;
    if (error && !isNew) return <div className={styles.error}>Error: {error}</div>;

    return (
        <div className={styles.formPage}>
            <BackHeader
                title={isNew ? 'Create Discount' : 'Edit Discount'}
                onBackClick={handleCancel}
                desktopAction={
                    <div className={styles.formPage__headerActions}>
                        <Button
                            variant="primary"
                            onClick={handleSave}
                            disabled={saving}
                            size="small"
                        >
                            {isNew ? 'Create' : 'Save'}
                        </Button>
                    </div>
                }
                showMenu={true}
                showSearch={false}
            />
            
            <div className={styles.formPage__content}>
                {/* Discount Type Selector (only for new) */}
                {isNew && (
                    <div className={styles.formSection}>
                        <h3 className={styles.formSection__title}>Discount Type</h3>
                        <div className={styles.radioGroup}>
                            <label className={styles.radioLabel}>
                                <input
                                    type="radio"
                                    checked={type === DiscountType.GeneralDiscount}
                                    onChange={() => setType(DiscountType.GeneralDiscount)}
                                />
                                General Discount
                            </label>
                            <label className={styles.radioLabel}>
                                <input
                                    type="radio"
                                    checked={type === DiscountType.PromoCode}
                                    onChange={() => setType(DiscountType.PromoCode)}
                                />
                                Promo Code
                            </label>
                        </div>
                    </div>
                )}
                
                {/* Active Toggle Switch (only for edit) - Now using switch style like MasterFormPage */}
                {!isNew && (
                    <div className={styles.formPage__toggleItem}>
                        <div className={styles.formPage__toggleLabelWrapper}>
                            <span className={styles.formPage__toggleLabel}>Discount Status</span>
                            <div className={styles.formPage__tooltipContainer}>
                                <span className={styles.formPage__tooltipIconHighlight}>
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                        <path d="M12 16V12" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                        <path d="M12 8H12.01" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                    </svg>
                                </span>
                                <div className={styles.formPage__tooltipCard}>
                                    <div className={styles.formPage__tooltipCardTitle}>What is discount status?</div>
                                    <div className={styles.formPage__tooltipCardText}>
                                        When status is <strong>Inactive</strong>, this discount:
                                        <ul>
                                            <li>Won't be available for customers</li>
                                            <li>Won't be applied to bookings</li>
                                            <li>Won't appear in the system</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <span className={styles.formPage__toggleStatus}>
                            {isActive ? 'Active' : 'Inactive'}
                        </span>
                        <label className={styles.formPage__switch}>
                            <input 
                                type="checkbox" 
                                checked={isActive}
                                onChange={() => setIsActive(prev => !prev)}
                            />
                            <span className={styles.formPage__slider} />
                        </label>
                    </div>
                )}
                
                {/* Name / Promo Code Field */}
                <div className={styles.formSection}>
                    <h3 className={styles.formSection__title}>
                        {type === DiscountType.PromoCode ? 'Promo Code *' : 'Discount Name *'}
                    </h3>
                    {type === DiscountType.PromoCode ? (
                        <input
                            type="text"
                            className={styles.formPage__input}
                            value={promoCode}
                            onChange={(e) => setPromoCode(formatPromoCodeInput(e.target.value))}
                            placeholder="SUMMER2024"
                            pattern="[^\s]+"
                            title="Letters and numbers only, no spaces"
                        />
                    ) : (
                        <input
                            type="text"
                            className={styles.formPage__input}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g., Summer Sale"
                        />
                    )}
                </div>
                
                {/* Value Field */}
                <div className={styles.formSection}>
                    <h3 className={styles.formSection__title}>Discount Value (%)</h3>
                    <input
                        type="number"
                        className={styles.formPage__input}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        placeholder="Enter discount percentage"
                        min="1"
                        max="100"
                        step="1"
                    />
                </div>
                
                {/* Services Selection */}
                <div className={styles.formSection}>
                    <h3 className={styles.formSection__title}>
                        Select Services ({serviceIds.length} selected)
                    </h3>
                    <div className={styles.servicesSection}>
                        <div className={styles.servicesSection__actions}>
                            <Button variant="secondary" size="small" onClick={selectAllServices}>
                                Select All
                            </Button>
                            <Button variant="secondary" size="small" onClick={deselectAllServices}>
                                Deselect All
                            </Button>
                        </div>
                        <div className={styles.servicesTable}>
                            {services.map(service => (
                                <div key={service.id} className={styles.servicesTable__row}>
                                    <input
                                        type="checkbox"
                                        checked={serviceIds.includes(service.id)}
                                        onChange={() => toggleService(service.id)}
                                    />
                                    <div className={styles.servicesTable__content}>
                                        <span className={styles.servicesTable__name}>{service.name}</span>
                                        <span className={styles.servicesTable__price}>{service.price} USD</span>
                                        <span className={styles.servicesTable__duration}>
                                            {formatDurationMinutes(service.durationMinutes)}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                
                {/* Validity Period */}
                <div className={styles.formSection}>
                    <h3 className={styles.formSection__title}>Validity Period</h3>
                    <div className={styles.formRow}>
                        <div className={styles.formColumn}>
                            <label className={styles.label}>Start Date</label>
                            <input
                                type="date"
                                className={styles.formPage__input}
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                            />
                        </div>
                        <div className={styles.formColumn}>
                            <label className={styles.label}>End Date</label>
                            <input
                                type="date"
                                className={styles.formPage__input}
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                min={startDate}
                            />
                        </div>
                    </div>
                </div>
                
                {/* Delete Button */}
                {!isNew && (
                    <Button 
                        variant="danger" 
                        onClick={() => setShowDeleteModal(true)}
                        style={{ width: '100%' }}
                    >
                        Delete Discount
                    </Button>
                )}
            </div>
            
            <DeleteConfirmationModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
                onConfirm={handleDelete}
            />
        </div>
    );
};

export default DiscountFormPage;