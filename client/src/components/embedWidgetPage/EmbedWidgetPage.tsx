import React, { useEffect, useState } from 'react';
import {
    IoCheckmarkOutline,
    IoCopyOutline,
    IoOpenOutline,
    IoCodeSlashOutline,
    IoInformationCircleOutline,
} from 'react-icons/io5';
import Header from '../common/Header/Header';
import { fetchCurrentLocation } from '../../api/locationApi';
import { fetchSidebarData } from '../../api/sidebarApi';
import type { LocationSettings } from '../types';
import { buildOnlineBookingPath } from '../../utils/onlineBookingPaths';
import styles from './EmbedWidgetPage.module.css';

const buildWidgetPath = (
    bookingSlug: string | undefined,
    locationSlug: string | undefined,
    locationCount: number
): string | null => {
    if (bookingSlug && locationCount > 1) {
        return buildOnlineBookingPath(bookingSlug)?.replace('/online-booking/', '/booking-widget/') ?? null;
    }
    const bookingPath = buildOnlineBookingPath(bookingSlug, locationSlug);
    if (bookingPath) return bookingPath.replace('/online-booking/', '/booking-widget/');
    if (locationSlug) return `/booking-widget/${locationSlug}`;
    return null;
};

const EmbedWidgetPage: React.FC = () => {
    const [location, setLocation] = useState<LocationSettings | null>(null);
    const [bookingSlug, setBookingSlug] = useState<string | undefined>();
    const [locationCount, setLocationCount] = useState(1);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [copiedCode, setCopiedCode] = useState(false);

    useEffect(() => {
        Promise.all([fetchCurrentLocation(), fetchSidebarData()])
            .then(([currentLocation, sidebar]) => {
                setLocation(currentLocation);
                setBookingSlug(sidebar.bookingSlug);
                setLocationCount(sidebar.locations.length || 1);
            })
            .catch(() => setError('Failed to load location data.'))
            .finally(() => setLoading(false));
    }, []);

    const businessWidgetPath = bookingSlug && locationCount > 1
        ? `/booking-widget/${bookingSlug}`
        : null;

    const locationWidgetPath = buildWidgetPath(
        bookingSlug,
        location?.slug,
        locationCount > 1 ? locationCount : 1
    );

    const businessWidgetUrl = businessWidgetPath
        ? `${window.location.origin}${businessWidgetPath}`
        : null;

    const locationWidgetUrl = locationWidgetPath
        ? `${window.location.origin}${locationWidgetPath}`
        : null;

    const primaryWidgetUrl = businessWidgetUrl ?? locationWidgetUrl;

    const iframeCode = primaryWidgetUrl
        ? `<iframe\n  src="${primaryWidgetUrl}"\n  width="100%"\n  height="700"\n  frameborder="0"\n  allow="payment"\n  style="border: none; border-radius: 12px;"\n></iframe>`
        : null;

    const copyWithFeedback = async (
        text: string,
        setCopied: React.Dispatch<React.SetStateAction<boolean>>,
    ) => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const renderWidgetPreview = (url: string) => (
        <div className={styles.previewSection} id="widget-preview">
            <div className={styles.sectionHeader}>
                <IoOpenOutline className={styles.sectionIcon} />
                <span className={styles.sectionTitle}>Widget preview</span>
            </div>
            <p className={styles.previewHint}>
                This is how the booking widget looks when embedded on your website.
            </p>
            <div className={styles.previewFrame}>
                <div className={styles.mockBrowserBar}>
                    <span className={styles.mockBrowserDot} />
                    <span className={styles.mockBrowserDot} />
                    <span className={styles.mockBrowserDot} />
                    <span className={styles.mockBrowserUrl}>yourwebsite.com</span>
                </div>
                <div className={styles.mockPage}>
                    <div className={styles.mockPageHero} />
                    <div className={styles.mockPageContent}>
                        <div className={styles.mockPageLine} />
                        <div className={styles.mockPageLineShort} />
                        <iframe
                            title="Booking widget preview"
                            src={url}
                            className={styles.previewIframe}
                            loading="lazy"
                        />
                        <div className={styles.mockPageLine} />
                        <div className={styles.mockPageLineShort} />
                    </div>
                </div>
            </div>
            <button
                type="button"
                className={styles.openTabLink}
                onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
            >
                <IoOpenOutline className={styles.actionIcon} />
                Open widget URL in new tab
            </button>
        </div>
    );

    return (
        <div className={styles.page}>
            <Header title="Booking Widget" />
            <div className={styles.content}>
                {loading && (
                    <div className={styles.loadingState}>
                        <div className={styles.spinner} />
                        <p>Loading...</p>
                    </div>
                )}

                {error && (
                    <div className={styles.errorState}>
                        <IoInformationCircleOutline className={styles.errorIcon} />
                        <p>{error}</p>
                    </div>
                )}

                {!loading && !error && !location?.slug && !bookingSlug && (
                    <div className={styles.noSlugState}>
                        <IoInformationCircleOutline className={styles.infoIcon} />
                        <h3>No booking URL configured</h3>
                        <p>Set a slug in Location Settings to generate the widget link and embed code.</p>
                    </div>
                )}

                {!loading && !error && primaryWidgetUrl && iframeCode && (
                    <>
                        <p className={styles.intro}>
                            Paste the iframe on your site so clients can book without leaving your page.
                        </p>

                        {renderWidgetPreview(primaryWidgetUrl)}

                        <div className={styles.section}>
                            <div className={styles.sectionHeader}>
                                <IoCodeSlashOutline className={styles.sectionIcon} />
                                <span className={styles.sectionTitle}>Embed code</span>
                            </div>
                            <div className={styles.codeBlock}>
                                <pre className={styles.codeText}>{iframeCode}</pre>
                                <div className={styles.codeActions}>
                                    <button
                                        type="button"
                                        className={`${styles.actionButton} ${styles.actionButtonPrimary}`}
                                        onClick={() => copyWithFeedback(iframeCode, setCopiedCode)}
                                    >
                                        {copiedCode ? (
                                            <IoCheckmarkOutline className={styles.actionIconSuccess} />
                                        ) : (
                                            <IoCopyOutline className={styles.actionIcon} />
                                        )}
                                        {copiedCode ? 'Copied' : 'Copy code'}
                                    </button>
                                </div>
                                <p className={styles.hint}>
                                    Use height 700px or more and width 100% for a responsive layout.
                                </p>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default EmbedWidgetPage;
