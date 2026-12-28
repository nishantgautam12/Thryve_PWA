import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError, isCustomerSessionVerified } from "../../../lib/api/client";
import { getCustomerMessage } from "../../../lib/api/customer-message";
import { formatClock, formatInr, formatMinutes } from "../../../lib/format";
import { salonApi } from "../api/salon.api";
import { servicesApi } from "../../services/api/services.api";
import { queueApi } from "../../queue/api/queue.api";
import { getBookedName } from "../../queue/api/booked-name";
import {
  isActiveVisitStatus,
  type QueueAvailability,
  type Salon,
  type SalonService,
  type TrackingVisit,
} from "../../../types/api";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { SalonGalleryDeck } from "../../../components/salon/SalonGalleryDeck";
import { FeedbackState, LoadErrorState } from "../../../components/feedback/FeedbackState";
import { ScreenReveal } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  ChevronRightIcon,
  InfoCircleIcon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
} from "../../../components/icons/Icons";
import { getInitials } from "../../../lib/media/salonMedia";
import { useThemeColor } from "../../../lib/useThemeColor";
import { useOptionalJourney } from "../../../app/providers/JourneyProvider";
import { triggerHaptic } from "../../../lib/haptics";
import { savePushConsent } from "../../../lib/notifications/customer-push";
import { MobileLookup, type MobileLookupResult } from "../../customer/components/MobileLookup";
import { NotificationPermissionModal } from "../../queue/components/NotificationPermissionModal";
import { QueuePass } from "../../queue/components/QueuePass";

const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;
const SERVICES_SHOWN = 5;

function formatTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return value;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${match[2]} ${suffix}`;
}

function getToday(salon: Salon) {
  try {
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: salon.timezone })
      .format(new Date())
      .toLowerCase();
    return { weekday, hours: salon.operatingHours?.[weekday] };
  } catch {
    return { weekday: "", hours: undefined };
  }
}

function getOpeningLabel(nextOpeningAt: string, timeZone: string) {
  const date = new Date(nextOpeningAt);
  const time = formatClock(nextOpeningAt, timeZone);
  if (!time) return "";
  const day = (value: Date) =>
    new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", timeZone }).format(value);
  return day(date) === day(new Date())
    ? `opens ${time}`
    : `opens ${new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone }).format(date)} ${time}`;
}

function getStatusLabel(queue: QueueAvailability, salon: Salon) {
  switch (queue.status) {
    case "OPEN": {
      const { hours } = getToday(salon);
      return hours && !hours.closed ? `Open until ${formatTime(hours.close)}` : "Open now";
    }
    case "PAUSED":
      return "Queue paused";
    case "CLOSED": {
      const opening = queue.nextOpeningAt ? getOpeningLabel(queue.nextOpeningAt, queue.timezone) : "";
      return opening ? `Closed, ${opening}` : "Closed now";
    }
    case "INACTIVE":
      return "Not taking bookings";
    case "NO_ACTIVE_BARBER":
      return "No barber available";
  }
}

function getQueueStatusMessage(status: QueueAvailability["status"]) {
  switch (status) {
    case "PAUSED":
      return "The salon has paused its queue. You can still look through the services.";
    case "CLOSED":
      return "The queue opens again during salon hours.";
    case "INACTIVE":
      return "This salon isn't taking bookings at the moment.";
    case "NO_ACTIVE_BARBER":
      return "No barber is taking customers right now. Please check back shortly.";
    case "OPEN":
      return "";
  }
}

/** How busy the floor feels, from people waiting per barber on duty. */
function getMood({ waitingCount, activeBarbers }: QueueAvailability) {
  if (waitingCount === 0) return { level: 1, label: "Nobody waiting" };
  const perBarber = waitingCount / Math.max(1, activeBarbers);
  if (perBarber <= 1) return { level: 1, label: "Quiet right now" };
  if (perBarber <= 2.5) return { level: 2, label: "Steady right now" };
  return { level: 3, label: "Busy right now" };
}

function SalonLandingSkeleton() {
  return (
    <main className="screen duo" aria-label="Loading salon details" aria-busy="true">
      <div className="hero on-dark">
        <AppHeader />
        <div className="hero-copy">
          <div className="skeleton" style={{ height: 40, width: "70%" }} />
          <div className="skeleton" style={{ height: 20, width: "44%" }} />
        </div>
      </div>
      <div className="duo-main">
        <div className="wrap page-body landing-body is-lapped">
          <div className="skeleton is-raised" style={{ height: 148 }} />
          <div className="skeleton" style={{ height: 24, width: "34%" }} />
          <div className="skeleton" style={{ height: 220 }} />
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
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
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
  const showNotifModal =
    !loading &&
    !error &&
    !trackingCheckLoading &&
    !lookupOpen &&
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

  const closeLookup = () => {
    setLookupOpen(false);
    try {
      window.sessionStorage.setItem(`thryve:lookup-prompt-done:${salonSlug}`, "1");
    } catch {
      // ignore storage restrictions
    }
  };

  const handleLookup = ({ phone, visit }: MobileLookupResult) => {
    journey?.setPhone(phone);
    closeLookup();
    if (visit) {
      setTrackedVisit(visit);
      navigate(`/s/${salonSlug}/queue`);
    } else {
      setLookupMessage("No active booking found for this number. You can join the queue now.");
    }
  };

  useEffect(() => {
    let active = true;
    let checking = false;
    let prompted = false;
    const promptForLookup = () => {
      // A session verified earlier by OTP already resolves its number through My Queue.
      if (prompted || isCustomerSessionVerified()) return;
      prompted = true;
      try {
        if (window.sessionStorage.getItem(`thryve:lookup-prompt-done:${salonSlug}`) === "1") return;
      } catch {
        // ignore storage restrictions
      }
      setLookupOpen(true);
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
        if (!visit) promptForLookup();
      } catch (caught) {
        if (active) {
          setTrackingCheckError(getCustomerMessage(caught, "Unable to check your current queue entry."));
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
    window.addEventListener("online", checkMyQueue);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", checkMyQueue);
      window.removeEventListener("online", checkMyQueue);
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

  useThemeColor(error ? null : "#1f090f");

  if (loading) return <SalonLandingSkeleton />;
  if (error) {
    const reload = () => setRefresh((value) => value + 1);
    if (error.code === "SALON_INACTIVE") {
      return <FeedbackState title="Salon inactive" message={error.message} retry={reload} />;
    }
    return (
      <LoadErrorState
        title={error.status === 404 ? "Salon not found" : "Couldn't load salon"}
        message={getCustomerMessage(error, "Something went wrong on our side. Please try again.")}
        retry={reload}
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
  const today = getToday(salon);
  const hasServices = services.length > 0;
  const activeVisit = trackedVisit && isActiveVisitStatus(trackedVisit.status) ? trackedVisit : null;
  const showsFigures = queue.status !== "CLOSED" && queue.status !== "INACTIVE";
  const photos = Array.from(
    new Set([...(salon.galleryImages ?? []), salon.coverImageUrl ?? ""].filter(Boolean)),
  );

  function openService(id: string) {
    triggerHaptic(6);
    if (journey && !activeVisit && !journey.selectedIds.includes(id) && journey.selectedIds.length < 10) {
      journey.setSelectedIds([...journey.selectedIds, id]);
    }
    navigate(`/s/${salonSlug}/services`);
  }

  const mood = queue.acceptingEntries ? getMood(queue) : null;

  return (
    <main className="screen duo landing-screen">
      <section
        className={`hero on-dark ${activeVisit ? "is-short" : ""}`}
        aria-label={salon.name}
      >
        <SalonGalleryDeck images={photos} salonName={salon.name} />
        <AppHeader
          action={
            <button
              type="button"
              className="icon-button is-glass"
              aria-label="Salon hours and contact"
              onClick={() => setInfoSheetOpen(true)}
            >
              <InfoCircleIcon size={21} />
            </button>
          }
        />
        <ScreenReveal className="hero-copy">
          {salon.logoUrl && !failedImages["logo"] ? (
            <img
              className="salon-logo"
              src={salon.logoUrl}
              alt=""
              onError={() => setFailedImages((c) => ({ ...c, logo: true }))}
            />
          ) : null}
          <h1 className={salon.name.length > 26 ? "is-long" : ""}>{salon.name}</h1>
          <p className={`salon-status ${queue.acceptingEntries ? "is-open" : ""}`}>
            <i aria-hidden="true" />
            <span>{getStatusLabel(queue, salon)}</span>
          </p>
        </ScreenReveal>
      </section>

      <div className="duo-main">
        <div className={`wrap page-body landing-body ${activeVisit || showsFigures ? "is-lapped" : ""}`}>
          {activeVisit ? (
            <ScreenReveal>
              <section aria-label="Your current booking">
                <QueuePass
                  visit={activeVisit}
                  name={getBookedName(activeVisit.tokenNumber, activeVisit.joinedAt)}
                />
              </section>
            </ScreenReveal>
          ) : showsFigures ? (
            <ScreenReveal>
              <section className="floor" aria-label="Current queue">
                {mood ? (
                  <div className="floor-mood">
                    <h2>{mood.label}</h2>
                    <span className="mood-meter" data-level={mood.level} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                ) : null}
                <dl>
                  <div>
                    <dt>{queue.waitingCount === 1 ? "person waiting" : "people waiting"}</dt>
                    <dd className="tabular">{queue.waitingCount}</dd>
                  </div>
                  <div>
                    <dt>{queue.activeBarbers === 1 ? "barber on duty" : "barbers on duty"}</dt>
                    <dd className="tabular">{queue.activeBarbers}</dd>
                  </div>
                </dl>
              </section>
            </ScreenReveal>
          ) : null}

          {trackingCheckError ? (
            <p className="notice-banner is-warn" role="alert">
              <span>We couldn't check whether you already have a booking here.</span>
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>
                Retry
              </button>
            </p>
          ) : null}
          {refreshError ? (
            <p className="notice-banner" role="status">
              Queue details may be out of date. We'll keep trying.
            </p>
          ) : null}
          {pushPromptMessage ? (
            <p className="notice-banner" role="status">{pushPromptMessage}</p>
          ) : null}

          <section aria-labelledby="services-title">
            <div className="section-heading">
              <h2 id="services-title">Services</h2>
              {services.length > SERVICES_SHOWN ? (
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  See all {services.length}
                </button>
              ) : null}
            </div>
            {hasServices ? (
              <ul className="panel price-list">
                {services.slice(0, SERVICES_SHOWN).map((service) => (
                  <li key={service.id}>
                    <button type="button" className="price-row" onClick={() => openService(service.id)}>
                      <span className="row-copy">
                        <strong>{service.name}</strong>
                        <small className="tabular">{formatMinutes(service.estimatedDuration)}</small>
                      </span>
                      <span className="price tabular">{formatInr(service.price)}</span>
                      {activeVisit ? <ChevronRightIcon size={18} /> : <PlusIcon size={18} />}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="quiet">This salon hasn't added its services yet.</p>
            )}
          </section>

          {salon.barbers.length > 0 ? (
            <section aria-label="Barber availability">
              <div className="section-heading">
                <h2>Barbers today</h2>
              </div>
              <ul className="barber-strip">
                {salon.barbers.map((barber) => (
                  <li key={barber.id} data-availability={barber.availability}>
                    {barber.profileImageUrl && !failedImages[`barber-${barber.id}`] ? (
                      <img
                        className="avatar"
                        src={barber.profileImageUrl}
                        alt=""
                        loading="lazy"
                        onError={() => setFailedImages((c) => ({ ...c, [`barber-${barber.id}`]: true }))}
                      />
                    ) : (
                      <span className="avatar" aria-hidden="true">
                        {getInitials(barber.name, "B")}
                      </span>
                    )}
                    <strong>{barber.name ?? "Barber"}</strong>
                    <small>
                      {barber.availability === "AVAILABLE"
                        ? "Available"
                        : barber.availability === "BUSY"
                          ? "With a customer"
                          : "Offline"}
                    </small>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {address ? (
            <button type="button" className="address-row" onClick={() => setInfoSheetOpen(true)}>
              <MapPinIcon size={20} />
              <span>{address}</span>
              <ChevronRightIcon size={18} />
            </button>
          ) : null}
        </div>

        <div className="dock has-nav">
          <div className="dock-inner">
            {lookupMessage && !activeVisit ? (
              <p className="dock-note" role="status">{lookupMessage}</p>
            ) : null}
            {!queue.acceptingEntries && !activeVisit ? (
              <p className="dock-note" role="status">{getQueueStatusMessage(queue.status)}</p>
            ) : null}
            <button
              className="primary-button full-width"
              type="button"
              disabled={
                (!activeVisit && !hasServices) || trackingCheckLoading || Boolean(trackingCheckError)
              }
              onClick={() => {
                triggerHaptic(10);
                navigate(`/s/${salonSlug}/${activeVisit ? "queue" : "services"}`);
              }}
            >
              <span>
                {activeVisit
                  ? "View My Queue"
                  : trackingCheckLoading
                    ? "One moment…"
                    : !hasServices
                      ? "No services available"
                      : queue.acceptingEntries
                        ? "Join the queue"
                        : "Browse services"}
              </span>
              <ArrowRightIcon size={18} />
            </button>
          </div>
          <BottomNav salonSlug={salonSlug} hasActiveQueue={Boolean(activeVisit)} />
        </div>
      </div>

      <BottomSheet
        open={infoSheetOpen}
        onClose={() => setInfoSheetOpen(false)}
        title={salon.name}
        subtitle={address || undefined}
      >
        {salon.description ? <p className="sheet-text">{salon.description}</p> : null}
        <dl className="detail-rows">
          {WEEKDAYS.map((day) => {
            const period = salon.operatingHours?.[day];
            return (
              <div key={day} className={day === today.weekday ? "is-today" : ""}>
                <dt>{day.charAt(0).toUpperCase() + day.slice(1)}</dt>
                <dd className="tabular">
                  {!period
                    ? "Not set"
                    : period.closed
                      ? "Closed"
                      : `${formatTime(period.open)} – ${formatTime(period.close)}`}
                </dd>
              </div>
            );
          })}
        </dl>
        {salon.phone || salon.contactEmail ? (
          <div className="button-row">
            {salon.phone ? (
              <a href={`tel:${salon.phone}`} className="secondary-button">
                <PhoneIcon size={17} />
                <span>Call</span>
              </a>
            ) : null}
            {salon.contactEmail ? (
              <a href={`mailto:${salon.contactEmail}`} className="secondary-button">
                <MailIcon size={17} />
                <span>Email</span>
              </a>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <BottomSheet
        open={lookupOpen && !activeVisit}
        onClose={closeLookup}
        title="Enter your mobile number"
        subtitle="If you've already booked here, we'll take you straight to your place in the queue."
      >
        <MobileLookup
          salonSlug={salonSlug}
          initialPhone={journey?.phone}
          onResult={handleLookup}
          onSkip={closeLookup}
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
    </main>
  );
}
