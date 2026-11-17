import { api } from "@/convex/_generated/api";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useOnline } from "@/hooks/use-online";
import {
  clearAllSnapshots,
  getDataSnapshot,
  getLastUserId,
  saveDataSnapshot,
  saveLastUserId,
} from "@/lib/offline";
import { useEffect, useMemo, useState } from "react";

/** The signed-in member record returned by `users.currentUser`. */
type UserRecord = NonNullable<FunctionReturnType<typeof api.users.currentUser>>;

export function useAuth() {
  const { isLoading: isAuthLoading, isAuthenticated } = useConvexAuth();
  const user = useQuery(api.users.currentUser);
  const { signIn, signOut } = useAuthActions();
  const online = useOnline();
  // Remember the signed-in user on this device so an offline boot can
  // restore the session without waiting on the (unreachable) backend.
  useEffect(() => {
    if (user) {
      saveDataSnapshot(`user:${user._id}`, user);
      saveLastUserId(user._id);
    }
  }, [user]);

  // Fast fallback: if auth says we're signed in but the user query never
  // resolves (reconnect storm, session hiccup), fall back to the last
  // locally cached session instead of spinning forever.
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    if (!online || !isAuthenticated || user !== undefined) return;
    const t = window.setTimeout(() => setStalled(true), 1500);
    return () => window.clearTimeout(t);
  }, [online, isAuthenticated, user]);

  // The stall only applies while the conditions that caused it still hold
  // (still online, still authenticated, query still unresolved) — so a
  // resolved or signed-out session never gets stuck behind the fallback.
  const stalledNow = stalled && online && isAuthenticated && user === undefined;

  // Restore the last known session from the local snapshot when the
  // backend is unreachable (offline) or the query has stalled.
  const cachedUser = useMemo(() => {
    if (user) return user;
    if (online && !stalledNow) return null;
    const lastId = getLastUserId();
    if (!lastId) return null;
    const snapshot = getDataSnapshot<UserRecord>(`user:${lastId}`);
    if (!snapshot) return null;

    // Old anonymous sessions may still have a cached identity on this device.
    // Never restore those snapshots as an offline Nexus account.
    const legacy = snapshot as typeof snapshot & { isGuest?: boolean };
    if (snapshot.isAnonymous === true || legacy.isGuest === true) return null;
    return snapshot;
  }, [online, stalledNow, user]);

  // Remove old guest-era snapshots rather than leaving their identity and
  // account-scoped metadata available on a shared device.
  useEffect(() => {
    if (online) return;
    const lastId = getLastUserId();
    if (!lastId) return;
    const snapshot = getDataSnapshot<{ isAnonymous?: boolean; isGuest?: boolean }>(`user:${lastId}`);
    if (snapshot?.isAnonymous === true || snapshot?.isGuest === true) {
      clearAllSnapshots();
    }
  }, [online]);

  const effectiveUser = user ?? cachedUser;

  // Offline entry: if we have a cached session, treat it as authenticated —
  // the member only reads local snapshots + offline-saved documents anyway.
  const effectiveAuthenticated = online
    ? isAuthenticated
    : cachedUser !== null;

  // The stalled fallback only helps when we actually have a cached session
  // to show; without one we keep the loader instead of a blank shell.
  const stalledFallback = stalledNow && cachedUser !== null;
  const isLoading = online
    ? isAuthLoading || (user === undefined && !stalledFallback)
    : false;

  return {
    isLoading,
    isAuthenticated: effectiveAuthenticated,
    user: effectiveUser,
    signIn,
    signOut,
  };
}
