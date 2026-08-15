import React from 'react';
import Skeleton from '../Skeleton';
import styles from './SettingsGridSkeleton.module.css';

interface SettingsGridSkeletonProps {
  count?: number;
}

const SettingsGridSkeleton: React.FC<SettingsGridSkeletonProps> = ({ count = 4 }) => (
  <div className={styles.grid}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className={styles.card}>
        <div className={styles.cardHeader}>
          <Skeleton width="45%" height={16} />
          <Skeleton className={styles.toggle} width={44} height={24} variant="rounded" />
        </div>
        <Skeleton width="90%" height={13} />
        <Skeleton width="75%" height={13} />
      </div>
    ))}
  </div>
);

export default SettingsGridSkeleton;
