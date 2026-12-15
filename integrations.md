# Integrations

Third-party services Nexus calls at runtime, and how each one is configured.

## Google OAuth (sole local sign-in)

Nexus uses the Google provider from Auth.js through the existing Convex Auth v1
integration. The OAuth callback is served by `auth.addHttpRoutes(http)` in
`src/convex/http.ts`.

For each Convex deployment, create a Google OAuth client with this authorized
redirect URI:

```text
https://<convex-deployment-name>.convex.site/api/auth/callback/google
```

The production deployment is `brainy-narwhal-45`
(`https://brainy-narwhal-45.convex.cloud`), and its callback URL is
`https://brainy-narwhal-45.convex.site/api/auth/callback/google`.

The development deployment is `qualified-cricket-633`
(`https://qualified-cricket-633.convex.cloud`), with callback URL
`https://qualified-cricket-633.convex.site/api/auth/callback/google`.

Confirm the exact HTTP Actions URL in the Convex dashboard before registering
an OAuth callback.

Set the credentials on the matching Convex deployment (never in Vite
environment variables and never commit them):

```bash
npx convex env set AUTH_GOOGLE_ID '<Google OAuth client ID>' --deployment <deployment-name>
npx convex env set AUTH_GOOGLE_SECRET '<Google OAuth client secret>' --deployment <deployment-name>
```

Production frontend builds use `https://brainy-narwhal-45.convex.cloud`. That
value is pinned in `vite.config.ts` (`PRODUCTION_CONVEX_URL`) and
`.env.production`.

Use separate OAuth clients/credentials for development and production where
possible. For an External Google OAuth app in Testing mode, add the Google
accounts used by testers to the Test users list. The app requests the standard
Google sign-in identity; Nexus does not need access to Gmail, Drive, or other
Google data.

Google is a trusted OAuth provider in Convex Auth v1. A Google account with a
verified email matching an existing verified Nexus email account is linked to
that same user record. This preserves the existing Nexus user ID and associated
roles, approval state, uploads, and personal data. Do not add custom user
creation or email-matching callbacks that bypass Convex Auth's built-in linking.

The production deployment has `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and
`VLY_CONVEX_AUTH_ISSUER` set. It does not set any email delivery keys, so
Google OAuth is the only working sign-in path there.

Email OTP remains in the code temporarily as a fallback while Google OAuth is
tested. Do not remove it until production sign-in and account linking have been
verified and its retirement is approved.

## Email delivery (temporary sign-in-code fallback)

Email OTP is being replaced by Google OAuth. The delivery code in
`src/convex/auth/emailOtp.ts` supports Brevo and SMTP2GO only. Resend and the
Gmail Apps Script relay have been removed. Production intentionally does not set
these email variables; set them only on a deployment where email sign-in is
needed.

Configure the variables on the Convex backend deployment, not in the client
environment:

```bash
npx convex env set BREVO_API_KEY 'xkeysib-...' --deployment <deployment-name>
npx convex env set SMTP2GO_API_KEY 'api-...' --deployment <deployment-name>
npx convex env set EMAIL_FROM 'Nexus KIUT <you@example.com>' --deployment <deployment-name>
```

Only one delivery provider is needed. Brevo takes priority when both keys are
present; SMTP2GO is used when Brevo is not configured.

### Brevo

- `BREVO_API_KEY` — Brevo v3 API key (Settings → SMTP & API → API keys).
- `EMAIL_FROM` — required. The address must be verified on Brevo's Senders
  page.
- Brevo can send to any recipient from a verified sender address.

### SMTP2GO

- `SMTP2GO_API_KEY` — from Sending → API Keys (starts with `api-`).
- `EMAIL_FROM` — required. Verify the address under Sending → Verified Senders.
- The API can answer HTTP 200 even when it refuses a message, so Nexus also
  checks `data.succeeded` in the response.

Changing Convex environment variables does not require a frontend rebuild.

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
npx convex env set PRESENTATION_CONVERTER_TOKEN "$(grep -m1 '^PRESENTATION_CONVERTER_TOKEN' .env.local | cut -d= -f2- | tr -d \"'\")" --deployment <deployment-name>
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
