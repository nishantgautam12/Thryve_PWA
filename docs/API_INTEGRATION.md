# API Integration

Set `VITE_API_BASE_URL` to the confirmed external backend `/api/v1` prefix. Set `VITE_REALTIME_URL` to the backend origin for Socket.IO.

## Known existing backend contract
- `GET /public/salons/:slug`
- `GET /public/salons/:slug/services`
- `GET /public/salons/:slug/queue`
- `GET /public/salons/:slug/my-queue`
- `POST /public/salons/:slug/my-queue/recover` (legacy visits only)
- `POST /public/salons/:slug/visits`
- `POST /public/tracking/status`
- `POST /public/tracking/rejoin`

`GET /public/salons/:slug/my-queue` issues or refreshes a persistent, opaque, HttpOnly cookie backed by an expiring server-side session record, then returns the active visit owned by that session at the requested salon, or `visit: null`. The browser never receives a customer or visit database ID. Requests must include credentials, and phone numbers are not used as authorization credentials.

The customer app may call the recovery endpoint only when it has an existing tracking token for a visit created before session ownership was introduced. The backend atomically binds that active visit to the current session, only if it has no existing owner. New visits are recovered through the session cookie and do not depend on a locally saved token.

The join contract requires an Idempotency-Key header and accepts stable backend service IDs, customer name, phone, and optional notification consent. New visits are bound to the browser session while the existing salon-scoped customer guard still allows only one `WAITING`, `ASSIGNED`, or `IN_PROGRESS` visit per salon. Another join is rejected with HTTP 409 until that visit is `COMPLETED` or `SKIPPED`. The response contains the backend token number and an unguessable tracking token, not a public visit database ID.

An active-visit conflict returns HTTP 409 with code `ACTIVE_VISIT_EXISTS` and a salon-scoped `lookupPath` in `error.details`. The frontend requests that path using the same HttpOnly session cookie; it does not use customer phone data to authorize retrieval.

The customer app uses the session-owned My Queue endpoint as its source of truth after refresh or navigation. It may also store the tracking token per salon as a convenience for the shareable `/q/:trackingToken` route; recovery does not depend on that browser-stored token. Tracking endpoints expose only visit status, selected service names, queue position/ahead count, current backend wait estimate, salon timezone, and barber/service timing where available. They do not expose customer name or phone. Recalculate by polling every 30–60 seconds and when the page regains focus; estimates are derived from current waiting visits and barber workloads.

## Pilot: booking recovery by mobile number (no OTP)
The PWA calls `POST /public/salons/:slug/active-booking` with `{ phone }` (normalized `+91XXXXXXXXXX`), which returns `{ visit: null }` or `{ visit, trackingToken, trackingPath }` and links the visit to the current customer session. The tracking token is saved on the device and never displayed; it enables realtime, push and link sharing in the recovered browser. Joining without OTP requires `CUSTOMER_PHONE_VERIFICATION_REQUIRED=false` on the backend. The endpoint is defined only in `src/features/customer/api/booking-lookup.api.ts`. The OTP API and `MobileVerification` component are kept but unused in the pilot. The API never returns the customer's name, so My Queue shows it only on the device that made the booking.

## Unsupported or unconfirmed
No rating, hero image, close time, currency code, or barber name assignment is exposed by the public endpoints documented here unless the backend response/schema supplies it. The app therefore does not invent those values.

## Browser push integration
The customer PWA uses Firebase Messaging when the browser supports Push API/service workers and the public Firebase web configuration is present. The customer explicitly opts in from the details step; the browser permission prompt is requested only from that interaction. After queue join, the app obtains the current FCM token and posts it with the opaque visit tracking token. It rechecks the current token when the customer revisits My Queue, so refreshed tokens are synchronized. The existing app-shell worker imports the push and click handlers; foreground messages are displayed through the same worker. Notification tags are stable per visit to replace repeated queue updates rather than stacking them.

The backend exposes `POST` and `DELETE /public/tracking/push-token` with `{ trackingToken, fcmToken, platform: "web" }`. The opaque tracking token authorizes the target visit; the backend hashes it, resolves its salon/visit, and upserts or removes that visit's device token. A unique token index prevents duplicate rows. It also includes an FCM HTTP v1 sender and removes tokens FCM reports as invalid.

However, the backend sender is not connected to active delivery:
- `NotificationService` queues `VISIT_CREATED` and `VISIT_ASSIGNED` records for opted-in customers, but `QueueService` constructs it without a delivery provider. No caller for `dispatchPending` is present.
- `FcmService.sendLiveQueueUpdate` has no call site. The backend publishes `waiting:estimate`, `visit:assigned`, `service:started`, `service:completed`, and `visit:skipped` as live queue events, but those events are not all converted to FCM sends. In particular, no FCM send is wired for position/estimate updates, approaching turn, service start/completion, or skip.
- The backend's current tracking `trackingPath` is an API path (`/api/v1/public/tracking/status`), not a customer page. A push sender must provide a PWA route such as `/q/<trackingToken>` (or a salon-scoped My Queue route) to satisfy notification click navigation. The worker rejects API/off-site URLs rather than opening them.

Thus, PWA token registration and display are implemented, but real push delivery and guaranteed click-through to the correct visit remain blocked on backend delivery/event wiring and an app deep link. No backend files were changed.

Required PWA build-time Firebase values:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_VAPID_KEY` (Firebase project's Web Push certificate public key)

`VITE_FIREBASE_AUTH_DOMAIN` and `VITE_FIREBASE_STORAGE_BUCKET` are optional for Messaging and are included when provided. Firebase web-app configuration and the VAPID key are public client values; Firebase Admin credentials/private keys must remain backend-only. The backend's `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` must be configured server-side for FCM HTTP v1 delivery. Browser push requires HTTPS in production (localhost is accepted for development).
