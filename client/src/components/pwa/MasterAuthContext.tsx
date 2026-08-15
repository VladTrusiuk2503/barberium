import React, { createContext, useContext, useState, useEffect, useRef, type ReactNode, useCallback } from 'react';
import type { Master } from '../types';
import {
  checkMasterAuth,
  qrLogin as apiQrLogin,
  pinLoginMaster,
} from '../../api/masterAuthApi';
import { websocketClient } from '../../api/websocket';
import { saveMasterDeviceAuth } from '../../utils/masterDeviceAuth';

interface MasterAuthContextType {
  master: Master | null;
  isLoading: boolean;
  login: (loginData: { login: string; password: string }) => Promise<void>;
  qrLogin: (identifier: string) => Promise<void>;
  pinLogin: (masterId: number, pin: string) => Promise<void>;
  logout: () => void;
  updateMaster: (updates: Partial<Master>) => void;
  checkAuth: () => Promise<void>;
  refreshMasterProfile: () => Promise<void>;
  isQrAuthenticated: boolean;
}

const MasterAuthContext = createContext<MasterAuthContextType | undefined>(undefined);

interface MasterAuthProviderProps {
  children: ReactNode;
}

export const MasterAuthProvider: React.FC<MasterAuthProviderProps> = ({ children }) => {
  const [master, setMaster] = useState<Master | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isQrAuthenticated, setIsQrAuthenticated] = useState(false);
  const [isPwaMode, setIsPwaMode] = useState(false);
  const hasCheckedAuth = useRef(false);
  const authCheckInProgress = useRef(false);

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const isiOSStandalone = (window.navigator as any).standalone === true;
    const isPwa = isStandalone || isiOSStandalone;
    setIsPwaMode(isPwa);
    if (isPwa) {
      hasCheckedAuth.current = false;
    }
  }, []);

  const persistMaster = (masterData: Master, loginMethod?: string | null) => {
    setMaster(masterData);
    localStorage.setItem('masterData', JSON.stringify(masterData));
    if (loginMethod) {
      localStorage.setItem('loginMethod', loginMethod);
    }
    if (masterData.qrIdentifier) {
      saveMasterDeviceAuth({
        masterId: masterData.id,
        name: masterData.name,
        avatarUrl: masterData.avatarUrl,
        qrIdentifier: masterData.qrIdentifier,
      });
    }
  };

  const buildMasterFromAuth = (authData: {
    masterId: number;
    name: string;
    avatarUrl?: string;
    locationId: string;
    qrIdentifier?: string;
  }): Master => ({
    id: authData.masterId,
    name: authData.name,
    avatarUrl: authData.avatarUrl || '',
    locationId: authData.locationId,
    isActive: true,
    workSchedule: [],
    masterServicePricings: [],
    serviceMasters: [],
    qrIdentifier: authData.qrIdentifier,
    qrCodeUrl: '',
    magicLoginToken: null,
    magicLoginTokenExpiry: null,
    refreshToken: null,
    refreshTokenExpiryTime: null,
  });

  const refreshMasterProfile = useCallback(async (): Promise<void> => {
    const token = localStorage.getItem('masterToken');
    if (!token) return;

    try {
      const authData = await checkMasterAuth(token);
      if (authData) {
        persistMaster(buildMasterFromAuth(authData));
      }
    } catch (error) {
      console.error('[MasterAuth] Profile refresh failed:', error);
    }
  }, []);

  const checkAuth = useCallback(async (): Promise<void> => {
    if (isPwaMode) {
      hasCheckedAuth.current = false;
    }
    if (hasCheckedAuth.current || authCheckInProgress.current) {
      setIsLoading(false);
      return;
    }
    authCheckInProgress.current = true;
    hasCheckedAuth.current = true;
    const token = localStorage.getItem('masterToken');
    const loginMethod = localStorage.getItem('loginMethod');
    if (!token) {
      setIsLoading(false);
      authCheckInProgress.current = false;
      return;
    }
    
    try {
      const authData = await checkMasterAuth(token);
      if (authData) {
        const masterData = buildMasterFromAuth(authData);
        persistMaster(masterData);
        setIsQrAuthenticated(loginMethod === 'qr');
        
        // Переключаем WebSocket на мастера
        websocketClient.setRole('master');
      }
    } catch (error) {
      console.error('[MasterAuth] Auth check failed:', error);
    } finally {
      setIsLoading(false);
      authCheckInProgress.current = false;
    }
  }, [isPwaMode]);

  useEffect(() => {
    if (!hasCheckedAuth.current) {
      const timer = setTimeout(() => {
        checkAuth();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [checkAuth]);

  const login = async (_loginData: { login: string; password: string }) => {
    throw new Error('Password login is not available. Please sign in using your master QR code.');
  };

  const applyAuthSession = (
    data: {
      token: string;
      masterId: number;
      name: string;
      avatarUrl?: string;
      locationId: string;
      qrIdentifier?: string;
      magicToken?: string;
    },
    loginMethod: string
  ) => {
    let name = data.name;
    if (name && (name.includes('Ã') || name.includes('Ð'))) {
      try {
        name = decodeURIComponent(escape(name));
      } catch { /* ignore decode errors */ }
    }

    const masterData: Master = {
      ...buildMasterFromAuth({
        masterId: data.masterId,
        name,
        avatarUrl: data.avatarUrl,
        locationId: data.locationId,
        qrIdentifier: data.qrIdentifier,
      }),
      magicLoginToken: data.magicToken || null,
    };

    localStorage.setItem('masterToken', data.token);
    persistMaster(masterData, loginMethod);
    setIsQrAuthenticated(loginMethod === 'qr');
    websocketClient.setRole('master');
    hasCheckedAuth.current = false;
    authCheckInProgress.current = false;
  };

  const qrLogin = async (identifier: string) => {
    try {
      const data = await apiQrLogin(identifier);
      if (!data.token) {
        throw new Error('No token received from server');
      }
      applyAuthSession(data, 'qr');
    } catch (error) {
      console.error('[MasterAuth] QR login error:', error);
      throw error;
    }
  };

  const pinLogin = async (masterId: number, pin: string) => {
    try {
      const data = await pinLoginMaster(masterId, pin);
      if (!data.token) {
        throw new Error('No token received from server');
      }
      applyAuthSession(data, 'pin');
    } catch (error) {
      console.error('[MasterAuth] PIN login error:', error);
      throw error;
    }
  };

  const logout = () => {
    localStorage.removeItem('masterToken');
    localStorage.removeItem('masterData');
    localStorage.removeItem('loginMethod');
    // Keep masterDeviceAuth so the barber can re-login without admin QR

    websocketClient.disconnect();

    fetch(`${import.meta.env.VITE_API_URL}/api/MasterAuth/logout`, {
      method: 'POST',
      credentials: 'include',
    }).catch(console.error);

    setMaster(null);
    setIsQrAuthenticated(false);
    hasCheckedAuth.current = false;

    const adminToken = localStorage.getItem('accessToken');
    if (adminToken && !window.location.pathname.startsWith('/master')) {
      setTimeout(() => {
        websocketClient.setRole('admin');
      }, 100);
    }
  };

  const updateMaster = (updates: Partial<Master>) => {
    setMaster(prev => prev ? { ...prev, ...updates } : null);
  };

  return (
    <MasterAuthContext.Provider value={{
      master,
      isLoading,
      login,
      qrLogin,
      pinLogin,
      logout,
      updateMaster,
      checkAuth,
      refreshMasterProfile,
      isQrAuthenticated
    }}>
      {children}
    </MasterAuthContext.Provider>
  );
};

export const useMasterAuth = () => {
  const context = useContext(MasterAuthContext);
  if (context === undefined) {
    throw new Error('useMasterAuth must be used within a MasterAuthProvider');
  }
  return context;
};