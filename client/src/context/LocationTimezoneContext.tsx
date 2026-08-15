import React, { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { fetchCurrentLocation } from '../api/locationApi';
import { LocationTime } from '../utils/locationTime';

interface LocationTimezoneContextValue {
  locationTime: LocationTime | null;
  timeZone: string | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

const LocationTimezoneContext = createContext<LocationTimezoneContextValue | undefined>(undefined);

export const useLocationTimezone = (): LocationTimezoneContextValue => {
  const ctx = useContext(LocationTimezoneContext);
  if (!ctx) {
    throw new Error('useLocationTimezone must be used within LocationTimezoneProvider');
  }
  return ctx;
};

interface LocationTimezoneProviderProps {
  children: ReactNode;
  enabled?: boolean;
}

export const LocationTimezoneProvider: React.FC<LocationTimezoneProviderProps> = ({
  children,
  enabled = true,
}) => {
  const [locationTime, setLocationTime] = useState<LocationTime | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const refresh = async () => {
    if (!enabled) return;
    setIsLoading(true);
    try {
      const location = await fetchCurrentLocation();
      setLocationTime(new LocationTime(location.timeZone));
    } catch (error) {
      console.error('Failed to load location timezone:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, [enabled]);

  return (
    <LocationTimezoneContext.Provider
      value={{
        locationTime,
        timeZone: locationTime?.getTimeZone() ?? null,
        isLoading,
        refresh,
      }}
    >
      {children}
    </LocationTimezoneContext.Provider>
  );
};
