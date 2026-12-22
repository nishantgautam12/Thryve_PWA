import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckIcon, CloseIcon, HistoryIcon, StarIcon } from "../../../components/icons/Icons";
import { EASE_CALM, SPRING_SNAPPY } from "../../../components/motion/MotionPrimitives";
import { triggerHaptic } from "../../../lib/haptics";
import { getInitials } from "../../../lib/media/salonMedia";
import type { VisitReview, VisitServiceDetail } from "../../../types/api";

export type CompletedReceiptData = {
  visitId?: string;
  tokenNumber: number;
  salonName?: string;
  salonSlug?: string;
  barberName?: string;
  barberImageUrl?: string;
  services: string[];
  serviceDetails?: VisitServiceDetail[];
  serviceTotal?: number;
  completedAt?: string;
  review?: VisitReview;
};

function formatInr(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDateTime(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function ServiceCompletedModal({
  open,
  receipt,
  onClose,
  onSubmitReview,
  onViewHistory,
}: {
  open: boolean;
  receipt: CompletedReceiptData | null;
  onClose: () => void;
  onSubmitReview?: (rating: number, comment: string) => Promise<void>;
  onViewHistory?: () => void;
}) {
  const [rating, setRating] = useState(receipt?.review?.rating ?? 0);
  const [comment, setComment] = useState(receipt?.review?.comment ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(Boolean(receipt?.review));
  const [error, setError] = useState("");

  useEffect(() => {
    setRating(receipt?.review?.rating ?? 0);
    setComment(receipt?.review?.comment ?? "");
    setSubmitted(Boolean(receipt?.review));
    setError("");
  }, [receipt?.visitId, receipt?.tokenNumber, receipt?.review]);

  async function handleSubmit() {
    if (!onSubmitReview || rating < 1) return;
    setSubmitting(true);
    setError("");
    triggerHaptic(10);
    try {
      await onSubmitReview(rating, comment);
      setSubmitted(true);
    } catch {
      setError("Could not save your review right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && receipt ? (
        <motion.div
          className="completed-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-done-title"
        >
          <motion.div
            className="completed-modal-card"
            initial={{ opacity: 0, y: 34, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.34, ease: EASE_CALM }}
          >
            <button
              type="button"
              className="completed-modal-close"
              onClick={onClose}
              aria-label="Close receipt"
            >
              <CloseIcon size={18} />
            </button>

            <div className="completed-hero-band">
              <motion.div
                className="completed-check-ring"
                initial={{ scale: 0.5, rotate: -18, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, opacity: 1 }}
                transition={{ ...SPRING_SNAPPY, delay: 0.08 }}
              >
                <CheckIcon size={28} />
              </motion.div>
              <span className="completed-kicker">Service Finished</span>
              <h2 id="service-done-title">You&apos;re all done!</h2>
              <p>
                {receipt.salonName ? `${receipt.salonName} · ` : ""}
                Token #T-{String(receipt.tokenNumber).padStart(3, "0")}
                {receipt.completedAt ? ` · ${formatDateTime(receipt.completedAt)}` : ""}
              </p>
            </div>

            <div className="completed-body">
              {/* Barber Row */}
              {receipt.barberName ? (
                <div className="completed-barber-row">
                  {receipt.barberImageUrl ? (
                    <img src={receipt.barberImageUrl} alt="" />
                  ) : (
                    <span className="completed-barber-avatar">
                      {getInitials(receipt.barberName, "B")}
                    </span>
                  )}
                  <div>
                    <small>Served by</small>
                    <strong>{receipt.barberName}</strong>
                  </div>
                </div>
              ) : null}

              {/* Itemized Service Summary */}
              <div className="completed-receipt-box">
                <div className="completed-receipt-items">
                  {receipt.serviceDetails && receipt.serviceDetails.length > 0 ? (
                    receipt.serviceDetails.map((item, idx) => (
                      <div className="completed-receipt-line" key={`${item.name}-${idx}`}>
                        <span>
                          {item.name}
                          {item.kind === "ADDITIONAL" ? <em className="added-tag">Added</em> : null}
                        </span>
                        <strong className="tabular">{formatInr(item.price)}</strong>
                      </div>
                    ))
                  ) : (
                    <div className="completed-receipt-line">
                      <span>{receipt.services.join(" · ") || "Salon service"}</span>
                      <strong className="tabular">
                        {receipt.serviceTotal !== undefined ? formatInr(receipt.serviceTotal) : "—"}
                      </strong>
                    </div>
                  )}
                </div>

                {receipt.serviceTotal !== undefined ? (
                  <div className="completed-total-row">
                    <span>Total amount</span>
                    <strong className="tabular">{formatInr(receipt.serviceTotal)}</strong>
                  </div>
                ) : null}
              </div>

              {/* Interactive Review Section */}
              {onSubmitReview ? (
                <div className="completed-review-box">
                  {submitted ? (
                    <motion.div
                      className="completed-review-thanks"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                    >
                      <div className="review-stars-static" aria-label={`Rated ${rating} out of 5`}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <StarIcon key={star} size={20} filled={star <= rating} />
                        ))}
                      </div>
                      <strong>Thank you for your feedback!</strong>
                      {comment ? <p>&ldquo;{comment}&rdquo;</p> : null}
                    </motion.div>
                  ) : (
                    <>
                      <p className="review-prompt">How was your experience?</p>
                      <div className="review-stars-row" role="radiogroup" aria-label="Rate your service">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <motion.button
                            key={star}
                            type="button"
                            whileTap={{ scale: 0.86 }}
                            whileHover={{ scale: 1.12 }}
                            className={`review-star-btn ${star <= rating ? "is-active" : ""}`}
                            aria-label={`${star} star${star === 1 ? "" : "s"}`}
                            onClick={() => {
                              triggerHaptic(5);
                              setRating(star);
                            }}
                          >
                            <StarIcon size={26} filled={star <= rating} />
                          </motion.button>
                        ))}
                      </div>
                      <textarea
                        className="review-textarea"
                        placeholder="Add a quick note about your barber or service (optional)"
                        rows={2}
                        maxLength={500}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                      />
                      {error ? <p className="review-error">{error}</p> : null}
                      <button
                        type="button"
                        className="primary-button full-width"
                        disabled={rating < 1 || submitting}
                        onClick={() => void handleSubmit()}
                      >
                        {submitting ? "Submitting…" : "Submit Review"}
                      </button>
                    </>
                  )}
                </div>
              ) : null}

              <div className="completed-actions">
                {onViewHistory ? (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      onClose();
                      onViewHistory();
                    }}
                  >
                    <HistoryIcon size={15} />
                    <span>View History</span>
                  </button>
                ) : null}
                <button type="button" className="secondary-button" onClick={onClose}>
                  Done
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
