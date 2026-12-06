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

## Unsupported or unconfirmed
No rating, hero image, close time, currency code, barber name assignment, or customer notification capability is exposed by the public endpoints inspected here unless the backend response/schema supplies it. The app therefore does not invent those values. Web Push/WhatsApp/SMS consent is not shown because delivery provider infrastructure was not confirmed in this workspace.
