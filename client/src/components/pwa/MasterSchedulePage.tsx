import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMasterAuth } from './MasterAuthContext';
import BackHeader from '../common/Header/BackHeader';
import styles from './MasterSchedulePage.module.css';
import MasterWeekView from './MasterWeekView';
import MasterDayView from './MasterDayView';
import MasterMonthView from './MasterMonthView';
import MasterBookingDetailsModal from './MasterBookingDetailsModal';
import MasterWalkInModal from './MasterWalkInModal';
import MasterBlockTimeModal from './MasterBlockTimeModal';
import OfflineBanner from './OfflineBanner';
import { useMasterWebSocket } from './useMasterWebSocket';
import { IoChevronBack, IoChevronForward } from 'react-icons/io5';
import {
  BookingStatus,
  type DaySchedule,
  type Booking,
  type Holiday
} from '../types';
import {
  masterApi,
  fetchLocationTimeZoneAsMaster,
  deleteMasterTimeBlock,
  type MasterTimeBlock,
} from '../../api/masterAuthApi';
import { LocationTime } from '../../utils/locationTime';
import { transformBackendBooking } from '../../utils/bookingTransform';
import { getDisplayPeriod, getPeriodRange } from '../schedule/shared/calendarUtils';
import { ScheduleSkeleton } from '../common/Skeleton';
import {
  buildScheduleCacheKey,
  cacheMasterSchedule,
  readCachedMasterSchedule,
} from '../../utils/masterScheduleCache';

const MasterSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { master, refreshMasterProfile } = useMasterAuth();
  
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [scheduleData, setScheduleData] = useState<DaySchedule[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewType, setViewType] = useState<'Day' | 'Week' | 'Month'>('Day');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [locationTime, setLocationTime] = useState<LocationTime | null>(null);
  const [showingCached, setShowingCached] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [timeBlocks, setTimeBlocks] = useState<MasterTimeBlock[]>([]);
  const [blockNotice, setBlockNotice] = useState<string | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  
  const isMountedRef = useRef<boolean>(true);
  const retryCountRef = useRef<number>(0);
  const maxRetries = 3;
  const isLoadingRef = useRef(false);
  const loadTimeoutRef = useRef<number | null>(null);

  // Завантажуємо часовий пояс локації майстра
  useEffect(() => {
    const loadTimeZone = async () => {
      if (!master?.locationId) return;
      try {
        const timeZone = await fetchLocationTimeZoneAsMaster(master.locationId);
        setLocationTime(new LocationTime(timeZone));
      } catch (error) {
        console.error('Failed to load location timezone:', error);
        setLocationTime(new LocationTime('America/New_York'));
      }
    };
    loadTimeZone();
  }, [master?.locationId]);

  useEffect(() => {
    if (!master) {
      navigate('/master/login');
    }
  }, [master, navigate]);

  useEffect(() => {
    const checkToken = async () => {
      const token = localStorage.getItem('masterToken');
      if (!token) {
        navigate('/master/login');
        return;
      }
      try {
        await refreshMasterProfile();
      } catch (err) {
        console.error('Error checking token:', err);
        navigate('/master/login');
      }
    };
    checkToken();
  }, [refreshMasterProfile, navigate]);


