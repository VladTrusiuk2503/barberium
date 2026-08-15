/** Uppercase promo code without spaces (for input fields and API). */
export const formatPromoCodeInput = (value: string): string =>
  value.replace(/\s/g, '').toUpperCase();

export const isValidPromoCode = (value: string): boolean =>
  value.trim().length > 0 && !/\s/.test(value);
