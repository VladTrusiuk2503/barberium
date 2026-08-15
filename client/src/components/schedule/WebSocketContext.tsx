import React, { createContext, useContext, useEffect, type ReactNode } from 'react';
import { websocketClient, type WebSocketMessage } from '../../api/websocket';
interface WebSocketContextType {
  subscribe: (callback: (message: WebSocketMessage) => void) => () => void;
  isConnected: () => boolean;
}
const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);
export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};
interface WebSocketProviderProps {
  children: ReactNode;
}
export const WebSocketProvider: React.FC<WebSocketProviderProps> = ({ children }) => {
  useEffect(() => {
    websocketClient.connect();
    return () => {
      websocketClient.disconnect();
    };
  }, []);
  const value = {
    subscribe: websocketClient.subscribe.bind(websocketClient),
    isConnected: websocketClient.isConnected.bind(websocketClient),
  };
  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
};