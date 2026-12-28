import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { TrackingVisit } from "../src/types/api";
import { queueApi } from "../src/features/queue/api/queue.api";
import { TrackingPage } from "../src/features/queue/components/TrackingPage";

vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: { myQueue: vi.fn(), track: vi.fn() },
}));
vi.mock("socket.io-client", () => ({
  io: vi.fn(() => ({ on: vi.fn().mockReturnThis(), disconnect: vi.fn() })),
}));

const trackedVisit: TrackingVisit = {
  tokenNumber: 7,
  status: "ASSIGNED",
  queuePosition: null,
  customersAhead: 0,
  joinedAt: "2026-04-15T10:00:00.000Z",
  services: ["Signature Cut"],
  estimatedWait: { minMinutes: 5, maxMinutes: 10, isEstimate: true },
  waitEstimateAvailable: true,
  lastUpdatedAt: "2026-04-15T10:05:00.000Z",
  salon: { name: "QR Studio A", slug: "qr-studio-a", timezone: "Asia/Kolkata" },
  assignedBarber: { name: "Alex Barber" },
};

describe("live queue tracking", () => {
  beforeEach(() => {
    vi.mocked(queueApi.track).mockResolvedValue({ visit: trackedVisit });
  });
  afterEach(cleanup);

  it("shows backend tracking details, refreshes, and offers a salon return", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/q/unguessable-token"]}>
        <Routes>
          <Route path="/q/:trackingToken" element={<TrackingPage />} />
          <Route path="/s/:salonSlug" element={<p>Salon home</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("QR Studio A")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /#07/ })).toBeInTheDocument();
    expect(screen.getByText("It's your turn")).toBeInTheDocument();
    expect(screen.getByText("Assigned", { selector: ".status-pill" })).toBeInTheDocument();
    expect(screen.getByText("Alex Barber")).toBeInTheDocument();
    expect(screen.getByText("Signature Cut")).toBeInTheDocument();
    // Queue figures no longer apply once a barber has been assigned.
    expect(screen.queryByText("Estimated wait")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh status" }));
    expect(queueApi.track).toHaveBeenCalledTimes(2);

    expect(screen.queryByRole("button", { name: "Add More Services" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Back to Salon" }));
    expect(await screen.findByText("Salon home")).toBeInTheDocument();
  });

  it("loads My Queue from the customer session and shows an actionable empty state", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit: null });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/s/qr-studio-a/queue"]}>
        <Routes>
          <Route path="/s/:salonSlug/queue" element={<TrackingPage />} />
          <Route path="/s/:salonSlug/services" element={<p>Salon services</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("heading", { name: "No active booking" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Browse services/ }));
    expect(await screen.findByText("Salon services")).toBeInTheDocument();
    expect(queueApi.myQueue).toHaveBeenCalledWith("qr-studio-a");
  });

  it("displays session-retrieved queue details and offers the tracking link", async () => {
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit: trackedVisit });
    window.localStorage.setItem("thryve:customer-tracking:qr-studio-a", "saved-session-tracking-token");
    render(
      <MemoryRouter initialEntries={["/s/qr-studio-a/queue"]}>
        <Routes>
          <Route path="/s/:salonSlug/queue" element={<TrackingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("QR Studio A")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /#07/ })).toBeInTheDocument();
    expect(screen.getByText("It's your turn")).toBeInTheDocument();
    expect(screen.getByText("Signature Cut")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Share Tracking Link/ })).toBeInTheDocument();
  });
});
