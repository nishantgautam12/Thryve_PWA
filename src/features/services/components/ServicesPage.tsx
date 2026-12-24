import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { EASE_CALM, SPRING_SNAPPY, ScreenReveal } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  CategoryFallbackIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  SearchIcon,
  SparkleIcon,
  TrashIcon,
} from "../../../components/icons/Icons";
import { ApiError } from "../../../lib/api/client";
import { useJourney } from "../../../app/providers/JourneyProvider";
import type { SalonService } from "../../../types/api";
import { servicesApi } from "../api/services.api";
import { getCategoryImage } from "../../../lib/media/salonMedia";
import { triggerHaptic } from "../../../lib/haptics";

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
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [reviewSheetOpen, setReviewSheetOpen] = useState(false);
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
    triggerHaptic(6);
    setSelectedCategory(item);
    setSearchParams(item === "All" ? {} : { category: item }, { replace: true });
  }

  function toggle(id: string) {
    if (journey.selectedIds.includes(id)) {
      triggerHaptic(6);
      setSelectionMessage("");
      journey.setSelectedIds(journey.selectedIds.filter((selectedId) => selectedId !== id));
      return;
    }
    if (journey.selectedIds.length >= MAX_SELECTED_SERVICES) {
      triggerHaptic([12, 30, 12]);
      setSelectionMessage(`You can select up to ${MAX_SELECTED_SERVICES} services for one visit.`);
      return;
    }
    triggerHaptic(10);
    setSelectionMessage("");
    journey.setSelectedIds([...journey.selectedIds, id]);
  }

  if (loading) {
    return (
      <main className="screen service-screen">
        <div className="phone-shell has-bottom-nav">
          <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />
          <div className="service-loading" aria-label="Loading services" aria-busy="true">
            <div className="skeleton-block skeleton-heading" />
            <div className="skeleton-block skeleton-pills" />
            <div className="skeleton-block skeleton-service" />
            <div className="skeleton-block skeleton-service" />
            <div className="skeleton-block skeleton-service" />
          </div>
          <BottomNav salonSlug={salonSlug} selectedCount={journey.selectedIds.length} />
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
      <div className="phone-shell service-shell has-bottom-nav has-floating-cta">
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />

        <div className="page-body service-body">
          <JourneySteps current="services" />

          <ScreenReveal className="page-heading">
            <h1>Select Services</h1>
            <p>Choose one or more treatments for your visit.</p>
          </ScreenReveal>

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
                    className={`category-pill ${isActive ? "is-active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => chooseCategory(item)}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="activeCategoryPill"
                        className="category-pill-bg"
                        transition={SPRING_SNAPPY}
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
              <p className="notice-banner is-warn" role="status">
                {selectionMessage}
              </p>
            ) : null}

            {visible.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state-icon" aria-hidden="true">
                  <SparkleIcon size={20} />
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
                    ? "Try another search or view the full service menu."
                    : "This salon hasn't added any active services yet."}
                </p>
                {services.length ? (
                  <button
                    type="button"
                    className="secondary-button"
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
                      <span className="tabular">{group.items.length}</span>
                    </div>
                  ) : null}

                  <div className="service-group-items">
                    {group.items.map((service) => {
                      const checked = journey.selectedIds.includes(service.id);
                      return (
                        <motion.button
                          type="button"
                          key={service.id}
                          className={`service-row ${checked ? "is-selected" : ""}`}
                          onClick={() => toggle(service.id)}
                          aria-pressed={checked}
                          whileTap={{ scale: 0.985 }}
                          transition={{ duration: 0.12 }}
                        >
                          <div className="service-row-thumb">
                            {!failedImages[service.id] ? (
                              <img
                                src={service.imageUrl || getCategoryImage(service.category)}
                                alt=""
                                loading="lazy"
                                onError={() =>
                                  setFailedImages((c) => ({ ...c, [service.id]: true }))
                                }
                              />
                            ) : (
                              <CategoryFallbackIcon category={service.category} size={18} />
                            )}
                          </div>

                          <div className="service-row-copy">
                            <span className="service-row-title">{service.name}</span>
                            {service.description ? (
                              <span className="service-row-desc">{service.description}</span>
                            ) : null}
                            <span className="service-row-meta tabular">
                              {service.category ? `${service.category} · ` : ""}
                              <ClockIcon size={11} />
                              {service.estimatedDuration} mins
                            </span>
                          </div>

                          <div className="service-row-end">
                            <strong className="service-row-price tabular">₹{service.price}</strong>
                            <motion.span
                              className={`service-check-circle ${checked ? "is-checked" : ""}`}
                              aria-hidden="true"
                              animate={{ scale: checked ? 1 : 0.94 }}
                              transition={SPRING_SNAPPY}
                            >
                              {checked ? <CheckIcon size={13} /> : null}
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

        <div className="bottom-chrome-stack">
          {/* Floating Selection Dock above Bottom Nav */}
          <div className={`selection-dock ${selected.length > 0 ? "is-ready" : ""}`}>
            <div className="selection-dock-summary">
              <div className="selection-dock-count-row">
                <strong className="tabular">
                  {selected.length} Service{selected.length === 1 ? "" : "s"} Selected
                </strong>
                {selected.length > 0 ? (
                  <button
                    type="button"
                    className="selection-review-trigger"
                    onClick={() => setReviewSheetOpen(true)}
                  >
                    Review
                  </button>
                ) : null}
              </div>
              {selected.length > 0 ? (
                <div className="selection-dock-totals tabular">
                  <AnimatePresence mode="popLayout">
                    <motion.span
                      className="selection-dock-price"
                      key={total}
                      initial={{ y: 6, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -6, opacity: 0 }}
                      transition={{ duration: 0.18, ease: EASE_CALM }}
                    >
                      {`₹${total}`}
                    </motion.span>
                  </AnimatePresence>
                  <span className="selection-dock-duration">· {totalDuration} mins</span>
                </div>
              ) : (
                <span className="selection-empty-hint">Tap any service above to add it</span>
              )}
            </div>

            <motion.button
              className="selection-continue-btn"
              type="button"
              disabled={selected.length === 0}
              onClick={() => {
                triggerHaptic(10);
                navigate(`/s/${salonSlug}/details`);
              }}
              whileTap={{ scale: 0.97 }}
            >
              <span>Continue</span>
              <ArrowRightIcon size={16} />
            </motion.button>
          </div>

          <BottomNav salonSlug={salonSlug} selectedCount={selected.length} />
        </div>

        {/* Selected Services Review Bottom Sheet */}
        <BottomSheet
          open={reviewSheetOpen && selected.length > 0}
          onClose={() => setReviewSheetOpen(false)}
          title="Selected services"
          subtitle={`${selected.length} ${selected.length === 1 ? "service" : "services"} · ${totalDuration} mins total`}
        >
          <div className="sheet-selected-list">
            {selected.map((service) => (
              <div className="sheet-selected-item" key={service.id}>
                <div className="sheet-selected-copy">
                  <strong>{service.name}</strong>
                  <span className="tabular">
                    {service.estimatedDuration} mins · ₹{service.price}
                  </span>
                </div>
                <button
                  type="button"
                  className="sheet-remove-btn"
                  aria-label={`Remove ${service.name}`}
                  onClick={() => toggle(service.id)}
                >
                  <TrashIcon size={15} />
                </button>
              </div>
            ))}
          </div>
          <div className="sheet-selected-footer">
            <div className="sheet-selected-total">
              <span>Estimated total</span>
              <strong className="tabular">₹{total}</strong>
            </div>
            <button
              type="button"
              className="primary-button full-width"
              onClick={() => {
                setReviewSheetOpen(false);
                navigate(`/s/${salonSlug}/details`);
              }}
            >
              <span>Continue to details</span>
              <ArrowRightIcon size={16} />
            </button>
          </div>
        </BottomSheet>
      </div>
    </main>
  );
}
