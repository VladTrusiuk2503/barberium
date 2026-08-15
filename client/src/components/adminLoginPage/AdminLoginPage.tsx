// AdminLoginPage.tsx
import React, { useState, useEffect, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './AdminLoginPage.module.css';
import { loginAdmin } from '../../api/authApi';
import { useAuth } from './AuthContext';

const AdminLoginPage: React.FC = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'Sign In | Barberium';
        const meta = document.querySelector('meta[name="description"]');
        if (meta) {
            meta.setAttribute(
                'content',
                'Sign in to your Barberium dashboard — manage your barbershop schedule, clients, and online bookings.'
            );
        }
    }, []);

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            const authData = await loginAdmin({ username, password });
            login(authData);
            
            setTimeout(() => {
                window.location.href = authData.Role === 'SuperAdmin' ? '/superadmin' : '/settings';
            }, 100);
        } catch (err: any) {
            const message = err.message || 'Failed to login. Check your username and password.';
            setError(message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGetStartedClick = () => {
        navigate('/onboarding');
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
                    New to Barberium?{' '}
                    <button type="button" onClick={handleGetStartedClick}>Start free trial →</button>
                </span>
            </div>

            <div className={styles.centerArea}>
                <div className={styles.loginCard}>
                    <h1 className={styles.title}>Sign in to Barberium</h1>

                    <form onSubmit={handleSubmit} className={styles.form}>
                        <div className={styles.inputGroup}>
                            <label htmlFor="username" className={styles.label}>Email</label>
                            <input
                                id="username"
                                type="email"
                                placeholder="you@yourshop.com"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                                autoComplete="email"
                                className={styles.input}
                            />
                        </div>

                        <div className={styles.inputGroup}>
                            <div className={styles.labelRow}>
                                <label htmlFor="password" className={styles.label}>Password</label>
                                <button
                                    type="button"
                                    className={styles.forgotPassword}
                                    onClick={() => navigate('/forgot-password')}
                                >
                                    Forgot password?
                                </button>
                            </div>
                            <input
                                id="password"
                                type="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                                className={styles.input}
                            />
                        </div>

                        {error && <div className={styles.error}>{error}</div>}

                        <button
                            type="submit"
                            disabled={isLoading}
                            className={styles.loginButton}
                        >
                            {isLoading ? 'Signing in...' : 'Sign in'}
                        </button>
                    </form>

                    <div className={styles.registerSection}>
                        <p className={styles.registerText}>Don't have an account?</p>
                        <button
                            type="button"
                            onClick={handleGetStartedClick}
                            className={styles.registerButton}
                        >
                            Get started for your barbershop →
                        </button>
                    </div>

                    <p className={styles.supportLine}>
                        Trouble signing in? Email <a href="mailto:support@barberium.app">support@barberium.app</a>
                    </p>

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

export default AdminLoginPage;