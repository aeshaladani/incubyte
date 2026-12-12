import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { authApi, configureApiAuth } from "../lib/apiClient";
import type { AuthResponse, User } from "../types/api";

const STORAGE_KEY = "stagepass_auth";

interface StoredAuth {
  user: User;
  token: string;
}

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (name: string, email: string, password: string) => Promise<AuthResponse>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredAuth(): StoredAuth | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "token" in parsed &&
      "user" in parsed &&
      typeof (parsed as StoredAuth).token === "string"
    ) {
      return parsed as StoredAuth;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredAuth(auth: StoredAuth | null): void {
  try {
    if (!auth) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
    }
  } catch {
    // Ignore storage errors in restricted environments.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<StoredAuth | null>(() => readStoredAuth());
  const tokenRef = useRef<string | null>(auth?.token ?? null);
  tokenRef.current = auth?.token ?? null;

  const persistAuth = useCallback((next: StoredAuth | null) => {
    tokenRef.current = next?.token ?? null;
    writeStoredAuth(next);
    setAuth(next);
  }, []);

  const logout = useCallback(() => {
    persistAuth(null);
  }, [persistAuth]);

  // Configure synchronously during render so initial queries have the token and 401 handler.
  configureApiAuth(
    () => tokenRef.current,
    () => {
      logout();
    },
  );

  useEffect(() => {
    configureApiAuth(() => tokenRef.current, logout);
  }, [logout]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthResponse> => {
      const response = await authApi.login({ email, password });
      persistAuth({ user: response.user, token: response.token });
      return response;
    },
    [persistAuth],
  );

  const register = useCallback(
    async (name: string, email: string, password: string): Promise<AuthResponse> => {
      const response = await authApi.register({ name, email, password });
      persistAuth({ user: response.user, token: response.token });
      return response;
    },
    [persistAuth],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: auth?.user ?? null,
      token: auth?.token ?? null,
      isAuthenticated: auth !== null,
      isAdmin: auth?.user.role === "ADMIN",
      login,
      register,
      logout,
    }),
    [auth, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
