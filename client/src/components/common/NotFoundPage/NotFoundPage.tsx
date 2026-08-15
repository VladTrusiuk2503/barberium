import React from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../Button/Button';
import styles from './NotFoundPage.module.css';

interface NotFoundPageProps {
  homePath?: string;
  homeLabel?: string;
}

const NotFoundPage: React.FC<NotFoundPageProps> = ({
  homePath = '/schedule',
  homeLabel = 'Go to Schedule',
}) => {
  const navigate = useNavigate();

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>404 — Page not found</h1>
      <p className={styles.subtitle}>The page you requested could not be found.</p>
      <Button variant="primary" onClick={() => navigate(homePath)}>
        {homeLabel}
      </Button>
    </div>
  );
};

export default NotFoundPage;
