import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useWebSocket } from '../WebSocketContext';
import type { WebSocketMessage } from '../../../api/websocket';
import { IoChevronBack, IoChevronForward, IoAdd, IoChevronDown } from 'react-icons/io5';
import styles from './SchedulePage.module.css';
import Header from '../../common/Header/Header';
import { FaPlus } from 'react-icons/fa';
import Button from '../../common/Button/Button';
import DayView from '../DayView/DayView';
import WeekView from '../WeekView/WeekView';
import MonthView from '../MonthView/MonthView';
import BookingModal from '../BookingModal/BookingModal';
import { fetchAllHolidays } from '../../../api/holidayApi';
import BookingDetailsModal from '../BookingDetailsModal/BookingDetailsModal';
import { LocationTime } from '../../../utils/locationTime';
import {
  type Master,
  type MasterListModel,
  type Booking,
  BookingStatus,
  type BookingCreateUpdatePayload,
  type Service,
  type DaySchedule,
  type Holiday
} from '../../types';
import { fetchMasterList } from '../../../api/masterApi';
import { fetchServices } from '../../../api/serviceApi';
import { fetchBookings, createBooking, updateBookingStatus, updateBooking } from '../../../api/bookingApi';
import { transformBackendBooking } from '../../../utils/bookingTransform';
import { fetchCurrentLocation } from '../../../api/locationApi';
import { ScheduleSkeleton } from '../../common/Skeleton';

type CalendarView = 'Day' | 'Week' | 'Month';

const transformMasterListToMaster = (masterList: MasterListModel[]): Master[] => {
  return masterList.map(master => ({
    ...master,
    workSchedule: [],
    servicePricing: [],
    login: '',
    locationId: '',
    location: undefined
  }));
};

