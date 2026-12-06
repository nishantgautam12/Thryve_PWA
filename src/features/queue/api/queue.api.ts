import { ApiError, apiRequest } from "../../../lib/api/client";
import type { JoinQueueResponse, TrackingVisit } from "../../../types/api";
import { getTrackingToken, removeTrackingToken } from "./tracking-reference";

export type JoinQueueInput = {
  customerName: string;
  phone: string;
  serviceIds: string[];
  notes?: string;
  notificationConsent?: { webPush: boolean; whatsapp: boolean; sms: boolean };
};

export const queueApi = {
  myQueue: async (slug: string) => {
    const result = await apiRequest<{ visit: TrackingVisit | null }>(
      `/public/salons/${encodeURIComponent(slug)}/my-queue`,
    );
    if (result.visit) return result;
    const token = getTrackingToken(slug);
    if (!token) return result;
    try {
      return await apiRequest<{ visit: TrackingVisit }>(
        `/public/salons/${encodeURIComponent(slug)}/my-queue/recover`,
        { method: "POST", body: JSON.stringify({ token }) },
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        removeTrackingToken(slug, token);
        return result;
      }
      throw error;
    }
  },
  join: (slug: string, input: JoinQueueInput, idempotencyKey: string) =>
    apiRequest<JoinQueueResponse>(`/public/salons/${encodeURIComponent(slug)}/visits`, {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(input),
    }),
  track: (token: string) =>
    apiRequest<{ visit: TrackingVisit }>("/public/tracking/status", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),
};
