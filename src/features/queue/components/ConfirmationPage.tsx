import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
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
      setError(new ApiError("MISSING_JOURNEY_DATA", "Complete service and customer details before joining.", 400));
      setLoading(false);
      return;
    }

    submitted.current = true;
    queueApi.join(salonSlug, {
      customerName: journey.customerName,
      phone: journey.phone,
      notes: journey.notes || undefined,
      serviceIds: journey.selectedIds,
      notificationConsent: { webPush: false, whatsapp: journey.whatsappConsent, sms: false },
    }, journey.joinIdempotencyKey)
      .then((result) => journey.setConfirmation(result))
      .catch((caught) => setError(caught instanceof ApiError
        ? caught
        : new ApiError("REQUEST_FAILED", "Queue join failed.", 0)))
      .finally(() => setLoading(false));
  }, [journey, salonSlug, attempt]);

  useEffect(() => {
    if (error?.code !== "ACTIVE_QUEUE_VISIT" && error?.code !== "ACTIVE_VISIT_EXISTS") return;
    let active = true;
    setExistingVisitError("");
    setExistingVisitLoading(true);
    queueApi.myQueue(salonSlug)
      .then(({ visit }) => {
        if (!active) return;
        if (visit && isActiveVisitStatus(visit.status)) {
          setExistingVisit(visit);
          return;
        }
        setExistingVisitError("This browser session could not securely retrieve the active booking. Return to the salon or contact the salon for help.");
      })
      .catch((caught) => {
        if (active) setExistingVisitError(caught instanceof ApiError
          ? caught.message
          : "Your current queue details could not be loaded.");
      })
      .finally(() => { if (active) setExistingVisitLoading(false); });
    return () => { active = false; };
  }, [error, salonSlug, navigate]);

  const confirmation = journey.confirmation;
  useEffect(() => {
    if (!confirmation) return;
    setTrackingSaveWarning(saveTrackingToken(salonSlug, confirmation.trackingToken)
      ? ""
      : "This browser could not save your tracking link. Keep or share the link below to reopen My Queue.");
  }, [confirmation, salonSlug]);

  useEffect(() => {
    if (!confirmation) return;
    let active = true;
    setTrackingLoading(true);
    setTrackingError("");
    queueApi.track(confirmation.trackingToken)
      .then((result) => { if (active) setTracking(result.visit); })
      .catch((caught) => {
        if (active) setTrackingError(caught instanceof ApiError ? caught.message : "Live position is temporarily unavailable.");
      })
      .finally(() => { if (active) setTrackingLoading(false); });
    return () => { active = false; };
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
      <main className="feedback-page">
        <div className="feedback-card">
          <div className="loader" aria-label="Joining queue" />
          <h1>Joining the queue</h1>
          <p>Sending your selected services and details to the salon…</p>
        </div>
      </main>
    );
  }
  if (error) {
    if (error.code === "ACTIVE_QUEUE_VISIT" || error.code === "ACTIVE_VISIT_EXISTS") {
      return (
        <main className="screen conflict-screen">
          <div className="phone-shell conflict-shell">
            <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Current booking" />
            <section className="active-booking-content">
              <motion.p className="eyebrow" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>CURRENT BOOKING</motion.p>
              <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>{existingVisitLoading ? "Finding your current booking" : "You're already in the queue"}</motion.h1>
              <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>{existingVisitLoading
                ? "Retrieving your active visit securely…"
                : "Follow your current booking below. You can book again once this visit is finished."}</motion.p>
              {existingVisitError ? (
                <motion.p className="queue-availability-note" role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                  {existingVisitError} Return to the salon or contact the salon for help.
                </motion.p>
              ) : null}
              {existingVisit ? (
                <motion.section className="existing-visit-summary" aria-label="Existing active booking" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                  <div className="existing-visit-salon">
                    <span>Salon</span>
                    <strong>{existingVisit.salon?.name ?? "Salon"}</strong>
                  </div>
                  <span className={`tracking-status status-${existingVisit.status.toLowerCase()}`}>
                    {getExistingVisitStatus(existingVisit.status)}
                  </span>
                  <div className="existing-visit-token">
                    <span>Queue token</span>
                    <strong>#T-{String(existingVisit.tokenNumber).padStart(3, "0")}</strong>
                  </div>
                  <div className="existing-visit-metrics">
                    <div>
                      <span>Position</span>
                      <strong>{existingVisit.queuePosition ?? "Unavailable"}</strong>
                      {existingVisit.customersAhead !== null ? (
                        <span>{existingVisit.customersAhead} {existingVisit.customersAhead === 1 ? "customer" : "customers"} ahead</span>
                      ) : null}
                    </div>
                    <div>
                      <span>Estimated wait</span>
                      <strong>{existingVisit.waitEstimateAvailable
                        ? existingVisit.estimatedWait.minMinutes === existingVisit.estimatedWait.maxMinutes
                          ? `${existingVisit.estimatedWait.minMinutes} mins`
                          : `${existingVisit.estimatedWait.minMinutes}–${existingVisit.estimatedWait.maxMinutes} mins`
                        : "Unavailable"}</strong>
                    </div>
                  </div>
                  {existingVisit.assignedBarber ? (
                    <p className="existing-visit-services">With {existingVisit.assignedBarber.name || "your barber"}</p>
                  ) : null}
                  {existingVisit.services.length ? (
                    <p className="existing-visit-services">{existingVisit.services.join(" · ")}</p>
                  ) : null}
                </motion.section>
              ) : null}
              {existingVisitError ? null : (
                <motion.button className="primary-button full-width" type="button" onClick={() => navigate(`/s/${salonSlug}/queue`)} whileHover={{ boxShadow: "0 8px 24px rgba(90,125,110,0.3)" }} whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
                  View My Queue <span aria-hidden="true">→</span>
                </motion.button>
              )}
              <motion.button className="secondary-button full-width" type="button" onClick={() => navigate(`/s/${salonSlug}`)} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>Back to Salon</motion.button>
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
  const trackingUrl = new URL(`/q/${encodeURIComponent(confirmation.trackingToken)}`, window.location.origin).toString();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`Track my Thryve queue: ${trackingUrl}`)}`;
  const positionLabel = tracking?.queuePosition !== null && tracking?.queuePosition !== undefined
    ? tracking.queuePosition
    : tracking?.status === "ASSIGNED" || tracking?.status === "IN_PROGRESS"
      ? "Assigned"
      : tracking?.status === "COMPLETED"
        ? "Complete"
        : "—";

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
      <div className="phone-shell confirmation-shell">
        <AppHeader salonSlug={salonSlug} />
        <motion.div className="confirmation-content" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <motion.div className="ticket-mark" aria-hidden="true" initial={{ scale: 0.5, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.2 }}>
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M6 4h12a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6V6a2 2 0 0 1 2-2Z" />
              <path d="M12 7v2m0 2v2m0 2v2" />
            </svg>
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>You're in the Queue!</motion.h1>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>Your token has been generated successfully.</motion.p>
          <motion.div className="token-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
            <span>Your token</span>
            <strong>#T-{String(confirmation.visit.tokenNumber).padStart(3, "0")}</strong>
          </motion.div>
          <motion.div className="confirmation-stats" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
            <div>
              <span aria-hidden="true">♙</span>
              <p>Position</p>
              <strong>{trackingError || trackingLoading ? "Updating…" : positionLabel}</strong>
            </div>
            <div>
              <span aria-hidden="true">◷</span>
              <p>Estimated wait</p>
              <strong>
                {waitUnavailable
                  ? "Unavailable"
                  : wait.minMinutes === wait.maxMinutes
                  ? `${wait.minMinutes} mins`
                  : `${wait.minMinutes}–${wait.maxMinutes} mins`}
              </strong>
            </div>
          </motion.div>
          {trackingError ? (
            <motion.div className="tracking-update-note" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
              <span>{trackingError}</span>
              <button type="button" onClick={() => setTrackingRefresh((value) => value + 1)}>Retry</button>
            </motion.div>
          ) : null}
          {trackingSaveWarning ? <motion.p className="tracking-update-note" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>{trackingSaveWarning}</motion.p> : null}
          <motion.button className="secondary-button share-tracking-button full-width" type="button" onClick={share} whileHover={{ background: "var(--color-secondary-light)", borderColor: "var(--color-secondary)" }} whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>↗ Share Tracking Link</motion.button>
          {shareMessage ? <motion.p className="share-feedback" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{shareMessage}</motion.p> : null}
          <motion.a className="secondary-button whatsapp-share-button full-width" href={whatsappUrl} target="_blank" rel="noreferrer" whileHover={{ background: "var(--color-success-light)", borderColor: "var(--color-success)" }} whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}>
            <span aria-hidden="true">◉</span> Share on WhatsApp
          </motion.a>
          <motion.button className="primary-button full-width" type="button" onClick={() => navigate(`/q/${encodeURIComponent(confirmation.trackingToken)}`)} whileHover={{ boxShadow: "0 8px 24px rgba(90,125,110,0.3)" }} whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}>
            View My Queue <span aria-hidden="true">→</span>
          </motion.button>
          <motion.button className="text-button full-width" type="button" onClick={backToSalon} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }}>⌂ Back to Salon</motion.button>
        </motion.div>
      </div>
    </main>
  );
}