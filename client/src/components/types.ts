export type Service = {
  id: number;
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
  isActive: boolean;
  discountLabel?: string;
  masterIds: number[];
  bookingServices?: BookingService[];
  serviceMasters?: ServiceMaster[];
  serviceDiscounts?: ServiceDiscount[];
  discountDisplayLabel?: string;
  locationId: string;
  location?: LocationSettings;
};
export type ServiceDiscount = {
  serviceId: number;
  service: Service | null;
  discountId: number;
  discount: Discount;
  createdAt: string;
};
export type ServiceMaster = {
  serviceId: number;
  masterId: number;
  service?: Service;
  master?: Master;
};
export type BookingService = {
  bookingId: string;
  serviceId: number;
  booking?: Booking;
  service?: Service;
  createdAt: string;
};
export type Master = {
  id: number;
  name: string;
  avatarUrl: string;
  isActive: boolean;
  workSchedule: WorkingDay[];
  masterServicePricings?: MasterServicePricing[];
  serviceMasters?: ServiceMaster[];
  locationId: string;
  location?: LocationSettings;
  qrIdentifier?: string;          
  qrCodeUrl?: string;             
  magicLoginToken?: string | null;        
  magicLoginTokenExpiry?: string | null; 
  refreshToken?: string | null;
  refreshTokenExpiryTime?: string | null;
};
export type MasterCreateModel = {
  name: string;
  avatarUrl?: string;
  isActive?: boolean;
  workSchedule?: WorkingDay[];
  servicePricing?: MasterServicePricing[];
  phoneNumber?: string;
  email?: string;
  locationId: string;
  qrIdentifier?: string;  
};
export type MasterUpdateModel = Partial<MasterCreateModel>;
export type MasterCreateResponse = {
  master: Master;
  correlationId?: string;
  message?: string;
};
export interface MasterLoginPayload {
  login: string;
  password: string;
  locationId?: string;
}
export interface MasterAuthResponse {
  token: string;
  login?: string;
  name: string;
  role: string;
  locationId: string;
  masterId: number;
  avatarUrl?: string;
  email?: string;
  phoneNumber?: string;
  qrIdentifier?: string;
  refreshToken?: string;
}
export interface MasterRegisterData {
  name: string;
  email: string;
  phoneNumber: string;
  login: string;
  password: string;
  locationId: string;
  avatar?: File;
}
export interface QrLoginRequest {
  qrIdentifier: string;
}
export interface QrLoginResponse {
  success: boolean;
  token: string;
  master: {
    id: number;
    name: string;
    avatarUrl?: string;
    locationId: string;
    email?: string;
    phoneNumber?: string;
  };
  magicToken?: string;  
}
export interface MagicLoginRequest {
  magicToken: string;
}
export interface MagicLoginResponse {
  success: boolean;
  token: string;
  master: {
    id: number;
    name: string;
    avatarUrl?: string;
    locationId: string;
    email?: string;
    phoneNumber?: string;
  };
}
export interface MasterAuthState {
  master: Master | null;
  isLoading: boolean;
  isQrAuthenticated: boolean;
  loginMethod: 'credentials' | 'qr' | null;
}
export type MasterListItem = {
  id: number;
  name: string;
  avatarUrl?: string;
  isActive: boolean;
  locationId: string;
  qrCodeUrl?: string;      
  qrIdentifier?: string;    
};
export interface MasterFilters {
  locationId?: string;
  isActive?: boolean;
  searchTerm?: string;
}
export interface MasterStats {
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  totalRevenue: number;
  averageRating?: number;
  popularServices?: Array<{
    serviceId: number;
    serviceName: string;
    count: number;
  }>;
}
export interface MasterProfile {
  id: number;
  name: string;
  email: string;
  phoneNumber: string;
  login: string;
  avatarUrl?: string;
  locationId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}


export interface FinalPriceCalculationRequest {
  masterId: number;
  serviceIds: number[];
  appointmentDateTime: string;
  bookingCreatedAt: string;
  promoCode?: string;
}






