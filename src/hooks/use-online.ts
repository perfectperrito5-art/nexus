import { useSyncExternalStore } from "react";

const ONLINE_POLL_MS = 15_000;
const OFFLINE_POLL_MS = 5_000;
const PROBE_TIMEOUT_MS = 3_000;

let onlineState = typeof navigator === "undefined" ? true : navigator.onLine;
let started = false;
let timer: number | undefined;
let probeVersion = 0;
const listeners = new Set<() => void>();

function publishOnline(value: boolean) {
  if (onlineState === value) return;
  onlineState = value;
  listeners.forEach((listener) => listener());
}

async function convexReachable(): Promise<boolean> {
  if (typeof navigator === "undefined") return true;
  if (!navigator.onLine) return false;

  const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
  if (!url) return true;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(url, {
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
    return true;
  } catch {
    // A probe that runs out of time is not proof of being offline: on a weak
    // connection the request is still in flight. Reporting offline there made
    // the reader refuse to download anything at all. Only a real network
    // failure (or the browser's offline event) marks the app offline.
    return controller.signal.aborted;
  } finally {
    window.clearTimeout(timeout);
  }
}

function scheduleProbe(delay: number) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void probe(), delay);
}

async function probe() {
  const version = ++probeVersion;
  const reachable = await convexReachable();
  if (!started || version !== probeVersion) return;

  publishOnline(reachable);
  scheduleProbe(reachable ? ONLINE_POLL_MS : OFFLINE_POLL_MS);
}

function handleOffline() {
  probeVersion += 1;
  publishOnline(false);
  scheduleProbe(OFFLINE_POLL_MS);
}

function handleOnline() {
  window.clearTimeout(timer);
  void probe();
}

function startMonitor() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("offline", handleOffline);
  window.addEventListener("online", handleOnline);

  if (!navigator.onLine) publishOnline(false);
  void probe();
}

function stopMonitor() {
  if (!started || listeners.size > 0) return;
  started = false;
  probeVersion += 1;
  window.clearTimeout(timer);
  window.removeEventListener("offline", handleOffline);
  window.removeEventListener("online", handleOnline);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  startMonitor();

  return () => {
    listeners.delete(listener);
    stopMonitor();
  };
}

function getSnapshot() {
  return onlineState;
}

function getServerSnapshot() {
  return true;
}

/**
 * One shared connectivity monitor for the whole app. This avoids each page
 * and nested component creating its own polling loop and backend probe.
 * Browser online/offline events are immediate; backend reachability is
 * confirmed with one short, bounded probe.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
