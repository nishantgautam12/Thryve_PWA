import { apiRequest } from "../../../lib/api/client";
import type { SalonService } from "../../../types/api";

export const servicesApi = {
  list: (slug: string) =>
    apiRequest<{ services: SalonService[] }>(`/public/salons/${encodeURIComponent(slug)}/services`),
};
