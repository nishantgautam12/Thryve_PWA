import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ApiError, isCustomerSessionVerified } from "../../../lib/api/client";
import { salonApi } from "../api/salon.api";
import { servicesApi } from "../../services/api/services.api";
import { queueApi } from "../../queue/api/queue.api";
import {
  isActiveVisitStatus,
  type QueueAvailability,
  type Salon,
  type SalonBarber,
  type SalonService,
  type TrackingVisit,
} from "../../../types/api";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { SalonGalleryDeck } from "../../../components/salon/SalonGalleryDeck";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { EASE_CALM, ScreenReveal } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  CalendarClockIcon,
  CategoryFallbackIcon,
  ChevronRightIcon,
  ClockIcon,
  MailIcon,
  MapPinIcon,
  MoreDotsIcon,
  PhoneIcon,
  UsersIcon,
} from "../../../components/icons/Icons";
import { getCategoryImage, getInitials } from "../../../lib/media/salonMedia";
import { useOptionalJourney } from "../../../app/providers/JourneyProvider";
import { triggerHaptic } from "../../../lib/haptics";
import {
  getMissingFirebaseKeys,
  getPushAvailability,
  getPushAvailabilityMessage,
  savePushConsent,
} from "../../../lib/notifications/customer-push";
import { MobileVerification, type VerifiedMobile } from "../../customer/components/MobileVerification";
import { NotificationPermissionModal } from "../../queue/components/NotificationPermissionModal";

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

function formatTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${match[2]} ${suffix}`;
}

function getTodayHours(salon: Salon) {
  try {
    const weekday = new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      timeZone: salon.timezone,
    })
      .format(new Date())
      .toLowerCase();
    const period = salon.operatingHours?.[weekday];
    if (!period) return { configured: false, closed: false, label: "Walk-in schedule" };
    if (period.closed) return { configured: true, closed: true, label: "Closed today" };
    return {
      configured: true,
      closed: false,
      label: `Today ${formatTime(period.open)} – ${formatTime(period.close)}`,
      open: formatTime(period.open),
      close: formatTime(period.close),
    };
  } catch {
    return { configured: false, closed: false, label: "Walk-in schedule" };
  }
}

function categoryLabel(category: string) {
  const normalized = category.toLowerCase();
  if (normalized.includes("skin")) return "Facial";
  if (normalized.includes("hair")) return "Haircut";
  return category;
}

function getQueueStatusLabel(status: QueueAvailability["status"]) {
  switch (status) {
    case "OPEN":
      return "Taking walk-ins";
    case "PAUSED":
      return "Queue paused";
    case "CLOSED":
      return "Closed now";
    case "INACTIVE":
      return "Salon inactive";
    case "NO_ACTIVE_BARBER":
      return "No barber available";
  }
}

function getQueueStatusMessage(status: QueueAvailability["status"]) {
  switch (status) {
    case "PAUSED":
      return "Queue temporarily paused by the salon.";
    case "CLOSED":
      return "The salon is currently outside its configured opening hours.";
    case "INACTIVE":
      return "This salon is inactive and cannot accept queue entries.";
    case "NO_ACTIVE_BARBER":
      return "No barber is currently available to take queue entries.";
    case "OPEN":
      return "";
  }
}

function SalonLandingSkeleton() {
  return (
    <main className="screen landing-screen">
      <div className="phone-shell has-bottom-nav">
        <AppHeader />
        <div className="landing-skeleton" aria-label="Loading salon details" aria-busy="true">
          <div className="skeleton-block skeleton-hero-media" />
          <div className="skeleton-block skeleton-title-line" />
          <div className="skeleton-block skeleton-pulse-bar" />
          <div className="skeleton-block skeleton-section" />
        </div>
      </div>
    </main>
  );
}

export function SalonLanding() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
  const journey = useOptionalJourney();
  const [salon, setSalon] = useState<Salon | null>(null);
  const [queue, setQueue] = useState<QueueAvailability | null>(null);
  const [services, setServices] = useState<SalonService[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshError, setRefreshError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [trackedVisit, setTrackedVisit] = useState<TrackingVisit | null>(null);
  const [trackingCheckLoading, setTrackingCheckLoading] = useState(false);
  const [trackingCheckError, setTrackingCheckError] = useState("");
  const [verificationOpen, setVerificationOpen] = useState(false);
  const bookAfterVerification = useRef(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [selectedBarber, setSelectedBarber] = useState<SalonBarber | null>(null);
  const [pushPromptDismissed, setPushPromptDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(`thryve:notif-prompt-dismissed:${salonSlug}`) === "1";
    } catch {
      return false;
    }
  });
  const [pushPromptMessage, setPushPromptMessage] = useState("");
  const hasNotificationApi = typeof window !== "undefined" && "Notification" in window;
  const [pushPermission, setPushPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return window.Notification.permission;
  });
  const pushAvailability = getPushAvailability();
  const pushAvailable = pushAvailability === "available";
  const showNotifModal =
    !loading &&
    !error &&
    !trackingCheckLoading &&
    !verificationOpen &&
    hasNotificationApi &&
    pushPermission === "default" &&
    !pushPromptDismissed;

  const dismissNotifModal = () => {
    setPushPromptDismissed(true);
    try {
      window.sessionStorage.setItem(`thryve:notif-prompt-dismissed:${salonSlug}`, "1");
    } catch {
      // ignore storage restrictions
    }
  };

  const verificationDismissedKey = `thryve:verify-prompt-dismissed:${salonSlug}`;

  const closeVerification = () => {
    setVerificationOpen(false);
    bookAfterVerification.current = false;
    try {
      window.sessionStorage.setItem(verificationDismissedKey, "1");
    } catch {
      // ignore storage restrictions
    }
  };

  const handleVerified = ({ phone, visit }: VerifiedMobile) => {
    const continueBooking = bookAfterVerification.current;
    bookAfterVerification.current = false;
    journey?.setVerifiedPhone(phone);
    setVerificationOpen(false);
    if (visit && isActiveVisitStatus(visit.status)) {
      setTrackedVisit(visit);
      navigate(`/s/${salonSlug}/queue`);
    } else if (continueBooking) {
      navigate(`/s/${salonSlug}/services`);
    }
  };

  useEffect(() => {
    let active = true;
    let checking = false;
    let prompted = false;
    const promptForVerification = () => {
      if (prompted || isCustomerSessionVerified()) return;
      prompted = true;
      try {
        if (window.sessionStorage.getItem(`thryve:verify-prompt-dismissed:${salonSlug}`) === "1") return;
      } catch {
        // ignore storage restrictions
      }
      setVerificationOpen(true);
    };
    setTrackingCheckError("");
    setTrackingCheckLoading(true);
    const checkMyQueue = async () => {
      if (checking) return;
      checking = true;
      try {
        const { visit } = await queueApi.myQueue(salonSlug);
        if (!active) return;
        setTrackedVisit(visit);
        setTrackingCheckError("");
        if (!visit) promptForVerification();
      } catch (caught) {
        if (active) {
          setTrackingCheckError(
            caught instanceof ApiError
              ? caught.message
              : "Unable to check your current queue entry.",
          );
        }
      } finally {
        checking = false;
        if (active) setTrackingCheckLoading(false);
      }
    };
    void checkMyQueue();
    const interval = window.setInterval(() => {
      void checkMyQueue();
    }, 30_000);
    window.addEventListener("focus", checkMyQueue);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", checkMyQueue);
    };
  }, [salonSlug, refresh]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setRefreshError(null);
    setSalon(null);
    setQueue(null);
    setServices([]);
    Promise.allSettled([
      salonApi.get(salonSlug),
      salonApi.availability(salonSlug),
      servicesApi.list(salonSlug),
    ])
      .then(([salonResult, queueResult, servicesResult]) => {
        if (!active) return;
        if (salonResult.status === "rejected") {
          if (queueResult.status === "fulfilled" && queueResult.value.status === "INACTIVE") {
            setError(
              new ApiError(
                "SALON_INACTIVE",
                "This salon is inactive and cannot accept queue entries.",
                404,
              ),
            );
            return;
          }
          throw salonResult.reason;
        }
        if (queueResult.status === "rejected") throw queueResult.reason;
        if (servicesResult.status === "rejected") throw servicesResult.reason;
        setSalon(salonResult.value.salon);
        setQueue(queueResult.value);
        setServices(servicesResult.value.services.filter((service) => service.active));
      })
      .catch((caught) => {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught
              : new ApiError("REQUEST_FAILED", "Unable to load this salon.", 0),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [salonSlug, refresh]);

  useEffect(() => {
    let active = true;
    let refreshing = false;
    const refreshAvailability = async () => {
      if (refreshing || document.visibilityState === "hidden" || !document.hasFocus()) return;
      refreshing = true;
      try {
        const queueResult = await salonApi.availability(salonSlug);
        if (active) {
          setSalon((current) =>
            current ? { ...current, barbers: queueResult.barbers ?? current.barbers } : current,
          );
          setQueue(queueResult);
          setError(null);
          setRefreshError(null);
        }
      } catch (caught) {
        if (active) {
          setRefreshError(
            caught instanceof ApiError
              ? caught
              : new ApiError("REQUEST_FAILED", "Unable to refresh barber availability.", 0),
          );
        }
      } finally {
        refreshing = false;
      }
    };
    const interval = window.setInterval(() => {
      void refreshAvailability();
    }, 60_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshAvailability();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [salonSlug]);

  if (loading) return <SalonLandingSkeleton />;
  if (error) {
    const isInactive = error.code === "SALON_INACTIVE";
    const isNotFound = error.status === 404;
    return (
      <FeedbackState
        title={isInactive ? "Salon inactive" : isNotFound ? "Salon not found" : "Couldn't load salon"}
        message={
          isInactive
            ? error.message
            : isNotFound
              ? "This salon link is invalid or no longer active."
              : error.message
        }
        retry={() => setRefresh((value) => value + 1)}
      />
    );
  }
  if (!salon || !queue) return null;

  const address = [
    salon.address?.line1,
    salon.address?.line2,
    salon.address?.city,
    salon.address?.state,
    salon.address?.postalCode,
  ]
    .filter(Boolean)
    .join(", ");
  const today = getTodayHours(salon);
  const categories = Array.from(
    new Set(services.map((service) => service.category.trim()).filter(Boolean)),
  );
  const hasServices = services.length > 0;
  const activeTrackedVisit = Boolean(trackedVisit && isActiveVisitStatus(trackedVisit.status));
  const hasOperatingHours = Object.keys(salon.operatingHours ?? {}).length > 0;

  const deckImages = Array.from(
    new Set(
      [...(salon.galleryImages ?? []), ...(salon.coverImageUrl ? [salon.coverImageUrl] : [])].filter(
        Boolean,
      ),
    ),
  );

  return (
    <main className="screen landing-screen">
      <div className="phone-shell landing-shell has-bottom-nav has-floating-cta">
        <AppHeader
          salonSlug={salonSlug}
          queuePosition={activeTrackedVisit && trackedVisit ? trackedVisit.queuePosition : undefined}
        />

        <div className="page-body landing-body">
          {/* Editorial Studio Showcase + 3D Sliding Gallery Deck */}
          <ScreenReveal className="studio-hero-card">
            <SalonGalleryDeck
              images={deckImages}
              salonName={salon.name}
              statusLabel={getQueueStatusLabel(queue.status)}
              acceptingEntries={queue.acceptingEntries}
            />

            <div className="studio-masthead">
              <div className="studio-identity-row">
                {salon.logoUrl && !failedImages["logo"] ? (
                  <img
                    className="studio-logo"
                    src={salon.logoUrl}
                    alt={`${salon.name} logo`}
                    onError={() => setFailedImages((c) => ({ ...c, logo: true }))}
                  />
                ) : null}

                <div className="studio-title-block">
                  <h1>{salon.name}</h1>
                  {address ? (
                    <p className="studio-address">
                      <MapPinIcon size={13} />
                      <span>{address}</span>
                    </p>
                  ) : null}
                </div>
              </div>

              {salon.description ? <p className="studio-bio">{salon.description}</p> : null}

              {(hasOperatingHours || salon.phone || salon.contactEmail) ? (
                <button
                  type="button"
                  className="studio-hours-pill"
                  onClick={() => setInfoSheetOpen(true)}
                >
                  <CalendarClockIcon size={14} />
                  <span>{today.label}</span>
                  <span className="studio-hours-action">Hours &amp; info</span>
                </button>
              ) : null}
            </div>

            {/* Clean 3-Metric Studio Pulse Footer inside Hero Card */}
            <section className="studio-pulse-bar" aria-label="Current salon status">
              <div className="pulse-cell">
                <span className="pulse-label">
                  <UsersIcon size={12} />
                  In queue
                </span>
                <strong className="tabular">{queue.waitingCount}</strong>
                <small>{queue.waitingCount === 1 ? "person waiting" : "waiting"}</small>
              </div>
              <div className="pulse-cell">
                <span className="pulse-label">Active barbers</span>
                <strong className="tabular">{queue.activeBarbers}</strong>
                <small>
                  {queue.availableBarbers > 0
                    ? `${queue.availableBarbers} ready now`
                    : "On shift"}
                </small>
              </div>
              <div className="pulse-cell">
                <span className="pulse-label">
                  <ClockIcon size={12} />
                  Today
                </span>
                <strong>
                  {today.close
                    ? `Until ${today.close}`
                    : today.closed
                      ? "Closed"
                      : queue.acceptingEntries
                        ? "Open"
                        : queue.status === "PAUSED"
                          ? "Paused"
                          : "Open"}
                </strong>
                <small>
                  {today.close
                    ? queue.acceptingEntries
                      ? "Open now"
                      : getQueueStatusLabel(queue.status)
                    : today.closed
                      ? "See schedule"
                      : "Walk-ins"}
                </small>
              </div>
            </section>
          </ScreenReveal>

          {trackingCheckError ? (
            <p className="notice-banner is-warn" role="alert">
              <span>
                Couldn't verify your saved queue entry. Retry before starting another booking.
              </span>
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>
                Retry
              </button>
            </p>
          ) : null}

          {hasNotificationApi && pushPermission === "default" && pushPromptDismissed ? (
            <div className="queue-alerts-card" role="region" aria-label="Queue notifications">
              <div className="queue-alerts-copy">
                <strong>Turn on live queue alerts</strong>
                <p>Get notified as soon as your turn approaches.</p>
              </div>
              <div className="queue-alerts-actions">
                <button
                  type="button"
                  className="queue-alert-btn is-primary"
                  onClick={() => {
                    triggerHaptic(6);
                    setPushPromptDismissed(false);
                    try {
                      window.sessionStorage.removeItem(`thryve:notif-prompt-dismissed:${salonSlug}`);
                    } catch {
                      // ignore storage restrictions
                    }
                  }}
                >
                  Allow notifications
                </button>
              </div>
            </div>
          ) : null}

          {pushPromptMessage ? (
            <p className="notice-banner" role="status">{pushPromptMessage}</p>
          ) : null}

          {!pushAvailable && pushPermission !== "default" ? (
            (() => {
              const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
              const isIos = /iPad|iPhone|iPod/i.test(ua);
              const isStandalone =
                typeof window !== "undefined" &&
                (window.matchMedia?.("(display-mode: standalone)").matches ||
                  (window.navigator as unknown as { standalone?: boolean }).standalone === true);
              if (pushAvailability === "unsupported" && isIos && !isStandalone) {
                return (
                  <p className="notice-banner" role="status">
                    <span>
                      On iPhone (Safari &amp; Chrome), tap <strong>Share</strong> → <strong>Add to Home Screen</strong> to enable live queue notifications. You can still join and track your queue right here.
                    </span>
                  </p>
                );
              }
              return (
                <p className="notice-banner is-warn" role="status">
                  <span>
                    {pushAvailability === "unconfigured"
                      ? `Notifications aren't active on this build (missing: ${getMissingFirebaseKeys().join(", ")}).`
                      : getPushAvailabilityMessage(pushAvailability)}
                  </span>
                </p>
              );
            })()
          ) : null}

          {/* Active or Recent Queue Pass Callout */}
          {trackedVisit ? (
            <motion.section
              className={`queue-pass-callout ${activeTrackedVisit ? "is-active" : "is-recent"}`}
              aria-label="Your current queue entry"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: EASE_CALM }}
            >
              <div className="pass-callout-top">
                <div className="pass-callout-heading">
                  <span className="pass-callout-kicker">
                    {activeTrackedVisit ? "Active Visit" : "Recent Visit"}
                  </span>
                  <strong>
                    {activeTrackedVisit
                      ? "You're already in the queue"
                      : "Your latest queue entry"}
                  </strong>
                </div>
                <span className={`status-pill status-${trackedVisit.status.toLowerCase()}`}>
                  {trackedVisit.status === "WAITING"
                    ? "Waiting"
                    : trackedVisit.status === "ASSIGNED"
                      ? "Called"
                      : trackedVisit.status === "IN_PROGRESS"
                        ? "In service"
                        : trackedVisit.status === "COMPLETED"
                          ? "Completed"
                          : "No show"}
                </span>
              </div>

              <div className="pass-callout-bottom">
                <div>
                  <p className="pass-callout-token tabular">
                    {trackedVisit.queuePosition !== null
                      ? `Position #${trackedVisit.queuePosition}`
                      : trackedVisit.status === "ASSIGNED"
                        ? "You're called"
                        : trackedVisit.status === "IN_PROGRESS"
                          ? "In service"
                          : trackedVisit.status === "COMPLETED"
                            ? "Completed"
                            : trackedVisit.status === "SKIPPED"
                              ? "No show"
                              : "In queue"}
                  </p>
                  <p className="pass-callout-meta tabular">
                    {trackedVisit.customersAhead !== null
                      ? `${trackedVisit.customersAhead} ahead`
                      : "Live status"}
                    {trackedVisit.waitEstimateAvailable
                      ? ` · ${
                          trackedVisit.estimatedWait.minMinutes ===
                          trackedVisit.estimatedWait.maxMinutes
                            ? `${trackedVisit.estimatedWait.minMinutes} min`
                            : `${trackedVisit.estimatedWait.minMinutes}–${trackedVisit.estimatedWait.maxMinutes} min`
                        } wait`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="pass-callout-cta"
                  onClick={() => navigate(`/s/${salonSlug}/queue`)}
                >
                  Open
                  <ArrowRightIcon size={14} />
                </button>
              </div>
            </motion.section>
          ) : null}

          {refreshError ? (
            <p className="notice-banner" role="status">
              Availability may be out of date. The page will retry automatically.
            </p>
          ) : null}

          {/* Category Discovery Strip */}
          {categories.length > 0 ? (
            <ScreenReveal delay={0.06} className="landing-section">
              <div className="section-heading">
                <h2>Explore services</h2>
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  Full menu
                  <ChevronRightIcon size={14} />
                </button>
              </div>
              <div className="category-tile-strip">
                {categories.map((category) => {
                  const categoryImage = services.find(
                    (s) => s.category.trim().toLowerCase() === category.toLowerCase() && s.imageUrl,
                  )?.imageUrl;
                  return (
                    <button
                      key={category}
                      type="button"
                      className="category-tile"
                      onClick={() => {
                        triggerHaptic(6);
                        navigate(`/s/${salonSlug}/services?category=${encodeURIComponent(category)}`);
                      }}
                    >
                      <span className="category-tile-media">
                        {!failedImages[`cat-${category}`] ? (
                          <img
                            src={categoryImage || getCategoryImage(category)}
                            alt=""
                            loading="lazy"
                            onError={() =>
                              setFailedImages((c) => ({ ...c, [`cat-${category}`]: true }))
                            }
                          />
                        ) : (
                          <CategoryFallbackIcon category={category} size={18} />
                        )}
                      </span>
                      <span className="category-tile-label">{categoryLabel(category)}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="category-tile"
                  onClick={() => {
                    triggerHaptic(6);
                    navigate(`/s/${salonSlug}/services`);
                  }}
                >
                  <span className="category-tile-media is-all">
                    <MoreDotsIcon size={18} />
                  </span>
                  <span className="category-tile-label">All</span>
                </button>
              </div>
            </ScreenReveal>
          ) : null}

          {/* Stylist Team Strip */}
          {salon.barbers.length > 0 ? (
            <ScreenReveal delay={0.09} className="landing-section">
              <section aria-label="Barber availability">
                <div className="section-heading">
                  <h2>Barber availability</h2>
                  <span className="section-meta-count tabular">{salon.barbers.length} stylists</span>
                </div>
                <div className="barber-strip">
                  {salon.barbers.map((barber) => (
                    <article
                      className="barber-tile"
                      key={barber.id}
                      onClick={() => {
                        triggerHaptic(6);
                        setSelectedBarber(barber);
                      }}
                    >
                      <div
                        className={`barber-ring status-ring-${barber.availability.toLowerCase()}`}
                      >
                        {barber.profileImageUrl && !failedImages[`barber-${barber.id}`] ? (
                          <img
                            src={barber.profileImageUrl}
                            alt=""
                            loading="lazy"
                            onError={() =>
                              setFailedImages((c) => ({ ...c, [`barber-${barber.id}`]: true }))
                            }
                          />
                        ) : (
                          <span className="barber-initials" aria-hidden="true">
                            {getInitials(barber.name, "B")}
                          </span>
                        )}
                      </div>
                      <h3>{barber.name ?? "Barber"}</h3>
                      <p
                        className={`barber-status barber-status-${barber.availability.toLowerCase()}`}
                      >
                        <span className="barber-status-dot" aria-hidden="true" />
                        {barber.availability === "AVAILABLE"
                          ? "Available"
                          : barber.availability === "BUSY"
                            ? "Serving a customer"
                            : "Offline"}
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            </ScreenReveal>
          ) : null}

          {/* Curated Service Menu Preview */}
          {services.length > 0 ? (
            <ScreenReveal delay={0.12} className="landing-section">
              <section aria-label="Popular salon services">
                <div className="section-heading">
                  <h2>Popular services</h2>
                  <button
                    type="button"
                    className="inline-link"
                    onClick={() => navigate(`/s/${salonSlug}/services`)}
                  >
                    See all
                    <ChevronRightIcon size={14} />
                  </button>
                </div>
                <div className="editorial-preview-list">
                  {services.slice(0, 4).map((service) => (
                    <button
                      type="button"
                      className="editorial-preview-row"
                      key={service.id}
                      onClick={() => {
                        triggerHaptic(6);
                        navigate(
                          `/s/${salonSlug}/services?category=${encodeURIComponent(service.category)}`,
                        );
                      }}
                    >
                      <div className="preview-row-media">
                        {!failedImages[`svc-${service.id}`] ? (
                          <img
                            src={service.imageUrl || getCategoryImage(service.category)}
                            alt=""
                            loading="lazy"
                            onError={() =>
                              setFailedImages((c) => ({ ...c, [`svc-${service.id}`]: true }))
                            }
                          />
                        ) : (
                          <CategoryFallbackIcon category={service.category} size={16} />
                        )}
                      </div>
                      <div className="preview-row-copy">
                        <span className="preview-row-name">{service.name}</span>
                        <span className="preview-row-meta tabular">
                          {service.category} · {service.estimatedDuration} min
                        </span>
                      </div>
                      <div className="preview-row-end">
                        <strong className="tabular">₹{service.price}</strong>
                        <ChevronRightIcon size={15} />
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </ScreenReveal>
          ) : (
            <p className="landing-empty">This salon has not added any active services yet.</p>
          )}

          {/* Contact Row */}
          {salon.phone || salon.contactEmail ? (
            <ScreenReveal delay={0.15} className="landing-section">
              <section aria-label="Salon contact">
                <div className="section-heading">
                  <h2>Get in touch</h2>
                </div>
                <div className="contact-group">
                  {salon.phone ? (
                    <a href={`tel:${salon.phone}`} className="contact-row">
                      <span className="contact-row-label">
                        <PhoneIcon size={15} />
                        <span>Call salon</span>
                      </span>
                      <span className="contact-row-value tabular">{salon.phone}</span>
                    </a>
                  ) : null}
                  {salon.contactEmail ? (
                    <a href={`mailto:${salon.contactEmail}`} className="contact-row">
                      <span className="contact-row-label">
                        <MailIcon size={15} />
                        <span>Email salon</span>
                      </span>
                      <span className="contact-row-value">{salon.contactEmail}</span>
                    </a>
                  ) : null}
                </div>
              </section>
            </ScreenReveal>
          ) : null}
        </div>

        <div className="bottom-chrome-stack">
          {/* Sleek Primary Action Dock Integrated with Bottom Tab Bar */}
          <div className="floating-cta-above-nav">
            <motion.button
              className="primary-button full-width"
              type="button"
              disabled={
                (!activeTrackedVisit && !hasServices) ||
                trackingCheckLoading ||
                Boolean(trackingCheckError)
              }
              onClick={() => {
                triggerHaptic(10);
                if (activeTrackedVisit) {
                  navigate(`/s/${salonSlug}/queue`);
                } else if (!isCustomerSessionVerified() && !journey?.verifiedPhone) {
                  bookAfterVerification.current = true;
                  setVerificationOpen(true);
                } else {
                  navigate(`/s/${salonSlug}/services`);
                }
              }}
              whileTap={{ scale: 0.98 }}
            >
              <span>
                {activeTrackedVisit
                  ? "View My Queue"
                  : trackingCheckLoading
                    ? "Checking My Queue…"
                    : hasServices
                      ? "Book Your Turn"
                      : "No services available"}
              </span>
              <ArrowRightIcon size={17} />
            </motion.button>
            {!queue.acceptingEntries ? (
              <p className="dock-status-note" role="status">
                {getQueueStatusMessage(queue.status)}
              </p>
            ) : null}
          </div>

          <BottomNav
            salonSlug={salonSlug}
            selectedCount={journey?.selectedIds.length ?? 0}
            hasActiveQueue={activeTrackedVisit}
          />
        </div>

        {/* Salon Hours & Contact Bottom Sheet */}
        <BottomSheet
          open={infoSheetOpen}
          onClose={() => setInfoSheetOpen(false)}
          title={salon.name}
          subtitle={address || "Salon schedule & details"}
        >
          <div className="sheet-schedule-list">
            {WEEKDAYS.map((day) => {
              const period = salon.operatingHours?.[day];
              return (
                <div className="sheet-schedule-row" key={day}>
                  <span className="sheet-day-name">
                    {day.charAt(0).toUpperCase() + day.slice(1)}
                  </span>
                  <span className="sheet-day-hours tabular">
                    {!period
                      ? "Not set"
                      : period.closed
                        ? "Closed"
                        : `${formatTime(period.open)} – ${formatTime(period.close)}`}
                  </span>
                </div>
              );
            })}
          </div>
          {salon.phone || salon.contactEmail ? (
            <div className="sheet-contact-actions">
              {salon.phone ? (
                <a href={`tel:${salon.phone}`} className="secondary-button full-width">
                  <PhoneIcon size={15} />
                  <span>Call {salon.phone}</span>
                </a>
              ) : null}
              {salon.contactEmail ? (
                <a href={`mailto:${salon.contactEmail}`} className="secondary-button full-width">
                  <MailIcon size={15} />
                  <span>Email {salon.contactEmail}</span>
                </a>
              ) : null}
            </div>
          ) : null}
        </BottomSheet>

        {/* Barber Quick Detail Sheet */}
        <BottomSheet
          open={Boolean(selectedBarber)}
          onClose={() => setSelectedBarber(null)}
          title={selectedBarber?.name || "Stylist"}
          subtitle={salon.name}
        >
          {selectedBarber ? (
            <div className="sheet-barber-detail">
              <div className="sheet-barber-profile">
                <div
                  className={`barber-ring status-ring-${selectedBarber.availability.toLowerCase()}`}
                >
                  {selectedBarber.profileImageUrl ? (
                    <img src={selectedBarber.profileImageUrl} alt="" />
                  ) : (
                    <span className="barber-initials" aria-hidden="true">
                      {getInitials(selectedBarber.name, "B")}
                    </span>
                  )}
                </div>
                <div>
                  <p className="sheet-barber-status-label">
                    {selectedBarber.availability === "AVAILABLE"
                      ? "Currently available for walk-ins"
                      : selectedBarber.availability === "BUSY"
                        ? "Currently serving a customer"
                        : "Currently offline"}
                  </p>
                  <p className="sheet-barber-hint">
                    Queue assignments are balanced automatically across available stylists. You can
                    also mention a preference in your visit notes.
                  </p>
                </div>
              </div>
              {hasServices && !activeTrackedVisit ? (
                <button
                  type="button"
                  className="primary-button full-width"
                  onClick={() => {
                    setSelectedBarber(null);
                    navigate(`/s/${salonSlug}/services`);
                  }}
                >
                  <span>Browse services</span>
                  <ArrowRightIcon size={16} />
                </button>
              ) : null}
            </div>
          ) : null}
        </BottomSheet>

        <BottomSheet
          open={verificationOpen && !activeTrackedVisit}
          onClose={closeVerification}
          title="Verify your mobile"
          subtitle="Already booked on another browser or device? We'll bring your booking back."
        >
          <MobileVerification
            salonSlug={salonSlug}
            initialPhone={journey?.phone}
            onVerified={handleVerified}
          />
        </BottomSheet>

        <NotificationPermissionModal
          open={showNotifModal}
          salonSlug={salonSlug}
          salonName={salon.name}
          onClose={dismissNotifModal}
          onResult={(granted, message) => {
            if (typeof window !== "undefined" && "Notification" in window) {
              setPushPermission(window.Notification.permission);
            }
            savePushConsent(salonSlug, granted);
            journey?.setWebPushConsent(granted);
            setPushPromptMessage(message);
          }}
        />
      </div>
    </main>
  );
}
