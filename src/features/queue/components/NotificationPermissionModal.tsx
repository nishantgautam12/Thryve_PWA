import { useState } from "react";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import {
  getPushAvailability,
  requestPushPermission,
  savePushConsent,
} from "../../../lib/notifications/customer-push";
import { triggerHaptic } from "../../../lib/haptics";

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
          onResult(true, "Notifications are on. We'll alert you when your turn approaches.");
        } else {
          savePushConsent(salonSlug, false);
          onResult(false, result.message ?? "Notifications were not enabled.");
        }
        onClose();
        return;
      }

      // Even if FCM keys aren't detected yet, still request native browser permission on user gesture.
      if (typeof window !== "undefined" && "Notification" in window) {
        const nativeResult = await window.Notification.requestPermission();
        if (nativeResult === "granted") {
          savePushConsent(salonSlug, true);
          onResult(true, "Notifications are on. We'll alert you when your turn approaches.");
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
    <BottomSheet
      open={open}
      onClose={() => {
        if (!pending) onClose();
      }}
      title="Know when it's your turn"
      subtitle={`Step out while you wait${salonName ? ` for ${salonName}` : ""}. We'll notify you before your turn.`}
    >
      <div className="action-stack">
        <button
          type="button"
          className="primary-button full-width"
          disabled={pending}
          onClick={() => void handleAllow()}
        >
          {pending ? "One moment…" : "Allow notifications"}
        </button>
        <button type="button" className="text-button full-width" disabled={pending} onClick={onClose}>
          Maybe later
        </button>
      </div>
    </BottomSheet>
  );
}