export interface ServicePriceBreakdown {
  serviceId: number;
  serviceName: string;
  basePrice: number;
  discountAmount: number;
  promoCodeDiscount: number;
  customPrice?: number;
  finalPrice: number;
}

export type LocationStatus = "Active" | "Inactive" ;
export interface LocationListItem {
  id: string;
  name: string;
  address: string;
  status: LocationStatus;
  isDefault: boolean;
  logoUrl?: string;
}
export type DeletionRequestPayload = {
  locationId: string;
  locationName: string;
  userEmail: string;
  reason?: string;
};
export type DeletionCheckResult = {
  canDelete: boolean;
  hasFutureBookings: boolean;
  hasHistoricalBookings: boolean;
  reason?: string;
};
export type CreateLocationPayload = {
  name: string;
  address: string;
  timeZone?: string;
  bufferTime?: number;
  phone?: string;      // Додано
    email?: string;      // Додано
};
export interface TimeSlot {
  startTime: string;
  endTime: string;
}
export interface DaySchedule {
  id: number;
  day: string;
  isWorking: boolean;
  slots: TimeSlot[];
  locationSettingsId: string;
  locationSettings?: LocationSettings;
}
export interface LocationSettings {
  id: string;
  name: string;
  address: string;
  logoUrl?: string;
  status: LocationStatus;
  ownerId?: string;
  createdAt: string;
  owner?: User;
  userLocations: UserLocation[];
  schedule: DaySchedule[];
  bookings: Booking[];
  timeZone: string; 
  slug?: string; 
  bufferTime: number;
  phone?: string; 
    email?: string;
  googleReviewUrl?: string | null;
  bookingButtonColor?: string | null;
  bookingFont?: string | null;
}
export interface TimeZoneInfo {
  id: string;
  displayName: string;
  currentOffset: string;
}
export interface UpdateTimeZoneRequest {
  timeZone: string;
}
export type UpdatePasswordPayload = {
  currentPassword?: string;
  newPassword: string;
};
export type SimpleLocation = {
  id: string;
  name: string;
  address: string;
  isCurrent: boolean;
  slug?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
};
export type SidebarData = {
  logoUrl?: string;
  bookingSlug?: string;
  bookingButtonColor?: string | null;
  bookingFont?: string | null;
  locations: SimpleLocation[];
};
export type SidebarSection = {
  name: string;
  path: string;
  icon: string;
  bgColor?: string;
   external?: boolean; 
};
export type Holiday = {
  id?: number;
  date: string;
  masterId: number | null;
  reason?: string;
  master?: Master;
  locationId: string;
  location?: LocationSettings;
};
export type UpdateHolidaysPayload = {
  masterId: number | null;
  datesToSetAsHoliday: string[];
  locationId: string;
};
export interface ExportRequest {
  dataType: ExportDataType;
  locationId: string;
  startDate?: string;
  endDate?: string;
}
export type ExportDataType = "clients" | "services" | "masters" | "bookings";

export type ImportTargetFieldKey =
  | "clientName"
  | "clientPhone"
  | "serviceName"
  | "masterName"
  | "bookingDateTime"
  | "status"
  | "totalPrice";

export interface ImportTargetField {
  key: ImportTargetFieldKey;
  label: string;
  required: boolean;
}

export interface ImportRowPreview {
  rowNumber: number;
  clientName: string;
  clientPhone?: string;
  serviceName: string;
  masterName: string;
  bookingDateTime: string;
  status?: string;
  totalPrice?: string;
  isValid: boolean;
  warnings: string[];
  errors: string[];
}

export interface ImportPreviewResponse {
  columns: string[];
  suggestedMapping: Partial<Record<ImportTargetFieldKey, string | null>>;
  targetFields: ImportTargetField[];
  rows: ImportRowPreview[];
  totalRows: number;
  validRows: number;
  previewLimit: number;
}

