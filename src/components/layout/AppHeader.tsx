import { useNavigate } from "react-router-dom";
import { ArrowLeftIcon, ThryveLogoMark, TicketIcon } from "../icons/Icons";

export function AppHeader({
  backTo,
  salonSlug,
  title,
  queueTokenNumber,
  variant = "default",
}: {
  backTo?: string;
  salonSlug?: string;
  title?: string;
  queueTokenNumber?: number;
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
            <div className="brand-lockup" aria-label="Thryve">
              <span className="brand-mark">
                <ThryveLogoMark size={18} />
              </span>
              <span className="brand-name">Thryve</span>
            </div>
          )}
        </div>

        {salonSlug ? (
          <button
            className={`header-queue-link ${queueTokenNumber !== undefined ? "has-token" : ""}`}
            type="button"
            onClick={() => navigate(`/s/${encodeURIComponent(salonSlug)}/queue`)}
          >
            <TicketIcon size={14} />
            <span>
              {queueTokenNumber === undefined
                ? "My Queue"
                : `My Queue · #T-${String(queueTokenNumber).padStart(3, "0")}`}
            </span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
