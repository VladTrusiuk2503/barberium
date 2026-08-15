import React, { useEffect, useState, useRef } from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { websocketClient } from './api/websocket';
import ForgotPasswordPage from './components/adminLoginPage/ForgotPasswordPage';
import ResetPasswordPage from './components/adminLoginPage/ResetPasswordPage';
import Sidebar from "./components/sidebar/Sidebar/Sidebar";
import AdminLoginPage from "./components/adminLoginPage/AdminLoginPage";
import OnboardingPage from './components/adminLoginPage/OnboardingPage';
import ClaimPage from './components/claim/ClaimPage';
import ClientFormPage from "./components/clients/ClientFormPage/ClientFormPage";
import ClientListPage from "./components/clients/ClientListPage/ClientListPage";
import DiscountFormPage from "./components/discounts/DiscountFormPage/DiscountFormPage";
import DiscountListPage from "./components/discounts/DiscountListPage/DiscountListPage";
import FinancePage from "./components/financePage/FinancePage";
import HolidaySettingsPage from "./components/holiday/HolidaySettingsPage/HolidaySettingsPage";
import CreateLocationPage from "./components/location/CreateLocationPage/CreateLocationPage";
import LocationSettingsPage from "./components/location/LocationSettingsPage/LocationSettingsPage";
import ManageLocationsPage from "./components/location/ManageLocationsPage/ManageLocationsPage";
import MasterFormPage from "./components/masters/MasterFormPage/MasterFormPage";
import MasterListPage from "./components/masters/MasterListPage/MasterListPage";
import NotificationPage from "./components/notifications/NotificationPage/NotificationPage";
import OnlineBookingPage from "./components/onlineBookingPage/OnlineBookingPage";
import EmailPreferencesPage, { EmailPreferencesRedirect } from "./components/emailPreferences/EmailPreferencesPage";
import ReportDashboardPage from "./components/reports/ReportDashboardPage";
import SchedulePage from "./components/schedule/SchedulePage/SchedulePage";
import ServicesListPage from "./components/services/ServicesListPage/ServicesListPage";
import ServiceFormPage from "./components/services/ServiceFormPage/ServiceFormPage";
import SettingsPage from "./components/settingsPage/SettingsPage";
import EmbedWidgetPage from "./components/embedWidgetPage/EmbedWidgetPage";
import OnlineBookingHubPage from "./components/onlineBookingHub/OnlineBookingHubPage";
import MasterLoginPage from "./components/pwa/MasterLoginPage";
import MasterDashboard from "./components/pwa/MasterDashboard";
import MasterSchedulePage from "./components/pwa/MasterSchedulePage";
import StripeSettingsPage from "./components/stripeSettings/StripeSettings";
import MastersListWithQr from "./components/masterQR/MastersListWithQr";
import QrLoginPage from "./components/pwa/QrLoginPage";
import ExportPage from './components/exportPage/ExportPage';
import ImportPage from './components/importPage/ImportPage';
import ApiKeyPage from './components/apiKeyPage/ApiKeyPage';
import OnboardingTipsWidget from './components/adminLoginPage/OnboardingTipsWidget';
import { WebSocketProvider } from './components/schedule/WebSocketContext';
import { AuthProvider, useAuth } from "./components/adminLoginPage/AuthContext";
import {
  MasterAuthProvider,
  useMasterAuth,
} from "./components/pwa/MasterAuthContext";
import {
  SidebarProvider,
  useSidebar,
} from "./components/sidebar/Sidebar/SidebarContext";
import { isImpersonating } from './api/superAdminApi';
import SuperAdminPage from './components/superadmin/SuperAdminPage';
import ImpersonationBanner from './components/superadmin/ImpersonationBanner';
import LoadingSpinner from './components/common/LoadingSpinner/LoadingSpinner';
import NotFoundPage from './components/common/NotFoundPage/NotFoundPage';
import AppUpdateBanner from './components/common/AppUpdateBanner/AppUpdateBanner';
import SubscriptionExpiredBanner from './components/common/SubscriptionExpiredBanner/SubscriptionExpiredBanner';
import { consumePostUpdatePath } from './pwa/initAppUpdate';
import {
  isPublicAppRoute,
  hasAdminSession,
  hasMasterSession,
  isStaticPublicRoute,
} from './utils/publicRoutes';
import {
  getAuthenticatedHomePath,
  clearOnboardingJustCompleted,
  ONLINE_BOOKING_HUB_PATH,
} from './constants/sidebarSections';
import RouteZoneEnforcer from './components/routing/RouteZoneEnforcer';
import { ensureMasterManifest } from './pwa/ensureMasterManifest';

/** After claim/onboarding, send authenticated users to the booking hub — not calendar. */
const AuthenticatedHomeRedirect: React.FC = () => (
  <Navigate to={getAuthenticatedHomePath()} replace />
);

