"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import SiteNav from "@/components/SiteNav";

type SectionKey = "basic" | "academic" | "contact" | "intro";

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "basic", label: "基础资料" },
  { key: "academic", label: "学术信息" },
  { key: "contact", label: "联系方式" },
  { key: "intro", label: "个人介绍" },
];

const TOGGLEABLE: Record<string, true> = {
  website: true,
  researchDirection: true,
  interests: true,
  skills: true,
  tags: true,
  bio: true,
  motto: true,
  wechat: true,
  email: true,
  phone: true,
  github: true,
};

const FIELDS: Record<SectionKey, { key: string; label: string; placeholder?: string; required?: boolean; area?: boolean }[]> = {
  basic: [
    { key: "name", label: "姓名", required: true },
    { key: "nickname", label: "昵称" },
    { key: "college", label: "学院" },
    { key: "major", label: "专业" },
    { key: "grade", label: "年级", placeholder: "如：2023 级" },
    { key: "intro", label: "一句话介绍" },
  ],
  academic: [
    { key: "researchDirection", label: "研究方向" },
    { key: "interests", label: "兴趣领域", placeholder: "逗号分隔" },
    { key: "skills", label: "技能", placeholder: "逗号分隔" },
    { key: "tags", label: "个人标签", placeholder: "逗号分隔" },
    { key: "website", label: "学术主页 / 个人网站" },
  ],
  contact: [
    { key: "wechat", label: "微信" },
    { key: "email", label: "邮箱" },
    { key: "phone", label: "手机号" },
    { key: "github", label: "GitHub" },
  ],
  intro: [
    { key: "bio", label: "个人简介", area: true },
    { key: "motto", label: "个人宣言", area: true },
  ],
};

const EMPTY_FORM: Record<string, string> = {
  name: "",
  nickname: "",
  college: "",
  major: "",
  grade: "",
  intro: "",
  researchDirection: "",
  interests: "",
  skills: "",
  tags: "",
  website: "",
  wechat: "",
  email: "",
  phone: "",
  github: "",
  bio: "",
  motto: "",
  avatarUrl: "",
};

