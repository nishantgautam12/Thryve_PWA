import { useNavigate } from "react-router-dom";
import { ArrowLeftIcon, ThryveWordmark, TicketIcon } from "../icons/Icons";

export function AppHeader({
  backTo,
  salonSlug,
  title,
  queueTokenNumber,
  queuePosition,
  variant = "default",
}: {
  backTo?: string;
  salonSlug?: string;
  title?: string;
  queueTokenNumber?: number;
  queuePosition?: number | null;
  variant?: "default" | "overlay";
}) {
  const navigate = useNavigate();

  return (
    <header className={`app-header ${variant === "overlay" ? "app-header--overlay" : ""}`}>
      <div className="header-main">
        <div className="header-identity">
          {backTo ? (
            <button
              className="header-back-btn"
              type="button"
              aria-label="Back"
              onClick={() => navigate(backTo)}
            >
              <ArrowLeftIcon size={18} />
            </button>
          ) : null}

          {title && backTo ? (
            <span className="header-context-title">{title}</span>
          ) : (
            <div className="brand-lockup">
              <ThryveWordmark />
            </div>
          )}
        </div>

        {salonSlug ? (
          <button
            className={`header-queue-link ${queuePosition !== null && queuePosition !== undefined ? "has-token" : queueTokenNumber !== undefined ? "has-token" : ""}`}
            type="button"
            onClick={() => navigate(`/s/${encodeURIComponent(salonSlug)}/queue`)}
          >
            <TicketIcon size={14} />
            <span>
              {queuePosition !== null && queuePosition !== undefined
                ? `My Queue · #${queuePosition}`
                : "My Queue"}
            </span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
