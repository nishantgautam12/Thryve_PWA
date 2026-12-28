import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { io } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { SalonJourneyLayout } from "../src/app/router/AppRouter";
import { verificationApi } from "../src/features/customer/api/verification.api";
import { DetailsPage } from "../src/features/customer/components/DetailsPage";
import { queueApi } from "../src/features/queue/api/queue.api";
import { ConfirmationPage } from "../src/features/queue/components/ConfirmationPage";
import { TrackingPage } from "../src/features/queue/components/TrackingPage";
import { salonApi } from "../src/features/salon/api/salon.api";
import { SalonLanding } from "../src/features/salon/components/SalonLanding";
import { servicesApi } from "../src/features/services/api/services.api";
import { ApiError, setCustomerSessionVerified } from "../src/lib/api/client";
import type { TrackingVisit } from "../src/types/api";

vi.mock("../src/features/customer/api/verification.api", () => ({
  verificationApi: { requestOtp: vi.fn(), verifyOtp: vi.fn() },
}));
vi.mock("../src/features/salon/api/salon.api", () => ({
  salonApi: { get: vi.fn(), availability: vi.fn() },
}));
vi.mock("../src/features/services/api/services.api", () => ({ servicesApi: { list: vi.fn() } }));
vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: { myQueue: vi.fn(), track: vi.fn(), join: vi.fn() },
}));
vi.mock("socket.io-client", () => ({
  io: vi.fn(() => ({ on: vi.fn().mockReturnThis(), disconnect: vi.fn() })),
}));

