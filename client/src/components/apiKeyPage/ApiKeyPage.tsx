import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import styles from './ApiKeyPage.module.css';
import BackHeader from '../common/Header/BackHeader';
import Button from '../common/Button/Button';
import { FormSkeleton } from '../common/Skeleton';
import { getLocationApiKey, generateLocationApiKey } from '../../api/locationApi';
import { api } from '../../api/interceptor';
import ApiEndpointDoc from './ApiEndpointDoc';
import { buildPublicApiDocs } from './publicApiDocs';

interface ApiKeyResponse {
    locationId: string;
    apiKey: string;
    generatedAt: string;
    message: string;
}

interface LocationInfo {
    id: string;
    name: string;
    address: string;
}

const ApiKeyPage: React.FC = () => {
    const { locationId } = useParams<{ locationId: string }>();
    const [location, setLocation] = useState<LocationInfo | null>(null);
    const [apiKeyData, setApiKeyData] = useState<ApiKeyResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [apiKeyCopied, setApiKeyCopied] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [expandedId, setExpandedId] = useState<string>('');

    const apiBase = `${import.meta.env.VITE_API_URL}/api/public/${locationId}`;
    const endpointDocs = useMemo(
        () => (locationId ? buildPublicApiDocs(locationId, apiBase) : []),
        [locationId, apiBase]
    );

    useEffect(() => {
        if (locationId) {
            loadLocationAndKey();
        }
    }, [locationId]);

    const loadLocationAndKey = async () => {
        setIsLoading(true);
        setError(null);

        try {
            const locationResponse = await api.fetchWithAuth(`/api/locations/${locationId}`);

            if (!locationResponse.ok) {
                throw new Error('Failed to get location information');
            }

            const locationData = await locationResponse.json();
            setLocation({
                id: locationData.id,
                name: locationData.name,
                address: locationData.address,
            });

            const keyData = await getLocationApiKey(locationId!);
            setApiKeyData(keyData);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'An error occurred while loading data';
            console.error('Loading error:', err);
            setError(message);
        } finally {
            setIsLoading(false);
        }
    };

    const generateApiKey = async (regenerate: boolean = false) => {
        setIsGenerating(true);
        setError(null);
        setShowConfirm(false);

        try {
            const data = await generateLocationApiKey(locationId!, regenerate);
            setApiKeyData(data);
            setApiKeyCopied(false);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'An error occurred while generating the key';
            setError(message);
        } finally {
            setIsGenerating(false);
        }
    };

    const copyApiKey = async () => {
        if (!apiKeyData?.apiKey) return;
        try {
            await navigator.clipboard.writeText(apiKeyData.apiKey);
            setApiKeyCopied(true);
            setTimeout(() => setApiKeyCopied(false), 2000);
        } catch {
            alert('Failed to copy');
        }
    };

    const scrollToEndpoint = (id: string) => {
        setExpandedId(id);
        requestAnimationFrame(() => {
            document.getElementById(`endpoint-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    };

    const formatDate = (dateString: string): string => {
        if (!dateString) return '';
        return new Date(dateString).toLocaleString('en-US', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    if (isLoading) {
        return <FormSkeleton fields={4} />;
    }

    return (
        <div className={styles.apiKeyPage}>
            <BackHeader
                title="API Key"
                onBackClick={() => window.history.back()}
                showSearch={false}
            />

            <div className={styles.apiKeyPage__content}>
                {error && <div className={styles.apiKeyPage__error}>{error}</div>}

                {apiKeyData?.apiKey ? (
                    <div className={styles.apiKeyLayout}>
                        <section className={styles.apiKeyMain}>
                            <div className={styles.apiKeyPage__keySection}>
                                <div className={styles.apiKeyPage__sectionHeader}>
                                    <div>
                                        <h2 className={styles.apiKeyPage__sectionTitle}>Your API key</h2>
                                        {location && (
                                            <p className={styles.locationName}>
                                                {location.name}
                                                <span className={styles.locationId}>ID {locationId}</span>
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className={styles.apiKeyPage__keyValue}>
                                    <code>{apiKeyData.apiKey}</code>
                                    <button
                                        type="button"
                                        className={`${styles.iconBtnLight} ${apiKeyCopied ? styles.iconBtnDone : ''}`}
                                        onClick={copyApiKey}
                                        title="Copy API key"
                                    >
                                        {apiKeyCopied ? '✓' : '📋'}
                                    </button>
                                </div>
                                <div className={styles.keyFooter}>
                                    {apiKeyData.generatedAt && (
                                        <span className={styles.apiKeyPage__generatedInfo}>
                                            Created: {formatDate(apiKeyData.generatedAt)}
                                        </span>
                                    )}
                                    <Button
                                        onClick={() => setShowConfirm(true)}
                                        disabled={isGenerating}
                                        variant="secondary"
                                        size="small"
                                    >
                                        {isGenerating ? 'Generating…' : 'Regenerate key'}
                                    </Button>
                                </div>
                            </div>

                            <div className={styles.quickStart}>
                                <h3 className={styles.quickStartTitle}>Quick start</h3>
                                <ol className={styles.quickStartList}>
                                    <li>
                                        Base URL: <code>{apiBase}</code>
                                    </li>
                                    <li>
                                        Add header <code>API-Key</code> to every request
                                    </li>
                                    <li>Pick an endpoint below — copy cURL or JavaScript example</li>
                                </ol>
                                <div className={styles.quickStartNotes}>
                                    <span>Limit: ~100 requests/min per IP</span>
                                    <span>All dates are UTC (ISO 8601)</span>
                                </div>
                            </div>

                            <div className={styles.endpointsSection}>
                                <h2 className={styles.endpointsSectionTitle}>Endpoint reference</h2>
                                {endpointDocs.map((doc) => (
                                    <ApiEndpointDoc
                                        key={doc.id}
                                        doc={doc}
                                        apiKey={apiKeyData.apiKey}
                                        isExpanded={expandedId === doc.id}
                                        onToggle={() =>
                                            setExpandedId((cur) => (cur === doc.id ? '' : doc.id))
                                        }
                                    />
                                ))}
                            </div>
                        </section>

                        <aside className={styles.apiKeySidebar}>
                            <nav className={styles.sidebarNav} aria-label="API endpoints">
                                <p className={styles.sidebarLabel}>Jump to</p>
                                <ul>
                                    {endpointDocs.map((doc) => (
                                        <li key={doc.id}>
                                            <button
                                                type="button"
                                                className={`${styles.sidebarLink} ${expandedId === doc.id ? styles.sidebarLinkActive : ''}`}
                                                onClick={() => scrollToEndpoint(doc.id)}
                                            >
                                                <span className={styles.sidebarMethod}>{doc.method}</span>
                                                {doc.title}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </nav>
                        </aside>
                    </div>
                ) : (
                    <div className={styles.apiKeyPage__noKeySection}>
                        <span className={styles.apiKeyPage__noKeyIcon}>🔑</span>
                        <p className={styles.apiKeyPage__noKeyTitle}>No API key yet</p>
                        <p className={styles.apiKeyPage__noKeySubtitle}>
                            Generate a key to connect CRM, calendars, or automations to this location.
                        </p>
                        <Button
                            onClick={() => generateApiKey(false)}
                            disabled={isGenerating}
                            variant="primary"
                            size="medium"
                        >
                            {isGenerating ? 'Generating…' : 'Generate API key'}
                        </Button>
                    </div>
                )}

                {showConfirm && (
                    <div className={styles.apiKeyPage__confirmDialog}>
                        <div className={styles.apiKeyPage__confirmContent}>
                            <span className={styles.apiKeyPage__confirmIcon}>⚠️</span>
                            <h3>Regenerate API key?</h3>
                            <p>The current key will stop working immediately.</p>
                            <div className={styles.apiKeyPage__confirmWarning}>
                                <span>🚫</span>
                                <span>All integrations using this key will lose access.</span>
                            </div>
                            <div className={styles.apiKeyPage__confirmActions}>
                                <Button onClick={() => generateApiKey(true)} variant="danger" size="medium">
                                    Yes, regenerate
                                </Button>
                                <Button onClick={() => setShowConfirm(false)} variant="secondary" size="medium">
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ApiKeyPage;
