// MastersListWithQr.tsx
import React, { useEffect, useState } from 'react';
import styles from './MastersListWithQr.module.css';
import type { MasterListModel } from "../types";
import { fetchMasterList, getMasterQrCode } from '../../api/masterApi';
import { DEFAULT_AVATAR_PATH, resolveMediaUrl } from '../../config/apiBaseUrl';
import Header from '../common/Header/Header';
import DataLoadError from '../common/DataLoadError/DataLoadError';
import { QrGridSkeleton } from '../common/Skeleton';
import { useAsyncList } from '../../hooks/useAsyncList';

type MasterQrImageProps = {
    masterId: number;
    masterName: string;
};

const MasterQrImage: React.FC<MasterQrImageProps> = ({ masterId, masterName }) => {
    const [src, setSrc] = useState<string | null>(null);
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let objectUrl: string | null = null;
        let cancelled = false;

        const loadQr = async () => {
            try {
                setLoading(true);
                setError(false);
                const blob = await getMasterQrCode(masterId);
                if (cancelled) return;
                objectUrl = URL.createObjectURL(blob);
                setSrc(objectUrl);
            } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                console.error(`Error loading QR code for master ${masterId}:`, message);
                if (!cancelled) setError(true);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        loadQr();

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [masterId]);

    if (loading) {
        return <div className={styles.noQr}>Loading QR code...</div>;
    }

    if (error || !src) {
        return <div className={styles.qrError}>Error loading QR code</div>;
    }

    return (
        <img
            src={src}
            alt={`QR code for ${masterName}`}
            className={styles.qrImage}
            title={`QR code of barber ${masterName}`}
        />
    );
};

const MastersListWithQr: React.FC = () => {
    const {
        data: masters,
        isLoading,
        showLoadError,
        isEmpty,
        loadError,
        retry,
    } = useAsyncList(fetchMasterList, []);

    if (isLoading) {
        return (
            <div className={styles.container}>
                <Header title="Barbers and their QR codes" />
                <QrGridSkeleton count={4} />
            </div>
        );
    }

    if (showLoadError) {
        return (
            <div className={styles.container}>
                <Header title="Barbers and their QR codes" />
                <DataLoadError error={loadError} onRetry={retry} />
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <Header title="Barbers and their QR codes" />

            <section className={styles.howto} aria-labelledby="masters-qr-howto-title">
                <h2 id="masters-qr-howto-title" className={styles.howtoTitle}>
                    How it works
                </h2>
                <p className={styles.howtoLead}>
                    Each QR code signs a barber into their personal schedule app — no password needed.
                </p>
                <ol className={styles.howtoList}>
                    <li>Print or save the QR code for each barber.</li>
                    <li>They scan it with their phone camera to open their schedule.</li>
                    <li>They see only their own bookings and can manage their day from the phone.</li>
                </ol>
            </section>
            
            {isEmpty ? (
                <div className={styles.emptyState}>
                    <div className={styles.emptyStateContent}>
                        <p className={styles.emptyStateText}>No barbers to display</p>
                    </div>
                </div>
            ) : (
                <div className={styles.mastersGrid}>
                    {masters.map(master => {
                        const avatarUrl = resolveMediaUrl(master.avatarUrl, DEFAULT_AVATAR_PATH);
                        const canShowQr = true;
                        
                        return (
                            <div key={master.id} className={styles.masterCard}>
                                <div className={styles.masterHeader}>
                                    <img 
                                        src={avatarUrl} 
                                        alt={master.name}
                                        className={styles.avatar}
                                        onError={(e) => {
                                            e.currentTarget.src = DEFAULT_AVATAR_PATH;
                                        }}
                                    />
                                    <div className={styles.masterInfo}>
                                        <h3 className={styles.masterName}>{master.name}</h3>
                                        <span className={`${styles.status} ${master.isActive ? styles.active : styles.inactive}`}>
                                            {master.isActive ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>
                                </div>
                                
                                <div className={styles.qrContainer}>
                                    {canShowQr ? (
                                        <MasterQrImage masterId={master.id} masterName={master.name} />
                                    ) : (
                                        <div className={styles.noQr}>
                                            QR code not generated
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default MastersListWithQr;
