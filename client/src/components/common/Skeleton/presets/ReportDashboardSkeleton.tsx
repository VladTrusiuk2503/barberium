import React from 'react';
import Skeleton from '../Skeleton';
import styles from './ReportDashboardSkeleton.module.css';

const BAR_HEIGHTS = [120, 160, 90, 180, 110, 140, 75];

const ReportDashboardSkeleton: React.FC = () => (
  <>
    <div className={styles.grid}>
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className={styles.card}>
          <Skeleton width="55%" height={13} />
          <Skeleton width="40%" height={28} />
          <Skeleton width="35%" height={12} />
        </div>
      ))}
    </div>

    <div className={styles.chartArea}>
      <Skeleton width="30%" height={16} />
      <div className={styles.chartBars}>
        {BAR_HEIGHTS.map((height, i) => (
          <Skeleton
            key={i}
            className={styles.bar}
            variant="rounded"
            width="100%"
            height={height}
          />
        ))}
      </div>
    </div>
  </>
);

export default ReportDashboardSkeleton;
