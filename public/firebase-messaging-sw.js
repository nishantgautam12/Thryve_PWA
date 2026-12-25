/* Thryve Customer WebApp — Firebase Cloud Messaging Service Worker
 * Handles background push updates using stable visit tags so Android/Chrome
 * replaces the active queue notification instead of stacking duplicates.
 *
 * NOTE: Dismissing a notification NEVER cancels the customer's queue visit.
 */

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "Thryve — Live Queue", body: event.data.text() } };
  }

  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || data.title || "Thryve — Live Queue";
  const body = notification.body || data.body || "Your queue status has been updated.";
  const tag = notification.tag || data.tag || (data.visitId ? `thryve-queue-${data.visitId}` : "thryve-queue");
  const deepLink = resolveCustomerLink(data.deepLink || payload.fcmOptions?.link, data);
  const isTerminal = data.type === "QUEUE_TERMINAL";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: data.renotify === "true" || isTerminal,
      requireInteraction: data.requireInteraction === "true" && !isTerminal,
      data: { deepLink, visitId: data.visitId, type: data.type },
    }),
  );
});

function resolveCustomerLink(rawLink, data) {
  const tokenLink = typeof data.trackingToken === "string" && /^[A-Za-z0-9_-]{32,256}$/.test(data.trackingToken)
    ? `/q/${encodeURIComponent(data.trackingToken)}`
    : null;
  const isValidSalonSlug = typeof data.salonSlug === "string" &&
    (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.salonSlug) || /^[A-Za-z0-9_-]{43}$/.test(data.salonSlug));
  const salonLink = isValidSalonSlug
    ? `/s/${encodeURIComponent(data.salonSlug)}/queue`
    : null;
  const fallback = new URL(tokenLink || salonLink || "/", self.location.origin).href;
  if (typeof rawLink !== "string" || !rawLink) return fallback;

  try {
    const target = new URL(rawLink, self.location.origin);
    if (target.origin !== self.location.origin) return fallback;
    const isTrackingPage = /^\/q\/[A-Za-z0-9_-]{32,256}$/.test(target.pathname);
    const isSalonQueuePage = /^\/s\/(?:[a-z0-9]+(?:-[a-z0-9]+)*|[A-Za-z0-9_-]{43})\/queue$/.test(target.pathname);
    return isTrackingPage || isSalonQueuePage ? target.href : fallback;
  } catch {
    return fallback;
  }
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = resolveCustomerLink(
    event.notification.data?.deepLink,
    event.notification.data || {},
  );

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          return client.navigate(targetUrl).then(() => client.focus()).catch(() => client.focus());
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

// Notification close intentionally does NOT cancel the booking or modify queue state.
self.addEventListener("notificationclose", () => {});
