import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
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

function stageClass(step: "joined" | "waiting" | "service", status: TrackingVisit["status"]) {
  const stages = ["joined", "waiting", "service"] as const;
  const currentStage = {
    WAITING: 1,
    ASSIGNED: 2,
    IN_PROGRESS: 2,
    COMPLETED: 3,
    SKIPPED: -1,
  }[status];
  const stageIndex = stages.indexOf(step);
  if (status === "SKIPPED") return stageIndex < 2 ? "complete" : "";
  if (stageIndex < currentStage) return "complete";
  return stageIndex === currentStage ? "current" : "";
}

const QUEUE_HERO_IMAGE = "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1400&q=80";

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
            <motion.p className="eyebrow" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>MY QUEUE</motion.p>
            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>No active booking</motion.h1>
            <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>You don't have an active queue entry at this salon. Browse the services to book your turn.</motion.p>
            <motion.button className="primary-button full-width" type="button" onClick={() => navigate(`/s/${salonSlug}/services`)} whileHover={{ boxShadow: "0 8px 24px rgba(90,125,110,0.3)" }} whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              Browse services <span aria-hidden="true">→</span>
            </motion.button>
            <motion.button className="text-button full-width" type="button" onClick={() => navigate(`/s/${salonSlug}`)} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>Back to Salon</motion.button>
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
        title={invalid ? "Tracking link is no longer active" : missingSalon ? "Salon not found" : "Couldn't load your queue"}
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
  const serviceStartedAt = visit.serviceStartedAt
    ? formatTime(visit.serviceStartedAt, timeZone)
    : null;
  const expectedCompletionAt = visit.expectedCompletionAt
    ? formatTime(visit.expectedCompletionAt, timeZone)
    : null;
  const remainingServiceMinutes = visit.expectedCompletionAt
    ? Math.max(0, Math.ceil((new Date(visit.expectedCompletionAt).getTime() - Date.now()) / 60_000))
    : null;
  const steps = [
    { key: "joined" as const, label: "Joined", icon: "✓" },
    { key: "waiting" as const, label: "In Queue", icon: "⌁" },
    { key: "service" as const, label: "Service", icon: "✂" },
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
      setShareMessage("Couldn't share the tracking link. Please try again.");
    }
  }

  return (
    <main className="screen tracking-screen">
      <div className="phone-shell tracking-shell">
        <AppHeader
          backTo={visit.salon ? `/s/${visit.salon.slug}` : undefined}
          salonSlug={visit.salon?.slug ?? salonSlug}
        />
        <motion.section
          className="queue-overview"
          style={{
            backgroundImage: `linear-gradient(180deg, rgba(44,44,46,0.12) 5%, rgba(44,44,46,0.88) 100%), url("${QUEUE_HERO_IMAGE}")`,
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
        >
          <motion.div className="tracking-salon" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            {visit.salon?.logoUrl ? <img src={visit.salon.logoUrl} alt="" loading="lazy" /> : <span className="salon-monogram" aria-hidden="true">{(visit.salon?.name ?? "T").trim().charAt(0).toUpperCase()}</span>}
            <div>
              <p>YOUR SALON</p>
              <strong>{visit.salon?.name ?? "Thryve Salon"}</strong>
            </div>
          </motion.div>
          <motion.div className="queue-overview-details" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <div>
              <span className="tracking-status status-indicator">
                <motion.i
                  initial={{ scale: 0 }}
                  animate={{ scale: visit.status === "WAITING" || visit.status === "ASSIGNED" ? 1 : 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                  style={{ animation: visit.status === "WAITING" || visit.status === "ASSIGNED" ? "pulse 1.5s ease-in-out infinite" : "none" }}
                />
                {statusLabel}
              </span>
              <p>Queue token</p>
              <motion.h1 initial={{ scale: 0.8 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 15 }}>#T-{String(visit.tokenNumber).padStart(3, "0")}</motion.h1>
            </div>
            {visit.assignedBarber ? <motion.p className="queue-overview-barber" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>With {visit.assignedBarber.name || "your barber"}</motion.p> : null}
          </motion.div>
        </motion.section>

        <motion.div className="tracking-body" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.1 }}>
          <motion.div className="tracking-stats" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <div>
              <p>Current position</p>
              <AnimatePresence mode="wait">
                <motion.strong
                  key={visit.queuePosition ?? "unavailable"}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {visit.queuePosition ?? "—"}
                </motion.strong>
              </AnimatePresence>
              {visit.customersAhead !== null ? (
                <motion.small initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                  {visit.customersAhead} {visit.customersAhead === 1 ? "customer" : "customers"} ahead
                </motion.small>
              ) : null}
            </div>
            <div>
              <p>{activeWait ? "Estimated wait" : "Queue status"}</p>
              <AnimatePresence mode="wait">
                <motion.strong
                  key={activeWait ? `${wait.minMinutes}-${wait.maxMinutes}` : statusLabel}
                  initial={{ y: 20, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -20, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {activeWait && !visit.waitEstimateAvailable
                    ? "Unavailable"
                    : activeWait
                    ? wait.minMinutes === wait.maxMinutes
                      ? `${wait.minMinutes} mins`
                      : `${wait.minMinutes}–${wait.maxMinutes} mins`
                    : statusLabel}
                </motion.strong>
              </AnimatePresence>
            </div>
          </motion.div>

          <motion.div className="timeline" aria-label="Queue progress" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            {steps.map((step, index) => {
              const stage = stageClass(step.key, visit.status);
              return (
                <motion.div
                  className={stage}
                  key={step.key}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.05 * index }}
                >
                  <span>{stage === "complete" ? step.icon : index + 1}</span>
                  <strong>{step.label}</strong>
                </motion.div>
              );
            })}
          </motion.div>

          {visit.assignedBarber ? (
            <motion.section className="tracking-barber" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
              {visit.assignedBarber.profileImageUrl
                ? <img src={visit.assignedBarber.profileImageUrl} alt="" loading="lazy" />
                : <span aria-hidden="true">{visit.assignedBarber.name?.trim().charAt(0) || "B"}</span>}
              <div><small>ASSIGNED BARBER</small><strong>{visit.assignedBarber.name || "Assigned barber"}</strong></div>
              <span className="tracking-barber-arrow" aria-hidden="true">›</span>
            </motion.section>
          ) : null}
          {visit.services.length ? (
            <motion.section className="tracking-services" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              <h2>Your services</h2>
              <p>{visit.services.join(" · ")}</p>
            </motion.section>
          ) : null}

          {visit.status === "SKIPPED" ? (
            <motion.div className="queue-alert skipped-alert" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              This visit was marked as a no-show. Contact the salon if you need help.
            </motion.div>
          ) : visit.status === "COMPLETED" ? (
            <motion.div className="queue-alert completed-alert" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              Your visit is complete. Thank you for choosing {visit.salon?.name ?? "this salon"}.
            </motion.div>
          ) : visit.status === "IN_PROGRESS" ? (
            <motion.div className="queue-alert" role="status" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              Your service has started.
            </motion.div>
          ) : null}
          {error && visit ? <motion.p className="stale-status-note" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{error.message} Showing the last available update.</motion.p> : null}
          {trackingSaveWarning ? <motion.p className="tracking-update-note" role="status" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{trackingSaveWarning}</motion.p> : null}
          {serviceStartedAt || expectedCompletionAt ? (
            <motion.section className="tracking-services" aria-label="Service timing" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
              <h2>Service timing</h2>
              {serviceStartedAt ? <p>Started at {serviceStartedAt}</p> : null}
              {expectedCompletionAt ? <p>Expected completion {expectedCompletionAt}</p> : null}
              {visit.status === "IN_PROGRESS" && remainingServiceMinutes !== null ? (
                <p>{remainingServiceMinutes > 0
                  ? `About ${remainingServiceMinutes} minutes remaining`
                  : "Expected completion time has passed; your service is still in progress."}</p>
              ) : null}
            </motion.section>
          ) : null}
          <motion.div className="notification-note" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
            <p>Queue details refresh automatically. Reopen My Queue from the salon page any time.</p>
          </motion.div>
          <motion.div className="tracking-action-dock" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
            <motion.button className="secondary-button refresh-button" type="button" onClick={() => setRefresh((value) => value + 1)} disabled={refreshing} whileTap={{ scale: 0.98 }}>
              {refreshing ? "Refreshing…" : "Refresh Status"}
            </motion.button>
            <motion.button className="secondary-button" type="button" onClick={() => void shareTrackingLink()} whileTap={{ scale: 0.98 }}>
              ↗ Share Tracking Link
            </motion.button>
          </motion.div>
          {shareMessage ? <motion.p className="share-feedback" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{shareMessage}</motion.p> : null}
          {visit.salon ? <motion.button className="text-button full-width" type="button" onClick={() => navigate(`/s/${visit.salon?.slug}`)} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>Back to Salon</motion.button> : null}
        </motion.div>
      </div>
    </main>
  );
}