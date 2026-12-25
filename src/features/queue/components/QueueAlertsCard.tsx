import { useEffect, useRef, useState } from "react";
import {
  isNotificationSoundEnabled,
  playThryveNotificationSound,
  setNotificationSoundEnabled,
} from "../../../lib/sound";
import type { TrackingVisit } from "../../../types/api";

interface QueueAlertsCardProps {
  visit: TrackingVisit;
  deepLink: string;
}

function getPermissionState(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return window.Notification.permission;
}

export function QueueAlertsCard({ visit, deepLink }: QueueAlertsCardProps) {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(getPermissionState);
  const [soundOn, setSoundOn] = useState(() => isNotificationSoundEnabled());
  const lastSigRef = useRef<string>("");

  const isTerminal = visit.status === "COMPLETED" || visit.status === "SKIPPED";
  const formattedToken = `#T-${String(visit.tokenNumber).padStart(3, "0")}`;
  const visitKey = `${visit.salon?.name ?? "salon"}-${visit.tokenNumber}`;

  // Update the single tagged browser notification whenever status / customersAhead changes.
  // Never blocks queue usage if denied or unsupported.
  useEffect(() => {
    if (permission !== "granted") return;
    const ahead = visit.customersAhead ?? -1;
    const wait = visit.waitEstimateAvailable
      ? `${visit.estimatedWait.minMinutes}-${visit.estimatedWait.maxMinutes}`
      : "na";
    const sig = `${visitKey}:${visit.status}:${ahead}:${wait}`;
    if (lastSigRef.current === sig) return;
    const isFirst = lastSigRef.current === "";
    lastSigRef.current = sig;

    const title = isTerminal
      ? visit.status === "COMPLETED"
        ? `Service Complete — ${visit.salon?.name ?? "Thryve"}`
        : `Booking Skipped — ${visit.salon?.name ?? "Thryve"}`
      : "Thryve — Live Queue";

    const body = isTerminal
      ? visit.status === "COMPLETED"
        ? `Token ${formattedToken} is finished. Tap to view receipt.`
        : `Token ${formattedToken} was marked as a no-show.`
      : visit.status === "IN_PROGRESS"
        ? `Token ${formattedToken} is now in service.`
        : visit.status === "ASSIGNED"
          ? `Token ${formattedToken} — it's your turn! Please head to the chair.`
          : `${formattedToken} · ${ahead >= 0 ? `${ahead} ahead` : "In queue"}${visit.waitEstimateAvailable ? ` · Est. ${visit.estimatedWait.minMinutes}–${visit.estimatedWait.maxMinutes} min` : ""}`;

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
    visit.waitEstimateAvailable,
    visit.estimatedWait.minMinutes,
    visit.estimatedWait.maxMinutes,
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

  return (
    <section className="queue-alerts-card" aria-label="Live queue alerts">
      <div className="queue-alerts-copy">
        <strong>Live turn alerts</strong>
        <p>
          {permission === "granted"
            ? "Browser alerts are on. Dismissing a notification never cancels your booking."
            : permission === "denied"
              ? "Browser alerts are blocked in settings. Your live queue still updates here."
              : permission === "unsupported"
                ? "Browser alerts aren’t supported here. Keep this page open for live updates."
                : "Get notified as your turn approaches. You can stay in queue either way."}
        </p>
      </div>
      <div className="queue-alerts-actions">
        {permission === "default" ? (
          <button type="button" className="queue-alert-btn is-primary" onClick={() => void requestAlerts()}>
            Enable alerts
          </button>
        ) : null}
        <button type="button" className="queue-alert-btn" onClick={toggleSound}>
          {soundOn ? "Sound on" : "Muted"}
        </button>
        <button type="button" className="queue-alert-btn" onClick={() => playThryveNotificationSound(true)}>
          Test
        </button>
      </div>
    </section>
  );
}
