import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BackHeader from '../common/Header/BackHeader';
import LoadingSpinner from '../common/LoadingSpinner/LoadingSpinner';
import styles from './ExportPage.module.css';
import { exportData, getCurrentLocationId } from '../../api/exportApi';
import type { ExportDataType } from '../types';

const exportDataTypes: { type: ExportDataType, label: string }[] = [
    { type: 'clients', label: 'Clients' },
    { type: 'services', label: 'Services' },
    { type: 'masters', label: 'Masters' },
    { type: 'bookings', label: 'Bookings (last year)' },
];

const ExportPage: React.FC = () => {
    const navigate = useNavigate();
    const [exportingType, setExportingType] = useState<ExportDataType | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);
    const currentLocationId = getCurrentLocationId();

    const handleExport = async (dataType: ExportDataType) => {
        if (!currentLocationId) {
            alert('Failed to get location identifier. Please log in again.');
            return;
        }

        setExportingType(dataType);
        setExportError(null);
        
        try {
            await exportData(dataType);
            // Успішний експорт - файл завантажиться автоматично через API
        } catch (error: any) {
            console.error('Export error:', error);
            setExportError(`Error during export: ${error.message}`);
            setTimeout(() => setExportError(null), 5000); // Приховуємо помилку через 5 секунд
        } finally {
            setExportingType(null);
        }
    };

    return (
        <div className={styles.pageContainer}>
            <BackHeader
                title="Export Data"
                onBackClick={() => navigate('/settings')}
                showSearch={false}
            />
            
            <div className={styles.content}>
                <div className={styles.exportSection}>
                    <h2 className={styles.header}>Export Data</h2>
                    <p className={styles.sectionDescription}>
                        Export data from your current location in CSV format.
                    </p>

                    {exportError && (
                        <div className={styles.exportError}>
                            {exportError}
                        </div>
                    )}

                    <table className={styles.exportTable}>
                        <thead>
                            <tr>
                                <th>Data Type</th>
                                <th>Export</th>
                            </tr>
                        </thead>
                        <tbody>
                            {exportDataTypes.map(({ type, label }) => (
                                <tr key={type}>
                                    <td className={styles.dataTypeLabel}>{label}</td>
<td className={styles.exportCell}>
    {exportingType === type ? (
        <div className={styles.exportingIndicator}>
            <LoadingSpinner 
                text="Exporting..." 
                size="small" 
                centerInContainer={false}
            />
        </div>
    ) : (
        <button
            className={styles.downloadButton}
            onClick={() => handleExport(type)}
            disabled={!currentLocationId || exportingType !== null}
            aria-label={`Export ${label}`}
        >
            <svg 
                className={styles.downloadIcon}
                width="20" 
                height="20" 
                viewBox="0 0 24 24" 
                fill="none" 
                xmlns="http://www.w3.org/2000/svg"
            >
                <path 
                    d="M12 3v12m0 0-4-4m4 4 4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" 
                    stroke="currentColor" 
                    strokeWidth="2" 
                    strokeLinecap="round" 
                    strokeLinejoin="round"
                />
            </svg>
            <span>Download</span>
        </button>
    )}
</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ExportPage;