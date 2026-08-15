export const isImportNoPhonePlaceholder = (phone: string | null | undefined): boolean => {
    if (!phone) return false;
    if (phone.startsWith('NP:')) return true;

    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length === 10 && /^0{6}\d{4}$/.test(cleaned);
};

export const formatPhoneForDisplay = (phone: string): string => {
    if (!phone || isImportNoPhonePlaceholder(phone)) return 'No phone';

    const cleaned = phone.replace(/\D/g, '');

    if (cleaned.length === 10) {
        return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6, 10)}`;
    }
    if (cleaned.length === 11 && cleaned[0] === '1') {
        return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7, 11)}`;
    }
    if (cleaned.length === 11) {
        return `+${cleaned[0]} (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7, 11)}`;
    }
    if (cleaned.length === 7) {
        return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 7)}`;
    }

    return phone;
};
