import React, { useState, useMemo } from 'react';
import styles from './BookingDetailsModal.module.css';
import { deleteBooking } from '../../../api/bookingApi';
import Button from '../../common/Button/Button';
import RescheduleModal from './RescheduleModal';
import {
    type Booking,
    type Holiday,
    type DaySchedule,
    BookingStatus,
} from '../../types';
import { LocationTime } from '../../../utils/locationTime';
import { formatPhoneForDisplay } from '../../../utils/phoneDisplay';
import { formatDurationMinutes } from '../../../utils/durationFormat';

const allowedStatusTransitions: Record<BookingStatus, BookingStatus[]> = {
    [BookingStatus.Pending]: [BookingStatus.Confirmed, BookingStatus.Cancelled],
    [BookingStatus.Confirmed]: [BookingStatus.Completed, BookingStatus.Cancelled, BookingStatus.NoShow],
    [BookingStatus.Completed]: [],
    [BookingStatus.Cancelled]: [BookingStatus.Confirmed],
    [BookingStatus.NoShow]: []
};

const canRescheduleBooking = (status: BookingStatus): boolean => {
    return status === BookingStatus.Pending || status === BookingStatus.Confirmed;
};

const canEditBooking = (status: BookingStatus): boolean => {
    return status === BookingStatus.Pending || status === BookingStatus.Confirmed;
};

interface BookingDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  onEdit: () => void;
  onStatusUpdate: (status: string) => void;
  onBookingUpdated?: (updatedBooking: Booking) => void;
  onBookingDeleted?: (deletedBookingId: string) => void;
  locationTime?: LocationTime;
  holidays?: Holiday[];
  schedule?: DaySchedule[];
}

const formatPhoneNumber = (phoneNumber: string): string => formatPhoneForDisplay(phoneNumber);

const formatPrice = (price: number): string => {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }).format(price);
};

const formatDateTime = (date: Date): string => {
    return new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour12: true
    }).format(date);
};

const formatTime = (date: Date): string => {
    return new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
    }).format(date);
};

const calculateTotalDuration = (services: any[] = []): number => {
    if (!services || services.length === 0) {
        return 0;
    }
    
    return services.reduce((sum, service) => {
        let duration = 0;
        
        if (service.durationMinutes !== undefined && service.durationMinutes !== null) {
            duration = Number(service.durationMinutes);
        } else if (service.duration !== undefined && service.duration !== null) {
            duration = Number(service.duration);
        } else if (service.service?.durationMinutes !== undefined) {
            duration = Number(service.service.durationMinutes);
        } else if (service.service?.duration !== undefined) {
            duration = Number(service.service.duration);
        }
        
        return sum + (isNaN(duration) ? 0 : duration);
    }, 0);
};

