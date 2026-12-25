import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const firebaseMocks = vi.hoisted(() => ({
  initializeApp: vi.fn(),
  getApp: vi.fn(() => ({ name: "[DEFAULT]" })),
  getApps: vi.fn(() => []),
  getMessaging: vi.fn(() => ({ name: "messaging" })),
  getToken: vi.fn(),
  isSupported: vi.fn(),
  onMessage: vi.fn(),
  registerPushToken: vi.fn(),
  removePushToken: vi.fn(),
}));

vi.mock("firebase/app", () => ({
  initializeApp: firebaseMocks.initializeApp,
  getApp: firebaseMocks.getApp,
  getApps: firebaseMocks.getApps,
}));

vi.mock("firebase/messaging", () => ({
  getMessaging: firebaseMocks.getMessaging,
  getToken: firebaseMocks.getToken,
  isSupported: firebaseMocks.isSupported,
  onMessage: firebaseMocks.onMessage,
}));

vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: {
    registerPushToken: firebaseMocks.registerPushToken,
    removePushToken: firebaseMocks.removePushToken,
  },
}));

function setNotification(permission: NotificationPermission, requestPermission = vi.fn()) {
  const NotificationApi = class {};
  Object.defineProperties(NotificationApi, {
    permission: { configurable: true, value: permission },
    requestPermission: { configurable: true, value: requestPermission },
  });
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: NotificationApi,
  });
  return requestPermission;
}

function configureSupportedBrowser() {
  setNotification("granted");
  Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
  const showNotification = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register: vi.fn().mockResolvedValue({ showNotification }) },
  });
  firebaseMocks.isSupported.mockResolvedValue(true);
  firebaseMocks.getToken.mockResolvedValue("fcm-token");
  firebaseMocks.initializeApp.mockImplementation((options) => {
    const app = { name: "[DEFAULT]", options };
    firebaseMocks.getApps.mockReturnValue([app]);
    return app;
  });
  firebaseMocks.registerPushToken.mockResolvedValue({ registered: true });
  return { showNotification };
}

