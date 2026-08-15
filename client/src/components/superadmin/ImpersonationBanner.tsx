import React, { useState } from 'react';
import { IoEyeOutline, IoClose } from 'react-icons/io5';
import { restoreSuperAdminSession, isImpersonating } from '../../api/superAdminApi';
import { useAuth } from '../adminLoginPage/AuthContext';
import styles from './ImpersonationBanner.module.css';

const ImpersonationBanner: React.FC = () => {
  const { login } = useAuth();
  const [expanded, setExpanded] = useState(false);

  if (!isImpersonating()) return null;

  const handleExit = () => {
    const backup = restoreSuperAdminSession();
    if (backup) {
      login(backup);
      window.location.href = '/superadmin';
    } else {
      localStorage.removeItem('isImpersonating');
      window.location.href = '/login';
    }
  };

  const username = localStorage.getItem('username') || 'account';
  const shortName = username.length > 18 ? `${username.slice(0, 16)}…` : username;

  return (
    <div
      className={`${styles.widget} ${expanded ? styles.widgetExpanded : ''}`}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        className={styles.toggle}
        onClick={() => setExpanded((v) => !v)}
        title={`Viewing as ${username}`}
        aria-expanded={expanded}
      >
        <IoEyeOutline className={styles.icon} aria-hidden />
        <span className={styles.label}>{shortName}</span>
      </button>

      {expanded && (
        <div className={styles.panel}>
          <p className={styles.hint}>Support mode — viewing client account</p>
          <button type="button" onClick={handleExit} className={styles.exitBtn}>
            Exit to Super Admin
          </button>
        </div>
      )}

      <button
        type="button"
        className={styles.closeBtn}
        onClick={handleExit}
        title="Exit impersonation"
        aria-label="Exit impersonation"
      >
        <IoClose aria-hidden />
      </button>
    </div>
  );
};

export default ImpersonationBanner;
