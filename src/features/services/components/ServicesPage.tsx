import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { JourneySteps } from "../../../components/layout/JourneySteps";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { LoadErrorState } from "../../../components/feedback/FeedbackState";
import { EASE_CALM } from "../../../components/motion/MotionPrimitives";
import {
  ArrowRightIcon,
  CheckIcon,
  CloseIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from "../../../components/icons/Icons";
import { ApiError } from "../../../lib/api/client";
import { getCustomerMessage } from "../../../lib/api/customer-message";
import { formatInr, formatMinutes } from "../../../lib/format";
import { useJourney } from "../../../app/providers/JourneyProvider";
import type { SalonService } from "../../../types/api";
import { servicesApi } from "../api/services.api";
import { triggerHaptic } from "../../../lib/haptics";

/** Below this many services a search box is only noise. */
const SEARCH_FROM = 9;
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

  function goToDetails() {
    triggerHaptic(10);
    navigate(`/s/${salonSlug}/details`);
  }

  if (loading) {
    return (
      <main className="screen">
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />
        <div className="wrap page-body" aria-label="Loading services" aria-busy="true">
          <div className="skeleton" style={{ height: 32, width: "70%" }} />
          <div className="skeleton" style={{ height: 44 }} />
          <div className="skeleton" style={{ height: 252 }} />
          <div className="skeleton" style={{ height: 168 }} />
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <LoadErrorState
        title="Services unavailable"
        message={getCustomerMessage(error, "We couldn't load the services. Please try again.")}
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
      <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />

      <div className="wrap page-body reveal">
        <JourneySteps current="services" />
        <div className="page-heading">
          <h1 className="page-title">What would you like today?</h1>
          <p>Choose as many as you need for one visit.</p>
        </div>

        {services.length >= SEARCH_FROM ? (
          <div className="search-bar">
            <SearchIcon size={18} />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search services"
              aria-label="Search salon services"
            />
            {searchQuery ? (
              <button type="button" className="icon-button" aria-label="Clear search" onClick={() => setSearchQuery("")}>
                <CloseIcon size={16} />
              </button>
            ) : null}
          </div>
        ) : null}

        {serviceCategories.length > 1 ? (
          <div className="category-tabs" role="group" aria-label="Filter services">
            {availableCategories.map((item) => (
              <button
                type="button"
                key={item}
                aria-pressed={category === item}
                onClick={() => chooseCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}

        {selectionMessage ? (
          <p className="notice-banner is-warn" role="status">
            {selectionMessage}
          </p>
        ) : null}

        {visible.length === 0 ? (
          <div className="empty-state">
            <h2>
              {services.length
                ? searchQuery
                  ? "No matching services"
                  : "Nothing in this category"
                : "No services yet"}
            </h2>
            <p>
              {services.length
                ? "Try another search or see everything the salon offers."
                : "This salon hasn't added its services yet."}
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
              {group.category && category === "All" ? <h2>{group.category}</h2> : null}
              <div className="panel">
                {group.items.map((service) => {
                  const checked = journey.selectedIds.includes(service.id);
                  return (
                    <button
                      type="button"
                      key={service.id}
                      className="option"
                      onClick={() => toggle(service.id)}
                      aria-pressed={checked}
                    >
                      {service.imageUrl && !failedImages[service.id] ? (
                        <img
                          src={service.imageUrl}
                          alt=""
                          loading="lazy"
                          onError={() => setFailedImages((c) => ({ ...c, [service.id]: true }))}
                        />
                      ) : null}
                      <span className="row-copy">
                        <strong>{service.name}</strong>
                        <span className="option-meta tabular">
                          <b>{formatInr(service.price)}</b>
                          <span>{formatMinutes(service.estimatedDuration)}</span>
                        </span>
                        {service.description ? <small>{service.description}</small> : null}
                      </span>
                      <span className="option-check" aria-hidden="true">
                        {checked ? <CheckIcon size={18} strokeWidth={2.4} /> : <PlusIcon size={18} strokeWidth={2} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>

      <AnimatePresence>
        {selected.length > 0 ? (
          <motion.div
            className="basket"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_CALM }}
          >
            <div className="basket-inner on-dark">
              <button type="button" className="basket-summary" onClick={() => setReviewSheetOpen(true)}>
                <span className="basket-total tabular">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.strong
                      key={total}
                      initial={{ y: 8, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -8, opacity: 0 }}
                      transition={{ duration: 0.18, ease: EASE_CALM }}
                    >
                      {formatInr(total)}
                    </motion.strong>
                  </AnimatePresence>
                  <span>{formatMinutes(totalDuration)}</span>
                </span>
                <span className="basket-count">
                  {selected.length} {selected.length === 1 ? "service" : "services"} selected
                </span>
              </button>
              <button className="primary-button" type="button" onClick={goToDetails}>
                <span>Continue</span>
                <ArrowRightIcon size={18} />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <BottomSheet
        open={reviewSheetOpen && selected.length > 0}
        onClose={() => setReviewSheetOpen(false)}
        title="Your selection"
      >
        <ul className="line-items">
          {selected.map((service) => (
            <li key={service.id}>
              <span>
                {service.name}
                <small className="tabular">{formatMinutes(service.estimatedDuration)}</small>
              </span>
              <strong className="tabular">{formatInr(service.price)}</strong>
              <button
                type="button"
                className="icon-button"
                aria-label={`Remove ${service.name}`}
                onClick={() => toggle(service.id)}
              >
                <TrashIcon size={18} />
              </button>
            </li>
          ))}
        </ul>
        <p className="line-total">
          <span>Total, {formatMinutes(totalDuration)}</span>
          <strong className="tabular">{formatInr(total)}</strong>
        </p>
        <button type="button" className="primary-button full-width" onClick={goToDetails}>
          <span>Continue to details</span>
          <ArrowRightIcon size={18} />
        </button>
      </BottomSheet>
    </main>
  );
}
