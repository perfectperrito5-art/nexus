import { Email } from "@convex-dev/auth/providers/Email";
import axios from "axios";
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";

const APP_NAME = "Nexus · KIUT Study Hub";
// Matches @vly-ai/integrations: the gateway serves /v1/email/send.
const DEFAULT_GATEWAY = "https://integrations.vly.ai";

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
        freebuffEmailSendUrl(),
        {
          to: [email],
          from: process.env.VLY_EMAIL_FROM || "noreply@project.freebuff.dev",
          subject: `${token} is your ${APP_NAME} sign-in code`,
          text: `Your ${APP_NAME} sign-in code is ${token}. It expires in 15 minutes. If you did not request it, you can ignore this email.`,
          html:
            `<p>Your ${APP_NAME} sign-in code is:</p>` +
            `<p style="font-size:28px;letter-spacing:6px;font-weight:700">${token}</p>` +
            `<p>It expires in 15 minutes. If you did not request it, you can ignore this email.</p>`,
        },
        {
          headers: freebuffEmailOtpHeaders(),
          timeout: 20000,
        },
      );
    } catch (error) {
      throw freebuffEmailOtpError(error);
    }
  },
});

// Sign-in codes are sent through the configured integrations gateway.
// Configuration details remain server-side and are never returned to members.
function freebuffEmailSendUrl(): string {
  const configured = process.env.VLY_INTEGRATION_BASE_URL?.trim();
  // integrations.freebuff.com has no DNS record; ignore it if a deployment
  // still carries it and use the live gateway instead.
  const base =
    configured && !configured.includes("integrations.freebuff.com")
      ? configured
      : DEFAULT_GATEWAY;
  return `${base.replace(/\/+$/, "")}/v1/email/send`;
}

function freebuffEmailOtpHeaders(): Record<string, string> {
  const key = process.env.VLY_INTEGRATION_KEY;
  if (!key) {
    console.error("[auth] Email OTP integration key is not configured.");
    throw new Error("Sign-in is temporarily unavailable. Please try again later.");
  }
  return {
    Authorization: `Bearer ${key}`,
    "X-Vly-Version": "0.1.0",
  };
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