describe("customer browser push", () => {
  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    vi.stubEnv("VITE_FIREBASE_API_KEY", "public-api-key");
    vi.stubEnv("VITE_FIREBASE_AUTH_DOMAIN", "thryve.firebaseapp.com");
    vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "project-id");
    vi.stubEnv("VITE_FIREBASE_STORAGE_BUCKET", "thryve.appspot.com");
    vi.stubEnv("VITE_FIREBASE_MESSAGING_SENDER_ID", "sender-id");
    vi.stubEnv("VITE_FIREBASE_APP_ID", "app-id");
    vi.stubEnv("VITE_FIREBASE_VAPID_KEY", "public-vapid-key");
    firebaseMocks.initializeApp.mockReset();
    firebaseMocks.getApp.mockClear();
    firebaseMocks.getApps.mockReset().mockReturnValue([]);
    firebaseMocks.getMessaging.mockClear();
    firebaseMocks.getToken.mockReset();
    firebaseMocks.isSupported.mockReset();
    firebaseMocks.onMessage.mockReset();
    firebaseMocks.registerPushToken.mockReset();
    firebaseMocks.removePushToken.mockReset().mockResolvedValue({ removed: true });
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("requests permission only when the customer opts in and handles denial", async () => {
    const requestPermission = setNotification("default", vi.fn().mockResolvedValue("granted"));
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {} });
    firebaseMocks.isSupported.mockResolvedValue(true);
    const push = await import("../src/lib/notifications/customer-push");

    await expect(push.requestPushPermission()).resolves.toEqual({ granted: true });
    expect(requestPermission).toHaveBeenCalledOnce();

    setNotification("denied", requestPermission);
    await expect(push.requestPushPermission()).resolves.toMatchObject({ granted: false });
    expect(requestPermission).toHaveBeenCalledOnce();
  });

  it("reports unsupported browsers without requesting permission", async () => {
    const requestPermission = vi.fn();
    Object.defineProperty(window, "Notification", { configurable: true, value: undefined });
    Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
    const push = await import("../src/lib/notifications/customer-push");

    expect(push.getPushAvailability()).toBe("unsupported");
    await expect(push.requestPushPermission()).resolves.toMatchObject({ granted: false });
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("treats missing Firebase build configuration as unavailable without prompting", async () => {
    const requestPermission = setNotification("default");
    vi.stubEnv("VITE_FIREBASE_APP_ID", "");
    const push = await import("../src/lib/notifications/customer-push");

    expect(push.getPushAvailability()).toBe("unconfigured");
    await expect(push.requestPushPermission()).resolves.toMatchObject({ granted: false });
    expect(requestPermission).not.toHaveBeenCalled();
    expect(firebaseMocks.initializeApp).not.toHaveBeenCalled();
  });

  it("registers a token once for the same visit and resynchronizes a refreshed token", async () => {
    configureSupportedBrowser();
    const push = await import("../src/lib/notifications/customer-push");

    await Promise.all([
      push.syncPushTokenForVisit("tracking-token", "test-salon"),
      push.syncPushTokenForVisit("tracking-token", "test-salon"),
    ]);
    expect(firebaseMocks.registerPushToken).toHaveBeenCalledOnce();
    expect(firebaseMocks.registerPushToken).toHaveBeenCalledWith("tracking-token", "fcm-token");
    expect(firebaseMocks.initializeApp).toHaveBeenCalledWith({
      apiKey: "public-api-key",
      authDomain: "thryve.firebaseapp.com",
      projectId: "project-id",
      storageBucket: "thryve.appspot.com",
      messagingSenderId: "sender-id",
      appId: "app-id",
    });
    expect(firebaseMocks.getMessaging).toHaveBeenCalledWith(
      expect.objectContaining({ name: "[DEFAULT]" }),
    );
    expect(firebaseMocks.getToken).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        vapidKey: "public-vapid-key",
        serviceWorkerRegistration: expect.anything(),
      }),
    );

    firebaseMocks.getToken.mockResolvedValue("refreshed-fcm-token");
    await push.syncPushTokenForVisit("tracking-token", "test-salon");
    expect(firebaseMocks.registerPushToken).toHaveBeenCalledTimes(2);
    expect(firebaseMocks.registerPushToken).toHaveBeenLastCalledWith("tracking-token", "refreshed-fcm-token");
    expect(firebaseMocks.removePushToken).toHaveBeenCalledWith("tracking-token", "fcm-token");
  });

  it("reuses the existing default Firebase app instead of initializing another", async () => {
    const { showNotification } = configureSupportedBrowser();
    const existingApp = { name: "[DEFAULT]" };
    firebaseMocks.getApps.mockReturnValue([existingApp]);
    firebaseMocks.getApp.mockReturnValue(existingApp);
    const push = await import("../src/lib/notifications/customer-push");

    await push.syncPushTokenForVisit("tracking-token", "test-salon");

    expect(firebaseMocks.initializeApp).not.toHaveBeenCalled();
    expect(firebaseMocks.getMessaging).toHaveBeenCalledWith(existingApp);
    expect(showNotification).not.toHaveBeenCalled();
  });

  it("removes the visit registration when notification permission is revoked", async () => {
    configureSupportedBrowser();
    const push = await import("../src/lib/notifications/customer-push");
    await push.syncPushTokenForVisit("tracking-token", "test-salon");

    setNotification("denied");
    await expect(push.syncPushTokenForVisit("tracking-token", "test-salon")).rejects.toThrow(
      "Notification permission is no longer available",
    );
    expect(firebaseMocks.removePushToken).toHaveBeenCalledWith("tracking-token", "fcm-token");
  });

  it("displays foreground messages using the visit notification tag", async () => {
    const { showNotification } = configureSupportedBrowser();
    let receiveMessage: ((payload: unknown) => void) | undefined;
    const unsubscribe = vi.fn();
    firebaseMocks.onMessage.mockImplementation((_messaging, callback) => {
      receiveMessage = callback;
      return unsubscribe;
    });
    const push = await import("../src/lib/notifications/customer-push");

    const stop = await push.listenForForegroundPush();
    receiveMessage?.({
      data: { visitId: "visit-123", deepLink: "/q/abcdefghijklmnopqrstuvwxyz0123456789", type: "QUEUE_UPDATE" },
      notification: { title: "Thryve queue", body: "One customer ahead" },
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(showNotification).toHaveBeenCalledWith(
      "Thryve queue",
      expect.objectContaining({
        body: "One customer ahead",
        tag: "thryve-queue-visit-123",
        data: expect.objectContaining({ deepLink: "/q/abcdefghijklmnopqrstuvwxyz0123456789" }),
      }),
    );
    stop();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
