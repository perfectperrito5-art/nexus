# Integrations

Third-party services Nexus calls at runtime, and how each one is configured.

## Email delivery (sign-in codes)

Sign-in codes are emailed from `src/convex/auth/emailOtp.ts` through the
[Resend](https://resend.com) REST API (`POST https://api.resend.com/emails`).
There is no SDK: the action uses plain `fetch`.

### Required variables (Convex deployment environment)

These are read by the Convex backend, not by the client bundle, so they belong on
the deployment rather than in `.env`:

```bash
npx convex env set RESEND_API_KEY 're_...' --deployment <deployment-name>
```

- `RESEND_API_KEY` — API key with *Sending* permission. Without it the action
  fails before any request is made and the UI shows a generic send error.
- `EMAIL_FROM` — optional sender, in `Name <address@domain>` form. Defaults to
  `${APP_NAME} <onboarding@resend.dev>`.

### Sending to every student: Brevo (no domain needed)

The Resend sandbox sender only delivers to the address that owns the Resend
account. Until a domain is verified in Resend, set a Brevo key instead. Brevo
sends from a single **verified sender address**, so no domain is required, and
it accepts any recipient. When `BREVO_API_KEY` is set, it takes priority over
`RESEND_API_KEY`.

```bash
npx convex env set BREVO_API_KEY 'xkeysib-...' --deployment <deployment-name>
npx convex env set EMAIL_FROM 'Nexus KIUT <you@example.com>' --deployment <deployment-name>
```

- `BREVO_API_KEY` — Brevo v3 API key (Settings → SMTP & API → API keys).
- `EMAIL_FROM` — required with Brevo. The address must be verified on Brevo's
  Senders page (Brevo sends it a 6-digit code), or the request is rejected.
- Free plan: 300 emails per day, which is ample for sign-in codes.

Mail from a free address like `@gmail.com` is more likely to land in spam, and
Gmail, Yahoo and Microsoft prefer authenticated domains. Verify a domain in
Resend, or in Brevo, before you rely on this at scale.

Brevo cannot authenticate `@gmail.com`, so it replaces the address part with its
own, for example `nexuskiut@1234567.brevosend.com`. The `Nexus KIUT` display name
stays, and the mail still arrives. Expect some messages in the spam folder until
a real domain is verified.

Changing either variable only requires `npx convex env set`; no redeploy of the
functions is needed.

### When Brevo asks for a phone number: SMTP2GO

Brevo asks for a phone number before it gives out an API key, and the text
message does not always arrive. [SMTP2GO](https://www.smtp2go.com) verifies a
sender **by email link only**, so it needs no phone and no domain. When
`SMTP2GO_API_KEY` is set, it is used in place of Brevo and Resend.

```bash
npx convex env set SMTP2GO_API_KEY 'api-...' --deployment <deployment-name>
npx convex env set EMAIL_FROM 'Nexus KIUT <you@example.com>' --deployment <deployment-name>
```

- `SMTP2GO_API_KEY` — from Sending → API Keys (starts with `api-`).
- `EMAIL_FROM` — required. Add the same address on Sending → Verified Senders →
  Single sender emails, then click the link in the email it sends you.
- Free plan: 1,000 emails per month. Without a verified sender domain the
  account is limited to 25 emails per hour, which is enough for sign-in codes.
- The API answers `200` even when it refuses a message, so the action also reads
  `data.succeeded` from the reply.

### When no provider accepts the sender: a Gmail relay

Email APIs now refuse free senders such as `@gmail.com`: Brevo replaces the
address, and SMTP2GO rejects it. The remaining route uses the project's own Gmail
account. A small Google Apps Script sends the code from that inbox. Nothing is
installed, and no provider must approve the address.

1. Open <https://script.google.com> while signed in as the project mailbox, and
   make a new project.
2. Replace the code with this, and change the secret to a long random string:

   ```javascript
   const SECRET = "CHANGE-THIS-TO-A-LONG-RANDOM-STRING";

   function doPost(e) {
     const body = JSON.parse(e.postData.contents);
     if (body.secret !== SECRET) {
       return ContentService.createTextOutput(JSON.stringify({ ok: false }))
         .setMimeType(ContentService.MimeType.JSON);
     }
     GmailApp.sendEmail(body.to, body.subject, body.text, {
       htmlBody: body.html,
       name: "Nexus KIUT",
     });
     return ContentService.createTextOutput(JSON.stringify({ ok: true }))
       .setMimeType(ContentService.MimeType.JSON);
   }
   ```

3. **Deploy → New deployment → Web app**. Set *Execute as* to **Me** and *Who
   has access* to **Anyone**. Copy the `/exec` URL.
4. Set both values on the deployment:

   ```bash
   npx convex env set GMAIL_RELAY_URL 'https://script.google.com/macros/s/.../exec' --deployment <deployment-name>
   npx convex env set GMAIL_RELAY_SECRET 'the-same-long-random-string' --deployment <deployment-name>
   ```

- `EMAIL_FROM` is not needed here. The mail comes from the Gmail account, and the
  display name is `Nexus KIUT`.
- The free Gmail limit is about 100 recipients per day. It is enough for a pilot,
  not for the whole student body.
- "Anyone" access means the URL alone can send mail, so keep the secret and do
  not publish the URL. Rotate the secret by editing the script.

### Sender domain

`onboarding@resend.dev` is Resend's shared sandbox sender and only delivers to
the address that owns the Resend account. To email other users, verify a domain
in Resend and set `EMAIL_FROM` to an address on that domain.

### Diagnostics

The action logs only the HTTP status on failure — never the key, the recipient
address, or the code. A `401` is a bad or revoked key; `403` is a domain or
account restriction.

## File processing (PowerPoint previews and upload optimization)

`src/convex/presentationConversion.ts` calls `POST /v1/convert` and
`src/convex/fileOptimization.ts` calls `POST /v1/optimize` on the private
service in `services/presentation-converter` (FastAPI + LibreOffice, deployed on
Render at `https://nexus-jhsl.onrender.com`).

### Where the two values come from

- `PRESENTATION_CONVERTER_URL` — the base URL of that Render service, no
  trailing slash: `https://nexus-jhsl.onrender.com`. The `/health` route returns
  `{"status":"ok"}` and `/openapi.json` shows the available routes.
- `PRESENTATION_CONVERTER_TOKEN` — the secret you generated yourself and set on
  the Render service as `CONVERTER_API_TOKEN` (Render dashboard → the service →
  Environment). It is not issued by a third party. If it was lost, generate a
  new one and update it in both places:
  `python -c 'import secrets; print(secrets.token_urlsafe(48))'`.

Both are read by the Convex backend, so set them on the deployment:

```bash
cd ~/nexus
npx convex env set PRESENTATION_CONVERTER_URL 'https://nexus-jhsl.onrender.com' --deployment <deployment-name>
npx convex env set PRESENTATION_CONVERTER_TOKEN "$(grep -m1 '^PRESENTATION_CONVERTER_TOKEN' .env.local | cut -d= -f2- | tr -d \"'\"\")" --deployment <deployment-name>
```

Uploads never depend on the service: when it is missing or fails the original
file is stored as-is. Only the PowerPoint PDF preview needs it. Documents that
failed while it was unset can be re-queued by an administrator with
`presentationConversion.requestPresentationConversion`.

### Service version

The deployed image is version 1.0.0, which only exposes `/v1/convert`. The
optimizer route `/v1/optimize` lands in version 1.1.0; until Render rebuilds
from `services/presentation-converter`, optimization requests return `404` and
Nexus stores the original upload unchanged.

## Error telemetry

Optional client-side error reporting is configured with `VITE_VLY_APP_ID` and
`VITE_VLY_MONITORING_URL` (see `.env.example`). Telemetry stays off unless both
are set.
