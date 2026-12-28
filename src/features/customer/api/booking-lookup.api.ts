import { apiRequest } from "../../../lib/api/client";
import { isActiveVisitStatus, type TrackingVisit } from "../../../types/api";
import { saveTrackingToken } from "../../queue/api/tracking-reference";

type ActiveBookingResponse =
  | { visit: null }
  | { visit: TrackingVisit; trackingToken: string; trackingPath: string };

export const bookingLookupApi = {
  /**
   * Pilot recovery without OTP. The backend opens the number's active visit in this browser's
   * session and issues a token for it, which keeps realtime, push and sharing working here.
   * The token goes straight to storage and is not handed to the UI.
   */
  findActiveVisit: async (slug: string, phone: string): Promise<{ visit: TrackingVisit | null }> => {
    const result = await apiRequest<ActiveBookingResponse>(
      `/public/salons/${encodeURIComponent(slug)}/active-booking`,
      { method: "POST", body: JSON.stringify({ phone }) },
    );
    if (!result.visit || !isActiveVisitStatus(result.visit.status)) return { visit: null };
    if (result.trackingToken) saveTrackingToken(slug, result.trackingToken);
    return { visit: result.visit };
  },
};
