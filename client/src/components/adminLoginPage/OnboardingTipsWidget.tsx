import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown, Check, ListChecks, X } from 'lucide-react';
import { fetchServices } from '../../api/serviceApi';
import { fetchMasterList } from '../../api/masterApi';
import styles from './OnboardingTipsWidget.module.css';

const TIPS_REFRESH_EVENT = 'onboarding-tips-refresh';

const HIDDEN_ROUTES = ['/login', '/onboarding', '/forgot-password', '/reset-password'];

const STEPS = [
  { id: 'services', path: '/services', label: 'Add your services' },
  {
    id: 'masters',
    path: '/masters',
    label: 'Add your barbers',
    hint: 'Select services for each barber',
  },
] as const;

type StepId = (typeof STEPS)[number]['id'];

interface SetupProgress {
  hasServices: boolean;
  hasMasters: boolean;
}

const EMPTY_PROGRESS: SetupProgress = { hasServices: false, hasMasters: false };

const isStepCompleted = (stepId: StepId, progress: SetupProgress): boolean => {
  if (stepId === 'services') return progress.hasServices;
  if (stepId === 'masters') return progress.hasMasters;
  return false;
};

export const dispatchOnboardingTipsRefresh = () => {
  window.dispatchEvent(new CustomEvent(TIPS_REFRESH_EVENT));
};

interface OnboardingTipsWidgetProps {
  forceShow?: boolean;
}

