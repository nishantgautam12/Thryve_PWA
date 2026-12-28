import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { KineticLoader, QueueCelebrationCrest } from "../../../components/motion/QueueAnimations";
import { EASE_CALM, SPRING_SHEET } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  ClockIcon,
  HomeIcon,
  MessageCircleIcon,
  ShareIcon,
  TicketIcon,
  UsersIcon,
} from "../../../components/icons/Icons";
import { useJourney } from "../../../app/providers/JourneyProvider";
import { ApiError, setCustomerSessionVerified } from "../../../lib/api/client";
import { MobileVerification, type VerifiedMobile } from "../../customer/components/MobileVerification";
import { saveTrackingToken } from "../api/tracking-reference";
import type { TrackingVisit } from "../../../types/api";
import { isActiveVisitStatus } from "../../../types/api";
import { queueApi } from "../api/queue.api";
import { triggerHaptic } from "../../../lib/haptics";
import {
  getPushAvailability,
  requestPushPermission,
  savePushConsent,
  syncPushTokenForVisit,
} from "../../../lib/notifications/customer-push";

function getExistingVisitStatus(status: TrackingVisit["status"]) {
  return {
    WAITING: "Waiting",
    ASSIGNED: "Called",
    IN_PROGRESS: "In service",
    COMPLETED: "Completed",
    SKIPPED: "No show",
  }[status];
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Copy is not available in this browser.");
}