export interface ImportConfirmResponse {
  importedCount: number;
  skippedCount: number;
  failedRows: ImportRowPreview[];
}
export const TimeType = {
  Hours: "Hours",
  Days: "Days",
} as const;
export type TimeType = (typeof TimeType)[keyof typeof TimeType];
export interface NotificationTimeSetting {
  value: number;
  type: TimeType;
  displayText: string;
}
export interface ClientOptOut {
  id: number;
  clientId: number;
  locationId: string;
  optOutDate: string;
  optInDate?: string;
  isOptedOut: boolean;
}

export interface NotificationSetting {
    id: string;
    title: string;
    description: string;
    isActive: boolean;
    isEmailEnabled: boolean;
    locationId: string;
    emailSubjectTemplate?: string | null;
    emailBodyTemplate?: string | null;
}

export interface EmailTemplateUpdateRequest {
    emailSubjectTemplate?: string | null;
    emailBodyTemplate?: string | null;
}

export interface AllNotificationSettings {
    creation: NotificationSetting;
    cancellation: NotificationSetting;
    reminder: NotificationSetting;
    completion: NotificationSetting;
    locationId: string;
    googleReviewUrl?: string | null;
    locationName?: string | null;
}

// Email opt-out типи
export interface EmailOptOutRequest {
    clientId: number;
    locationId: string;
    optOut: boolean;
}

export interface EmailOptOutStatusResponse {
    clientId: number;
    isOptedOut: boolean;
    optOutDate?: string;
    optInDate?: string;
}

// Допоміжна функція
export const parseTimeType = (type: any): TimeType => {
    if (type === TimeType.Days || type === 'Days' || type === 2) {
        return TimeType.Days;
    }
    return TimeType.Hours;
};
export interface AuthResponse {
  Token: string;
  Username: string;
  Role: string;
}
export interface LoginPayload {
  username: string;
  password: string;
}
export interface RegisterPayload {
  username: string;
  password: string;
  shopName: string;
  address: string;
}
export interface User {
  id: string;
  username: string;
  role: string;
  currency: string;
  userLocations: UserLocation[];
}
export interface UserLocation {
  id: number;
  userId: string;
  locationId: string;
  isDefault: boolean;
  user?: User;
  location?: LocationSettings;
}
export interface CheckoutItem {
  priceId: string;
  quantity: number;
}
export interface RegisterResponse {
  success: boolean;
  message: string;
  user?: {
    id: string;
    username: string;
    shopName?: string;
    address?: string;
    trialEndDate?: string;
    trialDaysLeft?: number;
  };
  location?: {
    id: string;
    name: string;
    address: string;
    logoUrl?: string;
  };
  token?: string;
  refreshToken?: string;
}
export interface RegisterFormData {
  username: string;
  password: string;
  shopName: string;
  address: string;
  timeZone?: string;
  avatar?: File;
}
export const ReportPeriod = {
  Daily: "Daily",
  Weekly: "Weekly",
  Monthly: "Monthly",
  CurrentWeek: "CurrentWeek",
  Yesterday: "Yesterday",
  CurrentMonth: "CurrentMonth",
  Last30Days: "Last30Days",
  Custom: "Custom",
} as const;
export type ReportPeriod = (typeof ReportPeriod)[keyof typeof ReportPeriod];
export const ReportTrend = {
  Neutral: 0,
  Positive: 1,
  Negative: 2,
} as const;
export type ReportTrend = (typeof ReportTrend)[keyof typeof ReportTrend];
export type TrendIndicator = {
  trend: ReportTrend;
  comparisonValue: string;
  comparisonText: string;
};
export type DashboardCard = {
  title: string;
  mainValue: string;
  trend: TrendIndicator;
  secondaryValue?: string;
  secondaryText?: string;
};
export type ReportChartPoint = {
  label: string;
  revenue: number;
  bookings: number;
};
export type ServiceBreakdown = {
  serviceName: string;
  revenue: number;
  percentage: number;
};
export type ReportDashboard = {
  cards: DashboardCard[];
  revenueTrend: ReportChartPoint[];
  serviceBreakdown?: ServiceBreakdown[];
};
export type ClientCreateUpdatePayload = {
  fullName: string;
  phoneNumber: string;
  email?: string; // Додано необов'язкове поле email
};

