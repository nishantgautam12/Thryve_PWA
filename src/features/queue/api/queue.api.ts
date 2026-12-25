import { ApiError, apiRequest, hasCustomerSessionToken } from "../../../lib/api/client";
import type { HistoryVisit, JoinQueueResponse, TrackingVisit } from "../../../types/api";
import { getCandidateTrackingTokens, removeTrackingToken, saveTrackingToken } from "./tracking-reference";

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

function detectPlatformCategory(): "ios" | "android" | "other" {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function logRecoveryEvent(payload: {
  platform: string;
  hasSessionToken: boolean;
  hasDirectToken: boolean;
  candidateCount: number;
  status?: number;
  result: string;
  errorCode?: string;
}) {
  if (typeof console === "undefined") return;
  if (payload.result === "recovered" || payload.result === "session_hit") {
    console.info("[thryve:recovery]", payload);
  } else {
    console.warn("[thryve:recovery]", payload);
  }
}

export const queueApi = {
  myQueue: async (slug: string): Promise<MyQueueResponse> => {
    const platform = detectPlatformCategory();
    const hadSessionToken = hasCustomerSessionToken();
    const result = await apiRequest<MyQueueResponse>(
      `/public/salons/${encodeURIComponent(slug)}/my-queue`,
    );
    if (result.visit) {
      logRecoveryEvent({
        platform,
        hasSessionToken: hadSessionToken,
        hasDirectToken: false,
        candidateCount: 0,
        status: 200,
        result: "session_hit",
      });
      return result;
    }

    const candidates = getCandidateTrackingTokens(slug);
    const hasDirectToken = candidates.some((c) => c.direct);
    if (candidates.length === 0) {
      logRecoveryEvent({
        platform,
        hasSessionToken: hadSessionToken,
        hasDirectToken: false,
        candidateCount: 0,
        status: 200,
        result: "no_stored_token",
      });
      return result;
    }

    for (const candidate of candidates) {
      try {
        const recovered = await apiRequest<MyQueueResponse>(
          `/public/salons/${encodeURIComponent(slug)}/my-queue/recover`,
          { method: "POST", body: JSON.stringify({ token: candidate.token }) },
        );
        if (recovered.visit) {
          // Ensure future lookups find this token directly under the current slug/QR key.
          saveTrackingToken(slug, candidate.token);
          logRecoveryEvent({
            platform,
            hasSessionToken: hadSessionToken,
            hasDirectToken,
            candidateCount: candidates.length,
            status: 200,
            result: "recovered",
          });
          return recovered;
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          // Only remove the direct slug key when the backend confirms it is expired/invalid.
          if (candidate.direct) {
            removeTrackingToken(slug, candidate.token);
          }
          continue;
        }
        logRecoveryEvent({
          platform,
          hasSessionToken: hadSessionToken,
          hasDirectToken,
          candidateCount: candidates.length,
          ...(error instanceof ApiError ? { status: error.status, errorCode: error.code } : {}),
          result: "recovery_error",
        });
        throw error;
      }
    }

    logRecoveryEvent({
      platform,
      hasSessionToken: hadSessionToken,
      hasDirectToken,
      candidateCount: candidates.length,
      status: 404,
      result: "tokens_not_active_for_salon",
    });
    return result;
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
    apiRequest<{ registered: boolean; confirmationSent?: boolean }>("/public/tracking/push-token", {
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
