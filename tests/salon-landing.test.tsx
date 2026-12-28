import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "../src/lib/api/client";
import { SalonLanding } from "../src/features/salon/components/SalonLanding";
import { salonApi } from "../src/features/salon/api/salon.api";
import { servicesApi } from "../src/features/services/api/services.api";
import { queueApi } from "../src/features/queue/api/queue.api";

vi.mock("../src/features/salon/api/salon.api", () => ({
  salonApi: { get: vi.fn(), availability: vi.fn() },
}));
vi.mock("../src/features/services/api/services.api", () => ({
  servicesApi: { list: vi.fn() },
}));
vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: { myQueue: vi.fn(), track: vi.fn() },
}));

describe("salon landing availability", () => {
  beforeEach(() => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit: null });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.localStorage.clear();
    vi.mocked(queueApi.myQueue).mockReset();
    vi.mocked(queueApi.track).mockReset();
  });

  it("distinguishes an inactive salon from an invalid QR link", async () => {
    vi.mocked(salonApi.get).mockRejectedValue(new ApiError("SALON_NOT_FOUND", "Salon not found", 404));
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "INACTIVE",
      acceptingEntries: false,
      waitingCount: 0,
      availableBarbers: 0,
      activeBarbers: 0,
      timezone: "Asia/Kolkata",
    });
    vi.mocked(servicesApi.list).mockRejectedValue(new ApiError("SALON_NOT_FOUND", "Salon not found", 404));

    render(
      <MemoryRouter initialEntries={["/s/inactive-salon"]}>
        <Routes>
          <Route path="/s/:salonSlug" element={<SalonLanding />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "Salon inactive" })).toBeInTheDocument();
    expect(screen.getByText("This salon is inactive and cannot accept queue entries.")).toBeInTheDocument();
  });

  it("shows active barber counts with each barber's status", async () => {
    vi.mocked(salonApi.get).mockResolvedValue({
      salon: {
        name: "Test Salon",
        slug: "test-salon",
        timezone: "Asia/Kolkata",
        operatingHours: {},
        queueIntakeEnabled: true,
        galleryImages: [
          "https://example.com/photo-1.jpg",
          "https://example.com/photo-2.jpg",
        ],
        barbers: [
          { id: "barber-1", name: "Asha", availability: "AVAILABLE" },
          { id: "barber-2", name: "Dev", availability: "OFFLINE" },
        ],
      },
    });
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "OPEN",
      acceptingEntries: true,
      waitingCount: 0,
      totalBarbers: 2,
      availableBarbers: 1,
      activeBarbers: 1,
      timezone: "Asia/Kolkata",
    });
    vi.mocked(servicesApi.list).mockResolvedValue({ services: [] });

    render(
      <MemoryRouter initialEntries={["/s/test-salon"]}>
        <Routes>
          <Route path="/s/:salonSlug" element={<SalonLanding />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("1 ready now")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Current salon status" })).toHaveTextContent("1");
    expect(screen.getByRole("region", { name: "Barber availability" })).toHaveTextContent("Asha");
    expect(screen.getByRole("region", { name: "Barber availability" })).toHaveTextContent("Available");
    expect(screen.getByRole("region", { name: "Barber availability" })).toHaveTextContent("Dev");
    expect(screen.getByRole("region", { name: "Barber availability" })).toHaveTextContent("Offline");
  });

  it("refreshes barber status periodically without a page reload", async () => {
    vi.useFakeTimers();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const barbers = [
      { id: "barber-1", name: "Harkirat", availability: "OFFLINE" as const },
      { id: "barber-2", name: "RajSingh Solanki", availability: "OFFLINE" as const },
    ];
    vi.mocked(salonApi.get).mockResolvedValue({
      salon: {
        name: "Test Salon",
        slug: "test-salon",
        timezone: "Asia/Kolkata",
        operatingHours: {},
        queueIntakeEnabled: true,
        galleryImages: ["https://example.com/photo-1.jpg"],
        barbers,
      },
    });
    vi.mocked(salonApi.availability)
      .mockResolvedValueOnce({
        status: "NO_ACTIVE_BARBER",
        acceptingEntries: false,
        waitingCount: 0,
        totalBarbers: 2,
        availableBarbers: 0,
        activeBarbers: 0,
        barbers,
        timezone: "Asia/Kolkata",
      })
      .mockResolvedValueOnce({
        status: "OPEN",
        acceptingEntries: true,
        waitingCount: 0,
        totalBarbers: 2,
        availableBarbers: 1,
        activeBarbers: 1,
        barbers: [
          { ...barbers[0], availability: "AVAILABLE" },
          barbers[1],
        ],
        timezone: "Asia/Kolkata",
      })
      .mockResolvedValueOnce({
        status: "OPEN",
        acceptingEntries: true,
        waitingCount: 0,
        totalBarbers: 2,
        availableBarbers: 2,
        activeBarbers: 2,
        barbers: [
          { ...barbers[0], availability: "AVAILABLE" },
          { ...barbers[1], availability: "AVAILABLE" },
        ],
        timezone: "Asia/Kolkata",
      })
      .mockResolvedValue({
        status: "OPEN",
        acceptingEntries: true,
        waitingCount: 0,
        totalBarbers: 2,
        availableBarbers: 1,
        activeBarbers: 1,
        barbers: [
          barbers[0],
          { ...barbers[1], availability: "AVAILABLE" },
        ],
        timezone: "Asia/Kolkata",
      });
    vi.mocked(servicesApi.list).mockResolvedValue({ services: [] });

    render(
      <MemoryRouter initialEntries={["/s/test-salon"]}>
        <Routes>
          <Route path="/s/:salonSlug" element={<SalonLanding />} />
        </Routes>
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText("Harkirat")).toBeInTheDocument();
    expect(screen.getByText("RajSingh Solanki")).toBeInTheDocument();
    expect(screen.getByText("No barber available")).toBeInTheDocument();
    expect(screen.getAllByText("Offline")).toHaveLength(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText("1 ready now")).toBeInTheDocument();
    expect(screen.getAllByText("Available")).toHaveLength(1);
    expect(screen.getAllByText("Offline")).toHaveLength(1);
    expect(screen.getByText("Taking walk-ins")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText("2 ready now")).toBeInTheDocument();
    expect(screen.getAllByText("Available")).toHaveLength(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(screen.getByText("1 ready now")).toBeInTheDocument();
    expect(screen.getByText("Harkirat").closest("article")).toHaveTextContent("Offline");
    expect(screen.getByText("RajSingh Solanki").closest("article")).toHaveTextContent("Available");
  });

  it("retrieves the active visit from the customer session and replaces booking with My Queue", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({
      visit: {
        tokenNumber: 12,
        status: "WAITING",
        queuePosition: 2,
        customersAhead: 1,
        joinedAt: "2026-04-15T10:00:00.000Z",
        services: ["Classic Cut"],
        estimatedWait: { minMinutes: 10, maxMinutes: 15, isEstimate: true },
        waitEstimateAvailable: true,
        lastUpdatedAt: "2026-04-15T10:05:00.000Z",
        salon: { name: "Test Salon", slug: "test-salon", timezone: "Asia/Kolkata" },
      },
    });
    vi.mocked(salonApi.get).mockResolvedValue({
      salon: {
        name: "Test Salon",
        slug: "test-salon",
        timezone: "Asia/Kolkata",
        operatingHours: {},
        queueIntakeEnabled: true,
        barbers: [],
      },
    });
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "OPEN",
      acceptingEntries: true,
      waitingCount: 1,
      availableBarbers: 1,
      activeBarbers: 1,
      timezone: "Asia/Kolkata",
    });
    vi.mocked(servicesApi.list).mockResolvedValue({
      services: [{
        id: "service-1",
        name: "Classic Cut",
        price: 500,
        estimatedDuration: 30,
        category: "Hair",
        active: true,
      }],
    });

    render(
      <MemoryRouter initialEntries={["/s/test-salon"]}>
        <Routes>
          <Route path="/s/:salonSlug" element={<SalonLanding />} />
          <Route path="/s/:salonSlug/queue" element={<p>Restored queue route</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("You're already in the queue")).toBeInTheDocument();
    expect(screen.getByText("Position #2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My Queue · #2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "View My Queue" })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "View My Queue" }));
    expect(await screen.findByText("Restored queue route")).toBeInTheDocument();
    expect(queueApi.myQueue).toHaveBeenCalledWith("test-salon");
  });

  it("keeps My Queue available when the customer has no active visit", async () => {
    vi.mocked(salonApi.get).mockResolvedValue({
      salon: {
        name: "Test Salon",
        slug: "test-salon",
        timezone: "Asia/Kolkata",
        operatingHours: {},
        queueIntakeEnabled: true,
        barbers: [],
      },
    });
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "OPEN",
      acceptingEntries: true,
      waitingCount: 0,
      availableBarbers: 1,
      activeBarbers: 1,
      timezone: "Asia/Kolkata",
    });
    vi.mocked(servicesApi.list).mockResolvedValue({ services: [] });

    render(
      <MemoryRouter initialEntries={["/s/test-salon"]}>
        <Routes>
          <Route path="/s/:salonSlug" element={<SalonLanding />} />
          <Route path="/s/:salonSlug/queue" element={<p>Customer queue page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole("heading", { name: "Test Salon" });
    await userEvent.setup().click(screen.getByRole("button", { name: "My Queue" }));
    expect(await screen.findByText("Customer queue page")).toBeInTheDocument();
  });
});
