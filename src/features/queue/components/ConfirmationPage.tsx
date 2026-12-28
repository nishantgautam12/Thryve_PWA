import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { KineticLoader } from "../../../components/motion/QueueAnimations";
import { EASE_CALM, ScreenReveal } from "../../../components/motion/MotionPrimitives";
import { ArrowRightIcon, MessageCircleIcon, ShareIcon } from "../../../components/icons/Icons";
import { useJourney } from "../../../app/providers/JourneyProvider";
import { ApiError, setCustomerSessionVerified } from "../../../lib/api/client";
import { getCustomerMessage } from "../../../lib/api/customer-message";
import { formatInr } from "../../../lib/format";
import { bookingLookupApi } from "../../customer/api/booking-lookup.api";
import { getBookedName, rememberBookedName } from "../api/booked-name";
import { saveTrackingToken } from "../api/tracking-reference";
import type { TrackingVisit } from "../../../types/api";
import { isActiveVisitStatus } from "../../../types/api";
import { queueApi } from "../api/queue.api";
import { getVisitHeadline } from "../visit-status";
import { QueuePass } from "./QueuePass";
import { triggerHaptic } from "../../../lib/haptics";
import { useThemeColor } from "../../../lib/useThemeColor";
import { normalizeIndianMobile } from "../../../lib/phone";
import {
  getPushAvailability,
  requestPushPermission,
  savePushConsent,
  syncPushTokenForVisit,
} from "../../../lib/notifications/customer-push";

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
  const journeyPhone = journey.phone;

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
        rememberBookedName(result.visit.tokenNumber, result.visit.createdAt, journey.customerName);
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
    // This browser's own session or saved token comes first; the booked number covers visits
    // created in another browser.
    const findExistingVisit = async () => {
      const { visit } = await queueApi.myQueue(salonSlug);
      if (visit && isActiveVisitStatus(visit.status)) return visit;
      const phone = normalizeIndianMobile(journeyPhone);
      return phone ? (await bookingLookupApi.findActiveVisit(salonSlug, phone)).visit : null;
    };
    findExistingVisit()
      .then((visit) => {
        if (!active) return;
        if (visit && isActiveVisitStatus(visit.status)) {
          setExistingVisit(visit);
          return;
        }
        setExistingVisitError(
          "We couldn't load your active booking. Try again, reopen your saved tracking link, or ask the salon desk for help.",
        );
      })
      .catch((caught) => {
        if (active) {
          setExistingVisitError(getCustomerMessage(caught, "Your booking could not be loaded just now."));
        }
      })
      .finally(() => {
        if (active) setExistingVisitLoading(false);
      });
    return () => {
      active = false;
    };
  }, [error, salonSlug, journeyPhone, existingVisitAttempt]);

  const confirmation = journey.confirmation;
  const confirmationToken = confirmation?.trackingToken;
  useEffect(() => {
    if (!confirmation) return;
    setTrackingSaveWarning(
      saveTrackingToken(salonSlug, confirmation.trackingToken)
        ? ""
        : "This browser can't remember your booking. Share the link below with yourself to reopen it.",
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
        if (active) setPushSetupMessage("Turn alerts are on for this device.");
      })
      .catch((caught: unknown) => {
        console.warn("Unable to register queue alerts.", caught);
        if (active) {
          setPushSetupMessage("Alerts couldn't be turned on. You can still follow your turn in My Queue.");
        }
      });
    return () => {
      active = false;
    };
  }, [confirmationToken, journey.webPushConsent, salonSlug]);

  useEffect(() => {
    if (!confirmation) return;
    let active = true;
    setTrackingError("");
    queueApi
      .track(confirmation.trackingToken)
      .then((result) => {
        if (active) setTracking(result.visit);
      })
      .catch((caught) => {
        if (active) {
          setTrackingError(getCustomerMessage(caught, "Your live position is temporarily unavailable."));
        }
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
    window.addEventListener("online", refreshOnFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshOnFocus);
      window.removeEventListener("online", refreshOnFocus);
    };
  }, [confirmation]);

  function retryJoin() {
    setError(null);
    submitted.current = false;
    setLoading(true);
    setAttempt((value) => value + 1);
  }

  useThemeColor(error ? null : "#1f090f");

  if (loading) {
    return (
      <KineticLoader
        title="Saving your place"
        subtitle="This only takes a moment."
        ariaLabel="Joining queue"
      />
    );
  }

  if (error) {
    if (error.code === "ACTIVE_QUEUE_VISIT" || error.code === "ACTIVE_VISIT_EXISTS") {
      return (
        <main className="screen">
          <AppHeader backTo={`/s/${salonSlug}`} title={existingVisit?.salon?.name ?? "Your booking"} />
          <div className="wrap page-body reveal">
            <div className="page-heading">
              <h1 className="page-title">
                {existingVisitLoading ? "Finding your booking" : "You're already in the queue"}
              </h1>
              <p>
                {existingVisitLoading
                  ? "One moment please."
                  : "You can book again once this visit is finished."}
              </p>
            </div>

            {existingVisitError ? (
              <p className="notice-banner is-warn" role="alert">
                {existingVisitError}
              </p>
            ) : null}
            {existingVisitLoading ? <div className="skeleton" style={{ height: 220 }} /> : null}
            {existingVisit ? (
              <section aria-label="Existing active booking">
                <QueuePass
                  visit={existingVisit}
                  name={getBookedName(existingVisit.tokenNumber, existingVisit.joinedAt)}
                />
              </section>
            ) : null}

            <div className="action-stack">
              {existingVisitError ? (
                <button
                  className="primary-button full-width"
                  type="button"
                  disabled={existingVisitLoading}
                  onClick={() => setExistingVisitAttempt((value) => value + 1)}
                >
                  Try again
                </button>
              ) : (
                <button
                  className="primary-button full-width"
                  type="button"
                  disabled={existingVisitLoading}
                  onClick={() => navigate(`/s/${salonSlug}/queue`)}
                >
                  <span>View My Queue</span>
                  <ArrowRightIcon size={18} />
                </button>
              )}
              <button
                className="text-button full-width"
                type="button"
                onClick={() => navigate(`/s/${salonSlug}`)}
              >
                Back to Salon
              </button>
            </div>
          </div>
        </main>
      );
    }

    const incomplete = error.code === "MISSING_JOURNEY_DATA";
    return (
      <FeedbackState
        title={incomplete ? "Let's finish your booking" : "You haven't joined yet"}
        message={getCustomerMessage(error, "Something went wrong and your place wasn't saved. Please try again.")}
        retry={incomplete ? undefined : retryJoin}
        action={{
          label: incomplete ? "Choose services" : "Change my booking",
          onClick: () => navigate(`/s/${salonSlug}/services`),
        }}
      />
    );
  }

  if (!confirmation?.visit) return null;

  const booked = confirmation.visit;
  const passVisit = tracking ?? { tokenNumber: booked.tokenNumber, status: booked.status ?? "WAITING" };
  const trackingUrl = new URL(
    `/q/${encodeURIComponent(confirmation.trackingToken)}`,
    window.location.origin,
  ).toString();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Track my Thryve queue: ${trackingUrl}`,
  )}`;
  const canOfferAlerts =
    !pushSetupMessage && getPushAvailability() === "available" && pushPermission === "default";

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

  async function enableAlerts() {
    triggerHaptic(6);
    setPushEnablePending(true);
    try {
      const result = await requestPushPermission();
      if (typeof window.Notification === "function") setPushPermission(window.Notification.permission);
      if (result.granted) {
        savePushConsent(salonSlug, true);
        journey.setWebPushConsent(true);
      } else if (result.message) {
        setPushSetupMessage(result.message);
      }
    } catch {
      setPushSetupMessage("Alerts couldn't be turned on. You can still follow your turn in My Queue.");
    } finally {
      setPushEnablePending(false);
    }
  }

  return (
    <main className="screen on-dark is-stage">
      <AppHeader title={tracking?.salon?.name ?? "Booking confirmed"} />

      <div className="wrap page-body">
        <JourneySteps current="ticket" />

        <div className="page-heading is-centered">
          <h1 className="page-title">
            {tracking ? getVisitHeadline(tracking) : "You're in the queue"}
          </h1>
          <p>Here's your ticket. Your place updates by itself.</p>
        </div>

        <div className="ticket-slot">
          <motion.section
            aria-label="Your queue pass"
            initial={{ y: "-100%" }}
            animate={{ y: 0 }}
            transition={{ duration: 0.9, delay: 0.15, ease: EASE_CALM }}
          >
            <QueuePass visit={passVisit} name={getBookedName(booked.tokenNumber, booked.createdAt)} />
          </motion.section>
        </div>

        {trackingError ? (
          <div className="notice-banner" role="status">
            <span>{trackingError}</span>
            <button type="button" onClick={() => setTrackingRefresh((value) => value + 1)}>
              Retry
            </button>
          </div>
        ) : null}
        {trackingSaveWarning ? (
          <p className="notice-banner is-warn" role="status">
            {trackingSaveWarning}
          </p>
        ) : null}

        <ScreenReveal delay={0.2} className="action-stack">
          <button
            className="primary-button full-width"
            type="button"
            onClick={() => {
              triggerHaptic(8);
              navigate(`/q/${encodeURIComponent(confirmation.trackingToken)}`);
            }}
          >
            <span>View My Queue</span>
            <ArrowRightIcon size={18} />
          </button>
          {canOfferAlerts ? (
            <button
              className="secondary-button full-width"
              type="button"
              disabled={pushEnablePending}
              onClick={() => void enableAlerts()}
            >
              {pushEnablePending ? "Turning on…" : "Alert me when it's my turn"}
            </button>
          ) : null}
          {pushSetupMessage ? (
            <p className="quiet is-centered" role="status">{pushSetupMessage}</p>
          ) : null}
        </ScreenReveal>

        {booked.services?.length ? (
          <section className="panel receipt" aria-label="Booked services">
            <ul className="line-items">
              {booked.services.map((service, index) => (
                <li key={`${service.name}-${index}`}>
                  <span>{service.name}</span>
                  <strong className="tabular">{formatInr(service.price)}</strong>
                </li>
              ))}
            </ul>
            {booked.serviceTotal !== undefined ? (
              <p className="line-total">
                <span>Total</span>
                <strong className="tabular">{formatInr(booked.serviceTotal)}</strong>
              </p>
            ) : null}
          </section>
        ) : null}

        <div className="button-row">
          <button className="secondary-button" type="button" onClick={share}>
            <ShareIcon size={17} />
            <span>Share Tracking Link</span>
          </button>
          <a className="secondary-button" href={whatsappUrl} target="_blank" rel="noreferrer">
            <MessageCircleIcon size={17} />
            <span>WhatsApp</span>
          </a>
        </div>
        {shareMessage ? (
          <p className="quiet is-centered" role="status">
            {shareMessage}
          </p>
        ) : null}
        <button className="text-button full-width" type="button" onClick={backToSalon}>
          Back to Salon
        </button>
      </div>
    </main>
  );
}