export function ConfirmationPage() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
  const journey = useJourney();
  const [loading, setLoading] = useState(!journey.confirmation);
  const [error, setError] = useState<ApiError | null>(null);
  const [tracking, setTracking] = useState<TrackingVisit | null>(null);
  const [trackingError, setTrackingError] = useState("");
  const [trackingRefresh, setTrackingRefresh] = useState(0);
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [trackingSaveWarning, setTrackingSaveWarning] = useState("");
  const [existingVisitLoading, setExistingVisitLoading] = useState(false);
  const [existingVisitError, setExistingVisitError] = useState("");
  const [existingVisit, setExistingVisit] = useState<TrackingVisit | null>(null);
  const [existingVisitAttempt, setExistingVisitAttempt] = useState(0);
  const [pushSetupMessage, setPushSetupMessage] = useState("");
  const [pushEnablePending, setPushEnablePending] = useState(false);
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || typeof window.Notification !== "function") return "unsupported";
    return window.Notification.permission;
  });
  const [attempt, setAttempt] = useState(0);
  const submitted = useRef(false);

  useEffect(() => {
    if (journey.confirmation || submitted.current) return;
    if (!journey.selectedIds.length || !journey.customerName || !journey.phone) {
      setError(
        new ApiError(
          "MISSING_JOURNEY_DATA",
          "Complete service and customer details before joining.",
          400,
        ),
      );
      setLoading(false);
      return;
    }

    submitted.current = true;
    queueApi
      .join(
        salonSlug,
        {
          customerName: journey.customerName,
          phone: journey.phone,
          notes: journey.notes || undefined,
          serviceIds: journey.selectedIds,
          notificationConsent: {
            webPush: journey.webPushConsent,
            whatsapp: journey.whatsappConsent,
            sms: false,
          },
        },
        journey.joinIdempotencyKey,
      )
      .then((result) => {
        triggerHaptic([10, 30, 14]);
        journey.setConfirmation(result);
      })
      .catch((caught) => {
        const joinError =
          caught instanceof ApiError ? caught : new ApiError("REQUEST_FAILED", "Queue join failed.", 0);
        if (joinError.code === "MOBILE_VERIFICATION_REQUIRED") setCustomerSessionVerified(false);
        setError(joinError);
      })
      .finally(() => setLoading(false));
  }, [journey, salonSlug, attempt]);

  useEffect(() => {
    if (error?.code !== "ACTIVE_QUEUE_VISIT" && error?.code !== "ACTIVE_VISIT_EXISTS") return;
    let active = true;
    setExistingVisitError("");
    setExistingVisitLoading(true);
    queueApi
      .myQueue(salonSlug)
      .then(({ visit }) => {
        if (!active) return;
        if (visit && isActiveVisitStatus(visit.status)) {
          setExistingVisit(visit);
          return;
        }
        setExistingVisitError(
          "This browser session could not securely retrieve the active booking. Try again, reopen your saved tracking link, or ask the salon desk for help.",
        );
      })
      .catch((caught) => {
        if (active) {
          setExistingVisitError(
            caught instanceof ApiError
              ? caught.message
              : "Your current queue details could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setExistingVisitLoading(false);
      });
    return () => {
      active = false;
    };
  }, [error, salonSlug, navigate, existingVisitAttempt]);

  const confirmation = journey.confirmation;
  const confirmationToken = confirmation?.trackingToken;
  useEffect(() => {
    if (!confirmation) return;
    setTrackingSaveWarning(
      saveTrackingToken(salonSlug, confirmation.trackingToken)
        ? ""
        : "This browser could not save your tracking link. Keep or share the link below to reopen My Queue.",
    );
  }, [confirmation, salonSlug]);

  useEffect(() => {
    const permissionGranted =
      typeof window !== "undefined" &&
      typeof window.Notification === "function" &&
      window.Notification.permission === "granted";
    if (!confirmationToken || (!journey.webPushConsent && !permissionGranted)) return;
    let active = true;
    syncPushTokenForVisit(confirmationToken, salonSlug)
      .then(() => {
        if (active) setPushSetupMessage("You're registered for live queue notifications on this device.");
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
    return () => {
      active = false;
    };
  }, [confirmationToken, journey.webPushConsent, salonSlug]);

  useEffect(() => {
    if (!confirmation) return;
    let active = true;
    setTrackingLoading(true);
    setTrackingError("");
    queueApi
      .track(confirmation.trackingToken)
      .then((result) => {
        if (active) setTracking(result.visit);
      })
      .catch((caught) => {
        if (active) {
          setTrackingError(
            caught instanceof ApiError ? caught.message : "Live position is temporarily unavailable.",
          );
        }
      })
      .finally(() => {
        if (active) setTrackingLoading(false);
      });
    return () => {
      active = false;
    };
  }, [confirmation?.trackingToken, trackingRefresh, confirmation]);

  useEffect(() => {
    if (!confirmation) return;
    const interval = window.setInterval(() => setTrackingRefresh((value) => value + 1), 30_000);
    const refreshOnFocus = () => setTrackingRefresh((value) => value + 1);
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [confirmation]);

  function retryJoin() {
    setError(null);
    submitted.current = false;
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  function handleVerified({ phone, visit }: VerifiedMobile) {
    journey.setVerifiedPhone(phone);
    if (visit && isActiveVisitStatus(visit.status)) {
      navigate(`/s/${salonSlug}/queue`, { replace: true });
      return;
    }
    retryJoin();
  }

  if (loading) {
    return (
      <KineticLoader
        title="Joining the queue"
        subtitle="Confirming your selected services and reserving your token…"
        ariaLabel="Joining queue"
      />
    );
  }

  if (error) {
    if (error.code === "ACTIVE_QUEUE_VISIT" || error.code === "ACTIVE_VISIT_EXISTS") {
      return (
        <main className="screen conflict-screen">
          <div className="phone-shell conflict-shell">
            <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Current Booking" />
            <div className="page-body conflict-body">
              <div className="conflict-crest" aria-hidden="true">
                <TicketIcon size={24} />
              </div>
              <div className="conflict-heading">
                <span className="conflict-kicker">Active Queue Entry</span>
                <h1>
                  {existingVisitLoading
                    ? "Finding your current booking"
                    : "You're already in the queue"}
                </h1>
                <p>
                  {existingVisitLoading
                    ? "Retrieving your active visit securely…"
                    : "Follow your current booking below. You can book again once this visit is finished."}
                </p>
              </div>

              {existingVisitError ? (
                <p className="notice-banner is-warn" role="alert">
                  {existingVisitError}
                </p>
              ) : null}

              {existingVisit ? (
                <section className="existing-visit-pass" aria-label="Existing active booking">
                  <div className="existing-visit-head">
                    <div>
                      <span className="existing-visit-label">Salon</span>
                      <strong>{existingVisit.salon?.name ?? "Salon"}</strong>
                    </div>
                    <span className={`status-pill status-${existingVisit.status.toLowerCase()}`}>
                      {getExistingVisitStatus(existingVisit.status)}
                    </span>
                  </div>

                  <div className="existing-visit-token">
                    <span>Current position</span>
                    <strong className="tabular">
                      {existingVisit.queuePosition !== null ? `#${existingVisit.queuePosition}` : getExistingVisitStatus(existingVisit.status)}
                    </strong>
                  </div>

                  <div className="existing-visit-metrics">
                    <div className="existing-metric-cell">
                      <span>Customers ahead</span>
                      <strong className="tabular">{existingVisit.customersAhead ?? "—"}</strong>
                    </div>
                    <div className="existing-metric-cell">
                      <span>Estimated wait</span>
                      <strong className="tabular">
                        {existingVisit.waitEstimateAvailable
                          ? existingVisit.estimatedWait.minMinutes ===
                            existingVisit.estimatedWait.maxMinutes
                            ? `${existingVisit.estimatedWait.minMinutes} mins`
                            : `${existingVisit.estimatedWait.minMinutes}–${existingVisit.estimatedWait.maxMinutes} mins`
                          : "Unavailable"}
                      </strong>
                    </div>
                  </div>

                  {existingVisit.assignedBarber ? (
                    <p className="existing-visit-meta">
                      With {existingVisit.assignedBarber.name || "your barber"}
                    </p>
                  ) : null}
                  {existingVisit.services.length ? (
                    <p className="existing-visit-meta">{existingVisit.services.join(" · ")}</p>
                  ) : null}
                </section>
              ) : null}

              <div className="confirmation-actions">
                {existingVisitError ? (
                  <button
                    className="primary-button full-width"
                    type="button"
                    disabled={existingVisitLoading}
                    onClick={() => setExistingVisitAttempt((value) => value + 1)}
                  >
                    <span>{existingVisitLoading ? "Retrying…" : "Retry booking recovery"}</span>
                    <ArrowRightIcon size={17} />
                  </button>
                ) : (
                  <button
                    className="primary-button full-width"
                    type="button"
                    onClick={() => navigate(`/s/${salonSlug}/queue`)}
                  >
                    <span>View My Queue</span>
                    <ArrowRightIcon size={17} />
                  </button>
                )}
                <button
                  className="secondary-button full-width"
                  type="button"
                  onClick={() => navigate(`/s/${salonSlug}`)}
                >
                  Back to Salon
                </button>
              </div>
            </div>
          </div>
        </main>
      );
    }

    if (error.code === "MOBILE_VERIFICATION_REQUIRED" || error.code === "VERIFIED_PHONE_MISMATCH") {
      return (
        <main className="screen conflict-screen">
          <div className="phone-shell conflict-shell">
            <AppHeader backTo={`/s/${salonSlug}/details`} salonSlug={salonSlug} title="Verify Mobile" />
            <div className="page-body">
              <div className="page-heading">
                <h1>Verify your mobile</h1>
                <p>
                  {error.code === "VERIFIED_PHONE_MISMATCH"
                    ? "This number is different from the one verified in this browser. Verify it to finish joining the queue."
                    : "Verify your number to finish joining the queue. Your selection is saved."}
                </p>
              </div>
              <MobileVerification
                salonSlug={salonSlug}
                initialPhone={journey.phone}
                onVerified={handleVerified}
              />
            </div>
          </div>
        </main>
      );
    }

    return (
      <FeedbackState
        title="Unable to join queue"
        message={error.message}
        retry={retryJoin}
      />
    );
  }

  if (!confirmation?.visit) return null;

  const waitUnavailable = tracking?.waitEstimateAvailable === false;
  const wait = tracking?.estimatedWait ?? confirmation.visit.estimatedWait;
  const trackingUrl = new URL(
    `/q/${encodeURIComponent(confirmation.trackingToken)}`,
    window.location.origin,
  ).toString();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Track my Thryve queue: ${trackingUrl}`,
  )}`;
  const positionLabel =
    tracking?.queuePosition !== null && tracking?.queuePosition !== undefined
      ? tracking.queuePosition
      : tracking?.status === "ASSIGNED" || tracking?.status === "IN_PROGRESS"
        ? "Assigned"
        : tracking?.status === "COMPLETED"
          ? "Complete"
          : "—";

  const waitText = waitUnavailable
    ? "Unavailable"
    : wait.minMinutes === wait.maxMinutes
      ? `${wait.minMinutes} mins`
      : `${wait.minMinutes}–${wait.maxMinutes} mins`;

  const confirmedServices = confirmation.visit.services ?? [];

  async function share() {
    setShareMessage("");
    triggerHaptic(6);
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
      await copyText(trackingUrl);
      setShareMessage("Tracking link copied.");
    } catch {
      setShareMessage("Couldn't copy the link. Open the tracking page and copy its address.");
    }
  }

  function backToSalon() {
    journey.reset();
    navigate(`/s/${salonSlug}`);
  }

  return (
    <main className="screen confirmation-screen">
      <div className="phone-shell confirmation-shell">
        <AppHeader salonSlug={salonSlug} />

        <div className="page-body confirmation-body">
          <JourneySteps current="ticket" />

          <div className="confirmation-content">
            <QueueCelebrationCrest />

            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay: 0.12, ease: EASE_CALM }}
            >
              You're in the Queue!
            </motion.h1>
            <motion.p
              className="confirmation-subtitle"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.18, ease: EASE_CALM }}
            >
              Your token has been reserved. Keep this pass handy.
            </motion.p>

            {/* Architectural Boarding Pass Ticket */}
            <motion.div
              className="ticket-pass"
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ ...SPRING_SHEET, delay: 0.2 }}
            >
              <motion.span
                className="ticket-sheen"
                aria-hidden="true"
                initial={{ x: "-120%" }}
                animate={{ x: "240%" }}
                transition={{ duration: 1.05, delay: 0.5, ease: "easeInOut" }}
              />

              <div className="ticket-pass-head">
                <span className="ticket-pass-kicker">Current Position</span>
                <strong className="tabular">
                  {trackingError || trackingLoading
                    ? "…"
                    : tracking?.queuePosition !== null && tracking?.queuePosition !== undefined
                      ? `#${tracking.queuePosition}`
                      : positionLabel}
                </strong>
              </div>

              <div className="ticket-pass-divider" aria-hidden="true">
                <span className="ticket-notch is-left" />
                <span className="ticket-perforation" />
                <span className="ticket-notch is-right" />
              </div>

              <div className="ticket-stats-grid">
                <div className="ticket-stat">
                  <span className="ticket-stat-label">
                    <UsersIcon size={14} />
                    Customers ahead
                  </span>
                  <strong className="tabular">
                    {trackingError || trackingLoading
                      ? "Updating…"
                      : tracking?.customersAhead !== null && tracking?.customersAhead !== undefined
                        ? tracking.customersAhead
                        : "—"}
                  </strong>
                </div>
                <div className="ticket-stat">
                  <span className="ticket-stat-label">
                    <ClockIcon size={14} />
                    Estimated wait
                  </span>
                  <strong className="tabular">{waitText}</strong>
                </div>
              </div>

              {confirmedServices.length > 0 ? (
                <div className="ticket-services">
                  <span className="ticket-services-label">Booked services</span>
                  <div className="ticket-services-list">
                    {confirmedServices.map((service, index) => (
                      <div key={`${service.name}-${index}`} className="ticket-service-row">
                        <span>{service.name}</span>
                        <span className="tabular">₹{service.price}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </motion.div>

            {trackingError ? (
              <div className="notice-banner" role="status">
                <span>{trackingError}</span>
                <button type="button" onClick={() => setTrackingRefresh((value) => value + 1)}>
                  Retry
                </button>
              </div>
            ) : null}

            {trackingSaveWarning ? (
              <p className="notice-banner" role="status">
                {trackingSaveWarning}
              </p>
            ) : null}

            {pushSetupMessage ? (
              <p className="notice-banner" role="status">{pushSetupMessage}</p>
            ) : getPushAvailability() === "available" && pushPermission === "default" ? (
              <div className="queue-alerts-card" role="region" aria-label="Queue notifications">
                <div className="queue-alerts-copy">
                  <strong>Get your turn alert</strong>
                  <p>Allow notifications to receive confirmation and live queue updates on this device.</p>
                </div>
                <div className="queue-alerts-actions">
                  <button
                    type="button"
                    className="queue-alert-btn is-primary"
                    disabled={pushEnablePending}
                    onClick={async () => {
                      triggerHaptic(6);
                      setPushEnablePending(true);
                      try {
                        const result = await requestPushPermission();
                        if (typeof window !== "undefined" && typeof window.Notification === "function") {
                          setPushPermission(window.Notification.permission);
                        }
                        if (result.granted) {
                          savePushConsent(salonSlug, true);
                          journey.setWebPushConsent(true);
                        } else if (result.message) {
                          setPushSetupMessage(result.message);
                        }
                      } finally {
                        setPushEnablePending(false);
                      }
                    }}
                  >
                    {pushEnablePending ? "Enabling…" : "Allow notifications"}
                  </button>
                </div>
              </div>
            ) : null}

            <motion.div
              className="confirmation-actions"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.32, ease: EASE_CALM }}
            >
              <motion.button
                className="primary-button full-width"
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  navigate(`/q/${encodeURIComponent(confirmation.trackingToken)}`);
                }}
                whileTap={{ scale: 0.98 }}
              >
                <span>View My Queue</span>
                <ArrowRightIcon size={17} />
              </motion.button>

              <div className="confirmation-share-row">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={share}
                >
                  <ShareIcon size={15} />
                  <span>Share Tracking Link</span>
                </button>

                <a
                  className="secondary-button whatsapp-share-button"
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircleIcon size={15} />
                  <span>WhatsApp</span>
                </a>
              </div>

              {shareMessage ? (
                <p className="share-feedback" role="status">
                  {shareMessage}
                </p>
              ) : null}

              <button className="text-button full-width" type="button" onClick={backToSalon}>
                <HomeIcon size={15} />
                <span>Back to Salon</span>
              </button>
            </motion.div>
          </div>
        </div>
      </div>
    </main>
  );
}
