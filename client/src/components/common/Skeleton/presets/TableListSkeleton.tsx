import React from 'react';
import Skeleton from '../Skeleton';
import styles from './TableListSkeleton.module.css';

interface TableListSkeletonProps {
  rows?: number;
  columns?: number;
  columnWidths?: string[];
}

const DEFAULT_WIDTHS = ['55%', '70%', '45%', '50%'];

const TableListSkeleton: React.FC<TableListSkeletonProps> = ({
  rows = 6,
  columns = 4,
  columnWidths,
}) => {
  const widths = columnWidths ?? DEFAULT_WIDTHS.slice(0, columns);

  return (
    <div className={styles.container}>
      <div className={styles.table}>
        <div
          className={styles.tableHeader}
          style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
        >
          {widths.map((width, i) => (
            <Skeleton key={`h-${i}`} width={width} height={12} />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className={styles.tableRow}
            style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
          >
            {widths.map((width, colIndex) => (
              <Skeleton
                key={colIndex}
                width={colIndex === 0 ? '72%' : width}
                height={14}
              />
            ))}
          </div>
        ))}
      </div>

      <div className={styles.mobileList}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className={styles.mobileItem}>
            <div className={styles.mobileDetails}>
              <Skeleton width="65%" height={16} />
              <Skeleton width="45%" height={14} />
              <div style={{ display: 'flex', gap: 12 }}>
                <Skeleton width={80} height={12} />
                <Skeleton width={100} height={12} />
              </div>
            </div>
            <Skeleton width={16} height={16} variant="rect" />
          </div>
        ))}
      </div>
    </div>
  );
};

export default TableListSkeleton;
