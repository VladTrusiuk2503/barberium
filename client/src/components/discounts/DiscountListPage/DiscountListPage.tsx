import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './DiscountListPage.module.css';
import { IoAdd, IoCheckmarkOutline, IoCopyOutline } from 'react-icons/io5';
import { FaPlus } from 'react-icons/fa';
import Header from '../../common/Header/Header';
import Button from '../../common/Button/Button';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import { TableListSkeleton } from '../../common/Skeleton';
import { type Discount, DiscountType } from '../../types';
import { fetchDiscounts } from '../../../api/discountApi';
import { useAsyncList } from '../../../hooks/useAsyncList';

const tabMapping = [
    { label: 'Discounts', type: DiscountType.GeneralDiscount },
    { label: 'Promocodes', type: DiscountType.PromoCode }
];

const DiscountListPage: React.FC = () => {
    const [activeTab, setActiveTab] = useState<DiscountType>(DiscountType.GeneralDiscount);
    const [copiedPromoId, setCopiedPromoId] = useState<number | null>(null);
    const navigate = useNavigate();

    const loadDiscounts = useCallback(
        () => fetchDiscounts(activeTab),
        [activeTab]
    );

    const {
        data: discounts,
        isLoading,
        showLoadError,
        isEmpty,
        loadError,
        retry,
    } = useAsyncList(loadDiscounts, [loadDiscounts]);

    const handleAddDiscountClick = () => {
        navigate(`/discounts/new?type=${activeTab}`);
    };

    const handleDiscountClick = (discountId: number) => {
        navigate(`/discounts/edit/${discountId}`);
    };

    const handleCopyPromoCode = async (
        event: React.MouseEvent,
        discount: Discount
    ) => {
        event.stopPropagation();

        const promoCode = discount.promoCode || discount.name;
        if (!promoCode) {
            return;
        }

        try {
            await navigator.clipboard.writeText(promoCode);
            setCopiedPromoId(discount.id);
            setTimeout(() => setCopiedPromoId(null), 2000);
        } catch {
            alert('Failed to copy promo code');
        }
    };

    const getTermDisplay = (discount: Discount) => {
        if (discount.startDate && discount.endDate) {
            const start = new Date(discount.startDate).toLocaleDateString('en-US');
            const end = new Date(discount.endDate).toLocaleDateString('en-US');
            return `${start} - ${end}`;
        }
        return 'Unlimited';
    };

    const getTabTitle = (type: DiscountType): string => {
        switch(type) {
            case DiscountType.GeneralDiscount:
                return 'Discounts';
            case DiscountType.PromoCode:
                return 'Promocodes';
            default:
                return 'Discounts';
        }
    };

    const desktopAddButton = (
        <Button onClick={handleAddDiscountClick} size="small">
            <IoAdd style={{ marginRight: '4px' }} />Add discount
        </Button>
    );

    if (isLoading) {
        return (
            <div className={styles.discountsPage}>
                <Header title="Discounts" desktopAction={desktopAddButton} />
                <div className={styles.discountsPage__tabs}>
                    {tabMapping.map(tab => (
                        <button
                            key={tab.label}
                            className={`${styles.discountsPage__tabButton} ${activeTab === tab.type ? styles.discountsPage__tabButton_active : ''}`}
                            onClick={() => setActiveTab(tab.type)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <div className={styles.discountsPage__listContainer}>
                    <TableListSkeleton rows={5} columns={4} />
                </div>
            </div>
        );
    }

    if (showLoadError) {
        return (
            <div className={styles.discountsPage}>
                <Header title="Discounts" desktopAction={desktopAddButton} />
                <div className={styles.discountsPage__tabs}>
                    {tabMapping.map(tab => (
                        <button
                            key={tab.label}
                            className={`${styles.discountsPage__tabButton} ${activeTab === tab.type ? styles.discountsPage__tabButton_active : ''}`}
                            onClick={() => setActiveTab(tab.type)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <div className={styles.discountsPage__listContainer}>
                    <DataLoadError error={loadError} onRetry={retry} />
                </div>
            </div>
        );
    }

    return (
        <div className={styles.discountsPage}>
            <Header
                title="Discounts"
                desktopAction={desktopAddButton}
            />
            
            <div className={styles.discountsPage__tabs}>
                {tabMapping.map(tab => (
                    <button
                        key={tab.label}
                        className={`${styles.discountsPage__tabButton} ${activeTab === tab.type ? styles.discountsPage__tabButton_active : ''}`}
                        onClick={() => setActiveTab(tab.type)}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className={styles.discountsPage__listContainer}>
                {/* Empty state - no discounts */}
                {isEmpty ? (
                    <div className={styles.discountsPage__emptyState}>
                        <div className={styles.discountsPage__emptyStateContent}>
                            <img
                                src="/empty-states/empty-no-discounts.png"
                                alt=""
                                className={styles.discountsPage__emptyStateIcon}
                            />
                            <p className={styles.discountsPage__emptyStateText}>
                                No {getTabTitle(activeTab).toLowerCase()} found
                            </p>
                            <Button 
                                onClick={handleAddDiscountClick} 
                                size="medium"
                                className={styles.discountsPage__emptyStateButton}
                            >
                                <IoAdd /> Add first {getTabTitle(activeTab).toLowerCase()}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Desktop Table View */}
                        <div className={styles.discountsPage__table}>
                            <div className={styles.discountsPage__tableHeader}>
                                <div className={styles.discountsPage__tableCell_name}>Name</div>
                                <div className={styles.discountsPage__tableCell}>Validity Period</div>
                                <div className={styles.discountsPage__tableCell_actions}></div>
                            </div>
                            
                            {discounts.map(discount => (
                                <div
                                    key={discount.id}
                                    className={styles.discountsPage__tableRow}
                                    onClick={() => handleDiscountClick(discount.id)}
                                >
                                    <div className={styles.discountsPage__tableCell_name}>
                                        <span>{discount.name}</span>
                                        {activeTab === DiscountType.PromoCode && (
                                            <button
                                                type="button"
                                                className={`${styles.discountsPage__copyButton} ${copiedPromoId === discount.id ? styles.discountsPage__copyButton_copied : ''}`}
                                                onClick={(event) => handleCopyPromoCode(event, discount)}
                                                aria-label="Copy promo code"
                                                title="Copy promo code"
                                            >
                                                {copiedPromoId === discount.id ? (
                                                    <IoCheckmarkOutline />
                                                ) : (
                                                    <IoCopyOutline />
                                                )}
                                            </button>
                                        )}
                                    </div>
                                    <div className={styles.discountsPage__tableCell}>{getTermDisplay(discount)}</div>
                                    <div className={styles.discountsPage__tableCell_actions}>
                                        <span className={styles.discountsPage__arrowIcon}>&gt;</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Mobile List View */}
                        <div className={styles.discountsPage__mobileList}>
                            {discounts.map(discount => (
                                <div
                                    key={discount.id}
                                    className={styles.discountsPage__mobileItem}
                                    onClick={() => handleDiscountClick(discount.id)}
                                >
                                    <div className={styles.discountsPage__mobileDetails}>
                                        <div className={styles.discountsPage__mobileName}>
                                            <span className={styles.discountsPage__nameText}>
                                                {discount.name}
                                            </span>
                                            {activeTab === DiscountType.PromoCode && (
                                                <button
                                                    type="button"
                                                    className={`${styles.discountsPage__copyButton} ${copiedPromoId === discount.id ? styles.discountsPage__copyButton_copied : ''}`}
                                                    onClick={(event) => handleCopyPromoCode(event, discount)}
                                                    aria-label="Copy promo code"
                                                    title="Copy promo code"
                                                >
                                                    {copiedPromoId === discount.id ? (
                                                        <IoCheckmarkOutline />
                                                    ) : (
                                                        <IoCopyOutline />
                                                    )}
                                                </button>
                                            )}
                                        </div>
                                        <div className={styles.discountsPage__mobileTerm}>{getTermDisplay(discount)}</div>
                                    </div>
                                    
                                    <div className={styles.discountsPage__mobileStats}>
                                        <div className={styles.discountsPage__mobileArrow}>&gt;</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Floating button - only visible on mobile */}
            <div className={styles.discountsPage__floatingButton}>
                <Button variant="floating" onClick={handleAddDiscountClick}>
                    <FaPlus />
                </Button>
            </div>
        </div>
    );
};

export default DiscountListPage;