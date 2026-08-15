import React, { createContext, useCallback, useContext, useState, useEffect, type ReactNode, useRef } from 'react';
import { refreshAccessToken } from '../../api/authApi';
import { websocketClient } from '../../api/websocket';
import type { AuthResponse } from '../types';
import { isPublicAppRoute, isMasterZoneRoute } from '../../utils/publicRoutes';

interface AuthContextType {
    user: AuthResponse | null;
    login: (data: AuthResponse) => void;
    logout: () => Promise<void>;
    isAuthenticated: boolean;
    loading: boolean;
    refreshToken: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};

interface AuthProviderProps {
    children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
    const [user, setUser] = useState<AuthResponse | null>(() => {
        const token = localStorage.getItem('accessToken');
        const username = localStorage.getItem('username');
        const role = localStorage.getItem('role');
        
        if (token && username && role) {
            return {
                Token: token,
                Username: username,
                Role: role
            };
        }
        return null;
    });
    const [loading, setLoading] = useState(true);
    const isMountedRef = useRef(true);
    const hasCheckedAuthRef = useRef(false);
    const isCheckingAuthRef = useRef(false);
    const isPageVisibleRef = useRef(true);

    const refreshToken = useCallback(async (): Promise<boolean> => {
        const token = localStorage.getItem('accessToken');
        if (!token) return false;

        const lastRefresh = localStorage.getItem('lastTokenRefresh');
        const now = Date.now();
        if (lastRefresh && (now - parseInt(lastRefresh)) < 60 * 1000) {
            return true;
        }

        try {
            const newAuthData = await refreshAccessToken();
            if (newAuthData && newAuthData.token) {
                const newToken = newAuthData.token;
                const username = newAuthData.username || localStorage.getItem('username') || '';
                const role = newAuthData.role || localStorage.getItem('role') || '';
                
                localStorage.setItem('accessToken', newToken);
                localStorage.setItem('username', username);
                localStorage.setItem('role', role);
                localStorage.setItem('lastTokenRefresh', Date.now().toString());
                localStorage.setItem('lastActivity', Date.now().toString());
                
                if (!websocketClient.isConnected() && !websocketClient.isConnectingState()) {
                    websocketClient.connect();
                }
                
                setUser({
                    Token: newToken,
                    Username: username,
                    Role: role
                });
                return true;
            } else {
                return false;
            }
        } catch (error) {
            console.error('❌ [AuthContext] Token refresh error:', error);
            return false;
        }
    }, []);

    const checkAuth = useCallback(async () => {
        if (isCheckingAuthRef.current) return;

        const publicPages = ['/login', '/onboarding', '/forgot-password', '/reset-password'];
        if (
            publicPages.includes(window.location.pathname) ||
            window.location.pathname.startsWith('/claim/')
        ) {
            setLoading(false);
            hasCheckedAuthRef.current = true;
            return;
        }

        if (window.location.pathname.startsWith('/master')) {
            setLoading(false);
            hasCheckedAuthRef.current = true;
            return;
        }

        if (!isPageVisibleRef.current) return;

        if (hasCheckedAuthRef.current && user) {
            setLoading(false);
            return;
        }

        isCheckingAuthRef.current = true;
        
        try {
            const currentToken = localStorage.getItem('accessToken');
            const currentUsername = localStorage.getItem('username');
            const currentRole = localStorage.getItem('role');
            
            if (!currentToken) {
                setUser(null);
                setLoading(false);
                hasCheckedAuthRef.current = true;
                return;
            }
            
            if (currentToken && currentUsername && currentRole) {
                const userData: AuthResponse = {
                    Token: currentToken,
                    Username: currentUsername,
                    Role: currentRole
                };
                
                setUser(userData);
                setLoading(false);
                hasCheckedAuthRef.current = true;
                
                const lastRefresh = localStorage.getItem('lastTokenRefresh');
                const now = Date.now();
                if (!lastRefresh || (now - parseInt(lastRefresh)) > 5 * 60 * 1000) {
                    try {
                        await refreshToken();
                    } catch { /* ignore background refresh errors */ }
                }
                
                if (!websocketClient.isConnected() && !websocketClient.isConnectingState() && !websocketClient.isDisconnectingState()) {
                    setTimeout(() => websocketClient.reset(), 500);
                }
                
                return;
            }
            
            setLoading(false);
            hasCheckedAuthRef.current = true;
        } finally {
            isCheckingAuthRef.current = false;
        }
    }, [refreshToken, user]);

    const login = (data: AuthResponse) => {
        localStorage.setItem('accessToken', data.Token);
        localStorage.setItem('username', data.Username);
        localStorage.setItem('role', data.Role);
        setUser(data);
        
        setTimeout(() => {
            if (isMountedRef.current && !websocketClient.isConnected() && !websocketClient.isConnectingState()) {
                websocketClient.connect();
            }
        }, 100);
    };
    
