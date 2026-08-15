import React, { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import styles from './ResetPasswordPage.module.css';
import Button from '../common/Button/Button';
import { resetPassword } from '../../api/authApi';

const ResetPasswordPage: React.FC = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get('token');

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError('');

        if (newPassword !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        if (newPassword.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }

        if (!token) {
            setError('No reset token found');
            return;
        }

        setIsLoading(true);

        try {
            const response = await resetPassword(token, newPassword, confirmPassword);

            if (response.success) {
                setSuccess(true);
                window.history.replaceState({}, '', window.location.pathname);

                setTimeout(() => {
                    navigate('/login', { replace: true });
                }, 3000);
            } else {
                setError(response.message || 'Failed to reset password');
            }
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'An error occurred. Please try again.';

            if (message.toLowerCase().includes('cannot be the same as the old password')) {
                setError('New password cannot be the same as your current password. Please choose a different password.');
            } else if (message.toLowerCase().includes('expired') || message.toLowerCase().includes('invalid or expired')) {
                setError('Reset link has expired or is invalid. Please request a new password reset.');
                setTimeout(() => {
                    navigate('/forgot-password');
                }, 3000);
            } else {
                setError(message);
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleBackToLogin = () => {
        navigate('/login');
    };

    if (!token) {
        return (
            <div className={styles.pageContainer}>
                <div className={styles.card}>
                    <div className={styles.logo}>
                        <h1 className={styles.logoText}>BarberShop Admin</h1>
                    </div>
                    <h2 className={styles.title}>Reset Password</h2>
                    <div className={styles.errorContainer}>
                        <div className={styles.errorIcon}>!</div>
                        <p className={styles.errorMessage}>No reset token provided. Please use the link from your email.</p>
                        <Button onClick={handleBackToLogin} className={styles.backToLoginButton}>
                            Back to Login
                        </Button>
                        <button
                            type="button"
                            onClick={() => navigate('/forgot-password')}
                            className={styles.requestNewLink}
                        >
                            Request New Reset Link
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.pageContainer}>
            <div className={styles.card}>
                <div className={styles.logo}>
                    <h1 className={styles.logoText}>BarberShop Admin</h1>
                </div>

                <h2 className={styles.title}>Reset Password</h2>

                {!success ? (
                    <>
                        <p className={styles.description}>
                            Create a new password for your account
                        </p>

                        <form onSubmit={handleSubmit} className={styles.form}>
                            <div className={styles.inputGroup}>
                                <label htmlFor="newPassword" className={styles.label}>New Password</label>
                                <input
                                    id="newPassword"
                                    type="password"
                                    placeholder="Enter new password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    required
                                    className={styles.input}
                                />
                            </div>

                            <div className={styles.inputGroup}>
                                <label htmlFor="confirmPassword" className={styles.label}>Confirm Password</label>
                                <input
                                    id="confirmPassword"
                                    type="password"
                                    placeholder="Confirm new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    required
                                    className={styles.input}
                                />
                            </div>

                            {error && <div className={styles.error}>{error}</div>}

                            <Button
                                type="submit"
                                fullWidth
                                isLoading={isLoading}
                                className={styles.submitButton}
                            >
                                Reset Password
                            </Button>

                            <button
                                type="button"
                                onClick={handleBackToLogin}
                                className={styles.backButton}
                            >
                                Back to Login
                            </button>
                        </form>
                    </>
                ) : (
                    <div className={styles.successContainer}>
                        <div className={styles.successIcon}>✓</div>
                        <p className={styles.successMessage}>
                            Password reset successfully!
                        </p>
                        <p className={styles.successHint}>
                            Redirecting you to the login page...
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ResetPasswordPage;
