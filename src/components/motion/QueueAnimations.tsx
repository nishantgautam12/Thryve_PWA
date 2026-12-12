import { motion } from "framer-motion";
import { SparkleIcon, TicketIcon } from "../icons/Icons";

const BURST_PARTICLES = [
  { x: -108, y: -62, size: 9, color: "#6D53B5", delay: 0.04, shape: "circle" },
  { x: 112, y: -54, size: 8, color: "#A993EA", delay: 0.07, shape: "pill" },
  { x: -128, y: 14, size: 7, color: "#24A16B", delay: 0.09, shape: "circle" },
  { x: 126, y: 20, size: 9, color: "#5B439E", delay: 0.05, shape: "pill" },
  { x: -72, y: -104, size: 7, color: "#D1C2F7", delay: 0.11, shape: "circle" },
  { x: 74, y: -108, size: 8, color: "#6D53B5", delay: 0.08, shape: "circle" },
  { x: -86, y: 74, size: 8, color: "#9E87E2", delay: 0.1, shape: "pill" },
  { x: 90, y: 70, size: 7, color: "#24A16B", delay: 0.12, shape: "circle" },
  { x: 0, y: -120, size: 9, color: "#7D64C9", delay: 0.03, shape: "pill" },
  { x: -38, y: -92, size: 6, color: "#5B439E", delay: 0.13, shape: "circle" },
  { x: 40, y: -90, size: 6, color: "#D1C2F7", delay: 0.14, shape: "circle" },
  { x: -136, y: -26, size: 6, color: "#8B74D6", delay: 0.15, shape: "pill" },
  { x: 138, y: -20, size: 6, color: "#8B74D6", delay: 0.11, shape: "circle" },
  { x: -46, y: 92, size: 6, color: "#6D53B5", delay: 0.16, shape: "circle" },
  { x: 48, y: 90, size: 7, color: "#D1C2F7", delay: 0.13, shape: "pill" },
  { x: -18, y: 102, size: 5, color: "#24A16B", delay: 0.18, shape: "circle" },
  { x: 22, y: -116, size: 5, color: "#A993EA", delay: 0.16, shape: "circle" },
] as const;

export function SilkBackdrop() {
  return (
    <div className="silk-backdrop" aria-hidden="true">
      <svg viewBox="0 0 440 260" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="silkGradA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#D9CEF7" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#EFEBFB" stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id="silkGradB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#C8B7F2" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M-30 95C85 18 190 145 315 62C385 16 435 28 470 48V-20H-30V95Z"
          fill="url(#silkGradA)"
        />
        <path
          d="M-20 170C105 90 220 205 350 112C410 68 445 74 470 86V-20H-20V170Z"
          fill="url(#silkGradB)"
        />
      </svg>
    </div>
  );
}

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
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="kinetic-orb-stage" aria-label={ariaLabel} role="status">
          <motion.span
            className="kinetic-ring is-outer"
            animate={{ rotate: 360, scale: [1, 1.07, 1] }}
            transition={{
              rotate: { duration: 3.2, repeat: Infinity, ease: "linear" },
              scale: { duration: 1.8, repeat: Infinity, ease: "easeInOut" },
            }}
          />
          <motion.span
            className="kinetic-ring is-inner"
            animate={{ rotate: -360 }}
            transition={{ duration: 2.1, repeat: Infinity, ease: "linear" }}
          />
          <motion.span
            className="kinetic-pulse-wave"
            animate={{ scale: [0.88, 1.65], opacity: [0.6, 0] }}
            transition={{ duration: 1.45, repeat: Infinity, ease: "easeOut" }}
          />
          <motion.span
            className="kinetic-core"
            animate={{ y: [0, -4, 0], rotate: [-5, 5, -5] }}
            transition={{ duration: 1.7, repeat: Infinity, ease: "easeInOut" }}
          >
            <TicketIcon size={24} />
          </motion.span>
        </div>

        <h1>{title}</h1>
        <p>{subtitle}</p>

        <div className="kinetic-progress-bar" aria-hidden="true">
          <motion.span
            className="kinetic-progress-bar-fill"
            animate={{ x: ["-100%", "220%"] }}
            transition={{ duration: 1.35, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </motion.div>
    </main>
  );
}

export function QueueCelebrationCrest() {
  return (
    <div className="celebration-stage" aria-hidden="true">
      <motion.span
        className="celebration-halo"
        animate={{ rotate: 360 }}
        transition={{ duration: 14, repeat: Infinity, ease: "linear" }}
      />

      <motion.span
        className="celebration-ripple"
        initial={{ scale: 0.65, opacity: 0.7 }}
        animate={{ scale: 2.25, opacity: 0 }}
        transition={{ duration: 1.35, ease: "easeOut", repeat: Infinity, repeatDelay: 0.8 }}
      />
      <motion.span
        className="celebration-ripple is-delayed"
        initial={{ scale: 0.65, opacity: 0.55 }}
        animate={{ scale: 1.95, opacity: 0 }}
        transition={{ duration: 1.35, delay: 0.3, ease: "easeOut", repeat: Infinity, repeatDelay: 0.8 }}
      />

      {BURST_PARTICLES.map((particle, idx) => (
        <motion.span
          key={idx}
          className={`celebration-particle ${particle.shape === "pill" ? "is-pill" : ""}`}
          style={{
            width: particle.shape === "pill" ? particle.size * 1.6 : particle.size,
            height: particle.size,
            background: particle.color,
          }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 0, rotate: 0 }}
          animate={{
            x: [0, particle.x * 0.72, particle.x],
            y: [0, particle.y * 0.85, particle.y + 14],
            scale: [0, 1.2, 0],
            opacity: [0, 1, 0],
            rotate: [0, idx % 2 === 0 ? 150 : -150],
          }}
          transition={{
            duration: 1.2,
            delay: particle.delay,
            ease: [0.16, 1, 0.3, 1],
          }}
        />
      ))}

      <motion.span
        className="celebration-sparkle is-left"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 1.1, 0.9], opacity: [0, 1, 0.85], rotate: [0, 20, 0] }}
        transition={{ duration: 0.8, delay: 0.3 }}
      >
        <SparkleIcon size={14} />
      </motion.span>
      <motion.span
        className="celebration-sparkle is-right"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: [0, 1.1, 0.9], opacity: [0, 1, 0.85], rotate: [0, -20, 0] }}
        transition={{ duration: 0.8, delay: 0.38 }}
      >
        <SparkleIcon size={12} />
      </motion.span>

      <motion.div
        className="confirmation-crest"
        initial={{ scale: 0.3, rotate: -28, opacity: 0 }}
        animate={{ scale: [0.3, 1.14, 1], rotate: [-28, 8, 0], opacity: 1 }}
        transition={{ duration: 0.64, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.div
          animate={{ rotate: [-8, 0, -8] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <TicketIcon size={28} />
        </motion.div>
      </motion.div>
    </div>
  );
}
