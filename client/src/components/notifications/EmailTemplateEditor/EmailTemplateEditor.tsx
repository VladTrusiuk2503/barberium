import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IoChevronDownOutline, IoRefreshOutline } from 'react-icons/io5';
import styles from './EmailTemplateEditor.module.css';
import Button from '../../common/Button/Button';
import {
    type EmailTemplateDefaultItem,
    isUsingCustomTemplate,
    renderEmailTemplatePreview,
} from '../../../utils/emailTemplateUtils';

interface EmailTemplateEditorProps {
    notificationId: string;
    locationName: string;
    googleReviewUrl?: string;
    subjectTemplate: string | null | undefined;
    bodyTemplate: string | null | undefined;
    defaults: EmailTemplateDefaultItem | null;
    onSave: (subject: string | null, body: string | null) => Promise<void>;
    isSaving: boolean;
}

const EmailTemplateEditor: React.FC<EmailTemplateEditorProps> = ({
    notificationId,
    locationName,
    googleReviewUrl = '',
    subjectTemplate,
    bodyTemplate,
    defaults,
    onSave,
    isSaving,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [localSubject, setLocalSubject] = useState('');
    const [localBody, setLocalBody] = useState('');
    const subjectRef = useRef<HTMLInputElement>(null);
    const bodyRef = useRef<HTMLTextAreaElement>(null);

    const defaultSubject = defaults?.subject ?? '';
    const defaultBody = defaults?.body ?? '';
    const placeholders = defaults?.placeholders ?? [];
    const hasCustom = isUsingCustomTemplate(subjectTemplate, bodyTemplate);

    const savedSubject = subjectTemplate?.trim() || defaultSubject;
    const savedBody = bodyTemplate?.trim() || defaultBody;

    const isDirty = useMemo(
        () =>
            localSubject.trim() !== savedSubject.trim()
            || localBody.trim() !== savedBody.trim(),
        [localSubject, localBody, savedSubject, savedBody]
    );

    useEffect(() => {
        setLocalSubject(savedSubject);
        setLocalBody(savedBody);
    }, [savedSubject, savedBody, notificationId]);

    const buildPayload = (subject: string, body: string) => {
        const subjectIsDefault = subject.trim() === defaultSubject.trim();
        const bodyIsDefault = body.trim() === defaultBody.trim();
        return {
            subject: subjectIsDefault ? null : subject.trim(),
            body: bodyIsDefault ? null : body.trim(),
        };
    };

    const handleSave = async () => {
        const { subject, body } = buildPayload(localSubject, localBody);
        await onSave(subject, body);
    };

    const handleSubjectChange = (value: string) => {
        setLocalSubject(value);
    };

    const handleBodyChange = (value: string) => {
        setLocalBody(value);
    };

    const insertPlaceholder = (key: string, target: 'subject' | 'body') => {
        const token = `{${key}}`;
        if (target === 'subject' && subjectRef.current) {
            const input = subjectRef.current;
            const start = input.selectionStart ?? localSubject.length;
            const end = input.selectionEnd ?? start;
            const next = localSubject.slice(0, start) + token + localSubject.slice(end);
            setLocalSubject(next);
            requestAnimationFrame(() => {
                input.focus();
                const pos = start + token.length;
                input.setSelectionRange(pos, pos);
            });
            return;
        }

        if (bodyRef.current) {
            const textarea = bodyRef.current;
            const start = textarea.selectionStart ?? localBody.length;
            const end = textarea.selectionEnd ?? start;
            const next = localBody.slice(0, start) + token + localBody.slice(end);
            setLocalBody(next);
            requestAnimationFrame(() => {
                textarea.focus();
                const pos = start + token.length;
                textarea.setSelectionRange(pos, pos);
            });
        }
    };

    const handleReset = async () => {
        setLocalSubject(defaultSubject);
        setLocalBody(defaultBody);
        await onSave(null, null);
    };

    const preview = renderEmailTemplatePreview(
        localSubject,
        localBody,
        locationName,
        googleReviewUrl || undefined
    );

    if (!defaults) return null;

    const panelId = `email-template-panel-${notificationId}`;

    return (
        <div className={styles.editor}>
            <Button
                variant="secondary"
                size="small"
                fullWidth
                className={`${styles.editorToggle} ${isOpen ? styles.editorToggleOpen : ''}`}
                onClick={() => setIsOpen((open) => !open)}
                aria-expanded={isOpen}
                aria-controls={panelId}
            >
                <span className={styles.editorToggleInner}>
                    <span className={styles.editorToggleLabel}>
                        Edit subject and message
                        {hasCustom && <span className={styles.customBadge}> (custom)</span>}
                    </span>
                    <IoChevronDownOutline className={styles.editorToggleChevron} aria-hidden />
                </span>
            </Button>

            {isOpen && (
                <div id={panelId} className={styles.editorPanel}>
                    <p className={styles.editorHint}>
                        Edit the subject and message, then click Save. Click a tag below to insert dynamic data.
                    </p>

                    <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel} htmlFor={`subject-${notificationId}`}>
                            Subject
                        </label>
                        <input
                            ref={subjectRef}
                            id={`subject-${notificationId}`}
                            type="text"
                            value={localSubject}
                            onChange={(e) => handleSubjectChange(e.target.value)}
                            className={styles.subjectInput}
                            disabled={isSaving}
                        />
                    </div>

                    <div className={styles.fieldGroup}>
                        <label className={styles.fieldLabel} htmlFor={`body-${notificationId}`}>
                            Message
                        </label>
                        <textarea
                            ref={bodyRef}
                            id={`body-${notificationId}`}
                            value={localBody}
                            onChange={(e) => handleBodyChange(e.target.value)}
                            className={styles.bodyTextarea}
                            rows={8}
                            disabled={isSaving}
                        />
                    </div>

                    <div className={styles.placeholderSection}>
                        <span className={styles.placeholderTitle}>Insert variable</span>
                        <div className={styles.placeholderList}>
                            {placeholders.map((item) => (
                                <div key={item.key} className={styles.placeholderItem}>
                                    <button
                                        type="button"
                                        className={styles.placeholderChip}
                                        onClick={() => insertPlaceholder(item.key, 'body')}
                                        title={`Insert into message: ${item.label}`}
                                    >
                                        {'{'}{item.key}{'}'}
                                    </button>
                                    <span className={styles.placeholderLabel}>{item.label}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className={styles.editorActions}>
                        <Button
                            variant="primary"
                            size="small"
                            onClick={handleSave}
                            disabled={!isDirty}
                            isLoading={isSaving}
                        >
                            Save
                        </Button>
                        <button
                            type="button"
                            className={styles.resetButton}
                            onClick={handleReset}
                            disabled={isSaving}
                        >
                            <IoRefreshOutline aria-hidden />
                            Reset to default
                        </button>
                        {isDirty && !isSaving && (
                            <span className={styles.unsavedHint}>Unsaved changes</span>
                        )}
                    </div>

                    <div className={styles.livePreview}>
                        <div className={styles.livePreviewLabel}>Preview</div>
                        <div className={styles.livePreviewRow}>
                            <span className={styles.livePreviewKey}>Subject</span>
                            <span className={styles.livePreviewValue}>{preview.subject}</span>
                        </div>
                        <div className={styles.livePreviewDivider} />
                        <pre className={styles.livePreviewBody}>{preview.body}</pre>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmailTemplateEditor;