    const logout = async () => {
        websocketClient.disconnect();
        
        localStorage.removeItem('accessToken');
        localStorage.removeItem('username');
        localStorage.removeItem('role');
        localStorage.removeItem('lastTokenRefresh');
        localStorage.removeItem('showOnboardingTips');
        localStorage.removeItem('onboardingCompleted');
        localStorage.removeItem('hasSeenOnboardingTips');
        localStorage.removeItem('sessionInitialized');
        localStorage.removeItem('lastActivity');
        localStorage.removeItem('isImpersonating');
        localStorage.removeItem('superAdminBackupToken');
        localStorage.removeItem('superAdminBackupUsername');
        localStorage.removeItem('superAdminBackupRole');
        localStorage.removeItem('currentLocationId');
        setUser(null);
        
        window.dispatchEvent(new CustomEvent('sessionError'));
    };

    // Синхронізація токена при монтуванні
    useEffect(() => {
        const token = localStorage.getItem('accessToken');
        const username = localStorage.getItem('username');
        const role = localStorage.getItem('role');
        
        if (token && username && role && !user) {
            setUser({
                Token: token,
                Username: username,
                Role: role
            });
            setLoading(false);
        } else if (!token) {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        isMountedRef.current = true;
        
        const isPublicPage =
            isPublicAppRoute(window.location.pathname) ||
            isMasterZoneRoute(window.location.pathname);
        
        if (isPublicPage) {
            setLoading(false);
            hasCheckedAuthRef.current = true;
            return;
        }
        
        const token = localStorage.getItem('accessToken');
        const username = localStorage.getItem('username');
        const role = localStorage.getItem('role');
        
        if (token && username && role && !user) {
            setUser({
                Token: token,
                Username: username,
                Role: role
            });
        }
        
        const initTimeout = setTimeout(() => {
            if (isMountedRef.current && !hasCheckedAuthRef.current) {
                checkAuth();
            }
        }, 100);
        
        return () => {
            clearTimeout(initTimeout);
            isMountedRef.current = false;
        };
    }, [checkAuth, user]);

    // useEffect ДЛЯ ОБРОБКИ СНУ
    useEffect(() => {
        let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;
        let isRecovering = false;
        
        const recoverFromSleep = async () => {
            if (isRecovering) return;
            
            try {
                const token = localStorage.getItem('accessToken');
                const currentPath = window.location.pathname;
                
                if (isPublicAppRoute(currentPath) || isMasterZoneRoute(currentPath)) {
                    return;
                }
                
                if (!token) return;
                
                isRecovering = true;
                
                try {
                    const controller = new AbortController();
                    const timeoutId = setTimeout(() => controller.abort(), 5000);
                    
const response = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/me`, {
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        credentials: 'include',
                        signal: controller.signal
                    });
                    
                    clearTimeout(timeoutId);
                    
                    if (response.ok) {
                        localStorage.setItem('lastActivity', Date.now().toString());
                        
                        if (!user) {
                            const username = localStorage.getItem('username');
                            const role = localStorage.getItem('role');
                            if (username && role) {
                                setUser({
                                    Token: token,
                                    Username: username,
                                    Role: role
                                });
                            }
                        }
                    } else if (response.status === 401) {
                        await refreshToken();
                    }
                } catch (error: any) {
                    if (error.name !== 'AbortError') {
                        console.error('❌ [Sleep] Network error:', error);
                    }
                }
            } catch (error) {
                console.error('❌ [Sleep] Recovery failed:', error);
            } finally {
                isRecovering = false;
            }
        };
        
        const handleVisibilityChange = () => {
            const isVisible = document.visibilityState === 'visible';
            
            if (isVisible) {
                const lastActivity = localStorage.getItem('lastActivity');
                const now = Date.now();
                
                if (lastActivity && (now - parseInt(lastActivity)) > 30000) {
                    sessionStorage.setItem('wasInSleep', 'true');

                    const token = localStorage.getItem('accessToken');
                    if (token) {
                        if (!websocketClient.isConnected() && !websocketClient.isConnectingState()) {
                            websocketClient.reset();
                        }
                        
                        localStorage.setItem('lastActivity', now.toString());
                    }
                }
                
                if (reconnectTimeout) clearTimeout(reconnectTimeout);
                
                reconnectTimeout = setTimeout(() => {
                    const token = localStorage.getItem('accessToken');
                    if (token) {
                        if (!websocketClient.isConnected() && !websocketClient.isConnectingState()) {
                            websocketClient.reset();
                        }
                        recoverFromSleep();
                    }
                }, 1000);
            }
            
            localStorage.setItem('lastActivity', Date.now().toString());
        };
        
        const pingInterval = setInterval(() => {
            if (document.visibilityState === 'visible' && !isRecovering) {
                const token = localStorage.getItem('accessToken');
                if (token && !websocketClient.isConnected() && !websocketClient.isConnectingState()) {
                    websocketClient.reset();
                }
            }
        }, 60000);
        
        document.addEventListener('visibilitychange', handleVisibilityChange);
        
        return () => {
            clearInterval(pingInterval);
            if (reconnectTimeout) clearTimeout(reconnectTimeout);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [user, refreshToken]);
    
    const value = {
        user,
        login,
        logout,
        isAuthenticated: !!user?.Token,
        loading,
        refreshToken
    };
    
    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
};