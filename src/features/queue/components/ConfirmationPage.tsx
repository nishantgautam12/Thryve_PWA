import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { KineticLoader, QueueCelebrationCrest, SilkBackdrop } from "../../../components/motion/QueueAnimations";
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
import { ApiError } from "../../../lib/api/client";
import { saveTrackingToken } from "../api/tracking-reference";
import type { TrackingVisit } from "../../../types/api";
import { isActiveVisitStatus } from "../../../types/api";
import { queueApi } from "../api/queue.api";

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
          notificationConsent: { webPush: false, whatsapp: journey.whatsappConsent, sms: false },
        },
        journey.joinIdempotencyKey,
      )
      .then((result) => journey.setConfirmation(result))
      .catch((caught) =>
        setError(
          caught instanceof ApiError ? caught : new ApiError("REQUEST_FAILED", "Queue join failed.", 0),
        ),
      )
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
          "This browser session could not securely retrieve the active booking. Return to the salon or contact the salon for help.",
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
  }, [error, salonSlug, navigate]);

  const confirmation = journey.confirmation;
  useEffect(() => {
    if (!confirmation) return;
    setTrackingSaveWarning(
      saveTrackingToken(salonSlug, confirmation.trackingToken)
        ? ""
        : "This browser could not save your tracking link. Keep or share the link below to reopen My Queue.",
    );
  }, [confirmation, salonSlug]);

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

  if (loading) {
    return (
      <KineticLoader
        title="Joining the queue"
        subtitle="Sending your selected services and reserving your token…"
        ariaLabel="Joining queue"
      />
    );
  }

  if (error) {
    if (error.code === "ACTIVE_QUEUE_VISIT" || error.code === "ACTIVE_VISIT_EXISTS") {
      return (
        <main className="screen conflict-screen">
          <div className="phone-shell conflict-shell lavender-aura-bg">
            <SilkBackdrop />
            <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} />
            <section className="active-booking-content">
              <div className="confirmation-crest is-conflict" aria-hidden="true">
                <TicketIcon size={24} />
              </div>
              <p className="eyebrow">CURRENT BOOKING</p>
              <h1>
                {existingVisitLoading
                  ? "Finding your current booking"
                  : "You're already in the queue"}
              </h1>
              <p className="confirmation-subtitle">
                {existingVisitLoading
                  ? "Retrieving your active visit securely…"
                  : "Follow your current booking below. You can book again once this visit is finished."}
              </p>

              {existingVisitError ? (
                <p className="queue-availability-note" role="alert">
                  {existingVisitError} Return to the salon or contact the salon for help.
                </p>
              ) : null}

              {existingVisit ? (
                <section className="existing-visit-summary" aria-label="Existing active booking">
                  <div className="existing-visit-head">
                    <div className="existing-visit-salon">
                      <span>Salon</span>
                      <strong>{existingVisit.salon?.name ?? "Salon"}</strong>
                    </div>
                    <span className={`status-pill status-${existingVisit.status.toLowerCase()}`}>
                      {getExistingVisitStatus(existingVisit.status)}
                    </span>
                  </div>

                  <div className="existing-visit-token">
                    <span>Queue token</span>
                    <strong>#T-{String(existingVisit.tokenNumber).padStart(3, "0")}</strong>
                  </div>

                  <div className="existing-visit-metrics">
                    <div>
                      <span>Position</span>
                      <strong>{existingVisit.queuePosition ?? "Unavailable"}</strong>
                      {existingVisit.customersAhead !== null ? (
                        <small>
                          {existingVisit.customersAhead}{" "}
                          {existingVisit.customersAhead === 1 ? "customer" : "customers"} ahead
                        </small>
                      ) : null}
                    </div>
                    <div>
                      <span>Estimated wait</span>
                      <strong>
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
                    <p className="existing-visit-services">
                      With {existingVisit.assignedBarber.name || "your barber"}
                    </p>
                  ) : null}
                  {existingVisit.services.length ? (
                    <p className="existing-visit-services">{existingVisit.services.join(" · ")}</p>
                  ) : null}
                </section>
              ) : null}

              <div className="confirmation-actions">
                {existingVisitError ? null : (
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
            </section>
          </div>
        </main>
      );
    }

    return (
      <FeedbackState
        title="Unable to join queue"
        message={error.message}
        retry={() => {
          setError(null);
          submitted.current = false;
          setLoading(true);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }

  if (!confirmation) return null;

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
      <div className="phone-shell confirmation-shell lavender-aura-bg">
        <SilkBackdrop />
        <AppHeader salonSlug={salonSlug} />

        <div className="page-body confirmation-body">
          <div className="confirmation-content">
            <QueueCelebrationCrest />

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.14 }}
            >
              You're in the Queue!
            </motion.h1>
            <motion.p
              className="confirmation-subtitle"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.22 }}
            >
              Your token has been generated successfully.
            </motion.p>

            {/* 3D Spring Ticket Drop with Sheen Sweep */}
            <motion.div
              className="ticket-pass"
              initial={{ opacity: 0, y: 28, scale: 0.88, rotateX: 16 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
              transition={{ type: "spring", stiffness: 210, damping: 18, delay: 0.24 }}
            >
              <motion.span
                className="ticket-sheen"
                aria-hidden="true"
                initial={{ x: "-120%" }}
                animate={{ x: "220%" }}
                transition={{ duration: 1.15, delay: 0.55, ease: "easeInOut" }}
              />

              <div className="ticket-pass-head">
                <span className="ticket-pass-kicker">Your Token</span>
                <motion.strong
                  initial={{ scale: 0.72, opacity: 0 }}
                  animate={{ scale: [0.72, 1.08, 1], opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.38 }}
                >
                  #T-{String(confirmation.visit.tokenNumber).padStart(3, "0")}
                </motion.strong>
              </div>

              <div className="ticket-pass-divider" aria-hidden="true">
                <span className="ticket-notch is-left" />
                <span className="ticket-perforation" />
                <span className="ticket-notch is-right" />
              </div>

              <div className="confirmation-stats">
                <div className="confirmation-stat">
                  <span className="confirmation-stat-label">
                    <UsersIcon size={15} />
                    Position
                  </span>
                  <strong>{trackingError || trackingLoading ? "Updating…" : positionLabel}</strong>
                </div>
                <div className="confirmation-stat">
                  <span className="confirmation-stat-label">
                    <ClockIcon size={15} />
                    Estimated wait
                  </span>
                  <strong>{waitText}</strong>
                </div>
              </div>

              {confirmedServices.length > 0 ? (
                <div className="ticket-services">
                  <span className="ticket-services-label">Booked services</span>
                  <div className="ticket-services-list">
                    {confirmedServices.map((service, index) => (
                      <div key={`${service.name}-${index}`} className="ticket-service-row">
                        <span>{service.name}</span>
                        <span>₹{service.price}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </motion.div>

            {trackingError ? (
              <div className="tracking-update-note" role="status">
                <span>{trackingError}</span>
                <button type="button" onClick={() => setTrackingRefresh((value) => value + 1)}>
                  Retry
                </button>
              </div>
            ) : null}

            {trackingSaveWarning ? (
              <p className="tracking-update-note" role="status">
                {trackingSaveWarning}
              </p>
            ) : null}

            <motion.div
              className="confirmation-actions"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.45 }}
            >
              <button
                className="secondary-button share-tracking-button full-width"
                type="button"
                onClick={share}
              >
                <ShareIcon size={16} />
                <span>Share Tracking Link</span>
              </button>

              {shareMessage ? (
                <p className="share-feedback" role="status">
                  {shareMessage}
                </p>
              ) : null}

              <a
                className="secondary-button whatsapp-share-button full-width"
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
              >
                <span className="whatsapp-mark" aria-hidden="true">
                  <MessageCircleIcon size={16} />
                </span>
                <span>Share on WhatsApp</span>
              </a>

              <motion.button
                className="primary-button full-width cta-shimmer"
                type="button"
                onClick={() => navigate(`/q/${encodeURIComponent(confirmation.trackingToken)}`)}
                whileTap={{ scale: 0.985 }}
              >
                <span>View My Queue</span>
                <ArrowRightIcon size={17} />
              </motion.button>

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
