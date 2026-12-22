import type { ReactNode } from "react";
import { motion } from "framer-motion";

export const EASE_CALM = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const SPRING_SHEET = {
  type: "spring" as const,
  stiffness: 340,
  damping: 34,
  mass: 0.9,
};

export function ScreenReveal({
  children,
  className = "",
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay, ease: EASE_CALM }}
    >
      {children}
    </motion.div>
  );
}

export function Pressable({
  children,
  className = "",
  onClick,
  disabled,
  type = "button",
  ariaLabel,
  ariaPressed,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  ariaLabel?: string;
  ariaPressed?: boolean;
}) {
  return (
    <motion.button
      type={type}
      className={className}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      whileTap={disabled ? undefined : { scale: 0.975 }}
      transition={{ duration: 0.12 }}
    >
      {children}
    </motion.button>
  );
}
