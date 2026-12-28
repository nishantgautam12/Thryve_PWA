import { apiRequest } from "../../../lib/api/client";
import type { TrackingVisit } from "../../../types/api";

export type BookingLookupResponse = { visit: TrackingVisit | null };

export const bookingLookupApi = {
  /**
   * Pilot recovery without OTP: returns the number's active visit at this salon and expects the
   * backend to bind it to the current customer session, so later `my-queue` calls return it too.
   * The response carries no tracking token. This is the only place that knows the endpoint.
   */
  findActiveVisit: (slug: string, phone: string) =>
    apiRequest<BookingLookupResponse>(
      `/public/salons/${encodeURIComponent(slug)}/my-queue/lookup`,
      { method: "POST", body: JSON.stringify({ phone }) },
    ),
};
