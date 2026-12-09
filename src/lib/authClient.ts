// 账号前端：token 存取 + 鉴权/档案 API 封装（客户端）
const TOKEN_KEY = "token";

export interface Profile {
  id: string;
  userId: string;
  name: string;
  college: string | null;
  major: string | null;
  intro: string | null;
}

export interface ProfileInput {
  name: string;
  college?: string;
  major?: string;
  intro?: string;
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data?.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

// 注册（成功仅返回 id/email，随后自动登录）
export async function register(email: string, password: string): Promise<void> {
  await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

// 登录 → 返回 JWT
export async function login(email: string, password: string): Promise<string> {
  const data = await api<{ token: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return data.token;
}

// 拉取当前用户档案（未登录返回 null）
export async function fetchProfile(): Promise<Profile | null> {
  const token = getToken();
  if (!token) return null;
  const data = await api<{ profile: Profile | null }>("/api/profile", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.profile;
}

// 保存档案（upsert）
export async function updateProfile(input: ProfileInput): Promise<Profile> {
  const token = getToken();
  if (!token) throw new Error("未登录");
  const data = await api<{ profile: Profile }>("/api/profile", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  return data.profile;
}
