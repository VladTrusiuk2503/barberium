export const DEFAULT_FETCH_TIMEOUT_MS = 20_000;

export class NetworkError extends Error {
  readonly isNetworkError = true;
  readonly offline: boolean;

  constructor(message: string, options?: { offline?: boolean; cause?: unknown }) {
    super(message);
    this.name = 'NetworkError';
    this.offline = options?.offline ?? false;
    if (options?.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}

export const isNetworkError = (error: unknown): error is NetworkError => {
  if (error instanceof NetworkError) return true;
  if (!(error instanceof Error)) return false;
  if ((error as NetworkError).isNetworkError) return true;
  const msg = error.message.toLowerCase();
  return (
    error.name === 'AbortError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('internet connection') ||
    msg.includes('timed out')
  );
};

export const assertOnline = (): void => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new NetworkError('No internet connection', { offline: true });
  }
};

const createTimeoutSignal = (timeoutMs: number): AbortSignal => {
  if (typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal) {
    return AbortSignal.timeout(timeoutMs);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeoutMs);
  return controller.signal;
};

const mergeSignals = (
  userSignal: AbortSignal | null | undefined,
  timeoutSignal: AbortSignal
): AbortSignal => {
  if (!userSignal) return timeoutSignal;
  if (typeof AbortSignal !== 'undefined' && 'any' in AbortSignal) {
    return AbortSignal.any([userSignal, timeoutSignal]);
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (userSignal.aborted || timeoutSignal.aborted) {
    abort();
  } else {
    userSignal.addEventListener('abort', abort);
    timeoutSignal.addEventListener('abort', abort);
  }
  return controller.signal;
};

export const toNetworkError = (error: unknown): NetworkError => {
  if (error instanceof NetworkError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    return new NetworkError(
      offline ? 'No internet connection' : 'Request timed out. Please try again.',
      { offline, cause: error }
    );
  }
  if (error instanceof TypeError) {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    return new NetworkError(
      offline ? 'No internet connection' : 'Could not reach the server. Check your connection.',
      { offline, cause: error }
    );
  }
  if (error instanceof Error && isNetworkError(error)) {
    return new NetworkError(error.message, {
      offline: typeof navigator !== 'undefined' && !navigator.onLine,
      cause: error,
    });
  }
  return new NetworkError('Could not reach the server. Check your connection.', {
    cause: error,
  });
};

/** Fail fast when offline, apply timeout, normalize fetch failures. */
export const guardedFetch = (
  url: string,
  options: RequestInit = {},
  timeoutMs = DEFAULT_FETCH_TIMEOUT_MS
): Promise<Response> => {
  assertOnline();
  const timeoutSignal = createTimeoutSignal(timeoutMs);
  const signal = mergeSignals(options.signal, timeoutSignal);
  return fetch(url, { ...options, signal }).catch((error) => {
    throw toNetworkError(error);
  });
};

export type LoadErrorPresentation = {
  title: string;
  message: string;
  isOffline: boolean;
};

export const getLoadErrorPresentation = (error: unknown): LoadErrorPresentation => {
  if (error instanceof NetworkError && error.offline) {
    return {
      title: 'You are offline',
      message: 'Connect to the internet to load your data.',
      isOffline: true,
    };
  }
  if (isNetworkError(error)) {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    return {
      title: offline ? 'You are offline' : 'Connection problem',
      message: offline
        ? 'Connect to the internet to load your data.'
        : 'We could not reach the server. Check your connection and try again.',
      isOffline: offline,
    };
  }
  const message =
    error instanceof Error ? error.message : 'Something went wrong while loading data.';
  return {
    title: 'Could not load data',
    message,
    isOffline: false,
  };
};
