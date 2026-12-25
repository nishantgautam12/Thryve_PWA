import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createContext, runInContext, type Context } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";

type WorkerEvent = {
  data?: { json: () => unknown };
  notification?: { data?: Record<string, unknown>; close: () => void };
  waitUntil: (promise: Promise<unknown>) => void;
};

function loadServiceWorker(overrides: {
  clients?: Array<{ url: string; navigate: ReturnType<typeof vi.fn>; focus: ReturnType<typeof vi.fn> }>;
} = {}) {
  const listeners = new Map<string, (event: WorkerEvent) => void>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const clients = overrides.clients ?? [];
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const self = {
    addEventListener: (type: string, listener: (event: WorkerEvent) => void) => listeners.set(type, listener),
    location: { origin: "https://customer.example" },
    registration: { showNotification },
    clients: {
      matchAll: vi.fn().mockResolvedValue(clients),
      openWindow,
    },
    skipWaiting: vi.fn(),
  };
  let context: Context;
  context = createContext({
    self,
    URL,
    Promise,
    caches: {},
    fetch: vi.fn(),
    importScripts: (path: string) => {
      expect(path).toBe("/firebase-messaging-sw.js");
      runInContext(
        readFileSync(resolve(process.cwd(), "public", "firebase-messaging-sw.js"), "utf8"),
        context,
      );
    },
  });
  runInContext(readFileSync(resolve(process.cwd(), "public", "sw.js"), "utf8"), context);
  return { listeners, showNotification, clients, openWindow };
}

async function sendPush(
  listener: (event: WorkerEvent) => void,
  payload: unknown,
) {
  let completion: Promise<unknown> | undefined;
  listener({
    data: { json: () => payload },
    waitUntil: (promise) => { completion = promise; },
  });
  await completion;
}

describe("push service worker", () => {
  afterEach(() => vi.restoreAllMocks());

  it("displays background messages with a stable tag and opens the visit tracking page", async () => {
    const token = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
    const client = {
      url: "https://customer.example/",
      navigate: vi.fn().mockResolvedValue(undefined),
      focus: vi.fn().mockResolvedValue(undefined),
    };
    const worker = loadServiceWorker({ clients: [client] });
    const push = worker.listeners.get("push");
    const click = worker.listeners.get("notificationclick");
    expect(push).toBeDefined();
    expect(click).toBeDefined();
    const payload = {
      notification: { title: "Thryve — Live Queue", body: "Your turn is approaching" },
      data: {
        visitId: "visit-123",
        type: "QUEUE_UPDATE",
        deepLink: `/q/${token}`,
      },
    };

    await sendPush(push!, payload);
    await sendPush(push!, payload);
    expect(worker.showNotification).toHaveBeenCalledTimes(2);
    expect(worker.showNotification.mock.calls[0][1]).toMatchObject({
      tag: "thryve-queue-visit-123",
      data: { deepLink: `https://customer.example/q/${token}` },
    });
    expect(worker.showNotification.mock.calls[1][1]).toMatchObject({
      tag: "thryve-queue-visit-123",
    });

    const notification = {
      data: worker.showNotification.mock.calls[0][1].data,
      close: vi.fn(),
    };
    let completion: Promise<unknown> | undefined;
    click!({ notification, waitUntil: (promise) => { completion = promise; } });
    await completion;
    expect(client.navigate).toHaveBeenCalledWith(`https://customer.example/q/${token}`);
    expect(client.focus).toHaveBeenCalledOnce();
    expect(notification.close).toHaveBeenCalledOnce();
  });

  it("rejects off-site and API deep links and uses the tracking token as a safe fallback", async () => {
    const token = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
    const worker = loadServiceWorker();
    const push = worker.listeners.get("push")!;

    await sendPush(push, {
      data: { deepLink: "https://malicious.example/", trackingToken: token },
    });
    await sendPush(push, {
      data: { deepLink: "/api/v1/public/tracking/status", trackingToken: token },
    });

    expect(worker.showNotification.mock.calls.map((call) => call[1].data.deepLink)).toEqual([
      `https://customer.example/q/${token}`,
      `https://customer.example/q/${token}`,
    ]);
  });
});
