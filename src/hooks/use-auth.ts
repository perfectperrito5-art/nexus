import { api } from "@/convex/_generated/api";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useQuery } from "convex/react";
import { useOnline } from "@/hooks/use-online";
import {
  getDataSnapshot,
  getLastUserId,
  saveDataSnapshot,
  saveLastUserId,
} from "@/lib/offline";
import { useEffect, useMemo, useState } from "react";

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

  // Safety net: if auth says we're signed in but the user query never
  // resolves (reconnect storm, session hiccup), fall back to the last
  // locally cached session instead of spinning forever.
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    if (!online || !isAuthenticated || user !== undefined) {
      setStalled(false);
      return;
    }
    const t = window.setTimeout(() => setStalled(true), 4500);
    return () => window.clearTimeout(t);
  }, [online, isAuthenticated, user]);

  // Restore the last known session from the local snapshot when the
  // backend is unreachable (offline) or the query has stalled.
  const cachedUser = useMemo(() => {
    if (user) return user;
    if (online && !stalled) return null;
    const lastId = getLastUserId();
    if (!lastId) return null;
    return getDataSnapshot<NonNullable<typeof user>>(`user:${lastId}`);
  }, [online, stalled, user]);

  const effectiveUser = user ?? cachedUser;

  // Offline entry: if we have a cached session, treat it as authenticated —
  // the member only reads local snapshots + offline-saved documents anyway.
  const effectiveAuthenticated =
    isAuthenticated || (!online && cachedUser !== null);

  // The stalled fallback only helps when we actually have a cached session
  // to show; without one we keep the loader instead of a blank shell.
  const stalledFallback = stalled && cachedUser !== null;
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
