import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate, useLocation as useRouterLocation } from "react-router-dom";
import { useParams } from "react-router-dom";
import { format, addDays, isSameDay } from "date-fns";
import { enUS } from "date-fns/locale"; 
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";

import PublicHeader from "./PublicHeader";
import WidgetHeader from "./WidgetHeader";
import { DEFAULT_AVATAR_PATH, DEFAULT_LOGO_PATH, resolveMediaUrl } from "../../config/apiBaseUrl";
import Button from "../../components/common/Button/Button";
import Input from "../../components/common/Input/Input";
import Modal from "./Modal";
import Spinner from "./Spinner";
import styles from "./OnlineBookingPage.module.css";
import {
  type Service,
  type AvailableSlot,
  type MasterWithPrices,
  type FinalPriceCalculationResponse,
  type BookingCreateUpdatePayload,
  type StripeSettings,
  type PaymentProcessingState,
  type BookingConfirmationData,
  type LocationSettings,
} from "../../components/types";
import {
  formatPhoneForBooking,
  getOnlineBookingStorageKey,
  loadStoredCustomerDetails,
  saveStoredCustomerDetails,
} from "../../utils/onlineBookingStorage";
import {
  getEmailValidationError,
  getPhoneValidationError,
  isValidEmailAddress,
  isValidPhoneNumber,
} from "../../utils/contactValidation";
import { formatDurationMinutes } from "../../utils/durationFormat";
import { buildBookingThemeStyle } from "../../utils/bookingTheme";
import { ensureBookingFontLoaded } from "../../utils/bookingFonts";
import {
  fetchPublicBookingServices,
  fetchAvailableBarbers,
  fetchAvailableSlots,
  calculateFinalPrice,
  createBooking,
  getStripeSettings,
  createSetupIntent,
  confirmPaymentAuthorization,
  getLocationBySlug,
  getBusinessLocationBySlug,
  fetchBusinessLocations,
  fetchUserLocations,
} from "../../api/bookingPageApi";
import { normalizeLocationSettings } from "../../api/locationApi";
import { formatPromoCodeInput } from "../../utils/promoCode";

// Допоміжна функція для форматування часу в AM/PM
const formatTimeToAMPM = (date: Date): string => {
  let hours = date.getHours();
  const minutes = date.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const minutesStr = minutes < 10 ? `0${minutes}` : minutes;
  return `${hours}:${minutesStr} ${ampm}`;
};

// Функція для парсингу discountDisplayLabel та розрахунку ціни зі знижкою
const parseDiscountAndCalculatePrice = (service: Service): { hasDiscount: boolean; discountedPrice: number; discountText: string } => {
  if (!service.discountDisplayLabel) {
    return { hasDiscount: false, discountedPrice: service.price, discountText: '' };
  }

  // Шукаємо число зі знаком % або USD
  const percentageMatch = service.discountDisplayLabel.match(/(\d+(?:\.\d+)?)%/);
  const amountMatch = service.discountDisplayLabel.match(/-(\d+(?:\.\d+)?)\s*USD/);
  
  if (percentageMatch) {
    const percent = parseFloat(percentageMatch[1]);
    const discountedPrice = service.price * (1 - percent / 100);
    return { 
      hasDiscount: true, 
      discountedPrice: Math.round(discountedPrice * 100) / 100,
      discountText: `${percent}% OFF`
    };
  } else if (amountMatch) {
    const discountAmount = parseFloat(amountMatch[1]);
    const discountedPrice = service.price - discountAmount;
    return { 
      hasDiscount: true, 
      discountedPrice: discountedPrice > 0 ? Math.round(discountedPrice * 100) / 100 : 0,
      discountText: `-${discountAmount} USD`
    };
  }
  
  return { hasDiscount: false, discountedPrice: service.price, discountText: '' };
};

// Визначення кроків як числа
const Step = {
  LocationSelection: -1,
  ServiceSelection: 0,
  BarberSelection: 1,
  TimeSelection: 2,
  PaymentMethod: 3,
  ClientDetails: 4,
  Confirmation: 5,
} as const;

type StepType = typeof Step[keyof typeof Step];

const SLOTS_POLL_INTERVAL_MS = 45_000;

const isSameSlot = (a: AvailableSlot, b: AvailableSlot): boolean =>
  a.startTime.getTime() === b.startTime.getTime();

const isSlotConflictError = (message: string): boolean =>
  /not available|time slot|buffer|overlaps/i.test(message);

interface PaymentFormProps {
  clientSecret: string;
  bookingId: string;
  totalAmount: number;
  fullAmount?: number;
  onSuccess: () => void;
  onError: (error: string) => void;
  onBack: () => void;
}

const PaymentForm: React.FC<PaymentFormProps> = ({
  bookingId,
  totalAmount,
  fullAmount,
  onSuccess,
  onError,
  onBack,
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) {
      return;
    }
    setIsProcessing(true);
    setPaymentError(null);
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) {
        throw new Error(submitError.message);
      }
      const { error: confirmError, paymentIntent } =
        await stripe.confirmPayment({
          elements,
          confirmParams: {
            return_url: `${window.location.origin}/booking/confirmation`,
          },
          redirect: "if_required",
        });
      if (confirmError) {
        throw new Error(confirmError.message);
      }
      if (!paymentIntent) {
        throw new Error("Payment could not be completed. Please try again.");
      }
      if (paymentIntent.status === "requires_capture") {
        await confirmPaymentAuthorization(bookingId);
        onSuccess();
        return;
      }
      if (paymentIntent.status === "requires_payment_method") {
        throw new Error(
          paymentIntent.last_payment_error?.message ??
            "Your card was declined. Please try a different card.",
        );
      }
      throw new Error(
        "Payment could not be completed. Please try again or use a different card.",
      );
    } catch (err: any) {
      setPaymentError(err.message);
      onError(err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={styles.paymentForm}>
      <div className={styles.paymentAmount}>
        <span>Deposit amount to pay:</span>
        <strong>{totalAmount} USD</strong>
      </div>
      {fullAmount && fullAmount !== totalAmount && (
        <div className={styles.paymentFullAmount}>
          <span>Total booking cost:</span>
          <strong>{fullAmount} USD</strong>
          <span className={styles.paymentNote}>
            Remaining {(fullAmount - totalAmount).toFixed(2)} USD will be charged after the
            visit
          </span>
        </div>
      )}
      <PaymentElement />
      {paymentError && (
        <div className={styles.paymentError}>{paymentError}</div>
      )}
      <div className={styles.paymentActions}>
        <Button
          type="button"
          variant="secondary"
          onClick={onBack}
          disabled={isProcessing}
        >
          Back
        </Button>
        <Button
          type="submit"
          variant="primary"
          className={styles.bookingPrimaryButton}
          disabled={!stripe || isProcessing}
          isLoading={isProcessing}
        >
          {isProcessing
            ? "Processing payment..."
            : `Pay deposit ${totalAmount} USD`}
        </Button>
      </div>
    </form>
  );
};

interface HorizontalCalendarProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  selectedBarber: MasterWithPrices | null;
  selectedServiceIds: number[];
  selectedLocationId: string;
  totalDuration: number;
  onCheckingDatesChange?: (isChecking: boolean) => void;
  onDatesAvailabilityChange?: (availability: Map<string, boolean>) => void;
}

