/**
 * Web Push for Nexus — OS-level notifications on phone, tablet and PC.
 *
 *  - `enablePush()` asks permission, subscribes via the service worker and
 *    stores the subscription in Convex.
 *  - `disablePush()` unsubscribes this device.
 *  - The service worker (public/sw.js) shows the OS banner and opens Nexus
 *    on tap.
 */

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export type PushSupport =
  | "supported"
  | "no-service-worker"
  | "no-push-manager"
  | "insecure-context";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "no-push-manager";
  if (!window.isSecureContext) return "insecure-context";
  if (!("serviceWorker" in navigator)) return "no-service-worker";
  if (!("PushManager" in window)) return "no-push-manager";
  return "supported";
}

/** True when this device already has a stored subscription. */
export async function isSubscribed(): Promise<boolean> {
  if (pushSupport() !== "supported") return false;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return false;
  const sub = await reg.pushManager.getSubscription();
  return !!sub;
}

/**
 * Ask permission + subscribe this device. `vapidKey` comes from the
 * `pushSubscriptions.vapidPublicKeyForBrowser` query.
 */
export async function enablePush(
  vapidKey: string,
  register: (args: {
    endpoint: string;
    p256dh: string;
    auth: string;
    userAgent?: string;
  }) => Promise<unknown>,
): Promise<"granted" | "denied" | "already"> {
  if (pushSupport() !== "supported") {
    throw new Error("This browser doesn't support push notifications.");
  }
  if (!vapidKey) throw new Error("Push isn't configured yet : try again later.");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });
  }

  const json = sub.toJSON();
  const keys = json.keys as { p256dh?: string; auth?: string } | undefined;
  if (!keys?.p256dh || !keys.auth) throw new Error("Bad subscription keys");

  await register({
    endpoint: sub.endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    userAgent: navigator.userAgent.slice(0, 200),
  });
  return "granted";
}

/** Remove this device's subscription locally and in Convex. */
export async function disablePush(
  unregister: (args: { endpoint: string }) => Promise<unknown>,
): Promise<void> {
  if (pushSupport() !== "supported") return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await unregister({ endpoint: sub.endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
}
