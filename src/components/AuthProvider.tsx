"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import * as auth from "@/lib/authClient";
import type { Profile, ProfileInput } from "@/lib/authClient";

interface AuthState {
  token: string | null;
  profile: Profile | null;
  loading: boolean;
  loggedIn: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => void;
  saveProfile: (input: ProfileInput) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // 挂载时恢复登录态（localStorage token → 拉档案）
  useEffect(() => {
    const t = auth.getToken();
    setTokenState(t);
    if (!t) {
      setLoading(false);
      return;
    }
    auth
      .fetchProfile()
      .then((p) => setProfile(p))
      .catch(() => {
        // token 失效：清掉
        auth.clearToken();
        setTokenState(null);
        setProfile(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const t = await auth.login(email, password);
    auth.setToken(t);
    setTokenState(t);
    const p = await auth.fetchProfile();
    setProfile(p);
  }, []);

  const register = useCallback(
    async (email: string, password: string) => {
      await auth.register(email, password);
      await login(email, password); // 注册后自动登录
    },
    [login],
  );

  const logout = useCallback(() => {
    auth.clearToken();
    setTokenState(null);
    setProfile(null);
  }, []);

  const saveProfile = useCallback(async (input: ProfileInput) => {
    const p = await auth.updateProfile(input);
    setProfile(p);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        profile,
        loading,
        loggedIn: !!token,
        login,
        register,
        logout,
        saveProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth 必须在 AuthProvider 内使用");
  return ctx;
}