export type Client = {
  id: number;
  fullName: string;
  phoneNumber: string;
  email?: string; // Додано необов'язкове поле email
  avatarUrl?: string;
  bookingsCount?: number;
  lastBookingDate?: string;
  locationId?: string;
  location?: LocationSettings;
};
export type ClientDetails = Client & {
  bookings: Booking[];
};
export const UI_COLORS = {
  Pending: "#FF9800",
  Confirmed: "#2196F3",
  Completed: "#4CAF50",
  Cancelled: "#F44336",
  NoShow: "#9E9E9E",
  Default: "#FF9800",
};
export const getStatusColor = (status: BookingStatus): string => {
  switch (status) {
    case BookingStatus.Pending:
      return UI_COLORS.Pending;
    case BookingStatus.Confirmed:
      return UI_COLORS.Confirmed;
    case BookingStatus.Completed:
      return UI_COLORS.Completed;
    case BookingStatus.Cancelled:
      return UI_COLORS.Cancelled;
    case BookingStatus.NoShow:
      return UI_COLORS.NoShow;
    default:
      return UI_COLORS.Default;
  }
};
export const getStatusName = (status: BookingStatus): string => {
  switch (status) {
    case BookingStatus.Pending:
      return 'Pending';
    case BookingStatus.Confirmed:
      return 'Confirmed';
    case BookingStatus.Completed:
      return 'Completed';
    case BookingStatus.Cancelled:
      return 'Cancelled';
    case BookingStatus.NoShow:
      return 'No Show';
    default:
      return 'Unknown';
  }
};
export interface PaymentLog {
  id: number;
  eventType: string;
  amount?: number;
  createdAt: string;
  metadata?: any;
}
export interface PaddleConfig {
  environment: 'sandbox' | 'production';
  token: string;
  products: PaddleProduct[];
  subscriptionPriceId?: string;
  locationAddonPriceId?: string;
  /** Paddle discount id (dsc_…) for claim-link lifetime % off. */
  claimDiscountId?: string | null;
  enableTestLocationPurchase?: boolean;
}
export interface PaddleProduct {
  id: string;
  name: string;
  description: string;
  prices: PaddlePrice[];
}
export interface PaddlePrice {
  id: string;
  description: string;
  unitPrice: {
    amount: string;
    currencyCode: string;
  };
  billingCycle: {
    interval: string;
    frequency: number;
  };
  trialPeriod?: {
    interval: string;
    frequency: number;
  };
}
export interface PaddleTransaction {
  id: string;
  status: string;
  invoiceNumber: string;
  total: string;
  currencyCode: string;
  billedAt: string;
  createdAt: string;
}
export interface PaddleEvent {
  name: string;
  data: any;
}
export interface PaddleCheckoutOptions {
  items: Array<{
    priceId: string;
    quantity: number;
  }>;
  customer?: {
    email: string;
  };
  customData?: Record<string, any>;
  settings?: {
    displayMode?: 'overlay' | 'inline' | 'redirect';
    theme?: 'light' | 'dark';
    locale?: string;
    successUrl?: string;
    cancelUrl?: string;
  };
}
export interface SubscriptionStatus {
  status: 'trial' | 'active' | 'expired' | 'cancelled' | 'past_due' | 'paused';
  daysLeft: number;
  trialStartedAt?: string;
  trialEndDate?: string;
  subscribeUrl?: string;
  manageUrl?: string;
  cancelUrl?: string;
  nextPaymentDate?: string;
  paddleStatus?: string;
}
export interface Transaction {
  id: string;
  status: string;
  invoiceNumber: string;
  total: string;
  currencyCode: string;
  billedAt: string;
  createdAt: string;
}

