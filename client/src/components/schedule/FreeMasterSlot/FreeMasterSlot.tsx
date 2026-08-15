import React, { memo } from 'react';
import styles from './FreeMasterSlot.module.css';
import type { Master } from '../../types';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../../config/apiBaseUrl';

interface FreeMasterSlotProps {
  masters: Master[];
  count: number;
  onClick: (e: React.MouseEvent) => void;
  isEmpty?: boolean; // Новий пропс для позначення порожнього стану
}

const FreeMasterSlot: React.FC<FreeMasterSlotProps> = memo(({ masters, count, onClick, isEmpty = false }) => {
  // Якщо це порожній слот (немає вільних майстрів)
  if (isEmpty || count === 0) {
    return (
      <div 
        className={`${styles.freeMasterSlot} ${styles.freeMasterSlot_empty}`}
        onClick={onClick}
        data-empty="true"
      >
        <div className={styles.freeMasterSlot__content}>
          <div className={styles.freeMasterSlot__noMasters}>
            <span>NO FREE MASTERS</span>
          </div>
        </div>
      </div>
    );
  }

  const visibleMasters = masters.slice(0, 3);
  const excessCount = count - visibleMasters.length;

  return (
    <div className={styles.freeMasterSlot} onClick={onClick}>
      <div className={styles.freeMasterSlot__content}>
        <div className={styles.freeMasterSlot__avatars}>
          {visibleMasters.map(m => {
            const avatarUrl = resolveMediaUrl(m.avatarUrl, DEFAULT_AVATAR_PATH);
            return (
              <img
                key={m.id}
                src={avatarUrl}
                alt={m.name}
                className={styles.freeMasterSlot__avatar}
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_AVATAR_PATH;
                }}
              />
            );
          })}
          {excessCount > 0 && (
            <div className={styles.freeMasterSlot__excess}>+{excessCount}</div>
          )}
        </div>
        <div className={styles.freeMasterSlot__text}>
          <span>{count} Free Barbers</span>
        </div>
      </div>
    </div>
  );
});

export default FreeMasterSlot;