const PHONE = "+919876543210";
const TRACKING_KEY = "thryve:customer-tracking:salon-a";
const JOURNEY_KEY = "thryve:customer-journey:salon-a";
const visit: TrackingVisit = {
  visitId: "visit-new",
  tokenNumber: 9,
  status: "WAITING",
  queuePosition: 3,
  customersAhead: 2,
  joinedAt: "2026-04-15T10:00:00.000Z",
  services: ["Classic Cut"],
  estimatedWait: { minMinutes: 20, maxMinutes: 25, isEstimate: true },
  waitEstimateAvailable: true,
  lastUpdatedAt: "2026-04-15T10:05:00.000Z",
  salon: { name: "Salon A", slug: "salon-a", timezone: "Asia/Kolkata" },
};

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/s/:salonSlug" element={<SalonJourneyLayout />}>
          <Route index element={<SalonLanding />} />
          <Route path="services" element={<p>Service menu</p>} />
          <Route path="details" element={<DetailsPage />} />
          <Route path="confirmation" element={<ConfirmationPage />} />
          <Route path="queue" element={<TrackingPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

async function verify(user: ReturnType<typeof userEvent.setup>, phone?: string) {
  if (phone) await user.type(await screen.findByPlaceholderText("10-digit mobile number"), phone);
  await user.click(await screen.findByRole("button", { name: "Send code" }));
  await user.type(await screen.findByPlaceholderText("6-digit code"), "123456");
  await user.click(screen.getByRole("button", { name: "Verify" }));
}

function saveJourney(extra: Record<string, unknown> = {}) {
  window.sessionStorage.setItem(JOURNEY_KEY, JSON.stringify({
    selectedIds: ["service-1"],
    customerName: "Asha",
    phone: "9876543210",
    joinIdempotencyKey: "original-key",
    ...extra,
  }));
}

const joined = {
  visit: {
    tokenNumber: 9,
    status: "WAITING" as const,
    services: [{ name: "Classic Cut", price: 500, durationMinutes: 30 }],
    serviceTotal: 500,
    estimatedWait: visit.estimatedWait,
    createdAt: visit.joinedAt,
  },
  trackingToken: "t".repeat(43),
  trackingPath: "/api/v1/public/tracking/status",
  idempotentReplay: false,
};

describe("active booking recovery", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.clearAllMocks();
    vi.mocked(verificationApi.requestOtp).mockResolvedValue({ message: "", expiresIn: 300, resendAfter: 60 });
    vi.mocked(verificationApi.verifyOtp).mockResolvedValue({ verified: true, visit: null });
    vi.mocked(queueApi.myQueue).mockReset().mockResolvedValue({ visit: null });
    vi.mocked(queueApi.track).mockReset().mockResolvedValue({ visit });
    vi.mocked(queueApi.join).mockReset().mockResolvedValue(joined);
    vi.mocked(salonApi.get).mockResolvedValue({
      salon: {
        name: "Salon A", slug: "salon-a", timezone: "Asia/Kolkata",
        operatingHours: {}, queueIntakeEnabled: true, barbers: [],
      },
    });
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "OPEN", acceptingEntries: true, waitingCount: 2,
      availableBarbers: 1, activeBarbers: 1, timezone: "Asia/Kolkata",
    });
    vi.mocked(servicesApi.list).mockResolvedValue({
      services: [{
        id: "service-1", name: "Classic Cut", price: 500,
        estimatedDuration: 30, category: "Hair", active: true,
      }],
    });
  });
  afterEach(cleanup);

  it("recovers a booking in a new browser after verification", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValueOnce({ visit: null }).mockResolvedValue({ visit });
    vi.mocked(verificationApi.verifyOtp).mockResolvedValue({ verified: true, visit });
    const user = open("/s/salon-a");
    await verify(user, "9876543210");
    expect(await screen.findByRole("heading", { name: "#3" })).toBeInTheDocument();
    expect(screen.getByText("Waiting", { selector: ".status-indicator" })).toBeInTheDocument();
    expect(screen.getByText(/20–25 min/)).toBeInTheDocument();
    expect(queueApi.join).not.toHaveBeenCalled();
  });

  it("restores a valid session without asking for a code", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit });
    open("/s/salon-a");
    expect(await screen.findByRole("button", { name: "View My Queue" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Verify your mobile" })).not.toBeInTheDocument();
  });

  it("lets a verified customer without an active booking book again directly", async () => {
    setCustomerSessionVerified(true);
    vi.mocked(queueApi.myQueue).mockResolvedValue({
      visit: null,
      lastCompletedVisit: { ...visit, status: "COMPLETED", queuePosition: null },
    });
    const user = open("/s/salon-a");
    const book = await screen.findByRole("button", { name: "Book Your Turn" });
    await waitFor(() => expect(book).toBeEnabled());
    expect(screen.queryByRole("dialog", { name: "Verify your mobile" })).not.toBeInTheDocument();
    await user.click(book);
    expect(await screen.findByText("Service menu")).toBeInTheDocument();
  });

  it("asks again when booking after the prompt was dismissed, then continues", async () => {
    const user = open("/s/salon-a");
    await screen.findByPlaceholderText("10-digit mobile number");
    await user.click(screen.getByRole("button", { name: "Close panel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Book Your Turn" }));
    await verify(user, "9876543210");
    expect(await screen.findByText("Service menu")).toBeInTheDocument();
  });

  it("does not prompt or allow booking while the session check is failing", async () => {
    vi.mocked(queueApi.myQueue).mockRejectedValue(new ApiError("NETWORK_ERROR", "Offline", 0));
    open("/s/salon-a");
    expect(await screen.findByText(/Couldn't verify your saved queue entry/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book Your Turn" })).toBeDisabled();
    expect(screen.queryByRole("dialog", { name: "Verify your mobile" })).not.toBeInTheDocument();
  });

  it("verifies on the details step before submitting a booking", async () => {
    saveJourney();
    const user = open("/s/salon-a/details");
    const submit = await screen.findByRole("button", { name: /Join Queue/ });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    expect(queueApi.join).not.toHaveBeenCalled();
    await verify(user);
    await waitFor(() => expect(queueApi.join).toHaveBeenCalledOnce());
    expect(vi.mocked(queueApi.join).mock.calls[0]?.[1]).toMatchObject({ phone: PHONE });
  });

  it("re-verifies when the number differs from the one verified in this tab", async () => {
    setCustomerSessionVerified(true);
    saveJourney({ verifiedPhone: "+919123456789" });
    const user = open("/s/salon-a/details");
    const submit = await screen.findByRole("button", { name: /Join Queue/ });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    expect(await screen.findByRole("dialog", { name: "Verify your mobile" })).toBeInTheDocument();
    expect(queueApi.join).not.toHaveBeenCalled();
  });

  it.each([
    ["MOBILE_VERIFICATION_REQUIRED", 401],
    ["VERIFIED_PHONE_MISMATCH", 403],
  ])("handles %s and retries the join with the same idempotency key", async (code, status) => {
    saveJourney();
    vi.mocked(queueApi.join).mockRejectedValueOnce(new ApiError(code, "x", status));
    const user = open("/s/salon-a/confirmation");
    await verify(user);
    await waitFor(() => expect(queueApi.join).toHaveBeenCalledTimes(2));
    expect(vi.mocked(queueApi.join).mock.calls.map((call) => call[2])).toEqual(["original-key", "original-key"]);
  });

  it("shows the existing booking when the backend rejects a duplicate", async () => {
    saveJourney();
    vi.mocked(queueApi.join).mockRejectedValue(new ApiError("ACTIVE_VISIT_EXISTS", "x", 409));
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit });
    open("/s/salon-a/confirmation");
    const pass = await screen.findByRole("region", { name: "Existing active booking" });
    expect(pass).toHaveTextContent("#3");
    expect(pass).toHaveTextContent("20–25 mins");
    expect(pass).toHaveTextContent("Waiting");
    expect(queueApi.join).toHaveBeenCalledOnce();
  });

  it("offers recovery from an empty My Queue in an unverified browser", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValueOnce({ visit: null }).mockResolvedValue({ visit });
    const user = open("/s/salon-a/queue");
    await user.click(await screen.findByRole("button", { name: /Booked on another browser/ }));
    await verify(user, "9876543210");
    expect(await screen.findByRole("heading", { name: "#3" })).toBeInTheDocument();
  });

  it("connects realtime with the saved token only when it belongs to the shown visit", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit });
    window.localStorage.setItem(TRACKING_KEY, "current-token");
    open("/s/salon-a/queue");
    await waitFor(() => expect(io).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ auth: { trackingToken: "current-token" } }),
    ));
  });

  it("ignores a token left over from an earlier visit", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit });
    vi.mocked(queueApi.track).mockResolvedValue({ visit: { ...visit, visitId: "visit-old", status: "COMPLETED" } });
    window.localStorage.setItem(TRACKING_KEY, "old-token");
    const user = open("/s/salon-a/queue");
    await user.click(await screen.findByRole("button", { name: "Share Tracking Link" }));
    expect(await screen.findByText(/shareable tracking link is unavailable/)).toBeInTheDocument();
    expect(io).not.toHaveBeenCalled();
  });
});
