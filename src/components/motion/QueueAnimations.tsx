import { motion } from "framer-motion";
import { RefreshIcon } from "../icons/Icons";
import { EASE_CALM, SPRING_SHEET } from "./MotionPrimitives";

export function KineticLoader({
  title,
  subtitle,
  ariaLabel,
}: {
  title: string;
  subtitle: string;
  ariaLabel: string;
}) {
  return (
    <main className="feedback-page">
      <div className="feedback-body reveal" role="status" aria-label={ariaLabel}>
        <span className="feedback-icon" aria-hidden="true">
          <RefreshIcon size={24} className="is-spinning" />
        </span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </main>
  );
}

export function QueueCelebrationCrest() {
  return (
    <motion.div
      className="celebration-seal"
      aria-hidden="true"
      initial={{ scale: 0.7, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={SPRING_SHEET}
    >
      <svg width="34" height="34" viewBox="0 0 32 32" fill="none">
        <motion.path
          d="M8.5 16.5L13.5 21.5L23.5 11"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, delay: 0.16, ease: EASE_CALM }}
        />
      </svg>
    </motion.div>
  );
}
