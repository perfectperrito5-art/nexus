import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { useEffect, useRef, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { isLoading, isAuthenticated, user, signOut } = useAuth();
  const online = useOnline();
  const location = useLocation();
  const navigate = useNavigate();
  const didRecover = useRef(false);

  // A session whose token validates but has no member record on this
  // backend (stale token from another deployment, or a wiped users table)
  // used to fall through to a blank shell. Recover instead: sign out and
  // land on /auth with the intended destination preserved.
  const staleSession = isAuthenticated && !isLoading && online && user === null;
  useEffect(() => {
    if (!staleSession || didRecover.current) return;
    didRecover.current = true;
    const returnTo = `${location.pathname}${location.search}`;
    navigate(`/auth?returnTo=${encodeURIComponent(returnTo)}`, { replace: true });
    void signOut().catch(() => {
      /* the redirect already happened; the token clears when it can */
    });
  }, [staleSession, location.pathname, location.search, navigate, signOut]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <CircleNotch className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`/auth?returnTo=${encodeURIComponent(returnTo)}`}
        replace
      />
    );
  }

  // Mid-recovery: show the spinner rather than a flash of blank content.
  if (staleSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <CircleNotch className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  return children;
}
