import { NavLink } from "react-router-dom";
import { motion } from "framer-motion";
import { GridListIcon, HistoryIcon, StorefrontIcon, TicketIcon } from "../icons/Icons";
import { SPRING_SNAPPY } from "../motion/MotionPrimitives";
import { triggerHaptic } from "../../lib/haptics";

export function BottomNav({
  salonSlug,
  selectedCount = 0,
  hasActiveQueue = false,
}: {
  salonSlug: string;
  selectedCount?: number;
  hasActiveQueue?: boolean;
}) {
  if (!salonSlug) return null;

  const base = `/s/${encodeURIComponent(salonSlug)}`;
  const items = [
    { key: "studio", to: base, label: "Studio", end: true, Icon: StorefrontIcon },
    {
      key: "services",
      to: `${base}/services`,
      label: "Services",
      end: false,
      Icon: GridListIcon,
      badge: selectedCount > 0 ? selectedCount : undefined,
    },
    {
      key: "queue",
      to: `${base}/queue`,
      label: "Queue",
      end: false,
      Icon: TicketIcon,
      liveDot: hasActiveQueue,
    },
    {
      key: "history",
      to: `${base}/history`,
      label: "History",
      end: false,
      Icon: HistoryIcon,
    },
  ];

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      {items.map(({ key, to, label, end, Icon, badge, liveDot }) => (
        <NavLink
          key={key}
          to={to}
          end={end}
          onClick={() => triggerHaptic(6)}
          className={({ isActive }) => `bottom-nav-item ${isActive ? "is-active" : ""}`}
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <motion.span
                  layoutId="bottomNavPill"
                  className="bottom-nav-pill"
                  transition={SPRING_SNAPPY}
                />
              ) : null}
              <span className="bottom-nav-icon">
                <Icon size={19} />
                {badge !== undefined ? (
                  <span className="bottom-nav-badge" aria-label={`${badge} selected`}>
                    {badge}
                  </span>
                ) : null}
                {liveDot ? <span className="bottom-nav-live-dot" aria-hidden="true" /> : null}
              </span>
              <span className="bottom-nav-label">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
