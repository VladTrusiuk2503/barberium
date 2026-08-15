import React, { useCallback, useEffect, useState } from 'react';
import {
    IoInformationCircleOutline,
    IoGlobeOutline,
} from 'react-icons/io5';
import Header from '../common/Header/Header';
import Button from '../common/Button/Button';
import Input from '../common/Input/Input';
import ClaimWelcomeModal, {
    CLAIM_WELCOME_DISCOUNT_KEY,
    CLAIM_WELCOME_MODAL_KEY,
} from '../common/ClaimWelcomeModal/ClaimWelcomeModal';
import { fetchSidebarData, updateBookingButtonColor, updateBookingFont } from '../../api/sidebarApi';
import { updateLocationBookingContact } from '../../api/locationApi';
import type { SimpleLocation } from '../types';
import { buildOnlineBookingUrl } from '../../utils/onlineBookingPaths';
import {
    DEFAULT_BOOKING_BUTTON_COLOR,
    buildBookingThemeStyle,
    normalizeHexColor,
} from '../../utils/bookingTheme';
import {
    BOOKING_FONT_PRESETS,
    DEFAULT_BOOKING_FONT_ID,
    ensureAllBookingFontsLoaded,
    normalizeBookingFontId,
    resolveBookingFontId,
    type BookingFontId,
} from '../../utils/bookingFonts';
import { tryGetLocationIdFromToken } from '../../utils/auth';
import { useNavigate } from 'react-router-dom';
import styles from './OnlineBookingHubPage.module.css';

