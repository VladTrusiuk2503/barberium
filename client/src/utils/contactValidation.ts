const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidPhoneNumber(phone: string): boolean {
  if (!phone || phone.trim() === '') return false;
  const cleanPhone = phone.replace(/\D/g, '');
  return cleanPhone.length === 10 || (cleanPhone.length === 11 && cleanPhone[0] === '1');
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed) return true;
  return EMAIL_REGEX.test(trimmed);
}

export function getPhoneValidationError(phone: string): string | undefined {
  if (!phone.trim()) return 'Phone is required';
  if (!isValidPhoneNumber(phone)) return 'Enter a valid US phone number';
  return undefined;
}

export function getEmailValidationError(email: string): string | undefined {
  if (!email.trim()) return undefined;
  if (!isValidEmailAddress(email)) return 'Enter a valid email address';
  return undefined;
}
