import React from 'react';
import Button from '../Button/Button';
import { getLoadErrorPresentation } from '../../../utils/networkError';
import styles from './DataLoadError.module.css';

type DataLoadErrorProps = {
  error: unknown;
  onRetry: () => void;
  className?: string;
};

const DataLoadError: React.FC<DataLoadErrorProps> = ({ error, onRetry, className }) => {
  const { title, message, isOffline } = getLoadErrorPresentation(error);

  return (
    <div className={`${styles.container} ${className ?? ''}`}>
      <div className={styles.content}>
        <div className={styles.icon} aria-hidden>
          {isOffline ? '📡' : '⚠️'}
        </div>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.message}>{message}</p>
        <Button onClick={onRetry} variant="primary" className={styles.retryButton}>
          Try again
        </Button>
      </div>
    </div>
  );
};

export default DataLoadError;
