import { vlyPlugin } from "@vly-ai/integrations";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

// Production builds must talk to the Convex deployment that holds the Nexus
// library and the backend secrets (RESEND_API_KEY, SITE_URL, JWKS). A build
// pointed at the local development deployment compiles fine but fails at the
// first sign-in attempt with "Sign-in is temporarily unavailable".
//
// .env.local is ignored by git and Vite gives it priority over
// .env.production, so the value is pinned here for `vite build` instead of
// depending on whichever env file a build host happens to have.
const PRODUCTION_CONVEX_URL = "https://qualified-cricket-633.convex.cloud";

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  define:
    mode === "production"
      ? { "import.meta.env.VITE_CONVEX_URL": JSON.stringify(PRODUCTION_CONVEX_URL) }
      : {},
  plugins: [react(), vlyPlugin(), tailwindcss()],
  resolve: {
    // Array form (not object form) so "lucide-react" matches EXACTLY — deep
    // paths like "lucide-react/dist/esm/icons/x.js" (used by the shim) must
    // resolve to the real package, not the shim.
    alias: [
      // Build-memory fix: the lucide-react barrel re-exports ~1,900 icon
      // modules and got the production build OOM-killed. The shim re-exports
      // only the icons Nexus actually uses. TypeScript keeps the real package
      // types (aliases only affect the bundler).
      {
        find: /^lucide-react$/,
        replacement: path.resolve(__dirname, "./src/lib/lucide-shim.ts"),
      },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
    // Force a single copy of React across all packages (including vlyPlugin).
    // Without this, @vly-ai/integrations can resolve its own React copy, which
    // triggers "Invalid hook call" errors at runtime.
    dedupe: ["react", "react/jsx-runtime", "react-dom", "react-dom/client"],
  },
  build: {
    // Enable source maps for better debugging (disable in production if needed)
    sourcemap: false,
    // Optimize chunk splitting
    rollupOptions: {
      output: {
        // Manual chunk splitting for better caching and lazy loading
        manualChunks: {
          // Vendor chunks for large libraries
          'react-vendor': ['react', 'react-dom', 'react-router'],
          'convex-vendor': ['convex'],
          // Large UI library chunks
          'radix-ui': [
            '@radix-ui/react-accordion',
            '@radix-ui/react-alert-dialog',
            '@radix-ui/react-avatar',
            '@radix-ui/react-checkbox',
            '@radix-ui/react-collapsible',
            '@radix-ui/react-context-menu',
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu',
            '@radix-ui/react-hover-card',
            '@radix-ui/react-label',
            '@radix-ui/react-menubar',
            '@radix-ui/react-navigation-menu',
            '@radix-ui/react-popover',
            '@radix-ui/react-progress',
            '@radix-ui/react-radio-group',
            '@radix-ui/react-scroll-area',
            '@radix-ui/react-select',
            '@radix-ui/react-separator',
            '@radix-ui/react-slider',
            '@radix-ui/react-switch',
            '@radix-ui/react-tabs',
            '@radix-ui/react-toggle',
            '@radix-ui/react-toggle-group',
            '@radix-ui/react-tooltip',
          ],
          // Heavy optional libraries - separate chunks for better lazy loading
          'framer-motion': ['framer-motion'],
          'charts': ['recharts'],
          'forms': ['react-hook-form', '@hookform/resolvers', 'zod'],
        },
        // Optimize chunk size
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      },
    },
    // Increase chunk size warning limit for better chunking
    chunkSizeWarningLimit: 1000,
    // Target modern browsers for better optimization
    target: 'esnext',
    // Minify options - using esbuild (faster than terser)
    minify: 'esbuild',
  },
  // Optimize dependencies
  optimizeDeps: {
    // Only scan the app entry HTML; avoids crawling unrelated *.html files
    // if a legacy snapshot accidentally contains leaked package folders.
    entries: ['index.html'],
    include: [
      'react',
      'react/jsx-runtime',
      'react-dom',
      'react-dom/client',
      'react-router',
      '@convex-dev/auth/react',
      'framer-motion',
    ],
  },
  // Performance hints
  server: {
    // Bind to all interfaces so WebContainer's server-ready event fires.
    host: true,
    port: 5173,
    // Keep HMR on, but disable full-screen error overlay
    hmr: {
      overlay: false,
    },
  },
}));
