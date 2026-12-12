## Overview

This project uses the following tech stack:
- Vite
- Typescript
- React Router v7 (all imports from `react-router` instead of `react-router-dom`)
- React 19 (for frontend components)
- Tailwind v4
- Shadcn UI
- Convex (for backend & database)
- Convex Auth (for authentication)
- Framer Motion
- Three js

All relevant files live in the 'src' directory.

Use bun for the package manager.

## Setup

This project is set up already and running on a cloud environment, as well as a convex development in the sandbox.

## Environment Variables

The project has client-side Convex deployment variables and a separate set of
environment variables available to the Convex backend. Authentication secrets
must remain on the backend deployment, never in the client bundle. See
[integrations.md](integrations.md) for the temporary email OTP fallback
configuration and the upcoming Google OAuth configuration.

# Using Authentication (Important!)

You must follow these conventions when using authentication.

## Auth is already set up

Nexus currently uses Convex Auth v1. Local sign-in uses email OTP temporarily
while Google OAuth is introduced and tested; anonymous guest access is disabled.

The email OTP configuration is defined in `src/convex/auth/emailOtp.ts`.
Keep its delivery credentials server-side. The auth provider configuration lives
in `src/convex/auth.config.ts` and `src/convex/auth.ts`. Preserve the existing
issuer/JWT validation settings, including the Freebuff federated provider,
when making authentication changes.

## Using Convex Auth on the backend

On `src/convex/users.ts`, use the `getCurrentUser` helper to get the current
user's data.

## Using Convex Auth on the frontend

The `/auth` page is set up to use auth. Navigate to `/auth` for all sign-in
sequences.

Use this hook to get user data. Do not bypass it:
```typescript
import { useAuth } from "@/hooks/use-auth";

const { isLoading, isAuthenticated, user, signIn, signOut } = useAuth();
```

## Protected Routes

The starter `/dashboard` route is protected with `RequireAuth`, which sends
signed-out users to `/auth?returnTo=<current route>`. Extend that page for the
product's authenticated experience, and reuse `RequireAuth` when adding another
protected route.

## Auth Page

The auth page is defined in `src/pages/Auth.tsx`. Send sign-in and sign-up
actions to `/auth`.

## Authorization

Perform authorization checks on the frontend and backend. Queries, mutations,
and actions must enforce authorization securely at the backend boundary.

## Adding a redirect after auth

The `/auth` route in `src/main.tsx` redirects to `/dashboard` by default. If
the product's main authenticated route is different, update
`redirectAfterAuth` to that route. A validated same-origin `returnTo` query
parameter takes priority so users can resume the protected page they originally
requested.

## Complete authenticated products

When the requested product implies accounts, a workspace, a dashboard, or other
signed-in functionality, the task is not complete with only a landing page and
auth form. Build the main authenticated experience, protect its route, and
verify that signing in reaches it.

# Frontend Conventions

Use the Vite frontend with React 19, Tailwind v4, and Shadcn UI.

Generally, pages should be in `src/pages`, and components should be in
`src/components`. Shadcn primitives are located in `src/components/ui`.

- Make all apps mobile responsive.
- Avoid nested cards, unnecessary borders and shadows.
- Use the shared theme variables in `src/index.css`; support light and dark mode.
- Use Sonner toasts for user-facing confirmations and errors.
- Ensure dialogs scroll on smaller screens.

# Using the Convex backend

Follow the schema in `src/convex/schema.ts`. Do not include `_id` or
`_creationTime` in query fields; Convex provides them automatically. Do not
create duplicate indexes.

## Convex actions

For external connections, use Convex actions with `"use node"` at the top of
the file. Keep queries and mutations in separate files from Node actions.

## Common Convex mistakes to avoid

- Use `_id` for document IDs, not `id`.
- Use `Id<"TableName">` for document ID types and `Doc<"TableName">` for document types.
- Handle null and undefined query results.
- Use the `@/folder` import alias.
- Import `useQuery`, `useMutation`, and `useAction` from `convex/react`.

## Client error telemetry and privacy

Nexus can report a small amount of client-side error metadata to a monitoring
endpoint when both `VITE_VLY_APP_ID` and `VITE_VLY_MONITORING_URL` are
configured. If either variable is blank, telemetry is disabled.

The browser reporter sends only:
- a fixed event type and error category;
- a standard allowlisted JavaScript error name;
- a normalised route (dynamic document and bank IDs are replaced with placeholders);
- the event timestamp and configured project identifier.

It does not send exception messages, stack traces, component stacks, source
filenames, line/column details, full URLs, query strings, URL fragments, account
IDs, email addresses, or document IDs. It ignores failed resource-load events,
does not block normal browser error handling, limits reporting to five events
per page, deduplicates repeated events, and uses a short request timeout.

Monitoring is best-effort and does not affect study functionality. The
configured monitoring provider still receives ordinary network request
metadata (such as the source IP address). Configure the endpoint only when the
provider and its data-retention practices are acceptable for Nexus. Keep both
variables empty to disable client error telemetry.
