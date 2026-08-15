import React, { useState } from 'react';
import styles from './BookingSlot.module.css';
import { type Booking, getBookingStatusColor, BookingStatus } from '../../types';

interface BookingSlotProps {
  booking: Booking;
  onClick: (booking: Booking) => void;
  top: string;
  height: string;
  formattedTime?: string;
}

const BookingSlot: React.FC<BookingSlotProps> = ({ booking, onClick, top, height, formattedTime }) => {
  const [isHovered, setIsHovered] = useState(false);

  const color = getBookingStatusColor(booking.status as BookingStatus);

  const handleMouseEnter = () => setIsHovered(true);
  const handleMouseLeave = () => setIsHovered(false);

  const statusKey = booking.status.toLowerCase();
  const statusModifier = styles[`bookingSlot_status_${statusKey}`];

  const displayTime = formattedTime ?? (() => {
    const start = new Date(booking.startTime);
    return `${start.getHours()}:${String(start.getMinutes()).padStart(2, '0')}`;
  })();

  const heightPx = parseInt(height, 10);
  const isCompact = heightPx > 0 && heightPx < 44;

  return (
    <div
      className={`${styles.bookingSlot} ${statusModifier ?? ''} ${isHovered ? styles.bookingSlot_hovered : ''} ${isCompact ? styles.bookingSlot_compact : ''}`}
      style={{ top, height, borderColor: color }}
      title={`${booking.customerName} · ${displayTime}`}
      onClick={() => onClick(booking)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className={styles.bookingSlot__content}>
        <div className={styles.bookingSlot__clientName}>{booking.customerName}</div>
        {!isCompact && (
          <div className={styles.bookingSlot__time}>{displayTime}</div>
        )}
      </div>
    </div>
  );
};

export default BookingSlot;