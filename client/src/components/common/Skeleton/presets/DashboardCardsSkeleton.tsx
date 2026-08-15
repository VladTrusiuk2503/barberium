import React from 'react';
import Skeleton from '../Skeleton';
import styles from './DashboardCardsSkeleton.module.css';

const DashboardCardsSkeleton: React.FC = () => (
  <div className={styles.container}>
    <div className={styles.header}>
      <Skeleton variant="circle" width={56} height={56} />
      <div className={styles.headerText}>
        <Skeleton width="70%" height={20} />
        <Skeleton width="45%" height={14} />
      </div>
    </div>

    <div className={styles.cards}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={styles.card}>
          <Skeleton width="60%" height={12} />
          <Skeleton width="40%" height={24} />
        </div>
      ))}
    </div>

    <div className={styles.listSection}>
      <Skeleton width="50%" height={16} />
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className={styles.listItem}>
          <Skeleton variant="rounded" width={48} height={48} />
          <div className={styles.listDetails}>
            <Skeleton width="55%" height={14} />
            <Skeleton width="35%" height={12} />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export default DashboardCardsSkeleton;
