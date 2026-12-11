import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ApiError } from "../../../lib/api/client";
import { salonApi } from "../api/salon.api";
import { servicesApi } from "../../services/api/services.api";
import { queueApi } from "../../queue/api/queue.api";
import { isActiveVisitStatus, type QueueAvailability, type Salon, type SalonService, type TrackingVisit } from "../../../types/api";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";

const HERO_IMAGE = "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1400&q=80";

const CATEGORY_IMAGES: Record<string, string> = {
  hair: "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=400&q=80",
  beard: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=400&q=80",
  skin: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=400&q=80",
  facial: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=400&q=80",
  combo: "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=400&q=80",
};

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
    }).format(new Date()).toLowerCase();
    const period = salon.operatingHours?.[weekday];
    if (!period) return { label: "Hours not listed" };
    if (period.closed) return { label: "Closed today" };
    return { label: `Today ${formatTime(period.open)} – ${formatTime(period.close)}`, close: formatTime(period.close) };
  } catch {
    return { label: "Hours not available" };
  }
}

function categoryIcon(category: string) {
  const normalized = category.toLowerCase();
  if (normalized.includes("beard")) return "✂";
  if (normalized.includes("skin") || normalized.includes("facial")) return "✦";
  if (normalized.includes("combo")) return "✂✦";
  return "⌁";
}

function categoryLabel(category: string) {
  const normalized = category.toLowerCase();
  if (normalized.includes("skin")) return "Facial";
  if (normalized.includes("hair")) return "Haircut";
  return category;
}

function getCategoryImage(category: string) {
  const normalized = category.toLowerCase();
  if (normalized.includes("beard")) return CATEGORY_IMAGES.beard;
  if (normalized.includes("skin") || normalized.includes("facial")) return CATEGORY_IMAGES.skin;
  if (normalized.includes("combo")) return CATEGORY_IMAGES.combo;
  return CATEGORY_IMAGES.hair;
}

function getQueueStatusLabel(status: QueueAvailability["status"]) {
  switch (status) {
    case "OPEN": return "Taking walk-ins";
    case "PAUSED": return "Queue paused";
    case "CLOSED": return "Closed now";
    case "INACTIVE": return "Salon inactive";
    case "NO_ACTIVE_BARBER": return "No barber available";
  }
}

function getQueueStatusMessage(status: QueueAvailability["status"]) {
  switch (status) {
    case "PAUSED": return "Queue temporarily paused by the salon.";
    case "CLOSED": return "The salon is currently outside its configured opening hours.";
    case "INACTIVE": return "This salon is inactive and cannot accept queue entries.";
    case "NO_ACTIVE_BARBER": return "No barber is currently available to take queue entries.";
    case "OPEN": return "";
  }
}

