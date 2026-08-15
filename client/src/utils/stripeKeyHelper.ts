export function detectStripeTestMode(
  publishableKey?: string | null,
  secretKey?: string | null,
): boolean {
  if (isStripeLiveKey(publishableKey) || isStripeLiveKey(secretKey)) {
    return false;
  }

  if (isStripeTestKey(publishableKey) || isStripeTestKey(secretKey)) {
    return true;
  }

  return true;
}

export function isStripeTestKey(key?: string | null): boolean {
  const trimmed = key?.trim();
  if (!trimmed) return false;
  return trimmed.startsWith('pk_test_') || trimmed.startsWith('sk_test_');
}

export function isStripeLiveKey(key?: string | null): boolean {
  const trimmed = key?.trim();
  if (!trimmed) return false;
  return trimmed.startsWith('pk_live_') || trimmed.startsWith('sk_live_');
}

export function stripeKeyModeLabel(
  publishableKey?: string | null,
  secretKey?: string | null,
): 'test' | 'live' | 'unknown' {
  if (isStripeLiveKey(publishableKey) || isStripeLiveKey(secretKey)) {
    return 'live';
  }

  if (isStripeTestKey(publishableKey) || isStripeTestKey(secretKey)) {
    return 'test';
  }

  return 'unknown';
}
