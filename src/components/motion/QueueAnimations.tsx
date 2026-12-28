import { TicketBadge } from "../brand/TicketBadge";

/** Shown while the booking is being saved. */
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
      <div className="feedback-body reveal" role="status" aria-label={ariaLabel}>
        <TicketBadge />
        <h1>{title}</h1>
        <p>{subtitle}</p>
        <span className="loading-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </div>
    </main>
  );
}
