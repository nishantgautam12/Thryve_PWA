import { NavLink } from "react-router-dom";
import { HistoryIcon, StorefrontIcon, TicketIcon } from "../icons/Icons";
import { triggerHaptic } from "../../lib/haptics";

export function BottomNav({
  salonSlug,
  hasActiveQueue = false,
}: {
  salonSlug: string;
  hasActiveQueue?: boolean;
}) {
  if (!salonSlug) return null;

  const base = `/s/${encodeURIComponent(salonSlug)}`;
  const items = [
    { to: base, label: "Salon", Icon: StorefrontIcon },
    { to: `${base}/queue`, label: "My Queue", Icon: TicketIcon, live: hasActiveQueue },
    { to: `${base}/history`, label: "History", Icon: HistoryIcon },
  ];

  return (
    <nav className="bottom-nav" aria-label="Primary navigation">
      <div className="bottom-nav-inner">
        {items.map(({ to, label, Icon, live }) => (
          <NavLink
            key={to}
            to={to}
            end
            onClick={() => triggerHaptic(6)}
            className={({ isActive }) => `bottom-nav-item ${isActive ? "is-active" : ""}`}
          >
            <span className="bottom-nav-icon">
              <Icon size={21} />
              {live ? <i aria-hidden="true" /> : null}
            </span>
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
