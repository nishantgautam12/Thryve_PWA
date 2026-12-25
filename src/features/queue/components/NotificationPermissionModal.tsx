import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  getPushAvailability,
  requestPushPermission,
  savePushConsent,
} from "../../../lib/notifications/customer-push";
import { triggerHaptic } from "../../../lib/haptics";
import { EASE_CALM, SPRING_SHEET } from "../../../components/motion/MotionPrimitives";

interface NotificationPermissionModalProps {
  open: boolean;
  salonSlug: string;
  salonName?: string;
  onClose: () => void;
  onResult: (granted: boolean, message: string) => void;
}

export function NotificationPermissionModal({
  open,
  salonSlug,
  salonName,
  onClose,
  onResult,
}: NotificationPermissionModalProps) {
  const [pending, setPending] = useState(false);

  async function handleAllow() {
    triggerHaptic(8);
    setPending(true);
    try {
      const availability = getPushAvailability();
      if (availability === "available") {
        const result = await requestPushPermission();
        if (result.granted) {
          savePushConsent(salonSlug, true);
          onResult(true, "Notifications enabled! We'll alert you when your turn approaches.");
        } else {
          savePushConsent(salonSlug, false);
          onResult(false, result.message ?? "Notifications were not enabled.");
        }
        onClose();
        return;
      }

      // Even if FCM keys aren't detected yet, still request native browser permission on user gesture.
      if (typeof window !== "undefined" && typeof window.Notification === "function") {
        const nativeResult = await window.Notification.requestPermission();
        if (nativeResult === "granted") {
          savePushConsent(salonSlug, true);
          onResult(true, "Browser notifications enabled! Live turn alerts are active.");
        } else {
          savePushConsent(salonSlug, false);
          onResult(false, "Notifications were blocked. You can still follow your queue in My Queue.");
        }
      } else {
        onResult(false, "Notifications aren't supported on this browser. You can still follow your queue in My Queue.");
      }
      onClose();
    } catch {
      onResult(false, "Could not request notification permission. You can still follow your queue in My Queue.");
      onClose();
    } finally {
      setPending(false);
    }
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="notif-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_CALM }}
          onClick={(event) => {
            if (event.target === event.currentTarget && !pending) onClose();
          }}
        >
          <motion.div
            className="notif-modal-card"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={SPRING_SHEET}
          >
            <div className="notif-modal-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
            </div>

            <h2 id="notif-modal-title">Allow queue notifications</h2>
            <p className="notif-modal-copy">
              {salonName ? `Stay updated at ${salonName}. ` : ""}
              We&apos;ll send a confirmation right after booking and alert you before your turn arrives.
            </p>

            <p className="notif-modal-note">
              Dismissing a notification never cancels your queue booking.
            </p>

            <div className="notif-modal-actions">
              <button
                type="button"
                className="primary-button full-width"
                disabled={pending}
                onClick={() => void handleAllow()}
              >
                {pending ? "Requesting permission…" : "Allow notifications"}
              </button>
              <button
                type="button"
                className="secondary-button full-width"
                disabled={pending}
                onClick={onClose}
              >
                Maybe later
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
