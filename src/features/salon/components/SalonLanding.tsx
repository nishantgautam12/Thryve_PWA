import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ApiError } from "../../../lib/api/client";
import { salonApi } from "../api/salon.api";
import { servicesApi } from "../../services/api/services.api";
import { queueApi } from "../../queue/api/queue.api";
import {
  isActiveVisitStatus,
  type QueueAvailability,
  type Salon,
  type SalonService,
  type TrackingVisit,
} from "../../../types/api";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import {
  ArrowRightIcon,
  ClockIcon,
  MailIcon,
  MapPinIcon,
  MoreDotsIcon,
  PhoneIcon,
  ScissorsIcon,
  UsersIcon,
} from "../../../components/icons/Icons";
import { SALON_HERO_IMAGE, getCategoryImage, getInitials } from "../../../lib/media/salonMedia";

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
    if (!period) return { label: "Hours not listed" };
    if (period.closed) return { label: "Closed today" };
    return {
      label: `Today ${formatTime(period.open)} – ${formatTime(period.close)}`,
      close: formatTime(period.close),
    };
  } catch {
    return { label: "Hours not available" };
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
      <div className="phone-shell landing-shell">
        <AppHeader />
        <div className="landing-skeleton" aria-label="Loading salon details" aria-busy="true">
          <div className="skeleton-block skeleton-hero-card" />
          <div className="skeleton-block skeleton-status" />
          <div className="skeleton-block skeleton-section" />
        </div>
      </div>
    </main>
  );
}

