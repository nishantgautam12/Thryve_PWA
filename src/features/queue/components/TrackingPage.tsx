import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { io } from "socket.io-client";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { ApiError, API_BASE_URL } from "../../../lib/api/client";
import type { TrackingVisit } from "../../../types/api";
import { queueApi } from "../api/queue.api";
import { getTrackingToken, saveTrackingToken } from "../api/tracking-reference";

function formatTime(value: string, timeZone?: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
}

function stageClass(step: "joined" | "waiting" | "called" | "service" | "completed", status: TrackingVisit["status"]) {
  const stages = ["joined", "waiting", "called", "service", "completed"] as const;
  const currentStage = {
    WAITING: 1,
    ASSIGNED: 2,
    IN_PROGRESS: 3,
    COMPLETED: 5,
    SKIPPED: -1,
  }[status];
  const stageIndex = stages.indexOf(step);
  if (status === "SKIPPED") return stageIndex < 2 ? "complete" : "";
  if (stageIndex < currentStage) return "complete";
  return stageIndex === currentStage ? "current" : "";
}

export function TrackingPage() {
  const { trackingToken = "", salonSlug = "" } = useParams();
  const isMyQueueRoute = Boolean(salonSlug);
  const navigate = useNavigate();
  const [visit, setVisit] = useState<TrackingVisit | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [trackingSaveWarning, setTrackingSaveWarning] = useState("");
  const [queueNotFound, setQueueNotFound] = useState(false);
  const [shareMessage, setShareMessage] = useState("");

  useEffect(() => {
    let active = true;
    setRefreshing(true);
    const request = isMyQueueRoute
      ? queueApi.myQueue(salonSlug).then(({ visit: currentVisit }) => {
        if (active) setQueueNotFound(!currentVisit);
        return currentVisit ? { visit: currentVisit } : null;
      })
      : queueApi.track(trackingToken).then((result) => {
        if (active) setQueueNotFound(false);
        return result;
      });
    request
      .then((result) => {
        if (!active || !result) return;
        const { visit: currentVisit } = result;
        setVisit(currentVisit);
        if (!isMyQueueRoute && currentVisit.salon?.slug && !saveTrackingToken(currentVisit.salon.slug, trackingToken)) {
          setTrackingSaveWarning("This browser could not save your tracking link.");
        } else {
          setTrackingSaveWarning("");
        }
        setError(null);
      })
      .catch((caught) => {
        if (active) {
          setQueueNotFound(false);
          setError(caught instanceof ApiError
            ? caught
            : new ApiError("REQUEST_FAILED", "Unable to load queue status.", 0));
        }
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => { active = false; };
  }, [trackingToken, salonSlug, isMyQueueRoute, refresh]);

  useEffect(() => {
    const socketTrackingToken = trackingToken || (salonSlug ? getTrackingToken(salonSlug) ?? "" : "");
    if (!socketTrackingToken) return;
    const configuredRealtimeUrl = import.meta.env.VITE_REALTIME_URL as string | undefined;
    const realtimeOrigin = configuredRealtimeUrl
      ? new URL(configuredRealtimeUrl, window.location.origin).origin
      : API_BASE_URL
        ? new URL(API_BASE_URL, window.location.origin).origin
        : window.location.origin;
    const socket = io(realtimeOrigin, { auth: { trackingToken: socketTrackingToken }, transports: ["websocket", "polling"] });
    const refreshStatus = () => setRefresh((value) => value + 1);
    socket.on("waiting:estimate", refreshStatus);
    socket.on("visit:assigned", refreshStatus);
    socket.on("service:started", refreshStatus);
    socket.on("service:completed", refreshStatus);
    socket.on("visit:skipped", refreshStatus);
    return () => { socket.disconnect(); };
  }, [trackingToken, salonSlug]);

  useEffect(() => {
    const refreshStatus = () => {
      if (document.visibilityState === "visible") setRefresh((value) => value + 1);
    };
    const interval = window.setInterval(refreshStatus, 30_000);
    window.addEventListener("focus", refreshStatus);
    document.addEventListener("visibilitychange", refreshStatus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshStatus);
      document.removeEventListener("visibilitychange", refreshStatus);
    };
  }, []);

  if (loading) {
    return (
      <main className="feedback-page">
        <div className="feedback-card">
          <div className="loader" aria-label="Loading queue status" />
          <h1>Loading your queue</h1>
          <p>Getting the latest update from the salon…</p>
        </div>
      </main>
    );
  }
  if (queueNotFound && isMyQueueRoute) {
    return (
      <main className="screen tracking-screen">
        <div className="phone-shell tracking-shell">
          <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="My Queue" />
          <section className="tracking-body queue-empty-state">
            <p className="eyebrow">MY QUEUE</p>
            <h1>No active booking</h1>
            <p>You don’t have an active queue entry at this salon. Browse the services to book your turn.</p>
            <button className="primary-button" type="button" onClick={() => navigate(`/s/${salonSlug}/services`)}>
              Browse services <span aria-hidden="true">→</span>
            </button>
            <button className="text-button" type="button" onClick={() => navigate(`/s/${salonSlug}`)}>Back to Salon</button>
          </section>
        </div>
      </main>
    );
  }
  if (error?.status === 404 || (!visit && error)) {
    const invalid = !isMyQueueRoute && error?.status === 404;
    const missingSalon = isMyQueueRoute && error?.status === 404;
    return (
      <FeedbackState
        title={invalid ? "Tracking link is no longer active" : missingSalon ? "Salon not found" : "Couldn’t load your queue"}
        message={invalid
          ? "This tracking link is invalid or has been replaced. Contact the salon if you need help."
          : error?.message ?? "Unable to load your queue."}
        retry={() => setRefresh((value) => value + 1)}
      />
    );
  }
  if (!visit) return null;

  const statusLabel = {
    WAITING: "Waiting",
    ASSIGNED: "Called",
    IN_PROGRESS: "In service",
    COMPLETED: "Completed",
    SKIPPED: "No show",
  }[visit.status];
  const activeWait = visit.status === "WAITING" || visit.status === "ASSIGNED";
  const wait = visit.estimatedWait;
  const timeZone = visit.salon?.timezone;
  const joinedAt = formatTime(visit.joinedAt, timeZone);
  const serviceStartedAt = visit.serviceStartedAt
    ? formatTime(visit.serviceStartedAt, timeZone)
    : null;
  const expectedCompletionAt = visit.expectedCompletionAt
    ? formatTime(visit.expectedCompletionAt, timeZone)
    : null;
  const lastUpdatedAt = formatTime(visit.lastUpdatedAt, timeZone);
  const remainingServiceMinutes = visit.expectedCompletionAt
    ? Math.max(0, Math.ceil((new Date(visit.expectedCompletionAt).getTime() - Date.now()) / 60_000))
    : null;
  const steps = [
    { key: "joined" as const, label: "Joined" },
    { key: "waiting" as const, label: "Waiting" },
    { key: "called" as const, label: "Called" },
    { key: "service" as const, label: "In Service" },
    { key: "completed" as const, label: "Completed" },
  ];
  const shareToken = trackingToken || (salonSlug ? getTrackingToken(salonSlug) : null);
  const trackingUrl = shareToken
    ? new URL(`/q/${encodeURIComponent(shareToken)}`, window.location.origin).toString()
    : "";

  async function shareTrackingLink() {
    setShareMessage("");
    if (!trackingUrl) {
      setShareMessage("A shareable tracking link is unavailable on this device.");
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: "Track my Thryve queue", url: trackingUrl });
        setShareMessage("Tracking link shared.");
        return;
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
      }
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(trackingUrl);
      } else {
        const field = document.createElement("textarea");
        field.value = trackingUrl;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Copy is not available in this browser.");
      }
      setShareMessage("Tracking link copied.");
    } catch {
      setShareMessage("Couldn’t share the tracking link. Please try again.");
    }
  }

  return (
    <main className="screen tracking-screen">
      <div className="phone-shell tracking-shell">
        <AppHeader
          backTo={visit.salon ? `/s/${visit.salon.slug}` : undefined}
          salonSlug={visit.salon?.slug ?? salonSlug}
          title="My Queue"
        />
        <section className="queue-overview">
          <div className="tracking-salon">
            {visit.salon?.logoUrl ? <img src={visit.salon.logoUrl} alt="" /> : <span className="salon-monogram" aria-hidden="true">{(visit.salon?.name ?? "T").trim().charAt(0).toUpperCase()}</span>}
            <div>
              <p>YOUR SALON</p>
              <strong>{visit.salon?.name ?? "Thryve Salon"}</strong>
            </div>
          </div>
          <div className="queue-overview-details">
            <div>
              <span className="tracking-status status-indicator">
                <i aria-hidden="true" />
                {statusLabel}
              </span>
              <p>Queue token</p>
              <h1>#{String(visit.tokenNumber).padStart(3, "0")}</h1>
            </div>
            {visit.assignedBarber ? <p className="queue-overview-barber">With {visit.assignedBarber.name || "your barber"}</p> : null}
          </div>
        </section>

        <div className="tracking-body">
          <div className="tracking-stats">
            <div>
              <p>Current position</p>
              <strong>
                {visit.queuePosition ?? "—"}
              </strong>
              {visit.customersAhead !== null ? (
                <small>{visit.customersAhead} {visit.customersAhead === 1 ? "customer" : "customers"} ahead</small>
              ) : null}
            </div>
            <div>
              <p>{activeWait ? "Estimated wait" : "Queue status"}</p>
              <strong>
                {activeWait && !visit.waitEstimateAvailable
                  ? "Unavailable"
                  : activeWait
                  ? wait.minMinutes === wait.maxMinutes
                    ? `${wait.minMinutes} mins`
                    : `${wait.minMinutes}–${wait.maxMinutes} mins`
                  : statusLabel}
              </strong>
            </div>
          </div>

          <div className="timeline" aria-label="Queue progress">
            {steps.map((step, index) => {
              const stage = stageClass(step.key, visit.status);
              return (
                <div className={stage} key={step.key}>
                  <span>{stage === "complete" ? "✓" : index + 1}</span>
                  <strong>{step.label}</strong>
                </div>
              );
            })}
          </div>

          {visit.status === "SKIPPED" ? (
            <div className="queue-alert skipped-alert" role="status">
              This visit was marked as a no-show. Contact the salon if you need help.
            </div>
          ) : visit.status === "COMPLETED" ? (
            <div className="queue-alert completed-alert" role="status">Your visit is complete. Thank you for choosing {visit.salon?.name ?? "this salon"}.</div>
          ) : visit.status === "IN_PROGRESS" ? (
            <div className="queue-alert" role="status">Your service has started.</div>
          ) : (
            <div className="queue-alert" role="status">
              {refreshing ? "Refreshing your queue status…" : "Queue updates appear here automatically."}
            </div>
          )}

          {error && visit ? <p className="stale-status-note" role="status">{error.message} Showing the last available update.</p> : null}
          {trackingSaveWarning ? <p className="tracking-update-note" role="status">{trackingSaveWarning}</p> : null}
          <button className="secondary-button refresh-button" type="button" onClick={() => setRefresh((value) => value + 1)} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh Status"}
          </button>
          <button className="secondary-button" type="button" onClick={() => void shareTrackingLink()}>
            ↗ Share Tracking Link
          </button>
          {shareMessage ? <p className="share-feedback" role="status">{shareMessage}</p> : null}
          {visit.assignedBarber ? (
            <section className="tracking-barber">
              {visit.assignedBarber.profileImageUrl
                ? <img src={visit.assignedBarber.profileImageUrl} alt="" />
                : <span aria-hidden="true">{visit.assignedBarber.name?.trim().charAt(0) || "B"}</span>}
              <div><small>YOUR BARBER</small><strong>{visit.assignedBarber.name || "Assigned barber"}</strong></div>
            </section>
          ) : null}
          {visit.services.length ? (
            <section className="tracking-services">
              <h2>Your services</h2>
              <p>{visit.services.join(" · ")}</p>
            </section>
          ) : null}
          {serviceStartedAt || expectedCompletionAt ? (
            <section className="tracking-services" aria-label="Service timing">
              <h2>Service timing</h2>
              {serviceStartedAt ? <p>Started at {serviceStartedAt}</p> : null}
              {expectedCompletionAt ? <p>Expected completion {expectedCompletionAt}</p> : null}
              {visit.status === "IN_PROGRESS" && remainingServiceMinutes !== null ? (
                <p>{remainingServiceMinutes > 0
                  ? `About ${remainingServiceMinutes} minutes remaining`
                  : "Expected completion time has passed; your service is still in progress."}</p>
              ) : null}
            </section>
          ) : null}
          {joinedAt ? <p className="joined-time">Joined {joinedAt}</p> : null}
          {lastUpdatedAt ? <p className="joined-time">Last updated {lastUpdatedAt}</p> : null}
          <div className="notification-note">
            <p>Queue details refresh automatically. Reopen My Queue from the salon page any time.</p>
          </div>
          {visit.salon ? <button className="text-button" type="button" onClick={() => navigate(`/s/${visit.salon?.slug}`)}>Back to Salon</button> : null}
        </div>
      </div>
    </main>
  );
}
