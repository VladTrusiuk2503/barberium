export interface QueryParamDoc {
    name: string;
    type: string;
    required?: boolean;
    description: string;
}

export interface PublicEndpointDoc {
    id: string;
    title: string;
    summary: string;
    method: 'GET';
    path: string;
    examplePath?: string;
    queryParams?: QueryParamDoc[];
    responseHint: string;
    useCase: string;
}

export function buildPublicApiDocs(locationId: string, apiBase: string): PublicEndpointDoc[] {
    const bookings = `${apiBase}/bookings`;

    return [
        {
            id: 'info',
            title: 'Location info',
            summary: 'Basic salon data for setting up your integration.',
            method: 'GET',
            path: `${apiBase}/info`,
            responseHint: 'id, name, address, phone, email, timeZone, slug, status, bufferTime',
            useCase: 'Verify connectivity, read timezone and slug for links.',
        },
        {
            id: 'bookings',
            title: 'List bookings',
            summary: 'All appointments for this location with filters and optional pagination.',
            method: 'GET',
            path: bookings,
            examplePath: `${bookings}?startDate=2026-06-01T00:00:00Z&page=1&pageSize=50`,
            queryParams: [
                { name: 'startDate', type: 'ISO 8601 UTC', description: 'Bookings ending after this time' },
                { name: 'endDate', type: 'ISO 8601 UTC', description: 'Bookings starting before this time' },
                { name: 'status', type: 'string', description: 'Pending, Confirmed, Completed, Cancelled, NoShow' },
                { name: 'masterId', type: 'number', description: 'Filter by staff member' },
                { name: 'updatedSince', type: 'ISO 8601 UTC', description: 'Incremental sync — only changes since this time' },
                { name: 'page', type: 'number', description: 'Page number (use with pageSize)' },
                { name: 'pageSize', type: '1–200', description: 'Paginated response: { items, totalCount, … }. Omit for a JSON array' },
            ],
            responseHint: 'id, startTime, endTime, status, totalPrice, client, masterId, masterName, services[], createdAt, updatedAt',
            useCase: 'CRM, Google Calendar, Zapier, reporting.',
        },
        {
            id: 'booking',
            title: 'Single booking',
            summary: 'Details for one appointment by UUID.',
            method: 'GET',
            path: `${bookings}/{bookingId}`,
            examplePath: `${bookings}/00000000-0000-0000-0000-000000000000`,
            responseHint: 'Same object as in the bookings list. 404 if not found.',
            useCase: 'Update one record in an external system after a webhook or cron job.',
        },
        {
            id: 'clients',
            title: 'Clients',
            summary: 'Client list for this location — CRM and marketing.',
            method: 'GET',
            path: `${apiBase}/clients`,
            examplePath: `${apiBase}/clients?search=john&page=1&pageSize=50`,
            queryParams: [
                { name: 'search', type: 'string', description: 'Search by name, phone, or email' },
                { name: 'updatedSince', type: 'ISO 8601 UTC', description: 'Clients with new or updated bookings' },
                { name: 'page', type: 'number', description: 'Pagination' },
                { name: 'pageSize', type: 'number', description: 'Pagination (max 200)' },
            ],
            responseHint: 'id, fullName, phoneNumber, email, bookingsCount, lastBookingDate',
            useCase: 'Sync with Mailchimp, HubSpot, or your own CRM.',
        },
        {
            id: 'services',
            title: 'Services',
            summary: 'Active service catalog for this location.',
            method: 'GET',
            path: `${apiBase}/services`,
            responseHint: 'id, name, description, price, durationMinutes, masterIds[]',
            useCase: 'Widgets, price lists, external booking forms.',
        },
        {
            id: 'masters',
            title: 'Staff',
            summary: 'Active staff members and linked services.',
            method: 'GET',
            path: `${apiBase}/masters`,
            responseHint: 'id, name, avatarUrl, isActive, serviceIds[]',
            useCase: 'Staff pickers in integrations, per-staff calendars.',
        },
    ];
}

export function buildCurlExample(url: string, apiKey: string): string {
    return `curl -X GET "${url}" \\\n  -H "API-Key: ${apiKey}"`;
}

export function buildFetchExample(url: string, apiKey: string): string {
    return `const res = await fetch("${url}", {
  headers: { "API-Key": "${apiKey}" },
});
const data = await res.json();`;
}
