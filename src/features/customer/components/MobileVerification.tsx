import { useEffect, useRef, useState, type FormEvent } from "react";
import { InfoCircleIcon, PhoneIcon } from "../../../components/icons/Icons";
import { ApiError } from "../../../lib/api/client";
import { triggerHaptic } from "../../../lib/haptics";
import { normalizeIndianMobile } from "../../../lib/phone";
import type { TrackingVisit } from "../../../types/api";
import { verificationApi } from "../api/verification.api";

const FALLBACK_COOLDOWN_SECONDS = 60;
const OTP_LENGTH = 6;

export type VerifiedMobile = { phone: string; visit: TrackingVisit | null };

function toApiError(caught: unknown): ApiError {
  return caught instanceof ApiError
    ? caught
    : new ApiError("REQUEST_FAILED", "Something went wrong. Please try again.", 0);
}

function getRequestErrorMessage(error: ApiError): string {
  switch (error.code) {
    case "INVALID_PHONE_NUMBER":
    case "VALIDATION_ERROR":
      return "Enter a valid 10-digit Indian mobile number.";
    case "OTP_RATE_LIMITED":
    case "RATE_LIMITED":
      return "Too many code requests from this connection. Please wait a few minutes and try again.";
    case "OTP_DELIVERY_UNAVAILABLE":
      return "Mobile verification is temporarily unavailable. Please ask the salon desk for help.";
    case "OTP_DELIVERY_FAILED":
      return "We couldn't deliver the code to this number. Check it and try again shortly.";
    default:
      return error.message;
  }
}

function getVerifyErrorMessage(error: ApiError): string {
  switch (error.code) {
    case "INVALID_OTP":
    case "VALIDATION_ERROR":
      return "That code isn't right. Check the latest SMS and try again.";
    case "OTP_EXPIRED":
      return "This code has expired. Request a new one.";
    case "OTP_ATTEMPTS_EXCEEDED":
      return "Too many incorrect attempts. Request a new code.";
    case "OTP_RATE_LIMITED":
    case "RATE_LIMITED":
      return "Too many attempts from this connection. Please wait a few minutes and try again.";
    case "TIMEOUT":
    case "NETWORK_ERROR":
      return `${error.message} If the code no longer works, request a new one.`;
    default:
      return error.message;
  }
}

function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [running]);
  return now;
}

