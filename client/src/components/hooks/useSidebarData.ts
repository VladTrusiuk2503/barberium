// hooks/useSidebarData.ts
import { useState, useEffect, useRef } from 'react';
import { fetchSidebarData } from '../../api/sidebarApi';
import type { SidebarData } from '../../components/types';

interface CachedData {
  data: SidebarData | null;
  timestamp: number;
  version: number;
}

/** Bump when sidebar API location list semantics change (e.g. no foreign locations). */
const SIDEBAR_CACHE_VERSION = 5;

const CACHE_DURATION = 5 * 60 * 1000; // 5 хвилин
let cache: CachedData = {
  data: null,
  timestamp: 0,
  version: SIDEBAR_CACHE_VERSION,
};

/** Invalidate module-level sidebar cache (e.g. after switching location). */
export const invalidateSidebarCache = () => {
  cache = {
    data: null,
    timestamp: 0,
    version: SIDEBAR_CACHE_VERSION,
  };
};

export const useSidebarData = (shouldFetch: boolean = true) => {
  const [sidebarData, setSidebarData] = useState<SidebarData | null>(cache.data);
  const [isLoading, setIsLoading] = useState<boolean>(!cache.data);
  const [error, setError] = useState<string | null>(null);
  const fetchingRef = useRef(false);

  useEffect(() => {
    if (!shouldFetch) return;

    const loadData = async () => {
      // Якщо дані вже завантажуються, пропускаємо
      if (fetchingRef.current) return;
      
      // Перевіряємо чи кеш ще актуальний
      const now = Date.now();
      if (
        cache.version === SIDEBAR_CACHE_VERSION &&
        cache.data &&
        (now - cache.timestamp) < CACHE_DURATION
      ) {
        setSidebarData(cache.data);
        setIsLoading(false);
        return;
      }

      fetchingRef.current = true;
      setIsLoading(true);
      setError(null);

      try {
        const data = await fetchSidebarData();
        
        // Оновлюємо кеш
        cache = {
          data,
          timestamp: Date.now(),
          version: SIDEBAR_CACHE_VERSION,
        };
        
        setSidebarData(data);
      } catch (err) {
        console.error('Failed to load sidebar data:', err);
        const message = err instanceof Error ? err.message : 'Failed to load data';
        setError(message);
        if (cache.data) {
          setSidebarData(cache.data);
        }
      } finally {
        setIsLoading(false);
        fetchingRef.current = false;
      }
    };

    loadData();
  }, [shouldFetch]);

  // Функція для примусового оновлення даних
  const refreshData = async () => {
    cache.timestamp = 0; // Інвалідуємо кеш
    fetchingRef.current = false;
    
    try {
      setIsLoading(true);
      const data = await fetchSidebarData();
      cache = {
        data,
        timestamp: Date.now(),
        version: SIDEBAR_CACHE_VERSION,
      };
      setSidebarData(data);
      setError(null);
    } catch (err) {
      console.error('Failed to refresh sidebar data:', err);
      const message = err instanceof Error ? err.message : 'Failed to refresh data';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return { sidebarData, isLoading, error, refreshData };
};