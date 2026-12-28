import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { io } from "socket.io-client";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { TicketBadge } from "../../../components/brand/TicketBadge";
import { LoadErrorState } from "../../../components/feedback/FeedbackState";
import { ServiceCompletedModal, type CompletedReceiptData } from "./ServiceCompletedModal";
import { QueueAlertsCard } from "./QueueAlertsCard";
import { QueueFigures } from "./QueuePass";
import { QueueProgress } from "./QueueProgress";
import { EASE_CALM, ScreenReveal } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  HomeIcon,
  RefreshIcon,
  ShareIcon,
} from "../../../components/icons/Icons";
import { ApiError, API_BASE_URL } from "../../../lib/api/client";
import { getCustomerMessage } from "../../../lib/api/customer-message";
import { formatClock, formatInr, formatToken } from "../../../lib/format";
import { useReconnect } from "../../../lib/useOnline";
import { PHOTO_THEME_COLOR, useThemeColor } from "../../../lib/useThemeColor";
import { MobileLookup, type MobileLookupResult } from "../../customer/components/MobileLookup";
import { isActiveVisitStatus, type TrackingVisit } from "../../../types/api";
import { salonApi } from "../../salon/api/salon.api";
import { queueApi } from "../api/queue.api";
import { getBookedName } from "../api/booked-name";
import { getTrackingToken, removeTrackingToken, saveTrackingToken } from "../api/tracking-reference";
import { getVisitGuidance, getVisitHeadline, getVisitState } from "../visit-status";
import { getInitials } from "../../../lib/media/salonMedia";
import { useOptionalJourney } from "../../../app/providers/JourneyProvider";
import { triggerHaptic } from "../../../lib/haptics";
import { hasPushConsent, syncPushTokenForVisit } from "../../../lib/notifications/customer-push";

const SKIPPED_SHOWN_FOR_MS = 12 * 60 * 60 * 1000;

/**
 * My Queue only returns active and completed visits, so a customer who was just skipped would be
 * told they have no booking. The token saved on this device still resolves that visit.
 */
async function findSkippedVisit(salonSlug: string, token: string): Promise<TrackingVisit | null> {
  try {
    const { visit } = await queueApi.track(token);
    const age = Date.now() - new Date(visit.joinedAt).getTime();
    if (visit.status !== "SKIPPED" || !(age < SKIPPED_SHOWN_FOR_MS)) return null;
    // The failed recovery attempt clears the token; keep it so a reload shows the same thing.
    saveTrackingToken(salonSlug, token);
    return visit;
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 404) return null;
    throw caught;
  }
}

