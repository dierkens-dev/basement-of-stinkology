interface UmamiTracker {
  track: (event: string, data?: Record<string, number | string>) => void;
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
