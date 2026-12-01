/**
 * Return only explicitly approved, user-safe backend messages.
 * Unknown exceptions (including Convex, network, and provider details) use
 * the caller's contextual fallback instead of leaking implementation text.
 */
const SAFE_ERROR_MESSAGES = new Set([
  "Not signed in",
  "Account not approved yet",
  "Approved account required",
  "Admin access required",
  "Document not available",
  "Title must be at least 3 characters",
  "File looks empty",
  "File size is too large",
  "File optimization failed. Please try again.",
  "Pick at least one course for this file",
  "A past paper can contain at most 20 images",
  "Each image must be 10 MB or smaller",
  "Documents must be 40 MB or smaller",
  "The combined image selection must be 100 MB or smaller",
  "Only PDF, Word, PowerPoint, text and photo files are allowed",
]);

export function getSafeErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const message = error.message.trim();
  return SAFE_ERROR_MESSAGES.has(message) ? message : fallback;
}
