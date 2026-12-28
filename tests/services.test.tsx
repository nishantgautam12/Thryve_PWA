import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { JourneyProvider } from "../src/app/providers/JourneyProvider";
import { ServicesPage } from "../src/features/services/components/ServicesPage";
import { servicesApi } from "../src/features/services/api/services.api";

vi.mock("../src/features/services/api/services.api", () => ({
  servicesApi: { list: vi.fn() },
}));

const serviceFixtures = [
  { id: "64f000000000000000000001", name: "Classic Cut", price: 100, estimatedDuration: 30, category: "Hair", active: true },
  { id: "64f000000000000000000002", name: "Beard Tidy", price: 150, estimatedDuration: 20, category: "Beard", active: true },
];

describe("customer service selection", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.mocked(servicesApi.list).mockResolvedValue({ services: serviceFixtures });
  });
  afterEach(cleanup);

  it("filters services and totals multiple backend IDs before continuing", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/s/salon-a/services"]}>
        <Routes>
          <Route
            path="/s/:salonSlug/services"
            element={
              <JourneyProvider salonKey="salon-a">
                <ServicesPage />
              </JourneyProvider>
            }
          />
          <Route path="/s/:salonSlug/details" element={<p>Customer details</p>} />
        </Routes>
      </MemoryRouter>,
    );

    const cut = await screen.findByRole("button", { name: /Classic Cut/ });
    const beard = screen.getByRole("button", { name: /Beard Tidy/ });
    await user.click(cut);
    await user.click(beard);
    expect(screen.getByText("2 Services Selected")).toBeInTheDocument();
    expect(screen.getByText("₹250")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hair" }));
    expect(screen.getByRole("button", { name: /Classic Cut/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: /Beard Tidy/ })).not.toBeInTheDocument());
    expect(screen.getByText("2 Services Selected")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Continue/ }));
    await waitFor(() => expect(screen.getByText("Customer details")).toBeInTheDocument());
  });

  it("prevents selecting more services than the public queue API accepts", async () => {
    const user = userEvent.setup();
    const manyServices = Array.from({ length: 11 }, (_, index) => ({
      ...serviceFixtures[0],
      id: String(index + 1).padStart(24, "0"),
      name: `Hair Service ${index + 1}`,
    }));
    vi.mocked(servicesApi.list).mockResolvedValue({ services: manyServices });
    render(
      <MemoryRouter initialEntries={["/s/salon-a/services"]}>
        <Routes>
          <Route
            path="/s/:salonSlug/services"
            element={
              <JourneyProvider salonKey="salon-a">
                <ServicesPage />
              </JourneyProvider>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    for (let index = 1; index <= 10; index += 1) {
      await user.click(await screen.findByRole("button", { name: new RegExp(`Hair Service ${index}\\b`) }));
    }
    await user.click(screen.getByRole("button", { name: /Hair Service 11\b/ }));
    expect(screen.getByText("10 Services Selected")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("You can select up to 10 services for one visit.");
  });
});
