import { Email } from "@convex-dev/auth/providers/Email";
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";

const APP_NAME = "Nexus · KIUT Study Hub";
const RESEND_ENDPOINT = "https://api.resend.com/emails";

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
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.error("[auth] RESEND_API_KEY is not configured.");
      throw new Error("Sign-in is temporarily unavailable. Please try again later.");
    }

    const text =
      `Your ${APP_NAME} sign-in code is ${token}. ` +
      `It expires in 15 minutes. If you did not request it, you can ignore this email.`;

    let response: Response;
    try {
      response = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || `${APP_NAME} <onboarding@resend.dev>`,
          to: [email],
          subject: `${token} is your ${APP_NAME} sign-in code`,
          text,
          html:
            `<p>Your ${APP_NAME} sign-in code is:</p>` +
            `<p style="font-size:28px;letter-spacing:6px;font-weight:700">${token}</p>` +
            `<p>It expires in 15 minutes. If you did not request it, you can ignore this email.</p>`,
        }),
      });
    } catch {
      console.error("[auth] Email OTP delivery failed before receiving a response.");
      throw new Error(
        "We couldn't send a sign-in code right now. Please try again shortly.",
      );
    }

    if (!response.ok) {
      // Status only: never log the key, the recipient, or the code.
      console.error("[auth] Email OTP delivery failed.", { status: response.status });
      throw new Error(
        "We couldn't send a sign-in code right now. Please try again shortly.",
      );
    }
  },
});
