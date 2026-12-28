/** Shown while the booking is being saved. The bulbs come on one after another. */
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
    <main className="feedback-page on-dark is-stage">
      <div className="feedback-body reveal" role="status" aria-label={ariaLabel}>
        <span className="bulb-loader" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </main>
  );
}
