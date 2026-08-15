import React, { useState, useRef } from 'react';
import styles from './LogoUploader.module.css';
import { uploadLogo } from '../../../api/locationApi';
import { DEFAULT_LOGO_PATH, resolveMediaUrl } from '../../../config/apiBaseUrl';

interface LogoUploaderProps {
    locationId?: string;
    currentLogoUrl?: string;
    onLogoUploaded: (newUrl: string) => void;
    /** Called when logo is selected before location exists (create flow). */
    onPendingFile?: (file: File | null) => void;
}

const LogoUploader: React.FC<LogoUploaderProps> = ({
    locationId,
    currentLogoUrl,
    onLogoUploaded,
    onPendingFile,
}) => {
    const [isUploading, setIsUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const getDefaultLogo = () => DEFAULT_LOGO_PATH;

    const handleImageClick = () => {
        fileInputRef.current?.click();
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setError('Please upload an image file (JPG, PNG, GIF)');
            setTimeout(() => setError(null), 3000);
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError('File size should not exceed 5MB');
            setTimeout(() => setError(null), 3000);
            return;
        }

        setIsUploading(true);
        setError(null);

        try {
            if (!locationId) {
                if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
                const preview = URL.createObjectURL(file);
                setLocalPreviewUrl(preview);
                onPendingFile?.(file);
                onLogoUploaded(preview);
                return;
            }

            const { logoUrl } = await uploadLogo(file, locationId);
            onPendingFile?.(null);
            onLogoUploaded(logoUrl);
        } catch (uploadError) {
            console.error('Upload error:', uploadError);
            setError('Error uploading logo. Please try again.');
            setTimeout(() => setError(null), 3000);
        } finally {
            setIsUploading(false);
        }

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const displayUrl = localPreviewUrl
        || (currentLogoUrl && currentLogoUrl.trim() !== ''
            ? resolveMediaUrl(currentLogoUrl, getDefaultLogo())
            : getDefaultLogo());

    return (
        <div className={styles.uploaderContainer}>
            <div
                className={`${styles.avatarPlaceholder} ${isUploading ? styles.uploading : ''}`}
                onClick={handleImageClick}
            >
                {isUploading ? (
                    <div className={styles.uploadingOverlay}>
                        <div className={styles.spinner}></div>
                        <span>Uploading...</span>
                    </div>
                ) : (
                    <>
                        <img
                            src={displayUrl}
                            alt="Location logo"
                            className={!currentLogoUrl && !localPreviewUrl ? styles.defaultCameraIcon : styles.avatarImage}
                            onError={(e) => {
                                e.currentTarget.src = getDefaultLogo();
                                e.currentTarget.className = styles.defaultCameraIcon;
                            }}
                        />
                        <span>
                            {currentLogoUrl || localPreviewUrl ? 'Change logo' : 'Add logo'}
                        </span>
                    </>
                )}
            </div>
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleFileChange}
            />
            {!locationId && (
                <p className={styles.logoHint}>Logo will be uploaded when the location is saved.</p>
            )}
            {error && <div className={styles.errorMessage}>{error}</div>}
        </div>
    );
};

export default LogoUploader;
