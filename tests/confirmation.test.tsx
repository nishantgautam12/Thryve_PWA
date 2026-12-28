import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { JourneyProvider } from "../src/app/providers/JourneyProvider";
import { queueApi } from "../src/features/queue/api/queue.api";
import { ConfirmationPage } from "../src/features/queue/components/ConfirmationPage";
import { ApiError } from "../src/lib/api/client";

vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: { join: vi.fn(), myQueue: vi.fn(), track: vi.fn() },
}));

describe("queue confirmation", () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.mocked(queueApi.join).mockReset();
    vi.mocked(queueApi.myQueue).mockReset();
    vi.mocked(queueApi.track).mockReset();
  });

  it("persists the returned tracking token and shares the customer tracking URL", async () => {
    const trackingToken = "a".repeat(43);
    window.sessionStorage.setItem("thryve:customer-journey:test-salon", JSON.stringify({
      selectedIds: [],
      customerName: "",
      phone: "",
      notes: "",
      joinIdempotencyKey: "test-idempotency-key",
      confirmation: {
        visit: {
          tokenNumber: 17,
          services: [{ name: "Classic Cut", price: 500, durationMinutes: 30 }],
          estimatedWait: { minMinutes: 8, maxMinutes: 12, isEstimate: true },
          createdAt: "2026-04-15T10:00:00.000Z",
        },
        trackingToken,
        trackingPath: "/api/v1/public/tracking/status",
        idempotentReplay: false,
      },
    }));
    vi.mocked(queueApi.track).mockResolvedValue({
      visit: {
        tokenNumber: 17,
        status: "WAITING",
        queuePosition: 2,
        customersAhead: 1,
        joinedAt: "2026-04-15T10:00:00.000Z",
        services: ["Classic Cut"],
        estimatedWait: { minMinutes: 8, maxMinutes: 12, isEstimate: true },
        waitEstimateAvailable: true,
        lastUpdatedAt: "2026-04-15T10:01:00.000Z",
        salon: { name: "Test Salon", slug: "test-salon", timezone: "Asia/Kolkata" },
      },
    });
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });

    render(
      <MemoryRouter initialEntries={["/s/test-salon/confirmation"]}>
        <JourneyProvider salonKey="test-salon">
          <Routes>
            <Route path="/s/:salonSlug/confirmation" element={<ConfirmationPage />} />
            <Route path="/q/:trackingToken" element={<p>My queue tracking page</p>} />
          </Routes>
        </JourneyProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Position")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Your queue pass" })).toHaveTextContent("#17");
    expect(screen.getByText("Position").parentElement).toHaveTextContent("2");
    expect(window.localStorage.getItem("thryve:customer-tracking:test-salon")).toBe(trackingToken);
    await userEvent.setup().click(screen.getByRole("button", { name: /Share Tracking Link/ }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({
      url: expect.stringContaining(`/q/${trackingToken}`),
    }));
    await userEvent.setup().click(screen.getByRole("button", { name: /View My Queue/ }));
    expect(await screen.findByText("My queue tracking page")).toBeInTheDocument();
  });

  it("shows the recovered active visit before opening My Queue", async () => {
    window.sessionStorage.setItem("thryve:customer-journey:test-salon", JSON.stringify({
      selectedIds: ["service-id"],
      customerName: "A customer",
      phone: "9876543210",
      notes: "",
      whatsappConsent: true,
      joinIdempotencyKey: "active-conflict-key",
      confirmation: null,
    }));
    vi.mocked(queueApi.join).mockRejectedValue(new ApiError("ACTIVE_VISIT_EXISTS", "Active visit exists", 409, {
      salonSlug: "test-salon",
      lookupPath: "/public/salons/test-salon/my-queue",
    }));
    vi.mocked(queueApi.myQueue).mockResolvedValue({
      visit: {
        tokenNumber: 23,
        status: "WAITING",
        queuePosition: 3,
        customersAhead: 2,
        joinedAt: "2026-04-15T10:00:00.000Z",
        services: ["Classic Cut"],
        estimatedWait: { minMinutes: 20, maxMinutes: 25, isEstimate: true },
        waitEstimateAvailable: true,
        lastUpdatedAt: "2026-04-15T10:05:00.000Z",
        salon: { name: "Test Salon", slug: "test-salon", timezone: "Asia/Kolkata" },
      },
    });

    render(
      <MemoryRouter initialEntries={["/s/test-salon/confirmation"]}>
        <JourneyProvider salonKey="test-salon">
          <Routes>
            <Route path="/s/:salonSlug/confirmation" element={<ConfirmationPage />} />
            <Route path="/s/:salonSlug/queue" element={<p>Existing My Queue</p>} />
            <Route path="/s/:salonSlug" element={<p>Salon home</p>} />
          </Routes>
        </JourneyProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "You're already in the queue" })).toBeInTheDocument();
    expect(await screen.findByText("Test Salon")).toBeInTheDocument();
    expect(screen.getByText("#23")).toBeInTheDocument();
    expect(screen.getByText("Position").parentElement).toHaveTextContent("3");
    expect(screen.getByText("Customers ahead").parentElement).toHaveTextContent("2");
    expect(queueApi.myQueue).toHaveBeenCalledWith("test-salon");
    expect(queueApi.join).toHaveBeenCalledWith("test-salon", expect.objectContaining({
      notificationConsent: { webPush: false, whatsapp: true, sms: false },
    }), "active-conflict-key");
    await userEvent.setup().click(screen.getByRole("button", { name: /View My Queue/ }));
    expect(await screen.findByText("Existing My Queue")).toBeInTheDocument();
  });

  it("returns to the salon from the active-visit screen", async () => {
    window.sessionStorage.setItem("thryve:customer-journey:test-salon", JSON.stringify({
      selectedIds: ["service-id"],
      customerName: "A customer",
      phone: "9876543210",
      notes: "",
      joinIdempotencyKey: "active-conflict-key",
      confirmation: null,
    }));
    vi.mocked(queueApi.join).mockRejectedValue(new ApiError("ACTIVE_QUEUE_VISIT", "Active visit exists", 409));
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit: null });

    render(
      <MemoryRouter initialEntries={["/s/test-salon/confirmation"]}>
        <JourneyProvider salonKey="test-salon">
          <Routes>
            <Route path="/s/:salonSlug/confirmation" element={<ConfirmationPage />} />
            <Route path="/s/:salonSlug" element={<p>Salon home</p>} />
          </Routes>
        </JourneyProvider>
      </MemoryRouter>,
    );

    await userEvent.setup().click(await screen.findByRole("button", { name: "Back to Salon" }));
    expect(await screen.findByText("Salon home")).toBeInTheDocument();
  });
});
