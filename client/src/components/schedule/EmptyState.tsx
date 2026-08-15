// EmptyState.tsx
import React from 'react';
import styles from './EmptyState.module.css';

interface EmptyStateProps {
  className?: string;
}

const EmptyState: React.FC<EmptyStateProps> = ({ className }) => {
  return (
    <div className={`${styles.emptyState} ${className || ''}`}>
      <div className={styles.emptyStateContent}>
        <svg 
          className={styles.emptyStateIcon} 
          width="64" 
          height="64" 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="1.5" 
          strokeLinecap="round" 
          strokeLinejoin="round"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
          <path d="M8 14h.01"></path>
          <path d="M12 14h.01"></path>
          <path d="M16 14h.01"></path>
          <path d="M8 18h.01"></path>
          <path d="M12 18h.01"></path>
          <path d="M16 18h.01"></path>
        </svg>
        <p className={styles.emptyStateText}>
          Your calendar is not ready yet
        </p>
        <p className={styles.emptyStateSubtext}>
          To accept bookings, the calendar needs to know your barbers and services.
        </p>
      </div>
    </div>
  );
};

export default EmptyState;