export const DiscountType = {
  GeneralDiscount: 1,
  PromoCode: 2
} as const;
export type DiscountType = (typeof DiscountType)[keyof typeof DiscountType];
export const DiscountValueType = {
  Percentage: 1
} as const;
export type DiscountValueType = (typeof DiscountValueType)[keyof typeof DiscountValueType];
export interface Discount {
  id: number;
  name: string;
  type: DiscountType;
  promoCode?: string;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  locationId: string;
  location?: LocationSettings;
  promotionDetails?: PromotionDetails;
}
export interface PromotionDetails {
  id: number;
  discountId: number;
  type: DiscountType;
  name: string;
  promoCode?: string;
  valueType: DiscountValueType;
  value: number;
  appliesToAllServices: boolean;
  applicableServiceIds: number[];
  startDate?: string;
  endDate?: string;
  locationId: string;
  location?: LocationSettings;
}
export interface DiscountCreateUpdatePayload {
  type: DiscountType;
  name: string;
  isActive?: boolean;
  valueType?: DiscountValueType;
  value?: number;
  promoCode?: string;
  appliesToAllServices?: boolean;
  applicableServiceIds?: number[];
  startDate?: string;
  endDate?: string;
}
export interface DiscountDetails {
  id: number;
  name: string;
  type: DiscountType;
  promoCode?: string;
  startDate?: string | Date;
  endDate?: string | Date;
  isActive: boolean;
  locationId: string;
  value?: number;
  valueType?: DiscountValueType;
  promotionDetails?: {
    id: number;
    discountId: number;
    type: DiscountType;
    name: string;
    promoCode?: string;
    valueType: DiscountValueType;
    value: number;
    appliesToAllServices: boolean;
    applicableServiceIds: number[];
    startDate?: string | Date;
    endDate?: string | Date;
    locationId: string;
  };
}
export const isPromotionDiscount = (
  discount: DiscountDetails
): discount is DiscountDetails & {
  type: typeof DiscountType.GeneralDiscount | typeof DiscountType.PromoCode;
} => {
  return (
    discount.type === DiscountType.GeneralDiscount ||
    discount.type === DiscountType.PromoCode
  );
};
export type ServiceCreateUpdatePayload = {
  name: string;
  price: number;
  durationMinutes: number;
  masterIds: number[];
  description?: string;
  isActive: boolean;
  discountIds?: number[];
  locationId: string;
};
export type WorkingTimeSlot = {
  id?: number;
  startTime: string;
  endTime: string;
};
export type WorkingDay = {
  id: number;
  day: number;
  isWorking: boolean;
  slots: WorkingTimeSlot[];
  dayName?: string;
};
export type MasterListModel = {
  id: number;
  name: string;
  avatarUrl: string;
  isActive: boolean;
  qrCodeUrl?: string;      
    qrIdentifier?: string;    
};
export type MasterCreateUpdateModel = {
  name: string;
  isActive: boolean;
  avatarUrl: string;
  workSchedule: WorkingDay[];
  servicePricing: MasterServicePricing[];
  locationId: string;
};
export interface MasterRequest {
  serviceIds: number[];
  promoCode?: string;
}
export const BookingStatus = {
  Pending: "Pending",
  Confirmed: "Confirmed",
  Completed: "Completed",
  Cancelled: "Cancelled",
  NoShow: "NoShow",
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];
export interface Booking {
  id: string;
  clientId: number;
  client: Client | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  startTime: string;
  endTime: string;
  masterId: number;
  locationId: string;
  location?: LocationSettings;
  master: Master | null;
  totalPrice: number;
  status: BookingStatus;
  bookingServices: Array<{
    id: number;
    serviceId: number;
    price: number;
    serviceName: string;
  }>;
  services?: Service[];
  promoCode?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  isPaymentAuthorized?: boolean;
  stripePaymentIntentId?: string;
  stripePaymentMethodId?: string;
  authorizedAmount?: number; 
  paymentAuthorizedAt?: string;
  paymentCapturedAt?: string;
  paymentCancelledAt?: string;
}
export interface SlotRequest {
  masterId: number;
  serviceIds: number[];
  selectedDate: string;
  slotIntervalMinutes?: number;
}
export interface AvailableSlot {
  startTime: Date;
  endTime: Date;
  durationMinutes: number;
  masterId: number;
}
export const getBookingStatusColor = (status: BookingStatus): string => {
  switch (status) {
    case BookingStatus.Confirmed:
      return UI_COLORS.Confirmed;
    case BookingStatus.Completed:
      return UI_COLORS.Completed;
    case BookingStatus.Cancelled:
      return UI_COLORS.Cancelled;
    case BookingStatus.NoShow:
      return UI_COLORS.NoShow;
    default:
      return UI_COLORS.Default;
  }
};
export const Step =  {
  LocationSelection: -1,
  ServiceSelection : 0,
  BarberSelection :1,
  TimeSelection : 2,
  PaymentMethod : 3,
  ClientDetails : 4,
  Confirmation : 5
}
export type Step = (typeof Step)[keyof typeof Step];
export interface MasterServicePricing {
  id: number;
  masterId: number;
  serviceId: number;
    customPrice?: number;
}
export interface WorkSchedule {
  id: number;
  masterId: number;
  day: number;
  isWorking: boolean;
  slots?: WorkSlot[];
}
export interface WorkSlot {
  id?: number;
  scheduleId?: number;
  startTime: string;
  endTime: string;
}
export interface MasterWithPrices {
  id: number;
  name: string;
  avatarUrl?: string;
  isActive: boolean;
  login?: string;
  phoneNumber?: string;
  email?: string;
  totalPrice: number;
  basePrice: number;
  discountAmount: number;
  hasPromoCode: boolean;
  promoCode?: string;
  priceBreakdown?: ServicePriceBreakdown[];
  workSchedule?: WorkSchedule[];
  masterServicePricings?: MasterServicePricing[];
  serviceMasters?: any[];
  serviceIds: number[];
  locationId?: string;
}

