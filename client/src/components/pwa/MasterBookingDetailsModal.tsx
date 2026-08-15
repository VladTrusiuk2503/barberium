import { useEffect, useMemo, useState } from 'react';
import styles from './MasterBookingDetailsModal.module.css';
import { BookingStatus, type Booking } from '../types';
import { formatDateTime, formatPhoneNumber, formatTime } from '../schedule/shared/bookingFormatters';
import { updateMasterBookingStatus } from '../../api/masterAuthApi';

const allowedStatusTransitions: Record<BookingStatus, BookingStatus[]> = {
  [BookingStatus.Pending]: [BookingStatus.Confirmed, BookingStatus.Cancelled],
  [BookingStatus.Confirmed]: [BookingStatus.Completed, BookingStatus.Cancelled, BookingStatus.NoShow],
  [BookingStatus.Completed]: [],
  [BookingStatus.Cancelled]: [BookingStatus.Confirmed],
  [BookingStatus.NoShow]: [BookingStatus.Cancelled],
};

const statusButtonLabels: Record<BookingStatus, string> = {
  [BookingStatus.Pending]: 'Pending',
  [BookingStatus.Confirmed]: 'Confirm',
  [BookingStatus.Completed]: 'Complete',
  [BookingStatus.Cancelled]: 'Cancel',
  [BookingStatus.NoShow]: 'No Show',
};

interface MasterBookingDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  booking: Booking;
  onBookingUpdated?: (booking: Booking) => void;
}

const MasterBookingDetailsModal: React.FC<MasterBookingDetailsModalProps> = ({
  isOpen,
  onClose,
  booking,
  onBookingUpdated,
}) => {
  const [current, setCurrent] = useState(booking);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCurrent(booking);
    setError(null);
  }, [booking]);

  const allowedStatuses = useMemo(
    () => allowedStatusTransitions[current.status as BookingStatus] || [],
    [current.status]
  );

  if (!isOpen) return null;

  const getStatusText = (status: BookingStatus): string => {
    const statusMap: Record<BookingStatus, string> = {
      [BookingStatus.Pending]: 'Pending',
      [BookingStatus.Confirmed]: 'Confirmed',
      [BookingStatus.Completed]: 'Completed',
      [BookingStatus.Cancelled]: 'Cancelled',
      [BookingStatus.NoShow]: 'No Show',
    };
    return statusMap[status] || status;
  };

  const customerName = current.customerName || current.client?.fullName || 'Not specified';
  const customerPhone = current.customerPhone || current.client?.phoneNumber || '';
  const services = current.bookingServices || [];

  const startTime = new Date(current.startTime);
  const endTime = new Date(current.endTime);
  const displayDate = formatDateTime(startTime);
  const displayTimeRange = `${formatTime(startTime)} - ${formatTime(endTime)}`;

  const getStatusBadgeClass = (status: BookingStatus) => {
    switch (status) {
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

  const handleStatusUpdate = async (status: BookingStatus) => {
    if (isUpdating) return;
    if (status === BookingStatus.Cancelled && !window.confirm('Cancel this booking?')) return;
    if (status === BookingStatus.NoShow && !window.confirm('Mark as No Show?')) return;

    setIsUpdating(true);
    setError(null);
    try {
      const updated = await updateMasterBookingStatus(current.id, status);
      setCurrent(updated);
      onBookingUpdated?.(updated);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(30);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className={styles.modal} onClick={onClose}>
      <div className={styles.modal__content} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modal__scrollContent}>
          <div className={styles.modal__headerWrapper}>
            <div className={styles.modal__headerLeft}>
              <h2 className={styles.modal__header}>
                Booking Details
                {current.promoCode && (
                  <span className={styles.modal__promoBadge}>Promo: {current.promoCode}</span>
                )}
              </h2>
              <span className={`${styles.modal__statusBadge} ${getStatusBadgeClass(current.status)}`}>
                {getStatusText(current.status)}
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
            {current.status === BookingStatus.Completed && (
              <div className={styles.modal__statusMessage}>
                <span className={styles.modal__statusIcon}>✅</span>
                This booking is completed
              </div>
            )}
            {current.status === BookingStatus.NoShow && (
              <div className={styles.modal__statusMessage}>
                <span className={styles.modal__statusIcon}>⚠️</span>
                Marked as No Show
              </div>
            )}
            {current.status === BookingStatus.Cancelled && (
              <div className={styles.modal__statusMessage}>
                <span className={styles.modal__statusIcon}>❌</span>
                This booking is cancelled
              </div>
            )}
          </div>

          <div className={styles.modal__bookingInfo}>
            <div className={styles.modal__infoRow}>
              <span className={styles.modal__infoLabel}>Client</span>
              <span className={styles.modal__infoValue}>{customerName}</span>
            </div>

            {customerPhone && (
              <div className={styles.modal__infoRow}>
                <span className={styles.modal__infoLabel}>Phone</span>
                <span className={styles.modal__infoActions}>
                  <a href={`tel:${customerPhone}`} className={styles.modal__infoLink}>
                    {formatPhoneNumber(customerPhone)}
                  </a>
                  <a
                    href={`sms:${customerPhone}`}
                    className={styles.modal__quickAction}
                  >
                    SMS
                  </a>
                  <a
                    href={`https://wa.me/${customerPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.modal__quickAction}
                  >
                    WhatsApp
                  </a>
                </span>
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

            {services.length > 0 && (
              <div className={styles.modal__servicesDetails}>
                <strong>Services breakdown:</strong>
                {services.map((bs, index) => (
                  <div key={index} className={styles.modal__serviceDetail}>
                    <span>{index + 1}. {bs.serviceName || 'Service'}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && <p className={styles.modal__error}>{error}</p>}

          {allowedStatuses.length > 0 && (
            <div className={styles.modal__actions}>
              {allowedStatuses.map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={isUpdating}
                  className={`${styles.modal__actionBtn} ${
                    status === BookingStatus.Cancelled || status === BookingStatus.NoShow
                      ? styles.modal__actionBtnDanger
                      : styles.modal__actionBtnPrimary
                  }`}
                  onClick={() => handleStatusUpdate(status)}
                >
                  {isUpdating ? 'Updating…' : statusButtonLabels[status]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MasterBookingDetailsModal;
