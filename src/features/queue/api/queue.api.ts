import { ApiError, apiRequest } from "../../../lib/api/client";
import type { HistoryVisit, JoinQueueResponse, TrackingVisit } from "../../../types/api";
import { getTrackingToken, removeTrackingToken } from "./tracking-reference";

export type JoinQueueInput = {
  customerName: string;
  phone: string;
  serviceIds: string[];
  notes?: string;
  notificationConsent?: { webPush: boolean; whatsapp: boolean; sms: boolean };
};

export type MyQueueResponse = {
  visit: TrackingVisit | null;
  lastCompletedVisit?: TrackingVisit | null;
};

export const queueApi = {
  myQueue: async (slug: string): Promise<MyQueueResponse> => {
    const result = await apiRequest<MyQueueResponse>(
      `/public/salons/${encodeURIComponent(slug)}/my-queue`,
    );
    if (result.visit) return result;
    const token = getTrackingToken(slug);
    if (!token) return result;
    try {
      return await apiRequest<MyQueueResponse>(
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
  registerPushToken: (trackingToken: string, fcmToken: string) =>
    apiRequest<{ registered: boolean }>("/public/tracking/push-token", {
      method: "POST",
      body: JSON.stringify({ trackingToken, fcmToken, platform: "web" }),
    }),
  removePushToken: (trackingToken: string, fcmToken: string) =>
    apiRequest<{ removed: boolean }>("/public/tracking/push-token", {
      method: "DELETE",
      body: JSON.stringify({ trackingToken, fcmToken, platform: "web" }),
    }),
  submitReviewByToken: (token: string, rating: number, comment?: string) =>
    apiRequest<{ visit: TrackingVisit }>("/public/tracking/review", {
      method: "POST",
      body: JSON.stringify({ token, rating, ...(comment?.trim() ? { comment: comment.trim() } : {}) }),
    }),
  submitReviewForSession: (slug: string, visitId: string, rating: number, comment?: string) =>
    apiRequest<{ visit: TrackingVisit }>(
      `/public/salons/${encodeURIComponent(slug)}/visits/${encodeURIComponent(visitId)}/review`,
      {
        method: "POST",
        body: JSON.stringify({ rating, ...(comment?.trim() ? { comment: comment.trim() } : {}) }),
      },
    ),
  getAllHistory: () =>
    apiRequest<{ visits: HistoryVisit[] }>("/public/customer/history"),
  getSalonHistory: (slug: string) =>
    apiRequest<{ visits: HistoryVisit[] }>(`/public/salons/${encodeURIComponent(slug)}/history`),
};
