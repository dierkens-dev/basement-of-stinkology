interface UmamiErrorOptions {
  tags?: Record<string, string>;
  fingerprint?: string[];
}

interface UmamiTracker {
  track: (event: string, data?: Record<string, number | string>) => void;
  captureException?: (
    error: unknown,
    options?: UmamiErrorOptions,
  ) => Promise<void>;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

export function trackEvent(
  event: string,
  data?: Record<string, number | string>,
): void {
  if (typeof window === "undefined") return;
  window.umami?.track(event, data);
}

export function captureError(
  error: unknown,
  options?: UmamiErrorOptions,
): void {
  if (typeof window === "undefined") return;

  let attempts = 0;
  const send = () => {
    if (!window.umami?.captureException) return false;
    void window.umami.captureException(error, options);
    return true;
  };

  if (send()) return;

  const timer = window.setInterval(() => {
    attempts += 1;
    if (send() || attempts >= 30) window.clearInterval(timer);
  }, 100);
}
