import React from 'react';
import styles from './LoadingSpinner.module.css';

interface LoadingSpinnerProps {
  text?: string;
  fullScreen?: boolean;
  size?: 'small' | 'medium' | 'large';
  centerInContainer?: boolean;
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  text,
  fullScreen = false,
  size = 'medium',
  centerInContainer = true,
}) => {
  const spinnerContent = (
    <div
      className={`${styles.spinnerContainer} ${styles[size]} ${centerInContainer ? styles.centerInContainer : ''}`}
      role="status"
      aria-live="polite"
      aria-label={text ?? 'Loading'}
    >
      <div className={styles.spinnerWrapper}>
        <div className={styles.spinner} />
        <div className={styles.spinnerRing} />
      </div>
    </div>
  );

  if (fullScreen) {
    return <div className={styles.fullScreenOverlay}>{spinnerContent}</div>;
  }

  return spinnerContent;
};

export default LoadingSpinner;
