const STEPS = ["services", "details", "ticket"] as const;

export function JourneySteps({ current }: { current: (typeof STEPS)[number] }) {
  const currentIndex = STEPS.indexOf(current);
  return (
    <div
      className="journey-steps"
      role="progressbar"
      aria-label="Booking progress"
      aria-valuemin={1}
      aria-valuemax={STEPS.length}
      aria-valuenow={currentIndex + 1}
      aria-valuetext={`Step ${currentIndex + 1} of ${STEPS.length}`}
    >
      {STEPS.map((step, index) => (
        <span key={step} className={index <= currentIndex ? "is-done" : ""} />
      ))}
    </div>
  );
}
