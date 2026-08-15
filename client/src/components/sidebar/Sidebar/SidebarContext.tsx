// SidebarContext.tsx
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';

const DESKTOP_BREAKPOINT = 992;

interface SidebarContextType {
  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  openSidebar: () => void;
  closeSidebar: () => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

interface SidebarProviderProps {
  children: ReactNode;
}

export const SidebarProvider: React.FC<SidebarProviderProps> = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth > DESKTOP_BREAKPOINT;
    }
    return true;
  });

  // Зберігаємо попередній режим (desktop/mobile), щоб реагувати лише на
  // реальний перехід через брейкпоінт, а не на кожну подію resize.
  const wasDesktopRef = useRef<boolean>(
    typeof window !== 'undefined' ? window.innerWidth > DESKTOP_BREAKPOINT : true
  );

  useEffect(() => {
    // Використовуємо ReturnType<typeof setTimeout> замість NodeJS.Timeout
    let timeoutId: ReturnType<typeof setTimeout>;

    const handleResize = () => {
      // Дебаунсинг для запобігання частих викликів
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const isDesktop = window.innerWidth > DESKTOP_BREAKPOINT;

        // Реагуємо тільки коли фактично змінився режим.
        // Інакше на мобільних події resize (приховування адресного рядка
        // при скролі/дотику, поява клавіатури тощо) закривали б сайдбар.
        if (isDesktop !== wasDesktopRef.current) {
          wasDesktopRef.current = isDesktop;
          setIsSidebarOpen(isDesktop);
        }
      }, 150);
    };

    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const toggleSidebar = useCallback(() => {
    setIsSidebarOpen(prev => !prev);
  }, []);

  const openSidebar = useCallback(() => {
    setIsSidebarOpen(true);
  }, []);

  const closeSidebar = useCallback(() => {
    setIsSidebarOpen(false);
  }, []);

  const value = useMemo(() => ({
    isSidebarOpen,
    toggleSidebar,
    openSidebar,
    closeSidebar
  }), [isSidebarOpen, toggleSidebar, openSidebar, closeSidebar]);

  return (
    <SidebarContext.Provider value={value}>
      {children}
    </SidebarContext.Provider>
  );
};

export const useSidebar = (): SidebarContextType => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return context;
};