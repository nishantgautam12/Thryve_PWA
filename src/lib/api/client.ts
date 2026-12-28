export type ApiErrorShape = {
  code: string;
  message: string;
  status: number;
  details?: unknown;
};

export class ApiError extends Error implements ApiErrorShape {
  code: string;
  status: number;
  details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const CUSTOMER_SESSION_STORAGE_KEY = "thryve:customer-session";
const CUSTOMER_VERIFIED_STORAGE_KEY = "thryve:customer-verified";
const CUSTOMER_SESSION_HEADER = "X-Customer-Session";
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function getCustomerSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY);
    return value && SESSION_TOKEN_PATTERN.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function hasCustomerSessionToken(): boolean {
  return getCustomerSessionToken() !== null;
}

function saveCustomerSessionToken(token: string | null): void {
  if (!token || !SESSION_TOKEN_PATTERN.test(token) || typeof window === "undefined") return;
  try {
    // A replaced session starts out unverified on the backend, so the hint must not outlive it.
    if (window.localStorage.getItem(CUSTOMER_SESSION_STORAGE_KEY) !== token) {
      window.localStorage.removeItem(CUSTOMER_VERIFIED_STORAGE_KEY);
    }
    window.localStorage.setItem(CUSTOMER_SESSION_STORAGE_KEY, token);
  } catch {
    // Storage may be restricted in private browsing; cookie fallback remains active.
  }
}

/**
 * Whether this browser's session has completed mobile verification. This is only a
 * hint to avoid repeating the OTP step: the backend enforces verification on booking.
 * It deliberately holds no phone number or code.
 */
export function isCustomerSessionVerified(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CUSTOMER_VERIFIED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setCustomerSessionVerified(verified: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (verified) window.localStorage.setItem(CUSTOMER_VERIFIED_STORAGE_KEY, "1");
    else window.localStorage.removeItem(CUSTOMER_VERIFIED_STORAGE_KEY);
  } catch {
    // Without storage the customer may be asked to verify again on the next visit.
  }
}

const configuredBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "");
export const API_BASE_URL = configuredBase || "";

function getApiConfigurationError(): ApiError | null {
  if (!API_BASE_URL) {
    return new ApiError(
      "API_BASE_URL_MISSING",
      "Configure VITE_API_BASE_URL with the backend address reachable from this device.",
      0,
    );
  }
  let apiHost: string;
  try {
    apiHost = new URL(API_BASE_URL, window.location.origin).hostname;
  } catch {
    return new ApiError("API_BASE_URL_INVALID", "VITE_API_BASE_URL must be a valid backend URL.", 0);
  }
  const isLoopback = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  if (!isLoopback(window.location.hostname) && isLoopback(apiHost)) {
    return new ApiError(
      "API_BASE_URL_LOOPBACK",
      "The backend URL uses localhost, which this device cannot reach. Set VITE_API_BASE_URL to the backend computer’s LAN address.",
      0,
    );
  }
  return null;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; headers?: HeadersInit } = {},
): Promise<T> {
  const configurationError = getApiConfigurationError();
  if (configurationError) throw configurationError;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);
  try {
    const isPublicRequest = path.startsWith("/public/");
    const sessionToken = isPublicRequest ? getCustomerSessionToken() : null;
    const headers: HeadersInit = {
      "Content-Type": "application/json",
      ...(sessionToken ? { [CUSTOMER_SESSION_HEADER]: sessionToken } : {}),
      ...options.headers,
    };

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: "include",
      headers,
      signal: controller.signal,
    });

    if (isPublicRequest) {
      saveCustomerSessionToken(response.headers.get(CUSTOMER_SESSION_HEADER));
    }

    const body = await response.json().catch(() => null) as
      | { success: true; data: T }
      | { success: false; error?: { code?: string; message?: string; details?: unknown } }
      | null;
    if (!response.ok || !body || body.success !== true) {
      const error = body && "error" in body ? body.error : undefined;
      throw new ApiError(
        error?.code || "REQUEST_FAILED",
        error?.message || "The request could not be completed.",
        response.status,
        error?.details,
      );
    }
    return body.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("TIMEOUT", "The request timed out. Please try again.", 0);
    }
    throw new ApiError("NETWORK_ERROR", "Unable to connect to the server. Please check your connection.", 0);
  } finally {
    window.clearTimeout(timeout);
  }
}
