import React, { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock3,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { claimInvite, fetchClaimInvite, type ClaimInvitePublic } from '../../api/claimApi';
import { SUBSCRIPTION_PRICE_USD, formatUsd } from '../../constants/pricing';
import { getPostOnboardingPath } from '../../constants/sidebarSections';
import PublicHeader from '../onlineBookingPage/PublicHeader';
import bookingStyles from '../onlineBookingPage/OnlineBookingPage.module.css';
import styles from './ClaimPage.module.css';

type PreviewStep = 0 | 1 | 2 | 3;

const DEMO_BARBERS = [
  { name: 'James Miller', avatar: '/claim/barber-james.webp' },
  { name: 'Alex King', avatar: '/claim/barber-alex.jpg' },
  { name: 'Ryan Lee', avatar: '/claim/barber-ryan.jpg' },
] as const;

const BarberiumNavLogo: React.FC = () => (
  <>
    <svg className={styles.brandIcon} viewBox="0 0 200 200" aria-hidden="true">
      <g transform="rotate(-20 100 100)"><polygon points="188,100 122,84 100,100 118,126" /></g>
      <g transform="rotate(110 100 100)"><polygon points="165,100 118,88 100,100 112,116" /></g>
      <g transform="rotate(220 100 100)"><polygon points="150,100 116,90 100,100 110,112" /></g>
    </svg>
    <span className={styles.brandWord}>barberium</span>
  </>
);

function tokenFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/claim\/([^/]+)\/?$/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

const ClaimPage: React.FC = () => {
  const location = useLocation();
  const token = tokenFromPath(location.pathname);
  const [invite, setInvite] = useState<ClaimInvitePublic | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [claimOpen, setClaimOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewStep, setPreviewStep] = useState<PreviewStep>(0);
  const [selectedService, setSelectedService] = useState(0);
  const [selectedBarber, setSelectedBarber] = useState(0);
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedTime, setSelectedTime] = useState('');
  const [previewBooked, setPreviewBooked] = useState(false);
  const emailId = useId();
  const passwordId = useId();

  useEffect(() => {
    if (!token) {
      setError('Missing invite token.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const data = await fetchClaimInvite(token);
        if (!cancelled) setInvite(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load invite.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!invite?.isValid) return;
    DEMO_BARBERS.forEach((barber) => {
      const img = new Image();
      img.src = barber.avatar;
    });
  }, [invite?.isValid]);

  useEffect(() => {
    if (!claimOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setClaimOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [claimOpen]);

  const handleClaimSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError('');

    if (!token) {
      setFormError('Missing invite token.');
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setFormError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      await claimInvite(token, email, password);
      window.location.href = getPostOnboardingPath();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not claim this invite.');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.statePage}>
        <span className={styles.brand} aria-label="Barberium">
          <BarberiumNavLogo />
        </span>
        <div className={styles.loadingCard}>
          <span className={styles.loadingSpinner} aria-hidden="true" />
          <h1>Preparing your booking page</h1>
          <p>Adding your shop details…</p>
        </div>
      </div>
    );
  }

  if (error || !invite) {
    return (
      <div className={styles.statePage}>
        <span className={styles.brand} aria-label="Barberium">
          <BarberiumNavLogo />
        </span>
        <div className={styles.stateCard}>
          <span className={styles.stateIcon}><X size={24} /></span>
          <h1>Invite unavailable</h1>
          <p>{error || 'This link is invalid.'}</p>
          <Link className={styles.stateLink} to="/onboarding">
            Start regular signup <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  const services = [
    { name: 'Signature haircut', description: 'Consultation, tailored cut and finish.', duration: '45 min', price: '40 USD' },
    { name: 'Haircut & beard', description: 'Complete haircut and beard shaping service.', duration: '1 hr', price: '58 USD' },
    { name: 'Beard shape-up', description: 'Clean lines, trim and hot towel finish.', duration: '30 min', price: '28 USD' },
  ];

  const barbers = DEMO_BARBERS;

  const days = [
    { weekday: 'Today', date: '17' },
    { weekday: 'Sat', date: '18' },
    { weekday: 'Sun', date: '19' },
    { weekday: 'Mon', date: '20' },
    { weekday: 'Tue', date: '21' },
  ];

  const times = ['9:00 AM', '10:30 AM', '12:00 PM', '2:30 PM', '4:00 PM', '5:30 PM'];

  const restartPreview = () => {
    setPreviewStep(0);
    setSelectedService(0);
    setSelectedBarber(0);
    setSelectedDay(0);
    setSelectedTime('');
    setPreviewBooked(false);
  };

  const canContinue =
    (previewStep === 0 && selectedService >= 0) ||
    (previewStep === 1 && selectedBarber >= 0) ||
    (previewStep === 2 && Boolean(selectedTime));

  const renderPreviewStep = () => {
    if (previewBooked) {
      return (
        <div className={styles.demoConfirmation}>
          <span className={styles.demoCheck}><Check size={25} /></span>
          <h2>Demo booking complete</h2>
          <p>This was only a preview. No real appointment was created.</p>
          <button type="button" onClick={restartPreview}>Try the flow again</button>
        </div>
      );
    }

    if (previewStep === 0) {
      return (
        <div className={bookingStyles.stepContainer}>
          <h2 className={bookingStyles.stepTitle}>Select services</h2>
          <div className={bookingStyles.servicesGrid}>
            {services.map((service, index) => (
              <button
                type="button"
                className={`${bookingStyles.serviceCard} ${styles.simulationCardButton} ${
                  selectedService === index ? bookingStyles.serviceCardSelected : ''
                }`}
                key={service.name}
                onClick={() => setSelectedService(index)}
              >
                <div className={bookingStyles.serviceCardHeader}>
                  <h3 className={bookingStyles.serviceName}>{service.name}</h3>
                  <p className={bookingStyles.serviceDescription}>{service.description}</p>
                </div>
                <div className={bookingStyles.serviceCardFooter}>
                  <span className={bookingStyles.serviceDuration}>⏱ {service.duration}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (previewStep === 1) {
      return (
        <div className={bookingStyles.stepContainer}>
          <h2 className={bookingStyles.stepTitle}>Select barber</h2>
          <div className={bookingStyles.barbersList}>
            {barbers.map((barber, index) => (
              <button
                type="button"
                className={`${bookingStyles.barberCard} ${styles.simulationCardButton} ${
                  selectedBarber === index ? bookingStyles.barberCardSelected : ''
                }`}
                key={barber.name}
                onClick={() => setSelectedBarber(index)}
              >
                <span className={bookingStyles.barberAvatar}>
                    <img
                    src={barber.avatar}
                    alt={barber.name}
                    width={48}
                    height={48}
                    loading="eager"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.src = '/default-avatar.svg';
                    }}
                  />
                </span>
                <span className={bookingStyles.barberInfo}>
                  <span className={bookingStyles.barberHeader}>
                    <span className={bookingStyles.barberName}>{barber.name}</span>
                    <span className={bookingStyles.barberPrice}>{services[selectedService].price}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (previewStep === 2) {
      return (
        <div className={bookingStyles.stepContainer}>
          <h2 className={bookingStyles.stepTitle}>Select date:</h2>
          <div className={styles.demoCalendar}>
            {days.map((day, index) => (
              <button
                type="button"
                className={`${bookingStyles.calendarDay} ${
                  selectedDay === index ? bookingStyles.calendarDaySelected : ''
                }`}
                key={`${day.weekday}-${day.date}`}
                onClick={() => {
                  setSelectedDay(index);
                  setSelectedTime('');
                }}
              >
                <span className={bookingStyles.calendarWeekday}>{day.weekday}</span>
                <span className={bookingStyles.calendarDate}>{day.date}</span>
              </button>
            ))}
          </div>
          <h2 className={bookingStyles.stepTitle}>Available time:</h2>
          <div className={bookingStyles.slotsGrid}>
            {times.map((time) => (
              <button
                type="button"
                className={`${bookingStyles.slotButton} ${
                  selectedTime === time ? bookingStyles.slotButtonSelected : ''
                }`}
                key={time}
                onClick={() => setSelectedTime(time)}
              >
                {time}
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className={bookingStyles.stepContainer}>
        <h2 className={bookingStyles.stepTitle}>Your booking</h2>
        <div className={bookingStyles.bookingSummary}>
          <h3>Appointment summary</h3>
          <div className={bookingStyles.summaryGrid}>
            <div className={bookingStyles.summaryItem}><span>Service</span><span>{services[selectedService].name}</span></div>
            <div className={bookingStyles.summaryItem}><span>Barber</span><span>{barbers[selectedBarber].name}</span></div>
            <div className={bookingStyles.summaryItem}><span>Date</span><span>{days[selectedDay].weekday}, July {days[selectedDay].date}</span></div>
            <div className={bookingStyles.summaryItem}><span>Time</span><span>{selectedTime}</span></div>
          </div>
          <div className={bookingStyles.summaryTotal}><span>Total</span><strong>{services[selectedService].price}</strong></div>
        </div>
        <p className={styles.demoNotice}>Preview mode — clicking below will not create a real booking.</p>
        <button className={styles.demoBookButton} type="button" onClick={() => setPreviewBooked(true)}>
          Book appointment
        </button>
      </div>
    );
  };

  const bookingPreview = (
    <div className={`${bookingStyles.pageContainer} ${styles.bookingPreviewPage}`}>
      <PublicHeader locationName={invite.shopName} address={invite.address} />
      <div className={bookingStyles.stepsContainer}>
        <div className={bookingStyles.progressTrack}>
          <div className={bookingStyles.progressFill} style={{ width: `${(previewStep + 1) * 25}%` }} />
        </div>
      </div>
      <div className={bookingStyles.content}>
        {renderPreviewStep()}
        {!previewBooked && previewStep < 3 && (
          <div className={styles.simulationActions}>
            <button
              type="button"
              className={styles.simulationBack}
              disabled={previewStep === 0}
              onClick={() => setPreviewStep((previewStep - 1) as PreviewStep)}
            >
              Back
            </button>
            <button
              type="button"
              className={styles.simulationNext}
              disabled={!canContinue}
              onClick={() => setPreviewStep((previewStep + 1) as PreviewStep)}
            >
              Next
            </button>
          </div>
        )}
        {!previewBooked && previewStep === 3 && (
          <button type="button" className={styles.summaryBack} onClick={() => setPreviewStep(2)}>
            ← Back to time
          </button>
        )}
      </div>
    </div>
  );

  const renderClaimForm = (instance: 'desktop' | 'mobile') => {
    const instanceEmailId = `${emailId}-${instance}`;
    const instancePasswordId = `${passwordId}-${instance}`;

    return (
    <form className={styles.claimForm} onSubmit={handleClaimSubmit}>
      <p className={styles.formLead}>
        This is going to be your page — with your team and your services. Don&apos;t let it slip
        through your fingers: add your email and password below.
      </p>

      <div className={styles.field}>
        <label htmlFor={instanceEmailId}>Email</label>
        <input
          id={instanceEmailId}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@yourshop.com"
          autoComplete="email"
          required
          disabled={submitting}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor={instancePasswordId}>Create password</label>
        <div className={styles.passwordField}>
          <input
            id={instancePasswordId}
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 6 characters"
            autoComplete="new-password"
            minLength={6}
            required
            disabled={submitting}
          />
          <button
            type="button"
            className={styles.passwordToggle}
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            disabled={submitting}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {formError && <p className={styles.formError} role="alert">{formError}</p>}

      <button className={styles.claimButton} type="submit" disabled={submitting}>
        {submitting ? 'Claiming…' : 'Claim my booking page'}
        {!submitting && <ArrowRight size={18} />}
      </button>

      <p className={styles.lifetimePriceNote}>
        <span className={styles.priceNow}>{formatUsd(SUBSCRIPTION_PRICE_USD)}/mo flat</span>
        {' '}— unlimited barbers, zero commission
      </p>
    </form>
    );
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <span className={styles.brand} aria-label="Barberium">
          <BarberiumNavLogo />
        </span>
      </header>

      {invite.isValid ? (
        <main className={styles.main}>
          <section className={styles.intro}>
            <div>
              <h1>Here&apos;s your site</h1>
              <p>
                See what it looks like once your actual services and barbers are in the picture.
              </p>
            </div>
          </section>

          <div className={styles.workspace}>
            <section className={styles.previewColumn} aria-label="Booking page preview">
              <div className={styles.browserFrame}>
                <div className={styles.previewChrome}>Demo data</div>
                {bookingPreview}
              </div>
            </section>

            <aside className={styles.formColumn}>
              {renderClaimForm('desktop')}
            </aside>
          </div>
        </main>
      ) : (
        <main className={styles.unavailableWrap}>
          <div className={styles.stateCard}>
            <span className={styles.stateIcon}><Clock3 size={24} /></span>
            <h1>{invite.message?.toLowerCase().includes('claimed') ? 'Page already claimed' : 'Invitation expired'}</h1>
            <p>{invite.message || 'This invitation can no longer be used.'}</p>
            <Link className={styles.stateLink} to="/onboarding">
              Start regular signup <ArrowRight size={16} />
            </Link>
          </div>
        </main>
      )}

      {invite.isValid && (
        <div className={styles.mobileClaimBar}>
          <button type="button" onClick={() => setClaimOpen(true)}>Claim page <ArrowRight size={17} /></button>
        </div>
      )}

      {claimOpen && (
        <div className={styles.overlay} role="presentation" onMouseDown={() => setClaimOpen(false)}>
          <div
            className={styles.bottomSheet}
            role="dialog"
            aria-modal="true"
            aria-label="Claim your booking page"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className={styles.sheetHandle} />
            <button className={styles.closeButton} type="button" aria-label="Close" onClick={() => setClaimOpen(false)}>
              <X size={20} />
            </button>
            {renderClaimForm('mobile')}
          </div>
        </div>
      )}
    </div>
  );
};

export default ClaimPage;
