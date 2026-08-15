import React, { useState, useEffect } from 'react';
import styles from './PublicHeader.module.css';
import { resolveUploadUrl } from '../../config/apiBaseUrl';

interface PublicHeaderProps {
  locationName?: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
}

const PublicHeader: React.FC<PublicHeaderProps> = ({
  locationName,
  logoUrl,
  address,
  phone,
  email,
}) => {
  const [logoSrc, setLogoSrc] = useState<string | null>(null);
  const [isLoadingLogo, setIsLoadingLogo] = useState(false);

  useEffect(() => {
    if (!logoUrl?.trim()) {
      setLogoSrc(null);
      setIsLoadingLogo(false);
      return;
    }

    const url = resolveUploadUrl(logoUrl);
    if (!url) {
      setLogoSrc(null);
      setIsLoadingLogo(false);
      return;
    }

    setIsLoadingLogo(true);
    setLogoSrc(null);

    const img = new Image();
    img.onload = () => {
      setLogoSrc(url);
      setIsLoadingLogo(false);
    };
    img.onerror = () => {
      setLogoSrc(null);
      setIsLoadingLogo(false);
    };
    img.src = url;
  }, [logoUrl]);

  const hasContact = Boolean(phone || email);

  return (
    <header className={styles.header}>
      <div className={styles.headerContent}>
        <div className={styles.leftSection}>
          {isLoadingLogo && <div className={styles.logoPlaceholder} />}
          {logoSrc && (
            <img
              src={logoSrc}
              alt={locationName || 'Barbershop'}
              className={styles.logo}
              onError={() => setLogoSrc(null)}
              loading="eager"
            />
          )}
          <div className={styles.infoContainer}>
            {locationName && (
              <h1 className={styles.locationName}>{locationName}</h1>
            )}
            {address && (
              <p className={styles.locationAddress}>
                <span className={styles.addressIcon}>📍</span>
                {address}
              </p>
            )}
          </div>
        </div>

        {hasContact && (
          <div className={styles.contactColumn}>
            {phone && (
              <a href={`tel:${phone.replace(/\s/g, '')}`} className={styles.contactLink}>
                <span className={styles.contactIcon}>📞</span>
                {phone}
              </a>
            )}
            {email && (
              <a href={`mailto:${email}`} className={styles.contactLink}>
                <span className={styles.contactIcon}>✉️</span>
                {email}
              </a>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

export default PublicHeader;
