import { copyText } from "./constants";

/** The social copy that travels with a shared Nexus link. */
export function shareText(title: string): string {
  return `Check “${title}” on Nexus — the KIUT study hub.`;
}

export function nexusUrl(path: string): string {
  const base = typeof window !== "undefined" ? window.location.origin : "";
  return `${base}${path}`;
}

/**
 * Share a Nexus item without ever handing over the file. Uses the native
 * share sheet when available (with the invite-style copy), otherwise copies
 * the app URL — recipients must have (or create) a Nexus account to view.
 */
export async function shareNexus(
  title: string,
  path: string,
): Promise<"shared" | "copied" | "failed"> {
  const url = nexusUrl(path);
  const text = shareText(title);
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch {
      // User dismissed the sheet — fall through to clipboard copy.
    }
  }
  const ok = await copyText(url);
  return ok ? "copied" : "failed";
}