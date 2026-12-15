import { Button } from "@/components/ui/button";
import { BrandLockup } from "@/components/Brand";
import { useAuth } from "@/hooks/use-auth";
import { ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { motion } from "framer-motion";
import { Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

interface AuthProps {
  redirectAfterAuth?: string;
}

function resolveRedirectAfterAuth(
  returnTo: string | null,
  fallback = "/dashboard",
) {
  if (returnTo?.startsWith("/") && !returnTo.startsWith("//")) {
    return returnTo;
  }
  return fallback;
}

function Auth({ redirectAfterAuth }: AuthProps = {}) {
  const { isLoading: authLoading, isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = resolveRedirectAfterAuth(
    searchParams.get("returnTo"),
    redirectAfterAuth,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      navigate(redirect);
    }
  }, [authLoading, isAuthenticated, navigate, redirect]);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await signIn("google", { redirectTo: redirect });
    } catch {
      setError("Google sign-in couldn't be started. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <main className="relative isolate flex min-h-svh flex-col overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-48 left-1/2 h-[28rem] w-[42rem] -translate-x-1/2 rounded-full bg-primary/[0.07] blur-3xl" />
        <div className="absolute -bottom-56 -left-40 h-[28rem] w-[28rem] rounded-full bg-primary/[0.045] blur-3xl" />
      </div>

      <div className="relative flex flex-1 items-center justify-center px-4 py-14 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="w-full max-w-[420px]"
        >
          <div className="mb-9 flex justify-center">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="cursor-pointer rounded-lg outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4"
              aria-label="Back to Nexus home"
            >
              <BrandLockup height={48} tagline />
            </button>
          </div>

          <section className="rounded-2xl border border-border/70 bg-card/90 p-7 backdrop-blur-xl sm:p-9">
            <div className="mb-8 space-y-3 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                KIUT Study Hub
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                Your study space starts here.
              </h1>
              <p className="mx-auto max-w-[300px] text-sm leading-6 text-muted-foreground">
                Sign in to access study materials, share knowledge, and keep
                your learning organised.
              </p>
            </div>

            <Button
              type="button"
              className="h-12 w-full rounded-xl text-sm font-medium"
              onClick={handleGoogleSignIn}
              disabled={isLoading}
            >
              {isLoading ? (
                <CircleNotch className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 48 48"
                  className="mr-2 h-[18px] w-[18px]"
                >
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 3.06 13.22l7.98 6.19C12.93 13.72 18.01 9.5 24 9.5Z" />
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.75 7.18l7.73 6C44.43 37.96 46.98 31.87 46.98 24.55Z" />
                  <path fill="#FBBC05" d="M11.04 28.59A14.4 14.4 0 0 1 10.25 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 .0 24c0 3.88.93 7.55 3.03 10.78l8.01-6.19Z" />
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-5.99 0-11.07-4.22-12.96-9.91l-8.01 6.19C6.49 42.62 14.62 48 24 48Z" />
                </svg>
              )}
              Continue with Google
              {!isLoading && <ArrowRight className="ml-auto h-4 w-4" />}
            </Button>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-center text-sm text-destructive"
              >
                {error}
              </p>
            )}

            <div className="mt-6 border-t border-border/70 pt-5 text-center">
              <p className="text-xs leading-5 text-muted-foreground">
                New to Nexus? Your account is created automatically when you
                continue with Google.
              </p>
            </div>
          </section>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            A shared learning space for the KIUT community.
          </p>
        </motion.div>
      </div>

      <footer className="relative px-4 pb-6 text-center text-[11px] text-muted-foreground">
        Nexus · KIUT Study Hub · by the Digital Club of KIUT
      </footer>
    </main>
  );
}

export default function AuthPage(props: AuthProps) {
  return (
    <Suspense>
      <Auth {...props} />
    </Suspense>
  );
}
