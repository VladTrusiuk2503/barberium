import type { Booking } from '../components/types';
import { durationFromTimeRange } from './durationFormat';

export const transformBackendBooking = (item: any): Booking => ({
  id: item.id,
  locationId: item.locationId ? String(item.locationId) : '',
  startTime: item.startTime,
  endTime: item.endTime,
  masterId: item.masterId,
  master: item.master || null,
  clientId: item.clientId,
  client: item.client || null,
  customerName: item.customerName || item.client?.fullName || '',
  customerEmail: item.customerEmail || item.client?.email || '',
  customerPhone: item.customerPhone || item.client?.phoneNumber || '',
  totalPrice: item.totalPrice,
  status: item.status,
  bookingServices: item.bookingServices || [],
  services: item.bookingServices?.map((bs: any) => ({
    id: bs.serviceId,
    name: bs.serviceName,
    price: bs.price,
    durationMinutes: bs.durationMinutes || 0,
  })) || [],
  promoCode: item.promoCode,
  notes: item.notes,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

export const calculatePrepayment = (
  totalPrice: number,
  percentage?: number
): { prepaymentAmount: number; remainingAmount: number } => {
  const prepaymentPercentage = percentage || 20;
  const prepaymentAmount = Math.round(totalPrice * prepaymentPercentage / 100);
  return { prepaymentAmount, remainingAmount: totalPrice - prepaymentAmount };
};

export const formatBookingForDisplay = (booking: Booking) => ({
  ...booking,
  formattedDate: new Date(booking.startTime).toLocaleDateString('en-US'),
  formattedTime: new Date(booking.startTime).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }),
  duration: durationFromTimeRange(booking.startTime, booking.endTime),
});
