import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JourneyProvider, useJourney } from "../src/app/providers/JourneyProvider";
import { SalonJourneyLayout } from "../src/app/router/AppRouter";

function SelectionHarness() {
  const journey = useJourney();
  return (
    <div>
      <button type="button" onClick={() => journey.setSelectedIds(["service-a", "service-b"])}>Select</button>
      <button type="button" onClick={() => journey.setSelectedIds([])}>Clear</button>
      <output>{journey.selectedIds.join(",")}</output>
    </div>
  );
}

function SalonSwitchHarness() {
  const journey = useJourney();
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => {
        journey.setSelectedIds(["salon-a-service"]);
        journey.setCustomerDetails({ customerName: "Customer A", phone: "+919800000001", notes: "" });
      }}>Select for salon</button>
      <button type="button" onClick={() => navigate("/s/salon-b")}>Open another salon</button>
      <output>{journey.selectedIds.join(",")}|{journey.customerName}|{journey.phone}</output>
    </div>
  );
}

function PersistHarness() {
  const journey = useJourney();
  return (
    <div>
      <button type="button" onClick={() => {
        journey.setSelectedIds(["service-a"]);
        journey.setCustomerDetails({ customerName: "Customer A", phone: "+919800000001", notes: "Short sides" });
      }}>Save progress</button>
      <output>{journey.selectedIds.join(",")}|{journey.customerName}|{journey.phone}|{journey.notes}</output>
    </div>
  );
}

describe("journey state", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(cleanup);

  it("preserves multiple selected service IDs", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <JourneyProvider><SelectionHarness /></JourneyProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Select" }));
    expect(screen.getByRole("status")).toHaveTextContent("service-a,service-b");
  });

  it("clears customer selections when a different salon QR route is opened", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter initialEntries={["/s/salon-a"]}>
        <Routes>
          <Route path="/s/:salonSlug" element={<SalonJourneyLayout />}>
            <Route index element={<SalonSwitchHarness />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Select for salon" }));
    expect(within(container).getByRole("status")).toHaveTextContent("salon-a-service|Customer A|+919800000001");
    await user.click(screen.getByRole("button", { name: "Open another salon" }));
    expect(within(container).getByRole("status")).toHaveTextContent("||");
  });

  it("restores selection and customer details for the same salon after refresh", async () => {
    const user = userEvent.setup();
    const firstRender = render(
      <MemoryRouter>
        <JourneyProvider salonKey="salon-a">
          <PersistHarness />
        </JourneyProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Save progress" }));
    await waitFor(() => expect(sessionStorage.getItem("thryve:customer-journey:salon-a")).toContain("Short sides"));
    firstRender.unmount();

    const restoredRender = render(
      <MemoryRouter>
        <JourneyProvider salonKey="salon-a">
          <PersistHarness />
        </JourneyProvider>
      </MemoryRouter>,
    );
    expect(within(restoredRender.container).getByRole("status")).toHaveTextContent("service-a|Customer A|+919800000001|Short sides");
  });
});
