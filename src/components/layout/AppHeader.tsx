import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeftIcon, ThryveWordmark, TicketIcon } from "../icons/Icons";

export function AppHeader({
  backTo,
  salonSlug,
  title,
  action,
}: {
  backTo?: string;
  /** Adds the My Queue shortcut, for screens without the bottom navigation. */
  salonSlug?: string;
  title?: string;
  action?: ReactNode;
}) {
  const navigate = useNavigate();

  return (
    <header className="app-header">
      <div className="header-main">
        <div className="header-identity">
          {backTo ? (
            <button className="icon-button" type="button" aria-label="Back" onClick={() => navigate(backTo)}>
              <ArrowLeftIcon size={20} />
            </button>
          ) : null}
          {title ? <span className="header-title">{title}</span> : <ThryveWordmark />}
        </div>
        {salonSlug ? (
          <button
            className="header-queue-link"
            type="button"
            onClick={() => navigate(`/s/${encodeURIComponent(salonSlug)}/queue`)}
          >
            <TicketIcon size={16} />
            <span>My Queue</span>
          </button>
        ) : null}
        {action}
      </div>
    </header>
  );
}
