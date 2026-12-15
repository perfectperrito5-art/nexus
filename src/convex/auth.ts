// Google OAuth is the primary sign-in method; email OTP remains a temporary fallback.

import Google from "@auth/core/providers/google";
import { convexAuth } from "@convex-dev/auth/server";
import { emailOtp } from "./auth/emailOtp";

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  // Convex Auth treats Google as a trusted OAuth provider by default.
  // Matching verified emails are linked to the existing user document,
  // preserving Nexus user IDs, roles, approvals, and owned content.
  providers: [Google, emailOtp],
});
