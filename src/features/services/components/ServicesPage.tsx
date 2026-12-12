import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { SilkBackdrop } from "../../../components/motion/QueueAnimations";
import {
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  SearchIcon,
  SparkleIcon,
} from "../../../components/icons/Icons";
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
  const [searchQuery, setSearchQuery] = useState("");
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

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const visible = services.filter((service) => {
    const matchesCategory =
      category === "All" || categoryMatches(service.category, category);
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      service.name.toLocaleLowerCase().includes(normalizedQuery) ||
      (service.description?.toLocaleLowerCase().includes(normalizedQuery) ?? false) ||
      service.category.toLocaleLowerCase().includes(normalizedQuery)
    );
  });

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
            <span className="step-kicker">Step 1 of 2 · Service Menu</span>
            <h1>Select Services</h1>
            <p>Choose one or more services to join the queue.</p>
          </motion.div>

          {/* Swiggy/Zomato Style Search Bar */}
          {services.length > 0 ? (
            <div className="menu-search-bar">
              <SearchIcon size={16} />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search haircuts, beard, facials…"
                aria-label="Search salon services"
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="search-clear-btn"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                >
                  <CloseIcon size={14} />
                </button>
              ) : null}
            </div>
          ) : null}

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
                <h2>
                  {services.length
                    ? searchQuery
                      ? "No matching services"
                      : "No services in this category"
                    : "No services available"}
                </h2>
                <p>
                  {services.length
                    ? "Try a different search or view all available services."
                    : "This salon hasn't added any active services yet."}
                </p>
                {services.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      chooseCategory("All");
                    }}
                  >
                    Show all services
                  </button>
                ) : null}
              </div>
            ) : (
              groupedServices.map((group) => (
                <section className="menu-group" key={group.category || "all"}>
                  {group.category ? (
                    <div className="menu-group-header">
                      <h2>{group.category}</h2>
                      <span>{group.items.length}</span>
                    </div>
                  ) : null}
                  <div className="service-group-items">
                    {group.items.map((service, index) => {
                      const checked = journey.selectedIds.includes(service.id);
                      return (
                        <motion.button
                          type="button"
                          key={service.id}
                          className={`swiggy-menu-card service-card ${checked ? "selected" : ""}`}
                          onClick={() => toggle(service.id)}
                          aria-pressed={checked}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.25) }}
                          whileTap={{ scale: 0.985 }}
                        >
                          <div className="swiggy-menu-copy">
                            {service.category ? (
                              <span className="swiggy-category-pill">{service.category}</span>
                            ) : null}
                            <span className="service-title">{service.name}</span>
                            <div className="swiggy-price-duration">
                              <strong className="service-price">₹{service.price}</strong>
                              <span className="service-duration-chip">
                                <ClockIcon size={12} />
                                {service.estimatedDuration} mins
                              </span>
                            </div>
                            {service.description ? (
                              <span className="service-description">{service.description}</span>
                            ) : null}
                          </div>

                          <div className="swiggy-menu-media">
                            <img
                              className="swiggy-menu-photo"
                              src={getCategoryImage(service.category)}
                              alt=""
                              loading="lazy"
                            />
                            <motion.span
                              className={`swiggy-add-pill ${checked ? "is-added" : ""}`}
                              aria-hidden="true"
                              animate={checked ? { scale: [0.88, 1.08, 1] } : { scale: 1 }}
                              transition={{ duration: 0.2 }}
                            >
                              {checked ? (
                                <>
                                  <CheckIcon size={12} />
                                  <span>ADDED</span>
                                </>
                              ) : (
                                <span>+ ADD</span>
                              )}
                            </motion.span>
                          </div>
                        </motion.button>
                      );
                    })}
                  </div>
                </section>
              ))
            )}
          </div>
        </div>

        {/* Swiggy-Style Deep Royal-Violet Floating Cart Bar */}
        <div className={`cart-dock ${selected.length > 0 ? "is-ready" : ""}`}>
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
              <span className="selection-empty-hint">Tap + ADD to build your visit</span>
            )}
          </div>
          <motion.button
            className="cart-continue-btn"
            type="button"
            disabled={selected.length === 0}
            onClick={() => navigate(`/s/${salonSlug}/details`)}
            whileTap={{ scale: 0.97 }}
          >
            <span>Continue</span>
            <ArrowRightIcon size={16} />
          </motion.button>
        </div>
      </div>
    </main>
  );
}
