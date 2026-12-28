import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { ScreenReveal } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  CheckIcon,
  InfoCircleIcon,
  MessageCircleIcon,
  NoteIcon,
  PhoneIcon,
  UserIcon,
} from "../../../components/icons/Icons";
import { useJourney } from "../../../app/providers/JourneyProvider";
import { servicesApi } from "../../services/api/services.api";
import { isActiveVisitStatus, type QueueAvailability, type SalonService } from "../../../types/api";
import { ApiError, isCustomerSessionVerified } from "../../../lib/api/client";
import { normalizeIndianMobile } from "../../../lib/phone";
import { salonApi } from "../../salon/api/salon.api";
import { queueApi } from "../../queue/api/queue.api";
import { triggerHaptic } from "../../../lib/haptics";
import {
  getPushAvailability,
  getPushAvailabilityMessage,
  requestPushPermission,
  savePushConsent,
} from "../../../lib/notifications/customer-push";

import { MobileVerification, type VerifiedMobile } from "./MobileVerification";

type FieldErrors = { name?: string; phone?: string };

function getQueueStatusMessage(availability: QueueAvailability) {
  switch (availability.status) {
    case "PAUSED":
      return "Queue temporarily paused. The salon is not accepting new entries right now.";
    case "CLOSED": {
      if (!availability.nextOpeningAt) return "The salon is closed right now. Please check back later.";
      try {
        const nextOpening = new Intl.DateTimeFormat("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
          timeZone: availability.timezone,
        }).format(new Date(availability.nextOpeningAt));
        return `The salon is closed right now. Next opening: ${nextOpening}.`;
      } catch {
        return "The salon is closed right now. Please check back later.";
      }
    }
    case "INACTIVE":
      return "This salon is inactive and cannot accept queue entries.";
    case "NO_ACTIVE_BARBER":
      return "No barber is currently available to take queue entries.";
    case "OPEN":
      return "";
  }
}

function getQueueButtonLabel(status: QueueAvailability["status"] | undefined) {
  switch (status) {
    case "OPEN":
      return "Join Queue";
    case "PAUSED":
      return "Queue paused";
    case "CLOSED":
      return "Queue closed";
    case "INACTIVE":
      return "Salon unavailable";
    case "NO_ACTIVE_BARBER":
      return "No barber available";
    default:
      return "Queue unavailable";
  }
}

