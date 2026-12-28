import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { io } from "socket.io-client";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { ServiceCompletedModal, type CompletedReceiptData } from "./ServiceCompletedModal";
import { QueueAlertsCard } from "./QueueAlertsCard";
import { KineticLoader } from "../../../components/motion/QueueAnimations";
import { EASE_CALM, ScreenReveal } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  EmptyQueueIllustration,
  HomeIcon,
  InfoCircleIcon,
  RefreshIcon,
  ScissorsIcon,
  ShareIcon,
  UsersIcon,
} from "../../../components/icons/Icons";
import { ApiError, API_BASE_URL } from "../../../lib/api/client";
import { MobileLookup, type MobileLookupResult } from "../../customer/components/MobileLookup";
import { isActiveVisitStatus, type TrackingVisit } from "../../../types/api";
import { queueApi } from "../api/queue.api";
import { getTrackingToken, removeTrackingToken, saveTrackingToken } from "../api/tracking-reference";
import { getInitials } from "../../../lib/media/salonMedia";
import { useOptionalJourney } from "../../../app/providers/JourneyProvider";
import { triggerHaptic } from "../../../lib/haptics";
import { hasPushConsent, syncPushTokenForVisit } from "../../../lib/notifications/customer-push";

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

function getStatusGuidance(status: TrackingVisit["status"]) {
  switch (status) {
    case "WAITING":
      return "Relax nearby — we update your position automatically.";
    case "ASSIGNED":
      return "You're up next — please head to your barber's chair.";
    case "IN_PROGRESS":
      return "Your session is currently underway.";
    case "COMPLETED":
      return "All done — thank you for visiting.";
    case "SKIPPED":
      return "This token was marked as a no-show.";
  }
}

