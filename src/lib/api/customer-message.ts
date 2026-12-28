import { ApiError } from "./client";

/** Turns any failure into copy a customer can act on. Backend messages are never shown as-is. */
export function getCustomerMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "NETWORK_ERROR":
      return "Unable to connect. Check your internet connection and try again.";
    case "TIMEOUT":
      return "This is taking longer than usual. Please try again.";
    case "INVALID_PHONE_NUMBER":
      return "Enter a valid 10-digit Indian mobile number.";
    case "SALON_NOT_FOUND":
      return "This salon link is invalid or no longer active.";
    case "SALON_CLOSED":
      return "The salon has closed its queue for now. Please check back during opening hours.";
    case "INTAKE_CUTOFF_REACHED":
      return "The salon can't fit these services in before closing. Try fewer services or come back tomorrow.";
    case "QUEUE_INTAKE_DISABLED":
      return "The salon has paused its queue. Please try again shortly.";
    case "NO_BARBER_AVAILABLE":
      return "No barber is taking customers right now. Please try again shortly.";
    case "INVALID_SERVICES":
      return "One of your services is no longer offered. Go back and choose again.";
    case "MISSING_JOURNEY_DATA":
      return "Choose your services and add your details before joining.";
    case "MOBILE_VERIFICATION_REQUIRED":
      return "Online booking is temporarily unavailable. Please ask the salon desk to add you to the queue.";
    case "VERIFIED_PHONE_MISMATCH":
      return "This browser is linked to a different mobile number. Use that number or ask the salon desk for help.";
  }
  if (error.status === 429) {
    return "Too many attempts from this connection. Please wait a few minutes and try again.";
  }
  return fallback;
}
