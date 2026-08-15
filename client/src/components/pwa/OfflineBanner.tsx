import styles from './OfflineBanner.module.css';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

type OfflineBannerProps = {
  showingCached?: boolean;
};

const OfflineBanner: React.FC<OfflineBannerProps> = ({ showingCached = false }) => {
  const { isOnline } = useOnlineStatus();

  if (isOnline && !showingCached) return null;

  return (
    <div className={styles.banner} role="status">
      {!isOnline
        ? showingCached
          ? "You're offline — showing cached schedule"
          : "You're offline"
        : 'Showing cached schedule — reconnecting…'}
    </div>
  );
};

export default OfflineBanner;
