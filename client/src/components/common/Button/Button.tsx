import React from 'react';
import styles from './Button.module.css';
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | 'primary'
    | 'secondary'
    | 'danger'
    | 'text'
    | 'text-only'
    | 'floating'
    | 'outline'
    | 'default';
  size?: 'small' | 'medium' | 'large';
  color?: 'primary' | 'danger' | 'success' | 'warning';
  isLoading?: boolean;
  fullWidth?: boolean;
  icon?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}
const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'default',
  size = 'medium',
  color,
  isLoading = false,
  fullWidth = false,
  icon,
  className = '',
  style,
  disabled,
  type = 'button',
  ...props
}) => {
  const buttonClasses = [
    styles.button,
    styles[variant],
    styles[size],
    color && styles[`color-${color}`],
    fullWidth && styles.fullWidth,
    isLoading && styles.loading,
    disabled && styles.disabled,
    className
  ].filter(Boolean).join(' ');
  return (
    <button
      type={type}
      className={buttonClasses}
      style={style}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <span className={styles.spinner}></span>
      )}
      {icon && !isLoading && (
        <span className={styles.icon}>{icon}</span>
      )}
      <span className={styles.content}>
        {children}
      </span>
    </button>
  );
};
export default Button;