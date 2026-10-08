import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { ThemeId } from "@/lib/constants";

const KEY = "nexus-theme";
const THEMES: ThemeId[] = ["light", "golden", "neon", "kiut"];

function readInitialTheme(): ThemeId {
  if (typeof window === "undefined") return "light";
  try {
    const stored = window.localStorage.getItem(KEY) as ThemeId | null;
    if (stored && THEMES.includes(stored)) return stored;
  } catch {
    // ignore
  }
  return "light";
}

function applyTheme(theme: ThemeId) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  // The `.dark` class keeps shadcn `dark:` variants in sync with the
  // retired Midnight theme (kept so stored values degrade gracefully).
  root.classList.toggle("dark", theme === "dark");
  // KIUT follows the university's light web layout, so it counts as light.
  root.style.colorScheme = theme === "light" || theme === "kiut" ? "light" : "dark";
}

interface ThemeContextValue {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(readInitialTheme);

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const setTheme = (next: ThemeId) => setThemeState(next);

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}