import {
  type Discount,
  type DiscountDetails,
  type PromotionDetails,
  DiscountType,
  type DiscountCreateUpdatePayload,
} from '../components/types';
import { api } from './interceptor';
import { handleResponse, throwApiError } from './errorHandler';

const BASE_URL = '/api/discounts';

const convertTypeToNumber = (type: string | number): DiscountType => {
  if (typeof type === 'number') return type as DiscountType;
  switch (type) {
    case 'GeneralDiscount': return DiscountType.GeneralDiscount;
    case 'PromoCode': return DiscountType.PromoCode;
    default: return DiscountType.PromoCode;
  }
};

type DiscountApiResponse = {
  id: number;
  name: string;
  type: string | number;
  promoCode?: string;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  locationId: string;
  location?: Discount['location'];
  promotionDetails?: Omit<PromotionDetails, 'type'> & { type: string | number };
};

const normalizeDiscount = (data: DiscountApiResponse): Discount => ({
  id: data.id,
  name: data.name,
  type: convertTypeToNumber(data.type),
  promoCode: data.promoCode,
  startDate: data.startDate,
  endDate: data.endDate,
  isActive: data.isActive,
  locationId: data.locationId,
  location: data.location,
  promotionDetails: data.promotionDetails
    ? {
        ...data.promotionDetails,
        type: convertTypeToNumber(data.promotionDetails.type),
      }
    : undefined,
});

export const fetchDiscounts = async (type: DiscountType | null): Promise<Discount[]> => {
  const url = type !== null ? `${BASE_URL}?type=${type}` : BASE_URL;
  const response = await api.fetchWithAuth(url);
  const data = await handleResponse<DiscountApiResponse[]>(response);
  return data.map(normalizeDiscount);
};

export const fetchDiscountDetails = async (id: number): Promise<DiscountDetails> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error('No access to this discount');
    }
    if (response.status === 404) {
      throw new Error('Discount not found');
    }
    await throwApiError(response, 'Failed to load discount details');
  }
  const data = await response.json();
  return {
    id: data.id,
    name: data.name,
    type: convertTypeToNumber(data.type),
    promoCode: data.promoCode,
    startDate: data.startDate,
    endDate: data.endDate,
    isActive: data.isActive,
    locationId: data.locationId,
    value: data.value,
    valueType: data.valueType,
    promotionDetails: data.promotionDetails
      ? { ...data.promotionDetails, type: convertTypeToNumber(data.promotionDetails.type) }
      : undefined,
  };
};

export const createDiscount = async (payload: DiscountCreateUpdatePayload): Promise<Discount> => {
  const response = await api.fetchWithAuth(BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    await throwApiError(response, 'Failed to create discount');
  }
  return response.json();
};

export const updateDiscount = async (id: number, payload: DiscountCreateUpdatePayload): Promise<Discount> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    if (response.status === 403) throw new Error('No access to this discount');
    await throwApiError(response, 'Failed to update discount');
  }
  return response.json();
};

export const deleteDiscount = async (id: number): Promise<void> => {
  const response = await api.fetchWithAuth(`${BASE_URL}/${id}`, { method: 'DELETE' });
  if (!response.ok) {
    if (response.status === 403) throw new Error('No access to this discount');
    await throwApiError(response, 'Failed to delete discount');
  }
};

export const fetchActiveDiscounts = async (type?: DiscountType): Promise<Discount[]> => {
  const url = type !== undefined ? `${BASE_URL}/active?type=${type}` : `${BASE_URL}/active`;
  const response = await api.fetchWithAuth(url);
  const data = await handleResponse<DiscountApiResponse[]>(response);
  return data.map(normalizeDiscount);
};