export function DetailsPage() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
  const journey = useJourney();
  const [services, setServices] = useState<SalonService[]>([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesError, setServicesError] = useState<ApiError | null>(null);
  const [queueAvailability, setQueueAvailability] = useState<QueueAvailability | null>(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState<ApiError | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [name, setName] = useState(journey.customerName);
  const [phone, setPhone] = useState(journey.phone);
  const [notes, setNotes] = useState(journey.notes);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [existingQueueCheck, setExistingQueueCheck] = useState(false);
  const [existingQueueError, setExistingQueueError] = useState("");
  const [existingQueueRefresh, setExistingQueueRefresh] = useState(0);
  const [pushPermissionPending, setPushPermissionPending] = useState(false);
  const [pushConsentMessage, setPushConsentMessage] = useState("");
  const [verificationOpen, setVerificationOpen] = useState(false);
  const pushAvailability = getPushAvailability();
  const sessionVerified = isCustomerSessionVerified() || Boolean(journey.verifiedPhone);

  useEffect(() => {
    let active = true;
    setExistingQueueCheck(true);
    queueApi
      .myQueue(salonSlug)
      .then(({ visit }) => {
        if (active && visit && isActiveVisitStatus(visit.status)) {
          navigate(`/s/${salonSlug}/queue`, { replace: true });
        }
      })
      .catch((caught) => {
        if (!active) return;
        setExistingQueueError(
          caught instanceof ApiError
            ? `Unable to check your current queue entry: ${caught.message}`
            : "Unable to check your current queue entry. Retry before continuing.",
        );
      })
      .finally(() => {
        if (active) setExistingQueueCheck(false);
      });
    return () => {
      active = false;
    };
  }, [salonSlug, navigate, existingQueueRefresh]);

  useEffect(() => {
    let active = true;
    setServicesLoading(true);
    setServicesError(null);
    servicesApi
      .list(salonSlug)
      .then((result) => {
        if (active) setServices(result.services.filter((service) => service.active));
      })
      .catch((error) => {
        if (active) {
          setServicesError(
            error instanceof ApiError
              ? error
              : new ApiError("REQUEST_FAILED", "Unable to verify your selected services.", 0),
          );
        }
      })
      .finally(() => {
        if (active) setServicesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [salonSlug, refresh]);

  useEffect(() => {
    let active = true;
    setQueueLoading(true);
    setQueueError(null);
    setQueueAvailability(null);
    salonApi
      .availability(salonSlug)
      .then((result) => {
        if (active) setQueueAvailability(result);
      })
      .catch((error) => {
        if (active) {
          setQueueError(
            error instanceof ApiError
              ? error
              : new ApiError("REQUEST_FAILED", "Unable to check queue availability.", 0),
          );
        }
      })
      .finally(() => {
        if (active) setQueueLoading(false);
      });
    return () => {
      active = false;
    };
  }, [salonSlug, refresh]);

  useEffect(() => {
    if (pushAvailability !== "available" && journey.webPushConsent) {
      journey.setWebPushConsent(false);
      savePushConsent(salonSlug, false);
    }
  }, [journey, pushAvailability, salonSlug]);

  const selectedServices = services.filter((service) => journey.selectedIds.includes(service.id));
  const selectedTotal = selectedServices.reduce((sum, service) => sum + service.price, 0);
  const selectedDuration = selectedServices.reduce(
    (sum, service) => sum + service.estimatedDuration,
    0,
  );

  function updateCustomerDetails(next: { customerName?: string; phone?: string; notes?: string }) {
    const updated = {
      customerName: next.customerName ?? name,
      phone: next.phone ?? phone,
      notes: next.notes ?? notes,
    };
    journey.setCustomerDetails(updated);
    if (next.customerName !== undefined) setName(next.customerName);
    if (next.phone !== undefined) setPhone(next.phone);
    if (next.notes !== undefined) setNotes(next.notes);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (
      servicesLoading ||
      existingQueueCheck ||
      Boolean(existingQueueError) ||
      servicesError ||
      queueLoading ||
      queueError ||
      !queueAvailability?.acceptingEntries ||
      selectedServices.length !== journey.selectedIds.length ||
      !selectedServices.length
    ) {
      return;
    }

    const nextErrors: FieldErrors = {};
    if (!name.trim()) nextErrors.name = "Enter your full name.";
    else if (name.trim().length > 120) nextErrors.name = "Your name must be 120 characters or fewer.";
    if (!normalizeIndianMobile(phone)) {
      nextErrors.phone = "Enter a valid 10-digit Indian mobile number.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      triggerHaptic([12, 24, 12]);
      return;
    }

    triggerHaptic(12);
    journey.setCustomerDetails({
      customerName: name.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
    });
    // A returning session may be verified without this tab knowing the number; the backend
    // then confirms the match and the confirmation step handles a mismatch.
    const verifiedAnotherNumber =
      Boolean(journey.verifiedPhone) && normalizeIndianMobile(phone) !== journey.verifiedPhone;
    if (!sessionVerified || verifiedAnotherNumber) {
      setVerificationOpen(true);
      return;
    }
    navigate(`/s/${salonSlug}/confirmation`);
  }

  function handleVerified(result: VerifiedMobile) {
    setVerificationOpen(false);
    journey.setVerifiedPhone(result.phone);
    setPhone(result.phone);
    const hasActiveVisit = result.visit && isActiveVisitStatus(result.visit.status);
    navigate(`/s/${salonSlug}/${hasActiveVisit ? "queue" : "confirmation"}`, {
      replace: Boolean(hasActiveVisit),
    });
  }

  const isSubmitDisabled =
    servicesLoading ||
    existingQueueCheck ||
    Boolean(existingQueueError) ||
    Boolean(servicesError) ||
    queueLoading ||
    Boolean(queueError) ||
    !queueAvailability?.acceptingEntries ||
    selectedServices.length !== journey.selectedIds.length ||
    !selectedServices.length;

  return (
    <main className="screen details-screen">
      <div className="phone-shell details-shell has-sticky-action">
        <AppHeader
          backTo={`/s/${salonSlug}/services`}
          salonSlug={salonSlug}
          title="Your Details"
        />

        <form className="details-form" onSubmit={submit} noValidate>
          <div className="page-body details-body">
            <JourneySteps current="details" />

            <ScreenReveal className="page-heading">
              <h1>Your Details</h1>
              <p>We'll use this to manage your queue.</p>
            </ScreenReveal>

            {selectedServices.length > 0 ? (
              <ScreenReveal delay={0.04}>
                <section className="selection-review" aria-label="Your Selection">
                  <div className="selection-review-head">
                    <div>
                      <h2>Your Selection</h2>
                      <span className="tabular">
                        {selectedServices.length} service{selectedServices.length === 1 ? "" : "s"} ·{" "}
                        {selectedDuration} mins
                      </span>
                    </div>
                    <button
                      type="button"
                      className="inline-link"
                      onClick={() => navigate(`/s/${salonSlug}/services`)}
                    >
                      Edit
                    </button>
                  </div>
                  <div className="selection-review-items">
                    {selectedServices.map((service) => (
                      <div className="review-service" key={service.id}>
                        <span>{service.name}</span>
                        <strong className="tabular">₹{service.price}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="review-total">
                    <span>Estimated total</span>
                    <strong className="tabular">₹{selectedTotal}</strong>
                  </div>
                </section>
              </ScreenReveal>
            ) : null}

            {existingQueueCheck ? (
              <p className="notice-banner">Checking your current queue entry…</p>
            ) : null}
            {existingQueueError ? (
              <p className="notice-banner is-error" role="alert">
                <span>{existingQueueError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setExistingQueueError("");
                    setExistingQueueRefresh((v) => v + 1);
                  }}
                >
                  Retry
                </button>
              </p>
            ) : null}
            {queueLoading ? (
              <p className="notice-banner">
                Checking whether the salon is accepting queue entries…
              </p>
            ) : null}
            {queueError ? (
              <p role="alert" className="notice-banner is-error">
                <span>{queueError.message}</span>
                <button type="button" onClick={() => setRefresh((v) => v + 1)}>
                  Retry
                </button>
              </p>
            ) : null}
            {queueAvailability && !queueAvailability.acceptingEntries ? (
              <p role="status" className="notice-banner is-warn">
                {getQueueStatusMessage(queueAvailability)}
              </p>
            ) : null}

            <ScreenReveal delay={0.07} className="form-stack">
              <label className="field-group">
                <span className="field-label">
                  Full Name <b>*</b>
                </span>
                <div className={`input-wrap ${errors.name ? "error" : name.trim() ? "valid" : ""}`}>
                  <span className="input-icon" aria-hidden="true">
                    <UserIcon size={17} />
                  </span>
                  <input
                    value={name}
                    onChange={(event) => {
                      updateCustomerDetails({ customerName: event.target.value });
                      if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                    }}
                    placeholder="Enter your name"
                    autoComplete="name"
                    maxLength={121}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? "name-error" : undefined}
                  />
                  {name.trim() && !errors.name ? (
                    <span className="input-valid-badge" aria-hidden="true">
                      <CheckIcon size={13} />
                    </span>
                  ) : null}
                </div>
                {errors.name ? (
                  <small className="field-error" id="name-error" role="alert">
                    {errors.name}
                  </small>
                ) : null}
              </label>

              <label className="field-group">
                <span className="field-label">
                  Mobile Number <b>*</b>
                </span>
                <div
                  className={`input-wrap ${
                    errors.phone ? "error" : normalizeIndianMobile(phone) ? "valid" : ""
                  }`}
                >
                  <span className="input-icon" aria-hidden="true">
                    <PhoneIcon size={17} />
                  </span>
                  <input
                    value={phone}
                    onChange={(event) => {
                      updateCustomerDetails({ phone: event.target.value });
                      if (errors.phone) setErrors((current) => ({ ...current, phone: undefined }));
                    }}
                    placeholder="+91 98200 00000"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={24}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? "phone-error" : undefined}
                  />
                  {normalizeIndianMobile(phone) && !errors.phone ? (
                    <span className="input-valid-badge" aria-hidden="true">
                      <CheckIcon size={13} />
                    </span>
                  ) : null}
                </div>
                {errors.phone ? (
                  <small className="field-error" id="phone-error" role="alert">
                    {errors.phone}
                  </small>
                ) : null}
              </label>

              <label className="whatsapp-switch-row" htmlFor="whatsapp-consent">
                <span className="whatsapp-switch-copy">
                  <span className="whatsapp-mark" aria-hidden="true">
                    <MessageCircleIcon size={16} />
                  </span>
                  <span>
                    <strong className="whatsapp-consent-text">Save queue contact preference</strong>
                    <small className="whatsapp-consent-sub">
                      Automated WhatsApp alerts aren’t active. Share your tracking link free on WhatsApp after joining.
                    </small>
                  </span>
                </span>
                <span className="switch-control">
                  <input
                    type="checkbox"
                    className="whatsapp-switch-input"
                    checked={journey.whatsappConsent}
                    onChange={(event) => {
                      triggerHaptic(6);
                      journey.setWhatsappConsent(event.target.checked);
                    }}
                    id="whatsapp-consent"
                  />
                  <span className="switch-track" aria-hidden="true">
                    <span className="switch-thumb" />
                  </span>
                </span>
              </label>

              {pushAvailability === "available" ? (
                <label className="whatsapp-switch-row" htmlFor="webpush-consent">
                  <span className="whatsapp-switch-copy">
                    <span className="whatsapp-mark" aria-hidden="true">
                      <InfoCircleIcon size={16} />
                    </span>
                    <span>
                      <strong className="whatsapp-consent-text">Get queue alerts on this device</strong>
                      <small className="whatsapp-consent-sub">
                        Allow notifications for this salon visit
                      </small>
                    </span>
                  </span>
                  <span className="switch-control">
                    <input
                      type="checkbox"
                      className="whatsapp-switch-input"
                      checked={journey.webPushConsent}
                      disabled={pushPermissionPending}
                      onChange={async (event) => {
                        triggerHaptic(6);
                        if (!event.target.checked) {
                          journey.setWebPushConsent(false);
                          savePushConsent(salonSlug, false);
                          setPushConsentMessage("");
                          return;
                        }
                        setPushPermissionPending(true);
                        try {
                          const result = await requestPushPermission();
                          journey.setWebPushConsent(result.granted);
                          savePushConsent(salonSlug, result.granted);
                          setPushConsentMessage(
                            result.message ?? (result.granted ? "Queue alerts are enabled on this device." : ""),
                          );
                        } catch (error) {
                          journey.setWebPushConsent(false);
                          savePushConsent(salonSlug, false);
                          setPushConsentMessage(
                            error instanceof Error
                              ? error.message
                              : "Push alerts could not be enabled. You can still follow your queue in My Queue.",
                          );
                        } finally {
                          setPushPermissionPending(false);
                        }
                      }}
                      id="webpush-consent"
                    />
                    <span className="switch-track" aria-hidden="true">
                      <span className="switch-thumb" />
                    </span>
                  </span>
                </label>
              ) : (
                <p className="notice-banner" role="note">
                  {getPushAvailabilityMessage(pushAvailability)}
                </p>
              )}
              {pushConsentMessage ? (
                <p className="notice-banner" role="status">{pushConsentMessage}</p>
              ) : null}

              <label className="field-group notes-field">
                <span className="field-label">
                  Notes <em>(Optional)</em>
                </span>
                <div className="textarea-wrap">
                  <span className="textarea-icon" aria-hidden="true">
                    <NoteIcon size={16} />
                  </span>
                  <textarea
                    value={notes}
                    onChange={(event) => updateCustomerDetails({ notes: event.target.value })}
                    placeholder="e.g. preferred barber, specific style"
                    maxLength={500}
                    rows={3}
                  />
                </div>
                <small className="notes-counter tabular">{notes.length}/500</small>
              </label>

              <div className="privacy-note">
                <InfoCircleIcon size={16} />
                <p>
                  {sessionVerified
                    ? "We'll use your number only for your booking and queue updates."
                    : "We'll verify this number with a one-time SMS code, then use it only for your booking and queue updates."}
                </p>
              </div>
            </ScreenReveal>
          </div>

          <div className="sticky-bottom-dock">
            <motion.button
              className="primary-button full-width"
              type="submit"
              disabled={isSubmitDisabled}
              whileTap={isSubmitDisabled ? undefined : { scale: 0.98 }}
            >
              <span>
                {queueLoading
                  ? "Checking availability…"
                  : getQueueButtonLabel(queueAvailability?.status)}
              </span>
              <ArrowRightIcon size={17} />
            </motion.button>
          </div>
        </form>

        <BottomSheet
          open={verificationOpen}
          onClose={() => setVerificationOpen(false)}
          title="Verify your mobile"
          subtitle="One quick check before you join the queue."
        >
          <MobileVerification
            salonSlug={salonSlug}
            initialPhone={phone}
            onVerified={handleVerified}
          />
        </BottomSheet>
      </div>
    </main>
  );
}
