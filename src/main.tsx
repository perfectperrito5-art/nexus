import '@vly-ai/integrations';
import { Toaster } from "@/components/ui/sonner";
import { RequireAuth } from "@/components/RequireAuth";
import { SplashGate } from "@/components/SplashGate";
import { AppShell } from "@/components/layout/AppShell";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { VlyToolbar } from "../vly-toolbar-readonly.tsx";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import React, { StrictMode, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import "./index.css";

// Lazy load route components for better code splitting
const Landing = lazy(() => import("./pages/Landing.tsx"));
const AuthPage = lazy(() => import("./pages/Auth.tsx"));
const Home = lazy(() => import("./pages/Home.tsx"));
const Search = lazy(() => import("./pages/Search.tsx"));
const Upload = lazy(() => import("./pages/Upload.tsx"));
const Library = lazy(() => import("./pages/Library.tsx"));
const Profile = lazy(() => import("./pages/Profile.tsx"));
const Admin = lazy(() => import("./pages/Admin.tsx"));
const Literature = lazy(() => import("./pages/Literature.tsx"));
const DocumentViewer = lazy(() => import("./pages/DocumentViewer.tsx"));
const QuestionBanks = lazy(() => import("./pages/QuestionBanks.tsx"));
const BankEditor = lazy(() => import("./pages/BankEditor.tsx"));
const BankViewer = lazy(() => import("./pages/BankViewer.tsx"));
const Feedback = lazy(() => import("./pages/Feedback.tsx"));
const NotFound = lazy(() => import("./pages/NotFound.tsx"));

// Simple loading fallback for route transitions
function RouteLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-pulse text-muted-foreground">Loading...</div>
    </div>
  );
}

/** Silent error boundary — if VlyToolbar crashes it renders nothing instead of
 *  crashing the whole app (e.g. hook errors in WebContainer environment). */
class ToolbarErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error) {
    console.warn("[VlyToolbar] Caught error, toolbar disabled:", err.message);
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/**
 * Hard guard so runtime errors never leave the preview as a blank page.
 *
 * Most errors here are transient teardown errors (auth token clearing while
 * queries unmount, a socket reset mid-route-change, pdf.js cleanup) that
 * vanish the moment the transition settles. Showing a full error screen for
 * those is what users kept seeing as "cannot read properties of …" flashes.
 * So the boundary quietly remounts the app tree after such an error; only
 * when the same tree crashes several times within a few seconds (a real,
 * persistent bug) does the fallback screen appear.
 */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null; remountKey: number; recent: number[] }
> {
  state: { error: Error | null; remountKey: number; recent: number[] } = {
    error: null,
    remountKey: 0,
    recent: [],
  };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(err: Error) {
    console.error("[Nexus] Root error caught:", err);
    const now = Date.now();
    const recent = [...this.state.recent.filter((t) => now - t < 8000), now];
    if (recent.length >= 4) {
      // Repeated crashes — keep the fallback screen visible.
      this.setState({ recent });
      return;
    }
    // Transient: clear the error and remount the tree under a fresh key.
    this.setState({ error: null, remountKey: this.state.remountKey + 1, recent });
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground p-6">
          <div className="max-w-lg text-center">
            <p className="text-sm font-semibold">Something went wrong</p>
            <p className="mt-2 text-xs text-muted-foreground break-words">
              {this.state.error.message || "Unknown runtime error"}
            </p>
            <button
              onClick={() =>
                this.setState({ error: null, remountKey: this.state.remountKey + 1, recent: [] })
              }
              className="mt-4 rounded-lg border border-border px-4 py-2 text-xs font-medium hover:bg-muted"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return <React.Fragment key={this.state.remountKey}>{this.props.children}</React.Fragment>;
  }
}

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

/** Registered once at boot: makes Nexus installable and powers offline study. */
function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  // Vite preview/dev modules must not be intercepted by the production
  // offline cache. Also remove any worker left behind from an earlier preview.
  if (import.meta.env.DEV) {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => void registration.unregister());
    }).catch(() => {
      /* dev preview remains usable if service-worker cleanup is unavailable */
    });
    return;
  }

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline mode stays optional */
    });
  });
}
registerServiceWorker();

function RouteSyncer() {
  const location = useLocation();
  useEffect(() => {
    window.parent.postMessage(
      { type: "iframe-route-change", path: location.pathname },
      "*",
    );
  }, [location.pathname]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.data?.type === "navigate") {
        if (event.data.direction === "back") window.history.back();
        if (event.data.direction === "forward") window.history.forward();
      }
    }
    window.addEventListener("message", handleMessage);

    // Web Push: tapping an OS notification focuses Nexus and opens its link.
    function handleSwMessage(event: MessageEvent) {
      if (event.data?.type === "nexus:navigate" && typeof event.data.link === "string") {
        window.history.pushState({}, "", event.data.link);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }
    navigator.serviceWorker?.addEventListener("message", handleSwMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      navigator.serviceWorker?.removeEventListener("message", handleSwMessage);
    };
  }, []);

  return null;
}

/** Wraps a page with the signed-in app shell. */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RootErrorBoundary>
      <ToolbarErrorBoundary>
        <VlyToolbar />
      </ToolbarErrorBoundary>
      <ThemeProvider>
        <ConvexAuthProvider client={convex}>
          <SplashGate>
            <BrowserRouter>
              <RouteSyncer />
              <Suspense fallback={<RouteLoading />}>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/auth" element={<AuthPage redirectAfterAuth="/home" />} />
                  <Route path="/dashboard" element={<Navigate to="/home" replace />} />
                  <Route path="/home" element={<Shell><Home /></Shell>} />
                  <Route path="/search" element={<Shell><Search /></Shell>} />
                  <Route path="/upload" element={<Shell><Upload /></Shell>} />
                  <Route path="/library" element={<Shell><Library /></Shell>} />
                  <Route path="/profile" element={<Shell><Profile /></Shell>} />
                  <Route path="/admin" element={<Shell><Admin /></Shell>} />
                  <Route path="/literature" element={<Shell><Literature /></Shell>} />
                  <Route path="/doc/:id" element={<Shell><DocumentViewer /></Shell>} />
                  <Route path="/banks" element={<Shell><QuestionBanks /></Shell>} />
                  <Route path="/feedback" element={<Shell><Feedback /></Shell>} />
                  <Route path="/bank/new" element={<Shell><BankEditor /></Shell>} />
                  <Route path="/bank/:id" element={<Shell><BankViewer /></Shell>} />
                  <Route path="/bank/:id/edit" element={<Shell><BankEditor /></Shell>} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
            <Toaster />
          </SplashGate>
        </ConvexAuthProvider>
      </ThemeProvider>
    </RootErrorBoundary>
  </StrictMode>,
);