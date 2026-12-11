import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { ApiError } from "../../../lib/api/client";
import { useJourney } from "../../../app/providers/JourneyProvider";
import type { SalonService } from "../../../types/api";
import { servicesApi } from "../api/services.api";

const MAX_SELECTED_SERVICES = 10;

const SERVICE_IMAGES: Record<string, string> = {
  hair: "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=400&q=80",
  beard: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=400&q=80",
  skin: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=400&q=80",
  facial: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=400&q=80",
  combo: "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=400&q=80",
};

function categoryMatches(serviceCategory: string, selectedCategory: string) {
  return serviceCategory.trim().toLocaleLowerCase() === selectedCategory.trim().toLocaleLowerCase();
}

function getServiceImage(category: string) {
  const normalized = category.toLocaleLowerCase();
  if (normalized.includes("beard")) return SERVICE_IMAGES.beard;
  if (normalized.includes("skin") || normalized.includes("facial")) return SERVICE_IMAGES.skin;
  if (normalized.includes("combo")) return SERVICE_IMAGES.combo;
  return SERVICE_IMAGES.hair;
}

function getCategoryIcon(category: string) {
  const normalized = category.toLocaleLowerCase();
  if (normalized.includes("beard")) return "✂";
  if (normalized.includes("skin") || normalized.includes("facial")) return "✦";
  if (normalized.includes("combo")) return "✂✦";
  return "⌁";
}

export function ServicesPage() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
  const journey = useJourney();
  const [, setSearchParams] = useSearchParams();
  const [services, setServices] = useState<SalonService[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    servicesApi.list(salonSlug)
      .then((result) => { if (active) setServices(result.services.filter((service) => service.active)); })
      .catch((caught) => { if (active) setError(caught instanceof ApiError ? caught : new ApiError("REQUEST_FAILED", "Unable to load services.", 0)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [salonSlug, refresh]);

  const availableCategories = Array.from(new Set([
    "All",
    "Hair",
    "Beard",
    "Skin",
    "Combo",
    ...services.map((service) => service.category.trim()).filter(Boolean),
  ]));
  const category = availableCategories.find((item) => item.toLocaleLowerCase() === selectedCategory.toLocaleLowerCase()) ?? "All";
  const visible = category === "All"
    ? services
    : services.filter((service) => categoryMatches(service.category, category));
  const selected = services.filter((service) => journey.selectedIds.includes(service.id));
  const total = selected.reduce((sum, service) => sum + service.price, 0);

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
          <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />
          <div className="service-loading" aria-label="Loading services" aria-busy="true">
            <div className="skeleton-block skeleton-heading" style={{ height: 60 }} />
            <div className="skeleton-block skeleton-pills" style={{ height: 44, marginTop: 16 }} />
            <div className="skeleton-block skeleton-service" style={{ height: 96, marginTop: 16 }} />
            <div className="skeleton-block skeleton-service" style={{ height: 96, marginTop: 12 }} />
            <div className="skeleton-block skeleton-service" style={{ height: 96, marginTop: 12 }} />
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return <FeedbackState title="Services unavailable" message={error.message} retry={() => setRefresh((value) => value + 1)} />;
  }

  return (
    <main className="screen service-screen">
      <div className="phone-shell service-shell">
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />
        <motion.div className="page-heading service-page-heading" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h1>Select Services</h1>
          <p>Choose the services you'd like during this visit.</p>
        </motion.div>

        <motion.div className="category-pills" aria-label="Filter services" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1 }}>
          {availableCategories.map((item) => (
            <motion.button
              type="button"
              key={item}
              className={`category-pill ${category === item ? "active" : ""}`}
              aria-pressed={category === item}
              onClick={() => chooseCategory(item)}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              style={{ backgroundImage: category !== "All" ? `url("${getServiceImage(item)}")` : undefined }}
            >
              <span className="category-pill-icon" aria-hidden="true">{getCategoryIcon(item)}</span>
              <span className="category-pill-label">{item}</span>
            </motion.button>
          ))}
        </motion.div>

        <motion.div className="service-list" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.2 }}>
          {selectionMessage ? (
            <motion.p className="selection-limit-note" role="status" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>{selectionMessage}</motion.p>
          ) : null}
          <AnimatePresence mode="popLayout">
            {visible.map((service, index) => {
              const checked = journey.selectedIds.includes(service.id);
              return (
                <motion.button
                  type="button"
                  key={service.id}
                  className={`service-card ${checked ? "selected" : ""}`}
                  onClick={() => toggle(service.id)}
                  aria-pressed={checked}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20, height: 0, paddingTop: 0, paddingBottom: 0, marginTop: 0, marginBottom: 0 }}
                  transition={{ duration: 0.3, delay: index * 0.04 }}
                  whileHover={!checked ? { y: -2, boxShadow: "0 8px 24px rgba(44,44,46,0.08)" } : undefined}
                  whileTap={{ scale: 0.98 }}
                >
                  <motion.div className="service-photo-wrapper" initial={{ scale: 0.9 }} animate={{ scale: checked ? 1 : 1 }} transition={{ duration: 0.2 }}>
                    <img className="service-photo" src={getServiceImage(service.category)} alt="" loading="lazy" />
                    <span className={`checkbox ${checked ? "checked" : ""}`} aria-hidden="true">
                      <motion.span initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>✓</motion.span>
                    </span>
                  </motion.div>
                  <div className="service-copy">
                    <div className="service-title-row">
                      <span className="service-title">{service.name}</span>
                      <strong>₹{service.price}</strong>
                    </div>
                    {service.description ? <span className="service-description">{service.description}</span> : null}
                    <div className="service-meta">
                      <span>{service.category}</span>
                      <span>{service.estimatedDuration} min</span>
                    </div>
                  </div>
                </motion.button>
              );
            })}
            {visible.length === 0 ? (
              <motion.div className="empty-state" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
                <span aria-hidden="true">✦</span>
                <h2>{services.length ? "No services in this category" : "No services available"}</h2>
                <p>{services.length ? "Choose another category or see all available services." : "This salon hasn't added any active services yet."}</p>
                {services.length ? <button type="button" onClick={() => chooseCategory("All")}>Show all services</button> : null}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </motion.div>

        <motion.div className="sticky-action" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.3 }}>
          <div className="selection-total">
            <strong>{selected.length} Service{selected.length === 1 ? "" : "s"} Selected</strong>
            {selected.length > 0 ? (
              <span>Total <motion.span className="price-animate" key={total}>{`₹${total}`}</motion.span></span>
            ) : (
              <span>Select services to continue</span>
            )}
          </div>
          <motion.button
            className="primary-button compact full-width"
            type="button"
            disabled={selected.length === 0}
            onClick={() => navigate(`/s/${salonSlug}/details`)}
            whileHover={{ boxShadow: "0 8px 24px rgba(90,125,110,0.3)" }}
            whileTap={{ scale: 0.98 }}
          >
            Continue <span aria-hidden="true">→</span>
          </motion.button>
        </motion.div>
      </div>
    </main>
  );
}