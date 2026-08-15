import React, { useEffect, useState } from 'react';
import { IoCheckmarkCircleOutline, IoCloseOutline, IoMailOutline } from 'react-icons/io5';
import Button from '../Button/Button';
import { sendSupportMessage, type SupportCategory } from '../../../api/supportApi';
import styles from './SupportRequestModal.module.css';

const CATEGORIES: { value: SupportCategory; label: string }[] = [
  { value: 'Billing', label: 'Billing & subscription' },
  { value: 'Booking', label: 'Calendar & bookings' },
  { value: 'Account', label: 'Account & settings' },
  { value: 'Bug', label: 'Something is broken' },
  { value: 'Other', label: 'Other' },
];

interface SupportRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  locationName?: string;
}

const SupportRequestModal: React.FC<SupportRequestModalProps> = ({
  isOpen,
  onClose,
  locationName,
}) => {
  const [category, setCategory] = useState<SupportCategory>('Other');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCategory('Other');
    setMessage('');
    setError(null);
    setSuccessMessage(null);
    setIsSubmitting(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 10) {
      setError('Please write a bit more detail (at least 10 characters).');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await sendSupportMessage({
        category,
        message: trimmed,
        pageUrl: window.location.href,
        locationName,
      });
      setSuccessMessage(result.message || "Your message has been sent. We'll get back to you soon.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to send your message. Please try again or email support@barberium.app.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={isSubmitting ? undefined : onClose}>
      <div
        className={styles.modal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-modal-title"
      >
        <div className={styles.header}>
          <div className={styles.headerText}>
            <div className={styles.iconWrap} aria-hidden>
              <IoMailOutline />
            </div>
            <div>
              <h2 id="support-modal-title" className={styles.title}>
                Contact support
              </h2>
              <p className={styles.subtitle}>Describe the issue — we’ll reply by email.</p>
            </div>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close"
          >
            <IoCloseOutline />
          </button>
        </div>

        {successMessage ? (
          <div className={styles.successState}>
            <IoCheckmarkCircleOutline className={styles.successIcon} />
            <p className={styles.successText}>{successMessage}</p>
            <Button variant="primary" onClick={onClose} fullWidth>
              Done
            </Button>
          </div>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.label} htmlFor="support-category">
              Topic
            </label>
            <select
              id="support-category"
              className={styles.select}
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportCategory)}
              disabled={isSubmitting}
            >
              {CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>

            <label className={styles.label} htmlFor="support-message">
              How can we help?
            </label>
            <textarea
              id="support-message"
              className={styles.textarea}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What went wrong, and what did you expect to happen?"
              rows={5}
              maxLength={4000}
              disabled={isSubmitting}
              required
            />
            <div className={styles.counter}>{message.length} / 4000</div>

            {error && <p className={styles.error}>{error}</p>}

            <div className={styles.actions}>
              <Button variant="secondary" onClick={onClose} disabled={isSubmitting} type="button">
                Cancel
              </Button>
              <Button variant="primary" type="submit" isLoading={isSubmitting}>
                Send message
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default SupportRequestModal;
