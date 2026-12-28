import { apiRequest, setCustomerSessionVerified } from "../../../lib/api/client";
import type { CustomerOtpRequestResponse, CustomerOtpVerifyResponse } from "../../../types/api";

export const verificationApi = {
  requestOtp: (slug: string, phone: string) =>
    apiRequest<CustomerOtpRequestResponse>(
      `/public/salons/${encodeURIComponent(slug)}/customer/otp`,
      { method: "POST", body: JSON.stringify({ phone }) },
    ),
  /** Binds the number to this browser's session and returns its active visit at the salon, if any. */
  verifyOtp: async (slug: string, phone: string, code: string): Promise<CustomerOtpVerifyResponse> => {
    const result = await apiRequest<CustomerOtpVerifyResponse>(
      `/public/salons/${encodeURIComponent(slug)}/customer/otp/verify`,
      { method: "POST", body: JSON.stringify({ phone, code }) },
    );
    if (result.verified) setCustomerSessionVerified(true);
    return result;
  },
};
