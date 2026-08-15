import React from 'react';
import Skeleton from '../Skeleton';
import styles from './FormSkeleton.module.css';

interface FormSkeletonProps {
  fields?: number;
  withAvatar?: boolean;
}

const FormSkeleton: React.FC<FormSkeletonProps> = ({ fields = 4, withAvatar = false }) => (
  <div className={styles.page}>
    <div className={styles.header}>
      <div className={styles.headerLeft}>
        <Skeleton variant="circle" width={32} height={32} />
        <Skeleton width={140} height={18} />
      </div>
      <Skeleton variant="rounded" width={72} height={36} />
    </div>

    <div className={styles.content}>
      {withAvatar && (
        <div className={styles.avatarSection}>
          <Skeleton variant="circle" width={96} height={96} />
          <Skeleton width={120} height={14} />
        </div>
      )}

      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className={styles.field}>
          <Skeleton width={i === 0 ? '35%' : '28%'} height={13} />
          <Skeleton variant="rounded" width="100%" height={44} />
        </div>
      ))}
    </div>
  </div>
);

export default FormSkeleton;