export function MobileVerification({
  salonSlug,
  initialPhone = "",
  onVerified,
}: {
  salonSlug: string;
  initialPhone?: string;
  onVerified: (result: VerifiedMobile) => void;
}) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState(initialPhone);
  // The code lives only in this component's memory and is never persisted or logged.
  const [code, setCode] = useState("");
  const [pending, setPending] = useState<"request" | "verify" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [codeUnusable, setCodeUnusable] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [cooldown, setCooldown] = useState<{ phone: string; until: number } | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const now = useNow(cooldown !== null || expiresAt !== null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const normalizedPhone = normalizeIndianMobile(phone);
  // The backend cooldown is per number, so correcting a typo is not held back by it.
  const cooldownSeconds =
    cooldown && cooldown.phone === normalizedPhone
      ? Math.max(0, Math.ceil((cooldown.until - now) / 1_000))
      : 0;
  const expired = expiresAt !== null && now >= expiresAt;
  const needsNewCode = codeUnusable || expired;

  async function requestCode() {
    if (inFlight.current || cooldownSeconds > 0) return;
    if (!normalizedPhone) {
      triggerHaptic([12, 24, 12]);
      setError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    inFlight.current = true;
    setPending("request");
    setError("");
    setNotice("");
    const startCooldown = (seconds: number) =>
      setCooldown({ phone: normalizedPhone, until: Date.now() + seconds * 1_000 });
    try {
      const result = await verificationApi.requestOtp(salonSlug, normalizedPhone);
      if (!mounted.current) return;
      setCode("");
      setCodeUnusable(false);
      setExpiresAt(Date.now() + result.expiresIn * 1_000);
      startCooldown(result.resendAfter);
      setStep("code");
    } catch (caught) {
      if (!mounted.current) return;
      const apiError = toApiError(caught);
      if (apiError.code === "OTP_RESEND_COOLDOWN") {
        // A code was already issued (possibly from another browser) and may still be valid.
        startCooldown(FALLBACK_COOLDOWN_SECONDS);
        if (step === "phone") {
          setCode("");
          setCodeUnusable(false);
          setExpiresAt(null);
          setStep("code");
        }
        setNotice("A code was requested for this number moments ago. Enter it if you have it, or wait to resend.");
        return;
      }
      if (apiError.code === "OTP_DELIVERY_FAILED") startCooldown(FALLBACK_COOLDOWN_SECONDS);
      setError(getRequestErrorMessage(apiError));
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(null);
    }
  }

  async function verifyCode() {
    if (inFlight.current || needsNewCode || !normalizedPhone) return;
    if (code.length !== OTP_LENGTH) {
      setError(`Enter the ${OTP_LENGTH}-digit code from the SMS.`);
      return;
    }
    inFlight.current = true;
    setPending("verify");
    setError("");
    setNotice("");
    try {
      const result = await verificationApi.verifyOtp(salonSlug, normalizedPhone, code);
      if (!mounted.current) return;
      setCode("");
      triggerHaptic(12);
      onVerified({ phone: normalizedPhone, visit: result.visit });
    } catch (caught) {
      if (!mounted.current) return;
      const apiError = toApiError(caught);
      triggerHaptic([12, 24, 12]);
      if (apiError.code === "OTP_EXPIRED" || apiError.code === "OTP_ATTEMPTS_EXCEEDED") {
        setCodeUnusable(true);
      }
      if (apiError.status !== 0) setCode("");
      setError(getVerifyErrorMessage(apiError));
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(null);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    // Rendered in sheets over other forms; React events bubble through the component tree.
    event.stopPropagation();
    void (step === "phone" ? requestCode() : verifyCode());
  }

  const message = error || (step === "code" && expired ? "This code has expired. Request a new one." : "");

  return (
    <form className="form-stack" onSubmit={submit} noValidate aria-label="Mobile verification">
      {step === "phone" ? (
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
              disabled={pending !== null}
              aria-invalid={Boolean(error)}
              aria-describedby={message ? "verification-error" : undefined}
            />
          </div>
        </label>
      ) : (
        <label className="field-group">
          <span className="field-label">Code for {normalizedPhone}</span>
          <div className={`input-wrap ${message ? "error" : ""}`}>
            <input
              className="tabular"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH));
                if (!codeUnusable) setError("");
              }}
              placeholder="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              disabled={pending !== null || needsNewCode}
              aria-invalid={Boolean(message)}
              aria-describedby={message ? "verification-error" : undefined}
            />
          </div>
        </label>
      )}

      {message ? (
        <small className="field-error" id="verification-error" role="alert">
          {message}
        </small>
      ) : null}
      {notice ? (
        <p className="notice-banner" role="status">
          {notice}
        </p>
      ) : null}

      {step === "phone" ? (
        <>
          <button
            className="primary-button full-width"
            type="submit"
            disabled={pending !== null || cooldownSeconds > 0}
          >
            {pending === "request"
              ? "Sending code…"
              : cooldownSeconds > 0
                ? `Try again in ${cooldownSeconds}s`
                : "Send code"}
          </button>
          <div className="privacy-note">
            <InfoCircleIcon size={16} />
            <p>We'll text you a one-time code to find your booking and manage your queue.</p>
          </div>
        </>
      ) : (
        <>
          <button
            className="primary-button full-width"
            type="submit"
            disabled={pending !== null || needsNewCode || code.length !== OTP_LENGTH}
          >
            {pending === "verify" ? "Verifying…" : "Verify"}
          </button>
          <button
            className="secondary-button full-width"
            type="button"
            disabled={pending !== null || cooldownSeconds > 0}
            onClick={() => void requestCode()}
          >
            {pending === "request"
              ? "Sending code…"
              : cooldownSeconds > 0
                ? `Resend code in ${cooldownSeconds}s`
                : "Resend code"}
          </button>
          <button
            className="text-button full-width"
            type="button"
            disabled={pending !== null}
            onClick={() => {
              setStep("phone");
              setCode("");
              setError("");
              setNotice("");
              setCodeUnusable(false);
              setExpiresAt(null);
            }}
          >
            Change number
          </button>
        </>
      )}
    </form>
  );
}
