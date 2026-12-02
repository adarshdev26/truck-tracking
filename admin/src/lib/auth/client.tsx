"use client";

import { createContext, useContext, useState, ReactNode } from "react";

export interface AdminUser {
  userId: string;
  username: string;
  role: "ADMIN" | "DRIVER";
}

interface AuthContextType {
  user: AdminUser | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = "admin_auth_token";
const USER_STORAGE_KEY = "admin_auth_user";

function getInitialAuth() {
  if (typeof window === "undefined") {
    return { user: null, token: null, isLoading: true };
  }
  const storedToken = localStorage.getItem(STORAGE_KEY);
  const storedUser = localStorage.getItem(USER_STORAGE_KEY);
  if (storedToken && storedUser) {
    try {
      return { user: JSON.parse(storedUser), token: storedToken, isLoading: false };
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }
  return { user: null, token: null, isLoading: false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const initialAuth = getInitialAuth();
  const [user, setUser] = useState<AdminUser | null>(initialAuth.user);
  const [token, setToken] = useState<string | null>(initialAuth.token);
  const [isLoading] = useState(initialAuth.isLoading);

  const login = async (username: string, password: string) => {
    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await response.json();

      if (!data.success) {
        return { success: false, error: data.error || "Login failed" };
      }

      if (data.user.role !== "ADMIN") {
        return { success: false, error: "Admin account required" };
      }

      localStorage.setItem(STORAGE_KEY, data.token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);

      return { success: true };
    } catch {
      return { success: false, error: "Network error. Please try again." };
    }
  };

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        logout,
        isAuthenticated: !!token && !!user,
        isAdmin: user?.role === "ADMIN",
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export function getAuthHeaders(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}