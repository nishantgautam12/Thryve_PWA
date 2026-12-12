import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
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
        <div className="phone-shell service-shell">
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

  const groupedServices =
    category === "All" && serviceCategories.length > 1
      ? serviceCategories
          .map((cat) => ({
            category: cat,
            items: visible.filter((service) => categoryMatches(service.category, cat)),
          }))
          .filter((group) => group.items.length > 0)
      : [{ category: category === "All" ? "" : category, items: visible }];

  const uncategorized =
    category === "All" && serviceCategories.length > 1
      ? visible.filter((service) => !service.category.trim())
      : [];
  if (uncategorized.length > 0) {
    groupedServices.push({ category: "Other", items: uncategorized });
  }

  return (
    <main className="screen service-screen">
      <div className="phone-shell service-shell">
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} />

        <div className="page-body service-body">
          <JourneySteps current="services" />

          <motion.div
            className="page-heading"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <p className="eyebrow">CURATED MENU</p>
            <h1>Select Services</h1>
            <p>Choose the services you'd like during this visit.</p>
          </motion.div>

          {availableCategories.length > 1 ? (
            <div className="category-pills" role="group" aria-label="Filter services">
              {availableCategories.map((item) => (
                <button
                  type="button"
                  key={item}
                  className={`category-pill ${category === item ? "active" : ""}`}
                  aria-pressed={category === item}
                  onClick={() => chooseCategory(item)}
                >
                  {item}
                </button>
              ))}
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
              groupedServices.map((group) => (
                <div className="service-group" key={group.category || "all"}>
                  {group.category ? (
                    <h2 className="service-group-heading">{group.category}</h2>
                  ) : null}
                  <div className="service-group-items">
                    {group.items.map((service) => {
                      const checked = journey.selectedIds.includes(service.id);
                      return (
                        <button
                          type="button"
                          key={service.id}
                          className={`service-card ${checked ? "selected" : ""}`}
                          onClick={() => toggle(service.id)}
                          aria-pressed={checked}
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
                            <div className="service-title-row">
                              <span className="service-title">{service.name}</span>
                              <strong className="service-price">₹{service.price}</strong>
                            </div>
                            {service.description ? (
                              <span className="service-description">{service.description}</span>
                            ) : null}
                            <div className="service-meta">
                              <span className="service-meta-item">
                                <ClockIcon size={12} />
                                {service.estimatedDuration} min
                              </span>
                              {service.category ? (
                                <span className="service-category-tag">{service.category}</span>
                              ) : null}
                            </div>
                          </div>

                          <span
                            className={`service-check ${checked ? "checked" : ""}`}
                            aria-hidden="true"
                          >
                            {checked ? <CheckIcon size={14} /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="sticky-action">
          <div className="selection-total">
            <strong>
              {selected.length} Service{selected.length === 1 ? "" : "s"} Selected
            </strong>
            {selected.length > 0 ? (
              <span className="selection-summary-line">
                ~{totalDuration} min · Total <span className="price-animate">₹{total}</span>
              </span>
            ) : (
              <span>Select services to continue</span>
            )}
          </div>
          <button
            className="primary-button compact"
            type="button"
            disabled={selected.length === 0}
            onClick={() => navigate(`/s/${salonSlug}/details`)}
          >
            <span>Continue</span>
            <ArrowRightIcon size={16} />
          </button>
        </div>
      </div>
    </main>
  );
}
