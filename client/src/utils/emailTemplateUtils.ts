export interface EmailTemplatePlaceholder {
    key: string;
    label: string;
}

export interface EmailTemplateDefaultItem {
    subject: string;
    body: string;
    placeholders: EmailTemplatePlaceholder[];
}

export interface EmailTemplateDefaultsResponse {
    templates: Record<string, EmailTemplateDefaultItem>;
}

const PREVIEW_WHEN = 'Sat, May 30 · 2:00 PM';
const PREVIEW_CLIENT = 'Alex';

export function renderEmailTemplatePreview(
    subjectTemplate: string,
    bodyTemplate: string,
    locationName: string,
    googleReviewUrl?: string
): { subject: string; body: string } {
    const shop = locationName || 'Your location';
    const reviewLine = googleReviewUrl
        ? `\nLeave a review: ${googleReviewUrl}`
        : '';

    const values: Record<string, string> = {
        clientName: PREVIEW_CLIENT,
        when: PREVIEW_WHEN,
        shopName: shop,
        barber: 'Mike',
        services: 'Haircut, Beard trim',
        total: '$50.00',
        bookingId: '1234',
        rebookUrl: '…/online-booking',
        manageUrl: '…/online-booking',
        reviewUrl: googleReviewUrl || 'https://g.page/r/...',
        reviewLine,
        unsubscribeUrl: '…/email-preferences',
    };

    const apply = (template: string) =>
        template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);

    return {
        subject: apply(subjectTemplate),
        body: apply(bodyTemplate),
    };
}

export function isUsingCustomTemplate(
    subjectTemplate: string | null | undefined,
    bodyTemplate: string | null | undefined
): boolean {
    return Boolean(subjectTemplate?.trim() || bodyTemplate?.trim());
}
