import React, { useState, useEffect, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './ForgotPasswordPage.module.css';
import { forgotPassword } from '../../api/authApi';

const ForgotPasswordPage: React.FC = () => {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'Reset Password | Barberium';
        const meta = document.querySelector('meta[name="description"]');
        if (meta) {
            meta.setAttribute(
                'content',
                'Reset your Barberium password. We will email you a secure link to choose a new password.'
            );
        }
    }, []);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        
        try {
            const response = await forgotPassword(email);
            
            if (response.success) {
                setSuccess(true);
                setEmail('');
            } else {
                setError(response.message || 'Failed to send reset email');
            }
        } catch (err: any) {
            setError(err.message || 'An error occurred. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    const handleBackToLogin = () => {
        navigate('/login');
    };

    return (
        <div className={styles.pageContainer}>
            <div className={styles.topBar}>
                <a href="/" className={styles.brand} aria-label="Barberium home">
                    <svg className={styles.brandMark} viewBox="0 0 200 200" aria-hidden="true">
                        <g transform="rotate(-20 100 100)"><polygon points="188,100 122,84 100,100 118,126" fill="#2196F3" /></g>
                        <g transform="rotate(110 100 100)"><polygon points="165,100 118,88 100,100 112,116" fill="#2196F3" /></g>
                        <g transform="rotate(220 100 100)"><polygon points="150,100 116,90 100,100 110,112" fill="#2196F3" /></g>
                    </svg>
                    <span className={styles.brandWord}>barberium</span>
                </a>
                <span className={styles.topBarNote}>
                    New to Barberium? <a href="/onboarding">Start free trial →</a>
                </span>
            </div>

            <div className={styles.centerArea}>
            <div className={styles.loginCard}>
                <h1 className={styles.title}>Reset your password</h1>
                
                {!success ? (
                    <>
                        <p className={styles.subtitle}>
                            Enter the email on your account and we'll send you a link to reset your password.
                        </p>
                        
                        <form onSubmit={handleSubmit} className={styles.form}>
                            <div className={styles.inputGroup}>
                                <label htmlFor="email" className={styles.label}>Email or Username</label>
                                <input
                                    id="email"
                                    type="text"
                                    placeholder="Enter your email or username"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    className={styles.input}
                                />
                            </div>
                            
                            {error && <div className={styles.error}>{error}</div>}
                            
                            <button
                                type="submit"
                                disabled={isLoading}
                                className={styles.submitButton}
                            >
                                {isLoading ? 'Sending...' : 'Send reset link'}
                            </button>
                            
                            <button
                                type="button"
                                onClick={handleBackToLogin}
                                className={styles.backButton}
                            >
                                Back to login
                            </button>
                        </form>
                    </>
                ) : (
                    <div className={styles.successContainer}>
                        <div className={styles.successIcon}>✓</div>
                        <p className={styles.successMessage}>
                            Password reset link has been sent to your email address.
                        </p>
                        <p className={styles.successHint}>
                            Please check your inbox and follow the instructions to reset your password.
                        </p>
                        <button
                            type="button"
                            onClick={handleBackToLogin}
                            className={styles.backToLoginButton}
                        >
                            Return to login
                        </button>
                    </div>
                )}

                <p className={styles.legalLinks}>
                    <a href="/" target="_blank" rel="noopener noreferrer">Home</a>
                    {' · '}
                    <a href="/pricing" target="_blank" rel="noopener noreferrer">Pricing</a>
                    {' · '}
                    <a href="/terms" target="_blank" rel="noopener noreferrer">Terms</a>
                    {' · '}
                    <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</a>
                    {' · '}
                    <a href="/refund" target="_blank" rel="noopener noreferrer">Refund</a>
                </p>
            </div>
            </div>

            <div className={styles.footer}>
                © 2026 Barberium. All rights reserved.
            </div>
        </div>
    );
};

export default ForgotPasswordPage;
