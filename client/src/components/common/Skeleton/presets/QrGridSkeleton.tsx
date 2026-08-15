import React from 'react';
import Skeleton from '../Skeleton';
import styles from './QrGridSkeleton.module.css';

interface QrGridSkeletonProps {
  count?: number;
}

const QrGridSkeleton: React.FC<QrGridSkeletonProps> = ({ count = 4 }) => (
  <div className={styles.grid}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className={styles.card}>
        <div className={styles.header}>
          <Skeleton variant="circle" width={48} height={48} />
          <div className={styles.info}>
            <Skeleton width="70%" height={16} />
            <Skeleton width="40%" height={12} />
          </div>
        </div>
        <Skeleton className={styles.qrBox} variant="rounded" width="100%" height={180} />
        <Skeleton className={styles.button} variant="rounded" width={140} height={36} />
      </div>
    ))}
  </div>
);

export default QrGridSkeleton;
