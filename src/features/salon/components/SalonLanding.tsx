import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiError } from "../../../lib/api/client";
import { salonApi } from "../api/salon.api";
import { servicesApi } from "../../services/api/services.api";
import { queueApi } from "../../queue/api/queue.api";
import { isActiveVisitStatus, type QueueAvailability, type Salon, type SalonService, type TrackingVisit } from "../../../types/api";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";

const HERO_IMAGE = "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1400&q=85";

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
  if (normalized.includes("beard")) return "♧";
  if (normalized.includes("skin") || normalized.includes("facial")) return "✦";
  if (normalized.includes("combo")) return "✂";
  return "⌁";
}

function categoryLabel(category: string) {
  const normalized = category.toLowerCase();
  if (normalized.includes("skin")) return "Facial";
  if (normalized.includes("hair")) return "Haircut";
  return category;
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
          <div className="skeleton-block skeleton-brand" />
          <div className="skeleton-block skeleton-status" />
          <div className="skeleton-block skeleton-section" />
        </div>
      </div>
    </main>
  );
}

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
        title={isInactive ? "Salon inactive" : isNotFound ? "Salon not found" : "Couldn’t load salon"}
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

  return (
    <main className="screen landing-screen">
      <div className="phone-shell landing-shell">
        <AppHeader
          salonSlug={salonSlug}
          queueTokenNumber={activeTrackedVisit ? trackedVisit.tokenNumber : undefined}
        />
        <section className="salon-hero" style={{ backgroundImage: `linear-gradient(180deg, rgba(28,26,43,.08) 8%, rgba(28,26,43,.84) 100%), url("${HERO_IMAGE}")` }}>
          <div className="salon-hero-top">
            {salon.logoUrl
              ? <img className="salon-hero-logo" src={salon.logoUrl} alt={`${salon.name} logo`} />
              : <span className="salon-hero-logo salon-hero-initials" aria-hidden="true">{initials}</span>}
            <span className={`queue-badge ${queue.acceptingEntries ? "is-open" : "is-closed"}`}>
              <i aria-hidden="true" />
              {getQueueStatusLabel(queue.status)}
            </span>
          </div>
          <div className="salon-hero-copy">
            <p className="eyebrow">WELCOME TO</p>
            <h1>{salon.name}</h1>
            {address ? <p className="salon-location"><span aria-hidden="true">⌖</span>{address}</p> : null}
          </div>
        </section>

        <div className="landing-body">
          {trackingCheckError ? (
            <p className="queue-availability-note" role="alert">
              Couldn’t verify your saved queue entry. Retry before starting another booking.{" "}
              <button type="button" onClick={() => setRefresh((value) => value + 1)}>Retry</button>
            </p>
          ) : null}
          {trackedVisit ? (
            <section className="queue-alert" aria-label="Your current queue entry">
              <div className="queue-alert-heading">
                <strong>{activeTrackedVisit ? "You’re already in the queue" : "Your latest queue entry"}</strong>
                <span className={`tracking-status status-${trackedVisit.status.toLowerCase()}`}>
                  {trackedVisit.status === "ASSIGNED" ? "Called" : trackedVisit.status === "SKIPPED" ? "No show" : trackedVisit.status.replaceAll("_", " ")}
                </span>
              </div>
              <p className="queue-alert-token">Token #T-{String(trackedVisit.tokenNumber).padStart(3, "0")}</p>
              <p className="queue-alert-details">
                {trackedVisit.queuePosition !== null ? `Position ${trackedVisit.queuePosition}` : "Position unavailable"}
                {trackedVisit.customersAhead !== null ? ` · ${trackedVisit.customersAhead} ahead` : ""}
                {trackedVisit.waitEstimateAvailable
                  ? ` · ${trackedVisit.estimatedWait.minMinutes === trackedVisit.estimatedWait.maxMinutes
                    ? `${trackedVisit.estimatedWait.minMinutes} min`
                    : `${trackedVisit.estimatedWait.minMinutes}–${trackedVisit.estimatedWait.maxMinutes} min`} wait`
                  : ""}
              </p>
            </section>
          ) : null}
          {refreshError ? (
            <p className="queue-availability-note" role="status">
              Availability may be out of date. The page will retry automatically.
            </p>
          ) : null}
          <section className="landing-status-grid" aria-label="Current salon status">
            <article className="landing-stat">
              <span className="stat-icon" aria-hidden="true">◷</span>
              <span className="stat-label">Today</span>
              <strong>{today.close ? `Until ${today.close}` : today.label}</strong>
              <small>{queue.acceptingEntries ? "Open now" : getQueueStatusLabel(queue.status)}</small>
            </article>
            <article className="landing-stat landing-hours-stat">
              <span className="stat-icon" aria-hidden="true">♙</span>
              <span className="stat-label">Active barbers</span>
              <strong>{queue.activeBarbers}</strong>
              <small>{barberAvailabilitySummary}</small>
              <small>{queue.totalBarbers ?? salon.totalBarbers ?? 0} registered</small>
            </article>
            <article className="landing-stat">
              <span className="stat-icon" aria-hidden="true">♧</span>
              <span className="stat-label">Customers in queue</span>
              <strong>{queue.waitingCount}</strong>
              <small>customers waiting</small>
            </article>
          </section>
          <section className="category-section" aria-label="Browse services">
            {categories.length ? (
              <div className="category-row">
                {categories.slice(0, 3).map((category) => (
                  <button
                    className="category-button"
                    type="button"
                    key={category}
                    onClick={() => navigate(`/s/${salonSlug}/services?category=${encodeURIComponent(category)}`)}
                  >
                    <span aria-hidden="true">{categoryIcon(category)}</span>
                    {categoryLabel(category)}
                  </button>
                ))}
                <button className="category-button more-category-button" type="button" onClick={() => navigate(`/s/${salonSlug}/services`)}>
                  <span aria-hidden="true">···</span>
                  More
                </button>
              </div>
            ) : (
              <p className="landing-empty">This salon has not added any active services yet.</p>
            )}
          </section>
          {salon.barbers.length > 0 ? (
            <section className="barber-availability-section" aria-label="Barber availability">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">THE TEAM</p>
                  <h2>Barber availability</h2>
                </div>
              </div>
              <div className="barber-list">
                {salon.barbers.map((barber) => (
                  <article className="barber-card" key={barber.id}>
                    {barber.profileImageUrl
                      ? <img src={barber.profileImageUrl} alt="" />
                      : <span className="barber-avatar" aria-hidden="true">{(barber.name ?? "B").trim().charAt(0).toUpperCase()}</span>}
                    <div>
                      <h3>{barber.name ?? "Barber"}</h3>
                      <p className={`barber-status barber-status-${barber.availability.toLowerCase()}`}>
                        {barber.availability === "AVAILABLE"
                          ? "Available"
                          : barber.availability === "BUSY" ? "Serving a customer" : "Offline"}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {services.length ? (
            <section className="landing-service-preview" aria-label="Popular salon services">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">THE SALON MENU</p>
                  <h2>Popular services</h2>
                </div>
                <button type="button" className="inline-link" onClick={() => navigate(`/s/${salonSlug}/services`)}>See all</button>
              </div>
              {services.slice(0, 3).map((service) => (
                <article className="landing-service" key={service.id}>
                  <span className="service-initial" aria-hidden="true">{service.name.trim().charAt(0).toUpperCase()}</span>
                  <div className="landing-service-copy">
                    <h3>{service.name}</h3>
                    <p>{service.estimatedDuration} min{service.description ? ` · ${service.description}` : ""}</p>
                  </div>
                  <strong>₹{service.price}</strong>
                </article>
              ))}
            </section>
          ) : null}

          {salon.phone || salon.contactEmail ? (
            <section className="salon-contact">
              <h2>Questions? Get in touch</h2>
              {salon.phone ? <a href={`tel:${salon.phone}`}>Call salon <span>{salon.phone}</span></a> : null}
              {salon.contactEmail ? <a href={`mailto:${salon.contactEmail}`}>Email salon <span>{salon.contactEmail}</span></a> : null}
            </section>
          ) : null}

          <div className="landing-booking-dock">
            <button
              className="primary-button"
              type="button"
              disabled={(!activeTrackedVisit && !hasServices) || trackingCheckLoading || Boolean(trackingCheckError)}
              onClick={() => activeTrackedVisit
                ? navigate(`/s/${salonSlug}/queue`)
                : navigate(`/s/${salonSlug}/services`)}
            >
              {activeTrackedVisit
                ? "View My Queue"
                : trackingCheckLoading
                  ? "Checking My Queue…"
                  : hasServices ? "Book Your Turn" : "No services available"}
              <span aria-hidden="true">→</span>
            </button>
            {!queue.acceptingEntries ? <p role="status">{getQueueStatusMessage(queue.status)}</p> : null}
          </div>
        </div>
      </div>
    </main>
  );
}
