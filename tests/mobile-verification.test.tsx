import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileVerification } from "../src/features/customer/components/MobileVerification";
import { verificationApi } from "../src/features/customer/api/verification.api";
import { ApiError } from "../src/lib/api/client";

vi.mock("../src/features/customer/api/verification.api", () => ({
  verificationApi: { requestOtp: vi.fn(), verifyOtp: vi.fn() },
}));

const PHONE = "+919876543210";
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const button = (name: string | RegExp) => screen.getByRole("button", { name });

async function sendCode(phone = "98765 43210") {
  fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: phone } });
  fireEvent.click(button("Send code"));
  await flush();
}
async function enterCode(code: string) {
  fireEvent.change(screen.getByLabelText(/Code for/), { target: { value: code } });
  fireEvent.click(button("Verify"));
  await flush();
}

describe("mobile verification", () => {
  const onVerified = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    onVerified.mockReset();
    vi.mocked(verificationApi.requestOtp).mockReset()
      .mockResolvedValue({ message: "sent", expiresIn: 300, resendAfter: 60 });
    vi.mocked(verificationApi.verifyOtp).mockReset().mockResolvedValue({ verified: true, visit: null });
    render(<MobileVerification salonSlug="salon-a" onVerified={onVerified} />);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("verifies a normalized number without ever storing the code", async () => {
    await sendCode();
    expect(verificationApi.requestOtp).toHaveBeenCalledWith("salon-a", PHONE);
    await enterCode("123456");
    expect(verificationApi.verifyOtp).toHaveBeenCalledWith("salon-a", PHONE, "123456");
    expect(onVerified).toHaveBeenCalledWith({ phone: PHONE, visit: null });
    expect(JSON.stringify({ ...window.localStorage, ...window.sessionStorage })).not.toContain("123456");
  });

  it("rejects an invalid number without calling the backend", async () => {
    await sendCode("12345");
    expect(screen.getByRole("alert")).toHaveTextContent("valid 10-digit");
    expect(verificationApi.requestOtp).not.toHaveBeenCalled();
  });

  it("sends one request while loading, even when submitted repeatedly", async () => {
    vi.mocked(verificationApi.requestOtp).mockReturnValue(new Promise(() => undefined));
    fireEvent.change(screen.getByLabelText("Mobile Number"), { target: { value: "9876543210" } });
    const form = screen.getByRole("form", { name: "Mobile verification" });
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(verificationApi.requestOtp).toHaveBeenCalledOnce();
    expect(button("Sending code…")).toBeDisabled();
  });

  it("lets the customer retry after a wrong code", async () => {
    vi.mocked(verificationApi.verifyOtp).mockRejectedValueOnce(new ApiError("INVALID_OTP", "x", 400));
    await sendCode();
    await enterCode("000000");
    expect(screen.getByRole("alert")).toHaveTextContent("isn't right");
    await enterCode("123456");
    expect(onVerified).toHaveBeenCalledOnce();
  });

  it("enforces the resend cooldown, then issues a new code", async () => {
    await sendCode();
    expect(button("Resend code in 60s")).toBeDisabled();
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    fireEvent.click(button("Resend code"));
    await flush();
    expect(verificationApi.requestOtp).toHaveBeenCalledTimes(2);
    expect(button("Resend code in 60s")).toBeDisabled();
  });

  it("blocks an expired code and recovers with a new one", async () => {
    await sendCode();
    await act(async () => { await vi.advanceTimersByTimeAsync(300_000); });
    expect(screen.getByRole("alert")).toHaveTextContent("expired");
    expect(screen.getByLabelText(/Code for/)).toBeDisabled();
    fireEvent.click(button("Resend code"));
    await flush();
    expect(screen.getByLabelText(/Code for/)).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    ["OTP_EXPIRED", 400, "expired"],
    ["OTP_ATTEMPTS_EXCEEDED", 429, "Too many incorrect attempts"],
  ])("requires a new code after %s", async (code, status, text) => {
    vi.mocked(verificationApi.verifyOtp).mockRejectedValueOnce(new ApiError(code, "x", status));
    await sendCode();
    await enterCode("111111");
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByLabelText(/Code for/)).toBeDisabled();
  });

  it("accepts a code requested moments ago from another browser", async () => {
    vi.mocked(verificationApi.requestOtp).mockRejectedValueOnce(new ApiError("OTP_RESEND_COOLDOWN", "x", 429));
    await sendCode();
    expect(screen.getByRole("status")).toHaveTextContent("moments ago");
    await enterCode("123456");
    expect(onVerified).toHaveBeenCalledOnce();
  });

  it.each([
    ["OTP_DELIVERY_UNAVAILABLE", 503, "temporarily unavailable"],
    ["OTP_DELIVERY_FAILED", 502, "couldn't deliver"],
    ["OTP_RATE_LIMITED", 429, "Too many code requests"],
    ["NETWORK_ERROR", 0, "Unable to connect"],
  ])("explains %s and stays on the number step", async (code, status, text) => {
    vi.mocked(verificationApi.requestOtp).mockRejectedValueOnce(
      new ApiError(code, "Unable to connect to the server.", status),
    );
    await sendCode();
    expect(screen.getByRole("alert")).toHaveTextContent(text);
    expect(screen.getByLabelText("Mobile Number")).toBeInTheDocument();
  });

  it("keeps the typed code after a network failure so it can be retried", async () => {
    vi.mocked(verificationApi.verifyOtp).mockRejectedValueOnce(new ApiError("NETWORK_ERROR", "Offline.", 0));
    await sendCode();
    await enterCode("123456");
    expect(screen.getByLabelText(/Code for/)).toHaveValue("123456");
    fireEvent.click(button("Verify"));
    await flush();
    expect(onVerified).toHaveBeenCalledOnce();
  });
});