const { isConnected: wsConnected } = useMasterWebSocket(
  master?.id || 0,
  (message) => {
    switch (message.action) {
      case 'created':
        if (message.booking) {
          setBookings(prev => [...prev, message.booking!]);
        }
        break;
      case 'updated':
      case 'status_changed':
        if (message.booking) {
          setBookings(prev => prev.map(b => 
            b.id === message.booking!.id ? message.booking! : b
          ));
        }
        break;
      case 'deleted':
        if (message.bookingId) {
          setBookings(prev => prev.filter(b => b.id !== message.bookingId));
        }
        break;
    }
  }
);



  const getPeriodRangeWithTz = useCallback((date: Date, view: 'Day' | 'Week' | 'Month') => {
    if (!locationTime) {
      return getPeriodRange(date, view);
    }
    // With location timezone
    const year = locationTime.getFullYear(date);
    const month = locationTime.getMonth(date);
    const day = locationTime.getDate(date);
    
    let start: Date, end: Date;
    if (view === "Day") {
      start = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    } else if (view === "Week") {
      const dayOfWeek = new Date(year, month, day).getDay();
      const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
      const monday = new Date(Date.UTC(year, month, day + diffToMonday, 0, 0, 0, 0));
      start = monday;
      end = new Date(start);
      end.setUTCDate(start.getUTCDate() + 6);
      end.setUTCHours(23, 59, 59, 999);
    } else {
      start = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));
    }
    return { start, end };
  }, [locationTime]);

  const getDisplayPeriod = useCallback((date: Date, view: 'Day' | 'Week' | 'Month'): string => {
    if (!locationTime) {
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
    }

    if (view === 'Day') {
      const year = locationTime.getFullYear(date);
      const month = locationTime.getMonth(date);
      const day = locationTime.getDate(date);
      const monthName = new Date(year, month, 1).toLocaleDateString('en-US', { month: 'short' });
      const weekday = new Date(year, month, day).toLocaleDateString('en-US', { weekday: 'short' });
      return `${weekday}, ${monthName} ${day}`;
    }
    
    if (view === 'Week') {
      const start = new Date(date);
      const end = new Date(date);
      end.setDate(start.getDate() + 6);
      const startMonth = start.toLocaleDateString('en-US', { month: 'short' });
      const endMonth = end.toLocaleDateString('en-US', { month: 'short' });
      if (startMonth === endMonth) {
        return `${startMonth} ${start.getDate()} - ${end.getDate()}`;
      }
      return `${startMonth} ${start.getDate()} - ${endMonth} ${end.getDate()}`;
    }
    
    const year = locationTime.getFullYear(date);
    const month = locationTime.getMonth(date);
    return new Date(year, month, 1).toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  }, [locationTime, getPeriodRangeWithTz]);

  const applySchedulePayload = useCallback((data: any) => {
    if (!master) return;
    if (data.bookings && Array.isArray(data.bookings)) {
      const formattedBookings: Booking[] = data.bookings.map((item: any) => ({
        ...transformBackendBooking(item),
        masterId: item.masterId || master.id,
        locationId: master.locationId,
        master,
      }));
      setBookings(formattedBookings);
    }
    if (data.schedule && Array.isArray(data.schedule)) {
      const formattedSchedule: DaySchedule[] = data.schedule.map((day: any) => ({
        day: day.day,
        dayOfWeek: day.dayOfWeek,
        isWorking: day.isWorking,
        slots: day.slots?.map((slot: any) => ({
          id: slot.id,
          startTime: slot.startTime,
          endTime: slot.endTime
        })) || []
      }));
      setScheduleData(formattedSchedule);
    }
    if (data.holidays && Array.isArray(data.holidays)) {
      const formattedHolidays: Holiday[] = data.holidays.map((h: any) => ({
        id: h.id,
        name: h.name || h.reason || 'Holiday',
        date: new Date(h.date),
        isRecurring: h.isRecurring || false,
        locationId: h.locationId,
        isActive: h.isActive !== false
      }));
      setHolidays(formattedHolidays);
    } else {
      setHolidays([]);
    }
    if (data.timeBlocks && Array.isArray(data.timeBlocks)) {
      setTimeBlocks(
        data.timeBlocks.map((b: any) => ({
          id: b.id,
          startTime: b.startTime,
          endTime: b.endTime,
          reason: b.reason,
          createdAt: b.createdAt,
        }))
      );
    } else {
      setTimeBlocks([]);
    }
    if (data.timeZone && !locationTime) {
      setLocationTime(new LocationTime(data.timeZone));
    }
  }, [master, locationTime]);

  const loadFullScheduleData = useCallback(async (forceReload = false) => {
    if (!master) {
      setIsLoading(false);
      return;
    }
    
    if (isLoadingRef.current && !forceReload) return;
    isLoadingRef.current = true;
    setIsLoading(true);
    setError(null);

    const { start, end } = getPeriodRangeWithTz(selectedDate, viewType);
    const cacheKey = buildScheduleCacheKey(
      master.id,
      start.toISOString(),
      end.toISOString()
    );
    
    try {
      const url = `/api/master/MasterSchedule/full?startDate=${encodeURIComponent(start.toISOString())}&endDate=${encodeURIComponent(end.toISOString())}`;
      const response = await masterApi.fetchWithMasterAuth(url, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Failed to load schedule`);
      }
      
      const data = await response.json();
      applySchedulePayload(data);
      cacheMasterSchedule(cacheKey, data);
      setShowingCached(false);
      retryCountRef.current = 0;
    } catch (err) {
      console.error('❌ Error loading schedule:', err);
      const cached = readCachedMasterSchedule<any>(cacheKey);
      if (cached) {
        applySchedulePayload(cached.data);
        setShowingCached(true);
        setError(null);
        retryCountRef.current = 0;
      } else {
        retryCountRef.current++;
        if (retryCountRef.current >= maxRetries) {
          setError(`Failed to load schedule: ${err instanceof Error ? err.message : 'Unknown error'}`);
        } else {
          setError(`Loading error (attempt ${retryCountRef.current}/${maxRetries})`);
          if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current);
          loadTimeoutRef.current = window.setTimeout(() => {
            if (isMountedRef.current) {
              loadFullScheduleData(true);
            }
          }, 2000);
        }
        setBookings([]);
        setScheduleData([]);
        setHolidays([]);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
        isLoadingRef.current = false;
      }
    }
  }, [master, selectedDate, viewType, getPeriodRangeWithTz, applySchedulePayload]);

  useEffect(() => {
    isMountedRef.current = true;
    loadFullScheduleData();
    
    return () => {
      isMountedRef.current = false;
      if (loadTimeoutRef.current) {
        clearTimeout(loadTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isMountedRef.current || !master) return;
    
    if (loadTimeoutRef.current) {
      clearTimeout(loadTimeoutRef.current);
    }
    
    loadTimeoutRef.current = window.setTimeout(() => {
      loadFullScheduleData(true);
    }, 500);
    
    return () => {
      if (loadTimeoutRef.current) {
        clearTimeout(loadTimeoutRef.current);
      }
    };
  }, [selectedDate, viewType, master]);

  const handleDateChange = useCallback((direction: 'prev' | 'next') => {
    setSelectedDate(prevDate => {
      const newDate = new Date(prevDate);
      if (viewType === 'Day') newDate.setDate(prevDate.getDate() + (direction === 'next' ? 1 : -1));
      else if (viewType === 'Week') newDate.setDate(prevDate.getDate() + (direction === 'next' ? 7 : -7));
      else if (viewType === 'Month') newDate.setMonth(prevDate.getMonth() + (direction === 'next' ? 1 : -1));
      return newDate;
    });
  }, [viewType]);

  const handleBookingClick = (booking: Booking) => {
    setSelectedBooking(booking);
    setIsDetailsModalOpen(true);
  };

  const filteredBookings = useMemo(() => {
    if (!searchQuery.trim()) return bookings;
    const searchLower = searchQuery.toLowerCase();
    return bookings.filter(b =>
      (b.client?.fullName?.toLowerCase() || '').includes(searchLower) ||
      (b.client?.phoneNumber?.toLowerCase() || '').includes(searchLower) ||
      (b.customerName?.toLowerCase() || '').includes(searchLower) ||
      (b.customerPhone?.toLowerCase() || '').includes(searchLower)
    );
  }, [bookings, searchQuery]);

  const handleDeleteBlock = async (blockId: number) => {
    if (!window.confirm('Open these hours again for online booking?')) return;
    try {
      await deleteMasterTimeBlock(blockId);
      setTimeBlocks((prev) => prev.filter((b) => b.id !== blockId));
      setBlockNotice(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove blocked time');
    }
  };

  const renderCalendarView = () => {
    if (!master) return null;
    const baseProps = {
      bookings: filteredBookings,
      currentDate: selectedDate,
      onBookingClick: handleBookingClick,
      schedule: scheduleData,
      masterId: master.id,
      searchQuery: searchQuery,
      locationId: master.locationId,
      holidays: holidays,
      locationTime: locationTime || undefined
    };
    
    switch (viewType) {
      case 'Day':
        return (
          <MasterDayView
            {...baseProps}
            timeBlocks={timeBlocks}
            onBlockClick={(block) => void handleDeleteBlock(block.id)}
            onSwipeDate={handleDateChange}
          />
        );
      case 'Week':
        return (
          <MasterWeekView
            {...baseProps}
            onSwipeDate={handleDateChange}
          />
        );
      case 'Month':
        return <MasterMonthView {...baseProps} onMonthDayClick={(date) => {
          setSelectedDate(date);
          setViewType('Day');
        }} />;
      default:
        return (
          <MasterWeekView
            {...baseProps}
            onSwipeDate={handleDateChange}
          />
        );
    }
  };

  const handleRetry = () => {
    retryCountRef.current = 0;
    loadFullScheduleData(true);
  };

  const goToToday = () => setSelectedDate(new Date());

  if (!master) {
    return (
      <div className={styles.masterSchedulePage__loading}>
        <div className={styles.spinner}></div>
        <p>Checking authentication...</p>
        <button onClick={() => navigate('/master/login')} className={styles.masterSchedulePage__actionButton}>
          Sign in
        </button>
      </div>
    );
  }

  return (
    <div className={styles.masterSchedulePage}>
      <BackHeader
        title="My schedule"
        onBackClick={() => navigate('/master/dashboard')}
        searchActive={false}
        onSearchChange={setSearchQuery}
        searchQuery={searchQuery}
        showSearch={false}
      />
      <div className={styles.masterSchedulePage__offlineWrap}>
        <OfflineBanner showingCached={showingCached} />
      </div>
      <div className={styles.masterSchedulePage__controls}>
        <div className={styles.masterSchedulePage__periodNav}>
          <button
            type="button"
            onClick={() => handleDateChange('prev')}
            className={styles.masterSchedulePage__navArrow}
            aria-label="Previous"
          >
            <IoChevronBack />
          </button>
          <div className={styles.masterSchedulePage__periodText}>
            {getDisplayPeriod(selectedDate, viewType)}
            {viewType === 'Day' && new Date().toDateString() === selectedDate.toDateString() && (
              <span className={styles.masterSchedulePage__todayTag} onClick={goToToday}>Today</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleDateChange('next')}
            className={styles.masterSchedulePage__navArrow}
            aria-label="Next"
          >
            <IoChevronForward />
          </button>
          <button
            type="button"
            className={`${styles.masterSchedulePage__moreToggle} ${controlsOpen ? styles.masterSchedulePage__moreToggle_open : ''}`}
            onClick={() => setControlsOpen((open) => !open)}
            aria-expanded={controlsOpen}
            aria-label={controlsOpen ? 'Hide schedule options' : 'Show schedule options'}
          >
            {controlsOpen ? 'Hide' : 'More'}
            <span className={styles.masterSchedulePage__moreChevron} aria-hidden>
              {controlsOpen ? '▴' : '▾'}
            </span>
          </button>
        </div>

        {controlsOpen && (
          <div className={styles.masterSchedulePage__controlsPanel}>
            <div className={styles.masterSchedulePage__viewToggle}>
              {(['Day', 'Week', 'Month'] as const).map(v => (
                <button
                  key={v}
                  className={`${styles.masterSchedulePage__viewButton} ${viewType === v ? styles.masterSchedulePage__viewButton_active : ''}`}
                  onClick={() => setViewType(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <div className={styles.masterSchedulePage__actionGroup}>
              <button
                type="button"
                className={styles.masterSchedulePage__blockTime}
                onClick={() => setBlockOpen(true)}
              >
                Block time
              </button>
              <button
                type="button"
                className={styles.masterSchedulePage__walkIn}
                onClick={() => setWalkInOpen(true)}
              >
                Walk-in
              </button>
            </div>
            <p className={styles.masterSchedulePage__swipeHint}>
              Swipe left/right on the calendar to change {viewType === 'Week' ? 'week' : 'day'}
            </p>
          </div>
        )}
      </div>
      {blockNotice && (
        <div className={styles.masterSchedulePage__notice}>
          <p>{blockNotice}</p>
          <button type="button" onClick={() => setBlockNotice(null)}>OK</button>
        </div>
      )}
      {error && (
        <div className={styles.masterSchedulePage__error}>
          <p>{error}</p>
          <button onClick={handleRetry} disabled={isLoading}>Try again</button>
          <button onClick={() => setError(null)}>Close</button>
        </div>
      )}
      <div className={styles.masterSchedulePage__calendarContainer}>
        {isLoading ? (
          <ScheduleSkeleton />
        ) : (
          renderCalendarView()
        )}
      </div>
      {isDetailsModalOpen && selectedBooking && (
        <MasterBookingDetailsModal
          isOpen={isDetailsModalOpen}
          onClose={() => setIsDetailsModalOpen(false)}
          booking={selectedBooking}
          onBookingUpdated={(updated) => {
            setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
            setSelectedBooking(updated);
          }}
        />
      )}
      <MasterWalkInModal
        isOpen={walkInOpen}
        onClose={() => setWalkInOpen(false)}
        onCreated={() => void loadFullScheduleData(true)}
      />
      <MasterBlockTimeModal
        isOpen={blockOpen}
        selectedDate={selectedDate}
        onClose={() => setBlockOpen(false)}
        onCreated={(affectedBookings) => {
          void loadFullScheduleData(true);
          if (affectedBookings > 0) {
            setBlockNotice(
              `Hours blocked. ${affectedBookings} existing booking${affectedBookings === 1 ? '' : 's'} still on the calendar — call the client(s) to reschedule.`
            );
          }
        }}
      />
    </div>
  );
};

export default MasterSchedulePage;