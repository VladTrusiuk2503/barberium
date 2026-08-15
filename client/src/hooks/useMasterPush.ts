import { useCallback, useEffect, useState } from 'react';
import {
  fetchVapidPublicKey,
  subscribeMasterPush,
  unsubscribeMasterPush,
} from '../api/masterAuthApi';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function useMasterPush(enabled: boolean) {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshSubscription = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    setIsSubscribed(!!sub);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refreshSubscription();
  }, [enabled, refreshSubscription]);

  const enablePush = useCallback(async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setError('Push notifications are not supported on this device');
      return false;
    }
    setIsBusy(true);
    setError(null);
    try {
      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== 'granted') {
        setError('Notification permission denied');
        return false;
      }

      const publicKey = await fetchVapidPublicKey();
      if (!publicKey) {
        setError('Push is not configured on the server');
        return false;
      }

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
        });
      }
      await subscribeMasterPush(sub);
      setIsSubscribed(true);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enable push');
      return false;
    } finally {
      setIsBusy(false);
    }
  }, []);

  const disablePush = useCallback(async () => {
    setIsBusy(true);
    setError(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await unsubscribeMasterPush(sub.endpoint);
        await sub.unsubscribe();
      }
      setIsSubscribed(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disable push');
    } finally {
      setIsBusy(false);
    }
  }, []);

  return {
    supported: typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window,
    permission,
    isSubscribed,
    isBusy,
    error,
    enablePush,
    disablePush,
  };
}