const cardReveal = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export function SalonLanding() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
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
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let checking = false;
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
  const initials = getInitials(salon.name);
  const barberAvailabilitySummary =
    queue.availableBarbers > 0
      ? `${queue.availableBarbers} available ${queue.availableBarbers === 1 ? "barber" : "barbers"}`
      : "No barbers available right now";
  const activeTrackedVisit = trackedVisit && isActiveVisitStatus(trackedVisit.status);
  const registeredBarbers = queue.totalBarbers ?? salon.totalBarbers ?? salon.barbers.length;

  return (
    <main className="screen landing-screen">
      <div className="phone-shell landing-shell">
        {/* Top Storefront Header */}
        <AppHeader
          salonSlug={salonSlug}
          queueTokenNumber={activeTrackedVisit ? trackedVisit.tokenNumber : undefined}
        />

        <div className="landing-scroll-body">
          {/* Zomato/Swiggy Style Rounded Venue Showcase Card */}
          <motion.section
            className="venue-hero-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={`venue-banner ${heroImageFailed ? "is-fallback" : ""}`}>
              {!heroImageFailed ? (
                <img
                  src={SALON_HERO_IMAGE}
                  alt=""
                  className="venue-banner-photo"
                  onError={() => setHeroImageFailed(true)}
                />
              ) : null}
              <div className="venue-banner-scrim" aria-hidden="true" />
              <div className="venue-banner-top">
                {salon.logoUrl ? (
                  <img className="salon-hero-logo" src={salon.logoUrl} alt={`${salon.name} logo`} />
                ) : (
                  <span className="salon-hero-logo salon-hero-initials" aria-hidden="true">
                    {initials}
                  </span>
                )}
                <span className={`queue-badge ${queue.acceptingEntries ? "is-open" : "is-closed"}`}>
                  <i aria-hidden="true" />
                  {getQueueStatusLabel(queue.status)}
                </span>
              </div>
              <div className="venue-banner-bottom">
                <h1>{salon.name}</h1>
                {address ? (
                  <p className="salon-location">
                    <MapPinIcon size={14} />
                    <span>{address}</span>
                  </p>
                ) : null}
              </div>
            </div>

            {/* Swiggy-style 3-Metric Pulse Bar directly docked below Banner */}
            <div className="venue-pulse-bar" aria-label="Current salon status">
              <div className="venue-pulse-cell">
                <span className="venue-pulse-label">
                  <ClockIcon size={13} />
                  Today
                </span>
                <strong>{today.close ? `Until ${today.close}` : today.label}</strong>
                <small>{queue.acceptingEntries ? "Open now" : getQueueStatusLabel(queue.status)}</small>
              </div>
              <div className="venue-pulse-cell">
                <span className="venue-pulse-label">
                  <ScissorsIcon size={13} />
                  Active barbers
                </span>
                <strong>{queue.activeBarbers}</strong>
                <small>{barberAvailabilitySummary}</small>
                <small>{registeredBarbers} registered</small>
              </div>
              <div className="venue-pulse-cell">
                <span className="venue-pulse-label">
                  <UsersIcon size={13} />
                  In queue
                </span>
                <strong>{queue.waitingCount}</strong>
                <small>customers waiting</small>
              </div>
            </div>
          </motion.section>

          {salon.description ? <p className="venue-bio">{salon.description}</p> : null}

          {trackingCheckError ? (
            <p className="queue-availability-note" role="alert">
              Couldn't verify your saved queue entry. Retry before starting another booking.{" "}
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>
                Retry
              </button>
            </p>
          ) : null}

          {/* Active Queue Callout */}
          {trackedVisit ? (
            <motion.section
              className={`queue-alert-card ${activeTrackedVisit ? "is-active" : ""}`}
              aria-label="Your current queue entry"
              variants={cardReveal}
              initial="hidden"
              animate="visible"
            >
              <div className="queue-alert-top">
                <div>
                  <span className="queue-alert-kicker">
                    {activeTrackedVisit ? "Active Visit" : "Recent Visit"}
                  </span>
                  <strong>
                    {activeTrackedVisit
                      ? "You're already in the queue"
                      : "Your latest queue entry"}
                  </strong>
                </div>
                <span className={`status-pill status-${trackedVisit.status.toLowerCase()}`}>
                  {trackedVisit.status === "ASSIGNED"
                    ? "Called"
                    : trackedVisit.status === "SKIPPED"
                      ? "No show"
                      : trackedVisit.status.replaceAll("_", " ")}
                </span>
              </div>

              <div className="queue-alert-bottom">
                <div>
                  <p className="queue-alert-token">
                    Token #T-{String(trackedVisit.tokenNumber).padStart(3, "0")}
                  </p>
                  <p className="queue-alert-details">
                    {trackedVisit.queuePosition !== null
                      ? `Position ${trackedVisit.queuePosition}`
                      : "Position unavailable"}
                    {trackedVisit.customersAhead !== null
                      ? ` · ${trackedVisit.customersAhead} ahead`
                      : ""}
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
                  className="queue-alert-cta"
                  onClick={() => navigate(`/s/${salonSlug}/queue`)}
                >
                  Open
                  <ArrowRightIcon size={14} />
                </button>
              </div>
            </motion.section>
          ) : null}

          {refreshError ? (
            <p className="queue-availability-note" role="status">
              Availability may be out of date. The page will retry automatically.
            </p>
          ) : null}

          {/* Swiggy/Zomato Horizontal Photo Category Stories */}
          {categories.length > 0 ? (
            <section className="story-categories-section" aria-label="Browse services">
              <div className="section-heading">
                <h2>Explore menu</h2>
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  Full menu
                  <ArrowRightIcon size={14} />
                </button>
              </div>
              <div className="story-carousel">
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    className="story-category-item"
                    onClick={() =>
                      navigate(`/s/${salonSlug}/services?category=${encodeURIComponent(category)}`)
                    }
                  >
                    <span className="story-thumb">
                      <img src={getCategoryImage(category)} alt="" loading="lazy" />
                    </span>
                    <span className="story-label">{categoryLabel(category)}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="story-category-item"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  <span className="story-thumb is-all">
                    <MoreDotsIcon size={20} />
                  </span>
                  <span className="story-label">All</span>
                </button>
              </div>
            </section>
          ) : null}

          {/* Horizontal Stylist Story Avatars */}
          {salon.barbers.length > 0 ? (
            <motion.section
              className="barber-availability-section"
              aria-label="Barber availability"
              variants={cardReveal}
              initial="hidden"
              animate="visible"
            >
              <div className="section-heading">
                <h2>Barber availability</h2>
                <span className="section-meta-count">{salon.barbers.length} stylists</span>
              </div>
              <div className="barber-story-strip">
                {salon.barbers.map((barber) => (
                  <article className="barber-story-card" key={barber.id}>
                    <div
                      className={`barber-story-ring status-ring-${barber.availability.toLowerCase()}`}
                    >
                      {barber.profileImageUrl ? (
                        <img src={barber.profileImageUrl} alt="" loading="lazy" />
                      ) : (
                        <span className="barber-avatar" aria-hidden="true">
                          {getInitials(barber.name, "B")}
                        </span>
                      )}
                    </div>
                    <h3>{barber.name ?? "Barber"}</h3>
                    <p className={`barber-status barber-status-${barber.availability.toLowerCase()}`}>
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
            </motion.section>
          ) : null}

          {/* Zomato/Swiggy Split Dish/Service Cards Preview */}
          {services.length > 0 ? (
            <motion.section
              className="landing-service-preview"
              aria-label="Popular salon services"
              variants={cardReveal}
              initial="hidden"
              animate="visible"
            >
              <div className="section-heading">
                <h2>Popular services</h2>
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  See all
                  <ArrowRightIcon size={14} />
                </button>
              </div>
              <div className="swiggy-preview-list">
                {services.slice(0, 3).map((service) => (
                  <article
                    className="swiggy-menu-card is-preview"
                    key={service.id}
                    onClick={() =>
                      navigate(
                        `/s/${salonSlug}/services?category=${encodeURIComponent(service.category)}`,
                      )
                    }
                  >
                    <div className="swiggy-menu-copy">
                      <span className="swiggy-category-pill">{service.category}</span>
                      <h3>{service.name}</h3>
                      <div className="swiggy-price-duration">
                        <strong className="service-price">₹{service.price}</strong>
                        <span className="service-duration-chip">
                          <ClockIcon size={12} />
                          {service.estimatedDuration} min
                        </span>
                      </div>
                      {service.description ? (
                        <p className="swiggy-menu-desc">{service.description}</p>
                      ) : null}
                    </div>
                    <div className="swiggy-menu-media">
                      <img
                        src={getCategoryImage(service.category)}
                        alt=""
                        loading="lazy"
                        className="swiggy-menu-photo"
                      />
                      <span className="swiggy-add-badge">Book</span>
                    </div>
                  </article>
                ))}
              </div>
            </motion.section>
          ) : (
            <p className="landing-empty">This salon has not added any active services yet.</p>
          )}

          {salon.phone || salon.contactEmail ? (
            <section className="salon-contact" aria-label="Salon contact">
              <div className="section-heading">
                <h2>Questions? Get in touch</h2>
              </div>
              <div className="contact-links">
                {salon.phone ? (
                  <a href={`tel:${salon.phone}`} className="contact-row">
                    <span className="contact-row-label">
                      <PhoneIcon size={15} />
                      Call salon
                    </span>
                    <span className="contact-row-value">{salon.phone}</span>
                  </a>
                ) : null}
                {salon.contactEmail ? (
                  <a href={`mailto:${salon.contactEmail}`} className="contact-row">
                    <span className="contact-row-label">
                      <MailIcon size={15} />
                      Email salon
                    </span>
                    <span className="contact-row-value">{salon.contactEmail}</span>
                  </a>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>

        {/* Swiggy/Zomato Floating Sticky CTA Dock */}
        <div className="floating-bottom-dock">
          <motion.button
            className="primary-button full-width cta-shimmer"
            type="button"
            disabled={
              (!activeTrackedVisit && !hasServices) ||
              trackingCheckLoading ||
              Boolean(trackingCheckError)
            }
            onClick={() =>
              activeTrackedVisit
                ? navigate(`/s/${salonSlug}/queue`)
                : navigate(`/s/${salonSlug}/services`)
            }
            whileTap={{ scale: 0.985 }}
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
      </div>
    </main>
  );
}
