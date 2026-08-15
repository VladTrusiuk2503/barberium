import React, { useState } from 'react';
import styles from './ApiKeyPage.module.css';
import type { PublicEndpointDoc } from './publicApiDocs';
import { buildCurlExample, buildFetchExample } from './publicApiDocs';

interface ApiEndpointDocProps {
    doc: PublicEndpointDoc;
    apiKey: string;
    isExpanded: boolean;
    onToggle: () => void;
}

const ApiEndpointDoc: React.FC<ApiEndpointDocProps> = ({
    doc,
    apiKey,
    isExpanded,
    onToggle,
}) => {
    const [copied, setCopied] = useState<string | null>(null);
    const displayUrl = doc.examplePath ?? doc.path;

    const copy = async (text: string, key: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(key);
            setTimeout(() => setCopied(null), 2000);
        } catch {
            alert('Failed to copy');
        }
    };

    return (
        <article
            id={`endpoint-${doc.id}`}
            className={`${styles.endpointCard} ${isExpanded ? styles.endpointCardExpanded : ''}`}
        >
            <button
                type="button"
                className={styles.endpointCardHeader}
                onClick={onToggle}
                aria-expanded={isExpanded}
            >
                <span className={styles.endpointCardMethod}>{doc.method}</span>
                <div className={styles.endpointCardTitles}>
                    <h3 className={styles.endpointCardTitle}>{doc.title}</h3>
                    <p className={styles.endpointCardSummary}>{doc.summary}</p>
                </div>
                <span className={styles.endpointCardChevron} aria-hidden>
                    {isExpanded ? '−' : '+'}
                </span>
            </button>

            {isExpanded && (
                <div className={styles.endpointCardBody}>
                    <p className={styles.endpointUseCase}>
                        <strong>Use case:</strong> {doc.useCase}
                    </p>

                    <div className={styles.endpointUrlRow}>
                        <span className={styles.apiKeyPage__method}>{doc.method}</span>
                        <code className={styles.endpointUrl}>{displayUrl}</code>
                        <button
                            type="button"
                            className={styles.iconBtnLight}
                            onClick={() => copy(displayUrl, 'url')}
                            title="Copy URL"
                        >
                            {copied === 'url' ? '✓' : '📋'}
                        </button>
                    </div>

                    {doc.queryParams && doc.queryParams.length > 0 && (
                        <div className={styles.paramsTableWrap}>
                            <h4 className={styles.paramsTitle}>Query parameters</h4>
                            <table className={styles.paramsTable}>
                                <thead>
                                    <tr>
                                        <th>Parameter</th>
                                        <th>Type</th>
                                        <th>Description</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {doc.queryParams.map((p) => (
                                        <tr key={p.name}>
                                            <td><code>{p.name}</code></td>
                                            <td>{p.type}</td>
                                            <td>{p.description}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className={styles.responseHint}>
                        <span className={styles.responseHintLabel}>Response</span>
                        <code>{doc.responseHint}</code>
                    </div>

                    <div className={styles.apiKeyPage__codeBlock}>
                        <div className={styles.apiKeyPage__codeHeader}>
                            <span>cURL</span>
                            <button
                                type="button"
                                className={`${styles.apiKeyPage__copyBtn} ${copied === 'curl' ? styles.copied : ''}`}
                                onClick={() => copy(buildCurlExample(displayUrl, apiKey), 'curl')}
                            >
                                {copied === 'curl' ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                        <pre className={styles.apiKeyPage__codeExample}>
                            {buildCurlExample(displayUrl, apiKey)}
                        </pre>
                    </div>

                    <div className={styles.apiKeyPage__codeBlock}>
                        <div className={styles.apiKeyPage__codeHeader}>
                            <span>JavaScript (fetch)</span>
                            <button
                                type="button"
                                className={`${styles.apiKeyPage__copyBtn} ${copied === 'js' ? styles.copied : ''}`}
                                onClick={() => copy(buildFetchExample(displayUrl, apiKey), 'js')}
                            >
                                {copied === 'js' ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                        <pre className={styles.apiKeyPage__codeExample}>
                            {buildFetchExample(displayUrl, apiKey)}
                        </pre>
                    </div>
                </div>
            )}
        </article>
    );
};

export default ApiEndpointDoc;