/** After PWA Update, restore the deep link we bounced away from. */
const PostUpdatePathRestorer: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const path = consumePostUpdatePath();
    if (path) {
      navigate(path, { replace: true });
    }
  }, [navigate]);

  return null;
};

const fullScreenSpinnerStyle = {
  position: 'fixed' as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  display: 'flex',
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  backgroundColor: '#ffffff',
  zIndex: 9999,
};

const LoadingScreen = () => (
  <div style={fullScreenSpinnerStyle}>
    <LoadingSpinner size="large" />
  </div>
);

// Глобальные флаги для предотвращения множественной инициализации
let isInitializing = false;
let initPromise: Promise<void> | null = null;

const SessionInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const initializedRef = useRef(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const initTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const wasInSleep = sessionStorage.getItem('wasInSleep');
    const lastPath = sessionStorage.getItem('lastPath');
    
    if (wasInSleep === 'true' && lastPath) {
      console.log('🌙 Restoring after sleep');
      sessionStorage.removeItem('wasInSleep');
      window.history.replaceState(null, '', lastPath);
      setIsRestoring(true);
      
      setTimeout(() => {
        const token = localStorage.getItem('accessToken') || localStorage.getItem('masterToken');
        if (token) {
          websocketClient.reset();
        }
      }, 1500);
    }
    
    const handleBeforeUnload = () => {
      sessionStorage.setItem('lastPath', window.location.pathname);
      websocketClient.disconnect();
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  useEffect(() => {
    if (initializedRef.current) return;
    
    const currentPath = window.location.pathname;
    
    if (isPublicAppRoute(currentPath)) {
      initializedRef.current = true;
      return;
    }
    if (currentPath.startsWith('/master') || currentPath.startsWith('/qr-login/')) {
      websocketClient.init(); // Ініціалізуємо WebSocket
      websocketClient.setRole('master');
      initializedRef.current = true;
      return;
    }

    const token = localStorage.getItem('accessToken');
    if (!token) {
      initializedRef.current = true;
      return;
    }

    if (isInitializing) {
      if (initPromise) {
        initPromise.then(() => {
          initializedRef.current = true;
        });
      }
      return;
    }
    
    isInitializing = true;
    
    const init = async () => {
      console.log('🚀 Initializing admin session...');
      websocketClient.init(); // Ініціалізуємо WebSocket
      websocketClient.setRole('admin');
      
      if (!websocketClient.isConnected() && !websocketClient.isConnectingState()) {
        websocketClient.ensureConnection();
      }
      
      if (initTimerRef.current) clearTimeout(initTimerRef.current);
      
      initTimerRef.current = window.setTimeout(() => {
        initializedRef.current = true;
        isInitializing = false;
        initPromise = null;
      }, 500);
    };
    
    initPromise = init();
    
    return () => {
      if (initTimerRef.current) clearTimeout(initTimerRef.current);
    };
    
  }, [location.pathname]);

  if (isRestoring) {
    return <>{children}</>;
  }

  return <>{children}</>;
};

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    // Tokens exist but AuthContext has not hydrated yet — avoid bouncing to /login → /schedule.
    if (hasAdminSession()) {
      return <LoadingScreen />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

const AdminApp: React.FC = () => {
  const { isSidebarOpen } = useSidebar();
  const { isAuthenticated, loading, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (isStaticPublicRoute(location.pathname)) {
    return <LoadingScreen />;
  }

  if (hasMasterSession() && !hasAdminSession()) {
    return <Navigate to="/master/dashboard" replace />;
  }

  const mountedRef = useRef(true);
  const [initialCheckDone, setInitialCheckDone] = useState(false);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [tipsRefreshKey] = useState(0);
  const [wasInSleep, setWasInSleep] = useState(false);

  const hasToken = !!localStorage.getItem('accessToken');
  const hasUsername = !!localStorage.getItem('username');

  // Ініціалізація WebSocket для AdminApp
  useEffect(() => {
    websocketClient.init();
    websocketClient.setRole('admin');
    
    return () => {
      // Не відключаємо WebSocket при розмонтуванні AdminApp
      // бо він потрібен для всього додатку
    };
  }, []);

  useEffect(() => {
    const handleSessionError = () => {
      navigate('/login', { replace: true });
    };
    
    window.addEventListener('sessionError', handleSessionError);
    return () => window.removeEventListener('sessionError', handleSessionError);
  }, [navigate]);

  useEffect(() => {
    const sleepFlag = sessionStorage.getItem('wasInSleep');
    if (sleepFlag === 'true') {
      console.log('🌙 App restored from sleep');
      setWasInSleep(true);
      sessionStorage.removeItem('wasInSleep');
    }
  }, []);
  useEffect(() => {
    const checkOnboardingStatus = () => {
      const completed = localStorage.getItem('onboardingCompleted') === 'true';
      const token = localStorage.getItem('accessToken');
      const username = localStorage.getItem('username');
      
      if (token && username && !completed) {
        localStorage.setItem('onboardingCompleted', 'true');
        setOnboardingCompleted(true);
      } else {
        setOnboardingCompleted(completed);
      }
    };
    
    checkOnboardingStatus();
    
    const adminToken = localStorage.getItem('accessToken');
    if (adminToken && !window.location.pathname.startsWith('/master')) {
      websocketClient.setRole('admin');
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    
    if (!loading) {
      const timeout = setTimeout(() => {
        if (mountedRef.current) {
          setInitialCheckDone(true);
        }
      }, 100);
      return () => clearTimeout(timeout);
    }
    
    return () => {
      mountedRef.current = false;
    };
  }, [loading]);

  if (wasInSleep && hasToken && hasUsername) {
    // Показываем приложение сразу, без лишних проверок
  } 
  else if (location.pathname === '/onboarding') {
    if (hasToken && hasUsername) {
      return <AuthenticatedHomeRedirect />;
    }
    return <OnboardingPage />;
  } else if (location.pathname.startsWith('/claim/')) {
    return <ClaimPage />;
  } else if (location.pathname === '/login') {
    if (hasToken && hasUsername) {
      return <AuthenticatedHomeRedirect />;
    }
    return <AdminLoginPage />;
  } else if (location.pathname === '/forgot-password') {
    return <ForgotPasswordPage />;
  } else if (location.pathname === '/reset-password') {
    return <ResetPasswordPage />;
  }
  else if (loading || !initialCheckDone || onboardingCompleted === null) {
    return <LoadingScreen />;
  }
  else if (!isAuthenticated && !hasToken) {
    return <Navigate to="/login" replace />;
  }

  if (hasToken && hasUsername) {
    if (
      location.pathname === ONLINE_BOOKING_HUB_PATH ||
      location.pathname.startsWith(`${ONLINE_BOOKING_HUB_PATH}/`)
    ) {
      clearOnboardingJustCompleted();
    }

    // SuperAdmin has no locations — hide empty shop sidebar unless impersonating.
    const hideSidebar =
      !isImpersonating() &&
      (user?.Role === 'SuperAdmin' || localStorage.getItem('role') === 'SuperAdmin');

    return (
      <>
        <div className="app-container">
          {!hideSidebar && <Sidebar />}
          <div
            className={`main-content ${hideSidebar ? 'main-content--bare' : ''} ${!hideSidebar && isSidebarOpen ? "shifted" : "full-width"}`}
            style={{
              transition: 'margin-left 0.3s ease-in-out',
              minHeight: '100vh'
            }}
          >
            <SubscriptionExpiredBanner />
            <Routes>
              <Route path="/clients" element={<ProtectedRoute><ClientListPage /></ProtectedRoute>} />
              <Route path="/clients/new" element={<ProtectedRoute><ClientFormPage isNew={true} /></ProtectedRoute>} />
              <Route path="/clients/:id" element={<ProtectedRoute><ClientFormPage isNew={false} /></ProtectedRoute>} />
              
              <Route path="/masters" element={<ProtectedRoute><MasterListPage /></ProtectedRoute>} />
              <Route path="/masters/new" element={<ProtectedRoute><MasterFormPage isNew={true} /></ProtectedRoute>} />
              <Route path="/masters/edit/:id" element={<ProtectedRoute><MasterFormPage isNew={false} /></ProtectedRoute>} />
              
              <Route path="/services" element={<ProtectedRoute><ServicesListPage /></ProtectedRoute>} />
              <Route path="/services/new" element={<ProtectedRoute><ServiceFormPage isNew={true} /></ProtectedRoute>} />
              <Route path="/services/edit/:id" element={<ProtectedRoute><ServiceFormPage isNew={false} /></ProtectedRoute>} />
              
              <Route path="/locations" element={<ProtectedRoute><ManageLocationsPage /></ProtectedRoute>} />
              <Route path="/locations/new" element={<ProtectedRoute><CreateLocationPage /></ProtectedRoute>} />
              <Route path="/locations/edit/:id" element={<ProtectedRoute><LocationSettingsPage /></ProtectedRoute>} />
              
              <Route path="/schedule" element={<ProtectedRoute><SchedulePage /></ProtectedRoute>} />
              <Route path="/finance" element={<FinancePage />} />
              <Route path="/reports" element={<ProtectedRoute><ReportDashboardPage /></ProtectedRoute>} />
              <Route path="/masters-qr" element={<ProtectedRoute><MastersListWithQr /></ProtectedRoute>} />
              
              <Route path="/discounts" element={<ProtectedRoute><DiscountListPage /></ProtectedRoute>} />
              <Route path="/discounts/new" element={<ProtectedRoute><DiscountFormPage isNew={true} /></ProtectedRoute>} />
              <Route path="/discounts/edit/:id" element={<ProtectedRoute><DiscountFormPage isNew={false} /></ProtectedRoute>} />
              
              <Route path="/superadmin" element={<ProtectedRoute><SuperAdminPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/holidays" element={<ProtectedRoute><HolidaySettingsPage /></ProtectedRoute>} />
              <Route path="/notifications" element={<ProtectedRoute><NotificationPage /></ProtectedRoute>} />
              <Route path="/stripe-settings" element={<ProtectedRoute><StripeSettingsPage /></ProtectedRoute>} />
              <Route path="/export" element={<ProtectedRoute><ExportPage /></ProtectedRoute>} />
              <Route path="/import" element={<ProtectedRoute><ImportPage /></ProtectedRoute>} />
              <Route path="/embed-widget" element={<ProtectedRoute><EmbedWidgetPage /></ProtectedRoute>} />
              <Route path="/online-booking-page" element={<ProtectedRoute><OnlineBookingHubPage /></ProtectedRoute>} />
              <Route path="/locations/:locationId/api-key" element={<ApiKeyPage />} />
              
              <Route path="/settings/manage-locations" element={<ProtectedRoute><ManageLocationsPage /></ProtectedRoute>} />
              <Route path="/settings/create-location" element={<ProtectedRoute><CreateLocationPage /></ProtectedRoute>} />
              <Route path="/settings/location-settings/:id" element={<ProtectedRoute><LocationSettingsPage /></ProtectedRoute>} />
              
              <Route path="/" element={<AuthenticatedHomeRedirect />} />
              
              <Route path="*" element={
                <ProtectedRoute>
                  <NotFoundPage />
                </ProtectedRoute>
              } />
            </Routes>
          </div>
        </div>
        <ImpersonationBanner />
        <OnboardingTipsWidget key={tipsRefreshKey} forceShow={sessionStorage.getItem('forceShowTips') === 'true'} />
      </>
    );
  }

  return <LoadingScreen />;
};

const MasterRoutes: React.FC = () => {
  const { master, isLoading } = useMasterAuth();
  const [isPwaMode, setIsPwaMode] = useState(false);

  useEffect(() => {
    ensureMasterManifest();
  }, []);

  // Ініціалізація WebSocket для MasterRoutes
  useEffect(() => {
    websocketClient.init();
    websocketClient.setRole('master');
    
    return () => {
      // Не відключаємо WebSocket при розмонтуванні
    };
  }, []);

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const isiOSStandalone = (window.navigator as any).standalone === true;
    setIsPwaMode(isStandalone || isiOSStandalone);
  }, []);

  if (isLoading) {
    return <LoadingScreen />;
  }

  const hasToken = !!localStorage.getItem('masterToken');

  if (master || hasToken) {
    return (
      <Routes>
        <Route path="/dashboard" element={<MasterDashboard />} />
        <Route path="/schedule" element={<MasterSchedulePage />} />
        <Route path="/qr-login/:identifier" element={<QrLoginPage />} />
        <Route path="/" element={<Navigate to="/master/dashboard" replace />} />
        <Route path="/login" element={<Navigate to="/master/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/master/dashboard" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<MasterLoginPage />} />
      <Route path="/qr-login/:identifier" element={<QrLoginPage />} />
      <Route path="*" element={<Navigate to="/master/login" replace />} />
    </Routes>
  );
};

const AppContent: React.FC = () => {
  return (
    <AuthProvider>
      <MasterAuthProvider>
        <Router>
          <RouteZoneEnforcer />
          <PostUpdatePathRestorer />
          <SessionInitializer>
            <Routes>
              <Route path="/master/*" element={<MasterRoutes />} />
              <Route path="/qr-login/:identifier" element={<QrLoginPage />} />
              <Route path="/online-booking/:businessSlug/:locationSlug" element={<OnlineBookingPage />} />
              <Route path="/online-booking/:businessSlug" element={<OnlineBookingPage />} />
              <Route path="/booking-widget/:businessSlug/:locationSlug" element={<OnlineBookingPage />} />
              <Route path="/booking-widget/:businessSlug" element={<OnlineBookingPage />} />
              <Route path="/email-preferences" element={<EmailPreferencesPage />} />
              <Route path="/notifications/optout" element={<EmailPreferencesRedirect />} />
              <Route
                path="/*"
                element={
                  <SidebarProvider>
                    <AdminApp />
                  </SidebarProvider>
                }
              />
            </Routes>
          </SessionInitializer>
          <AppUpdateBanner />
        </Router>
      </MasterAuthProvider>
    </AuthProvider>
  );
};

function App() {
  return (
    <WebSocketProvider>
      <AppContent />
    </WebSocketProvider>
  );
}

export default App;