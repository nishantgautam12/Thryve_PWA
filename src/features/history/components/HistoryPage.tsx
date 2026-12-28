import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AppHeader } from "../../../components/layout/AppHeader";
import { BottomNav } from "../../../components/layout/BottomNav";
import { MirrorMark } from "../../../components/brand/Mirror";
import { ScreenReveal } from "../../../components/motion/MotionPrimitives";
import { StarIcon } from "../../../components/icons/Icons";
import { formatInr } from "../../../lib/format";
import { useReconnect } from "../../../lib/useOnline";
import { queueApi } from "../../queue/api/queue.api";
import {
  ServiceCompletedModal,
  type CompletedReceiptData,
} from "../../queue/components/ServiceCompletedModal";
import type { HistoryVisit } from "../../../types/api";
import { triggerHaptic } from "../../../lib/haptics";

function formatDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/** Visits arrive newest first; this keeps that order and adds a heading per month. */
function groupByMonth(visits: HistoryVisit[]) {
  const groups: Array<{ month: string; visits: HistoryVisit[] }> = [];
  for (const visit of visits) {
    const date = new Date(visit.completedAt || visit.skippedAt || visit.joinedAt);
    const month = Number.isNaN(date.getTime())
      ? "Earlier"
      : new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(date);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.visits.push(visit);
    else groups.push({ month, visits: [visit] });
  }
  return groups;
}

export function HistoryPage() {
  const { salonSlug = "" } = useParams();
  const navigate = useNavigate();
  const [refresh, setRefresh] = useState(0);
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
        setError("We couldn't load your visits. Check your connection and try again.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [salonSlug, refresh]);
  useReconnect(() => {
    if (error) setRefresh((value) => value + 1);
  });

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
    <main className="screen">
      <AppHeader backTo={`/s/${salonSlug}`} title="History" />

      <div className="wrap page-body">
        <h1 className="page-title">Your visits</h1>
        <div className="segmented" role="group" aria-label="History filter">
          {(["all", "salon"] as const).map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={tab === value}
              onClick={() => {
                triggerHaptic(5);
                setTab(value);
              }}
            >
              {value === "all" ? "All salons" : "This salon"}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="skeleton-stack" aria-label="Loading service history" aria-busy="true">
            {[0, 1, 2].map((row) => (
              <div className="skeleton" style={{ height: 104 }} key={row} />
            ))}
          </div>
        ) : error ? (
          <p className="notice-banner is-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setRefresh((value) => value + 1)}>
              Retry
            </button>
          </p>
        ) : list.length > 0 ? (
          <div className="history-list" key={tab}>
            {groupByMonth(list).map((group) => (
              <section key={group.month} aria-label={group.month}>
                <h2>{group.month}</h2>
                <ul className="panel">
                  {group.visits.map((item) => (
                    <li key={item.visitId}>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(6);
                          setActiveVisit(item);
                        }}
                      >
                        <span className="row-copy">
                          <strong>{item.salon?.name ?? "Salon visit"}</strong>
                          <span>{item.services.map((service) => service.name).join(", ") || "Salon service"}</span>
                          <small>
                            {formatDate(item.completedAt || item.skippedAt || item.joinedAt)}
                            {item.assignedBarber?.name ? ` with ${item.assignedBarber.name}` : ""}
                          </small>
                        </span>
                        <span className="history-end">
                          {item.status === "COMPLETED" ? (
                            <>
                              <strong className="tabular">{formatInr(item.serviceTotal)}</strong>
                              <small className={item.review ? "is-rated" : ""}>
                                <StarIcon size={14} filled={Boolean(item.review)} />
                                {item.review ? item.review.rating : "Rate"}
                              </small>
                            </>
                          ) : (
                            <span className="status-pill status-skipped">Skipped</span>
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <ScreenReveal className="empty-state">
            <MirrorMark />
            <h2>No visits yet</h2>
            <p>
              {tab === "all"
                ? "Your finished visits and receipts will appear here."
                : "You haven't finished a visit at this salon yet."}
            </p>
            <button
              type="button"
              className="secondary-button"
              onClick={() => navigate(`/s/${salonSlug}/services`)}
            >
              Browse services
            </button>
          </ScreenReveal>
        )}
      </div>

      <div className="dock has-nav">
        <BottomNav salonSlug={salonSlug} />
      </div>

      <ServiceCompletedModal
        open={Boolean(activeVisit)}
        receipt={activeReceipt}
        onClose={() => setActiveVisit(null)}
        onSubmitReview={activeVisit?.status === "COMPLETED" ? submitReview : undefined}
      />
    </main>
  );
}
