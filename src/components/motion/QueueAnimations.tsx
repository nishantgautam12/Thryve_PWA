import { motion } from "framer-motion";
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
      <motion.div
        className="feedback-card kinetic-loader-card"
        initial={{ opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.34, ease: EASE_CALM }}
      >
        <div className="loader-seal" aria-label={ariaLabel} role="status">
          <svg width="52" height="52" viewBox="0 0 52 52" fill="none" aria-hidden="true">
            <circle
              cx="26"
              cy="26"
              r="21"
              stroke="var(--border-hairline)"
              strokeWidth="2.5"
            />
            <motion.circle
              cx="26"
              cy="26"
              r="21"
              stroke="var(--accent-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="44 90"
              animate={{ rotate: 360 }}
              transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
              style={{ transformOrigin: "26px 26px" }}
            />
            <path
              d="M20 20h12M26 20v13"
              stroke="var(--accent-primary)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <h1>{title}</h1>
        <p>{subtitle}</p>
      </motion.div>
    </main>
  );
}

export function QueueCelebrationCrest() {
  return (
    <div className="celebration-seal-wrap" aria-hidden="true">
      <motion.div
        className="celebration-seal-ring"
        initial={{ scale: 0.72, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING_SHEET}
      >
        <motion.span
          className="celebration-seal-pulse"
          initial={{ scale: 0.9, opacity: 0.45 }}
          animate={{ scale: 1.42, opacity: 0 }}
          transition={{ duration: 1.1, delay: 0.15, ease: EASE_CALM }}
        />
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
          <motion.path
            d="M8.5 16.5L13.5 21.5L23.5 11"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.45, delay: 0.18, ease: EASE_CALM }}
          />
        </svg>
      </motion.div>
    </div>
  );
}
