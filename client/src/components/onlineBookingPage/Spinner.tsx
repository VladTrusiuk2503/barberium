import React from 'react';
import styles from './Spinner.module.css';
interface SpinnerProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
}
const Spinner: React.FC<SpinnerProps> = ({ 
  size = 'medium',
  color = '#1E3A5F'
}) => {
  return (
    <div className={`${styles.spinner} ${styles[size]}`}>
      <div 
        className={styles.loader}
        style={{ borderTopColor: color }}
      />
    </div>
  );
};
export default Spinner;