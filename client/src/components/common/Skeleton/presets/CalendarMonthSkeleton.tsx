import React from 'react';
import Skeleton from '../Skeleton';
import styles from './CalendarMonthSkeleton.module.css';

const CalendarMonthSkeleton: React.FC = () => (
  <div className={styles.container}>
    <div className={styles.header}>
      <Skeleton variant="circle" width={32} height={32} />
      <Skeleton width={140} height={18} />
      <Skeleton variant="circle" width={32} height={32} />
    </div>

    <div className={styles.weekDays}>
      {Array.from({ length: 7 }).map((_, i) => (
        <Skeleton key={i} width="60%" height={12} style={{ margin: '0 auto' }} />
      ))}
    </div>

    <div className={styles.grid}>
      {Array.from({ length: 35 }).map((_, i) => (
        <Skeleton key={i} className={styles.day} variant="rounded" width="100%" height="100%" />
      ))}
    </div>
  </div>
);

export default CalendarMonthSkeleton;
