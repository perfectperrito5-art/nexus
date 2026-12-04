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

Changing either variable only requires `npx convex env set`; no redeploy of the
functions is needed.

### Sender domain

`onboarding@resend.dev` is Resend's shared sandbox sender and only delivers to
the address that owns the Resend account. To email other users, verify a domain
in Resend and set `EMAIL_FROM` to an address on that domain.

### Diagnostics

The action logs only the HTTP status on failure — never the key, the recipient
address, or the code. A `401` is a bad or revoked key; `403` is a domain or
account restriction.

## Error telemetry

Optional client-side error reporting is configured with `VITE_VLY_APP_ID` and
`VITE_VLY_MONITORING_URL` (see `.env.example`). Telemetry stays off unless both
are set.
