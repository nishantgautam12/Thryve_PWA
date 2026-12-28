import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileLookup } from "../src/features/customer/components/MobileLookup";

const fetchMock = vi.fn();
vi.mock("../src/lib/api/client", async (importOriginal) => {
  vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
  return importOriginal();
});

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

describe("mobile lookup", () => {
  const onResult = vi.fn();
  const submit = (phone: string) => {
    fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: phone } });
    fireEvent.submit(screen.getByRole("form", { name: "Find your booking" }));
  };
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock.mockReset());
    onResult.mockReset();
    render(<MobileLookup salonSlug="salon-a" onResult={onResult} />);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("sends only the normalized number", async () => {
    fetchMock.mockResolvedValue(respond({ success: true, data: { visit: null } }));
    submit("098765 43210");
    await waitFor(() => expect(onResult).toHaveBeenCalledWith({ phone: "+919876543210", visit: null }));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:3000/api/v1/public/salons/salon-a/active-booking");
    expect(JSON.parse(String(init.body))).toEqual({ phone: "+919876543210" });
  });

  it("keeps the returned tracking token on this device without passing it on", async () => {
    const visit = { status: "WAITING", tokenNumber: 4 };
    fetchMock.mockResolvedValue(respond({ success: true, data: { visit, trackingToken: "tok", trackingPath: "/x" } }));
    submit("9876543210");
    await waitFor(() => expect(onResult).toHaveBeenCalledWith({ phone: "+919876543210", visit }));
    expect(window.localStorage.getItem("thryve:customer-tracking:salon-a")).toBe("tok");
  });

  it("does not treat a finished visit as active", async () => {
    fetchMock.mockResolvedValue(respond({ success: true, data: { visit: { status: "COMPLETED" } } }));
    submit("9876543210");
    await waitFor(() => expect(onResult).toHaveBeenCalledWith({ phone: "+919876543210", visit: null }));
  });

  it("rejects an invalid number without calling the backend", () => {
    submit("12345");
    expect(screen.getByRole("alert")).toHaveTextContent("valid 10-digit");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends one request while loading", () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    submit("9876543210");
    fireEvent.submit(screen.getByRole("form", { name: "Find your booking" }));
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
  });

  it.each([
    [429, "RATE_LIMITED", "Too many attempts"],
    [503, "UNAVAILABLE", "temporarily unavailable"],
    [404, "ROUTE_NOT_FOUND", "temporarily unavailable"],
    [400, "INVALID_PHONE_NUMBER", "valid 10-digit"],
  ])("explains HTTP %s and allows a retry", async (status, code, text) => {
    fetchMock.mockResolvedValueOnce(respond({ success: false, error: { code, message: "x" } }, status));
    fetchMock.mockResolvedValueOnce(respond({ success: true, data: { visit: null } }));
    submit("9876543210");
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    submit("9876543210");
    await waitFor(() => expect(onResult).toHaveBeenCalledOnce());
  });

  it("explains a network failure", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    submit("9876543210");
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to connect");
  });
});
