import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { useJourney } from "../../../app/providers/JourneyProvider";
import { servicesApi } from "../../services/api/services.api";
import type { QueueAvailability, SalonService } from "../../../types/api";
import { ApiError } from "../../../lib/api/client";
import { salonApi } from "../../salon/api/salon.api";
import { queueApi } from "../../queue/api/queue.api";
import { isActiveVisitStatus } from "../../../types/api";

type FieldErrors = { name?: string; phone?: string };

function isValidIndianMobile(input: string) {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }
  return /^[6-9]\d{9}$/.test(digits);
}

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
    case "OPEN": return "Join Queue";
    case "PAUSED": return "Queue paused";
    case "CLOSED": return "Queue closed";
    case "INACTIVE": return "Salon unavailable";
    case "NO_ACTIVE_BARBER": return "No barber available";
    default: return "Queue unavailable";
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

  useEffect(() => {
    let active = true;
    setExistingQueueCheck(true);
    queueApi.myQueue(salonSlug)
      .then(({ visit }) => {
        if (active && visit && isActiveVisitStatus(visit.status)) {
          navigate(`/s/${salonSlug}/queue`, { replace: true });
        }
      })
      .catch((caught) => {
        if (!active) return;
        setExistingQueueError(caught instanceof ApiError
          ? `Unable to check your current queue entry: ${caught.message}`
          : "Unable to check your current queue entry. Retry before continuing.");
      })
      .finally(() => { if (active) setExistingQueueCheck(false); });
    return () => { active = false; };
  }, [salonSlug, navigate, existingQueueRefresh]);

  useEffect(() => {
    let active = true;
    setServicesLoading(true);
    setServicesError(null);
    servicesApi.list(salonSlug)
      .then((result) => { if (active) setServices(result.services.filter((service) => service.active)); })
      .catch((error) => {
        if (active) setServicesError(error instanceof ApiError
          ? error
          : new ApiError("REQUEST_FAILED", "Unable to verify your selected services.", 0));
      })
      .finally(() => { if (active) setServicesLoading(false); });
    return () => { active = false; };
  }, [salonSlug, refresh]);

  useEffect(() => {
    let active = true;
    setQueueLoading(true);
    setQueueError(null);
    setQueueAvailability(null);
    salonApi.availability(salonSlug)
      .then((result) => { if (active) setQueueAvailability(result); })
      .catch((error) => {
        if (active) setQueueError(error instanceof ApiError
          ? error
          : new ApiError("REQUEST_FAILED", "Unable to check queue availability.", 0));
      })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, [salonSlug, refresh]);

  const selectedServices = services.filter((service) => journey.selectedIds.includes(service.id));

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
    ) return;

    const nextErrors: FieldErrors = {};
    if (!name.trim()) nextErrors.name = "Enter your full name.";
    else if (name.trim().length > 120) nextErrors.name = "Your name must be 120 characters or fewer.";
    if (!isValidIndianMobile(phone)) nextErrors.phone = "Enter a valid 10-digit Indian mobile number.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    journey.setCustomerDetails({ customerName: name.trim(), phone: phone.trim(), notes: notes.trim() });
    navigate(`/s/${salonSlug}/confirmation`);
  }

  return (
    <main className="screen details-screen">
      <div className="phone-shell details-shell">
        <AppHeader backTo={`/s/${salonSlug}/services`} salonSlug={salonSlug} />
        <form className="details-form" onSubmit={submit} noValidate>
          <motion.div className="page-heading" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
            <h1>Your Details</h1>
            <p>We'll use this to manage your queue.</p>
          </motion.div>

          <motion.div className="selection-review" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}>
            <div className="section-heading" style={{ alignItems: "center", marginBottom: "var(--space-sm)" }}>
              <h2 style={{ fontSize: "14px" }}>Your Selection</h2>
            </div>
            {selectedServices.map((service, index) => (
              <motion.div className="review-service" key={service.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: 0.1 + index * 0.05 }}>
                <span>{service.name}</span>
                <strong>₹{service.price}</strong>
              </motion.div>
            ))}
            <motion.div className="review-total" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2 }}>
              <span>Total</span>
              <strong>₹{selectedServices.reduce((sum, s) => sum + s.price, 0)}</strong>
            </motion.div>
          </motion.div>

          {existingQueueCheck ? (
            <motion.p className="queue-availability-note" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>Checking your current queue entry…</motion.p>
          ) : null}
          {existingQueueError ? (
            <motion.p className="queue-availability-note selection-error" role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
              {existingQueueError}{" "}
              <button type="button" onClick={() => { setExistingQueueError(""); setExistingQueueRefresh((v) => v + 1); }}>Retry</button>
            </motion.p>
          ) : null}
          {queueLoading ? (
            <motion.p className="queue-availability-note" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>Checking whether the salon is accepting queue entries…</motion.p>
          ) : null}
          {queueError ? (
            <motion.p role="alert" className="queue-availability-note selection-error" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
              {queueError.message}{" "}
              <button type="button" onClick={() => setRefresh((v) => v + 1)}>Retry</button>
            </motion.p>
          ) : null}
          {queueAvailability && !queueAvailability.acceptingEntries ? (
            <motion.p role="status" className="queue-availability-note queue-closed-note" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>{getQueueStatusMessage(queueAvailability)}</motion.p>
          ) : null}

          <motion.label initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2 }}>
            <span>Full Name <b>*</b></span>
            <div className={`input-wrap ${errors.name ? "error" : ""}`}>
              <span aria-hidden="true">♙</span>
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
            </div>
            {errors.name ? <small id="name-error" role="alert">{errors.name}</small> : null}
          </motion.label>

          <motion.label initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.25 }}>
            <span>Mobile Number <b>*</b></span>
            <div className={`input-wrap ${errors.phone ? "error" : ""}`}>
              <span aria-hidden="true">☎</span>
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
            </div>
            {errors.phone ? <small id="phone-error" role="alert">{errors.phone}</small> : null}
          </motion.label>

          <motion.label className="whatsapp-consent" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.3 }}>
            <input
              type="checkbox"
              className="toggle"
              checked={journey.whatsappConsent}
              onChange={(event) => journey.setWhatsappConsent(event.target.checked)}
              id="whatsapp-consent"
            />
            <span className="whatsapp-mark" aria-hidden="true">◉</span>
            <span>Get queue updates on WhatsApp</span>
          </motion.label>

          <motion.label className="notes-field" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.35 }}>
            <span>Notes <em>(Optional)</em></span>
            <textarea
              value={notes}
              onChange={(event) => updateCustomerDetails({ notes: event.target.value })}
              placeholder="Anything you'd like us to know?"
              maxLength={500}
              rows={3}
            />
            <small>{notes.length}/500</small>
          </motion.label>

          <motion.div className="privacy-note" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.4 }}>
            <span aria-hidden="true">ⓘ</span>
            <p>No OTP needed. We'll use your number only for queue updates.</p>
          </motion.div>

          <motion.div className="details-action-dock" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.45 }}>
            <motion.button
              className="primary-button details-action full-width"
              type="submit"
              disabled={
                servicesLoading ||
                existingQueueCheck ||
                Boolean(existingQueueError) ||
                !!servicesError ||
                queueLoading ||
                !!queueError ||
                !queueAvailability?.acceptingEntries ||
                selectedServices.length !== journey.selectedIds.length ||
                !selectedServices.length
              }
              whileHover={{ boxShadow: "0 8px 24px rgba(90,125,110,0.3)" }}
              whileTap={{ scale: 0.98 }}
            >
              {queueLoading ? "Checking availability…" : getQueueButtonLabel(queueAvailability?.status)}
              <span aria-hidden="true">→</span>
            </motion.button>
          </motion.div>
        </form>
      </div>
    </main>
  );
}