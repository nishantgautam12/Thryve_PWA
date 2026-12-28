import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { StarIcon } from "../../../components/icons/Icons";
import { BottomSheet } from "../../../components/ui/BottomSheet";
import { triggerHaptic } from "../../../lib/haptics";
import { formatInr, formatToken } from "../../../lib/format";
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

  if (!receipt) return null;
  const completedAt = formatDateTime(receipt.completedAt);
  const lines = receipt.serviceDetails?.length
    ? receipt.serviceDetails
    : receipt.services.map((name) => ({ name, price: undefined, kind: undefined }));

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={onSubmitReview && !submitted ? "How was your visit?" : "Your receipt"}
      subtitle={[receipt.salonName, completedAt].filter(Boolean).join(", ")}
    >
      {onSubmitReview ? (
        submitted ? (
          <motion.div
            className="review-thanks"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <div className="stars" role="img" aria-label={`Rated ${rating} out of 5`}>
              {[1, 2, 3, 4, 5].map((star) => (
                <StarIcon key={star} size={22} filled={star <= rating} />
              ))}
            </div>
            <strong>Thank you for your feedback</strong>
            {comment ? <p>{comment}</p> : null}
          </motion.div>
        ) : (
          <div className="review">
            <div className="stars" role="radiogroup" aria-label="Rate your service">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={star === rating}
                  className={star <= rating ? "is-active" : ""}
                  aria-label={`${star} star${star === 1 ? "" : "s"}`}
                  onClick={() => {
                    triggerHaptic(5);
                    setRating(star);
                  }}
                >
                  <StarIcon size={32} filled={star <= rating} />
                </button>
              ))}
            </div>
            {rating > 0 ? (
              <>
                <textarea
                  aria-label="Add a comment"
                  placeholder="Add a comment (optional)"
                  rows={2}
                  maxLength={500}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
                {error ? <p className="field-error" role="alert">{error}</p> : null}
                <button
                  type="button"
                  className="primary-button full-width"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                >
                  {submitting ? "Sending…" : "Submit review"}
                </button>
              </>
            ) : null}
          </div>
        )
      ) : null}

      <div className="receipt">
        <ul className="line-items">
          {lines.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <span>
                {item.name}
                {item.kind === "ADDITIONAL" ? <small>Added at the salon</small> : null}
              </span>
              {item.price !== undefined ? (
                <strong className="tabular">{formatInr(item.price)}</strong>
              ) : null}
            </li>
          ))}
        </ul>
        {receipt.serviceTotal !== undefined ? (
          <p className="line-total">
            <span>Total</span>
            <strong className="tabular">{formatInr(receipt.serviceTotal)}</strong>
          </p>
        ) : null}
      </div>
      <p className="fine-print tabular">
        Token {formatToken(receipt.tokenNumber)}
        {receipt.barberName ? `, served by ${receipt.barberName}` : ""}
      </p>
      <div className="button-row">
        {onViewHistory ? (
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              onClose();
              onViewHistory();
            }}
          >
            View history
          </button>
        ) : null}
        <button type="button" className="secondary-button" onClick={onClose}>
          Done
        </button>
      </div>
    </BottomSheet>
  );
}
