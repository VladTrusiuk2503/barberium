import React, { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BackHeader from '../common/Header/BackHeader';
import LoadingSpinner from '../common/LoadingSpinner/LoadingSpinner';
import styles from './ImportPage.module.css';
import { confirmImport, previewImport } from '../../api/importApi';
import type {
  ImportPreviewResponse,
  ImportRowPreview,
  ImportTargetFieldKey,
} from '../types';

type Step = 'upload' | 'mapping' | 'preview' | 'done';

const ImportPage: React.FC = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<Step>('upload');
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [mapping, setMapping] = useState<Partial<Record<ImportTargetFieldKey, string | null>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const loadPreview = useCallback(async (selectedFile: File, map?: Partial<Record<ImportTargetFieldKey, string | null>>) => {
    setLoading(true);
    setError(null);
    try {
      let result = await previewImport(selectedFile, map);
      const nextMapping = map ?? result.suggestedMapping;
      const requiredMapped = result.targetFields
        .filter((f) => f.required)
        .every((f) => Boolean(nextMapping[f.key as ImportTargetFieldKey]));

      if (!map && requiredMapped) {
        result = await previewImport(selectedFile, nextMapping);
      }

      setPreview(result);
      setMapping(nextMapping);
      setStep(map || requiredMapped ? 'preview' : 'mapping');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to read CSV file';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleFile = (selected: File | null) => {
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith('.csv')) {
      setError('Please upload a CSV file.');
      return;
    }
    setFile(selected);
    setError(null);
    setSuccessMessage(null);
    setPreview(null);
    setStep('upload');
    void loadPreview(selected);
  };

  const handleMappingChange = (key: ImportTargetFieldKey, column: string) => {
    setMapping((prev) => ({
      ...prev,
      [key]: column || null,
    }));
  };

  const handleApplyMapping = () => {
    if (!file) return;
    const required = preview?.targetFields.filter((f) => f.required) ?? [];
    const missing = required.filter((f) => !mapping[f.key as ImportTargetFieldKey]);
    if (missing.length > 0) {
      setError(`Map required fields: ${missing.map((m) => m.label).join(', ')}`);
      return;
    }
    void loadPreview(file, mapping);
  };

  const handleConfirmImport = async () => {
    if (!file || !preview) return;
    if (preview.validRows === 0) {
      setError('No valid rows to import. Fix mapping or CSV data first.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const effectiveMapping = {
        ...preview.suggestedMapping,
        ...mapping,
      };
      const result = await confirmImport(file, effectiveMapping);
      setSuccessMessage(
        `Imported ${result.importedCount} appointment(s).` +
          (result.skippedCount > 0 ? ` ${result.skippedCount} row(s) skipped.` : '')
      );
      setStep('done');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Import failed';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setMapping({});
    setStep('upload');
    setError(null);
    setSuccessMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const rowClass = (row: ImportRowPreview) => {
    if (!row.isValid) return styles.rowInvalid;
    if (row.warnings.length > 0) return styles.rowWarning;
    return '';
  };

  return (
    <div className={styles.pageContainer}>
      <BackHeader
        title="Import appointments"
        onBackClick={() => navigate('/settings')}
        showSearch={false}
      />

      <div className={styles.content}>
        <div className={styles.section}>
          <h2 className={styles.header}>Import appointments</h2>
          <p className={styles.sectionDescription}>
            Upload a CSV export from your previous system. Map columns to Barberium fields, review the preview, then confirm the import.
          </p>

          {error && <div className={styles.errorBanner}>{error}</div>}
          {successMessage && <div className={styles.successBanner}>{successMessage}</div>}

          {step !== 'done' && (
            <div
              className={`${styles.dropZone} ${dragActive ? styles.dropZoneActive : ''} ${file ? styles.dropZoneHasFile : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files[0];
                handleFile(dropped ?? null);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className={styles.hiddenInput}
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />
              {loading && !preview ? (
                <LoadingSpinner text="Reading file..." size="small" centerInContainer={false} />
              ) : (
                <>
                  <p className={styles.dropZoneText}>
                    {file ? 'Click or drop to replace file' : 'Drop CSV file or click to upload'}
                  </p>
                  {file && <p className={styles.fileName}>{file.name}</p>}
                </>
              )}
            </div>
          )}
        </div>

        {preview && step !== 'done' && (step === 'mapping' || step === 'preview') && (
          <div className={styles.section}>
            <h3 className={styles.header}>Map fields</h3>
            <p className={styles.sectionDescription}>
              Match each CSV column to a Barberium field. Required fields are marked with *.
            </p>
            <div className={styles.mappingGrid}>
              {preview.targetFields.map((field) => (
                <div key={field.key} className={styles.mappingRow}>
                  <label
                    className={`${styles.mappingLabel} ${field.required ? styles.mappingLabelRequired : ''}`}
                  >
                    {field.label}
                  </label>
                  <select
                    className={styles.mappingSelect}
                    value={mapping[field.key as ImportTargetFieldKey] ?? ''}
                    onChange={(e) => handleMappingChange(field.key as ImportTargetFieldKey, e.target.value)}
                  >
                    <option value="">— Not mapped —</option>
                    {preview.columns.map((col) => (
                      <option key={col} value={col}>{col}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={handleApplyMapping}
                disabled={loading || !file}
              >
                {loading ? 'Updating preview...' : 'Update preview'}
              </button>
            </div>
          </div>
        )}

        {preview && step === 'preview' && (
          <div className={styles.section}>
            <h3 className={styles.header}>Review & confirm</h3>
            <p className={styles.sectionDescription}>
              Check each row before importing. Yellow warnings mean the appointment may not show correctly on the calendar (time outside working hours, date without time, or a new service with default 30 min duration).
            </p>
            <div className={styles.summaryBar}>
              <span>{preview.totalRows} row(s) in file</span>
              <span className={styles.summaryValid}>{preview.validRows} ready to import</span>
              {preview.totalRows - preview.validRows > 0 && (
                <span className={styles.summaryInvalid}>
                  {preview.totalRows - preview.validRows} with errors
                </span>
              )}
              {preview.totalRows > preview.previewLimit && (
                <span>Showing first {preview.previewLimit} rows</span>
              )}
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className={styles.previewTable}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Client</th>
                    <th>Phone</th>
                    <th>Service</th>
                    <th>Price</th>
                    <th>Master</th>
                    <th>Date & time</th>
                    <th>Issues</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={row.rowNumber} className={rowClass(row)}>
                      <td>{row.rowNumber}</td>
                      <td>{row.clientName || '—'}</td>
                      <td>{row.clientPhone || '—'}</td>
                      <td>{row.serviceName || '—'}</td>
                      <td>{row.totalPrice || '—'}</td>
                      <td>{row.masterName || '—'}</td>
                      <td>{row.bookingDateTime || '—'}</td>
                      <td>
                        {row.errors.length > 0 && (
                          <ul className={styles.issueList}>
                            {row.errors.map((e) => <li key={e}>{e}</li>)}
                          </ul>
                        )}
                        {row.warnings.length > 0 && (
                          <ul className={styles.warningList}>
                            {row.warnings.map((w) => <li key={w}>{w}</li>)}
                          </ul>
                        )}
                        {row.isValid && row.errors.length === 0 && row.warnings.length === 0 && (
                          <span style={{ color: '#2e7d32' }}>OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.actions}>
              <button
                type="button"
                className={styles.primaryButton}
                onClick={handleConfirmImport}
                disabled={loading || preview.validRows === 0}
              >
                {loading ? 'Importing...' : `Import ${preview.validRows} appointment(s)`}
              </button>
              <button type="button" className={styles.secondaryButton} onClick={() => setStep('mapping')}>
                Edit mapping
              </button>
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className={styles.section}>
            <div className={styles.actions}>
              <button type="button" className={styles.primaryButton} onClick={() => navigate('/schedule')}>
                View schedule
              </button>
              <button type="button" className={styles.secondaryButton} onClick={reset}>
                Import another file
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImportPage;