const OnboardingTipsWidget: React.FC<OnboardingTipsWidgetProps> = ({ forceShow }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isVisible, setIsVisible] = useState(false);
  const [isExpanded, setIsExpanded] = useState(
    () => localStorage.getItem('hasSeenOnboardingTips') !== 'true',
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [progress, setProgress] = useState<SetupProgress>(EMPTY_PROGRESS);

  const checkShouldShow = useCallback((): boolean => {
    if (HIDDEN_ROUTES.includes(location.pathname)) {
      return false;
    }

    const isAuthenticated = !!localStorage.getItem('accessToken');
    const onboardingCompleted = localStorage.getItem('onboardingCompleted') === 'true';
    const showOnboardingTips = localStorage.getItem('showOnboardingTips') === 'true';
    const hasSeenTips = localStorage.getItem('hasSeenOnboardingTips') === 'true';
    const isExpertSetup = localStorage.getItem('expertSetup') === 'true';

    return (
      isAuthenticated &&
      onboardingCompleted &&
      showOnboardingTips &&
      isExpertSetup !== true &&
      (!hasSeenTips || forceShow === true)
    );
  }, [location.pathname, forceShow]);

  const loadProgress = useCallback(async () => {
    if (!localStorage.getItem('accessToken')) {
      return;
    }

    try {
      const [services, masters] = await Promise.all([fetchServices(), fetchMasterList()]);
      setProgress({
        hasServices: services.length > 0,
        hasMasters: masters.length > 0,
      });
    } catch {
      // Keep previous progress on transient API errors.
    }
  }, []);

  useEffect(() => {
    setIsVisible(checkShouldShow());
  }, [checkShouldShow, refreshKey]);

  useEffect(() => {
    if (!isVisible) {
      return;
    }

    void loadProgress();
  }, [isVisible, loadProgress, location.pathname, refreshKey]);

  useEffect(() => {
    const bumpRefresh = () => setRefreshKey((prev) => prev + 1);

    const handleStorageChange = (e: StorageEvent) => {
      if (
        e.key === 'showOnboardingTips' ||
        e.key === 'onboardingCompleted' ||
        e.key === 'hasSeenOnboardingTips' ||
        e.key === 'expertSetup'
      ) {
        bumpRefresh();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(TIPS_REFRESH_EVENT, bumpRefresh);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(TIPS_REFRESH_EVENT, bumpRefresh);
    };
  }, []);

  const completedCount = STEPS.filter((step) => isStepCompleted(step.id, progress)).length;
  const totalSteps = STEPS.length;
  const allStepsCompleted = completedCount === totalSteps;

  const handleDismiss = () => {
    localStorage.setItem('hasSeenOnboardingTips', 'true');
    setIsVisible(false);
  };

  const handleToggleExpand = () => {
    setIsExpanded((prev) => !prev);
  };

  const handleHeaderKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleToggleExpand();
    }
  };

  if (!isVisible) {
    return null;
  }

  return (
    <aside
      className={`${styles.widget} ${isExpanded ? styles.widgetExpanded : styles.widgetCollapsed}`}
      role="complementary"
      aria-label="Setup guide"
    >
      {!isExpanded ? (
        <div className={styles.collapsedBar}>
          <button
            type="button"
            className={styles.collapsedToggle}
            onClick={handleToggleExpand}
            aria-expanded={false}
            aria-controls="onboarding-tips-content"
          >
            <span className={styles.collapsedIcon} aria-hidden>
              <ListChecks size={16} strokeWidth={2.25} />
            </span>
            <span className={styles.collapsedLabel}>To start work</span>
            <ChevronDown size={18} className={styles.chevron} aria-hidden />
            <span className={styles.expandHint}>Open</span>
          </button>
          <button
            type="button"
            className={styles.collapsedClose}
            onClick={handleDismiss}
            aria-label="Dismiss setup guide"
          >
            <X size={16} strokeWidth={2.25} />
          </button>
        </div>
      ) : (
        <>
          <div
            className={styles.widgetHeader}
            onClick={handleToggleExpand}
            onKeyDown={handleHeaderKeyDown}
            role="button"
            tabIndex={0}
            aria-expanded
            aria-controls="onboarding-tips-content"
          >
            <h4 className={styles.widgetTitle}>To start work:</h4>
            <div className={styles.headerActions}>
              <span className={styles.collapseHint}>Hide</span>
              <span className={styles.headerChevronWrap} aria-hidden>
                <ChevronDown size={20} className={styles.chevron} />
              </span>
            </div>
          </div>

          <div id="onboarding-tips-content" className={styles.widgetBody}>
            <div className={styles.widgetContent}>
              <ol className={styles.ruleList}>
                {STEPS.map((step, index) => {
                  const completed = isStepCompleted(step.id, progress);

                  return (
                    <li key={step.path}>
                      <button
                        type="button"
                        className={`${styles.ruleItem} ${completed ? styles.ruleItemCompleted : ''}`}
                        onClick={() => navigate(step.path)}
                        aria-label={`${step.label}${completed ? ' — completed' : ''}`}
                      >
                        <span className={styles.ruleNumber}>
                          {completed ? <Check size={18} strokeWidth={2.75} /> : `${index + 1}.`}
                        </span>
                        <span className={styles.ruleTextBlock}>
                          <span className={styles.ruleText}>{step.label}</span>
                          {'hint' in step && step.hint && !completed && (
                            <span className={styles.ruleHint}>{step.hint}</span>
                          )}
                        </span>
                        <span className={styles.ruleStatus} aria-hidden>
                          {completed ? 'Done' : 'Go'}
                        </span>
                        {!completed && (
                          <span className={styles.ruleArrow} aria-hidden>
                            →
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>

              <p
                className={`${styles.infoText} ${allStepsCompleted ? styles.infoTextSuccess : ''}`}
              >
                {allStepsCompleted ? (
                  <>
                    Your <strong>online booking page</strong> and <strong>schedule</strong> are ready.
                    You can close this guide anytime.
                  </>
                ) : (
                  <>
                    After that your <strong>online booking page</strong> and{' '}
                    <strong>schedule</strong> become enabled
                  </>
                )}
              </p>

              <button type="button" className={styles.dismissBtn} onClick={handleDismiss}>
                Got it, close guide
              </button>
            </div>
          </div>
        </>
      )}
    </aside>
  );
};

export default OnboardingTipsWidget;
