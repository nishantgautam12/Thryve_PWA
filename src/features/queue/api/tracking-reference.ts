const TRACKING_PREFIX = "thryve:customer-tracking:";

function trackingStorageKey(salonSlug: string) {
  return `${TRACKING_PREFIX}${encodeURIComponent(salonSlug)}`;
}

export function getTrackingToken(salonSlug: string): string | null {
  if (!salonSlug || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(trackingStorageKey(salonSlug));
  } catch {
    return null;
  }
}

/**
 * Returns the stored token for `salonSlug` first, followed by any other saved
 * tracking tokens (handles cases where the customer originally opened `/s/<qrToken>`
 * and later reopened `/s/<slug>`, or vice versa). The backend strictly validates
 * that the token belongs to the requested salon, so cross-salon leakage is prevented.
 */
export function getCandidateTrackingTokens(salonSlug: string): Array<{ key: string; token: string; direct: boolean }> {
  if (typeof window === "undefined") return [];
  const results: Array<{ key: string; token: string; direct: boolean }> = [];
  const seen = new Set<string>();
  const directKey = trackingStorageKey(salonSlug);
  try {
    const directToken = window.localStorage.getItem(directKey);
    if (directToken) {
      results.push({ key: directKey, token: directToken, direct: true });
      seen.add(directToken);
    }
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(TRACKING_PREFIX) || key === directKey) continue;
      const token = window.localStorage.getItem(key);
      if (token && !seen.has(token)) {
        results.push({ key, token, direct: false });
        seen.add(token);
      }
    }
  } catch {
    // Storage may be restricted in private browsing.
  }
  return results;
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
