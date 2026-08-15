import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  getAppRouteZone,
  hasAdminSession,
  hasMasterSession,
  isStandalonePwa,
} from '../../utils/appRouteZones';

/**
 * Keeps users in the correct app shell: admin CRM, master PWA, public booking, or static marketing pages.
 *
 * Marketing routes are served as static HTML by the host (Render rewrites). If the
 * SPA somehow mounts on one of those paths (e.g. in-app client navigation), do a
 * hard navigation so the host can serve the real page.
 */
const RouteZoneEnforcer: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const zone = getAppRouteZone(location.pathname);
    const admin = hasAdminSession();
    const master = hasMasterSession();
    const pwa = isStandalonePwa();

    if (zone === 'static-public') {
      window.location.replace(`${location.pathname}${location.search}${location.hash}`);
      return;
    }

    if (pwa && zone !== 'master' && zone !== 'booking') {
      navigate(master ? '/master/dashboard' : '/master/login', { replace: true });
      return;
    }

    if (zone === 'admin-app' && master && !admin) {
      navigate('/master/dashboard', { replace: true });
      return;
    }

    if (zone === 'admin-auth' && master && !admin) {
      navigate('/master/dashboard', { replace: true });
    }
  }, [location.pathname, location.search, location.hash, navigate]);

  return null;
};

export default RouteZoneEnforcer;
