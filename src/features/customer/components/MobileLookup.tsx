import { useEffect, useRef, useState, type FormEvent } from "react";
import { InfoCircleIcon, PhoneIcon } from "../../../components/icons/Icons";
import { ApiError } from "../../../lib/api/client";
import { triggerHaptic } from "../../../lib/haptics";
import { normalizeIndianMobile } from "../../../lib/phone";
import { isActiveVisitStatus, type TrackingVisit } from "../../../types/api";
import { bookingLookupApi } from "../api/booking-lookup.api";

const INVALID_PHONE_MESSAGE = "Enter a valid 10-digit Indian mobile number.";

/** `visit` is only set when the number has an active visit at the salon. */
export type MobileLookupResult = { phone: string; visit: TrackingVisit | null };

function getLookupErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";
  if (error.code === "INVALID_PHONE_NUMBER" || error.code === "VALIDATION_ERROR") {
    return INVALID_PHONE_MESSAGE;
  }
  if (error.status === 429) {
    return "Too many attempts from this connection. Please wait a few minutes and try again.";
  }
  // Status 0 covers offline, timeout and configuration errors, which already read clearly.
  if (error.status === 0 || error.code === "SALON_NOT_FOUND") return error.message;
  return "Booking lookup is temporarily unavailable. Try again shortly or ask the salon desk for help.";
}

export function MobileLookup({
  salonSlug,
  initialPhone = "",
  onResult,
}: {
  salonSlug: string;
  initialPhone?: string;
  onResult: (result: MobileLookupResult) => void;
}) {
  const [phone, setPhone] = useState(initialPhone);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const normalizedPhone = normalizeIndianMobile(phone);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    if (!normalizedPhone) {
      triggerHaptic([12, 24, 12]);
      setError(INVALID_PHONE_MESSAGE);
      return;
    }
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      const { visit } = await bookingLookupApi.findActiveVisit(salonSlug, normalizedPhone);
      if (!mounted.current) return;
      triggerHaptic(12);
      onResult({
        phone: normalizedPhone,
        visit: visit && isActiveVisitStatus(visit.status) ? visit : null,
      });
    } catch (caught) {
      if (!mounted.current) return;
      triggerHaptic([12, 24, 12]);
      setError(getLookupErrorMessage(caught));
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={submit} noValidate aria-label="Find your booking">
      <label className="field-group">
        <span className="field-label">Mobile Number</span>
        <div className={`input-wrap ${error ? "error" : normalizedPhone ? "valid" : ""}`}>
          <span className="input-icon" aria-hidden="true">
            <PhoneIcon size={17} />
          </span>
          <input
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              setError("");
            }}
            placeholder="10-digit mobile number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={24}
            disabled={pending}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "lookup-error" : undefined}
          />
        </div>
      </label>
      {error ? (
        <small className="field-error" id="lookup-error" role="alert">
          {error}
        </small>
      ) : null}
      <button className="primary-button full-width" type="submit" disabled={pending}>
        {pending ? "Checking…" : "Continue"}
      </button>
      <div className="privacy-note">
        <InfoCircleIcon size={16} />
        <p>We'll use your number only to find your booking and manage your queue.</p>
      </div>
    </form>
  );
}
