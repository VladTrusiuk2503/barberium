import { useCallback, useEffect, useRef, useState } from 'react';
import { useRetryWhenOnline } from './useOnlineStatus';

type UseAsyncListResult<T> = {
  data: T[];
  isLoading: boolean;
  loadError: Error | null;
  /** Failed initial/refresh load with no cached rows — show error UI, not empty state */
  showLoadError: boolean;
  /** Fetch succeeded and the list is empty */
  isEmpty: boolean;
  retry: () => void;
};

export const useAsyncList = <T,>(
  fetcher: () => Promise<T[]>,
  deps: unknown[] = []
): UseAsyncListResult<T> => {
  const [data, setData] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setLoadError(null);
    try {
      const result = await fetcher();
      if (requestId !== requestIdRef.current) return;
      setData(result);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      const error = err instanceof Error ? err : new Error(String(err));
      setLoadError(error);
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    load();
  }, [load]);

  useRetryWhenOnline(load, loadError !== null && !isLoading);

  const showLoadError = !isLoading && loadError !== null && data.length === 0;
  const isEmpty = !isLoading && loadError === null && data.length === 0;

  return {
    data,
    isLoading,
    loadError,
    showLoadError,
    isEmpty,
    retry: load,
  };
};