const BookingDetailsModal: React.FC<BookingDetailsModalProps> = ({
    isOpen,
    onClose,
    booking,
    onEdit,
    onStatusUpdate,
    onBookingUpdated,
    onBookingDeleted,
    locationTime,
    holidays = [],
    schedule = [],
}) => {
    const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
    
    const allowedStatuses = useMemo(() => {
        return allowedStatusTransitions[booking.status as BookingStatus] || [];
    }, [booking.status]);

    const canReschedule = useMemo(() => {
        return canRescheduleBooking(booking.status as BookingStatus);
    }, [booking.status]);

    const canEdit = useMemo(() => {
        return canEditBooking(booking.status as BookingStatus);
    }, [booking.status]);

    const totalServicesDuration = useMemo(() => {
        return calculateTotalDuration(booking.services || []);
    }, [booking.services]);

    const totalDurationWithBuffer = useMemo(() => {
        return totalServicesDuration + 10;
    }, [totalServicesDuration]);

    const canDeleteBooking = useMemo(() => {
        return booking.status !== BookingStatus.Completed;
    }, [booking.status]);

    const showStatusButtons = useMemo(() => {
        return booking.status !== BookingStatus.Completed &&
               booking.status !== BookingStatus.NoShow;
    }, [booking.status]);

    const handleDelete = async () => {
        if (!window.confirm('Are you sure you want to delete this booking? This action cannot be undone.')) {
            return;
        }

        try {
            await deleteBooking(booking.id);

            if (onBookingDeleted) {
                onBookingDeleted(booking.id);
            }

            onClose();
        } catch (error) {
            console.error('Failed to delete booking:', error);
            alert('Failed to delete booking. Please try again.');
        }
    };

    const handleReschedule = async (updatedBooking: Booking) => {
        try {
            if (onBookingUpdated) {
                onBookingUpdated(updatedBooking);
            }

            setIsRescheduleModalOpen(false);
            onClose();
        } catch (error) {
            console.error('Failed to reschedule booking:', error);
            throw error;
        }
    };

    const getStatusButtonConfig = (status: BookingStatus) => {
        const configs: Record<BookingStatus, { text: string; variant: 'primary' | 'secondary' | 'danger' }> = {
            [BookingStatus.Pending]: { text: 'Mark as Pending', variant: 'secondary' },
            [BookingStatus.Confirmed]: { text: 'Confirm', variant: 'primary' },
            [BookingStatus.Completed]: { text: 'Complete', variant: 'primary' },
            [BookingStatus.Cancelled]: { text: 'Cancel', variant: 'danger' },
            [BookingStatus.NoShow]: { text: 'No Show', variant: 'secondary' }
        };
        return configs[status];
    };

    const getStatusBadgeClass = (status: BookingStatus) => {
        switch(status) {
            case BookingStatus.Pending:
                return styles['modal__statusBadge--pending'];
            case BookingStatus.Confirmed:
                return styles['modal__statusBadge--confirmed'];
            case BookingStatus.Completed:
                return styles['modal__statusBadge--completed'];
            case BookingStatus.Cancelled:
                return styles['modal__statusBadge--cancelled'];
            case BookingStatus.NoShow:
                return styles['modal__statusBadge--noshow'];
            default:
                return '';
        }
    };

    if (!isOpen) return null;

    const startTime = new Date(booking.startTime);
    const endTime = new Date(booking.endTime);
    const displayDate = formatDateTime(startTime);
    const displayTimeRange = `${formatTime(startTime)} - ${formatTime(endTime)}`;

    return (
        <>
            <div className={styles.modal} onClick={onClose}>
                <div className={styles.modal__content} onClick={e => e.stopPropagation()}>
                    <div className={styles.modal__scrollContent}>
                        <div className={styles.modal__headerWrapper}>
                            <div className={styles.modal__headerLeft}>
                                <h2 className={styles.modal__header}>
                                    Booking Details
                                    {booking.promoCode && (
                                        <span className={styles.modal__promoBadge}>Promo: {booking.promoCode}</span>
                                    )}
                                    {totalServicesDuration === 0 && (
                                        <span className={styles.modal__warningBadge}>⚠️ No duration</span>
                                    )}
                                </h2>
                                <span className={`${styles.modal__statusBadge} ${getStatusBadgeClass(booking.status as BookingStatus)}`}>
                                    {booking.status}
                                </span>
                            </div>
                            <button 
                                className={styles.modal__close} 
                                onClick={onClose}
                                aria-label="Close"
                            >
                                &times;
                            </button>
                        </div>
                        
                        <div className={styles.modal__statusMessages}>
                            {booking.status === BookingStatus.Completed && (
                                <div className={styles.modal__statusMessage}>
                                    <span className={styles.modal__statusIcon}>✅</span>
                                    This booking is completed and cannot be modified
                                </div>
                            )}
                            
                            {booking.status === BookingStatus.NoShow && (
                                <div className={styles.modal__statusMessage}>
                                    <span className={styles.modal__statusIcon}>⚠️</span>
                                    This is a No Show booking - read only
                                </div>
                            )}
                            
                            {booking.status === BookingStatus.Cancelled && (
                                <div className={styles.modal__statusMessage}>
                                    <span className={styles.modal__statusIcon}>❌</span>
                                    This booking is cancelled
                                </div>
                            )}
                            
                            {!canReschedule && booking.status !== BookingStatus.Completed && 
                            booking.status !== BookingStatus.NoShow && booking.status !== BookingStatus.Cancelled && (
                                <div className={styles.modal__statusMessage}>
                                    <span className={styles.modal__statusIcon}>⚠️</span>
                                    Cannot be rescheduled
                                </div>
                            )}
                        </div>
                        
                        <div className={styles.modal__bookingInfo}>
                            <h3 className={styles.modal__subHeader}>Booking details</h3>
                            
                            <div className={styles.modal__infoRow}>
                                <span className={styles.modal__infoLabel}>Client</span>
                                <span className={styles.modal__infoValue}>{booking.customerName || 'Not specified'}</span>
                            </div>
                            
                            {booking.customerPhone && (
                                <div className={styles.modal__infoRow}>
                                    <span className={styles.modal__infoLabel}>Phone</span>
                                    <a 
                                        href={`tel:${booking.customerPhone}`} 
                                        className={styles.modal__infoLink}
                                    >
                                        {formatPhoneNumber(booking.customerPhone)}
                                    </a>
                                </div>
                            )}
                            
                            <div className={styles.modal__infoRow}>
                                <span className={styles.modal__infoLabel}>Date</span>
                                <span className={styles.modal__infoValue}>{displayDate}</span>
                            </div>
                            
                            <div className={styles.modal__infoRow}>
                                <span className={styles.modal__infoLabel}>Time</span>
                                <span className={styles.modal__infoValue}>{displayTimeRange}</span>
                            </div>
                            
                            <div className={styles.modal__infoRow}>
                                <span className={styles.modal__infoLabel}>Barber</span>
                                <span className={styles.modal__infoValue}>{booking.master?.name || 'Not specified'}</span>
                            </div>
                            
                            {booking.services && booking.services.length > 0 && (
                                <div className={styles.modal__servicesDetails}>
                                    <strong>Services breakdown:</strong>
                                    {booking.services.map((service, index) => (
                                        <div key={service.id} className={styles.modal__serviceDetail}>
                                            <span>{index + 1}. {service.name}</span>
                                            <span>{formatDurationMinutes(service.durationMinutes || 0)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        
                            <div className={styles.modal__infoRow}>
                                <span className={styles.modal__infoLabel}>Total duration</span>
                                <span className={`${styles.modal__infoValue} ${styles.totalDuration}`}>
                                    {formatDurationMinutes(totalDurationWithBuffer)}
                                </span>
                            </div>
                            <div className={styles.modal__durationNote}>
  <span className={styles.modal__durationNoteText}>
    Includes buffer time
  </span>
</div>
                            <div className={styles.modal__infoRow}>
                                <span className={styles.modal__infoLabel}>Total price</span>
                                <span className={`${styles.modal__infoValue} ${styles.totalPrice}`}>
                                    {formatPrice(booking.totalPrice)}
                                </span>
                            </div>
                        </div>
                        
                        <div className={styles.modal__actions}>
                            {showStatusButtons && allowedStatuses.length > 0 && (
                                <div className={styles.modal__actionsGroup}>
                                    {allowedStatuses.map((status) => {
                                        const config = getStatusButtonConfig(status);
                                        if (config.variant === 'primary') {
                                            return (
                                                <Button
                                                    key={status}
                                                    variant="primary"
                                                    onClick={() => onStatusUpdate(status)}
                                                    className={styles.modal__actionButton}
                                                >
                                                    {config.text}
                                                </Button>
                                            );
                                        }
                                        if (config.variant === 'danger') {
                                            return (
                                                <Button
                                                    key={status}
                                                    variant="danger"
                                                    onClick={() => onStatusUpdate(status)}
                                                    className={styles.modal__actionButton}
                                                >
                                                    {config.text}
                                                </Button>
                                            );
                                        }
                                        if (status === BookingStatus.NoShow) {
                                            return (
                                                <Button
                                                    key={status}
                                                    variant="secondary"
                                                    onClick={() => onStatusUpdate(status)}
                                                    className={`${styles.modal__actionButton} ${styles.modal__buttonNoShow}`}
                                                >
                                                    {config.text}
                                                </Button>
                                            );
                                        }
                                        return (
                                            <Button
                                                key={status}
                                                variant="secondary"
                                                onClick={() => onStatusUpdate(status)}
                                                className={styles.modal__actionButton}
                                            >
                                                {config.text}
                                            </Button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className={styles.modal__actionsRow}>
                                {canReschedule && (
                                    <Button 
                                        variant="secondary" 
                                        onClick={() => setIsRescheduleModalOpen(true)}
                                        className={styles.modal__actionButton}
                                    >
                                        Reschedule
                                    </Button>
                                )}
                                
                                {canEdit && (
                                    <Button 
                                        variant="secondary" 
                                        onClick={onEdit}
                                        className={styles.modal__actionButton}
                                    >
                                        Edit
                                    </Button>
                                )}

                                {canDeleteBooking && (
                                    <Button 
                                        variant="danger" 
                                        onClick={handleDelete}
                                        className={styles.modal__actionButton}
                                    >
                                        Delete
                                    </Button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <RescheduleModal
                isOpen={isRescheduleModalOpen}
                onClose={() => setIsRescheduleModalOpen(false)}
                booking={booking}
                onSave={handleReschedule}
                onBookingUpdated={onBookingUpdated}
                locationTime={locationTime}
                holidays={holidays}
                schedule={schedule}
            />
        </>
    );
};

export default BookingDetailsModal;