import React, { useState, useEffect, useRef, useMemo } from 'react';
import { durationFromTimeRange, formatDurationMinutes } from '../../utils/durationFormat';
import { useNavigate } from 'react-router-dom';
import { useMasterAuth } from './MasterAuthContext';
import { fetchMasterBookings, fetchMasterHasPin, setMasterPin } from '../../api/masterAuthApi';
import { websocketClient } from '../../api/websocket';
import { type Booking, BookingStatus } from '../../components/types';
import { Calendar, LogOut, Plus } from 'lucide-react';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../config/apiBaseUrl';
import styles from './MasterDashboard.module.css';
import Skeleton from '../common/Skeleton/Skeleton';
import OfflineBanner from './OfflineBanner';
import MasterWalkInModal from './MasterWalkInModal';
import MasterBlockTimeModal from './MasterBlockTimeModal';
import MasterBookingDetailsModal from './MasterBookingDetailsModal';
import { useMasterPush } from '../../hooks/useMasterPush';
import {
  buildScheduleCacheKey,
  cacheMasterSchedule,
  readCachedMasterSchedule,
} from '../../utils/masterScheduleCache';
import { updateMasterDeviceAuth } from '../../utils/masterDeviceAuth';

const MasterDashboard: React.FC = () => {
  const { master, logout, refreshMasterProfile } = useMasterAuth();
  const navigate = useNavigate();
  const push = useMasterPush(!!master);
  const [shouldReload, setShouldReload] = useState(false);
  const [todayBookings, setTodayBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showingCached, setShowingCached] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockNotice, setBlockNotice] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [pinDraft, setPinDraft] = useState('');
  const [pinMessage, setPinMessage] = useState<string | null>(null);
  const [hasPin, setHasPin] = useState(false);
  const loadingRef = useRef(false);

  useEffect(() => {
    if (!master) return;
    void refreshMasterProfile();
    void fetchMasterHasPin().then((value) => {
      setHasPin(value);
      updateMasterDeviceAuth({ hasPinHint: value });
    });
  }, [master?.id, refreshMasterProfile]);

  useEffect(() => {
    if (!master) return;
    const timer = setTimeout(() => {
      loadDashboardData();
    }, 100);
    return () => clearTimeout(timer);
  }, [master]);

  useEffect(() => {
    if (!master) return;

    websocketClient.setRole('master');
    void websocketClient.ensureConnection();

    const unsubscribe = websocketClient.subscribe((message) => {
      if (
        message.action === 'created' ||
        message.action === 'updated' ||
        message.action === 'status_changed' ||
        message.action === 'deleted'
      ) {
        setShouldReload(true);
      }
    });

    return () => unsubscribe();
  }, [master]);

  useEffect(() => {
    if (shouldReload) {
      loadDashboardData();
      setShouldReload(false);
    }
  }, [shouldReload]);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      logout();
      navigate('/master/login', { replace: true });
    } catch {
      navigate('/master/login', { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  const loadDashboardData = async () => {
    if (!master || loadingRef.current) return;
    loadingRef.current = true;
    setIsLoading(true);
    setError(null);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const cacheKey = buildScheduleCacheKey(
      master.id,
      todayStart.toISOString(),
      todayEnd.toISOString()
    );

    try {
      const allBookings = await fetchMasterBookings(
        todayStart.toISOString(),
        todayEnd.toISOString()
      );
      setTodayBookings(allBookings);
      setShowingCached(false);
      cacheMasterSchedule(cacheKey, allBookings);
    } catch (err) {
      const cached = readCachedMasterSchedule<Booking[]>(cacheKey);
      if (cached) {
        setTodayBookings(cached.data);
        setShowingCached(true);
        setError(null);
      } else {
        console.error('Error loading data:', err);
        setError('Failed to load data');
      }
    } finally {
      setIsLoading(false);
      loadingRef.current = false;
    }
  };

  const { currentBooking, upcomingBookings, summary } = useMemo(() => {
    const now = Date.now();
    const active = todayBookings.filter((b) => b.status !== BookingStatus.Cancelled);
    const current =
      active.find((b) => {
        const start = new Date(b.startTime).getTime();
        const end = new Date(b.endTime).getTime();
        return start <= now && end > now && b.status !== BookingStatus.NoShow;
      }) || null;
    const upcoming = active
      .filter((b) => new Date(b.startTime).getTime() > now && b.status !== BookingStatus.NoShow)
      .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    const completed = todayBookings.filter((b) => b.status === BookingStatus.Completed).length;
    const remaining = upcoming.length + (current ? 1 : 0);
    const revenue = todayBookings
      .filter((b) => b.status === BookingStatus.Completed)
      .reduce((sum, b) => sum + (b.totalPrice || 0), 0);
    return {
      currentBooking: current,
      upcomingBookings: upcoming,
      summary: {
        total: active.length,
        completed,
        remaining,
        revenue,
      },
    };
  }, [todayBookings]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDuration = (startTime: string, endTime: string) =>
    formatDurationMinutes(durationFromTimeRange(startTime, endTime));

  const avatarUrl = resolveMediaUrl(master?.avatarUrl, DEFAULT_AVATAR_PATH);
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  const handleSavePin = async () => {
    setPinMessage(null);
    try {
      await setMasterPin(pinDraft);
      setHasPin(true);
      setPinDraft('');
      setPinMessage('PIN saved — you can sign in without scanning QR');
      updateMasterDeviceAuth({ hasPinHint: true });
    } catch (err) {
      setPinMessage(err instanceof Error ? err.message : 'Failed to save PIN');
    }
  };

  const renderBookingCard = (booking: Booking, highlight?: boolean) => (
    <button
      key={booking.id}
      type="button"
      className={`${styles.upcomingItem} ${highlight ? styles.nextItem : ''} ${styles.bookingButton}`}
      onClick={() => setSelectedBooking(booking)}
    >
      <div className={styles.upcomingTime}>
        <span className={styles.timeValue}>{formatTime(booking.startTime)}</span>
        <span className={styles.duration}>
          {formatDuration(booking.startTime, booking.endTime)}
        </span>
      </div>
      <div className={styles.upcomingInfo}>
        <strong className={styles.clientName}>
          {booking.client?.fullName || booking.customerName}
        </strong>
        <span className={styles.clientPhone}>
          {booking.client?.phoneNumber || booking.customerPhone}
        </span>
        <div className={styles.upcomingServices}>
          {booking.bookingServices?.slice(0, 2).map((service, idx) => (
            <span key={idx} className={styles.serviceTag}>
              {service.serviceName}
            </span>
          ))}
          {booking.bookingServices && booking.bookingServices.length > 2 && (
            <span className={styles.moreTag}>
              +{booking.bookingServices.length - 2}
            </span>
          )}
        </div>
        <div className={styles.totalPrice}>{booking.totalPrice} USD</div>
      </div>
      <span className={`${styles.statusBadge} ${styles[booking.status.toLowerCase()]}`}>
        {booking.status}
      </span>
    </button>
  );

  return (
    <div className={styles.dashboard}>
      <OfflineBanner showingCached={showingCached} />
      <header className={styles.header}>
        <div className={styles.headerMain}>
          <img
            src={avatarUrl}
            alt={master?.name || 'Master'}
            className={styles.headerAvatar}
            onError={(e) => {
              e.currentTarget.src = DEFAULT_AVATAR_PATH;
            }}
          />
          <div className={styles.headerTitle}>
            <h1 className={styles.welcomeTitle}>{master?.name || 'Barber'}</h1>
            <p className={styles.date}>{todayLabel}</p>
          </div>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={styles.scheduleButton}
            onClick={() => navigate('/master/schedule')}
          >
            <Calendar size={18} strokeWidth={2.25} />
            <span>My schedule</span>
          </button>
          <button
            type="button"
            className={styles.walkInButton}
            onClick={() => setWalkInOpen(true)}
          >
            <Plus size={18} strokeWidth={2.25} />
            <span>Walk-in</span>
          </button>
        </div>
        <button
          type="button"
          className={styles.blockTimeButton}
          onClick={() => setBlockOpen(true)}
        >
          Block time / leave early
        </button>
      </header>

      <main className={styles.content}>
        {blockNotice && (
          <div className={styles.blockNotice}>
            <p>{blockNotice}</p>
            <button type="button" onClick={() => setBlockNotice(null)}>OK</button>
          </div>
        )}
        <section className={styles.summaryRow}>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{summary.remaining}</span>
            <span className={styles.summaryLabel}>Left today</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>{summary.completed}</span>
            <span className={styles.summaryLabel}>Done</span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryValue}>${summary.revenue}</span>
            <span className={styles.summaryLabel}>Revenue</span>
          </div>
        </section>

        {currentBooking && (
          <section className={styles.upcomingCard}>
            <div className={styles.cardHeader}>
              <h2 className={styles.cardTitle}>Now</h2>
            </div>
            {renderBookingCard(currentBooking, true)}
          </section>
        )}

        <section className={styles.upcomingCard}>
          <div className={styles.cardHeader}>
            <h2 className={styles.cardTitle}>Upcoming today</h2>
          </div>

          {isLoading ? (
            <div className={styles.loadingList}>
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className={styles.loadingItem}>
                  <Skeleton width={64} height={40} />
                  <div className={styles.loadingDetails}>
                    <Skeleton width="70%" height={14} />
                    <Skeleton width="45%" height={12} />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className={styles.errorState}>
              <p>{error}</p>
              <button type="button" onClick={loadDashboardData} className={styles.retryButton}>
                Try again
              </button>
            </div>
          ) : upcomingBookings.length > 0 ? (
            <div className={styles.upcomingList}>
              {upcomingBookings.map((booking, index) =>
                renderBookingCard(booking, !currentBooking && index === 0)
              )}
            </div>
          ) : (
            <div className={styles.emptyList}>
              <div className={styles.noAppointmentsIcon} aria-hidden>
                📅
              </div>
              <h3>{currentBooking ? 'No more after this' : 'No more appointments'}</h3>
              <p>You're all clear for the rest of today</p>
            </div>
          )}
        </section>

        {push.supported && (
          <section className={styles.settingsCard}>
            <h2 className={styles.cardTitle}>Notifications</h2>
            <p className={styles.settingsText}>
              Get alerts for new and cancelled bookings when the app is closed.
            </p>
            {push.isSubscribed ? (
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={push.isBusy}
                onClick={() => void push.disablePush()}
              >
                Disable push
              </button>
            ) : (
              <button
                type="button"
                className={styles.scheduleButton}
                disabled={push.isBusy}
                onClick={() => void push.enablePush()}
              >
                Enable push notifications
              </button>
            )}
            {push.error && <p className={styles.settingsError}>{push.error}</p>}
          </section>
        )}

        <section className={styles.settingsCard}>
          <h2 className={styles.cardTitle}>Device PIN</h2>
          <p className={styles.settingsText}>
            {hasPin
              ? 'PIN is set. You can change it below for re-login without QR.'
              : 'Set a 4–6 digit PIN to sign in again without scanning QR.'}
          </p>
          <div className={styles.pinRow}>
            <input
              className={styles.pinInput}
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={pinDraft.length < 4}
              onClick={() => void handleSavePin()}
            >
              Save PIN
            </button>
          </div>
          {pinMessage && <p className={styles.settingsText}>{pinMessage}</p>}
        </section>
      </main>

      <footer className={styles.footer}>
        <button
          type="button"
          className={styles.logoutButton}
          onClick={handleLogout}
          disabled={isLoggingOut}
        >
          <LogOut size={18} strokeWidth={2.25} />
          <span>{isLoggingOut ? 'Logging out…' : 'Log out'}</span>
        </button>
      </footer>

      <MasterWalkInModal
        isOpen={walkInOpen}
        onClose={() => setWalkInOpen(false)}
        onCreated={() => void loadDashboardData()}
      />

      <MasterBlockTimeModal
        isOpen={blockOpen}
        onClose={() => setBlockOpen(false)}
        onCreated={(affectedBookings) => {
          if (affectedBookings > 0) {
            setBlockNotice(
              `Hours blocked. ${affectedBookings} existing booking${affectedBookings === 1 ? '' : 's'} still on the calendar — call the client(s) to reschedule.`
            );
          } else {
            setBlockNotice('Hours blocked — clients can no longer book this time online.');
          }
        }}
      />

      {selectedBooking && (
        <MasterBookingDetailsModal
          isOpen={!!selectedBooking}
          onClose={() => setSelectedBooking(null)}
          booking={selectedBooking}
          onBookingUpdated={(updated) => {
            setTodayBookings((prev) =>
              prev.map((b) => (b.id === updated.id ? updated : b))
            );
            setSelectedBooking(updated);
          }}
        />
      )}
    </div>
  );
};

export default MasterDashboard;
