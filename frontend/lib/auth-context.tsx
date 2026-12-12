"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { authApi } from "./api";
import type { FlashMessage, User } from "./types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  flashes: FlashMessage[];
  addFlash: (flash: Omit<FlashMessage, "id">) => void;
  dismissFlash: (id: string) => void;
  login: (payload: {
    email: string;
    password: string;
    auth_type: "iam" | "root";
    account_id: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [flashes, setFlashes] = useState<FlashMessage[]>([]);

  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (!active) return;
      const savedTheme = localStorage.getItem("r53_dark_mode") === "true";
      setDarkMode(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme);

      const token = localStorage.getItem("r53_session_token");
      if (!token) {
        setLoading(false);
        return;
      }

      authApi
        .me()
        .then((u) => {
          if (active) setUser(u);
        })
        .catch(() => {
          localStorage.removeItem("r53_session_token");
          if (active) setUser(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });

    return () => {
      active = false;
    };
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem("r53_dark_mode", String(next));
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  }, []);

  const dismissFlash = useCallback((id: string) => {
    setFlashes((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const addFlash = useCallback(
    (flash: Omit<FlashMessage, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setFlashes((prev) => [{ ...flash, id }, ...prev].slice(0, 4));
      if (flash.type === "success" || flash.type === "info") {
        setTimeout(() => {
          dismissFlash(id);
        }, 6000);
      }
    },
    [dismissFlash]
  );

  const login = useCallback(
    async (payload: {
      email: string;
      password: string;
      auth_type: "iam" | "root";
      account_id: string;
    }) => {
      const res = await authApi.login(payload);
      localStorage.setItem("r53_session_token", res.token);
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session even if backend call fails
    }
    localStorage.removeItem("r53_session_token");
    setUser(null);
    setFlashes([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        darkMode,
        toggleDarkMode,
        flashes,
        addFlash,
        dismissFlash,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
