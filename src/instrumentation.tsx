import React, { useEffect } from "react";

type TelemetryKind = "runtime" | "unhandled_rejection" | "react_render";

type TelemetryPayload = {
  eventType: "client_error";
  errorKind: TelemetryKind;
  errorName: string;
  route: string;
  occurredAt: string;
  projectSemanticIdentifier: string;
};

const MAX_EVENTS_PER_PAGE = 5;
const DEDUPE_WINDOW_MS = 30_000;
const REQUEST_TIMEOUT_MS = 2_500;
const recentEvents = new Map<string, number>();
let eventsSentThisPage = 0;

/**
 * Keep route context useful without sending IDs, search terms, invite codes,
 * document identifiers, query parameters, or URL fragments.
 */
function getSafeRoute(): string {
  const path = window.location.pathname;

  const staticRoutes = new Set([
    "/",
    "/auth",
    "/home",
    "/search",
    "/upload",
    "/library",
    "/profile",
    "/admin",
    "/literature",
    "/banks",
    "/bank/new",
    "/feedback",
  ]);
  if (staticRoutes.has(path)) return path;
  if (/^\/doc\/[^/]+\/?$/.test(path)) return "/doc/:id";
  if (/^\/bank\/[^/]+\/edit\/?$/.test(path)) return "/bank/:id/edit";
  if (/^\/bank\/[^/]+\/?$/.test(path)) return "/bank/:id";
  return "/other";
}

/** Only standard, non-identifying JavaScript error names may leave the page. */
function getSafeErrorName(error: unknown): string {
  if (!(error instanceof Error)) return "Error";
  const allowedNames = new Set([
    "Error",
    "TypeError",
    "ReferenceError",
    "SyntaxError",
    "RangeError",
    "URIError",
    "EvalError",
    "AggregateError",
    "AbortError",
  ]);
  try {
    return allowedNames.has(error.name) ? error.name : "Error";
  } catch {
    return "Error";
  }
}

function getMonitoringEndpoint(): { url: URL; appId: string } | null {
  const appId = import.meta.env.VITE_VLY_APP_ID?.trim();
  const configuredUrl = import.meta.env.VITE_VLY_MONITORING_URL?.trim();
  if (!appId || !configuredUrl) return null;

  try {
    const url = new URL(configuredUrl);
    const isLocalDevelopment =
      import.meta.env.DEV &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (
      (url.protocol !== "https:" && !(isLocalDevelopment && url.protocol === "http:")) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return { url, appId };
  } catch {
    return null;
  }
}

/**
 * Send a minimal event only when monitoring has explicitly been configured
 * for this deployment. Raw exception content and browser location never leave
 * the client. Network failures are intentionally silent and never affect UX.
 */
export function reportClientError(kind: TelemetryKind, error: unknown): void {
  const endpoint = getMonitoringEndpoint();
  if (!endpoint || eventsSentThisPage >= MAX_EVENTS_PER_PAGE) return;

  const errorName = getSafeErrorName(error);
  const route = getSafeRoute();
  const dedupeKey = `${kind}:${errorName}:${route}`;
  const now = Date.now();
  const previous = recentEvents.get(dedupeKey);
  if (previous !== undefined && now - previous < DEDUPE_WINDOW_MS) return;

  recentEvents.set(dedupeKey, now);
  eventsSentThisPage += 1;

  const payload: TelemetryPayload = {
    eventType: "client_error",
    errorKind: kind,
    errorName,
    route,
    occurredAt: new Date(now).toISOString(),
    projectSemanticIdentifier: endpoint.appId,
  };

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  void fetch(endpoint.url.toString(), {
    method: "POST",
    mode: "cors",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    keepalive: true,
    // text/plain keeps this a simple cross-origin request, avoiding a CORS
    // preflight that some existing monitoring endpoints may not support.
    body: JSON.stringify(payload),
    signal: controller.signal,
  })
    .catch(() => {
      // Telemetry is best-effort. Never expose provider/network errors.
    })
    .finally(() => window.clearTimeout(timeout));
}

/**
 * Captures uncaught browser errors and unhandled promise rejections.
 * It deliberately does not prevent the browser's default error handling.
 */
export function InstrumentationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      // Ignore failed images/scripts/stylesheets; these are resource events,
      // not JavaScript exceptions, and their URLs can contain private data.
      if (!event.error) return;
      reportClientError("runtime", event.error);
    };

    const handleRejection = (event: PromiseRejectionEvent) => {
      reportClientError("unhandled_rejection", event.reason);
    };

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);

    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  return <>{children}</>;
}
