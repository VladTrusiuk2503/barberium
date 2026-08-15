import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './MasterLoginPage.module.css';
import { useMasterAuth } from './MasterAuthContext';
import {
  clearMasterDeviceAuth,
  getMasterDeviceAuth,
} from '../../utils/masterDeviceAuth';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../config/apiBaseUrl';

const MasterLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { qrLogin, pinLogin } = useMasterAuth();
  const deviceAuth = useMemo(() => getMasterDeviceAuth(), []);
  const [pin, setPin] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const avatarUrl = resolveMediaUrl(deviceAuth?.avatarUrl, DEFAULT_AVATAR_PATH);

  const handleQrRelogin = async () => {
    if (!deviceAuth?.qrIdentifier) return;
    setIsBusy(true);
    setError(null);
    try {
      await qrLogin(deviceAuth.qrIdentifier);
      navigate('/master/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceAuth?.masterId) return;
    setIsBusy(true);
    setError(null);
    try {
      await pinLogin(deviceAuth.masterId, pin);
      navigate('/master/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN sign-in failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleForget = () => {
    clearMasterDeviceAuth();
    setError(null);
    window.location.reload();
  };

  return (
    <div className={styles.pageContainer}>
      <div className={styles.messageCard}>
        {deviceAuth ? (
          <>
            <img
              src={avatarUrl}
              alt=""
              className={styles.avatar}
              onError={(e) => {
                e.currentTarget.src = DEFAULT_AVATAR_PATH;
              }}
            />
            <h1 className={styles.messageTitle}>Welcome back, {deviceAuth.name}</h1>
            <p className={styles.messageText}>
              Sign in again without scanning the admin QR code.
            </p>

            {deviceAuth.qrIdentifier && (
              <button
                type="button"
                className={styles.primaryButton}
                disabled={isBusy}
                onClick={() => void handleQrRelogin()}
              >
                {isBusy ? 'Signing in…' : 'Continue as this barber'}
              </button>
            )}

            <form className={styles.pinForm} onSubmit={handlePinLogin}>
              <label className={styles.pinLabel}>
                Or enter your device PIN
                <input
                  className={styles.pinInput}
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••"
                />
              </label>
              <button
                type="submit"
                className={styles.secondaryButton}
                disabled={isBusy || pin.length < 4}
              >
                Sign in with PIN
              </button>
            </form>

            {error && <p className={styles.error}>{error}</p>}

            <button type="button" className={styles.forgetLink} onClick={handleForget}>
              Forget this device
            </button>
            <p className={styles.hint}>
              Or ask your admin for a fresh QR code if this device was reset.
            </p>
          </>
        ) : (
          <>
            <h1 className={styles.messageTitle}>You are logged out</h1>
            <p className={styles.messageText}>Scan your QR code in the admin panel</p>
          </>
        )}
      </div>
    </div>
  );
};

export default MasterLoginPage;
