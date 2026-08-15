import React from 'react';
import Skeleton from '../Skeleton';
import styles from './AvatarListSkeleton.module.css';

interface AvatarListSkeletonProps {
  rows?: number;
  avatarSize?: number;
}

const AvatarListSkeleton: React.FC<AvatarListSkeletonProps> = ({
  rows = 5,
  avatarSize = 52,
}) => (
  <div className={styles.container}>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className={styles.item}>
        <Skeleton variant="circle" width={avatarSize} height={avatarSize} />
        <div className={styles.details}>
          <Skeleton width="48%" height={16} />
          <Skeleton width="32%" height={12} />
        </div>
        <Skeleton width={16} height={16} variant="rect" />
      </div>
    ))}
  </div>
);

export default AvatarListSkeleton;
