import { createContext, useCallback, useContext, useEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api, AUTH_EXPIRED_EVENT, ensureCsrf } from "@/lib/api";
import { keys } from "@/hooks/queries";
import { forgetActingPatient } from "@/lib/acting-patient-store";
import type { User, Wrapped } from "@/types/api";

type RegisterInput = { name: string; email: string; password: string; password_confirmation: string };

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, remember?: boolean) => Promise<User>;
  register: (data: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<unknown>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchMe(): Promise<User | null> {
  try {
    return (await api.get<Wrapped<User>>("/me")).data.data;
  } catch (error) {
    if (error instanceof AxiosError && error.response?.status === 401) return null;
    throw error;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: user = null, isLoading } = useQuery({ queryKey: keys.me, queryFn: fetchMe, staleTime: 60_000, retry: false });

  const setUser = useCallback((next: User | null) => qc.setQueryData(keys.me, next), [qc]);

  useEffect(() => {
    const onExpired = (e: Event) => {
      const reason = (e as CustomEvent<string | undefined>).detail;
      // A plain expiry says nothing; a reason such as "deactivated" is worth telling.
      if (reason && reason !== "Unauthenticated.") toast.error(reason);
      qc.clear();
      forgetActingPatient();
      setUser(null);
      navigate("/login", { replace: true });
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [qc, navigate, setUser]);

  const login = useCallback(async (email: string, password: string, remember = false) => {
    await ensureCsrf();
    const next = (await api.post<Wrapped<User>>("/auth/login", { email, password, remember })).data.data;
    setUser(next);
    return next;
  }, [setUser]);

  const register = useCallback(async (data: RegisterInput) => {
    await ensureCsrf();
    const next = (await api.post<Wrapped<User>>("/auth/register", data)).data.data;
    setUser(next);
    return next;
  }, [setUser]);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      await qc.cancelQueries();
      qc.clear();
      setUser(null);
      navigate("/login", { replace: true });
    }
  }, [qc, navigate, setUser]);

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: keys.me }), [qc]);

  return (
    <AuthContext.Provider value={{ user, loading: isLoading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** The signed-in user; only call inside routes guarded by <RequireRole>. */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error("useUser called without a signed-in user");
  return user;
}
