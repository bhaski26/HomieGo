import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, clearAuthTokens } from "../services/api";

const AuthContext = createContext(null);

function applyThemeToDocument(theme) {
  const root = document.documentElement;
  if (theme === "dark") {
    root.setAttribute("data-theme", "dark");
  } else if (theme === "light") {
    root.removeAttribute("data-theme");
  } else {
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (prefersDark) root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem("homiego_theme") || "system";
    } catch {
      return "system";
    }
  });

  const setTheme = useCallback((nextTheme) => {
    setThemeState(nextTheme);
    applyThemeToDocument(nextTheme);
    try {
      localStorage.setItem("homiego_theme", nextTheme);
    } catch {
      // ignore storage failure
    }
  }, []);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Restore session silently via HttpOnly refresh cookie
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const refreshed = await api.auth.refresh();
        if (active && refreshed?.user) {
          setUser(refreshed.user);
          try {
            const settings = await api.profiles.getSettings();
            if (active && settings?.theme) setTheme(settings.theme);
          } catch {
            // optional settings sync
          }
        }
      } catch {
        clearAuthTokens();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [setTheme]);

  const refreshUser = useCallback(async () => {
    const me = await api.auth.me();
    setUser(me);
    return me;
  }, []);

  const login = useCallback(async (payload) => {
    const data = await api.auth.login(payload);
    setUser(data.user);
    try {
      const settings = await api.profiles.getSettings();
      if (settings?.theme) setTheme(settings.theme);
    } catch {
      // non-fatal
    }
    return data.user;
  }, [setTheme]);

  const register = useCallback(async (payload) => {
    const data = await api.auth.register(payload);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
  }, []);

  const logoutAll = useCallback(async () => {
    await api.auth.logoutAll();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        isAuthenticated: Boolean(user),
        isAdmin: user?.role === "admin",
        login,
        register,
        logout,
        logoutAll,
        refreshUser,
        theme,
        setTheme,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
