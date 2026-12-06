function trackingStorageKey(salonSlug: string) {
  return `thryve:customer-tracking:${encodeURIComponent(salonSlug)}`;
}

export function getTrackingToken(salonSlug: string): string | null {
  if (!salonSlug || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(trackingStorageKey(salonSlug));
  } catch {
    return null;
  }
}

export function saveTrackingToken(salonSlug: string, token: string): boolean {
  if (!salonSlug || typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(trackingStorageKey(salonSlug), token);
    return true;
  } catch {
    return false;
  }
}

export function removeTrackingToken(salonSlug: string, token: string): void {
  if (!salonSlug || typeof window === "undefined") return;
  try {
    const key = trackingStorageKey(salonSlug);
    if (window.localStorage.getItem(key) === token) window.localStorage.removeItem(key);
  } catch {
    // The tracking URL remains usable even when browser storage is unavailable.
  }
}