const readClaimWelcomeDiscount = (): number => {
    const raw = sessionStorage.getItem(CLAIM_WELCOME_DISCOUNT_KEY);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

type CopiedKey = string | null;

type LocationContactDraft = {
    phone: string;
    email: string;
    savedPhone: string;
    savedEmail: string;
    saving: boolean;
    message: string | null;
};

const createContactDraft = (location: SimpleLocation): LocationContactDraft => ({
    phone: location.phone ?? '',
    email: location.email ?? '',
    savedPhone: location.phone ?? '',
    savedEmail: location.email ?? '',
    saving: false,
    message: null,
});

const OnlineBookingHubPage: React.FC = () => {
    const navigate = useNavigate();
    const [bookingSlug, setBookingSlug] = useState<string | undefined>();
    const [locations, setLocations] = useState<SimpleLocation[]>([]);
    const [savedButtonColor, setSavedButtonColor] = useState<string | null>(null);
    const [buttonColorInput, setButtonColorInput] = useState(DEFAULT_BOOKING_BUTTON_COLOR);
    const [savedFont, setSavedFont] = useState<string | null>(null);
    const [selectedFontId, setSelectedFontId] = useState<BookingFontId>(DEFAULT_BOOKING_FONT_ID);
    const [loading, setLoading] = useState(true);
    const [savingColor, setSavingColor] = useState(false);
    const [savingFont, setSavingFont] = useState(false);
    const [colorMessage, setColorMessage] = useState<string | null>(null);
    const [fontMessage, setFontMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [copiedKey, setCopiedKey] = useState<CopiedKey>(null);
    const [contactDrafts, setContactDrafts] = useState<Record<number, LocationContactDraft>>({});
    const [showClaimWelcome, setShowClaimWelcome] = useState(
        () => sessionStorage.getItem(CLAIM_WELCOME_MODAL_KEY) === 'true'
    );
    const [claimWelcomeDiscount] = useState(readClaimWelcomeDiscount);

    const handleCloseClaimWelcome = useCallback(() => {
        sessionStorage.removeItem(CLAIM_WELCOME_MODAL_KEY);
        sessionStorage.removeItem(CLAIM_WELCOME_DISCOUNT_KEY);
        setShowClaimWelcome(false);
    }, []);

    useEffect(() => {
        fetchSidebarData()
            .then((sidebar) => {
                setBookingSlug(sidebar.bookingSlug);
                const nextLocations = sidebar.locations ?? [];
                setLocations(nextLocations);
                setContactDrafts(
                    Object.fromEntries(
                        nextLocations.map((loc) => [loc.id, createContactDraft(loc)])
                    )
                );
                const normalizedColor = normalizeHexColor(sidebar.bookingButtonColor);
                setSavedButtonColor(normalizedColor);
                setButtonColorInput(normalizedColor ?? DEFAULT_BOOKING_BUTTON_COLOR);
                const normalizedFont = normalizeBookingFontId(sidebar.bookingFont);
                setSavedFont(normalizedFont);
                setSelectedFontId(resolveBookingFontId(sidebar.bookingFont));
            })
            .catch(() => setError('Failed to load booking links.'))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        ensureAllBookingFontsLoaded();
    }, []);

    const normalizedInputColor = normalizeHexColor(buttonColorInput);
    const themeColor =
        normalizedInputColor ?? savedButtonColor ?? DEFAULT_BOOKING_BUTTON_COLOR;
    const themeStyle = buildBookingThemeStyle(themeColor, selectedFontId);
    const hasColorChanges =
        (normalizedInputColor ?? null) !== (savedButtonColor ?? null);
    const savedFontId = resolveBookingFontId(savedFont);
    const hasFontChanges = selectedFontId !== savedFontId;

    const handleSaveButtonColor = async () => {
        if (!hasColorChanges || !normalizedInputColor) return;

        setSavingColor(true);
        setColorMessage(null);
        try {
            const colorToSave =
                normalizedInputColor === DEFAULT_BOOKING_BUTTON_COLOR ? null : normalizedInputColor;
            const sidebar = await updateBookingButtonColor(colorToSave);
            const nextColor = normalizeHexColor(sidebar.bookingButtonColor);
            setSavedButtonColor(nextColor);
            setButtonColorInput(nextColor ?? DEFAULT_BOOKING_BUTTON_COLOR);
            setColorMessage('Button color saved.');
        } catch {
            setColorMessage('Failed to save button color.');
        } finally {
            setSavingColor(false);
        }
    };

    const handleSaveFont = async () => {
        if (!hasFontChanges) return;

        setSavingFont(true);
        setFontMessage(null);
        try {
            const fontToSave =
                selectedFontId === DEFAULT_BOOKING_FONT_ID ? null : selectedFontId;
            const sidebar = await updateBookingFont(fontToSave);
            const nextFont = normalizeBookingFontId(sidebar.bookingFont);
            setSavedFont(nextFont);
            setSelectedFontId(resolveBookingFontId(sidebar.bookingFont));
            setFontMessage('Font saved.');
        } catch {
            setFontMessage('Failed to save font.');
        } finally {
            setSavingFont(false);
        }
    };

    const updateContactDraft = (
        locationId: string,
        field: 'phone' | 'email',
        value: string
    ) => {
        setContactDrafts((prev) => ({
            ...prev,
            [locationId]: {
                ...prev[locationId],
                [field]: value,
                message: null,
            },
        }));
    };

    const handleSaveContact = async (location: SimpleLocation) => {
        const draft = contactDrafts[location.id];
        if (!draft) return;

        const hasChanges =
            draft.phone.trim() !== draft.savedPhone.trim() ||
            draft.email.trim() !== draft.savedEmail.trim();
        if (!hasChanges) return;

        setContactDrafts((prev) => ({
            ...prev,
            [location.id]: { ...prev[location.id], saving: true, message: null },
        }));

        try {
            const updated = await updateLocationBookingContact(location.id, {
                phone: draft.phone,
                email: draft.email,
            });
            const nextPhone = updated.phone ?? '';
            const nextEmail = updated.email ?? '';
            setContactDrafts((prev) => ({
                ...prev,
                [location.id]: {
                    phone: nextPhone,
                    email: nextEmail,
                    savedPhone: nextPhone,
                    savedEmail: nextEmail,
                    saving: false,
                    message: 'Contact info saved.',
                },
            }));
            setLocations((prev) =>
                prev.map((loc) =>
                    loc.id === location.id
                        ? { ...loc, phone: updated.phone, email: updated.email }
                        : loc
                )
            );
        } catch {
            setContactDrafts((prev) => ({
                ...prev,
                [location.id]: {
                    ...prev[location.id],
                    saving: false,
                    message: 'Failed to save contact info.',
                },
            }));
        }
    };

    const businessUrl = buildOnlineBookingUrl(bookingSlug);
    const locationLinks = locations
        .filter((loc) => loc.slug)
        .map((loc) => ({
            id: loc.id,
            name: loc.name,
            url: buildOnlineBookingUrl(bookingSlug, loc.slug)!,
        }));
    const currentLocationId =
        tryGetLocationIdFromToken() ??
        localStorage.getItem('currentLocationId') ??
        locations[0]?.id;

    const copyWithFeedback = async (text: string, key: string) => {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
    };

    const renderLinkActions = (url: string, key: string) => (
        <div className={styles.linkActions}>
            <button
                type="button"
                className={`${styles.actionButton} ${styles.actionButtonPrimary}`}
                onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}
                aria-label="Open in new tab"
            >
                Open
            </button>
            <button
                type="button"
                className={styles.actionButton}
                onClick={() => copyWithFeedback(url, key)}
                aria-label="Copy link"
            >
                {copiedKey === key ? 'Copied' : 'Copy'}
            </button>
        </div>
    );

    const renderLinkRow = (
        key: string,
        title: string,
        url: string,
        options?: { hint?: string; featured?: boolean; isLocation?: boolean }
    ) => (
        <div
            key={key}
            className={`${styles.linkRow} ${options?.featured ? styles.linkRowFeatured : ''}`}
        >
            <div className={styles.linkRowHeader}>
                {!options?.isLocation && (
                    <IoGlobeOutline className={styles.linkRowIcon} aria-hidden />
                )}
                <div className={styles.linkRowText}>
                    <h3 className={styles.linkRowTitle}>{title}</h3>
                    {options?.isLocation ? (
                        <p className={styles.linkRowUrl}>{url}</p>
                    ) : (
                        options?.hint && <p className={styles.linkRowHint}>{options.hint}</p>
                    )}
                </div>
            </div>
            {!options?.isLocation && <p className={styles.urlBox}>{url}</p>}
            {renderLinkActions(url, key)}
        </div>
    );

    const renderContactSubsection = (
        location: SimpleLocation,
        options?: { compact?: boolean }
    ) => {
        const draft = contactDrafts[location.id];
        if (!draft) return null;

        const hasChanges =
            draft.phone.trim() !== draft.savedPhone.trim() ||
            draft.email.trim() !== draft.savedEmail.trim();

        return (
            <div
                key={`contact-${location.id}`}
                className={`${styles.subsection} ${options?.compact ? styles.subsectionCompact : ''}`}
            >
                <div className={styles.settingHeader}>
                    {!options?.compact && (
                        <h3 className={styles.subsectionTitle}>
                            {locations.length > 1 ? location.name : 'Contact on booking page'}
                        </h3>
                    )}
                    <p className={styles.subsectionDescription}>
                        Optional. Empty to hide.
                    </p>
                </div>
                <div className={styles.contactFields}>
                    <Input
                        label="Phone number"
                        type="tel"
                        value={draft.phone}
                        onChange={(value) => updateContactDraft(location.id, 'phone', value)}
                        placeholder="+1 (555) 123-4567"
                    />
                    <Input
                        label="Email address"
                        type="email"
                        value={draft.email}
                        onChange={(value) => updateContactDraft(location.id, 'email', value)}
                        placeholder="info@barbershop.com"
                    />
                    <div className={styles.inlineActions}>
                        <Button
                            variant="primary"
                            className={styles.themedPrimaryButton}
                            onClick={() => handleSaveContact(location)}
                            disabled={!hasChanges || draft.saving}
                            isLoading={draft.saving}
                            fullWidth={options?.compact}
                        >
                            Save contact info
                        </Button>
                    </div>
                    {draft.message && (
                        <p
                            className={`${styles.feedbackMessage} ${
                                draft.message.includes('Failed') ? styles.feedbackMessageError : ''
                            }`}
                        >
                            {draft.message}
                        </p>
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className={styles.page} style={themeStyle}>
            <Header title="Online booking page" />
            <ClaimWelcomeModal
                isOpen={showClaimWelcome}
                onClose={handleCloseClaimWelcome}
                discountPercent={claimWelcomeDiscount}
            />
            <div className={styles.content}>
                {loading && (
                    <div className={styles.loadingState}>
                        <div className={styles.spinner} />
                        <p>Loading links...</p>
                    </div>
                )}

                {error && (
                    <div className={styles.errorState}>
                        <IoInformationCircleOutline />
                        <p>{error}</p>
                    </div>
                )}

                {!loading && !error && !businessUrl && (
                    <div className={styles.emptyState}>
                        <IoInformationCircleOutline />
                        <h3>Booking links not available</h3>
                        <p>
                            Set up your business and location slugs in Location Settings to generate
                            public booking URLs.
                        </p>
                    </div>
                )}

                {!loading && !error && businessUrl && (
                    <>
                        <div className={styles.stack}>
                            <section className={styles.panel}>
                                <div className={styles.panelHeader}>
                                    <h2 className={styles.panelTitle}>Page settings</h2>
                                    <p className={styles.panelDescription}>
                                        Appearance settings for the public booking page.
                                    </p>
                                </div>
                                <div className={styles.panelBody}>
                                    <div className={styles.subsection}>
                                        <div className={styles.settingHeader}>
                                            <h3 className={styles.subsectionTitle}>Color Theme</h3>
                                            <p className={styles.subsectionDescription}>
                                                Applies to the booking page and embedded widget.
                                            </p>
                                        </div>
                                        <div className={styles.colorRow}>
                                            <label
                                                className={styles.colorSwatch}
                                                style={{
                                                    backgroundColor: themeColor,
                                                    boxShadow: `0 4px 14px ${themeColor}55`,
                                                }}
                                            >
                                                <input
                                                    type="color"
                                                    className={styles.colorSwatchInput}
                                                    value={themeColor}
                                                    onChange={(event) =>
                                                        setButtonColorInput(
                                                            event.target.value.toUpperCase()
                                                        )
                                                    }
                                                    aria-label="Pick button color"
                                                />
                                            </label>
                                            <input
                                                type="text"
                                                className={styles.hexInput}
                                                value={buttonColorInput}
                                                onChange={(event) =>
                                                    setButtonColorInput(
                                                        event.target.value.toUpperCase()
                                                    )
                                                }
                                                placeholder="#1A1A2E"
                                                spellCheck={false}
                                                aria-label="Button color hex value"
                                            />
                                            <button
                                                type="button"
                                                className={styles.colorSaveButton}
                                                onClick={handleSaveButtonColor}
                                                disabled={
                                                    !hasColorChanges ||
                                                    savingColor ||
                                                    !normalizedInputColor
                                                }
                                            >
                                                {savingColor ? 'Saving…' : 'Save'}
                                            </button>
                                        </div>
                                        {colorMessage && (
                                            <p className={styles.feedbackMessage}>{colorMessage}</p>
                                        )}
                                    </div>

                                    <div className={styles.subsection}>
                                        <div className={styles.settingHeader}>
                                            <h3 className={styles.subsectionTitle}>Font style</h3>
                                            <p className={styles.subsectionDescription}>
                                                Headings and body text on the booking page and widget.
                                            </p>
                                        </div>
                                        <div className={styles.fontGrid}>
                                            {BOOKING_FONT_PRESETS.map((preset) => {
                                                const isSelected = selectedFontId === preset.id;
                                                return (
                                                    <button
                                                        key={preset.id}
                                                        type="button"
                                                        className={`${styles.fontCard} ${
                                                            isSelected ? styles.fontCardSelected : ''
                                                        }`}
                                                        onClick={() => {
                                                            setSelectedFontId(preset.id);
                                                            setFontMessage(null);
                                                        }}
                                                        aria-pressed={isSelected}
                                                    >
                                                        {isSelected && (
                                                            <span
                                                                className={styles.fontCardIndicator}
                                                                aria-hidden
                                                            />
                                                        )}
                                                        <span className={styles.fontCardLabel}>
                                                            {preset.label}
                                                        </span>
                                                        <span
                                                            className={styles.fontCardPreviewTitle}
                                                            style={{
                                                                fontFamily: preset.displayFamily,
                                                                fontStyle:
                                                                    preset.id === 'refined'
                                                                        ? 'italic'
                                                                        : undefined,
                                                            }}
                                                        >
                                                            {preset.previewTitle}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <div className={styles.fontActions}>
                                            <Button
                                                variant="primary"
                                                className={styles.themedPrimaryButton}
                                                onClick={handleSaveFont}
                                                disabled={!hasFontChanges || savingFont}
                                                isLoading={savingFont}
                                            >
                                                Save
                                            </Button>
                                        </div>
                                        {fontMessage && (
                                            <p className={styles.feedbackMessage}>{fontMessage}</p>
                                        )}
                                    </div>

                                    <div className={styles.subsection}>
                                        <div className={styles.settingHeader}>
                                            <h3 className={styles.subsectionTitle}>Barbershop logo</h3>
                                            <p className={styles.subsectionDescription}>
                                                Upload or change the logo shown on your booking page
                                                in Location Settings.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            className={styles.settingsLink}
                                            disabled={!currentLocationId}
                                            onClick={() =>
                                                currentLocationId &&
                                                navigate(`/locations/edit/${currentLocationId}`)
                                            }
                                        >
                                            Go to Location Settings
                                        </button>
                                    </div>
                                </div>
                            </section>

                            {locations.length > 1 && (
                                <section className={styles.panel}>
                                    <div className={styles.panelHeader}>
                                        <h2 className={styles.panelTitle}>General booking link</h2>
                                        <p className={styles.panelDescription}>
                                            Copy or open the link — client picks a location before
                                            booking.
                                        </p>
                                    </div>
                                    <div className={styles.panelBody}>
                                        {renderLinkRow('business', 'All locations', businessUrl, {
                                            featured: true,
                                            hint: 'Client picks a location before booking.',
                                        })}
                                    </div>
                                </section>
                            )}

                            {locations.length > 0 && (
                                <section className={styles.panel}>
                                    <div className={styles.panelHeader}>
                                        <h2 className={styles.panelTitle}>Locations</h2>
                                        <p className={styles.panelDescription}>
                                            Per-location links and optional contact details for clients.
                                        </p>
                                    </div>
                                    <div className={styles.panelBody}>
                                        <div className={styles.locationsGrid}>
                                            {locations.map((location) => {
                                                const link = locationLinks.find(
                                                    (item) => item.id === location.id
                                                );

                                                return (
                                                    <div
                                                        key={location.id}
                                                        className={styles.locationColumn}
                                                    >
                                                        {link &&
                                                            renderLinkRow(
                                                                `location-${link.id}`,
                                                                link.name,
                                                                link.url,
                                                                {
                                                                    isLocation: true,
                                                                }
                                                            )}
                                                        {!link && (
                                                            <div className={styles.locationColumnHeader}>
                                                                <div className={styles.linkRowText}>
                                                                    <h3 className={styles.linkRowTitle}>
                                                                        {location.name}
                                                                    </h3>
                                                                </div>
                                                            </div>
                                                        )}
                                                        {renderContactSubsection(location, {
                                                            compact: true,
                                                        })}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </section>
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};

export default OnlineBookingHubPage;
