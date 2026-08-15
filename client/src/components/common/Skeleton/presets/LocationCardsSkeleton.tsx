import React from 'react';
import Skeleton from '../Skeleton';
import styles from './LocationCardsSkeleton.module.css';

interface LocationCardsSkeletonProps {
  count?: number;
}

const LocationCardsSkeleton: React.FC<LocationCardsSkeletonProps> = ({ count = 3 }) => (
  <div className={styles.container}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className={styles.card}>
        <Skeleton variant="rounded" width={40} height={40} />
        <div className={styles.info}>
          <Skeleton width="42%" height={16} />
          <Skeleton width="68%" height={13} />
        </div>
        <div className={styles.actions}>
          <Skeleton variant="rounded" width={36} height={36} />
          <Skeleton variant="rounded" width={80} height={36} />
        </div>
      </div>
    ))}
  </div>
);

export default LocationCardsSkeleton;
