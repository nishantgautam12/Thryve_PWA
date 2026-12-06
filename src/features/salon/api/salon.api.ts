import { apiRequest } from "../../../lib/api/client";
import type { QueueAvailability, Salon } from "../../../types/api";

export const salonApi = {
  get: (slug: string) =>
    apiRequest<{ salon: Salon }>(`/public/salons/${encodeURIComponent(slug)}`, { cache: "no-store" }),
  availability: (slug: string) =>
    apiRequest<QueueAvailability>(`/public/salons/${encodeURIComponent(slug)}/queue`, { cache: "no-store" }),
};
