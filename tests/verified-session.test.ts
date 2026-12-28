import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SESSION_A = "a".repeat(43);
const SESSION_B = "b".repeat(43);

function respond(data: unknown, session: string) {
  return new Response(JSON.stringify({ success: true, data }), {
    headers: { "X-Customer-Session": session },
  });
}

describe("verified customer session", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");
    vi.stubGlobal("fetch", fetchMock.mockReset());
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("uses the backend OTP contract and stores neither the code nor the number", async () => {
    const { verificationApi } = await import("../src/features/customer/api/verification.api");
    const { isCustomerSessionVerified } = await import("../src/lib/api/client");
    fetchMock.mockResolvedValue(respond({ verified: true, visit: null }, SESSION_A));

    await verificationApi.verifyOtp("salon-a", "+919876543210", "123456");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://localhost:3000/api/v1/public/salons/salon-a/customer/otp/verify");
    expect(JSON.parse(String(init.body))).toEqual({ phone: "+919876543210", code: "123456" });
    expect(init.credentials).toBe("include");
    expect(isCustomerSessionVerified()).toBe(true);
    const stored = JSON.stringify({ ...window.localStorage });
    expect(stored).not.toContain("123456");
    expect(stored).not.toContain("9876543210");
  });

  it("forgets verification when the backend replaces the session", async () => {
    const { apiRequest, isCustomerSessionVerified, setCustomerSessionVerified } =
      await import("../src/lib/api/client");
    fetchMock.mockResolvedValueOnce(respond({ visit: null }, SESSION_A));
    await apiRequest("/public/salons/salon-a/my-queue");
    setCustomerSessionVerified(true);
    fetchMock.mockResolvedValueOnce(respond({ visit: null }, SESSION_A));
    await apiRequest("/public/salons/salon-a/my-queue");
    expect(isCustomerSessionVerified()).toBe(true);
    fetchMock.mockResolvedValueOnce(respond({ visit: null }, SESSION_B));
    await apiRequest("/public/salons/salon-a/my-queue");
    expect(isCustomerSessionVerified()).toBe(false);
  });
});
