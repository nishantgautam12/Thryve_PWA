import type { TrackingVisit } from "../../types/api";

export type VisitState = "waiting" | "next" | "assigned" | "service" | "completed" | "skipped";
type VisitFacts = Pick<TrackingVisit, "status" | "customersAhead">;

export const STATUS_LABEL: Record<TrackingVisit["status"], string> = {
  WAITING: "Waiting",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In service",
  COMPLETED: "Completed",
  SKIPPED: "Skipped",
};

/** The top colour of My Queue in each state, for the browser chrome. Mirrors .stage in global.css. */
export const STATE_COLOR: Record<VisitState, string> = {
  waiting: "#1f090f",
  next: "#451724",
  assigned: "#ffc78f",
  service: "#1f090f",
  completed: "#ece6e7",
  skipped: "#ece6e7",
};

export function getVisitState({ status, customersAhead }: VisitFacts): VisitState {
  switch (status) {
    case "WAITING":
      // The count includes whoever is in the chair, so one ahead already means "come back now".
      return customersAhead !== null && customersAhead <= 1 ? "next" : "waiting";
    case "ASSIGNED":
      return "assigned";
    case "IN_PROGRESS":
      return "service";
    case "COMPLETED":
      return "completed";
    case "SKIPPED":
      return "skipped";
  }
}

export function getVisitHeadline(visit: VisitFacts): string {
  switch (getVisitState(visit)) {
    case "waiting":
      return "You're in the queue";
    case "next":
      return visit.customersAhead === 0 ? "You're next" : "Almost your turn";
    case "assigned":
      return "It's your turn";
    case "service":
      return "Your service is underway";
    case "completed":
      return "All done";
    case "skipped":
      return "You missed your turn";
  }
}

export function getVisitGuidance(visit: VisitFacts & Pick<TrackingVisit, "assignedBarber">): string {
  switch (getVisitState(visit)) {
    case "waiting":
      return "Relax nearby. This page updates by itself.";
    case "next":
      return visit.customersAhead === 0
        ? "Please stay close to the chair."
        : "Please make your way back to the salon.";
    case "assigned":
      return visit.assignedBarber?.name
        ? `Please head to ${visit.assignedBarber.name}.`
        : "Please head to your barber's chair.";
    case "service":
      return "Sit back and enjoy.";
    case "completed":
      return "Thank you for visiting.";
    case "skipped":
      return "You were marked as absent. Please speak to the salon desk.";
  }
}
