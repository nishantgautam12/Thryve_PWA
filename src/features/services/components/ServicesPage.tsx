import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AppHeader } from "../../../components/layout/AppHeader";
import { FeedbackState } from "../../../components/feedback/FeedbackState";
import { ApiError } from "../../../lib/api/client";
import { useJourney } from "../../../app/providers/JourneyProvider";
import type { SalonService } from "../../../types/api";
import { servicesApi } from "../api/services.api";

const MAX_SELECTED_SERVICES = 10;
const SERVICE_IMAGES = {
  hair: "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=240&q=80",
  beard: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=240&q=80",
  skin: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=240&q=80",
};

function categoryMatches(serviceCategory: string, selectedCategory: string) {
  return serviceCategory.trim().toLocaleLowerCase() === selectedCategory.trim().toLocaleLowerCase();
}

function getServiceImage(category: string) {
  const normalized = category.toLocaleLowerCase();
  if (normalized.includes("beard")) return SERVICE_IMAGES.beard;
  if (normalized.includes("skin") || normalized.includes("facial")) return SERVICE_IMAGES.skin;
  return SERVICE_IMAGES.hair;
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

  const selectedCategory = searchParams.get("category") ?? "All";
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
    return <FeedbackState title="Services unavailable" message={error.message} retry={() => setRefresh((value) => value + 1)} />;
  }

  return (
    <main className="screen service-screen">
      <div className="phone-shell service-shell">
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="Services" />
        <div className="page-heading service-page-heading">
          <h1>Select Services</h1>
          <p>Select the services you’d like during this visit.</p>
        </div>
        <div className="category-pills" aria-label="Filter services">
          {availableCategories.map((item) => (
            <button
              type="button"
              className={category === item ? "active" : ""}
              key={item}
              aria-pressed={category === item}
              onClick={() => chooseCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="service-list">
          {selectionMessage ? <p className="selection-limit-note" role="status">{selectionMessage}</p> : null}
          {visible.map((service) => {
            const checked = journey.selectedIds.includes(service.id);
            return (
              <button
                type="button"
                className={`service-card ${checked ? "selected" : ""}`}
                key={service.id}
                onClick={() => toggle(service.id)}
                aria-pressed={checked}
              >
                <img className="service-photo" src={getServiceImage(service.category)} alt="" loading="lazy" />
                <span className="service-copy">
                  <span className="service-title-row">
                    <span className="service-title">{service.name}</span>
                    <strong>₹{service.price}</strong>
                  </span>
                  {service.description ? <span className="service-description">{service.description}</span> : null}
                  <span className="service-meta">
                    <span>{service.category}</span>
                    <span>{service.estimatedDuration} min</span>
                  </span>
                </span>
                <span className="checkbox" aria-hidden="true">{checked ? "✓" : ""}</span>
              </button>
            );
          })}
          {visible.length === 0 ? (
            <div className="empty-state">
              <span aria-hidden="true">✦</span>
              <h2>{services.length ? "No services in this category" : "No services available"}</h2>
              <p>{services.length ? "Choose another category or see all available services." : "This salon hasn’t added any active services yet."}</p>
              {services.length ? <button type="button" onClick={() => chooseCategory("All")}>Show all services</button> : null}
            </div>
          ) : null}
        </div>
        <div className="sticky-action">
          <div className="selection-total">
            <strong>{selected.length} Service{selected.length === 1 ? "" : "s"} Selected</strong>
            {selected.length > 0 ? <span>Total <b>₹{total}</b></span> : <span>Select services to continue</span>}
          </div>
          <button
            className="primary-button compact"
            type="button"
            disabled={selected.length === 0}
            onClick={() => navigate(`/s/${salonSlug}/details`)}
          >
            Continue <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    </main>
  );
}
