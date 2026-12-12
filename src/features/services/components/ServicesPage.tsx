import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { SilkBackdrop } from "../../../components/motion/QueueAnimations";
import { ArrowRightIcon, CheckIcon, ClockIcon, SparkleIcon } from "../../../components/icons/Icons";
import { ApiError } from "../../../lib/api/client";
import { useJourney } from "../../../app/providers/JourneyProvider";
import type { SalonService } from "../../../types/api";
import { servicesApi } from "../api/services.api";
import { getCategoryImage } from "../../../lib/media/salonMedia";

const MAX_SELECTED_SERVICES = 10;

function categoryMatches(serviceCategory: string, selectedCategory: string) {
  return serviceCategory.trim().toLocaleLowerCase() === selectedCategory.trim().toLocaleLowerCase();
}

export function ServicesPage() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
  const journey = useJourney();
  const [searchParams, setSearchParams] = useSearchParams();
  const [services, setServices] = useState<SalonService[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(
    () => searchParams.get("category") ?? "All",
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    servicesApi
      .list(salonSlug)
      .then((result) => {
        if (active) setServices(result.services.filter((service) => service.active));
      })
      .catch((caught) => {
        if (active) {
          setError(
            caught instanceof ApiError
              ? caught
              : new ApiError("REQUEST_FAILED", "Unable to load services.", 0),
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

  const serviceCategories = Array.from(
    new Set(services.map((service) => service.category.trim()).filter(Boolean)),
  );
  const availableCategories = ["All", ...serviceCategories];
  const category =
    availableCategories.find(
      (item) => item.toLocaleLowerCase() === selectedCategory.toLocaleLowerCase(),
    ) ?? "All";
  const visible =
    category === "All"
      ? services
      : services.filter((service) => categoryMatches(service.category, category));
  const selected = services.filter((service) => journey.selectedIds.includes(service.id));
  const total = selected.reduce((sum, service) => sum + service.price, 0);
  const totalDuration = selected.reduce((sum, service) => sum + service.estimatedDuration, 0);

  function chooseCategory(item: string) {
    setSelectedCategory(item);
    setSearchParams(item === "All" ? {} : { category: item }, { replace: true });
  }

  function toggle(id: string) {
    if (journey.selectedIds.includes(id)) {
      setSelectionMessage("");
      journey.setSelectedIds(journey.selectedIds.filter((selectedId) => selectedId !== id));
      return;
    }
    if (journey.selectedIds.length >= MAX_SELECTED_SERVICES) {
      setSelectionMessage(`You can select up to ${MAX_SELECTED_SERVICES} services for one visit.`);
      return;
    }
    setSelectionMessage("");
    journey.setSelectedIds([...journey.selectedIds, id]);
  }

  if (loading) {
    return (
      <main className="screen service-screen">
        <div className="phone-shell service-shell lavender-aura-bg">
          <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} />
          <div className="service-loading" aria-label="Loading services" aria-busy="true">
            <div className="skeleton-block skeleton-heading" />
            <div className="skeleton-block skeleton-pills" />
            <div className="skeleton-block skeleton-service" />
            <div className="skeleton-block skeleton-service" />
            <div className="skeleton-block skeleton-service" />
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <FeedbackState
        title="Services unavailable"
        message={error.message}
        retry={() => setRefresh((value) => value + 1)}
      />
    );
  }

  return (
    <main className="screen service-screen">
      <div className="phone-shell service-shell lavender-aura-bg">
        <SilkBackdrop />
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} />

        <div className="page-body service-body">
          <motion.div
            className="page-heading"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="step-kicker">Step 1 of 2 · Menu</span>
            <h1>Select Services</h1>
            <p>Choose one or more services to join the queue.</p>
          </motion.div>

          {availableCategories.length > 1 ? (
            <div className="category-pills" role="group" aria-label="Filter services">
              {availableCategories.map((item) => {
                const isActive = category === item;
                return (
                  <button
                    type="button"
                    key={item}
                    className={`category-pill ${isActive ? "active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => chooseCategory(item)}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="activeCategoryPill"
                        className="category-pill-bg"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    ) : null}
                    <span className="category-pill-text">{item}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="service-list">
            {selectionMessage ? (
              <p className="selection-limit-note" role="status">
                {selectionMessage}
              </p>
            ) : null}

            {visible.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon" aria-hidden="true">
                  <SparkleIcon size={22} />
                </span>
                <h2>{services.length ? "No services in this category" : "No services available"}</h2>
                <p>
                  {services.length
                    ? "Choose another category or see all available services."
                    : "This salon hasn't added any active services yet."}
                </p>
                {services.length ? (
                  <button type="button" onClick={() => chooseCategory("All")}>
                    Show all services
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="service-group-items">
                {visible.map((service, index) => {
                  const checked = journey.selectedIds.includes(service.id);
                  return (
                    <motion.button
                      type="button"
                      key={service.id}
                      className={`service-card ${checked ? "selected" : ""}`}
                      onClick={() => toggle(service.id)}
                      aria-pressed={checked}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.25) }}
                      whileTap={{ scale: 0.985 }}
                    >
                      <div className="service-photo-wrapper">
                        <img
                          className="service-photo"
                          src={getCategoryImage(service.category)}
                          alt=""
                          loading="lazy"
                        />
                      </div>

                      <div className="service-copy">
                        <span className="service-title">{service.name}</span>
                        {service.description ? (
                          <span className="service-description">{service.description}</span>
                        ) : null}
                        <div className="service-meta">
                          <span className="service-meta-item">
                            <ClockIcon size={13} />
                            {service.estimatedDuration} mins
                          </span>
                          <strong className="service-price">₹{service.price}</strong>
                        </div>
                      </div>

                      <motion.span
                        className={`service-check ${checked ? "checked" : ""}`}
                        aria-hidden="true"
                        animate={checked ? { scale: [0.82, 1.15, 1] } : { scale: 1 }}
                        transition={{ duration: 0.22 }}
                      >
                        {checked ? <CheckIcon size={14} /> : null}
                      </motion.span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="sticky-action">
          <div className="selection-total">
            <strong>
              {selected.length} Service{selected.length === 1 ? "" : "s"} Selected
            </strong>
            {selected.length > 0 ? (
              <div className="selection-total-row">
                <motion.span
                  className="price-animate"
                  key={total}
                  initial={{ scale: 0.88, y: 4, opacity: 0.6 }}
                  animate={{ scale: 1, y: 0, opacity: 1 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                >
                  {`₹${total}`}
                </motion.span>
                <span className="duration-subtext">· {totalDuration} mins</span>
              </div>
            ) : (
              <span className="selection-empty-hint">Select services to continue</span>
            )}
          </div>
          <motion.button
            className="primary-button compact"
            type="button"
            disabled={selected.length === 0}
            onClick={() => navigate(`/s/${salonSlug}/details`)}
            whileTap={{ scale: 0.98 }}
          >
            <span>Continue</span>
            <ArrowRightIcon size={16} />
          </motion.button>
        </div>
      </div>
    </main>
  );
}
