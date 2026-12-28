import type { TrackingVisit } from "../types/api";

export function formatInr(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "min" : "mins"}`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} hr ${rest} min` : `${minutes / 60} hr`;
}

export function formatToken(tokenNumber: number) {
  return `#${String(tokenNumber).padStart(2, "0")}`;
}

export function formatWait(visit: Pick<TrackingVisit, "estimatedWait" | "waitEstimateAvailable">) {
  if (!visit.waitEstimateAvailable) return null;
  const { minMinutes, maxMinutes } = visit.estimatedWait;
  if (maxMinutes <= 0) return "Any moment";
  return minMinutes === maxMinutes ? formatMinutes(minMinutes) : `${minMinutes}–${maxMinutes} mins`;
}

export function formatClock(value: string | undefined, timeZone?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  })
    .format(date)
    .toUpperCase();
}
