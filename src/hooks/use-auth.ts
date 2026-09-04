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
import { useEffect, useMemo } from "react";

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

  // Offline: restore the last known session from the local snapshot.
  const offlineUser = useMemo(() => {
    if (online) return null;
    if (user) return user;
    const lastId = getLastUserId();
    if (!lastId) return null;
    return getDataSnapshot<NonNullable<typeof user>>(`user:${lastId}`);
  }, [online, user]);

  const effectiveUser = user ?? offlineUser;

  // Offline entry: if we have a cached session, treat it as authenticated —
  // the member only reads local snapshots + offline-saved documents anyway.
  const effectiveAuthenticated = online
    ? isAuthenticated
    : offlineUser !== null || isAuthenticated;

  // Offline: resolve instantly so RequireAuth can let the user in (or send
  // them to /auth) instead of spinning forever on an unreachable backend.
  const isLoading = online ? isAuthLoading || user === undefined : false;

  return {
    isLoading,
    isAuthenticated: effectiveAuthenticated,
    user: effectiveUser,
    signIn,
    signOut,
  };
}