import { useEffect, useState } from "react";

/**
 * True while the device is genuinely able to reach the backend.
 *
 * `navigator.onLine` alone is not enough — it stays true on flaky
 * connections (weak Wi-Fi, expired tokens, a backend that's briefly
 * unreachable), which used to leave every query spinning forever and
 * produced teardown "cannot read properties" crashes. So this hook also
 * probes the Convex endpoint now and then: on failure it reports offline
 * (the app then serves local snapshots), and flips back the moment a
 * probe succeeds.
 */
const ONLINE_POLL_MS = 8000;
const OFFLINE_POLL_MS = 4000;
const PROBE_TIMEOUT_MS = 3500;

function convexReachable(): Promise<boolean> {
  if (typeof navigator === "undefined") return Promise.resolve(true);
  // The browser already knows the network is down — no probe needed.
  if (!navigator.onLine) return Promise.resolve(false);
  const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
  if (!url) return Promise.resolve(true);
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), PROBE_TIMEOUT_MS);
  return fetch(url, { mode: "no-cors", cache: "no-store", signal: ctrl.signal })
    .then(() => true)
    .catch(() => false)
    .finally(() => window.clearTimeout(timer));
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(
    () => (typeof navigator === "undefined" ? true : navigator.onLine),
  );

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    let failures = 0;

    const schedule = (ms: number) => {
      timer = window.setTimeout(() => void probe(), ms);
    };

    const probe = async () => {
      const ok = await convexReachable();
      if (!alive) return;
      if (ok) {
        failures = 0;
        setOnline(true);
        schedule(ONLINE_POLL_MS);
      } else {
        // Only report offline after two failed probes in a row, so a
        // single slow probe never flickers the app between modes.
        failures += 1;
        if (failures >= 2) setOnline(false);
        schedule(OFFLINE_POLL_MS);
      }
    };

    const goOffline = () => {
      failures = 2;
      setOnline(false);
      schedule(OFFLINE_POLL_MS);
    };
    const goOnline = () => {
      failures = 0;
      window.clearTimeout(timer);
      void probe();
    };

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    void probe();

    return () => {
      alive = false;
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
      window.clearTimeout(timer);
    };
  }, []);

  return online;
}