export interface BookingPriceCalculation {
  totalPrice: number;
  basePrice: number;
  discountAmount: number;
  hasPromoCode: boolean;
  promoCode?: string;
}
export interface FinalPriceCalculationResponse {
  totalPrice: number;
  basePrice: number;
  discountAmount: number;
  priceBreakdown: ServicePriceBreakdown[];
}

export interface BookingCreateUpdatePayload {
  startTime: string;
  endTime: string;
  masterId: number;
  locationId: string;
  clientId?: number | null;
  customerName?: string;
  customerPhone: string;
    customerEmail?: string; // Додано
  totalPrice: number;
  serviceIds: number[];
  promoCode?: string;
}
export interface BookingPaymentResponse {
  bookingId: string;
  totalPrice: number;
  status: string;
  customerName: string;
  customerPhone: string;
  startTime?: string;
  endTime?: string;
  customerEmail?: string;
}
export interface StripeSettings {
  id: number;
  locationId: string;
  publishableKey: string;
  isEnabled: boolean;
  isTestMode: boolean;
  depositAmount: number;
  lastTestedAt?: string;
  lastTestSuccessful?: boolean;
}
export interface PaymentSettingsViewModel {
    locationId: string;
    publishableKey: string;
    secretKey: string;
    depositAmount: number;
    isEnabled: boolean;
}
export interface TestConnectionRequest {
    locationId: string;
    publishableKey: string;
    secretKey: string;
}
export interface TestConnectionResponse {
    success: boolean;
    message: string;
    isValid: boolean;
}
export interface SetupIntentResponse {
  clientSecret: string;
  intentId: string;
}
export interface PaymentIntentRequest {
  locationId: string;
  bookingId: string;
  amount: number;
}
export interface PaymentMethodRequest {
  bookingId: string;
  paymentMethodId: string;
}
export interface PaymentStatusResponse {
  id: number;
  isPaymentAuthorized: boolean | null;
  authorizedAmount: number | null;
  paymentAuthorizedAt: string | null;
  paymentCapturedAt: string | null;
  paymentCancelledAt: string | null;
  status: string;
}
export interface PaymentProcessingState {
  status: 'idle' | 'loading' | 'success' | 'error';
  clientSecret?: string;
  error?: string;
  paymentIntentId?: string;
}
export interface BookingConfirmationData {
  bookingId: string;
  totalPrice: number;
  status: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  startTime?: string;
  masterName?: string;
  isPaymentAuthorized?: boolean;
}