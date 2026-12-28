import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { OfflineBanner } from "../src/components/feedback/OfflineBanner";
import { getBookedName, rememberBookedName } from "../src/features/queue/api/booked-name";
import { queueApi } from "../src/features/queue/api/queue.api";
import { TrackingPage } from "../src/features/queue/components/TrackingPage";
import { getVisitHeadline, getVisitState } from "../src/features/queue/visit-status";
import { ApiError } from "../src/lib/api/client";
import { getCustomerMessage } from "../src/lib/api/customer-message";
import { formatWait } from "../src/lib/format";
import type { TrackingVisit } from "../src/types/api";

vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: { myQueue: vi.fn(), track: vi.fn() },
}));
vi.mock("socket.io-client", () => ({
  io: vi.fn(() => ({ on: vi.fn().mockReturnThis(), disconnect: vi.fn() })),
}));

const visit: TrackingVisit = {
  visitId: "internal-visit-id",
  tokenNumber: 8,
  status: "WAITING",
  queuePosition: 3,
  customersAhead: 2,
  joinedAt: new Date().toISOString(),
  services: ["Classic Cut"],
  estimatedWait: { minMinutes: 25, maxMinutes: 25, isEstimate: true },
  waitEstimateAvailable: true,
  lastUpdatedAt: new Date().toISOString(),
  salon: { name: "Salon A", slug: "salon-a", timezone: "Asia/Kolkata" },
};

function openQueue() {
  return render(
    <MemoryRouter initialEntries={["/s/salon-a/queue"]}>
      <Routes>
        <Route path="/s/:salonSlug/queue" element={<TrackingPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(queueApi.myQueue).mockReset().mockResolvedValue({ visit });
  vi.mocked(queueApi.track).mockReset().mockResolvedValue({ visit });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("My Queue at a glance", () => {
  it("shows token, name, position, customers ahead, wait and status, and no internal id", async () => {
    rememberBookedName(visit.tokenNumber, visit.joinedAt, "Rahul Sharma");
    const { container } = openQueue();
    expect(await screen.findByRole("heading", { name: /#08/ })).toBeInTheDocument();
    expect(screen.getByText("Rahul Sharma")).toBeInTheDocument();
    expect(screen.getByText("Position").parentElement).toHaveTextContent("3");
    expect(screen.getByText("Customers ahead").parentElement).toHaveTextContent("2");
    expect(screen.getByText("Estimated wait").parentElement).toHaveTextContent("25 min");
    expect(screen.getByText("Waiting", { selector: ".status-pill" })).toBeInTheDocument();
    expect(container).not.toHaveTextContent("internal-visit-id");
  });

  it("tells a skipped customer what happened although My Queue no longer lists the visit", async () => {
    window.localStorage.setItem("thryve:customer-tracking:salon-a", "saved-token");
    vi.mocked(queueApi.myQueue).mockImplementation(async () => {
      window.localStorage.clear(); // the real call drops tokens the backend won't recover
      return { visit: null };
    });
    vi.mocked(queueApi.track).mockResolvedValue({
      visit: { ...visit, status: "SKIPPED", queuePosition: null },
    });
    openQueue();
    expect(await screen.findByText("You missed your turn")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Book again" })).toBeInTheDocument();
    expect(window.localStorage.getItem("thryve:customer-tracking:salon-a")).toBe("saved-token");
  });

  it("does not bring back a visit skipped on an earlier day", async () => {
    window.localStorage.setItem("thryve:customer-tracking:salon-a", "saved-token");
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit: null });
    vi.mocked(queueApi.track).mockResolvedValue({
      visit: { ...visit, status: "SKIPPED", joinedAt: "2026-01-01T10:00:00.000Z" },
    });
    openQueue();
    expect(await screen.findByRole("heading", { name: "No active booking" })).toBeInTheDocument();
  });

  it("keeps the last known position when an update fails, then refreshes on reconnection", async () => {
    openQueue();
    await screen.findByRole("heading", { name: /#08/ });
    vi.mocked(queueApi.myQueue).mockRejectedValueOnce(new ApiError("NETWORK_ERROR", "fetch failed", 0));
    act(() => screen.getByRole("button", { name: "Refresh status" }).click());
    expect(await screen.findByText(/Showing the last update/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /#08/ })).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(screen.queryByText(/Showing the last update/)).not.toBeInTheDocument());
  });
});

describe("customer-facing copy", () => {
  it("never passes backend text through", () => {
    const raw = new ApiError("INTERNAL_ERROR", "E11000 duplicate key error collection", 500);
    expect(getCustomerMessage(raw, "Please try again.")).toBe("Please try again.");
    expect(getCustomerMessage(new ApiError("NETWORK_ERROR", "Failed to fetch", 0), "x")).toMatch(/Unable to connect/);
    expect(getCustomerMessage(new Error("TypeError: undefined"), "Please try again.")).toBe("Please try again.");
  });

  it("does not make up a wait the backend did not estimate", () => {
    expect(formatWait({ ...visit, waitEstimateAvailable: false })).toBeNull();
  });

  it.each([
    ["WAITING", 2, "waiting", "You're in the queue"],
    ["WAITING", 1, "next", "Almost your turn"],
    ["WAITING", 0, "next", "You're next"],
    ["ASSIGNED", 1, "assigned", "It's your turn"],
    ["IN_PROGRESS", 0, "service", "Your service is underway"],
    ["COMPLETED", 0, "completed", "All done"],
    ["SKIPPED", 0, "skipped", "You missed your turn"],
  ] as const)("describes %s with %s ahead", (status, customersAhead, state, headline) => {
    expect(getVisitState({ status, customersAhead })).toBe(state);
    expect(getVisitHeadline({ status, customersAhead })).toBe(headline);
  });
});

it("matches a remembered name to its own booking only", () => {
  rememberBookedName(8, visit.joinedAt, "Rahul Sharma");
  expect(getBookedName(8, visit.joinedAt)).toBe("Rahul Sharma");
  expect(getBookedName(8, "2026-01-01T10:00:00.000Z")).toBeFalsy();
});

it("announces when the device goes offline", async () => {
  render(<OfflineBanner />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  expect(await screen.findByRole("status")).toHaveTextContent("You're offline");
});
