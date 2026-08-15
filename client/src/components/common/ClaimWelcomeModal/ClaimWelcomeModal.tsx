import React, { useEffect } from 'react';
import { IoCloseOutline, IoLaptopOutline, IoPhonePortraitOutline } from 'react-icons/io5';
import styles from './ClaimWelcomeModal.module.css';

export const CLAIM_WELCOME_MODAL_KEY = 'showClaimWelcomeModal';
export const CLAIM_WELCOME_DISCOUNT_KEY = 'claimWelcomeDiscountPercent';

interface ClaimWelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  discountPercent?: number;
}

const ClaimWelcomeModal: React.FC<ClaimWelcomeModalProps> = ({
  isOpen,
  onClose,
  discountPercent = 0,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="claim-welcome-title"
      >
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close"
        >
          <IoCloseOutline />
        </button>

        <svg className={styles.logo} viewBox="0 0 200 200" aria-hidden="true">
          <g transform="rotate(-20 100 100)">
            <polygon points="188,100 122,84 100,100 118,126" />
          </g>
          <g transform="rotate(110 100 100)">
            <polygon points="165,100 118,88 100,100 112,116" />
          </g>
          <g transform="rotate(220 100 100)">
            <polygon points="150,100 116,90 100,100 110,112" />
          </g>
        </svg>

        <h2 id="claim-welcome-title" className={styles.title}>
          Welcome to Barberium!
        </h2>

        <p className={styles.body}>
          Your page is ready. Here&apos;s where each part works best:
        </p>

        <ul className={styles.deviceList}>
          <li>
            <span className={styles.deviceLabel}>
              <IoLaptopOutline aria-hidden />
              <strong>Laptop</strong>
            </span>
            <span>Admin: calendar, services, barbers, settings, billing</span>
          </li>
          <li>
            <span className={styles.deviceLabel}>
              <IoPhonePortraitOutline aria-hidden />
              <strong>Phone</strong>
            </span>
            <span>Your public booking page — and the barber day view via QR</span>
          </li>
        </ul>

        <p className={styles.hint}>
          Finish setup on a computer when you can — it&apos;s built for that.
        </p>

        {discountPercent > 0 && (
          <div className={styles.discountBox}>
            Enjoy {discountPercent}% Off Forever
          </div>
        )}

        <button type="button" className={styles.okButton} onClick={onClose}>
          Got it
        </button>
      </div>
    </div>
  );
};

export default ClaimWelcomeModal;
