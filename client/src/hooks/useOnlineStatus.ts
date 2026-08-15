import { useCallback, useEffect, useState } from 'react';

export const useOnlineStatus = (): { isOnline: boolean } => {
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return { isOnline };
};

export const useRetryWhenOnline = (retry: () => void, shouldRetry: boolean): void => {
  const { isOnline } = useOnlineStatus();
  const stableRetry = useCallback(retry, [retry]);

  useEffect(() => {
    if (isOnline && shouldRetry) {
      stableRetry();
    }
  }, [isOnline, shouldRetry, stableRetry]);
};
