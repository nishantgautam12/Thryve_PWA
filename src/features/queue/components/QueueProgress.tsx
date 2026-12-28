import { CheckIcon } from "../../../components/icons/Icons";
import { formatClock } from "../../../lib/format";
import type { TrackingVisit } from "../../../types/api";
import { STATUS_LABEL } from "../visit-status";

type Step = { label: string; detail: string; state: "done" | "current" | "todo" };

function getSteps(visit: TrackingVisit): Step[] {
  const timeZone = visit.salon?.timezone;
  const status = STATUS_LABEL[visit.status];
  const joined: Step = {
    label: "Joined",
    detail: formatClock(visit.joinedAt, timeZone) ?? "Done",
    state: "done",
  };
  switch (visit.status) {
    case "WAITING":
    case "ASSIGNED":
      return [
        joined,
        { label: "In Queue", detail: status, state: "current" },
        { label: "Service", detail: "Pending", state: "todo" },
      ];
    case "SKIPPED":
      return [
        joined,
        { label: "In Queue", detail: status, state: "current" },
        { label: "Service", detail: "Not started", state: "todo" },
      ];
    case "IN_PROGRESS":
      return [
        joined,
        { label: "In Queue", detail: "Done", state: "done" },
        { label: "Service", detail: status, state: "current" },
      ];
    case "COMPLETED":
      return [
        joined,
        { label: "In Queue", detail: "Done", state: "done" },
        { label: "Service", detail: status, state: "done" },
      ];
  }
}

export function QueueProgress({ visit }: { visit: TrackingVisit }) {
  return (
    <ol className="queue-progress" aria-label="Visit progress">
      {getSteps(visit).map((step) => (
        <li key={step.label} data-state={step.state} aria-current={step.state === "current" ? "step" : undefined}>
          <i aria-hidden="true">{step.state === "done" ? <CheckIcon size={16} strokeWidth={2.4} /> : null}</i>
          <strong>{step.label}</strong>
          <small className="step-status tabular">{step.detail}</small>
        </li>
      ))}
    </ol>
  );
}
