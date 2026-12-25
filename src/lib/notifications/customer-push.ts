import type { MessagePayload } from "firebase/messaging";
import { getApp, getApps, initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { queueApi } from "../../features/queue/api/queue.api";
import { ApiError } from "../api/client";

type FirebaseWebConfig = {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId: string;
  appId: string;
};

export type PushAvailability = "available" | "unsupported" | "unconfigured" | "denied";

export type PushPermissionResult = {
  granted: boolean;
  message?: string;
};

const registeredTokens = new Map<string, Promise<void>>();
let firebaseSupport: Promise<boolean> | undefined;

type RegisteredToken = { fcmToken: string };

function firebaseConfig(): FirebaseWebConfig | null {
  const { VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_STORAGE_BUCKET, VITE_FIREBASE_MESSAGING_SENDER_ID, VITE_FIREBASE_APP_ID } = import.meta.env;
  if (
    !VITE_FIREBASE_API_KEY ||
    !VITE_FIREBASE_PROJECT_ID ||
    !VITE_FIREBASE_MESSAGING_SENDER_ID ||
    !VITE_FIREBASE_APP_ID
  ) return null;

  return {
    apiKey: VITE_FIREBASE_API_KEY,
    ...(VITE_FIREBASE_AUTH_DOMAIN ? { authDomain: VITE_FIREBASE_AUTH_DOMAIN } : {}),
    projectId: VITE_FIREBASE_PROJECT_ID,
    ...(VITE_FIREBASE_STORAGE_BUCKET ? { storageBucket: VITE_FIREBASE_STORAGE_BUCKET } : {}),
    messagingSenderId: VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: VITE_FIREBASE_APP_ID,
  };
}

function browserSupportsPush(): boolean {
  return typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    typeof window.Notification === "function" &&
    "serviceWorker" in navigator &&
    "PushManager" in window;
}

export function getPushAvailability(): PushAvailability {
  if (!browserSupportsPush()) return "unsupported";
  if (!firebaseConfig() || !import.meta.env.VITE_FIREBASE_VAPID_KEY) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  return "available";
}

export function getPushAvailabilityMessage(availability: PushAvailability): string | null {
  switch (availability) {
    case "available":
      return null;
    case "unsupported":
      return "Push alerts are not supported by this browser. You can still follow your queue in My Queue.";
    case "unconfigured":
      return "Push alerts are not configured for this app build. You can still follow your queue in My Queue.";
    case "denied":
      return "Notifications are blocked for this site. Enable them in your browser settings to receive queue alerts.";
  }
}

function getFirebaseSupport(): Promise<boolean> {
  firebaseSupport ??= isSupported();
  return firebaseSupport;
}

async function getMessagingClient() {
  const config = firebaseConfig();
  if (!config || !import.meta.env.VITE_FIREBASE_VAPID_KEY) {
    throw new Error("Firebase Web Push is not configured for this app.");
  }
  if (!(await getFirebaseSupport())) {
    throw new Error("Push notifications are not supported by this browser.");
  }
  const app = getApps().length ? getApp() : initializeApp(config);
  return getMessaging(app);
}

export async function requestPushPermission(): Promise<PushPermissionResult> {
  const availability = getPushAvailability();
  if (availability !== "available") {
    return { granted: false, message: getPushAvailabilityMessage(availability) ?? undefined };
  }
  const permissionRequest = Notification.permission === "default"
    ? Notification.requestPermission()
    : Promise.resolve(Notification.permission);
  if (await permissionRequest !== "granted") {
    return { granted: false, message: "Notifications were not enabled. You can still follow your queue in My Queue." };
  }
  if (!(await getFirebaseSupport())) {
    return {
      granted: false,
      message: "Push alerts are not supported by this browser. You can still follow your queue in My Queue.",
    };
  }
  return { granted: true };
}

function pushConsentKey(salonSlug: string): string {
  return `thryve:push-consent:${encodeURIComponent(salonSlug)}`;
}

export function savePushConsent(salonSlug: string, enabled: boolean): boolean {
  if (!salonSlug || typeof window === "undefined") return false;
  try {
    const key = pushConsentKey(salonSlug);
    if (enabled) window.localStorage.setItem(key, "true");
    else window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function hasPushConsent(salonSlug: string): boolean {
  if (!salonSlug || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(pushConsentKey(salonSlug)) === "true";
  } catch {
    return false;
  }
}

function registeredTokenKey(salonSlug: string): string {
  return `thryve:push-registration:${encodeURIComponent(salonSlug)}`;
}

function getRegisteredToken(salonSlug: string): RegisteredToken | null {
  try {
    const saved = window.localStorage.getItem(registeredTokenKey(salonSlug));
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null) return null;
    const value = parsed as Record<string, unknown>;
    return typeof value.fcmToken === "string"
      ? { fcmToken: value.fcmToken }
      : null;
  } catch {
    return null;
  }
}

function saveRegisteredToken(salonSlug: string, registration: RegisteredToken): boolean {
  try {
    window.localStorage.setItem(registeredTokenKey(salonSlug), JSON.stringify(registration));
    return true;
  } catch {
    return false;
  }
}

function clearRegisteredToken(salonSlug: string): void {
  try {
    window.localStorage.removeItem(registeredTokenKey(salonSlug));
  } catch {
    console.warn("Unable to clear the cached queue notification registration.");
  }
}

async function removePreviousTokenRegistration(
  trackingToken: string,
  registration: RegisteredToken,
): Promise<void> {
  try {
    await queueApi.removePushToken(trackingToken, registration.fcmToken);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
  }
}

export async function syncPushTokenForVisit(trackingToken: string, salonSlug: string): Promise<void> {
  if (!trackingToken || !salonSlug) throw new Error("A salon and tracking token are required to enable queue alerts.");
  if (!browserSupportsPush() || Notification.permission !== "granted") {
    const previous = getRegisteredToken(salonSlug);
    if (previous) {
      await removePreviousTokenRegistration(trackingToken, previous);
      clearRegisteredToken(salonSlug);
    }
    throw new Error("Notification permission is no longer available for this site.");
  }

  const messaging = await getMessagingClient();
  const serviceWorkerRegistration = await navigator.serviceWorker.register("/sw.js");
  const token = await getToken(messaging, {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration,
  });
  if (!token) throw new Error("Firebase did not return a browser push token.");

  const registrationKey = `${salonSlug}:${trackingToken}:${token}`;
  const existing = registeredTokens.get(registrationKey);
  if (existing) return existing;

  const registration = (async () => {
    const previous = getRegisteredToken(salonSlug);
    if (
      previous &&
      previous.fcmToken !== token
    ) {
      await removePreviousTokenRegistration(trackingToken, previous);
    }
    const result = await queueApi.registerPushToken(trackingToken, token);
    if (!result.registered) throw new Error("The backend did not confirm browser token registration.");
    if (!saveRegisteredToken(salonSlug, { fcmToken: token })) {
      console.warn("Queue alerts are registered, but this browser could not cache the token for refresh cleanup.");
    }
  })();
  registeredTokens.set(registrationKey, registration);
  try {
    await registration;
  } catch (error) {
    registeredTokens.delete(registrationKey);
    throw error;
  }
}

function notificationFromMessage(payload: MessagePayload): {
  title: string;
  options: NotificationOptions & { renotify?: boolean };
} {
  const data = payload.data ?? {};
  const title = payload.notification?.title || data.title || "Thryve — Live Queue";
  const body = payload.notification?.body || data.body || "Your queue status has been updated.";
  const tag = data.tag || (data.visitId ? `thryve-queue-${data.visitId}` : "thryve-queue");
  const deepLink = data.deepLink || payload.fcmOptions?.link || "/";
  const isTerminal = data.type === "QUEUE_TERMINAL";
  return {
    title,
    options: {
      body,
      tag,
      renotify: data.renotify === "true" || isTerminal,
      requireInteraction: data.requireInteraction === "true" && !isTerminal,
      data: {
        deepLink,
        ...(data.visitId ? { visitId: data.visitId } : {}),
        ...(data.trackingToken ? { trackingToken: data.trackingToken } : {}),
        ...(data.salonSlug ? { salonSlug: data.salonSlug } : {}),
        ...(data.type ? { type: data.type } : {}),
      },
    },
  };
}

export async function listenForForegroundPush(): Promise<() => void> {
  if (getPushAvailability() === "unsupported" || getPushAvailability() === "unconfigured") {
    return () => undefined;
  }
  const messaging = await getMessagingClient();
  return onMessage(messaging, (payload) => {
    if (Notification.permission !== "granted") return;
    const { title, options } = notificationFromMessage(payload);
    void navigator.serviceWorker.register("/sw.js")
      .then((registration) => registration.showNotification(title, options))
      .catch((error: unknown) => {
        console.error("Unable to display a foreground queue notification.", error);
      });
  });
}
