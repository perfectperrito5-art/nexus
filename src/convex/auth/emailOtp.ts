import { Email } from "@convex-dev/auth/providers/Email";
import axios from "axios";
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";

export const emailOtp = Email({
  id: "email-otp",
  maxAge: 60 * 15, // 15 minutes
  // This function can be asynchronous
  async generateVerificationToken() {
    const random: RandomReader = {
      read(bytes: Uint8Array) {
        crypto.getRandomValues(bytes);
      },
    };
    const alphabet = "0123456789";
    return generateRandomString(random, alphabet, 6);
  },
  async sendVerificationRequest({ identifier: email, token }) {
    try {
      await axios.post(
        freebuffEmailOtpUrl(),
        {
          to: email,
          otp: token,
          appName: "Nexus · KIUT Study Hub",
        },
        {
          headers: {
            ...freebuffEmailOtpHeaders(),
          },
        },
      );
    } catch (error) {
      throw freebuffEmailOtpError(error);
    }
  },
});

// Sign-in codes are sent through the configured integrations gateway.
// Configuration details remain server-side and are never returned to members.
function freebuffEmailOtpUrl(): string {
  const base =
    process.env.VLY_INTEGRATION_BASE_URL || "https://integrations.vly.ai";
  return `${base.replace(/\/+$/, "")}/v1/email/otp`;
}

function freebuffEmailOtpHeaders(): Record<string, string> {
  const key = process.env.VLY_INTEGRATION_KEY;
  if (!key) {
    console.error("[auth] Email OTP integration key is not configured.");
    throw new Error("Sign-in is temporarily unavailable. Please try again later.");
  }
  return { Authorization: `Bearer ${key}` };
}

// Never return gateway response bodies, request details, or Axios messages to clients.
function freebuffEmailOtpError(error: unknown): Error {
  const response = (
    error as { response?: { status?: number } }
  )?.response;
  if (response) {
    console.error("[auth] Email OTP delivery failed.", {
      status: response.status ?? "unknown",
    });
  } else {
    console.error("[auth] Email OTP delivery failed before receiving a response.");
  }
  return new Error("We couldn't send a sign-in code right now. Please try again shortly.");
}
