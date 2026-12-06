import { useNavigate } from "react-router-dom";

export function AppHeader({
  backTo,
  salonSlug,
  title,
  queueTokenNumber,
}: {
  backTo?: string;
  salonSlug?: string;
  title?: string;
  queueTokenNumber?: number;
}) {
  const navigate = useNavigate();
  return (
    <header className="app-header">
      <div className="header-main">
        <div className="header-identity">
          {backTo ? (
            <button className="icon-button back-button" type="button" aria-label="Back" onClick={() => navigate(backTo)}>←</button>
          ) : null}
          <div className="brand-mark" aria-label="Thryve">
            <img src="/icons/icon.svg" alt="" />
          </div>
          <div className="brand-name">Thryve</div>
        </div>
      {salonSlug ? (
        <button
          className="text-button header-queue-link"
          type="button"
          onClick={() => navigate(`/s/${encodeURIComponent(salonSlug)}/queue`)}
        >
          {queueTokenNumber === undefined
            ? "My Queue"
            : `My Queue · #T-${String(queueTokenNumber).padStart(3, "0")}`}
        </button>
      ) : null}
      </div>
      {title ? <p className="header-page-title">{title}</p> : null}
    </header>
  );
}
