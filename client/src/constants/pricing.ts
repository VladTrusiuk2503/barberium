/** List price for the Barberium subscription (USD / month). */
export const SUBSCRIPTION_PRICE_USD = 100;

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function discountedSubscriptionPrice(discountPercent: number): number {
  const pct = Math.min(100, Math.max(0, discountPercent));
  return Math.round(SUBSCRIPTION_PRICE_USD * (100 - pct) / 100);
}
