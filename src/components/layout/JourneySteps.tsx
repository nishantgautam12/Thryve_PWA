import { CheckIcon } from "../icons/Icons";

const STEPS = [
  { key: "services", label: "Services" },
  { key: "details", label: "Details" },
  { key: "ticket", label: "Queue Pass" },
] as const;

export function JourneySteps({ current }: { current: "services" | "details" | "ticket" }) {
  const currentIndex = STEPS.findIndex((step) => step.key === current);

  return (
    <nav className="journey-steps" aria-label="Booking progress">
      {STEPS.map((step, index) => {
        const isComplete = index < currentIndex;
        const isCurrent = index === currentIndex;
        return (
          <div
            key={step.key}
            className={`journey-step ${isComplete ? "is-complete" : ""} ${isCurrent ? "is-current" : ""}`}
            aria-current={isCurrent ? "step" : undefined}
          >
            <span className="journey-step-dot" aria-hidden="true">
              {isComplete ? <CheckIcon size={11} /> : index + 1}
            </span>
            <span className="journey-step-label">{step.label}</span>
            {index < STEPS.length - 1 ? <span className="journey-step-line" aria-hidden="true" /> : null}
          </div>
        );
      })}
    </nav>
  );
}
