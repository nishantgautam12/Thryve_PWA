import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeftIcon, ThryveWordmark, TicketIcon } from "../icons/Icons";

export function AppHeader({
  backTo,
  salonSlug,
  action,
}: {
  backTo?: string;
  /** Adds the My Queue shortcut, for screens without the bottom navigation. */
  salonSlug?: string;
  action?: ReactNode;
}) {
  const navigate = useNavigate();

  return (
    <header className="app-header">
      <div className="header-main">
        <div className="header-identity">
          {backTo ? (
            <button className="icon-button" type="button" aria-label="Back" onClick={() => navigate(backTo)}>
              <ArrowLeftIcon size={24} />
            </button>
          ) : null}
          <ThryveWordmark />
        </div>
        {salonSlug ? (
          <button
            className="icon-button header-queue-link"
            type="button"
            aria-label="My Queue"
            onClick={() => navigate(`/s/${encodeURIComponent(salonSlug)}/queue`)}
          >
            <TicketIcon size={21} />
          </button>
        ) : null}
        {action}
      </div>
    </header>
  );
}