function TrackingSkeleton() {
  return (
    <main className="screen duo" aria-label="Loading queue status" aria-busy="true">
      <div className="stage on-dark" data-state="waiting">
        <AppHeader />
        <div className="stage-inner">
          <div className="skeleton" style={{ height: 36, width: "52%" }} />
          <div className="skeleton" style={{ height: 56, width: "40%" }} />
          <div className="skeleton" style={{ height: 96 }} />
        </div>
      </div>
      <div className="duo-main">
        <div className="wrap page-body paper">
          <div className="skeleton" style={{ height: 72 }} />
          <div className="skeleton" style={{ height: 88 }} />
        </div>
      </div>
    </main>
  );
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
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [completedModalOpen, setCompletedModalOpen] = useState(false);
  const [dismissedCompletedId, setDismissedCompletedId] = useState<string | null>(null);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [matchedToken, setMatchedToken] = useState<{ visitKey: string; token: string } | null>(null);
  const matchingToken = useRef(false);
  const [salonPhoto, setSalonPhoto] = useState("");
  const photoSlug = visit?.salon?.slug ?? salonSlug;
  useEffect(() => {
    if (!photoSlug) return;
    let active = true;
    salonApi
      .get(photoSlug)
      .then(({ salon }) => {
        if (active) setSalonPhoto(salon.coverImageUrl || salon.galleryImages?.[0] || "");
      })
      .catch(() => {
        // The photo is decoration; the queue reads the same without it.
      });
    return () => {
      active = false;
    };
  }, [photoSlug]);

  useEffect(() => {
    let active = true;
    setRefreshing(true);
    const savedToken = isMyQueueRoute ? getTrackingToken(salonSlug) : null;
    const request = isMyQueueRoute
      ? queueApi.myQueue(salonSlug).then(async (res) => {
          const skipped =
            !res.visit && savedToken ? await findSkippedVisit(salonSlug, savedToken) : null;
          const resolvedVisit = res.visit ?? skipped ?? res.lastCompletedVisit ?? null;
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
        setPushSetupMessage("Alerts aren't available for this booking on this device. Keep this page open instead.");
      }
      return;
    }

    let active = true;
    const syncToken = () => {
      syncPushTokenForVisit(liveToken, visitSalonSlug)
        .then(() => {
          if (active) setPushSetupMessage("");
        })
        .catch((caught: unknown) => {
          console.warn("Unable to register queue alerts.", caught);
          if (active) {
            setPushSetupMessage("Alerts couldn't be turned on. This page still updates by itself.");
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
    // Anything missed while the phone slept or was offline is picked up on reconnection.
    socket.io?.on("reconnect", refreshStatus);
    socket.on("waiting:estimate", refreshStatus);
    socket.on("visit:assigned", refreshStatus);
    socket.on("service:started", refreshStatus);
    socket.on("service:updated", refreshStatus);
    socket.on("service:completed", refreshStatus);
    socket.on("visit:skipped", refreshStatus);
    return () => {
      socket.disconnect();
    };
  }, [liveToken]);

  // Assignment isn't sent to customer sockets, so check more often once the turn is close.
  const pollEvery = visit && getVisitState(visit) === "next" ? 15_000 : 30_000;
  useEffect(() => {
    const refreshStatus = () => {
      if (document.visibilityState === "visible") setRefresh((value) => value + 1);
    };
    const interval = window.setInterval(refreshStatus, pollEvery);
    window.addEventListener("focus", refreshStatus);
    document.addEventListener("visibilitychange", refreshStatus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshStatus);
      document.removeEventListener("visibilitychange", refreshStatus);
    };
  }, [pollEvery]);

  useReconnect(() => setRefresh((value) => value + 1));
  useThemeColor(visit && !queueNotFound ? PHOTO_THEME_COLOR : null);

  if (loading) return <TrackingSkeleton />;

  if (queueNotFound && isMyQueueRoute) {
    const handleLookup = ({ phone, visit: found }: MobileLookupResult) => {
      journey?.setPhone(phone);
      setLookupOpen(false);
      setLookupMessage(found ? "" : "No active booking was found for this number at this salon.");
      if (found) setRefresh((value) => value + 1);
    };
    return (
      <main className="screen">
        <AppHeader backTo={`/s/${salonSlug}`} />
        <div className="wrap page-body is-middle">
          <ScreenReveal className="empty-state">
            <TicketBadge />
            <h1>No active booking</h1>
            <p>You're not in the queue at this salon right now.</p>
            {lookupMessage ? (
              <p className="notice-banner" role="status">{lookupMessage}</p>
            ) : null}
            <div className="action-stack">
              <button
                className="primary-button full-width"
                type="button"
                onClick={() => navigate(`/s/${salonSlug}/services`)}
              >
                <span>Browse services</span>
                <ArrowRightIcon size={18} />
              </button>
              <button
                className="secondary-button full-width"
                type="button"
                onClick={() => setLookupOpen(true)}
              >
                Booked on another browser? Find it
              </button>
            </div>
          </ScreenReveal>
        </div>
        <div className="dock has-nav">
          <BottomNav salonSlug={salonSlug} />
        </div>
        <BottomSheet
          open={lookupOpen}
          onClose={() => setLookupOpen(false)}
          title="Find your booking"
          subtitle="Enter the mobile number you booked with."
        >
          <MobileLookup salonSlug={salonSlug} initialPhone={journey?.phone} onResult={handleLookup} />
        </BottomSheet>
      </main>
    );
  }

  if (error?.status === 404 || (!visit && error)) {
    const invalid = !isMyQueueRoute && error?.status === 404;
    const missingSalon = isMyQueueRoute && error?.status === 404;
    return (
      <LoadErrorState
        title={
          invalid
            ? "Tracking link is no longer active"
            : missingSalon
              ? "Salon not found"
              : "Couldn't load your queue"
        }
        message={
          invalid
            ? "This link has expired or been replaced. Scan the salon's QR code to find your booking."
            : getCustomerMessage(error, "Something went wrong on our side. Please try again.")
        }
        retry={() => setRefresh((value) => value + 1)}
      />
    );
  }

  if (!visit) return null;

  const state = getVisitState(visit);
  const isLive = isActiveVisitStatus(visit.status);
  const bookedName = getBookedName(visit.tokenNumber, visit.joinedAt);
  const timeZone = visit.salon?.timezone;
  const joinedAt = formatClock(visit.joinedAt, timeZone);
  const serviceStartedAt = formatClock(visit.serviceStartedAt, timeZone);
  const updatedAt = formatClock(visit.lastUpdatedAt, timeZone);
  const remainingMinutes =
    visit.status === "IN_PROGRESS" && visit.expectedCompletionAt
      ? Math.ceil((new Date(visit.expectedCompletionAt).getTime() - Date.now()) / 60_000)
      : null;
  const guidance =
    remainingMinutes !== null && remainingMinutes > 0
      ? `About ${remainingMinutes} min to go.`
      : getVisitGuidance(visit);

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
    <main className="screen duo">
      <section className="stage on-dark" data-state={state} aria-label="Your place in the queue">
        {salonPhoto ? (
          <img className="stage-photo" src={salonPhoto} alt="" onError={() => setSalonPhoto("")} />
        ) : null}
        <AppHeader
          action={
            <button
              className="glass-pill"
              type="button"
              aria-label="Refresh status"
              disabled={refreshing}
              onClick={() => {
                triggerHaptic(6);
                setRefresh((value) => value + 1);
              }}
            >
              <RefreshIcon size={18} className={refreshing ? "is-spinning" : ""} />
              <span>Refresh</span>
            </button>
          }
        />
        <div className="stage-inner">
          <div className="live-token">
            <div aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={getVisitHeadline(visit)}
                  className="live-status"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EASE_CALM }}
                >
                  <i aria-hidden="true" />
                  <span>{getVisitHeadline(visit)}</span>
                </motion.p>
              </AnimatePresence>
            </div>
            <h1 className="tabular">
              <span className="visually-hidden">Token </span>
              {formatToken(visit.tokenNumber)}
            </h1>
            <p className="live-who">
              {bookedName ? <span>{bookedName}</span> : null}
              {visit.salon ? <span>{visit.salon.name}</span> : null}
            </p>
          </div>
          {visit.status === "WAITING" ? (
            <QueueFigures visit={visit} positionLabel="Your position" waitLabel="Estimated wait" />
          ) : null}
          {state === "waiting" ? null : (
            <p className="live-guidance" aria-live="polite">{guidance}</p>
          )}
        </div>
      </section>

      <div className="duo-main">
        <div className="wrap page-body paper reveal">
          <QueueProgress visit={visit} />

          {error ? (
            <p className="notice-banner is-warn" role="status">
              We lost the live connection. Showing the last update{updatedAt ? ` from ${updatedAt}` : ""}.
            </p>
          ) : null}
          {trackingSaveWarning ? (
            <p className="notice-banner is-warn" role="status">
              {trackingSaveWarning}
            </p>
          ) : null}

          {isLive ? null : (
            <div className="action-stack">
              {visit.status === "COMPLETED" ? (
                <button
                  type="button"
                  className="primary-button full-width"
                  onClick={() => {
                    triggerHaptic(6);
                    setCompletedModalOpen(true);
                  }}
                >
                  {visit.review ? "View receipt" : "Receipt and review"}
                </button>
              ) : null}
              {resolvedSalonSlug ? (
                <button
                  type="button"
                  className="secondary-button full-width"
                  onClick={() => navigate(`/s/${encodeURIComponent(resolvedSalonSlug)}/services`)}
                >
                  Book again
                </button>
              ) : null}
            </div>
          )}

          {visit.assignedBarber ? (
            <section className="panel barber-row" aria-label="Your barber">
              {visit.assignedBarber.profileImageUrl && !avatarFailed ? (
                <img
                  className="avatar"
                  src={visit.assignedBarber.profileImageUrl}
                  alt=""
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <span className="avatar" aria-hidden="true">
                  {getInitials(visit.assignedBarber.name, "B")}
                </span>
              )}
              <p>
                <small>{isLive ? "Assigned Barber" : "Your Barber"}</small>
                <strong>{visit.assignedBarber.name || "Assigned"}</strong>
              </p>
            </section>
          ) : null}

          <QueueAlertsCard
            visit={visit}
            message={pushSetupMessage}
            deepLink={trackingToken ? `/q/${encodeURIComponent(trackingToken)}` : salonSlug ? `/s/${salonSlug}/queue` : "/"}
          />

          {isLive && trackingUrl ? (
            <button
              className="outline-button full-width"
              type="button"
              onClick={() => void shareTrackingLink()}
            >
              <ShareIcon size={17} />
              <span>Share Tracking Link</span>
            </button>
          ) : null}
          {shareMessage ? (
            <p className="quiet is-centered" role="status">
              {shareMessage}
            </p>
          ) : null}

          {visit.services.length > 0 ? (
            <section aria-labelledby="visit-services">
              <div className="section-heading">
                <h2 id="visit-services">Your services</h2>
              </div>
              <div className="panel receipt">
                <ul className="line-items">
                  {visit.serviceDetails?.length
                    ? visit.serviceDetails.map((service, index) => (
                        <li key={`${service.name}-${index}`}>
                          <span>
                            {service.name}
                            {service.kind === "ADDITIONAL" ? <small>Added at the salon</small> : null}
                          </span>
                          <strong className="tabular">{formatInr(service.price)}</strong>
                        </li>
                      ))
                    : visit.services.map((service, index) => (
                        <li key={`${service}-${index}`}>
                          <span>{service}</span>
                        </li>
                      ))}
                </ul>
                {visit.serviceTotal !== undefined ? (
                  <p className="line-total">
                    <span>Total</span>
                    <strong className="tabular">{formatInr(visit.serviceTotal)}</strong>
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}

          <p className="fine-print is-centered tabular">
            {[
              joinedAt ? `Joined ${joinedAt}` : "",
              serviceStartedAt ? `Started ${serviceStartedAt}` : "",
              isLive && updatedAt ? `Updated ${updatedAt}` : "",
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </p>

          {!isMyQueueRoute && visit.salon ? (
            <button
              className="text-button full-width"
              type="button"
              onClick={() => navigate(`/s/${visit.salon?.slug}`)}
            >
              <HomeIcon size={20} />
              <span>Back to Home</span>
            </button>
          ) : null}
        </div>

        {isMyQueueRoute ? (
          <div className="dock has-nav">
            <BottomNav salonSlug={salonSlug} hasActiveQueue={isLive} />
          </div>
        ) : null}
      </div>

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
    </main>
  );
}