export default function ProfilePage() {
  const router = useRouter();
  const { loading, loggedIn, logout } = useAuth();
  const [section, setSection] = useState<SectionKey>("basic");
  const [form, setForm] = useState<Record<string, string>>(EMPTY_FORM);
  const [vis, setVis] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !loggedIn) router.replace("/login");
  }, [loading, loggedIn, router]);

  useEffect(() => {
    if (!loggedIn) return;
    const token = localStorage.getItem("token");
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const [p, v] = await Promise.all([
          fetch("/api/profile", { headers: { Authorization: `Bearer ${token}` } }),
          fetch("/api/visibility", { headers: { Authorization: `Bearer ${token}` } }),
        ]);
        const pd = await p.json();
        const vd = await v.json();
        if (cancelled) return;
        const prof = (pd.profile ?? {}) as Record<string, unknown>;
        const next: Record<string, string> = { ...EMPTY_FORM };
        for (const key of Object.keys(EMPTY_FORM)) {
          const val = prof[key];
          next[key] = typeof val === "string" ? val : "";
        }
        setForm(next);
        setVis(vd.fields ?? {});
        setLoaded(true);
      } catch {
        if (!cancelled) setError("资料加载失败，请刷新重试");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn]);

  function setField(key: string, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setStatus("idle");
  }

  function toggleVis(key: string) {
    setVis((v) => ({ ...v, [key]: !v[key] }));
    setStatus("idle");
  }

  async function uploadAvatar(file: File) {
    setError("");
    try {
      const token = localStorage.getItem("token") ?? "";
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "avatar");
      const r = await fetch("/api/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error ?? "头像上传失败");
      setField("avatarUrl", d.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "头像上传失败");
    }
  }

  async function save() {
    setError("");
    if (!form.name.trim()) {
      setError("请填写姓名");
      setStatus("error");
      return;
    }
    setStatus("saving");
    try {
      const token = localStorage.getItem("token") ?? "";
      const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
      const p = await fetch("/api/profile", { method: "PUT", headers, body: JSON.stringify(form) });
      const pd = await p.json();
      if (!p.ok) throw new Error(pd?.error ?? "资料保存失败");
      const v = await fetch("/api/visibility", { method: "PUT", headers, body: JSON.stringify({ fields: vis }) });
      const vd = await v.json();
      if (!v.ok) throw new Error(vd?.error ?? "公开设置保存失败");
      setStatus("saved");
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "保存失败");
    }
  }

  const previewTags = useMemo(
    () => (form.tags || "").split(/[,，]/).map((t) => t.trim()).filter(Boolean).slice(0, 6),
    [form.tags],
  );

  if (loading || !loaded) {
    return (
      <main className="min-h-screen bg-[#0B1B33] text-white">
        <SiteNav />
        <div className="mx-auto max-w-5xl px-4 pt-24 text-sm text-white/60">加载中…</div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0B1B33] text-white">
      <SiteNav />
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-24">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">个人中心</h1>
          <div className="flex items-center gap-2">
            <Link href="/projects" className="rounded-full bg-white/10 px-4 py-2 text-sm text-white/80 transition hover:bg-white/20">
              管理项目
            </Link>
            <Link
              href="/site"
              className="rounded-full bg-white/10 px-4 py-2 text-sm text-white/80 transition hover:bg-white/20"
            >
              查看主页
            </Link>
            <button onClick={logout} className="rounded-full px-4 py-2 text-sm text-white/50 hover:text-white/80">
              退出
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[220px_1fr_280px]">
          {/* 分区导航 */}
          <div className="flex gap-1 overflow-x-auto md:flex-col">
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                onClick={() => setSection(s.key)}
                className={`shrink-0 rounded-xl px-4 py-2 text-left text-sm transition ${
                  section === s.key ? "bg-[#2F6FED] text-white" : "bg-white/5 text-white/70 hover:bg-white/10"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {/* 表单 */}
          <div className="rounded-2xl bg-white/5 p-4">
            {section === "basic" && (
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 text-lg">
                  {form.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={form.avatarUrl} alt="头像" className="h-full w-full object-cover" />
                  ) : (
                    (form.name || "我").slice(0, 1)
                  )}
                </div>
                <div>
                  <input
                    ref={avatarRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadAvatar(f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    onClick={() => avatarRef.current?.click()}
                    className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/80 hover:bg-white/20"
                  >
                    上传头像
                  </button>
                  <p className="mt-1 text-[11px] text-white/40">真实上传，不使用假图片</p>
                </div>
              </div>
            )}

            <div className="grid gap-3">
              {FIELDS[section].map((f) => {
                const toggleable = TOGGLEABLE[f.key] === true;
                return (
                  <label key={f.key} className="block">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white/60">
                        {f.label}
                        {f.required && <span className="text-red-400"> *</span>}
                      </span>
                      {toggleable && (
                        <button
                          type="button"
                          onClick={() => toggleVis(f.key)}
                          className={`rounded-full px-2 py-0.5 text-[11px] ${
                            vis[f.key] ? "bg-emerald-600/80 text-white" : "bg-white/10 text-white/50"
                          }`}
                        >
                          {vis[f.key] ? "公开" : "私密"}
                        </button>
                      )}
                    </div>
                    {f.area ? (
                      <textarea
                        value={form[f.key] ?? ""}
                        onChange={(e) => setField(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        rows={3}
                        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#2F6FED]"
                      />
                    ) : (
                      <input
                        value={form[f.key] ?? ""}
                        onChange={(e) => setField(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#2F6FED]"
                      />
                    )}
                  </label>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-3">
              <button
                onClick={save}
                disabled={status === "saving"}
                className="rounded-full bg-[#2F6FED] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#1E5BD8] disabled:opacity-60"
              >
                {status === "saving" ? "保存中…" : "保存"}
              </button>
              {status === "saved" && <span className="text-sm text-emerald-400">已保存</span>}
              {status === "error" && <span className="text-sm text-red-400">{error || "保存失败"}</span>}
            </div>
          </div>

          {/* 预览 */}
          <div className="rounded-2xl bg-white/5 p-4">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-white/40">主页预览</div>
            <div className="text-xl font-bold">{form.name || "你的姓名"}</div>
            <div className="mt-0.5 text-sm text-white/60">
              {[form.college, form.major, form.grade].filter(Boolean).join(" · ") || "学院 · 专业"}
            </div>
            {form.intro && <p className="mt-2 text-sm text-white/70">{form.intro}</p>}
            {previewTags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {previewTags.map((t) => (
                  <span key={t} className="rounded-full bg-[#2F6FED]/20 px-2 py-0.5 text-[11px] text-[#8FB4FF]">
                    {t}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-3 space-y-1 text-xs text-white/50">
              {vis.researchDirection && form.researchDirection && <div>研究方向：{form.researchDirection}</div>}
              {vis.skills && form.skills && <div>技能：{form.skills}</div>}
              {vis.wechat && form.wechat && <div>微信：{form.wechat}</div>}
              {vis.email && form.email && <div>邮箱：{form.email}</div>}
              {vis.github && form.github && <div>GitHub：{form.github}</div>}
              {vis.website && form.website && <div>网站：{form.website}</div>}
            </div>
            <p className="mt-3 border-t border-white/10 pt-2 text-[11px] text-white/30">
              私密字段不会出现在访客主页（服务端白名单控制）。
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