export function TrackingPage() {
  const { trackingToken = "", salonSlug = "" } = useParams();
  const isMyQueueRoute = Boolean(salonSlug);
  const navigate = useNavigate();
  const journey = useOptionalJourney();
  const [visit, setVisit] = useState<TrackingVisit | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [trackingSaveWarning, setTrackingSaveWarning] = useState("");
  const [pushSetupMessage, setPushSetupMessage] = useState("");
  const [queueNotFound, setQueueNotFound] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [barberSheetOpen, setBarberSheetOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [completedModalOpen, setCompletedModalOpen] = useState(false);
  const [dismissedCompletedId, setDismissedCompletedId] = useState<string | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [matchedToken, setMatchedToken] = useState<{ visitKey: string; token: string } | null>(null);
  const matchingToken = useRef(false);

  useEffect(() => {
    let active = true;
    setRefreshing(true);
    const request = isMyQueueRoute
      ? queueApi.myQueue(salonSlug).then((res) => {
          const resolvedVisit = res.visit ?? res.lastCompletedVisit ?? null;
          if (active) setQueueNotFound(!resolvedVisit);
          return resolvedVisit ? { visit: resolvedVisit } : null;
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
        if (currentVisit.status === "COMPLETED") {
          const key = currentVisit.visitId || String(currentVisit.tokenNumber);
          if (dismissedCompletedId !== key) {
            setCompletedModalOpen(true);
          }
        }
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
  }, [trackingToken, salonSlug, isMyQueueRoute, refresh, dismissedCompletedId]);

  // A visit recovered by mobile number can be newer than the token saved in this browser, so
  // the saved token only drives realtime, push and sharing once it resolves to this visit.
  const visitKey = visit ? visit.visitId || visit.joinedAt : "";
  const tokenChecked = matchedToken?.visitKey === visitKey;
  const liveToken = trackingToken || (tokenChecked ? (matchedToken?.token ?? "") : "");
  useEffect(() => {
    if (!isMyQueueRoute || !visitKey || tokenChecked || matchingToken.current) return;
    const stored = getTrackingToken(salonSlug);
    if (!stored) {
      setMatchedToken({ visitKey, token: "" });
      return;
    }
    matchingToken.current = true;
    queueApi
      .track(stored)
      .then(({ visit: tokenVisit }) => {
        const matches = (tokenVisit.visitId || tokenVisit.joinedAt) === visitKey;
        setMatchedToken({ visitKey, token: matches ? stored : "" });
      })
      .catch((caught: unknown) => {
        // Other failures are transient; the next status refresh checks again.
        if (caught instanceof ApiError && caught.status === 404) {
          removeTrackingToken(salonSlug, stored);
          setMatchedToken({ visitKey, token: "" });
        }
      })
      .finally(() => {
        matchingToken.current = false;
      });
  }, [isMyQueueRoute, salonSlug, visitKey, tokenChecked, refresh]);

  const pushVisitId = visit?.visitId;
  const pushVisitStatus = visit?.status;
  const pushVisitSalonSlug = visit?.salon?.slug;
  useEffect(() => {
    if (!pushVisitStatus || !isActiveVisitStatus(pushVisitStatus)) return;
    const visitSalonSlug = pushVisitSalonSlug || salonSlug;
    if (!visitSalonSlug || !(journey?.webPushConsent || hasPushConsent(visitSalonSlug))) return;
    if (!liveToken) {
      if (tokenChecked) {
        setPushSetupMessage(
          "Push alerts aren't available for this booking in this browser. Keep this page open for automatic updates.",
        );
      }
      return;
    }

    let active = true;
    const syncToken = () => {
      syncPushTokenForVisit(liveToken, visitSalonSlug)
        .then(() => {
          if (active) setPushSetupMessage("This device is registered for queue alerts.");
        })
        .catch((caught: unknown) => {
          if (active) {
            setPushSetupMessage(
              caught instanceof Error
                ? `Push alerts could not be registered: ${caught.message}`
                : "Push alerts could not be registered. You can still follow your queue in My Queue.",
            );
          }
        });
    };
    syncToken();
    const interval = window.setInterval(syncToken, 30 * 60_000);
    const syncWhenVisible = () => {
      if (document.visibilityState === "visible") syncToken();
    };
    window.addEventListener("focus", syncToken);
    document.addEventListener("visibilitychange", syncWhenVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", syncToken);
      document.removeEventListener("visibilitychange", syncWhenVisible);
    };
  }, [
    pushVisitId,
    pushVisitStatus,
    pushVisitSalonSlug,
    salonSlug,
    liveToken,
    tokenChecked,
    journey?.webPushConsent,
  ]);

  useEffect(() => {
    if (!liveToken) return;
    const configuredRealtimeUrl = import.meta.env.VITE_REALTIME_URL as string | undefined;
    const realtimeOrigin = configuredRealtimeUrl
      ? new URL(configuredRealtimeUrl, window.location.origin).origin
      : API_BASE_URL
        ? new URL(API_BASE_URL, window.location.origin).origin
        : window.location.origin;
    const socket = io(realtimeOrigin, {
      auth: { trackingToken: liveToken },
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
  }, [liveToken]);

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
    const handleLookup = ({ phone, visit: found }: MobileLookupResult) => {
      journey?.setPhone(phone);
      setLookupOpen(false);
      setLookupMessage(found ? "" : "No active booking was found for this number at this salon.");
      if (found) setRefresh((value) => value + 1);
    };
    return (
      <main className="screen tracking-screen">
        <div className="phone-shell tracking-shell has-bottom-nav">
          <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="My Queue" />
          <section className="queue-empty-wrap">
            <ScreenReveal className="queue-empty-state">
              <div className="empty-illustration-wrap">
                <EmptyQueueIllustration />
              </div>
              <span className="empty-kicker">My Queue</span>
              <h1>No active booking</h1>
              <p>
                You don't have an active queue entry at this salon. Browse the services to book your
                turn.
              </p>
              {lookupMessage ? (
                <p className="notice-banner" role="status">{lookupMessage}</p>
              ) : null}
              <div className="empty-state-actions">
                <button
                  className="primary-button full-width"
                  type="button"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  <span>Browse services</span>
                  <ArrowRightIcon size={17} />
                </button>
                <button
                  className="secondary-button full-width"
                  type="button"
                  onClick={() => setLookupOpen(true)}
                >
                  Booked on another browser? Find it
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
            </ScreenReveal>
          </section>
          <BottomNav salonSlug={salonSlug} selectedCount={journey?.selectedIds.length ?? 0} />
          <BottomSheet
            open={lookupOpen}
            onClose={() => setLookupOpen(false)}
            title="Find your booking"
            subtitle="We'll bring back your active booking at this salon."
          >
            <MobileLookup
              salonSlug={salonSlug}
              initialPhone={journey?.phone}
              onResult={handleLookup}
            />
          </BottomSheet>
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
  const isLive = isActiveVisitStatus(visit.status);
  const wait = visit.estimatedWait;
  const timeZone = visit.salon?.timezone;
  const joinedAtFormatted = formatTime(visit.joinedAt, timeZone);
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

  const trackingUrl = liveToken
    ? new URL(`/q/${encodeURIComponent(liveToken)}`, window.location.origin).toString()
    : "";
  const resolvedSalonSlug = visit.salon?.slug ?? salonSlug;

  async function shareTrackingLink() {
    setShareMessage("");
    triggerHaptic(6);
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
      <div className={`phone-shell tracking-shell ${isMyQueueRoute ? "has-bottom-nav" : ""}`}>
        {/* Deep Cypress Architectural Live Queue Pass */}
        <section className="tracking-pass-hero">
          <AppHeader
            variant="overlay"
            backTo={visit.salon ? `/s/${visit.salon.slug}` : undefined}
            salonSlug={resolvedSalonSlug}
          />

          <div className="tracking-pass-inner">
            <div className="tracking-pass-header">
              <div className="tracking-salon-id">
                {visit.salon?.logoUrl ? (
                  <img src={visit.salon.logoUrl} alt="" loading="lazy" />
                ) : (
                  <span className="tracking-salon-monogram" aria-hidden="true">
                    {getInitials(visit.salon?.name, "T")}
                  </span>
                )}
                <div>
                  <span className="tracking-salon-kicker">Your salon</span>
                  <strong>{visit.salon?.name ?? "Thryve Salon"}</strong>
                </div>
              </div>

              <span className={`status-indicator status-${visit.status.toLowerCase()}`}>
                {isLive ? <i className="live-pulse-dot" aria-hidden="true" /> : null}
                {statusLabel}
              </span>
            </div>

            <motion.div
              className="tracking-token-stage"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, ease: EASE_CALM }}
            >
              <span className="tracking-token-label">Current position</span>
              <h1 className="tabular">
                {visit.queuePosition !== null ? `#${visit.queuePosition}` : statusLabel}
              </h1>
              <p className="tracking-guidance">{getStatusGuidance(visit.status)}</p>
            </motion.div>

            {/* Live Metric Glass Tray */}
            <div className="tracking-metrics-tray">
              <div className="tracking-metric-cell">
                <span className="tracking-metric-label">
                  <UsersIcon size={14} />
                  Customers ahead
                </span>
                <AnimatePresence mode="popLayout">
                  <motion.strong
                    className="tabular"
                    key={visit.customersAhead ?? "unavailable"}
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.22, ease: EASE_CALM }}
                  >
                    {visit.customersAhead ?? "—"}
                  </motion.strong>
                </AnimatePresence>
              </div>

              <div className="tracking-metric-cell">
                <span className="tracking-metric-label">
                  <ClockIcon size={14} />
                  {activeWait ? "Estimated wait" : "Queue status"}
                </span>
                <AnimatePresence mode="popLayout">
                  <motion.strong
                    className="tabular"
                    key={
                      activeWait
                        ? `${wait.minMinutes}-${wait.maxMinutes}-${visit.waitEstimateAvailable}`
                        : statusLabel
                    }
                    initial={{ y: 8, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -8, opacity: 0 }}
                    transition={{ duration: 0.22, ease: EASE_CALM }}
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

        {/* Sheet Body */}
        <div className="tracking-sheet-body">
          {/* Smooth Animated Queue Timeline */}
          <div className="timeline" aria-label="Queue progress">
            <div className="timeline-track" aria-hidden="true">
              <motion.div
                className={`timeline-track-fill ${isLive ? "is-live" : ""}`}
                initial={false}
                animate={{ width: `${getProgressPercent(visit.status)}%` }}
                transition={{ duration: 0.45, ease: EASE_CALM }}
              />
            </div>
            {steps.map((step, index) => {
              const stage = stageClass(step.key, visit.status);
              return (
                <div className={`timeline-step ${stage}`} key={step.key}>
                  <span className="timeline-node" aria-hidden="true">
                    {stage === "complete" ? (
                      <CheckIcon size={13} />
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
            <div className="notice-banner is-error" role="status">
              This visit was marked as a no-show. Contact the salon if you need help.
            </div>
          ) : visit.status === "COMPLETED" ? (
            <div className="notice-banner is-open completed-inline-banner" role="status">
              <span>Your service is finished. Thank you for choosing {visit.salon?.name ?? "this salon"}!</span>
              <button
                type="button"
                className="completed-reopen-btn"
                onClick={() => {
                  triggerHaptic(6);
                  setCompletedModalOpen(true);
                }}
              >
                {visit.review ? "View receipt" : "Receipt & review"}
              </button>
            </div>
          ) : visit.status === "IN_PROGRESS" ? (
            <div className="notice-banner is-open" role="status">
              Your service has started.
            </div>
          ) : null}

          {error && visit ? (
            <p className="notice-banner is-warn" role="status">
              {error.message} Showing the last available update.
            </p>
          ) : null}

          {trackingSaveWarning ? (
            <p className="notice-banner" role="status">
              {trackingSaveWarning}
            </p>
          ) : null}

          {pushSetupMessage ? (
            <p className="notice-banner" role="status">
              {pushSetupMessage}
            </p>
          ) : null}

          <QueueAlertsCard
            visit={visit}
            deepLink={trackingToken ? `/q/${encodeURIComponent(trackingToken)}` : salonSlug ? `/s/${salonSlug}/queue` : "/"}
          />

          {/* Interactive Assigned Barber Card */}
          {visit.assignedBarber ? (
            <button
              type="button"
              className="tracking-barber-card"
              aria-label="Assigned barber"
              onClick={() => {
                triggerHaptic(6);
                setBarberSheetOpen(true);
              }}
            >
              {visit.assignedBarber.profileImageUrl && !avatarFailed ? (
                <img
                  src={visit.assignedBarber.profileImageUrl}
                  alt=""
                  loading="lazy"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span className="tracking-barber-avatar" aria-hidden="true">
                  {getInitials(visit.assignedBarber.name, "B")}
                </span>
              )}
              <div className="tracking-barber-copy">
                <small>Assigned barber</small>
                <strong>{visit.assignedBarber.name || "Assigned barber"}</strong>
              </div>
              <span className="tracking-barber-chevron" aria-hidden="true">
                <ChevronRightIcon size={17} />
              </span>
            </button>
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
                        <span className="tabular">Started at {serviceStartedAt}</span>
                      </p>
                    ) : null}
                    {expectedCompletionAt ? (
                      <p>
                        <ClockIcon size={13} />
                        <span className="tabular">Expected completion {expectedCompletionAt}</span>
                      </p>
                    ) : null}
                    {visit.status === "IN_PROGRESS" && remainingServiceMinutes !== null ? (
                      <p className="remaining-note tabular">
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

          <div className="privacy-note">
            <InfoCircleIcon size={16} />
            <p>Queue details refresh automatically. Reopen My Queue from the salon page any time.</p>
          </div>

          <div className="tracking-action-dock">
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setRefresh((value) => value + 1);
              }}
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

        {isMyQueueRoute ? (
          <BottomNav
            salonSlug={salonSlug}
            selectedCount={journey?.selectedIds.length ?? 0}
            hasActiveQueue={isLive}
          />
        ) : null}

        {/* Assigned Barber & Visit Details Sheet */}
        <BottomSheet
          open={barberSheetOpen && Boolean(visit.assignedBarber)}
          onClose={() => setBarberSheetOpen(false)}
          title={visit.assignedBarber?.name || "Assigned barber"}
          subtitle={visit.salon?.name ?? "Visit details"}
        >
          <div className="sheet-visit-details">
            <div className="sheet-visit-row">
              <span>Position</span>
              <strong className="tabular">
                {visit.queuePosition !== null ? `#${visit.queuePosition}` : statusLabel}
              </strong>
            </div>
            <div className="sheet-visit-row">
              <span>Status</span>
              <strong>{statusLabel}</strong>
            </div>
            {joinedAtFormatted ? (
              <div className="sheet-visit-row">
                <span>Joined at</span>
                <strong className="tabular">{joinedAtFormatted}</strong>
              </div>
            ) : null}
            {visit.services.length > 0 ? (
              <div className="sheet-visit-row">
                <span>Services</span>
                <strong>{visit.services.join(" · ")}</strong>
              </div>
            ) : null}
            {trackingUrl ? (
              <button
                type="button"
                className="primary-button full-width"
                onClick={() => {
                  setBarberSheetOpen(false);
                  void shareTrackingLink();
                }}
              >
                <ShareIcon size={16} />
                <span>Share Tracking Link</span>
              </button>
            ) : null}
          </div>
        </BottomSheet>
        {/* Service Completed Celebration & Review Modal */}
        <ServiceCompletedModal
          open={completedModalOpen && visit.status === "COMPLETED"}
          receipt={
            {
              visitId: visit.visitId,
              tokenNumber: visit.tokenNumber,
              salonName: visit.salon?.name,
              salonSlug: resolvedSalonSlug,
              barberName: visit.assignedBarber?.name,
              barberImageUrl: visit.assignedBarber?.profileImageUrl,
              services: visit.services,
              serviceDetails: visit.serviceDetails,
              serviceTotal: visit.serviceTotal,
              completedAt: visit.completedAt || visit.lastUpdatedAt,
              review: visit.review,
            } satisfies CompletedReceiptData
          }
          onClose={() => {
            setCompletedModalOpen(false);
            setDismissedCompletedId(visit.visitId || String(visit.tokenNumber));
          }}
          onViewHistory={
            resolvedSalonSlug ? () => navigate(`/s/${encodeURIComponent(resolvedSalonSlug)}/history`) : undefined
          }
          onSubmitReview={async (rating, comment) => {
            const response = liveToken
              ? await queueApi.submitReviewByToken(liveToken, rating, comment)
              : resolvedSalonSlug && visit.visitId
                ? await queueApi.submitReviewForSession(resolvedSalonSlug, visit.visitId, rating, comment)
                : null;
            if (response?.visit) {
              setVisit(response.visit);
            }
          }}
        />
      </div>
    </main>
  );
}