const HorizontalCalendar: React.FC<HorizontalCalendarProps> = ({
  selectedDate,
  onSelectDate,
  selectedBarber,
  selectedServiceIds,
  selectedLocationId,
  totalDuration,
  onCheckingDatesChange,
  onDatesAvailabilityChange,
}) => {
  const today = useMemo(() => new Date(), []);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [datesAvailability, setDatesAvailability] = useState<Map<string, boolean>>(new Map());
  const [isCheckingDates, setIsCheckingDates] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const dates = useMemo(() => {
    const days = [];
    for (let i = 0; i < 30; i++) {
      days.push(addDays(today, i));
    }
    return days;
  }, [today]);

  const checkScrollButtons = useCallback(() => {
    if (scrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
      setCanScrollLeft(scrollLeft > 0);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 10);
    }
  }, []);

  const scroll = useCallback((direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      const newScrollLeft = scrollRef.current.scrollLeft + (direction === 'left' ? -scrollAmount : scrollAmount);
      scrollRef.current.scrollTo({
        left: newScrollLeft,
        behavior: 'smooth'
      });
      setTimeout(checkScrollButtons, 300);
    }
  }, [checkScrollButtons]);

  useEffect(() => {
    checkScrollButtons();
    window.addEventListener('resize', checkScrollButtons);
    return () => window.removeEventListener('resize', checkScrollButtons);
  }, [checkScrollButtons]);

  const checkDateAvailability = useCallback(async (date: Date): Promise<boolean> => {
    if (!selectedBarber || selectedServiceIds.length === 0) return false;
    
    try {
      const slots = await fetchAvailableSlots({
        masterId: selectedBarber.id,
        serviceIds: selectedServiceIds,
        selectedDate: format(date, "yyyy-MM-dd"),
        slotIntervalMinutes: 30,
        locationId: selectedLocationId,
      });
      return slots.length > 0;
    } catch (error) {
      console.error(`Error checking availability for ${format(date, "yyyy-MM-dd")}:`, error);
      return false;
    }
  }, [selectedBarber, selectedServiceIds, selectedLocationId]);

  useEffect(() => {
    if (!selectedBarber || selectedServiceIds.length === 0) return;
    
    const checkDates = async () => {
      setIsCheckingDates(true);
      onCheckingDatesChange?.(true);
      setDatesAvailability(new Map());
      onDatesAvailabilityChange?.(new Map());

      const availabilityMap = new Map<string, boolean>();
      
      const batchSize = 3;
      for (let i = 0; i < dates.length; i += batchSize) {
        const batch = dates.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (date) => {
            const isAvailable = await checkDateAvailability(date);
            return { dateStr: format(date, "yyyy-MM-dd"), isAvailable };
          })
        );
        results.forEach(({ dateStr, isAvailable }) => {
          availabilityMap.set(dateStr, isAvailable);
        });

        const nextAvailability = new Map(availabilityMap);
        setDatesAvailability(nextAvailability);
        onDatesAvailabilityChange?.(nextAvailability);
      }
      
      setIsCheckingDates(false);
      onCheckingDatesChange?.(false);
    };
    
    checkDates();
  }, [selectedBarber, selectedServiceIds, totalDuration, dates, checkDateAvailability, onCheckingDatesChange, onDatesAvailabilityChange]);

  useEffect(() => {
    if (scrollRef.current && selectedDate) {
      const selectedIndex = dates.findIndex(date => isSameDay(date, selectedDate));
      if (selectedIndex !== -1) {
        const selectedElement = scrollRef.current.children[selectedIndex] as HTMLElement;
        if (selectedElement) {
          selectedElement.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center'
          });
          setTimeout(checkScrollButtons, 300);
        }
      }
    }
  }, [selectedDate, dates, checkScrollButtons]);

  const getDayClassName = (date: Date) => {
    const isSelected = isSameDay(date, selectedDate);
    const isToday = isSameDay(date, today);
    const dateStr = format(date, "yyyy-MM-dd");
    const isAvailable = datesAvailability.get(dateStr);
    const hasAvailability = isAvailable === true;
    const isChecked = datesAvailability.has(dateStr);
    
    let className = styles.calendarDay;
    
    if (isToday && !isSelected) {
      className += ` ${styles.calendarDayToday}`;
    }
    
    if (isSelected) {
      className += ` ${styles.calendarDaySelected}`;
    }
    
    if (isChecked && !hasAvailability) {
      className += ` ${styles.calendarDayUnavailable}`;
    }
    
    if (isCheckingDates && !isChecked) {
      className += ` ${styles.calendarDayLoading}`;
    }
    
    return className;
  };

  const handleDateClick = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    const isAvailable = datesAvailability.get(dateStr);
    
    if (isAvailable === true) {
      onSelectDate(date);
    }
  };

  return (
    <div className={styles.calendarContainer}>
      <div className={styles.calendarNav}>
        <button
          className={`${styles.calendarNavButton} ${styles.calendarNavLeft}`}
          onClick={() => scroll('left')}
          disabled={!canScrollLeft}
          aria-label="Scroll left"
        >
          ‹
        </button>
        <div className={styles.calendarScroll} ref={scrollRef} onScroll={checkScrollButtons}>
          {dates.map((date) => {
            const dateStr = format(date, "yyyy-MM-dd");
            const isAvailable = datesAvailability.get(dateStr);
            const isChecked = datesAvailability.has(dateStr);
            const isDisabled = (isChecked && !isAvailable) || (!selectedBarber);
            
            return (
              <div
                key={dateStr}
                className={getDayClassName(date)}
                onClick={() => !isDisabled && handleDateClick(date)}
                style={{
                  cursor: isDisabled ? 'not-allowed' : 'pointer',
                  opacity: isDisabled ? 0.5 : 1,
                }}
              >
                {isCheckingDates && !isChecked ? (
                  <div className={styles.calendarLoadingSpinner} />
                ) : (
                  <>
                    <span className={styles.calendarWeekday}>
                      {isSameDay(date, today) ? "Today" : format(date, "EEE", { locale: enUS })}
                    </span>
                    <span className={styles.calendarDate}>{format(date, "d")}</span>
                    <span className={styles.calendarMonth}>{format(date, "MMM", { locale: enUS })}</span>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <button
          className={`${styles.calendarNavButton} ${styles.calendarNavRight}`}
          onClick={() => scroll('right')}
          disabled={!canScrollRight}
          aria-label="Scroll right"
        >
          ›
        </button>
      </div>
      {isCheckingDates && (
        <div className={styles.checkingDatesMessage}>Checking availability...</div>
      )}
    </div>
  );
};

const OnlineBookingPage: React.FC = () => {
  const { businessSlug, locationSlug } = useParams<{
    businessSlug?: string;
    locationSlug?: string;
  }>();
  const navigate = useNavigate();
  const { pathname } = useRouterLocation();
  const isWidget = pathname.startsWith('/booking-widget/');
  
  // Стан кроків
  const [currentStep, setCurrentStep] = useState<StepType>(Step.ServiceSelection);
  // Дані
  const [services, setServices] = useState<Service[]>([]);
  const [barbers, setBarbers] = useState<MasterWithPrices[]>([]);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [stripeSettings, setStripeSettings] = useState<StripeSettings | null>(null);
  const [stripePromise, setStripePromise] = useState<any>(null);
  const [depositAmount, setDepositAmount] = useState<number>(0);
  const [locations, setLocations] = useState<LocationSettings[]>([]);
  const [hasMultipleLocations, setHasMultipleLocations] = useState(false);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  const [locationAddress, setLocationAddress] = useState<string>('');
  const [locationPhone, setLocationPhone] = useState<string>('');
  const [locationEmail, setLocationEmail] = useState<string>('');
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [selectedBarber, setSelectedBarber] = useState<MasterWithPrices | null>(null);
  const [locationLogo, setLocationLogo] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [datesAvailability, setDatesAvailability] = useState<Map<string, boolean>>(new Map());
  const [isCheckingDates, setIsCheckingDates] = useState(false);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState(""); // Додано email
  const [clientFieldErrors, setClientFieldErrors] = useState<{ phone?: string; email?: string }>({});
  const [promoCode, setPromoCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [isNextShaking, setIsNextShaking] = useState(false);
  const nextShakeTimeoutRef = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [paymentProcessing, setPaymentProcessing] = useState<PaymentProcessingState>({
    status: "idle",
  });
  const [bookingConfirmation, setBookingConfirmation] = useState<BookingConfirmationData | null>(null);
  const [finalPriceDetails, setFinalPriceDetails] = useState<FinalPriceCalculationResponse | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [locationName, setLocationName] = useState<string>('');
  const [bookingButtonColor, setBookingButtonColor] = useState<string | null>(null);
  const [bookingFont, setBookingFont] = useState<string | null>(null);
  const loadedCustomerStorageKeyRef = useRef<string | null>(null);
  const selectedSlotRef = useRef<AvailableSlot | null>(null);
  const bookingCreatedRef = useRef(false);
  selectedSlotRef.current = selectedSlot;

  const persistCustomerDetails = useCallback(() => {
    if (!selectedLocationId) return;
    const key = getOnlineBookingStorageKey(businessSlug, selectedLocationId, locationSlug);
    saveStoredCustomerDetails(key, {
      name: clientName,
      phone: clientPhone,
      email: clientEmail,
      promoCode,
    });
  }, [selectedLocationId, businessSlug, locationSlug, clientName, clientPhone, clientEmail, promoCode]);

  // Розрахунок загальної вартості зі знижками на фронтенді
  const calculateTotalWithDiscounts = useCallback((serviceIds: number[]): number => {
    let total = 0;
    for (const serviceId of serviceIds) {
      const service = services.find(s => s.id === serviceId);
      if (service) {
        const { discountedPrice } = parseDiscountAndCalculatePrice(service);
        total += discountedPrice;
      }
    }
    return Math.round(total * 100) / 100;
  }, [services]);

  const totalDuration = useMemo(() => {
    return services
      .filter((s) => selectedServiceIds.includes(s.id))
      .reduce((sum, s) => sum + s.durationMinutes, 0);
  }, [selectedServiceIds, services]);

  const selectedDateStr = format(selectedDate, "yyyy-MM-dd");
  const isSelectedDateChecked = datesAvailability.has(selectedDateStr);
  const isSelectedDateAvailable = datesAvailability.get(selectedDateStr) === true;
  const canLoadTimeSlots = isSelectedDateChecked && isSelectedDateAvailable;

  const handleCheckingDatesChange = useCallback((checking: boolean) => {
    setIsCheckingDates(checking);
    if (checking) {
      setSlots([]);
    }
  }, []);

  const handleDatesAvailabilityChange = useCallback((availability: Map<string, boolean>) => {
    setDatesAvailability(new Map(availability));
  }, []);

  useEffect(() => {
    if (currentStep !== Step.TimeSelection) return;

    if (!isSelectedDateChecked || isSelectedDateAvailable) return;

    const today = new Date();
    for (let i = 0; i < 30; i++) {
      const date = addDays(today, i);
      const dateStr = format(date, "yyyy-MM-dd");
      if (datesAvailability.get(dateStr) === true) {
        if (!isSameDay(date, selectedDate)) {
          setSelectedDate(date);
          setSelectedSlot(null);
        }
        return;
      }
    }
  }, [currentStep, datesAvailability, isSelectedDateChecked, isSelectedDateAvailable, selectedDate]);

  const totalPriceWithDiscounts = useMemo(() => {
    return calculateTotalWithDiscounts(selectedServiceIds);
  }, [selectedServiceIds, calculateTotalWithDiscounts]);

  const normalizedPromoCode = useMemo(
    () => formatPromoCodeInput(promoCode),
    [promoCode],
  );

  const [debouncedPromoCode, setDebouncedPromoCode] = useState(normalizedPromoCode);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedPromoCode(normalizedPromoCode);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [normalizedPromoCode]);

  const displayedTotalPrice = useMemo(() => {
    if (finalPriceDetails?.totalPrice != null) {
      return finalPriceDetails.totalPrice;
    }
    return totalPriceWithDiscounts;
  }, [finalPriceDetails, totalPriceWithDiscounts]);

  const bookingThemeStyle = useMemo(
    () => buildBookingThemeStyle(bookingButtonColor, bookingFont),
    [bookingButtonColor, bookingFont]
  );

  useEffect(() => {
    ensureBookingFontLoaded(bookingFont);
  }, [bookingFont]);

  const shouldShowPaymentStep = useMemo(() => {
    return stripeSettings?.isEnabled === true;
  }, [stripeSettings]);

  // Перевірка чи можна перейти до наступного кроку (оновлено з email)
  const canGoToNextStep = useMemo(() => {
    switch (currentStep) {
      case Step.LocationSelection:
        return selectedLocationId !== '';
      case Step.ServiceSelection:
        return selectedServiceIds.length > 0;
      case Step.BarberSelection:
        return selectedBarber !== null;
      case Step.TimeSelection:
        return selectedSlot !== null;
      case Step.PaymentMethod:
        return stripeSettings?.isEnabled === true;
      case Step.ClientDetails:
        return (
          clientName.trim() !== "" &&
          isValidPhoneNumber(clientPhone) &&
          isValidEmailAddress(clientEmail)
        );
      default:
        return false;
    }
  }, [currentStep, selectedLocationId, selectedServiceIds, selectedBarber, selectedSlot, stripeSettings, clientName, clientPhone, clientEmail]);

  const validateClientDetails = useCallback((): boolean => {
    const phoneError = getPhoneValidationError(clientPhone);
    const emailError = getEmailValidationError(clientEmail);
    const errors = {
      phone: phoneError,
      email: emailError,
    };
    setClientFieldErrors(errors);
    return !phoneError && !emailError;
  }, [clientPhone, clientEmail]);

  // Отримання наступного кроку
  const getNextStep = (current: StepType): StepType | null => {
    const stepsOrder: StepType[] = [];
    
    if (hasMultipleLocations && selectedLocationId === '') {
      stepsOrder.push(Step.LocationSelection);
    }
    stepsOrder.push(Step.ServiceSelection);
    stepsOrder.push(Step.BarberSelection);
    stepsOrder.push(Step.TimeSelection);
    if (shouldShowPaymentStep) {
      stepsOrder.push(Step.PaymentMethod);
    }
    stepsOrder.push(Step.ClientDetails);
    stepsOrder.push(Step.Confirmation);
    
    const currentIndex = stepsOrder.indexOf(current);
    if (currentIndex !== -1 && currentIndex < stepsOrder.length - 1) {
      return stepsOrder[currentIndex + 1];
    }
    return null;
  };

  // Отримання попереднього кроку
  const getPrevStep = (current: StepType): StepType | null => {
    const stepsOrder: StepType[] = [];
    
    if (hasMultipleLocations && selectedLocationId === '') {
      stepsOrder.push(Step.LocationSelection);
    }
    stepsOrder.push(Step.ServiceSelection);
    stepsOrder.push(Step.BarberSelection);
    stepsOrder.push(Step.TimeSelection);
    if (shouldShowPaymentStep) {
      stepsOrder.push(Step.PaymentMethod);
    }
    stepsOrder.push(Step.ClientDetails);
    stepsOrder.push(Step.Confirmation);
    
    const currentIndex = stepsOrder.indexOf(current);
    if (currentIndex > 0) {
      return stepsOrder[currentIndex - 1];
    }
    return null;
  };

  // Обробник натискання Next
  const handleNext = () => {
    if (!canGoToNextStep) return;

    if (currentStep === Step.ClientDetails) {
      persistCustomerDetails();
    }
    
    const nextStep = getNextStep(currentStep);
    if (nextStep !== null) {
      setCurrentStep(nextStep);
    }
  };

  const shakeNextButton = useCallback(() => {
    if (nextShakeTimeoutRef.current !== null) {
      window.clearTimeout(nextShakeTimeoutRef.current);
    }
    setIsNextShaking(false);
    // Force reflow so the animation can replay on repeated double-clicks
    requestAnimationFrame(() => {
      setIsNextShaking(true);
      nextShakeTimeoutRef.current = window.setTimeout(() => {
        setIsNextShaking(false);
        nextShakeTimeoutRef.current = null;
      }, 400);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (nextShakeTimeoutRef.current !== null) {
        window.clearTimeout(nextShakeTimeoutRef.current);
      }
    };
  }, []);

  // Обробник натискання Back
  const handleBack = () => {
    const prevStep = getPrevStep(currentStep);
    if (prevStep !== null) {
      setCurrentStep(prevStep);
    } else if (currentStep === Step.ServiceSelection && hasMultipleLocations) {
      setSelectedLocationId('');
      setCurrentStep(Step.LocationSelection);
    } else {
      navigate(-1);
    }
  };

  const applySelectedLocation = (location: LocationSettings) => {
    setSelectedLocationId(location.id);
    setLocationName(location.name);
    setLocationLogo(location.logoUrl || '');
    setLocationAddress(location.address || '');
    setLocationPhone(location.phone || '');
    setLocationEmail(location.email || '');
  };

  // Завантаження локацій
  const loadUserLocations = async () => {
    setLoading(true);
    setError(null);
    try {
      if (businessSlug) {
        if (locationSlug) {
          const location = await getBusinessLocationBySlug(businessSlug, locationSlug);
          setBookingButtonColor(location.bookingButtonColor ?? null);
          setBookingFont(location.bookingFont ?? null);
          setLocations([location]);
          setHasMultipleLocations(false);
          applySelectedLocation(location);
          setCurrentStep(Step.ServiceSelection);
          return;
        }

        const business = await fetchBusinessLocations(businessSlug);
        if (business) {
          setBookingButtonColor(business.bookingButtonColor ?? null);
          setBookingFont(business.bookingFont ?? null);
          const { locations: businessLocations } = business;
          setLocations(businessLocations);
          setHasMultipleLocations(businessLocations.length > 1);

          if (businessLocations.length > 1) {
            setSelectedLocationId('');
            setLocationName('');
            setLocationLogo('');
            setLocationAddress('');
            setLocationPhone('');
            setLocationEmail('');
            setCurrentStep(Step.LocationSelection);
          } else {
            applySelectedLocation(businessLocations[0]);
            setCurrentStep(Step.ServiceSelection);
          }
          return;
        }

        const legacyLocation = await getLocationBySlug(businessSlug);
        setBookingButtonColor(legacyLocation.bookingButtonColor ?? null);
        setBookingFont(legacyLocation.bookingFont ?? null);
        setLocations([legacyLocation]);
        setHasMultipleLocations(false);
        applySelectedLocation(legacyLocation);
        setCurrentStep(Step.ServiceSelection);
        return;
      }

      const userLocations = (await fetchUserLocations()).map((loc) =>
        normalizeLocationSettings(loc, { status: loc.status })
      );
      setLocations(userLocations);
      setHasMultipleLocations(userLocations.length > 1);

      if (userLocations.length === 0) {
        throw new Error('No active locations available for booking');
      }

      if (userLocations.length > 1) {
        setSelectedLocationId('');
        setLocationName('');
        setLocationLogo('');
        setLocationAddress('');
        setCurrentStep(Step.LocationSelection);
      } else {
        applySelectedLocation(userLocations[0]);
        setCurrentStep(Step.ServiceSelection);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading locations');
      if (businessSlug) {
        navigate('/');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUserLocations();
  }, [businessSlug, locationSlug]);

  useEffect(() => {
    if (!selectedLocationId) return;
    const key = getOnlineBookingStorageKey(businessSlug, selectedLocationId, locationSlug);
    if (loadedCustomerStorageKeyRef.current === key) return;
    loadedCustomerStorageKeyRef.current = key;
    const stored = loadStoredCustomerDetails(key);
    if (stored) {
      setClientName(stored.name);
      setClientPhone(stored.phone);
      setClientEmail(stored.email);
      if (stored.promoCode) {
        setPromoCode(stored.promoCode);
      }
    }
  }, [selectedLocationId, businessSlug, locationSlug]);

  useEffect(() => {
    if (!selectedLocationId) return;
    if (!clientName.trim() && !clientPhone.trim() && !clientEmail.trim() && !promoCode.trim()) {
      return;
    }
    const timer = window.setTimeout(() => {
      persistCustomerDetails();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [selectedLocationId, clientName, clientPhone, clientEmail, promoCode, persistCustomerDetails]);

  // Завантаження Stripe налаштувань
  const fetchStripeSettings = async (locationId: string) => {
    try {
      const settings = await getStripeSettings(locationId);
      setStripeSettings(settings);
      if (settings.isEnabled && settings.publishableKey) {
        const stripe = await loadStripe(settings.publishableKey);
        setStripePromise(stripe);
      }
    } catch (err) {
      console.error("Failed to load Stripe settings:", err);
    }
  };

  // Завантаження послуг
  const loadServices = async () => {
    if (!selectedLocationId) return;
    setLoading(true);
    try {
      const data = await fetchPublicBookingServices(selectedLocationId);
      setServices(data);
    } catch (err) {
      setError("Error loading services.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedLocationId) {
      fetchStripeSettings(selectedLocationId);
      loadServices();
    }
  }, [selectedLocationId]);

  // Завантаження майстрів
  const loadBarbers = async () => {
    if (!selectedLocationId || selectedServiceIds.length === 0) return;
    setLoading(true);
    try {
      const data = await fetchAvailableBarbers(
        selectedServiceIds,
        undefined,
        selectedLocationId,
      );
      setBarbers(data);
    } catch (err) {
      setError("Failed to load barbers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentStep === Step.BarberSelection && selectedServiceIds.length > 0 && selectedLocationId) {
      loadBarbers();
    }
  }, [currentStep, selectedServiceIds, selectedLocationId]);

  const fetchCurrentSlots = useCallback(async (): Promise<AvailableSlot[]> => {
    if (!selectedBarber || !selectedLocationId) return [];
    return fetchAvailableSlots({
      masterId: selectedBarber.id,
      serviceIds: selectedServiceIds,
      selectedDate: format(selectedDate, "yyyy-MM-dd"),
      slotIntervalMinutes: 30,
      locationId: selectedLocationId,
    });
  }, [selectedBarber, selectedServiceIds, selectedDate, selectedLocationId]);

  const handleStaleSelectedSlot = useCallback((freshSlots: AvailableSlot[]) => {
    if (bookingCreatedRef.current) return;
    setSlots(freshSlots);
    setSelectedSlot(null);
    setError("This time slot is no longer available. Please choose another time.");
    if (currentStep !== Step.TimeSelection) {
      setCurrentStep(Step.TimeSelection);
    }
  }, [currentStep]);

  const loadSlots = useCallback(async (options?: { silent?: boolean; validateSelection?: boolean }) => {
    const { silent = false, validateSelection = false } = options ?? {};
    if (!selectedBarber || !selectedLocationId) return;

    if (!silent) setLoading(true);
    try {
      const data = await fetchCurrentSlots();
      setSlots(data);

      if (validateSelection && selectedSlotRef.current && !bookingCreatedRef.current) {
        const stillAvailable = data.some((slot) =>
          isSameSlot(slot, selectedSlotRef.current!),
        );
        if (!stillAvailable) {
          handleStaleSelectedSlot(data);
        }
      }
    } catch {
      if (!silent) setError("Failed to load slots.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedBarber, selectedLocationId, fetchCurrentSlots, handleStaleSelectedSlot]);

  useEffect(() => {
    if (
      currentStep === Step.TimeSelection &&
      selectedBarber &&
      totalDuration > 0 &&
      selectedLocationId &&
      canLoadTimeSlots
    ) {
      void loadSlots();
    }
  }, [currentStep, selectedBarber, selectedDate, totalDuration, selectedServiceIds, selectedLocationId, canLoadTimeSlots, loadSlots]);

  const shouldKeepSlotsFresh =
    !bookingCreatedRef.current &&
    !bookingConfirmation &&
    !!selectedBarber &&
    !!selectedLocationId &&
    totalDuration > 0 &&
    canLoadTimeSlots &&
    (currentStep === Step.TimeSelection ||
      (!!selectedSlot &&
        (currentStep === Step.PaymentMethod || currentStep === Step.ClientDetails)));

  useEffect(() => {
    if (!shouldKeepSlotsFresh) return;

    const refreshSlots = () => {
      void loadSlots({
        silent: true,
        validateSelection: currentStep !== Step.TimeSelection,
      });
    };

    const intervalId = window.setInterval(refreshSlots, SLOTS_POLL_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [shouldKeepSlotsFresh, currentStep, loadSlots, bookingConfirmation]);

  useEffect(() => {
    if (!shouldKeepSlotsFresh) return;

    const refreshOnFocus = () => {
      if (document.hidden) return;
      void loadSlots({
        silent: true,
        validateSelection: currentStep !== Step.TimeSelection,
      });
    };

    document.addEventListener("visibilitychange", refreshOnFocus);
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      document.removeEventListener("visibilitychange", refreshOnFocus);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [shouldKeepSlotsFresh, currentStep, loadSlots, bookingConfirmation]);

  // Очищення вибраного слота при зміні дати або майстра
  useEffect(() => {
    if (currentStep === Step.TimeSelection) {
      setSelectedSlot(null);
    }
  }, [selectedBarber, selectedDate, currentStep]);

  // Розрахунок ціни
  const calculatePrice = async () => {
    if (!selectedBarber || !selectedSlot) return;
    setPriceLoading(true);
    try {
      const data = await calculateFinalPrice(
        selectedBarber.id,
        selectedServiceIds,
        selectedSlot.startTime.toISOString(),
        new Date().toISOString(),
        debouncedPromoCode || undefined,
        selectedLocationId,
      );
      setFinalPriceDetails(data);
    } catch (err) {
      console.error("Error calculating price:", err);
      setFinalPriceDetails(null);
    } finally {
      setPriceLoading(false);
    }
  };

  useEffect(() => {
    if (selectedBarber && selectedSlot && selectedServiceIds.length > 0) {
      calculatePrice();
    } else {
      setFinalPriceDetails(null);
    }
  }, [selectedBarber, selectedSlot, selectedServiceIds, debouncedPromoCode, selectedLocationId]);

  const handleServiceToggle = (id: number) => {
    const newSelection = selectedServiceIds.includes(id)
      ? selectedServiceIds.filter(i => i !== id)
      : [...selectedServiceIds, id];
    
    setSelectedServiceIds(newSelection);
  };

  const handleCreateBooking = async () => {
    if (!validateClientDetails()) {
      return;
    }

    setLoading(true);
    setError(null);
    let createdConfirmation: BookingConfirmationData | null = null;
    try {
        if (!selectedSlot || !selectedBarber) {
            throw new Error("Select time and barber");
        }
        if (!selectedLocationId) {
            throw new Error("Please select a location");
        }

        const freshSlots = await fetchCurrentSlots();
        const slotStillAvailable = freshSlots.some((slot) => isSameSlot(slot, selectedSlot));
        if (!slotStillAvailable) {
          handleStaleSelectedSlot(freshSlots);
          return;
        }
        setSlots(freshSlots);

        const priceToUse = displayedTotalPrice;
        const formattedPhone = formatPhoneForBooking(clientPhone);
        
        const bookingData: BookingCreateUpdatePayload = {
            startTime: selectedSlot.startTime.toISOString(),
            endTime: selectedSlot.endTime.toISOString(),
            masterId: selectedBarber.id,
            locationId: selectedLocationId,
            customerName: clientName.trim(),
            customerPhone: formattedPhone,
            customerEmail: clientEmail || undefined, // Додано email
            totalPrice: priceToUse,
            serviceIds: selectedServiceIds,
            promoCode: normalizedPromoCode || undefined
        };

        bookingCreatedRef.current = true;
        const response = await createBooking(bookingData);
        persistCustomerDetails();
        const confirmationSnapshot: BookingConfirmationData = {
          bookingId: response.bookingId,
          totalPrice: priceToUse,
          status: response.status,
          customerName: response.customerName || clientName.trim(),
          customerPhone: response.customerPhone || formattedPhone,
          customerEmail: clientEmail || response.customerEmail,
          startTime: response.startTime ?? selectedSlot.startTime.toISOString(),
          masterName: selectedBarber.name,
        };
        createdConfirmation = confirmationSnapshot;
      if (stripeSettings?.isEnabled) {
        const setupIntent = await createSetupIntent({
          locationId: selectedLocationId,
          bookingId: response.bookingId,
          amount: priceToUse,
        });
        setDepositAmount(stripeSettings.depositAmount);
        setPaymentProcessing({
          status: "loading",
          clientSecret: setupIntent.clientSecret,
          paymentIntentId: setupIntent.intentId,
        });
        setBookingConfirmation(confirmationSnapshot);
        setShowPaymentModal(true);
      } else {
        setBookingConfirmation(confirmationSnapshot);
        setCurrentStep(Step.Confirmation);
      }
    } catch (err: any) {
      if (!createdConfirmation) {
        bookingCreatedRef.current = false;
      }
      const message = err.message || "Error creating booking.";
      if (isSlotConflictError(message)) {
        setSelectedSlot(null);
        setCurrentStep(Step.TimeSelection);
        void loadSlots();
        setError("This time slot is no longer available. Please choose another time.");
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentSuccess = () => {
    setBookingConfirmation((prev) =>
      prev ? { ...prev, isPaymentAuthorized: true } : prev,
    );
    setShowPaymentModal(false);
    setCurrentStep(Step.Confirmation);
    setError(null);
    setSuccess("Booking successfully created and payment authorized!");
  };

  const handlePaymentError = (errorMessage: string) => {
    setPaymentProcessing((prev) => ({
      ...prev,
      status: "error",
      error: errorMessage,
    }));
  };

  const handleClosePaymentModal = () => {
    setShowPaymentModal(false);
    setPaymentProcessing({ status: "idle" });
  };

  // Отримання списку кроків для індикатора
  const getStepsForIndicator = () => {
    const steps: { key: StepType; label: string; number: number }[] = [];
    let number = 1;
    
    if (hasMultipleLocations && selectedLocationId === '') {
      steps.push({ key: Step.LocationSelection, label: "Location", number: number++ });
    }
    steps.push({ key: Step.ServiceSelection, label: "Services", number: number++ });
    steps.push({ key: Step.BarberSelection, label: "Barber", number: number++ });
    steps.push({ key: Step.TimeSelection, label: "Time", number: number++ });
    if (shouldShowPaymentStep) {
      steps.push({ key: Step.PaymentMethod, label: "Payment", number: number++ });
    }
    steps.push({ key: Step.ClientDetails, label: "Details", number: number++ });
    steps.push({ key: Step.Confirmation, label: "Done", number: number++ });
    
    return steps;
  };

  const renderStepIndicator = () => {
    const steps = getStepsForIndicator();
    const currentStepIndex = Math.max(0, steps.findIndex((s) => s.key === currentStep));
    const currentStepLabel = steps[currentStepIndex]?.label ?? "";
    const progressPercent =
      steps.length > 0 ? ((currentStepIndex + 1) / steps.length) * 100 : 0;

    return (
      <div className={`${styles.stepsContainer} ${isWidget ? styles.widgetStepsContainer : ''}`}>
        <div
          className={styles.progressTrack}
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={currentStepIndex + 1}
          aria-label={`Step ${currentStepIndex + 1} of ${steps.length}: ${currentStepLabel}`}
        >
          <div
            className={styles.progressFill}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    );
  };

  const renderServicesSkeleton = () => (
    <div className={styles.servicesGrid}>
      {[0, 1, 2, 3].map(i => (
        <div key={i} className={styles.skeletonCard}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className={styles.skeletonShimmer} style={{ height: '14px', width: '72%' }} />
            <div className={styles.skeletonShimmer} style={{ height: '12px', width: '52%' }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '11px', borderTop: '1px solid var(--border)' }}>
            <div className={styles.skeletonShimmer} style={{ width: '60px', height: '12px' }} />
            <div className={styles.skeletonShimmer} style={{ width: '50px', height: '12px' }} />
          </div>
        </div>
      ))}
    </div>
  );

  const renderBarbersSkeleton = () => (
    <div className={styles.barbersList}>
      {[0, 1, 2].map(i => (
        <div key={i} className={styles.skeletonBarberCard}>
          <div className={styles.skeletonAvatar} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className={styles.skeletonShimmer} style={{ height: '14px', width: '62%' }} />
            <div className={styles.skeletonShimmer} style={{ height: '12px', width: '42%' }} />
          </div>
          <div className={styles.skeletonShimmer} style={{ width: '52px', height: '18px', borderRadius: '6px' }} />
        </div>
      ))}
    </div>
  );

  const renderSlotsSkeleton = () => (
    <div className={styles.slotsGrid}>
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className={styles.skeletonSlot} />
      ))}
    </div>
  );

  const renderLocationSelection = () => (
    <div className={styles.stepContainer}>
      <h2 className={styles.stepTitle}>Select location</h2>
      <div className={styles.locationsGrid}>
        {locations.map((location) => (
          <div
            key={location.id}
            className={`${styles.locationCard} ${
              selectedLocationId === location.id ? styles.locationCardSelected : ""
            }`}
            onClick={() => {
              applySelectedLocation(location);
              setCurrentStep(Step.ServiceSelection);
            }}
          >
            {location.logoUrl && (
              <img 
                src={resolveMediaUrl(location.logoUrl, DEFAULT_LOGO_PATH)} 
                alt={location.name}
                className={styles.locationLogo}
              />
            )}
            <div className={styles.locationInfo}>
              <h3 className={styles.locationName}>{location.name}</h3>
              {location.address && (
                <p className={styles.locationAddress}>{location.address}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderServiceSelection = () => (
    <div className={styles.stepContainer}>
      <h2 className={styles.stepTitle}>Select services</h2>

      {loading ? renderServicesSkeleton() : <div className={styles.servicesGrid}>
        {services.map((service) => {
          const { hasDiscount, discountedPrice, discountText } = parseDiscountAndCalculatePrice(service);
          
          return (
            <div
              key={service.id}
              className={`${styles.serviceCard} ${
                selectedServiceIds.includes(service.id)
                  ? styles.serviceCardSelected
                  : ""
              } ${hasDiscount ? styles.serviceCardWithDiscount : ""}`}
              onClick={() => handleServiceToggle(service.id)}
            >
              <div className={styles.serviceCardHeader}>
                <h3 className={styles.serviceName}>{service.name}</h3>
                {service.description && (
                  <p className={styles.serviceDescription}>
                    {service.description}
                  </p>
                )}
                {hasDiscount && (
                  <div className={styles.serviceDiscountBadge}>
                    🎉 {service.discountDisplayLabel}
                  </div>
                )}
              </div>
              <div className={styles.serviceCardFooter}>
                <span className={styles.serviceDuration}>
                  ⏱ {formatDurationMinutes(service.durationMinutes)}
                </span>
                <span className={styles.servicePrice}>
                  {service.price} USD
                </span>
              </div>
            </div>
          );
        })}
      </div>}
    </div>
  );

  const renderBarberSelection = () => (
    <div className={styles.stepContainer}>
      <h2 className={styles.stepTitle}>Select barber</h2>
      {loading ? renderBarbersSkeleton() : <div className={styles.barbersList}>
        {barbers.length === 0 ? (
          <div className={styles.emptyState}>
            <p>No available barbers for the selected services.</p>
            <Button
              variant="secondary"
              onClick={() => setCurrentStep(Step.ServiceSelection)}
            >
              Choose other services
            </Button>
          </div>
        ) : (
          barbers.map((barber) => {
            const isSelected = selectedBarber?.id === barber.id;
            const avatarUrl = resolveMediaUrl(barber.avatarUrl, DEFAULT_AVATAR_PATH);
            
            const hasDiscount = barber.discountAmount > 0;
            
            const originalPrice = barber.basePrice;
            const finalPrice = barber.totalPrice;
            const discountAmount = barber.discountAmount;
            
            return (
              <div
                key={barber.id}
                className={`${styles.barberCard} ${isSelected ? styles.barberCardSelected : ""}`}
                onClick={() => setSelectedBarber(barber)}
                onDoubleClick={shakeNextButton}
              >
                <div className={styles.barberAvatar}>
                  <img
                    src={avatarUrl}
                    alt={barber.name}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = DEFAULT_AVATAR_PATH;
                    }}
                  />
                </div>
                <div className={styles.barberInfo}>
                  <div className={styles.barberHeader}>
                    <h3 className={styles.barberName}>{barber.name}</h3>
                    <div className={styles.barberHeaderRight}>
                      {hasDiscount && (
                        <span className={styles.barberPromoBadge}>
                          Discount
                        </span>
                      )}
                      <div className={styles.barberPriceContainer}>
                        {hasDiscount && originalPrice !== finalPrice && (
                          <span className={styles.barberOriginalPrice}>
                            {originalPrice} USD
                          </span>
                        )}
                        <span className={styles.barberPrice}>
                          {finalPrice} USD
                        </span>
                      </div>
                    </div>
                  </div>
                  {hasDiscount && discountAmount > 0 && (
                    <div className={styles.barberDiscount}>
                      🎉 Discount: -{discountAmount} USD
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>}
    </div>
  );

  const renderTimeSelection = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const isSelectedToday = isSameDay(selectedDate, today);
    const waitingForDateCheck = isCheckingDates && !isSelectedDateChecked;
    const waitingForAvailableDate =
      isSelectedDateChecked && !isSelectedDateAvailable && isCheckingDates;
    const shouldShowTimeSlots = canLoadTimeSlots;
    
    return (
      <div className={styles.stepContainer}>
        <h2 className={styles.stepTitle}>Select date:</h2>
        
        <HorizontalCalendar
          selectedDate={selectedDate}
          onSelectDate={(date) => {
            setSelectedDate(date);
            setSelectedSlot(null);
          }}
          selectedBarber={selectedBarber}
          selectedServiceIds={selectedServiceIds}
          selectedLocationId={selectedLocationId}
          totalDuration={totalDuration}
          onCheckingDatesChange={handleCheckingDatesChange}
          onDatesAvailabilityChange={handleDatesAvailabilityChange}
        />
        
        <h2 className={styles.stepTitle}>
          Available time:
        </h2>
        {waitingForDateCheck || waitingForAvailableDate ? (
          renderSlotsSkeleton()
        ) : !shouldShowTimeSlots ? (
          <div className={styles.emptyState}>
            No available slots for the selected dates
          </div>
        ) : loading ? (
          renderSlotsSkeleton()
        ) : slots.length > 0 ? (
          <div className={styles.slotsGrid}>
            {slots
              .filter((slot) => {
                if (isSelectedToday) {
                  const slotTime = new Date(slot.startTime);
                  return slotTime > now;
                }
                return true;
              })
              .map((slot, index) => {
                const slotTime = new Date(slot.startTime);
                const isSelected =
                  selectedSlot?.startTime.getTime() === slotTime.getTime();
                const isPast = isSelectedToday && slotTime <= now;
                return (
                  <button
                    key={index}
                    className={`${styles.slotButton} 
                      ${isSelected ? styles.slotButtonSelected : ""}
                      ${isPast ? styles.slotButtonPast : ""}`}
                    onClick={() => {
                      if (!isPast) {
                        setSelectedSlot(slot);
                      }
                    }}
                    onDoubleClick={() => {
                      if (!isPast) {
                        shakeNextButton();
                      }
                    }}
                    disabled={isPast}
                  >
                    {formatTimeToAMPM(slotTime)}
                  </button>
                );
              })}
          </div>
        ) : (
          <div className={styles.emptyState}>
            {isSelectedToday
              ? "No available slots for today"
              : "No available slots for this date"}
          </div>
        )}
      </div>
    );
  };

  const renderPaymentMethod = () => (
    <div className={styles.stepContainer}>
      <h2 className={styles.stepTitle}>Payment method</h2>
      {stripeSettings?.isEnabled ? (
        <div className={styles.paymentMethodCard}>
          <div className={styles.paymentMethodHeader}>
            <input
              type="radio"
              checked={true}
              readOnly
              className={styles.paymentMethodRadio}
            />
            <div className={styles.paymentMethodInfo}>
              <span className={styles.paymentMethodName}>
                Card payment (Stripe)
              </span>
              <span className={styles.paymentMethodDescription}>
                Secure payment via Stripe
              </span>
            </div>
          </div>
          <div className={styles.paymentMethodDetails}>
            <div className={styles.depositInfo}>
              <span>Deposit:</span>
              <strong>{stripeSettings.depositAmount} USD</strong>
            </div>
            <div className={styles.totalInfo}>
              <span>Total:</span>
              <strong>{displayedTotalPrice} USD</strong>
            </div>
          </div>
          <p className={styles.depositHint}>
            A deposit is required to confirm your booking and reduce no-shows.
            The remaining balance is paid at the visit.
          </p>
        </div>
      ) : (
        <div className={styles.paymentMethodCard}>
          <div className={styles.paymentMethodHeader}>
            <input
              type="radio"
              checked={true}
              readOnly
              className={styles.paymentMethodRadio}
            />
            <div className={styles.paymentMethodInfo}>
              <span className={styles.paymentMethodName}>Cash payment</span>
              <span className={styles.paymentMethodDescription}>
                Pay in cash after visit
              </span>
            </div>
          </div>
          <div className={styles.paymentMethodDetails}>
            <div className={styles.totalInfo}>
              <span>Total:</span>
              <strong>{displayedTotalPrice} USD</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderClientDetails = () => {
    return (
      <div className={styles.stepContainer}>
        <h2 className={styles.stepTitle}>Your details:</h2>
        
        <div className={styles.formContainer}>
          <Input
            label="Name"
            value={clientName}
            onChange={(value: string) => setClientName(value)}
            onBlur={persistCustomerDetails}
            placeholder="Enter your name"
            required
          />
          <Input
            label="Phone"
            value={clientPhone}
            onChange={(value: string) => {
              setClientPhone(value);
              if (clientFieldErrors.phone || value.trim()) {
                setClientFieldErrors((prev) => ({
                  ...prev,
                  phone: getPhoneValidationError(value),
                }));
              }
            }}
            onBlur={() => {
              const formatted = clientPhone.trim()
                ? formatPhoneForBooking(clientPhone)
                : clientPhone;
              if (formatted !== clientPhone) {
                setClientPhone(formatted);
              }
              setClientFieldErrors((prev) => ({
                ...prev,
                phone: getPhoneValidationError(formatted),
              }));
              persistCustomerDetails();
            }}
            type="tel"
            placeholder="+1 (555) 123-4567"
            helperText="Format: (123) 456-7890"
            error={clientFieldErrors.phone}
            required
          />
          {/* Додано поле Email */}
          <Input
            label="Email"
            value={clientEmail}
            onChange={(value: string) => {
              setClientEmail(value);
              if (clientFieldErrors.email || value.trim()) {
                setClientFieldErrors((prev) => ({
                  ...prev,
                  email: getEmailValidationError(value),
                }));
              }
            }}
            onBlur={() => {
              setClientFieldErrors((prev) => ({
                ...prev,
                email: getEmailValidationError(clientEmail),
              }));
              persistCustomerDetails();
            }}
            type="email"
            placeholder="your@email.com"
            error={clientFieldErrors.email}
            required={false}
          />
          <div className={styles.promoCodeSection}>
            <Input
              label="Promo code"
              value={promoCode}
              onChange={(value: string) => setPromoCode(formatPromoCodeInput(value))}
              onBlur={persistCustomerDetails}
              placeholder="Enter promo code"
            />
            <p
              className={styles.promoCodeHint}
              aria-hidden={!normalizedPromoCode}
            >
              {normalizedPromoCode
                ? "The discount will be applied to your total."
                : "\u00a0"}
            </p>
          </div>
        </div>
        
        <div className={styles.bookingSummary}>
          <h3>Booking summary</h3>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryItem}>
              <span>Services:</span>
              <span>
                {services
                  .filter((s) => selectedServiceIds.includes(s.id))
                  .map((s) => {
                    const { hasDiscount, discountText } = parseDiscountAndCalculatePrice(s);
                    return hasDiscount ? `${s.name} (${discountText})` : s.name;
                  })
                  .join(", ")}
              </span>
            </div>
            <div className={styles.summaryItem}>
              <span>Barber:</span>
              <span>{selectedBarber?.name}</span>
            </div>
            <div className={styles.summaryItem}>
              <span>Date & time:</span>
              <span>
                {selectedSlot &&
                  `${format(selectedSlot.startTime, "dd.MM.yyyy")} ${formatTimeToAMPM(new Date(selectedSlot.startTime))}`}
              </span>
            </div>
            <div className={styles.summaryItem}>
              <span>Duration:</span>
              <span>{formatDurationMinutes(totalDuration)}</span>
            </div>
            {debouncedPromoCode && (
              <div className={styles.summaryItem}>
                <span>Promo code:</span>
                <span>{debouncedPromoCode}</span>
              </div>
            )}
            <div className={styles.summaryTotal}>
              <span>Total:</span>
              <strong className={priceLoading ? styles.summaryPriceLoading : undefined}>
                {displayedTotalPrice} USD
              </strong>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderConfirmation = () => {
    if (!bookingConfirmation) return null;

    const confirmationStartTime = bookingConfirmation.startTime
      ? new Date(bookingConfirmation.startTime)
      : selectedSlot?.startTime;
    const barberName = bookingConfirmation.masterName ?? selectedBarber?.name;
    const avatarUrl = selectedBarber?.avatarUrl
      ? resolveMediaUrl(selectedBarber.avatarUrl, DEFAULT_AVATAR_PATH)
      : DEFAULT_AVATAR_PATH;
    
    return (
      <div className={styles.confirmationContainer}>
        <div className={styles.successIcon}>✓</div>
        <h1 className={styles.confirmationTitle}>
          {bookingConfirmation.isPaymentAuthorized
            ? "Booking confirmed!"
            : "Booking created!"}
        </h1>
        <div className={styles.confirmationCard}>
          <h2>Booking details</h2>
          <div className={styles.confirmationDetails}>
            <div className={styles.detailRow}>
              <span>Client:</span>
              <span>{bookingConfirmation.customerName}</span>
            </div>
            <div className={styles.detailRow}>
              <span>Phone:</span>
              <span>{bookingConfirmation.customerPhone}</span>
            </div>
            {bookingConfirmation.customerEmail && (
              <div className={styles.detailRow}>
                <span>Email:</span>
                <span>{bookingConfirmation.customerEmail}</span>
              </div>
            )}
            <div className={styles.detailRow}>
              <span>Date & time:</span>
              <span>
                {confirmationStartTime &&
                  `${format(confirmationStartTime, "dd.MM.yyyy")} ${formatTimeToAMPM(confirmationStartTime)}`}
              </span>
            </div>
            <div className={styles.detailRow}>
              <span>Barber:</span>
              <div className={styles.barberInfoRow}>
                <img 
                  src={avatarUrl} 
                  alt={barberName}
                  className={styles.confirmationBarberAvatar}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = DEFAULT_AVATAR_PATH;
                  }}
                />
                <span>{barberName}</span>
              </div>
            </div>
            <div className={styles.detailRow}>
              <span>Amount:</span>
              <span className={styles.totalPrice}>
                {bookingConfirmation.totalPrice} USD
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderPaymentModal = () => {
    if (
      !showPaymentModal ||
      !paymentProcessing.clientSecret ||
      !stripePromise ||
      !bookingConfirmation
    ) {
      return null;
    }
    return (
      <Modal
        isOpen={showPaymentModal}
        onClose={handleClosePaymentModal}
        title="Payment"
        size="medium"
      >
        <Elements
          stripe={stripePromise}
          options={{
            clientSecret: paymentProcessing.clientSecret,
            appearance: {
              theme: "stripe",
              variables: {
                colorPrimary: "#0070ba",
                colorBackground: "#ffffff",
                colorText: "#30313d",
                colorDanger: "#df1b41",
                fontFamily: "Roboto, sans-serif",
                borderRadius: "8px",
              },
            },
          }}
        >
          <PaymentForm
            clientSecret={paymentProcessing.clientSecret}
            bookingId={bookingConfirmation.bookingId}
            totalAmount={depositAmount}
            fullAmount={bookingConfirmation.totalPrice}
            onSuccess={handlePaymentSuccess}
            onError={handlePaymentError}
            onBack={handleClosePaymentModal}
          />
        </Elements>
      </Modal>
    );
  };

  const renderSuccessModal = () => {
    if (!showSuccessModal || !success) return null;
    return (
      <Modal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        title="Success!"
        size="small"
      >
        <div className={styles.successModalContent}>
          <div className={styles.successIcon}>✓</div>
          <p>{success}</p>
          <Button variant="primary" className={styles.bookingPrimaryButton} onClick={() => setShowSuccessModal(false)}>
            OK
          </Button>
        </div>
      </Modal>
    );
  };

  // Показуємо кнопку Next тільки якщо поточний крок не Confirmation і не LocationSelection (там вибір відбувається при кліку)
  const showNextButton = currentStep !== Step.Confirmation && currentStep !== Step.LocationSelection;
  
  // Показуємо кнопку Book тільки на ClientDetails
  const showBookButton = currentStep === Step.ClientDetails;

  const showPublicHeader =
    !isWidget &&
    currentStep !== Step.LocationSelection &&
    !(loading && !selectedLocationId);

  const showWidgetHeader =
    isWidget &&
    currentStep !== Step.LocationSelection &&
    !(loading && !selectedLocationId);

  if (loading && !selectedLocationId) {
    return (
      <div
        className={`${styles.pageContainer} ${isWidget ? styles.widgetContainer : ''}`}
        style={bookingThemeStyle}
      >
        {showWidgetHeader && (
          <WidgetHeader locationName={locationName} logoUrl={locationLogo} />
        )}
        {showPublicHeader && <PublicHeader />}
        <div className={styles.loadingContainer}>
          <Spinner />
          <p>Loading locations...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${styles.pageContainer} ${isWidget ? styles.widgetContainer : ''}`}
      style={bookingThemeStyle}
    >
      {showWidgetHeader && (
        <WidgetHeader locationName={locationName} logoUrl={locationLogo} />
      )}
      {showPublicHeader && (
        <PublicHeader
          locationName={locationName}
          logoUrl={locationLogo}
          address={locationAddress}
          phone={locationPhone}
          email={locationEmail}
        />
      )}
      
      {renderStepIndicator()}
      
      <div className={styles.content}>
        {error && (
          <div className={styles.errorMessage}>
            <span>❌</span>
            <span>{error}</span>
            <button onClick={() => setError(null)}>×</button>
          </div>
        )}
        
        {currentStep === Step.LocationSelection && renderLocationSelection()}
        {currentStep === Step.ServiceSelection && renderServiceSelection()}
        {currentStep === Step.BarberSelection && renderBarberSelection()}
        {currentStep === Step.TimeSelection && renderTimeSelection()}
        {currentStep === Step.PaymentMethod && shouldShowPaymentStep && renderPaymentMethod()}
        {currentStep === Step.ClientDetails && renderClientDetails()}
        {currentStep === Step.Confirmation && renderConfirmation()}

        {(showNextButton || showBookButton) && (
          <div className={styles.stepActions}>
            <Button onClick={handleBack} variant="secondary" disabled={loading}>
              Back
            </Button>
            {showBookButton ? (
              <Button
                onClick={handleCreateBooking}
                disabled={!canGoToNextStep || loading || priceLoading}
                isLoading={loading}
                variant="primary"
                className={styles.bookingPrimaryButton}
              >
                {stripeSettings?.isEnabled ? "Pay" : "Book"}
              </Button>
            ) : (
              <Button
                onClick={handleNext}
                disabled={!canGoToNextStep || loading}
                isLoading={loading}
                variant="primary"
                className={`${styles.bookingPrimaryButton}${isNextShaking ? ` ${styles.nextButtonShake}` : ""}`}
              >
                Next
              </Button>
            )}
          </div>
        )}
      </div>

      <div className={styles.poweredBy}>
        Powered by{" "}
        <a href="https://barberium.app" target="_blank" rel="noopener noreferrer">
          Barberium
        </a>
      </div>
      
      {renderPaymentModal()}
      {renderSuccessModal()}
    </div>
  );
};

export default OnlineBookingPage;