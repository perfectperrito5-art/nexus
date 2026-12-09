import { Email } from "@convex-dev/auth/providers/Email";
import { RandomReader, generateRandomString } from "@oslojs/crypto/random";

const APP_NAME = "Nexus · KIUT Study Hub";
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const SMTP2GO_ENDPOINT = "https://api.smtp2go.com/v3/email/send";

/** Split `Name <address>` into the two fields the mail APIs want. */
function splitSender(from: string): { name: string; email: string } {
  const match = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) {
    return { name: match[1] || APP_NAME, email: match[2].trim() };
  }
  return { name: APP_NAME, email: from.trim() };
}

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
    const brevoKey = process.env.BREVO_API_KEY;
    const smtp2goKey = process.env.SMTP2GO_API_KEY;
    const resendKey = process.env.RESEND_API_KEY;
    // Brevo and SMTP2GO can mail any student from one verified sender address,
    // with no domain to authenticate, so they win over the Resend sandbox.
    const provider = brevoKey
      ? "brevo"
      : smtp2goKey
        ? "smtp2go"
        : resendKey
          ? "resend"
          : null;

    if (!provider) {
      console.error(
        "[auth] No email provider is configured (BREVO_API_KEY, SMTP2GO_API_KEY, RESEND_API_KEY).",
      );
      throw new Error("Sign-in is temporarily unavailable. Please try again later.");
    }

    const from =
      process.env.EMAIL_FROM ||
      (provider === "resend" ? `${APP_NAME} <onboarding@resend.dev>` : "");

    if (!from.trim()) {
      // Neither Brevo nor SMTP2GO has a shared sender, so the verified
      // address must be named.
      console.error("[auth] EMAIL_FROM must name the verified sender.");
      throw new Error("Sign-in is temporarily unavailable. Please try again later.");
    }

    const subject = `${token} is your ${APP_NAME} sign-in code`;
    const text =
      `Your ${APP_NAME} sign-in code is ${token}. ` +
      `It expires in 15 minutes. If you did not request it, you can ignore this email.`;
    const html =
      `<p>Your ${APP_NAME} sign-in code is:</p>` +
      `<p style="font-size:28px;letter-spacing:6px;font-weight:700">${token}</p>` +
      `<p>It expires in 15 minutes. If you did not request it, you can ignore this email.</p>`;

    let response: Response;
    try {
      response =
        provider === "brevo"
          ? await fetch(BREVO_ENDPOINT, {
              method: "POST",
              headers: {
                "api-key": brevoKey as string,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                sender: splitSender(from),
                to: [{ email }],
                subject,
                textContent: text,
                htmlContent: html,
              }),
            })
          : provider === "smtp2go"
            ? await fetch(SMTP2GO_ENDPOINT, {
                method: "POST",
                headers: {
                  "X-Smtp2go-Api-Key": smtp2goKey as string,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  sender: from,
                  to: [email],
                  subject,
                  text_body: text,
                  html_body: html,
                }),
              })
            : await fetch(RESEND_ENDPOINT, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${resendKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  from,
                  to: [email],
                  subject,
                  text,
                  html,
                }),
              });
    } catch {
      console.error("[auth] Email OTP delivery failed before receiving a response.");
      throw new Error(
        "We couldn't send a sign-in code right now. Please try again shortly.",
      );
    }

    // SMTP2GO answers 200 even when it refuses a message, so read its body.
    let accepted = response.ok;
    if (response.ok && provider === "smtp2go") {
      try {
        const result = (await response.json()) as {
          data?: { succeeded?: number; error?: string };
        };
        accepted = (result.data?.succeeded ?? 0) > 0;
      } catch {
        accepted = false;
      }
    }

    if (!accepted) {
      // Status only: never log the key, the recipient, or the code.
      console.error("[auth] Email OTP delivery failed.", { status: response.status });
      throw new Error(
        "We couldn't send a sign-in code right now. Please try again shortly.",
      );
    }
  },
});
