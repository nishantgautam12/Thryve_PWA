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
          <div className="skeleton-block skeleton-title-block" />
          <div className="skeleton-block skeleton-status" />
          <div className="skeleton-block skeleton-section" />
        </div>
      </div>
    </main>
  );
}

const sectionReveal = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] as const },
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
        <AppHeader
          salonSlug={salonSlug}
          queueTokenNumber={activeTrackedVisit ? trackedVisit.tokenNumber : undefined}
        />

        <div className="landing-content">
          {/* Editorial Salon Showcase */}
          <motion.section
            className="salon-showcase"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={`salon-visual-frame ${heroImageFailed ? "is-fallback" : ""}`}>
              {!heroImageFailed ? (
                <img
                  src={SALON_HERO_IMAGE}
                  alt=""
                  className="salon-visual-photo"
                  onError={() => setHeroImageFailed(true)}
                />
              ) : null}
              <div className="salon-visual-scrim" aria-hidden="true" />
              <div className="salon-visual-overlay">
                {salon.logoUrl ? (
                  <img
                    className="salon-hero-logo"
                    src={salon.logoUrl}
                    alt={`${salon.name} logo`}
                  />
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
            </div>

            <div className="salon-editorial-header">
              <p className="eyebrow">WALK-IN CONCIERGE</p>
              <h1>{salon.name}</h1>
              {salon.description ? <p className="salon-description">{salon.description}</p> : null}
              {address ? (
                <p className="salon-location">
                  <MapPinIcon size={15} />
                  <span>{address}</span>
                </p>
              ) : null}
            </div>
          </motion.section>

          {/* Error / Active Queue Callout */}
          {trackingCheckError ? (
            <p className="queue-availability-note" role="alert">
              Couldn't verify your saved queue entry. Retry before starting another booking.{" "}
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>
                Retry
              </button>
            </p>
          ) : null}

          {trackedVisit ? (
            <motion.section
              className={`queue-alert-card ${activeTrackedVisit ? "is-active" : ""}`}
              aria-label="Your current queue entry"
              variants={sectionReveal}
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

          {/* Studio Pulse Ledger */}
          <motion.section
            className="landing-status-ledger"
            aria-label="Current salon status"
            variants={sectionReveal}
            initial="hidden"
            animate="visible"
          >
            <article className="ledger-cell">
              <div className="ledger-head">
                <ClockIcon size={14} />
                <span className="stat-label">Today</span>
              </div>
              <strong>{today.close ? `Until ${today.close}` : today.label}</strong>
              <small>{queue.acceptingEntries ? "Open now" : getQueueStatusLabel(queue.status)}</small>
            </article>

            <article className="ledger-cell">
              <div className="ledger-head">
                <ScissorsIcon size={14} />
                <span className="stat-label">Active barbers</span>
              </div>
              <strong>{queue.activeBarbers}</strong>
              <small>{barberAvailabilitySummary}</small>
              <small>{registeredBarbers} registered</small>
            </article>

            <article className="ledger-cell">
              <div className="ledger-head">
                <UsersIcon size={14} />
                <span className="stat-label">Customers in queue</span>
              </div>
              <strong>{queue.waitingCount}</strong>
              <small>customers waiting</small>
            </article>
          </motion.section>

          {/* Team / Barber Availability */}
          {salon.barbers.length > 0 ? (
            <motion.section
              className="barber-availability-section"
              aria-label="Barber availability"
              variants={sectionReveal}
              initial="hidden"
              animate="visible"
            >
              <div className="section-heading">
                <div>
                  <p className="eyebrow">THE TEAM</p>
                  <h2>Barber availability</h2>
                </div>
              </div>
              <div className="barber-grid">
                {salon.barbers.map((barber) => (
                  <article className="barber-card" key={barber.id}>
                    <div
                      className={`barber-avatar-wrap status-ring-${barber.availability.toLowerCase()}`}
                    >
                      {barber.profileImageUrl ? (
                        <img src={barber.profileImageUrl} alt="" loading="lazy" />
                      ) : (
                        <span className="barber-avatar" aria-hidden="true">
                          {getInitials(barber.name, "B")}
                        </span>
                      )}
                    </div>
                    <div className="barber-info">
                      <h3>{barber.name ?? "Barber"}</h3>
                      <p className={`barber-status barber-status-${barber.availability.toLowerCase()}`}>
                        <span className="barber-status-dot" aria-hidden="true" />
                        {barber.availability === "AVAILABLE"
                          ? "Available"
                          : barber.availability === "BUSY"
                            ? "Serving a customer"
                            : "Offline"}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </motion.section>
          ) : null}

          {/* Categories & Services Preview */}
          <motion.section
            className="landing-menu-section"
            aria-label="Browse services"
            variants={sectionReveal}
            initial="hidden"
            animate="visible"
          >
            {categories.length > 0 ? (
              <div className="category-strip">
                {categories.slice(0, 4).map((category) => (
                  <button
                    className="category-tile"
                    type="button"
                    key={category}
                    onClick={() =>
                      navigate(`/s/${salonSlug}/services?category=${encodeURIComponent(category)}`)
                    }
                  >
                    <img
                      src={getCategoryImage(category)}
                      alt=""
                      loading="lazy"
                      className="category-tile-img"
                    />
                    <span className="category-tile-scrim" aria-hidden="true" />
                    <span className="category-tile-label">{categoryLabel(category)}</span>
                  </button>
                ))}
                {categories.length > 4 ? (
                  <button
                    className="category-tile category-tile--more"
                    type="button"
                    onClick={() => navigate(`/s/${salonSlug}/services`)}
                  >
                    <span className="category-tile-more-icon" aria-hidden="true">
                      <ArrowRightIcon size={18} />
                    </span>
                    <span className="category-tile-label">All Menu</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <p className="landing-empty">This salon has not added any active services yet.</p>
            )}
          </motion.section>

          {services.length > 0 ? (
            <motion.section
              className="landing-service-preview"
              aria-label="Popular salon services"
              variants={sectionReveal}
              initial="hidden"
              animate="visible"
            >
              <div className="section-heading">
                <div>
                  <p className="eyebrow">THE SALON MENU</p>
                  <h2>Popular services</h2>
                </div>
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => navigate(`/s/${salonSlug}/services`)}
                >
                  See all
                  <ArrowRightIcon size={14} />
                </button>
              </div>
              <div className="editorial-menu-list">
                {services.slice(0, 3).map((service) => (
                  <article className="landing-service" key={service.id}>
                    <div className="landing-service-copy">
                      <div className="landing-service-top">
                        <h3>{service.name}</h3>
                        <span className="service-duration-chip">{service.estimatedDuration} min</span>
                      </div>
                      {service.description ? <p>{service.description}</p> : null}
                    </div>
                    <strong className="service-price">₹{service.price}</strong>
                  </article>
                ))}
              </div>
            </motion.section>
          ) : null}

          {salon.phone || salon.contactEmail ? (
            <section className="salon-contact" aria-label="Salon contact">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">CONCIERGE</p>
                  <h2>Questions? Get in touch</h2>
                </div>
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

        <div className="landing-booking-dock">
          <button
            className="primary-button full-width"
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
          </button>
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
