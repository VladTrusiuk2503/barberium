import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import styles from './QrLoginPage.module.css';
import { useMasterAuth } from './MasterAuthContext';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../config/apiBaseUrl';
import { ensureMasterManifest } from '../../pwa/ensureMasterManifest';
import { waitForAppShellReady } from '../../pwa/waitForAppShellReady';
import { usePwaInstall } from '../../hooks/usePwaInstall';

const QrLoginPage: React.FC = () => {
    const { identifier } = useParams<{ identifier: string }>();
    const { master, qrLogin } = useMasterAuth();
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [isPwaMode, setIsPwaMode] = useState(false);
    const [isPwaLaunching, setIsPwaLaunching] = useState(false);
    const navigate = useNavigate();
    const {
        platform,
        canNativeInstall,
        isInstalling,
        justInstalled,
        needsSafariOnIos,
        isIosSafari,
        install,
    } = usePwaInstall();

    useEffect(() => {
        ensureMasterManifest();
    }, []);

    useEffect(() => {
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
        const isiOSStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
        const isPwa = isStandalone || isiOSStandalone;
        setIsPwaMode(isPwa);
    }, [master]);

    useEffect(() => {
        if (master) {
            setIsLoading(false);
        }
    }, [master]);

    useEffect(() => {
        if (!master || (!isPwaMode && !justInstalled)) return;

        let cancelled = false;
        setIsPwaLaunching(true);

        void waitForAppShellReady().then(() => {
            if (!cancelled) {
                navigate('/master/dashboard', { replace: true });
            }
        });

        return () => {
            cancelled = true;
        };
    }, [master, isPwaMode, justInstalled, navigate]);

    useEffect(() => {
        const performLogin = async () => {
            if (master) return;
            if (!identifier) {
                setError('Invalid QR link');
                setIsLoading(false);
                return;
            }
            if (isPwaMode) return;
            await handleQrLogin();
        };
        performLogin();
    }, [identifier, master, isPwaMode]);

    const handleQrLogin = async () => {
        try {
            setIsLoading(true);
            setError('');
            await qrLogin(identifier!);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Sign-in failed';
            setError(message);
            setIsLoading(false);
        }
    };

    const handleInstall = async () => {
        const outcome = await install();
        if (outcome === 'accepted') {
            setIsPwaLaunching(true);
            await waitForAppShellReady();
            navigate('/master/dashboard', { replace: true });
        }
    };

    const handleOpenDashboard = () => {
        navigate('/master/dashboard', { replace: true });
    };

    const handleDevPwaMode = () => {
        setIsPwaMode(true);
        if (master) {
            navigate('/master/dashboard', { replace: true });
        }
    };

    const handleDevBrowserMode = () => {
        setIsPwaMode(false);
    };

    if (isPwaLaunching || (master && (isPwaMode || justInstalled))) {
        return (
            <div className={styles.container}>
                <div className={`${styles.card} ${styles.cardCompact}`}>
                    <div className={styles.spinner} aria-hidden />
                    <p className={styles.loaderText}>Opening app…</p>
                </div>
            </div>
        );
    }

    if (master && !isPwaMode && !justInstalled) {
        const avatarUrl = resolveMediaUrl(master.avatarUrl, DEFAULT_AVATAR_PATH);

        return (
            <div className={styles.container}>
                <div className={styles.card}>
                    <div className={styles.avatarWrap}>
                        <img
                            src={avatarUrl}
                            alt={master.name}
                            className={styles.masterAvatar}
                            onError={(e) => {
                                e.currentTarget.src = DEFAULT_AVATAR_PATH;
                            }}
                        />
                        <span className={styles.avatarCheck} aria-hidden>
                            ✓
                        </span>
                    </div>
                    <h1 className={styles.cardTitle}>Welcome, {master.name}!</h1>
                    <p className={styles.cardSubtitle}>
                        Install the app on your phone — open your schedule with one tap, no QR scan needed.
                    </p>

                    {needsSafariOnIos ? (
                        <div className={styles.safariNotice}>
                            <p className={styles.safariNoticeTitle}>Open in Safari to install</p>
                            <p className={styles.safariNoticeText}>
                                Copy this page link, open <strong>Safari</strong>, paste it in the address bar, then add the app to your home screen.
                            </p>
                        </div>
                    ) : canNativeInstall ? (
                        <button
                            type="button"
                            className={styles.installButton}
                            onClick={handleInstall}
                            disabled={isInstalling}
                        >
                            {isInstalling ? 'Installing…' : 'Install Barberium app'}
                        </button>
                    ) : platform === 'ios' && isIosSafari ? (
                        <div className={styles.iosGuide}>
                            <p className={styles.iosGuideTitle}>Add to Home Screen</p>
                            <ol className={styles.iosSteps}>
                                <li>
                                    <span className={styles.iosStepIcon} aria-hidden>⬆</span>
                                    Tap <strong>Share</strong> at the bottom of Safari
                                </li>
                                <li>
                                    <span className={styles.iosStepIcon} aria-hidden>＋</span>
                                    Choose <strong>Add to Home Screen</strong>
                                </li>
                                <li>
                                    <span className={styles.iosStepIcon} aria-hidden>✓</span>
                                    Tap <strong>Add</strong> — then open the app from your home screen
                                </li>
                            </ol>
                        </div>
                    ) : (
                        <div className={styles.installHint}>
                            <span className={styles.installLabel}>
                                {platform === 'android' ? 'Android' : 'Your device'}
                            </span>
                            <p className={styles.installSteps}>
                                {platform === 'android'
                                    ? 'Browser menu (⋮) → Install app or Add to Home screen'
                                    : 'Use your browser menu to install or add this page to your home screen'}
                            </p>
                        </div>
                    )}

                    <button
                        type="button"
                        className={styles.continueLink}
                        onClick={handleOpenDashboard}
                    >
                        Continue in browser for now
                    </button>

                    {import.meta.env.DEV && (
                        <div className={styles.devButtons}>
                            <button
                                type="button"
                                onClick={handleDevPwaMode}
                                className={styles.devButton}
                            >
                                Test PWA mode
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    if (isLoading && !error) {
        return (
            <div className={styles.container}>
                <div className={`${styles.card} ${styles.cardCompact}`}>
                    <div className={styles.spinner} aria-hidden />
                    <p className={styles.loaderText}>Signing in…</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.container}>
                <div className={`${styles.card} ${styles.cardCompact}`}>
                    <div className={`${styles.statusBadge} ${styles.statusBadgeError}`} aria-hidden>
                        !
                    </div>
                    <h1 className={styles.cardTitle}>Sign-in failed</h1>
                    <p className={styles.cardSubtitle}>{error}</p>
                    {import.meta.env.DEV && (
                        <div className={styles.devButtons}>
                            <button
                                type="button"
                                onClick={handleDevPwaMode}
                                className={styles.devButton}
                            >
                                Test PWA mode
                            </button>
                            <button
                                type="button"
                                onClick={handleDevBrowserMode}
                                className={styles.devButton}
                            >
                                Test browser mode
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    if (isPwaMode && !master) {
        return (
            <div className={styles.container}>
                <div className={`${styles.card} ${styles.cardCompact}`}>
                    <div className={styles.spinner} aria-hidden />
                    <p className={styles.loaderText}>Loading…</p>
                    {import.meta.env.DEV && (
                        <button
                            type="button"
                            onClick={handleDevBrowserMode}
                            className={styles.devSmallButton}
                        >
                            Browser mode
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return null;
};

export default QrLoginPage;
