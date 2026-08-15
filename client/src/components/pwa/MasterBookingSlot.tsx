import React, { useState } from 'react';
import styles from './MasterBookingSlot.module.css';
import { BookingStatus, type Booking, getBookingStatusColor } from '../types';
interface MasterBookingSlotProps {
  booking: Booking;
  onClick: (booking: Booking) => void;
  top: string;
  height: string;
  searchQuery: string;
  isMasterView?: boolean;
}
const MasterBookingSlot: React.FC<MasterBookingSlotProps> = ({
  booking,
  onClick,
  top,
  height,
  searchQuery}) => {
  const [isHovered, setIsHovered] = useState(false);
  const getServiceName = () => {
    if (!booking.bookingServices || booking.bookingServices.length === 0) {
      return 'Service';
    }
    return booking.bookingServices[0].serviceName || 'Service';
  };
  const statusColor = getBookingStatusColor(booking.status as BookingStatus);
  const customerName = booking.customerName || 'Not specified';
  const serviceName = getServiceName();
  const isHighlighted = searchQuery &&
    customerName.toLowerCase().includes(searchQuery.toLowerCase());
  return (
    <div
      className={`${styles.masterBookingSlot} ${isHovered ? styles.masterBookingSlot_hovered : ''} ${isHighlighted ? styles.masterBookingSlot_highlighted : ''}`}
      style={{
        top,
        height,
        borderLeftColor: statusColor,
        backgroundColor: `${statusColor}15`
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick(booking);
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={styles.masterBookingSlot__content}>
        <div className={styles.masterBookingSlot__clientName}>
          {customerName}
        </div>
        <div className={styles.masterBookingSlot__serviceName}>
          {serviceName}
        </div>
      </div>
    </div>
  );
};
export default MasterBookingSlot;