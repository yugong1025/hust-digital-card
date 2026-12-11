"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import SiteNav from "@/components/SiteNav";

export default function ProfilePage() {
  const router = useRouter();
  const { profile, loading, loggedIn, saveProfile, logout } = useAuth();

  const [name, setName] = useState("");
  const [college, setCollege] = useState("");
  const [major, setMajor] = useState("");
  const [intro, setIntro] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  // 未登录 → 登录页
  useEffect(() => {
    if (!loading && !loggedIn) router.replace("/login");
  }, [loading, loggedIn, router]);

  // 档案回填
  useEffect(() => {
    if (profile) {
      setName(profile.name || "");
      setCollege(profile.college || "");
      setMajor(profile.major || "");
      setIntro(profile.intro || "");
    }
  }, [profile]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    if (!name.trim()) {
      setError("请填写姓名");
      return;
    }
    setBusy(true);
    try {
      await saveProfile({
        name: name.trim(),
        college: college.trim() || undefined,
        major: major.trim() || undefined,
        intro: intro.trim() || undefined,
      });
      setSaved(true);
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "保存失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  function doLogout() {
    logout();
    router.replace("/login");
  }

  return (
    <main className="min-h-screen bg-[#0B1B33] px-6 pt-20 pb-10 text-white">
      <SiteNav />
      <div className="mx-auto max-w-lg">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-sm text-white/50 transition hover:text-white/80">
            ← 返回名片
          </Link>
          <button
            onClick={doLogout}
            className="rounded-full bg-white/10 px-4 py-1.5 text-sm text-white/70 transition hover:bg-white/20"
          >
            登出
          </button>
        </div>

        <div className="mt-6 rounded-2xl bg-white/10 p-7 shadow-2xl backdrop-blur">
          <h1 className="text-xl font-bold">我的档案</h1>
          <p className="mt-1 text-sm text-white/60">填写后，名片顶部会显示你的真实姓名与学院。</p>

          <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm text-white/60">
              姓名 <span className="text-red-400">*</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="你的姓名"
                className="rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-white/60">
              学院
              <input
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="如：计算机科学与技术学院"
                className="rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-white/60">
              专业
              <input
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                placeholder="如：软件工程"
                className="rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-white/60">
              一句话介绍
              <textarea
                value={intro}
                onChange={(e) => setIntro(e.target.value)}
                placeholder="用一句话介绍自己"
                rows={3}
                className="resize-none rounded-lg bg-black/30 px-3 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]"
              />
            </label>

            {error && <p className="text-sm text-red-400">{error}</p>}
            {saved && <p className="text-sm text-emerald-400">已保存 ✓</p>}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 rounded-lg bg-[#2F6FED] py-2.5 text-sm font-semibold transition hover:bg-[#1E5BD8] disabled:opacity-60"
            >
              {busy ? "保存中…" : "保存档案"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
