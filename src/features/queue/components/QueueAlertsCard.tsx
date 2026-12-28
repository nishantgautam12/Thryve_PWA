import { useEffect, useRef, useState } from "react";
import { InfoCircleIcon } from "../../../components/icons/Icons";
import {
  isNotificationSoundEnabled,
  playThryveNotificationSound,
  setNotificationSoundEnabled,
} from "../../../lib/sound";
import { formatToken, formatWait } from "../../../lib/format";
import { isIosBrowserTab } from "../../../lib/platform";
import type { TrackingVisit } from "../../../types/api";

interface QueueAlertsCardProps {
  visit: TrackingVisit;
  deepLink: string;
  message?: string;
}

function getPermissionState(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return window.Notification.permission;
}

export function QueueAlertsCard({ visit, deepLink, message }: QueueAlertsCardProps) {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(getPermissionState);
  const [soundOn, setSoundOn] = useState(() => isNotificationSoundEnabled());
  const lastSigRef = useRef<string>("");

  const isTerminal = visit.status === "COMPLETED" || visit.status === "SKIPPED";
  const formattedToken = formatToken(visit.tokenNumber);
  const waitText = formatWait(visit) ?? "";
  const visitKey = `${visit.salon?.name ?? "salon"}-${visit.tokenNumber}`;

  // Update the single tagged browser notification whenever status / customersAhead changes.
  // Never blocks queue usage if denied or unsupported.
  useEffect(() => {
    if (permission !== "granted") return;
    const ahead = visit.customersAhead ?? -1;
    const sig = `${visitKey}:${visit.status}:${ahead}:${waitText}`;
    if (lastSigRef.current === sig) return;
    const isFirst = lastSigRef.current === "";
    lastSigRef.current = sig;

    const title = isTerminal
      ? visit.status === "COMPLETED"
        ? `Service Complete — ${visit.salon?.name ?? "Thryve"}`
        : `Turn missed — ${visit.salon?.name ?? "Thryve"}`
      : "Thryve — Live Queue";

    const body = isTerminal
      ? visit.status === "COMPLETED"
        ? `Token ${formattedToken} is finished. Tap to view receipt.`
        : `Token ${formattedToken} was marked as absent. Please speak to the salon desk.`
      : visit.status === "IN_PROGRESS"
        ? `Token ${formattedToken} is now in service.`
        : visit.status === "ASSIGNED"
          ? `Token ${formattedToken} — it's your turn! Please head to the chair.`
          : `${formattedToken} · ${ahead >= 0 ? `${ahead} ahead` : "In queue"}${waitText ? ` · Est. ${waitText}` : ""}`;

    if (!isFirst && soundOn) {
      playThryveNotificationSound(false);
    }

    const tag = `thryve-queue-${visitKey}`;
    const show = async () => {
      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg?.showNotification) {
            await reg.showNotification(title, {
              body,
              tag,
              data: { deepLink, tokenNumber: visit.tokenNumber },
            });
            return;
          }
        }
        new window.Notification(title, { body, tag });
      } catch {
        /* ignore browser notification errors */
      }
    };
    void show();
  }, [
    visitKey,
    visit.tokenNumber,
    visit.status,
    visit.customersAhead,
    waitText,
    visit.salon?.name,
    formattedToken,
    deepLink,
    isTerminal,
    permission,
    soundOn,
  ]);

  async function requestAlerts() {
    if (permission === "unsupported") return;
    try {
      const next = await window.Notification.requestPermission();
      setPermission(next);
      if (next === "granted" && soundOn) {
        playThryveNotificationSound(true);
      }
    } catch {
      setPermission(getPermissionState());
    }
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setNotificationSoundEnabled(next);
    if (next) playThryveNotificationSound(true);
  }

  // Once service starts there is no turn left to wait for, so the controls go away.
  if (isTerminal || visit.status === "IN_PROGRESS") return null;

  const hint =
    message ||
    (permission === "granted"
      ? "We'll notify you when it's almost your turn."
      : permission === "denied"
        ? "Notifications are blocked in your browser settings."
        : permission === "unsupported"
          ? isIosBrowserTab()
            ? "On iPhone, tap Share, then Add to Home Screen to get alerts."
            : "Keep this page open to follow your turn."
          : "Turn on alerts and we'll notify you when it's almost your turn.");

  return (
    <section className="info-note" aria-label="Turn alerts">
      <InfoCircleIcon size={24} />
      <p role={message ? "status" : undefined}>{hint}</p>
      {permission === "default" ? (
        <button type="button" className="inline-link" onClick={() => void requestAlerts()}>
          Turn on
        </button>
      ) : (
        <button type="button" className="inline-link" aria-pressed={soundOn} onClick={toggleSound}>
          {soundOn ? "Sound on" : "Sound off"}
        </button>
      )}
    </section>
  );
}
