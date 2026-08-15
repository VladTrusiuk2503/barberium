import React, { useState, useEffect } from 'react';
import styles from './WidgetHeader.module.css';
import { resolveUploadUrl } from '../../config/apiBaseUrl';

interface WidgetHeaderProps {
  locationName?: string;
  logoUrl?: string;
}

const WidgetHeader: React.FC<WidgetHeaderProps> = ({ locationName, logoUrl }) => {
  const [logoSrc, setLogoSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!logoUrl?.trim()) {
      setLogoSrc(null);
      return;
    }

    const url = resolveUploadUrl(logoUrl);
    if (!url) {
      setLogoSrc(null);
      return;
    }

    const img = new Image();
    img.onload = () => setLogoSrc(url);
    img.onerror = () => setLogoSrc(null);
    img.src = url;
  }, [logoUrl]);

  return (
    <header className={styles.header}>
      <div className={styles.headerContent}>
        {logoSrc && (
          <img
            src={logoSrc}
            alt={locationName || 'Barbershop'}
            className={styles.logo}
            onError={() => setLogoSrc(null)}
            loading="eager"
          />
        )}
        <div className={styles.info}>
          <span className={styles.badge}>Book appointment</span>
          {locationName && <h1 className={styles.name}>{locationName}</h1>}
        </div>
      </div>
    </header>
  );
};

export default WidgetHeader;
