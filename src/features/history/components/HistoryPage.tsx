import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { KineticLoader } from "../../../components/motion/QueueAnimations";
import { EASE_CALM, SPRING_SNAPPY, ScreenReveal } from "../../../components/motion/MotionPrimitives";
import { HistoryIcon, ScissorsIcon, StarIcon, StorefrontIcon } from "../../../components/icons/Icons";
import { useOptionalJourney } from "../../../app/providers/JourneyProvider";
import { queueApi } from "../../queue/api/queue.api";
import {
  ServiceCompletedModal,
  type CompletedReceiptData,
} from "../../queue/components/ServiceCompletedModal";
import type { HistoryVisit } from "../../../types/api";
import { triggerHaptic } from "../../../lib/haptics";

function formatInr(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function HistoryPage() {
  const { salonSlug = "" } = useParams();
  const journey = useOptionalJourney();
  const [tab, setTab] = useState<"all" | "salon">("all");
  const [allVisits, setAllVisits] = useState<HistoryVisit[]>([]);
  const [salonVisits, setSalonVisits] = useState<HistoryVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeVisit, setActiveVisit] = useState<HistoryVisit | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    Promise.all([
      queueApi.getAllHistory(),
      salonSlug ? queueApi.getSalonHistory(salonSlug) : Promise.resolve({ visits: [] }),
    ])
      .then(([allRes, salonRes]) => {
        if (!mounted) return;
        setAllVisits(allRes.visits || []);
        setSalonVisits(salonRes.visits || []);
      })
      .catch(() => {
        if (!mounted) return;
        setError("Couldn't load your service history right now.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [salonSlug]);

  const list = tab === "all" ? allVisits : salonVisits;
  const activeReceipt: CompletedReceiptData | null = activeVisit
    ? {
        visitId: activeVisit.visitId,
        tokenNumber: activeVisit.tokenNumber,
        salonName: activeVisit.salon?.name,
        salonSlug: activeVisit.salon?.slug,
        barberName: activeVisit.assignedBarber?.name,
        barberImageUrl: activeVisit.assignedBarber?.profileImageUrl,
        services: activeVisit.services.map((s) => s.name),
        serviceDetails: activeVisit.services,
        serviceTotal: activeVisit.serviceTotal,
        completedAt: activeVisit.completedAt || activeVisit.joinedAt,
        review: activeVisit.review,
      }
    : null;

  async function submitReview(rating: number, comment: string) {
    if (!activeVisit?.salon?.slug) return;
    const { visit: updated } = await queueApi.submitReviewForSession(
      activeVisit.salon.slug,
      activeVisit.visitId,
      rating,
      comment,
    );
    const patch = (items: HistoryVisit[]) =>
      items.map((item) =>
        item.visitId === activeVisit.visitId ? { ...item, review: updated.review } : item,
      );
    setAllVisits(patch);
    setSalonVisits(patch);
    setActiveVisit((prev) => (prev ? { ...prev, review: updated.review } : prev));
  }

  return (
    <main className="screen history-screen">
      <div className="phone-shell has-bottom-nav">
        <AppHeader backTo={`/s/${salonSlug}`} salonSlug={salonSlug} title="History" />

        <div className="history-content">
          <div className="history-tabs" role="tablist" aria-label="History filter">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              className={`history-tab-btn ${tab === "all" ? "is-active" : ""}`}
              onClick={() => {
                triggerHaptic(5);
                setTab("all");
              }}
            >
              {tab === "all" ? (
                <motion.span layoutId="historyTabPill" className="history-tab-pill" transition={SPRING_SNAPPY} />
              ) : null}
              <span>All Salons ({allVisits.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "salon"}
              className={`history-tab-btn ${tab === "salon" ? "is-active" : ""}`}
              onClick={() => {
                triggerHaptic(5);
                setTab("salon");
              }}
            >
              {tab === "salon" ? (
                <motion.span layoutId="historyTabPill" className="history-tab-pill" transition={SPRING_SNAPPY} />
              ) : null}
              <span>This Salon ({salonVisits.length})</span>
            </button>
          </div>

          {loading ? (
            <KineticLoader
              title="Loading history"
              subtitle="Fetching your recent services…"
              ariaLabel="Loading service history"
            />
          ) : error ? (
            <div className="notice-banner is-error">{error}</div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: EASE_CALM }}
                className="history-list"
              >
                {list.length > 0 ? (
                  list.map((item) => (
                    <button
                      type="button"
                      key={item.visitId}
                      className="history-card"
                      onClick={() => {
                        triggerHaptic(6);
                        setActiveVisit(item);
                      }}
                    >
                      <div className="history-card-top">
                        <div className="history-card-salon">
                          <StorefrontIcon size={14} />
                          <strong>{item.salon?.name ?? "Salon Visit"}</strong>
                        </div>
                        <span className={`history-status-pill status-${item.status.toLowerCase()}`}>
                          {item.status === "COMPLETED" ? "Completed" : "Skipped"}
                        </span>
                      </div>

                      <div className="history-card-mid">
                        <div className="history-services-summary">
                          <ScissorsIcon size={14} />
                          <span>
                            {item.services.map((s) => s.name).join(" · ") || "Salon service"}
                          </span>
                        </div>
                        <strong className="history-amount tabular">
                          {formatInr(item.serviceTotal)}
                        </strong>
                      </div>

                      <div className="history-card-bottom">
                        <span className="history-meta">
                          #T-{String(item.tokenNumber).padStart(3, "0")}
                          {item.assignedBarber?.name ? ` · ${item.assignedBarber.name}` : ""}
                          {` · ${formatDate(item.completedAt || item.skippedAt || item.joinedAt)}`}
                        </span>
                        {item.status === "COMPLETED" ? (
                          <span className={`history-review-chip ${item.review ? "is-rated" : ""}`}>
                            <StarIcon size={12} filled={Boolean(item.review)} />
                            {item.review ? `${item.review.rating}/5` : "Rate"}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  ))
                ) : (
                  <ScreenReveal className="history-empty">
                    <div className="history-empty-icon">
                      <HistoryIcon size={26} />
                    </div>
                    <h2>No visits yet</h2>
                    <p>
                      {tab === "all"
                        ? "Completed services from any Thryve salon will appear here with amounts and receipts."
                        : "You haven't completed any services at this salon yet."}
                    </p>
                  </ScreenReveal>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <BottomNav salonSlug={salonSlug} selectedCount={journey?.selectedIds.length ?? 0} />

        <ServiceCompletedModal
          open={Boolean(activeVisit)}
          receipt={activeReceipt}
          onClose={() => setActiveVisit(null)}
          onSubmitReview={activeVisit?.status === "COMPLETED" ? submitReview : undefined}
        />
      </div>
    </main>
  );
}
