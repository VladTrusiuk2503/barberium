import React, { forwardRef } from 'react';
import styles from './Input.module.css';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label?: string;
  onChange?: (value: string, e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  helperText?: string;
  containerClassName?: string;
  showCounter?: boolean;
  maxLength?: number;
}

const Input = forwardRef<HTMLInputElement, InputProps>(({
  label,
  onChange,
  error,
  helperText,
  containerClassName = '',
  className = '',
  required,
  disabled,
  value,
  showCounter = false,
  maxLength,
  type = 'text',
  ...props
}, ref) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (onChange) {
      onChange(e.target.value, e);
    }
  };

  const currentLength = typeof value === 'string' ? value.length : 0;
  const hasCounter = showCounter && maxLength !== undefined;
  const hasFooterContent = hasCounter || error || helperText;

  const inputClasses = [
    styles.input,
    error && styles.inputError,
    disabled && styles.inputDisabled,
    className
  ].filter(Boolean).join(' ');

  const containerClasses = [
    styles.container,
    containerClassName
  ].filter(Boolean).join(' ');

  return (
    <div className={containerClasses}>
      {label && (
        <label className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      
      <input
        ref={ref}
        type={type}
        value={value}
        onChange={handleChange}
        className={inputClasses}
        required={required}
        disabled={disabled}
        maxLength={maxLength}
        aria-invalid={!!error}
        aria-describedby={
          error ? `${props.id || ''}-error` :
          helperText ? `${props.id || ''}-helper` : undefined
        }
        {...props}
      />
      
      {hasFooterContent && (
        <div className={styles.footer}>
          {hasCounter && (
            <div className={styles.counter}>
              {currentLength}/{maxLength}
            </div>
          )}
          {(error || helperText) && (
            <div
              id={`${props.id || ''}-${error ? 'error' : 'helper'}`}
              className={`${styles.text} ${error ? styles.errorText : styles.helperText}`}
            >
              {error || helperText}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

Input.displayName = 'Input';
export default Input;