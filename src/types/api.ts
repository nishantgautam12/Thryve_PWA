export type SalonAddress = {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
};

export type Salon = {
  name: string;
  slug: string;
  timezone: string;
  description?: string;
  logoUrl?: string;
  phone?: string;
  contactEmail?: string;
  address?: SalonAddress;
  operatingHours: Record<string, { open: string; close: string; closed: boolean }>;
  queueIntakeEnabled: boolean;
  barbers: SalonBarber[];
  totalBarbers?: number;
  activeBarbers?: number;
  availableBarbers?: number;
};

export type SalonBarber = {
  id: string;
  name?: string;
  phone?: string;
  profileImageUrl?: string;
  availability: "OFFLINE" | "AVAILABLE" | "BUSY";
};

export type SalonService = {
  id: string;
  name: string;
  description?: string;
  price: number;
  estimatedDuration: number;
  category: string;
  active: boolean;
};

export type QueueAvailability = {
  status: "OPEN" | "PAUSED" | "CLOSED" | "INACTIVE" | "NO_ACTIVE_BARBER";
  acceptingEntries: boolean;
  waitingCount: number;
  totalBarbers?: number;
  availableBarbers: number;
  activeBarbers: number;
  barbers?: SalonBarber[];
  timezone: string;
  nextOpeningAt?: string;
};

export type QueueVisit = {
  tokenNumber: number;
  status: "WAITING" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
  services: Array<{ name: string; price: number; durationMinutes: number }>;
  serviceTotal: number;
  estimatedWait: { minMinutes: number; maxMinutes: number; isEstimate: true };
  createdAt: string;
};

export function isActiveVisitStatus(status: TrackingVisit["status"]): boolean {
  return status === "WAITING" || status === "ASSIGNED" || status === "IN_PROGRESS";
}

export type JoinQueueResponse = {
  visit: QueueVisit;
  trackingToken: string;
  trackingPath: string;
  idempotentReplay: boolean;
};

export type TrackingVisit = {
  tokenNumber: number;
  status: "WAITING" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
  queuePosition: number | null;
  customersAhead: number | null;
  joinedAt: string;
  services: string[];
  estimatedWait: { minMinutes: number; maxMinutes: number; isEstimate: true };
  waitEstimateAvailable: boolean;
  estimateUpdatedAt?: string;
  serviceStartedAt?: string;
  expectedCompletionAt?: string;
  lastUpdatedAt: string;
  salon?: {
    name: string;
    slug: string;
    timezone: string;
    logoUrl?: string;
  };
  assignedBarber?: {
    name?: string;
    profileImageUrl?: string;
  };
};
