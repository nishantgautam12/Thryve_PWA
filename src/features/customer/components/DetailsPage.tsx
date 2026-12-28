import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AppHeader } from "../../../components/layout/AppHeader";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { ArrowRightIcon, CheckIcon } from "../../../components/icons/Icons";
import { useJourney } from "../../../app/providers/JourneyProvider";
import { servicesApi } from "../../services/api/services.api";
import { isActiveVisitStatus, type QueueAvailability, type SalonService } from "../../../types/api";
import { ApiError } from "../../../lib/api/client";
import { getCustomerMessage } from "../../../lib/api/customer-message";
import { formatInr, formatMinutes } from "../../../lib/format";
import { normalizeIndianMobile } from "../../../lib/phone";
import { salonApi } from "../../salon/api/salon.api";
import { queueApi } from "../../queue/api/queue.api";
import { triggerHaptic } from "../../../lib/haptics";
import { useReconnect } from "../../../lib/useOnline";
import {
  getPushAvailability,
  requestPushPermission,
  savePushConsent,
} from "../../../lib/notifications/customer-push";

type FieldErrors = { name?: string; phone?: string };

function getQueueStatusMessage(availability: QueueAvailability) {
  switch (availability.status) {
    case "PAUSED":
      return "Queue temporarily paused. The salon isn't taking new customers right now.";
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
      return "This salon isn't taking bookings at the moment.";
    case "NO_ACTIVE_BARBER":
      return "No barber is currently available. Please check back shortly.";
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
  const [startedWithNote] = useState(() => Boolean(journey.notes));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [existingQueueCheck, setExistingQueueCheck] = useState(false);
  const [existingQueueError, setExistingQueueError] = useState("");
  const [existingQueueRefresh, setExistingQueueRefresh] = useState(0);
  const [pushPermissionPending, setPushPermissionPending] = useState(false);
  const [pushConsentMessage, setPushConsentMessage] = useState("");
  const pushAvailability = getPushAvailability();
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);

  function reload() {
    setExistingQueueError("");
    setExistingQueueRefresh((value) => value + 1);
    setRefresh((value) => value + 1);
  }
  useReconnect(reload);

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
          getCustomerMessage(caught, "We couldn't check whether you already have a booking here."),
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
      (nextErrors.name ? nameInput : phoneInput).current?.focus();
      return;
    }

    triggerHaptic(12);
    journey.setCustomerDetails({
      customerName: name.trim(),
      phone: phone.trim(),
      notes: notes.trim(),
    });
    navigate(`/s/${salonSlug}/confirmation`);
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

  const loadError = existingQueueError
    ? existingQueueError
    : servicesError || queueError
      ? getCustomerMessage(servicesError ?? queueError, "We couldn't load the latest details. Please try again.")
      : "";
  const servicesMissing =
    !servicesLoading && !servicesError && selectedServices.length !== journey.selectedIds.length;
  const nothingSelected = journey.selectedIds.length === 0;
  const checking = servicesLoading || queueLoading || existingQueueCheck;

  return (
    <main className="screen details-screen">
      <AppHeader backTo={`/s/${salonSlug}/services`} salonSlug={salonSlug} title="Your details" />

      <form className="screen-form" onSubmit={submit} noValidate>
        <div className="wrap page-body reveal">
          <JourneySteps current="details" />
          <div className="page-heading">
            <h1 className="page-title">Who's joining the queue?</h1>
            <p>Just a name and a mobile number.</p>
          </div>

          {loadError ? (
            <p className="notice-banner is-error" role="alert">
              <span>{loadError}</span>
              <button type="button" onClick={reload}>
                Retry
              </button>
            </p>
          ) : null}
          {queueAvailability && !queueAvailability.acceptingEntries ? (
            <p role="status" className="notice-banner is-warn">
              {getQueueStatusMessage(queueAvailability)}
            </p>
          ) : null}

          <div className="form-stack">
            <label className="field-group">
              <span className="field-label">Full name</span>
              <div className={`input-wrap ${errors.name ? "error" : ""}`}>
                <input
                  ref={nameInput}
                  value={name}
                  onChange={(event) => {
                    updateCustomerDetails({ customerName: event.target.value });
                    if (errors.name) setErrors((current) => ({ ...current, name: undefined }));
                  }}
                  placeholder="Enter your name"
                  autoComplete="name"
                  autoCapitalize="words"
                  enterKeyHint="next"
                  maxLength={121}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "name-error" : undefined}
                />
              </div>
              {errors.name ? (
                <small className="field-error" id="name-error" role="alert">
                  {errors.name}
                </small>
              ) : null}
            </label>

            <label className="field-group">
              <span className="field-label">Mobile number</span>
              <div className={`input-wrap ${errors.phone ? "error" : ""}`}>
                <input
                  ref={phoneInput}
                  value={phone}
                  onChange={(event) => {
                    updateCustomerDetails({ phone: event.target.value });
                    if (errors.phone) setErrors((current) => ({ ...current, phone: undefined }));
                  }}
                  placeholder="+91 98200 00000"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="done"
                  maxLength={24}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? "phone-error" : "phone-hint"}
                />
                {normalizeIndianMobile(phone) && !errors.phone ? (
                  <CheckIcon className="input-valid" size={18} strokeWidth={2.4} />
                ) : null}
              </div>
              {errors.phone ? (
                <small className="field-error" id="phone-error" role="alert">
                  {errors.phone}
                </small>
              ) : (
                <small className="field-hint" id="phone-hint">
                  Lets you find your place in the queue from any phone.
                </small>
              )}
            </label>
          </div>

          <section aria-label="Your Selection">
            <div className="section-heading">
              <h2>Your services</h2>
              {nothingSelected ? null : <button
                type="button"
                className="inline-link"
                onClick={() => navigate(`/s/${salonSlug}/services`)}
              >
                Edit
              </button>}
            </div>
            {nothingSelected ? (
              <p className="quiet">Choose at least one service to join the queue.</p>
            ) : servicesLoading ? (
              <div className="skeleton" style={{ height: 88 }} />
            ) : (
              <div className="panel receipt">
                {servicesMissing ? (
                  <p className="notice-banner is-warn" role="alert">
                    Some services you picked are no longer offered. Tap Edit to update your selection.
                  </p>
                ) : null}
                <ul className="line-items">
                  {selectedServices.map((service) => (
                    <li key={service.id}>
                      <span>{service.name}</span>
                      <strong className="tabular">{formatInr(service.price)}</strong>
                    </li>
                  ))}
                </ul>
                <p className="line-total">
                  <span className="tabular">Total, about {formatMinutes(selectedDuration)}</span>
                  <strong className="tabular">{formatInr(selectedTotal)}</strong>
                </p>
              </div>
            )}
          </section>

          <section aria-label="Staying in touch">
            <div className="section-heading">
              <h2>Staying in touch</h2>
            </div>
            <div className="panel">
              {pushAvailability === "available" ? (
                <label className="switch-row">
                  <span>
                    <strong>Turn alerts</strong>
                    <small>Notify me on this device as my turn approaches</small>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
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
                        setPushConsentMessage(result.message ?? "");
                      } catch {
                        journey.setWebPushConsent(false);
                        savePushConsent(salonSlug, false);
                        setPushConsentMessage(
                          "Alerts couldn't be turned on. You can still follow your turn in My Queue.",
                        );
                      } finally {
                        setPushPermissionPending(false);
                      }
                    }}
                  />
                </label>
              ) : null}
              {pushConsentMessage ? (
                <p className="field-hint" role="status">{pushConsentMessage}</p>
              ) : null}
              <label className="switch-row">
                <span>
                  <strong>WhatsApp</strong>
                  <small>The salon may contact me on WhatsApp about this visit</small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={journey.whatsappConsent}
                  onChange={(event) => {
                    triggerHaptic(6);
                    journey.setWhatsappConsent(event.target.checked);
                  }}
                />
              </label>
            </div>
          </section>

          <details className="more-options" open={startedWithNote}>
            <summary>Add a note for the salon</summary>
            <label className="field-group">
              <span className="field-label">Note for the salon</span>
              <textarea
                value={notes}
                onChange={(event) => updateCustomerDetails({ notes: event.target.value })}
                placeholder="For example, a preferred barber or style"
                maxLength={500}
                rows={3}
              />
            </label>
          </details>
        </div>

        <div className="dock">
          <div className="dock-inner">
            {nothingSelected && queueAvailability?.acceptingEntries !== false ? (
              <button
                className="primary-button full-width"
                type="button"
                onClick={() => navigate(`/s/${salonSlug}/services`)}
              >
                <span>Choose services</span>
                <ArrowRightIcon size={18} />
              </button>
            ) : (
              <button className="primary-button full-width" type="submit" disabled={isSubmitDisabled}>
                <span>
                  {checking ? "One moment…" : getQueueButtonLabel(queueAvailability?.status)}
                </span>
                <ArrowRightIcon size={18} />
              </button>
            )}
          </div>
        </div>
      </form>
    </main>
  );
}
