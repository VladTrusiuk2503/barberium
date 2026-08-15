// MasterListPage.tsx
import React, { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './MasterListPage.module.css';
import { IoAdd } from 'react-icons/io5';
import Header from '../../common/Header/Header';
import { FaPlus } from 'react-icons/fa';
import Button from '../../common/Button/Button';
import DataLoadError from '../../common/DataLoadError/DataLoadError';
import { AvatarListSkeleton } from '../../common/Skeleton';
import { type MasterListModel, UI_COLORS } from '../../types';
import { fetchMasterList } from '../../../api/masterApi';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../../config/apiBaseUrl';
import { useAsyncList } from '../../../hooks/useAsyncList';

const MasterListPage: React.FC = () => {
  const navigate = useNavigate();

  const loadMasters = useCallback(async () => {
    const token =
      localStorage.getItem('accessToken') ||
      localStorage.getItem('token') ||
      sessionStorage.getItem('accessToken') ||
      sessionStorage.getItem('token');
    if (!token) {
      navigate('/login');
      throw new Error('Not authenticated');
    }
    return fetchMasterList();
  }, [navigate]);

  const { data: masters, isLoading, showLoadError, isEmpty, loadError, retry } =
    useAsyncList(loadMasters, [loadMasters]);

  const handleAddMasterClick = () => {
    navigate('/masters/new');
  };

  const handleMasterClick = (masterId: number) => {
    navigate(`/masters/edit/${masterId}`);
  };

  const desktopAddButton = (
    <Button onClick={handleAddMasterClick} size="small">
      <IoAdd style={{ marginRight: '4px' }} />Add barber
    </Button>
  );

  if (isLoading) {
    return (
      <div className={styles.mastersPage}>
        <Header title="Barbers" desktopAction={desktopAddButton} />
        <div className={styles.mastersPage__listContainer}>
          <AvatarListSkeleton rows={6} />
        </div>
      </div>
    );
  }

  if (showLoadError) {
    return (
      <div className={styles.mastersPage}>
        <Header title="Barbers" desktopAction={desktopAddButton} />
        <div className={styles.mastersPage__listContainer}>
          <DataLoadError error={loadError} onRetry={retry} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.mastersPage}>
      <Header
        title="Barbers"
        desktopAction={desktopAddButton}
      />
      
      <div className={styles.mastersPage__listContainer}>
        {isEmpty ? (
          <div className={styles.mastersPage__emptyState}>
            <div className={styles.mastersPage__emptyStateContent}>
              <img
                src="/empty-states/empty-no-barbers.png"
                alt=""
                className={styles.mastersPage__emptyStateIcon}
              />
              <p className={styles.mastersPage__emptyStateText}>No barbers found</p>
              <Button 
                onClick={handleAddMasterClick} 
                size="medium"
                className={styles.mastersPage__emptyStateButton}
              >
                <IoAdd /> Add first barber
              </Button>
            </div>
          </div>
        ) : (
          masters.map(master => {
            const avatarUrl = resolveMediaUrl(master.avatarUrl);
            
            return (
              <div
                key={master.id}
                className={styles.mastersPage__item}
                onClick={() => handleMasterClick(master.id)}
              >
                <div className={styles.mastersPage__avatarContainer}>
                  <img
                    src={avatarUrl}
                    alt={master.name}
                    className={styles.mastersPage__avatar}
                    onError={(e) => {
                      e.currentTarget.src = DEFAULT_AVATAR_PATH;
                    }}
                  />
                </div>
                
                <div className={styles.mastersPage__details}>
                  <div className={styles.mastersPage__name}>{master.name}</div>
                  <div className={styles.mastersPage__status}>
                    <span
                      className={styles.mastersPage__statusDot}
                      style={{ 
                        backgroundColor: master.isActive ? UI_COLORS.Completed : UI_COLORS.Cancelled 
                      }}
                    />
                    {master.isActive ? 'Active' : 'Inactive'}
                  </div>
                </div>
                
                <div className={styles.mastersPage__arrow}>&gt;</div>
              </div>
            );
          })
        )}
      </div>

      <div className={styles.mastersPage__floatingButton}>
        <Button variant="floating" onClick={handleAddMasterClick}>
          <FaPlus />
        </Button>
      </div>
    </div>
  );
};

export default MasterListPage;
