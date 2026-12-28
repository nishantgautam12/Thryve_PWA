import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { JourneyProvider, useJourney } from "../src/app/providers/JourneyProvider";
import { DetailsPage } from "../src/features/customer/components/DetailsPage";
import { servicesApi } from "../src/features/services/api/services.api";
import { salonApi } from "../src/features/salon/api/salon.api";
import { setCustomerSessionVerified } from "../src/lib/api/client";
import { queueApi } from "../src/features/queue/api/queue.api";

vi.mock("../src/features/services/api/services.api", () => ({
  servicesApi: { list: vi.fn() },
}));
vi.mock("../src/features/salon/api/salon.api", () => ({
  salonApi: { availability: vi.fn() },
}));
vi.mock("../src/features/queue/api/queue.api", () => ({
  queueApi: { myQueue: vi.fn() },
}));

const service = {
  id: "64f000000000000000000001",
  name: "Classic Cut",
  price: 100,
  estimatedDuration: 30,
  category: "Hair",
  active: true,
};

function DetailsSetup() {
  const journey = useJourney();
  return (
    <>
      <button type="button" onClick={() => journey.setSelectedIds([service.id])}>Select test service</button>
      <DetailsPage />
    </>
  );
}

describe("customer details", () => {
  beforeEach(() => {
    sessionStorage.clear();
    setCustomerSessionVerified(true);
    vi.mocked(servicesApi.list).mockResolvedValue({ services: [service] });
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "OPEN",
      acceptingEntries: true,
      waitingCount: 0,
      availableBarbers: 1,
      activeBarbers: 1,
      timezone: "Asia/Kolkata",
    });
    vi.mocked(queueApi.myQueue).mockResolvedValue({ visit: null });
  });
  afterEach(cleanup);

  it("shows field errors for invalid details and advances only with valid values", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/s/salon-a/details"]}>
        <Routes>
          <Route
            path="/s/:salonSlug/details"
            element={
              <JourneyProvider salonKey="salon-a">
                <DetailsSetup />
              </JourneyProvider>
            }
          />
          <Route path="/s/:salonSlug/confirmation" element={<p>Ready to submit</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Select test service" }));
    const joinButton = await screen.findByRole("button", { name: /Join Queue/ });
    await waitFor(() => expect(joinButton).toBeEnabled());

    await user.type(screen.getByPlaceholderText("Enter your name"), "   ");
    await user.type(screen.getByPlaceholderText("+91 98200 00000"), "123");
    await user.click(joinButton);
    expect(await screen.findByText("Enter your full name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid 10-digit Indian mobile number.")).toBeInTheDocument();
    expect(screen.queryByText("Ready to submit")).not.toBeInTheDocument();

    await user.clear(screen.getByPlaceholderText("Enter your name"));
    await user.type(screen.getByPlaceholderText("Enter your name"), "Customer Test");
    await user.clear(screen.getByPlaceholderText("+91 98200 00000"));
    await user.type(screen.getByPlaceholderText("+91 98200 00000"), "+919876543210");
    await user.click(joinButton);
    expect(await screen.findByText("Ready to submit")).toBeInTheDocument();
  });

  it("explains a manual pause and keeps queue submission disabled", async () => {
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "PAUSED",
      acceptingEntries: false,
      waitingCount: 0,
      availableBarbers: 1,
      activeBarbers: 1,
      timezone: "Asia/Kolkata",
    });
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/s/salon-a/details"]}>
        <Routes>
          <Route
            path="/s/:salonSlug/details"
            element={
              <JourneyProvider salonKey="salon-a">
                <DetailsSetup />
              </JourneyProvider>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Select test service" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Queue temporarily paused.");
    expect(screen.getByRole("button", { name: /Queue paused/ })).toBeDisabled();
  });

  it("shows a real next opening time when a configured schedule is closed", async () => {
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "CLOSED",
      acceptingEntries: false,
      waitingCount: 0,
      availableBarbers: 1,
      activeBarbers: 1,
      timezone: "Asia/Kolkata",
      nextOpeningAt: "2026-08-03T11:30:00.000Z",
    });
    render(
      <MemoryRouter initialEntries={["/s/salon-a/details"]}>
        <Routes>
          <Route
            path="/s/:salonSlug/details"
            element={
              <JourneyProvider salonKey="salon-a">
                <DetailsSetup />
              </JourneyProvider>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("status")).toHaveTextContent("Next opening:");
    expect(screen.getByRole("button", { name: /Queue closed/ })).toBeDisabled();
  });

  it("explains when no barber is eligible to accept a queue entry", async () => {
    vi.mocked(salonApi.availability).mockResolvedValue({
      status: "NO_ACTIVE_BARBER",
      acceptingEntries: false,
      waitingCount: 0,
      availableBarbers: 0,
      activeBarbers: 0,
      timezone: "Asia/Kolkata",
    });
    render(
      <MemoryRouter initialEntries={["/s/salon-a/details"]}>
        <Routes>
          <Route
            path="/s/:salonSlug/details"
            element={
              <JourneyProvider salonKey="salon-a">
                <DetailsSetup />
              </JourneyProvider>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("status")).toHaveTextContent("No barber is currently available");
    expect(screen.getByRole("button", { name: /No barber available/ })).toBeDisabled();
  });
});
