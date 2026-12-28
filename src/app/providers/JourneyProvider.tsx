import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { JoinQueueResponse } from "../../types/api";
import { normalizeIndianMobile } from "../../lib/phone";

type JourneyState = {
  selectedIds: string[];
  customerName: string;
  phone: string;
  verifiedPhone: string;
  notes: string;
  whatsappConsent: boolean;
  webPushConsent: boolean;
  confirmation: JoinQueueResponse | null;
  joinIdempotencyKey: string;
};

type JourneyContextValue = JourneyState & {
  setSelectedIds: (ids: string[]) => void;
  setCustomerDetails: (details: { customerName: string; phone: string; notes: string }) => void;
  setPhone: (phone: string) => void;
  setVerifiedPhone: (phone: string) => void;
  setWhatsappConsent: (consent: boolean) => void;
  setWebPushConsent: (consent: boolean) => void;
  setConfirmation: (confirmation: JoinQueueResponse) => void;
  reset: () => void;
};

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `thryve-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getDefaultWebPushConsent(salonKey: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (typeof window.Notification === "function" && window.Notification.permission === "granted") {
      return true;
    }
    if (salonKey && window.localStorage.getItem(`thryve:push-consent:${encodeURIComponent(salonKey)}`) === "true") {
      return true;
    }
  } catch {
    // Ignore restricted storage errors.
  }
  return false;
}

function createInitialState(salonKey = ""): JourneyState {
  return {
    selectedIds: [],
    customerName: "",
    phone: "",
    verifiedPhone: "",
    notes: "",
    whatsappConsent: false,
    webPushConsent: getDefaultWebPushConsent(salonKey),
    confirmation: null,
    joinIdempotencyKey: makeIdempotencyKey(),
  };
}

function isJoinQueueResponse(value: unknown): value is JoinQueueResponse {
  if (typeof value !== "object" || value === null || !("visit" in value) || !("trackingToken" in value)) return false;
  const response = value as { visit?: unknown; trackingToken?: unknown; trackingPath?: unknown; idempotentReplay?: unknown };
  if (typeof response.trackingToken !== "string" || typeof response.trackingPath !== "string") return false;
  if (typeof response.idempotentReplay !== "boolean" || typeof response.visit !== "object" || response.visit === null) return false;
  const visit = response.visit as { tokenNumber?: unknown; services?: unknown; estimatedWait?: unknown };
  return typeof visit.tokenNumber === "number" && Array.isArray(visit.services) && typeof visit.estimatedWait === "object";
}

function storageKey(salonKey: string) {
  return `thryve:customer-journey:${encodeURIComponent(salonKey)}`;
}

function restoreState(salonKey: string): JourneyState {
  const fallback = createInitialState(salonKey);
  if (!salonKey || typeof window === "undefined") return fallback;

  try {
    const saved = window.sessionStorage.getItem(storageKey(salonKey));
    if (!saved) return fallback;
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null) return fallback;
    const value = parsed as Record<string, unknown>;
    return {
      selectedIds: Array.isArray(value.selectedIds)
        ? value.selectedIds.filter((id): id is string => typeof id === "string")
        : [],
      customerName: typeof value.customerName === "string" ? value.customerName : "",
      phone: typeof value.phone === "string" ? value.phone : "",
      verifiedPhone: typeof value.verifiedPhone === "string" ? value.verifiedPhone : "",
      notes: typeof value.notes === "string" ? value.notes : "",
      whatsappConsent: value.whatsappConsent === true,
      webPushConsent: value.webPushConsent === true || getDefaultWebPushConsent(salonKey),
      confirmation: isJoinQueueResponse(value.confirmation) ? value.confirmation : null,
      joinIdempotencyKey: typeof value.joinIdempotencyKey === "string" ? value.joinIdempotencyKey : fallback.joinIdempotencyKey,
    };
  } catch {
    return fallback;
  }
}

const JourneyContext = createContext<JourneyContextValue | null>(null);

export function JourneyProvider({ children, salonKey = "" }: { children: ReactNode; salonKey?: string }) {
  const [state, setState] = useState<JourneyState>(() => restoreState(salonKey));

  useEffect(() => {
    if (!salonKey) return;
    try {
      window.sessionStorage.setItem(storageKey(salonKey), JSON.stringify(state));
    } catch (error) {
      console.error("Unable to save the customer journey in this browser session.", error);
    }
  }, [salonKey, state]);

  const value = useMemo<JourneyContextValue>(() => ({
    ...state,
    setSelectedIds: (selectedIds) => setState((current) => ({
      ...current,
      selectedIds,
      confirmation: null,
      joinIdempotencyKey: makeIdempotencyKey(),
    })),
    setCustomerDetails: ({ customerName, phone, notes }) =>
      setState((current) => ({
        ...current,
        customerName,
        phone,
        notes,
        confirmation: null,
        joinIdempotencyKey: makeIdempotencyKey(),
      })),
    setPhone: (phone) => setState((current) => ({
      ...current,
      phone,
      joinIdempotencyKey:
        normalizeIndianMobile(current.phone) === normalizeIndianMobile(phone)
          ? current.joinIdempotencyKey
          : makeIdempotencyKey(),
    })),
    setVerifiedPhone: (verifiedPhone) => setState((current) => ({
      ...current,
      verifiedPhone,
      phone: verifiedPhone,
      // The same number keeps its key so a retried join is still replayed, not duplicated.
      joinIdempotencyKey:
        normalizeIndianMobile(current.phone) === verifiedPhone
          ? current.joinIdempotencyKey
          : makeIdempotencyKey(),
    })),
    setWhatsappConsent: (whatsappConsent) => setState((current) => ({
      ...current,
      whatsappConsent,
    })),
    setWebPushConsent: (webPushConsent) => setState((current) => ({
      ...current,
      webPushConsent,
    })),
    setConfirmation: (confirmation) => setState((current) => ({
      ...current,
      selectedIds: [],
      customerName: "",
      phone: "",
      notes: "",
      confirmation,
      joinIdempotencyKey: makeIdempotencyKey(),
    })),
    reset: () => setState(createInitialState(salonKey)),
  }), [salonKey, state]);
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}

export function useOptionalJourney() {
  return useContext(JourneyContext);
}

export function useJourney() {
  const context = useContext(JourneyContext);
  if (!context) throw new Error("useJourney must be used inside JourneyProvider");
  return context;
}