const SchedulePage: React.FC = () => {
  const [view, setView] = useState<CalendarView>('Day');
  const [currentLocationId, setCurrentLocationId] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedMasterId, setSelectedMasterId] = useState<number | null>(null);
  const [masters, setMasters] = useState<Master[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [locationSchedule, setLocationSchedule] = useState<DaySchedule[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isLoadingLocation, setIsLoadingLocation] = useState(true);
  const { subscribe } = useWebSocket();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [locationTime, setLocationTime] = useState<LocationTime | null>(null);
  
  const justCreatedRef = useRef(false);
  const locationTimeRef = useRef<LocationTime | null>(null);
const deleteTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
// SchedulePage.tsx - додайте цю функцію

const handleBookingDeleted = useCallback((deletedBookingId: string) => {
  setBookings(prev => prev.filter(b => b.id !== deletedBookingId));
  
  // Якщо видалене бронювання було відкрите в модалці - закриваємо
  if (selectedBooking?.id === deletedBookingId) {
    setIsDetailsModalOpen(false);
    setSelectedBooking(null);
  }
}, [selectedBooking?.id]);
  const createTemporaryBooking = useCallback((
    masterId: number,
    master: Master,
    time: Date
  ): Booking => {
    const startTime = new Date(time);
    
    return {
      id: '',
      clientId: 0,
      client: null,
      startTime: startTime.toISOString(),
      endTime: new Date(startTime.getTime() + 60 * 60 * 1000).toISOString(),
      masterId,
      master,
      customerName: '',
      customerPhone: '',
      locationId: currentLocationId || master.locationId || '',
      totalPrice: 0,
      status: BookingStatus.Pending,
      bookingServices: [],
      services: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }, [currentLocationId]);
  
  const getPeriodRange = useCallback((date: Date, view: CalendarView) => {
    const d = new Date(date);
    let start: Date, end: Date;
    if (view === "Day") {
      start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
    } else if (view === "Week") {
      const dayOfWeek = d.getDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(d);
      monday.setDate(d.getDate() + diffToMonday);
      start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 0, 0, 0, 0);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
    } else {
      start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0);
      end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
    }
    return { start, end };
  }, []);

  const loadHolidays = useCallback(async () => {
    try {
      const { start, end } = getPeriodRange(currentDate, view);
      if (!start || !end) return;
      const startIso = start.toISOString();
      const endIso = end.toISOString();
      const fetchedHolidays = await fetchAllHolidays(startIso, endIso);
      setHolidays(fetchedHolidays);
    } catch (error) {
      console.error('Error loading holidays:', error);
    }
  }, [currentDate, view, getPeriodRange]);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  useEffect(() => {
    const loadTimeZone = async () => {
      if (currentLocationId) {
        try {
          const location = await fetchCurrentLocation();
          const lt = new LocationTime(location.timeZone);
          setLocationTime(lt);
          locationTimeRef.current = lt;
        } catch (error) {
          console.error('Failed to load timezone:', error);
        }
      }
    };
    loadTimeZone();
  }, [currentLocationId]);

  useEffect(() => {
    const unsubscribe = subscribe((message: WebSocketMessage) => {
      // Спеціальна обробка для deleted повідомлень - НІКОЛИ НЕ ІГНОРУЄМО
      if (message.action === 'deleted') {
        if (message.bookingId) {
          const bookingIdStr = String(message.bookingId);
          setBookings(prev => prev.filter(b => b.id !== bookingIdStr));
          
          if (selectedBooking?.id === bookingIdStr) {
            // Затримуємо закриття модалки, щоб уникнути конфліктів
            setTimeout(() => {
              setIsDetailsModalOpen(false);
              setSelectedBooking(null);
            }, 100);
          }
        }
        return; // Виходимо після обробки deleted
      }
      
      // Для інших типів повідомлень - перевіряємо умови
      if (isModalOpen || isDetailsModalOpen) return;

      if ((message.action === 'created' || message.action === 'updated') && justCreatedRef.current) {
        return;
      }
      switch (message.action) {
        case 'created':
          if (message.booking) {
            const booking = transformBackendBooking(message.booking);
            setBookings(prev => {
              if (prev.some(b => b.id === booking.id)) {
                return prev;
              }
              const updated = [...prev, booking];
              return updated.sort((a, b) => 
                new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
              );
            });
          }
          break;
        case 'updated':
        case 'status_changed':
          if (message.booking) {
            const booking = transformBackendBooking(message.booking);
            setBookings(prev => 
              prev.map(b => b.id === booking.id ? booking : b)
            );
          }
          break;
        // deleted вже оброблено вище
      }
    });
    
    return () => {
      unsubscribe();
      if (deleteTimeoutRef.current) {
        clearTimeout(deleteTimeoutRef.current);
      }
    };
  }, [subscribe, selectedBooking, isModalOpen, isDetailsModalOpen]);

  const getDisplayPeriod = (date: Date, view: CalendarView): string => {
    const { start, end } = getPeriodRange(date, view);
    if (view === 'Day') {
      return start.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric'
      });
    }
    if (view === 'Week') {
      const options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' };
      return `${start.toLocaleDateString('en-US', options)} - ${end.toLocaleDateString('en-US', options)}`;
    }
    return start.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  };

  const handleDateChange = (direction: 'prev' | 'next') => {
    setCurrentDate(prevDate => {
      const newDate = new Date(prevDate);
      if (view === 'Day') newDate.setDate(prevDate.getDate() + (direction === 'next' ? 1 : -1));
      else if (view === 'Week') newDate.setDate(prevDate.getDate() + (direction === 'next' ? 7 : -7));
      else if (view === 'Month') newDate.setMonth(prevDate.getMonth() + (direction === 'next' ? 1 : -1));
      return newDate;
    });
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  const refreshBookings = useCallback(async () => {
    try {
      const { start, end } = getPeriodRange(currentDate, view);
      const masterIdForApi = selectedMasterId !== null ? selectedMasterId : undefined;
      const fetchedBookings = await fetchBookings(
        start.toISOString(),
        end.toISOString(),
        masterIdForApi
      );
      setBookings(fetchedBookings);
    } catch (error) {
      console.error('Error loading bookings:', error);
    }
  }, [currentDate, view, selectedMasterId, getPeriodRange]);

  const loadLocationSchedule = useCallback(async () => {
    try {
      setIsLoadingLocation(true);
      const locationSettings = await fetchCurrentLocation();
      setCurrentLocationId(locationSettings.id);
      const schedule = locationSettings.schedule || [];
      setLocationSchedule(schedule);
    } catch (error) {
      console.error('Error loading schedule:', error);
      setLocationSchedule([]);
    } finally {
      setIsLoadingLocation(false);
    }
  }, []);

  useEffect(() => {
    const loadData = async () => {
      try {
        const [masterData, serviceData] = await Promise.all([
          fetchMasterList(),
          fetchServices(),
          loadLocationSchedule()
        ]);
        const transformedMasters = transformMasterListToMaster(masterData);
        setMasters(transformedMasters);
        setServices(serviceData);
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    loadData();
  }, [loadLocationSchedule]);

  useEffect(() => {
    refreshBookings();
  }, [refreshBookings]);

  const handleBookingClick = (booking: Booking) => {
    setSelectedBooking(booking);
    setIsDetailsModalOpen(true);
  };
const handleBookingUpdated = useCallback((updatedBooking: Booking) => {
    refreshBookings();
    
    // Оновлюємо selectedBooking якщо потрібно
    if (selectedBooking?.id === updatedBooking.id) {
        // Оскільки ми оновили весь список, знайдемо свіже бронювання
        const freshBooking = bookings.find(b => b.id === updatedBooking.id);
        if (freshBooking) {
            setSelectedBooking(freshBooking);
        }
    }
}, [refreshBookings, selectedBooking, bookings]);
  const handleCellClick = (time: Date, masterId: number | null) => {
    if (masterId === null) {
      if (masters.length > 0) {
        masterId = masters[0].id;
      } else {
        alert('Please add masters first');
        return;
      }
    }
    
    const master = masters.find(m => m.id === masterId);
    if (!master) return;
    
    // Використовуємо time як є
    const tempBooking = createTemporaryBooking(masterId, master, time);
    setSelectedBooking(tempBooking);
    setIsModalOpen(true);
  };

  const handleSaveBooking = async (payload: BookingCreateUpdatePayload, bookingId?: string | number) => {
    try {
      const fullPayload = {
        ...payload,
        customerName: payload.customerName || '',
        customerPhone: payload.customerPhone || '',
      };
      
      const stringBookingId = bookingId?.toString();
      let savedBooking: Booking | null = null;
      
      if (stringBookingId && stringBookingId.trim() !== '') {
        savedBooking = await updateBooking(stringBookingId, fullPayload);
      } else {
        savedBooking = await createBooking(fullPayload);
        
        if (savedBooking) {
          const newBooking = savedBooking;
          setBookings(prev => {
            if (prev.some(b => b.id === newBooking.id)) {
              return prev;
            }
            const updated = [...prev, newBooking];
            return updated.sort((a, b) => 
              new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
            );
          });
        }
      }
      
      setIsModalOpen(false);
      setIsDetailsModalOpen(false);
      setSelectedBooking(null);
      
      justCreatedRef.current = true;
      
      // Скидаємо justCreatedRef через 2 секунди
      setTimeout(() => {
        justCreatedRef.current = false;
      }, 2000);
      
      // Оновлюємо список бронювань
      setTimeout(() => {
        refreshBookings();
      }, 500);
      
    } catch (e) {
      alert('Error saving booking: ' + (e instanceof Error ? e.message : String(e)));
      console.error(e);
    }
  };

  const handleStatusUpdate = async (status: BookingStatus) => {
    if (!selectedBooking) return;
    
    if (status === BookingStatus.NoShow) {
      const confirmCharge = window.confirm(
        `Are you sure? This will charge a penalty of $${selectedBooking.authorizedAmount || 10} from the client's card.`
      );
      if (!confirmCharge) return;
    }
    
    try {
      await updateBookingStatus(selectedBooking.id, status);
      setIsDetailsModalOpen(false);
      
      setTimeout(() => {
        refreshBookings();
      }, 500);
      
    } catch (e: any) {
      alert(e.message || 'Error changing status');
    }
  };

  const handleMonthDayClick = (date: Date) => {
    setCurrentDate(date);
    setView('Day');
  };

  const desktopAddBookingButton = (
    <Button onClick={() => handleCellClick(new Date(), selectedMasterId)} size="small">
      <IoAdd style={{ marginRight: '4px' }} /> Add booking
    </Button>
  );

  const renderCalendarView = () => {
    const filteredBookings = currentLocationId 
      ? bookings.filter(b => b.locationId === currentLocationId)
      : [];
    
    const baseProps = {
      bookings: filteredBookings,
      masters,
      currentDate,
      selectedMasterId,
      onBookingClick: handleBookingClick,
      holidays,
      locationId: currentLocationId ?? undefined,
      locationTime: locationTime || undefined
    };
    
    switch (view) {
      case 'Day':
        return (
          <DayView
            {...baseProps}
            onCellClick={handleCellClick}
            schedule={locationSchedule}
          />
        );
      case 'Week':
        return (
          <WeekView
            {...baseProps}
            onCellClick={handleCellClick}
            schedule={locationSchedule}
          />
        );
      case 'Month':
        return (
          <MonthView
            {...baseProps}
            onMonthDayClick={handleMonthDayClick}
          />
        );
      default:
        return null;
    }
  };

  const safeHandleStatusUpdate = (status: string) => {
    if (Object.values(BookingStatus).includes(status as BookingStatus)) {
      handleStatusUpdate(status as BookingStatus);
    } else {
      console.error(`Invalid status: ${status}`);
    }
  };

  if (isLoadingLocation) {
    return (
      <div className={styles.schedulePage}>
        <Header
          title="Schedule"
          desktopAction={desktopAddBookingButton}
        />
        <ScheduleSkeleton />
      </div>
    );
  }

  return (
    <div className={styles.schedulePage}>
      <Header
        title="Schedule"
        desktopAction={desktopAddBookingButton}
      />
      
      <div className={styles.schedulePage__controls}>
        <div className={styles.schedulePage__viewToggle}>
          {(['Day', 'Week', 'Month'] as CalendarView[]).map(v => (
            <button
              key={v}
              className={`${styles.schedulePage__viewButton} ${view === v ? styles['schedulePage__viewButton_active'] : ''}`}
              onClick={() => setView(v)}
            >
              {v === 'Day' ? 'Day' : v === 'Week' ? 'Week' : 'Month'}
            </button>
          ))}
        </div>
        <div className={styles.schedulePage__periodNav}>
          <button onClick={() => handleDateChange('prev')} className={styles.schedulePage__navArrow}>
            <IoChevronBack />
          </button>
          <div className={styles.schedulePage__periodText}>
            {getDisplayPeriod(currentDate, view)}
            {view === 'Day' && new Date().toDateString() === currentDate.toDateString() && (
              <span
                className={styles.schedulePage__todayTag}
                onClick={goToToday}
              >
                Today
              </span>
            )}
          </div>
          <button onClick={() => handleDateChange('next')} className={styles.schedulePage__navArrow}>
            <IoChevronForward />
          </button>
        </div>
        <div className={styles.schedulePage__masterFilter}>
          <div className={styles.schedulePage__selectWrapper}>
            <select
              className={styles.schedulePage__masterSelect}
              value={selectedMasterId ?? 'all'}
              onChange={e => setSelectedMasterId(e.target.value === 'all' ? null : Number(e.target.value))}
            >
              <option value="all">All Barbers</option>
              {masters.map(m => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <IoChevronDown className={styles.schedulePage__selectArrow} />
          </div>
        </div>
      </div>

      <div className={styles.schedulePage__calendarContainer}>
        {renderCalendarView()}
      </div>

      <div className={styles.schedulePage__floatingButton}>
        <Button
          variant="floating"
          onClick={() => handleCellClick(new Date(), selectedMasterId)}
        >
          <FaPlus />
        </Button>
      </div>

      {isModalOpen && (
        <BookingModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveBooking}
          masters={masters}
          services={services}
          initialBooking={selectedBooking}
          locationId={currentLocationId || selectedBooking?.locationId || ''}
          holidays={holidays}
          locationTime={locationTime || undefined}
          schedule={locationSchedule}
        />
      )}

    {isDetailsModalOpen && selectedBooking && (
  <BookingDetailsModal
    isOpen={isDetailsModalOpen}
    onClose={() => setIsDetailsModalOpen(false)}
    booking={selectedBooking}
    onStatusUpdate={safeHandleStatusUpdate}
    onEdit={() => {
      setIsDetailsModalOpen(false);
      setIsModalOpen(true);
    }}
    onBookingDeleted={handleBookingDeleted}
    onBookingUpdated={handleBookingUpdated}
    locationTime={locationTime || undefined}
    holidays={holidays}
    schedule={locationSchedule}
  />
)}
    </div>
  );
};

export default SchedulePage;