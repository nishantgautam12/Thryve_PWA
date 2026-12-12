import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { io } from "socket.io-client";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { KineticLoader, SilkBackdrop } from "../../../components/motion/QueueAnimations";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  HomeIcon,
  InfoCircleIcon,
  RefreshIcon,
  ScissorsIcon,
  ShareIcon,
  TicketIcon,
  UsersIcon,
} from "../../../components/icons/Icons";
import { ApiError, API_BASE_URL } from "../../../lib/api/client";
import type { TrackingVisit } from "../../../types/api";
import { queueApi } from "../api/queue.api";
import { getTrackingToken, saveTrackingToken } from "../api/tracking-reference";
import { SALON_HERO_IMAGE, getInitials } from "../../../lib/media/salonMedia";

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

function getProgressPercent(status: TrackingVisit["status"]): number {
  switch (status) {
    case "WAITING":
      return 50;
    case "ASSIGNED":
    case "IN_PROGRESS":
    case "COMPLETED":
      return 100;
    case "SKIPPED":
      return 50;
  }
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
  const [heroImageFailed, setHeroImageFailed] = useState(false);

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
        if (
          !isMyQueueRoute &&
          currentVisit.salon?.slug &&
          !saveTrackingToken(currentVisit.salon.slug, trackingToken)
        ) {
          setTrackingSaveWarning("This browser could not save your tracking link.");
        } else {
          setTrackingSaveWarning("");
        }
        setError(null);
      })
      .catch((caught) => {
        if (active) {
          setQueueNotFound(false);
          setError(
            caught instanceof ApiError
              ? caught
              : new ApiError("REQUEST_FAILED", "Unable to load queue status.", 0),
          );
        }
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [trackingToken, salonSlug, isMyQueueRoute, refresh]);

  useEffect(() => {
    const socketTrackingToken =
      trackingToken || (salonSlug ? (getTrackingToken(salonSlug) ?? "") : "");
    if (!socketTrackingToken) return;
    const configuredRealtimeUrl = import.meta.env.VITE_REALTIME_URL as string | undefined;
    const realtimeOrigin = configuredRealtimeUrl
      ? new URL(configuredRealtimeUrl, window.location.origin).origin
      : API_BASE_URL
        ? new URL(API_BASE_URL, window.location.origin).origin
        : window.location.origin;
    const socket = io(realtimeOrigin, {
      auth: { trackingToken: socketTrackingToken },
      transports: ["websocket", "polling"],
    });
    const refreshStatus = () => setRefresh((value) => value + 1);
    socket.on("waiting:estimate", refreshStatus);
    socket.on("visit:assigned", refreshStatus);
    socket.on("service:started", refreshStatus);
    socket.on("service:completed", refreshStatus);
    socket.on("visit:skipped", refreshStatus);
    return () => {
      socket.disconnect();
    };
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
      <KineticLoader
        title="Loading your queue"
        subtitle="Getting the latest live position from the salon…"
        ariaLabel="Loading queue status"
      />
    );
  }

  if (queueNotFound && isMyQueueRoute) {
    return (
      <main className="screen tracking-screen">
        <div className="phone-shell tracking-shell lavender-aura-bg">
          <SilkBackdrop />
          <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} />
          <section className="queue-empty-wrap">
            <div className="queue-empty-state">
              <span className="empty-state-badge" aria-hidden="true">
                <TicketIcon size={24} />
              </span>
              <p className="eyebrow">MY QUEUE</p>
              <h1>No active booking</h1>
              <p>
                You don't have an active queue entry at this salon. Browse the services to book your
                turn.
              </p>
              <button
                className="primary-button full-width"
                type="button"
                onClick={() => navigate(`/s/${salonSlug}/services`)}
              >
                <span>Browse services</span>
                <ArrowRightIcon size={17} />
              </button>
              <button
                className="text-button full-width"
                type="button"
                onClick={() => navigate(`/s/${salonSlug}`)}
              >
                <HomeIcon size={15} />
                <span>Back to Salon</span>
              </button>
            </div>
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
        title={
          invalid
            ? "Tracking link is no longer active"
            : missingSalon
              ? "Salon not found"
              : "Couldn't load your queue"
        }
        message={
          invalid
            ? "This tracking link is invalid or has been replaced. Contact the salon if you need help."
            : (error?.message ?? "Unable to load your queue.")
        }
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
  const isLive =
    visit.status === "WAITING" || visit.status === "ASSIGNED" || visit.status === "IN_PROGRESS";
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
    { key: "joined" as const, label: "Joined" },
    { key: "waiting" as const, label: "In Queue" },
    { key: "service" as const, label: "Service" },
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
        {/* Dark Blurred Glass Hero Header matching Screenshot #5 */}
        <section className={`queue-overview ${heroImageFailed ? "is-fallback" : ""}`}>
          {!heroImageFailed ? (
            <img
              src={SALON_HERO_IMAGE}
              alt=""
              className="queue-overview-photo"
              onError={() => setHeroImageFailed(true)}
            />
          ) : null}
          <div className="queue-overview-scrim" aria-hidden="true" />

          <AppHeader
            variant="overlay"
            backTo={visit.salon ? `/s/${visit.salon.slug}` : undefined}
            salonSlug={visit.salon?.slug ?? salonSlug}
          />

          <div className="queue-overview-inner">
            <div className="queue-overview-top">
              <div className="tracking-salon">
                {visit.salon?.logoUrl ? (
                  <img src={visit.salon.logoUrl} alt="" loading="lazy" />
                ) : (
                  <span className="salon-monogram" aria-hidden="true">
                    {getInitials(visit.salon?.name, "T")}
                  </span>
                )}
                <div>
                  <p>YOUR SALON</p>
                  <strong>{visit.salon?.name ?? "Thryve Salon"}</strong>
                </div>
              </div>

              <span className={`status-indicator status-${visit.status.toLowerCase()}`}>
                {isLive ? <i className="live-pulse-dot" aria-hidden="true" /> : null}
                {statusLabel}
              </span>
            </div>

            <motion.div
              className="queue-overview-details"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
            >
              <div>
                <motion.h1
                  initial={{ scale: 0.85, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 220, damping: 18 }}
                >
                  #T-{String(visit.tokenNumber).padStart(3, "0")}
                </motion.h1>
              </div>
              {visit.assignedBarber ? (
                <p className="queue-overview-barber">
                  With {visit.assignedBarber.name || "your barber"}
                </p>
              ) : null}
            </motion.div>

            {/* Glassmorphic Stats Tray inside Dark Hero */}
            <div className="tracking-stats">
              <div className="tracking-stat-cell">
                <span className="tracking-stat-icon" aria-hidden="true">
                  <UsersIcon size={18} />
                </span>
                <p>Current position</p>
                <AnimatePresence mode="wait">
                  <motion.strong
                    key={visit.queuePosition ?? "unavailable"}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.22 }}
                  >
                    {visit.queuePosition ?? "—"}
                  </motion.strong>
                </AnimatePresence>
                {visit.customersAhead !== null ? (
                  <small>
                    {visit.customersAhead}{" "}
                    {visit.customersAhead === 1 ? "customer" : "customers"} ahead
                  </small>
                ) : null}
              </div>

              <div className="tracking-stat-cell">
                <span className="tracking-stat-icon" aria-hidden="true">
                  <ClockIcon size={18} />
                </span>
                <p>{activeWait ? "Estimated wait" : "Queue status"}</p>
                <AnimatePresence mode="wait">
                  <motion.strong
                    key={
                      activeWait
                        ? `${wait.minMinutes}-${wait.maxMinutes}-${visit.waitEstimateAvailable}`
                        : statusLabel
                    }
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.22 }}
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
            </div>
          </div>
        </section>

        {/* Overlapping White Sheet Body */}
        <div className="tracking-body">
          {/* Visit Progress Stepper */}
          <div className="timeline" aria-label="Queue progress">
            <div className="timeline-track" aria-hidden="true">
              <div
                className={`timeline-track-fill ${isLive ? "is-live" : ""}`}
                style={{ width: `${getProgressPercent(visit.status)}%` }}
              />
            </div>
            {steps.map((step, index) => {
              const stage = stageClass(step.key, visit.status);
              return (
                <div className={`timeline-step ${stage}`} key={step.key}>
                  <span className="timeline-node" aria-hidden="true">
                    {stage === "complete" ? (
                      <CheckIcon size={14} />
                    ) : step.key === "service" && stage === "current" ? (
                      <ScissorsIcon size={13} />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <strong>{step.label}</strong>
                </div>
              );
            })}
          </div>

          {visit.status === "SKIPPED" ? (
            <div className="queue-alert-banner skipped-alert" role="status">
              This visit was marked as a no-show. Contact the salon if you need help.
            </div>
          ) : visit.status === "COMPLETED" ? (
            <div className="queue-alert-banner completed-alert" role="status">
              Your visit is complete. Thank you for choosing {visit.salon?.name ?? "this salon"}.
            </div>
          ) : visit.status === "IN_PROGRESS" ? (
            <div className="queue-alert-banner in-progress-alert" role="status">
              Your service has started.
            </div>
          ) : null}

          {error && visit ? (
            <p className="stale-status-note" role="status">
              {error.message} Showing the last available update.
            </p>
          ) : null}

          {trackingSaveWarning ? (
            <p className="tracking-update-note" role="status">
              {trackingSaveWarning}
            </p>
          ) : null}

          {/* Assigned Barber Card matching Screenshot #5 */}
          {visit.assignedBarber ? (
            <section className="tracking-barber" aria-label="Assigned barber">
              {visit.assignedBarber.profileImageUrl ? (
                <img src={visit.assignedBarber.profileImageUrl} alt="" loading="lazy" />
              ) : (
                <span className="tracking-barber-avatar" aria-hidden="true">
                  {getInitials(visit.assignedBarber.name, "B")}
                </span>
              )}
              <div className="tracking-barber-copy">
                <small>ASSIGNED BARBER</small>
                <strong>{visit.assignedBarber.name || "Assigned barber"}</strong>
              </div>
              <span className="tracking-barber-arrow" aria-hidden="true">
                <ChevronRightIcon size={18} />
              </span>
            </section>
          ) : null}

          {/* Services & Timing Card */}
          {visit.services.length > 0 || serviceStartedAt || expectedCompletionAt ? (
            <section className="tracking-detail-card">
              {visit.services.length > 0 ? (
                <div className="tracking-detail-block">
                  <h2>Your services</h2>
                  <p>{visit.services.join(" · ")}</p>
                </div>
              ) : null}

              {serviceStartedAt || expectedCompletionAt ? (
                <div className="tracking-detail-block" aria-label="Service timing">
                  <h2>Service timing</h2>
                  <div className="timing-rows">
                    {serviceStartedAt ? (
                      <p>
                        <ClockIcon size={13} />
                        <span>Started at {serviceStartedAt}</span>
                      </p>
                    ) : null}
                    {expectedCompletionAt ? (
                      <p>
                        <ClockIcon size={13} />
                        <span>Expected completion {expectedCompletionAt}</span>
                      </p>
                    ) : null}
                    {visit.status === "IN_PROGRESS" && remainingServiceMinutes !== null ? (
                      <p className="remaining-note">
                        {remainingServiceMinutes > 0
                          ? `About ${remainingServiceMinutes} minutes remaining`
                          : "Expected completion time has passed; your service is still in progress."}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          <div className="notification-note">
            <InfoCircleIcon size={16} />
            <p>Queue details refresh automatically. Reopen My Queue from the salon page any time.</p>
          </div>

          <div className="tracking-action-dock">
            <button
              className="secondary-button refresh-button"
              type="button"
              onClick={() => setRefresh((value) => value + 1)}
              disabled={refreshing}
            >
              <RefreshIcon size={15} className={refreshing ? "is-spinning" : ""} />
              <span>{refreshing ? "Refreshing…" : "Refresh Status"}</span>
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void shareTrackingLink()}
            >
              <ShareIcon size={15} />
              <span>Share Tracking Link</span>
            </button>
          </div>

          {shareMessage ? (
            <p className="share-feedback" role="status">
              {shareMessage}
            </p>
          ) : null}

          {visit.salon ? (
            <button
              className="text-button full-width tracking-back-link"
              type="button"
              onClick={() => navigate(`/s/${visit.salon?.slug}`)}
            >
              <HomeIcon size={15} />
              <span>Back to Salon</span>
            </button>
          ) : null}
        </div>
      </div>
    </main>
  );
}