function SalonLandingSkeleton() {
  return (
    <main className="screen landing-screen">
      <div className="phone-shell landing-shell">
        <AppHeader />
        <div className="landing-skeleton" aria-label="Loading salon details" aria-busy="true">
          <div className="skeleton-block skeleton-brand" style={{ height: 280, borderRadius: 0 }} />
          <div className="skeleton-block skeleton-status" style={{ marginTop: 16 }} />
          <div className="skeleton-block skeleton-section" style={{ marginTop: 16 }} />
        </div>
      </div>
    </main>
  );
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } }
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
          setTrackingCheckError(caught instanceof ApiError
            ? caught.message
            : "Unable to check your current queue entry.");
        }
      } finally {
        checking = false;
        if (active) setTrackingCheckLoading(false);
      }
    };
    void checkMyQueue();
    const interval = window.setInterval(() => { void checkMyQueue(); }, 30_000);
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
            setError(new ApiError("SALON_INACTIVE", "This salon is inactive and cannot accept queue entries.", 404));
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
          setError(caught instanceof ApiError
            ? caught
            : new ApiError("REQUEST_FAILED", "Unable to load this salon.", 0));
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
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
          setSalon((current) => current
            ? { ...current, barbers: queueResult.barbers ?? current.barbers }
            : current);
          setQueue(queueResult);
          setError(null);
          setRefreshError(null);
        }
      } catch (caught) {
        if (active) {
          setRefreshError(caught instanceof ApiError
            ? caught
            : new ApiError("REQUEST_FAILED", "Unable to refresh barber availability.", 0));
        }
      } finally {
        refreshing = false;
      }
    };
    const interval = window.setInterval(() => { void refreshAvailability(); }, 60_000);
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
        message={isInactive
          ? error.message
          : isNotFound ? "This salon link is invalid or no longer active." : error.message}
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
  ].filter(Boolean).join(", ");
  const today = getTodayHours(salon);
  const categories = Array.from(new Set(
    services.map((service) => service.category.trim()).filter(Boolean),
  ));
  const hasServices = services.length > 0;
  const initials = salon.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const barberAvailabilitySummary = queue.availableBarbers > 0
    ? `${queue.availableBarbers} available ${queue.availableBarbers === 1 ? "barber" : "barbers"}`
    : "No barbers available right now";
  const activeTrackedVisit = trackedVisit && isActiveVisitStatus(trackedVisit.status);

  const statusCardVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] as const } }
  };

  return (
    <main className="screen landing-screen">
      <div className="phone-shell landing-shell">
        <AppHeader
          salonSlug={salonSlug}
          queueTokenNumber={activeTrackedVisit ? trackedVisit.tokenNumber : undefined}
        />
        <section className="salon-hero" style={{ backgroundImage: `linear-gradient(180deg, rgba(44,44,46,0.08) 8%, rgba(44,44,46,0.84) 100%), url("${HERO_IMAGE}")` }}>
          <div className="salon-hero-top">
            {salon.logoUrl
              ? <img className="salon-hero-logo" src={salon.logoUrl} alt={`${salon.name} logo`} />
              : <span className="salon-hero-logo salon-hero-initials" aria-hidden="true">{initials}</span>}
            <motion.span
              className={`queue-badge ${queue.acceptingEntries ? "is-open" : "is-closed"}`}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.2 }}
            >
              <i aria-hidden="true" />
              {getQueueStatusLabel(queue.status)}
            </motion.span>
          </div>
          <div className="salon-hero-copy">
            <motion.p className="eyebrow" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>WELCOME TO</motion.p>
            <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.4 }}>{salon.name}</motion.h1>
            {address ? <motion.p className="salon-location" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.5 }}><span aria-hidden="true">⌖</span>{address}</motion.p> : null}
          </div>
        </section>

        <div className="landing-body">
          {trackingCheckError ? (
            <motion.p className="queue-availability-note" role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
              Couldn't verify your saved queue entry. Retry before starting another booking.{" "}
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>
            </motion.p>
          ) : null}
          {trackedVisit ? (
            <motion.section className="queue-alert" aria-label="Your current queue entry" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
              <div className="queue-alert-heading">
                <strong>{activeTrackedVisit ? "You're already in the queue" : "Your latest queue entry"}</strong>
                <span className={`tracking-status status-${trackedVisit.status.toLowerCase()}`}>
                  {trackedVisit.status === "ASSIGNED" ? "Called" : trackedVisit.status === "SKIPPED" ? "No show" : trackedVisit.status.replaceAll("_", " ")}
                </span>
              </div>
              <motion.p className="queue-alert-token" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>Token #T-{String(trackedVisit.tokenNumber).padStart(3, "0")}</motion.p>
              <motion.p className="queue-alert-details" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                {trackedVisit.queuePosition !== null ? `Position ${trackedVisit.queuePosition}` : "Position unavailable"}
                {trackedVisit.customersAhead !== null ? ` · ${trackedVisit.customersAhead} ahead` : ""}
                {trackedVisit.waitEstimateAvailable
                  ? ` · ${trackedVisit.estimatedWait.minMinutes === trackedVisit.estimatedWait.maxMinutes
                    ? `${trackedVisit.estimatedWait.minMinutes} min`
                    : `${trackedVisit.estimatedWait.minMinutes}–${trackedVisit.estimatedWait.maxMinutes} min`} wait`
                  : ""}
              </motion.p>
            </motion.section>
          ) : null}
          {refreshError ? (
            <motion.p className="queue-availability-note" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
              Availability may be out of date. The page will retry automatically.
            </motion.p>
          ) : null}
          <motion.section className="landing-status-grid" aria-label="Current salon status" variants={containerVariants} initial="hidden" animate="visible">
            <motion.article className="landing-stat" variants={statusCardVariants}>
              <span className="stat-icon" aria-hidden="true">◷</span>
              <span className="stat-label">Today</span>
              <strong>{today.close ? `Until ${today.close}` : today.label}</strong>
              <small>{queue.acceptingEntries ? "Open now" : getQueueStatusLabel(queue.status)}</small>
            </motion.article>
            <motion.article className="landing-stat landing-hours-stat" variants={statusCardVariants}>
              <span className="stat-icon" aria-hidden="true">♙</span>
              <span className="stat-label">Active barbers</span>
              <strong>{queue.activeBarbers}</strong>
              <small>{barberAvailabilitySummary}</small>
              <small>{queue.totalBarbers ?? salon.totalBarbers ?? 0} registered</small>
            </motion.article>
            <motion.article className="landing-stat" variants={statusCardVariants}>
              <span className="stat-icon" aria-hidden="true">♧</span>
              <span className="stat-label">Customers in queue</span>
              <strong>{queue.waitingCount}</strong>
              <small>customers waiting</small>
            </motion.article>
          </motion.section>
          <motion.section className="category-section" aria-label="Browse services" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.2 }}>
            {categories.length ? (
              <div className="category-grid">
                {categories.slice(0, 4).map((category) => (
                  <motion.button
                    className="category-card"
                    type="button"
                    key={category}
                    onClick={() => navigate(`/s/${salonSlug}/services?category=${encodeURIComponent(category)}`)}
                    whileHover={{ y: -2, boxShadow: "0 8px 24px rgba(44,44,46,0.1)" }}
                    whileTap={{ scale: 0.98 }}
                    style={{ backgroundImage: `linear-gradient(180deg, rgba(44,44,46,0) 60%, rgba(44,44,46,0.7) 100%), url("${getCategoryImage(category)}")` }}
                  >
                    <span className="category-card-icon" aria-hidden="true">{categoryIcon(category)}</span>
                    <span className="category-card-label">{categoryLabel(category)}</span>
                  </motion.button>
                ))}
                {categories.length > 4 && (
                  <motion.button
                    className="category-card more-category-card"
                    type="button"
                    onClick={() => navigate(`/s/${salonSlug}/services`)}
                    whileHover={{ y: -2, boxShadow: "0 8px 24px rgba(44,44,46,0.1)" }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <span className="category-card-icon" aria-hidden="true">···</span>
                    <span className="category-card-label">More</span>
                  </motion.button>
                )}
              </div>
            ) : (
              <p className="landing-empty">This salon has not added any active services yet.</p>
            )}
          </motion.section>
          {salon.barbers.length > 0 ? (
            <motion.section className="barber-availability-section" aria-label="Barber availability" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">THE TEAM</p>
                  <h2>Barber availability</h2>
                </div>
              </div>
              <div className="barber-list">
                {salon.barbers.map((barber, index) => (
                  <motion.article
                    className="barber-card"
                    key={barber.id}
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: 0.1 + index * 0.06 }}
                  >
                    {barber.profileImageUrl
                      ? <img src={barber.profileImageUrl} alt="" loading="lazy" />
                      : <span className="barber-avatar" aria-hidden="true">{(barber.name ?? "B").trim().charAt(0).toUpperCase()}</span>}
                    <div>
                      <h3>{barber.name ?? "Barber"}</h3>
                      <p className={`barber-status barber-status-${barber.availability.toLowerCase()}`}>
                        {barber.availability === "AVAILABLE"
                          ? "Available"
                          : barber.availability === "BUSY" ? "Serving a customer" : "Offline"}
                      </p>
                    </div>
                  </motion.article>
                ))}
              </div>
            </motion.section>
          ) : null}

          {services.length ? (
            <motion.section className="landing-service-preview" aria-label="Popular salon services" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.4 }}>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">THE SALON MENU</p>
                  <h2>Popular services</h2>
                </div>
                <button type="button" className="inline-link" onClick={() => navigate(`/s/${salonSlug}/services`)}>See all</button>
              </div>
              {services.slice(0, 3).map((service, index) => (
                <motion.article
                  className="landing-service"
                  key={service.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.2 + index * 0.06 }}
                >
                  <span className="service-initial" aria-hidden="true">{service.name.trim().charAt(0).toUpperCase()}</span>
                  <div className="landing-service-copy">
                    <h3>{service.name}</h3>
                    <p>{service.estimatedDuration} min{service.description ? ` · ${service.description}` : ""}</p>
                  </div>
                  <strong>₹{service.price}</strong>
                </motion.article>
              ))}
            </motion.section>
          ) : null}

          {salon.phone || salon.contactEmail ? (
            <motion.section className="salon-contact" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.5 }}>
              <h2>Questions? Get in touch</h2>
              {salon.phone ? <a href={`tel:${salon.phone}`}>Call salon <span>{salon.phone}</span></a> : null}
              {salon.contactEmail ? <a href={`mailto:${salon.contactEmail}`}>Email salon <span>{salon.contactEmail}</span></a> : null}
            </motion.section>
          ) : null}

          <motion.div className="landing-booking-dock" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.6 }}>
            <motion.button
              className="primary-button full-width"
              type="button"
              disabled={(!activeTrackedVisit && !hasServices) || trackingCheckLoading || Boolean(trackingCheckError)}
              onClick={() => activeTrackedVisit
                ? navigate(`/s/${salonSlug}/queue`)
                : navigate(`/s/${salonSlug}/services`)}
              whileHover={{ boxShadow: "0 8px 24px rgba(90,125,110,0.3)" }}
              whileTap={{ scale: 0.98 }}
            >
              {activeTrackedVisit
                ? "View My Queue"
                : trackingCheckLoading
                  ? "Checking My Queue…"
                  : hasServices ? "Book Your Turn" : "No services available"}
              <span aria-hidden="true">→</span>
            </motion.button>
            {!queue.acceptingEntries ? <motion.p role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{getQueueStatusMessage(queue.status)}</motion.p> : null}
          </motion.div>
        </div>
      </div>
    </main>
  );
}