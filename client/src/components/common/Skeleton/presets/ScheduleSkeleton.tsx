import React from 'react';
import Skeleton from '../Skeleton';
import styles from './ScheduleSkeleton.module.css';

const ScheduleSkeleton: React.FC = () => (
  <>
    <div className={styles.controls}>
      <div className={styles.viewToggle}>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" width={56} height={34} />
        ))}
      </div>
      <div className={styles.periodNav}>
        <Skeleton variant="circle" width={32} height={32} />
        <Skeleton width={120} height={16} />
        <Skeleton variant="circle" width={32} height={32} />
      </div>
      <Skeleton variant="rounded" width={100} height={34} />
    </div>

    <div className={styles.calendar}>
      <div className={styles.weekHeader}>
        <div />
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} width="70%" height={14} style={{ margin: '0 auto' }} />
        ))}
      </div>
      <div className={styles.weekGrid}>
        <div className={styles.timeCol}>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} width={36} height={12} />
          ))}
        </div>
        {Array.from({ length: 7 }).map((_, dayIndex) => (
          <div key={dayIndex} className={styles.dayCol}>
            {Array.from({ length: 4 }).map((_, slotIndex) => (
              <Skeleton
                key={slotIndex}
                className={styles.slot}
                variant="rounded"
                width="100%"
                height={slotIndex % 2 === 0 ? 56 : 40}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  </>
);

export default ScheduleSkeleton;
