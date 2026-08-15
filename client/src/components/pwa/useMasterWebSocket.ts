import { useEffect, useRef, useState } from 'react';
import { websocketClient, type WebSocketMessage } from '../../api/websocket';

export const useMasterWebSocket = (
  masterId: number,
  onBookingUpdate: (message: WebSocketMessage) => void
) => {
  const [isConnected, setIsConnected] = useState(false);
  const onUpdateRef = useRef(onBookingUpdate);
  onUpdateRef.current = onBookingUpdate;

  useEffect(() => {
    if (!masterId) return;

    websocketClient.setRole('master');
    void websocketClient.ensureConnection();

    const connectionCheck = window.setInterval(() => {
      setIsConnected(websocketClient.isConnected());
    }, 1000);

    const unsubscribe = websocketClient.subscribe((message) => {
      const bookingMasterId = message.booking?.masterId;
      if (bookingMasterId != null && bookingMasterId !== masterId) {
        return;
      }
      onUpdateRef.current(message);
    });

    return () => {
      clearInterval(connectionCheck);
      unsubscribe();
    };
  }, [masterId]);

  return { isConnected };
};
