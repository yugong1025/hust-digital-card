"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import SiteNav from "@/components/SiteNav";

export default function LoginPage() {
  const router = useRouter();
  const { loggedIn, loading, login, register } = useAuth();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // 已登录 → 直接进档案
  useEffect(() => {
    if (!loading && loggedIn) router.replace("/profile");
  }, [loading, loggedIn, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email || !password) {
      setError("请填写邮箱和密码");
      return;
    }
    if (mode === "register" && password.length < 8) {
      setError("密码至少 8 位");
      return;
    }
    if (mode === "register" && password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password);
      }
      router.replace("/profile");
    } catch (e) {
      setError(e instanceof Error ? e.message : "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  function switchMode(m: "login" | "register") {
    setMode(m);
    setError("");
    setConfirm("");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0B1B33] px-6 text-white">
      <SiteNav />
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-6 inline-block text-sm text-white/50 transition hover:text-white/80">
          ← 返回名片
        </Link>
        <div className="rounded-2xl bg-white/10 p-7 shadow-2xl backdrop-blur">
          <h1 className="text-xl font-bold">华科数字身份名片</h1>
          <p className="mt-1 text-sm text-white/60">
            {mode === "login" ? "登录你的账号" : "注册新账号"}
          </p>

          {/* 登录/注册切换 */}
          <div className="mt-5 flex rounded-lg bg-black/30 p-1 text-sm">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`flex-1 rounded-md py-1.5 font-medium transition ${
                  mode === m ? "bg-[#2F6FED] text-white" : "text-white/60 hover:text-white"
                }`}
              >
                {m === "login" ? "登录" : "注册"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="邮箱"
              autoComplete="email"
              className="rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "register" ? "密码（至少 8 位）" : "密码"}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              className="rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
            />
            {mode === "register" && (
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="确认密码"
                autoComplete="new-password"
                className="rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
              />
            )}

            {error && <p className="text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 rounded-lg bg-[#2F6FED] py-2.5 text-sm font-semibold transition hover:bg-[#1E5BD8] disabled:opacity-60"
            >
              {busy ? "请稍候…" : mode === "login" ? "登录" : "注册并登录"}
            </button>
          </form>

          {mode === "register" && (
            <p className="mt-3 text-xs text-white/50">注册成功后将自动登录并跳转到档案填写。</p>
          )}
        </div>
      </div>
    </main>
  );
}
