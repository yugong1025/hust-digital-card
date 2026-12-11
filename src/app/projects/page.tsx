"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import SiteNav from "@/components/SiteNav";

type Project = {
  id: string;
  title: string;
  category: string;
  description: string;
  startDate: string;
  endDate: string;
  role: string;
  imageUrl: string;
  externalUrl: string;
  sortOrder: number;
  isPublic: boolean;
};

const CATEGORIES = ["科研项目", "学科竞赛", "创新创业", "学生工作", "公益实践", "个人创作", "其他"];

const newProject = (order: number): Project => ({
  id: `new-${Date.now()}-${order}`,
  title: "",
  category: "科研项目",
  description: "",
  startDate: "",
  endDate: "",
  role: "",
  imageUrl: "",
  externalUrl: "",
  sortOrder: order,
  isPublic: false,
});

export default function ProjectsPage() {
  const router = useRouter();
  const { loading, loggedIn } = useAuth();
  const [items, setItems] = useState<Project[]>([]);
  const [editing, setEditing] = useState<Project | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const coverRef = useRef<HTMLInputElement>(null);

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
        const r = await fetch("/api/projects", { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json();
        if (cancelled) return;
        setItems(
          (d.items ?? []).map((p: Record<string, unknown>) => ({
            id: String(p.id),
            title: String(p.title ?? ""),
            category: String(p.category ?? "其他"),
            description: String(p.description ?? ""),
            startDate: String(p.startDate ?? ""),
            endDate: String(p.endDate ?? ""),
            role: String(p.role ?? ""),
            imageUrl: String(p.imageUrl ?? ""),
            externalUrl: String(p.externalUrl ?? ""),
            sortOrder: Number(p.sortOrder ?? 0),
            isPublic: p.isPublic === true,
          })),
        );
        setLoaded(true);
      } catch {
        if (!cancelled) setError("项目加载失败，请刷新重试");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loggedIn]);

  async function saveAll(next: Project[]) {
    const token = localStorage.getItem("token") ?? "";
    setStatus("saving");
    setError("");
    try {
      const payload = next.map((p, i) => ({
        id: p.id.startsWith("new-") ? undefined : p.id,
        title: p.title,
        category: p.category,
        description: p.description || null,
        startDate: p.startDate || null,
        endDate: p.endDate || null,
        role: p.role || null,
        imageUrl: p.imageUrl || null,
        externalUrl: p.externalUrl || null,
        sortOrder: i,
        isPublic: p.isPublic,
      }));
      const r = await fetch("/api/projects", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ items: payload }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error ?? "保存失败");
      setItems(
        (d.items ?? []).map((p: Record<string, unknown>) => ({
          id: String(p.id),
          title: String(p.title ?? ""),
          category: String(p.category ?? "其他"),
          description: String(p.description ?? ""),
          startDate: String(p.startDate ?? ""),
          endDate: String(p.endDate ?? ""),
          role: String(p.role ?? ""),
          imageUrl: String(p.imageUrl ?? ""),
          externalUrl: String(p.externalUrl ?? ""),
          sortOrder: Number(p.sortOrder ?? 0),
          isPublic: p.isPublic === true,
        })),
      );
      setStatus("saved");
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "保存失败");
    }
  }

  function saveEdit() {
    if (!editing) return;
    if (!editing.title.trim()) {
      setError("请填写项目名称");
      return;
    }
    const next = items.some((p) => p.id === editing.id)
      ? items.map((p) => (p.id === editing.id ? editing : p))
      : [...items, editing];
    setItems(next);
    setEditing(null);
    saveAll(next);
  }

  function remove(id: string) {
    const next = items.filter((p) => p.id !== id);
    setItems(next);
    saveAll(next);
  }

  function move(id: string, dir: -1 | 1) {
    const i = items.findIndex((p) => p.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
    saveAll(next);
  }

  async function uploadCover(file: File) {
    if (!editing) return;
    setError("");
    try {
      const token = localStorage.getItem("token") ?? "";
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "showcase");
      const r = await fetch("/api/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d?.error ?? "封面上传失败");
      setEditing({ ...editing, imageUrl: d.url });
    } catch (e) {
      setError(e instanceof Error ? e.message : "封面上传失败");
    }
  }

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
          <h1 className="text-2xl font-bold">项目管理</h1>
          <div className="flex items-center gap-2">
            <Link href="/profile" className="rounded-full bg-white/10 px-4 py-2 text-sm text-white/80 hover:bg-white/20">
              返回档案
            </Link>
            <button
              onClick={() => setEditing(newProject(items.length))}
              className="rounded-full bg-[#2F6FED] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E5BD8]"
            >
              新建项目
            </button>
          </div>
        </div>

        {status === "saved" && <p className="mb-2 text-sm text-emerald-400">已保存</p>}
        {status === "error" && <p className="mb-2 text-sm text-red-400">{error || "保存失败"}</p>}

        {items.length === 0 ? (
          <div className="rounded-2xl bg-white/5 p-8 text-center text-sm text-white/50">
            还没有项目。点击「新建项目」，添加科研、竞赛、创新或实践经历。
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((p, i) => (
              <div key={p.id} className="flex items-center gap-3 rounded-xl bg-white/5 p-3">
                {p.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.imageUrl} alt="" className="h-12 w-16 shrink-0 rounded object-cover" />
                ) : (
                  <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded bg-white/10 text-[10px] text-white/40">
                    无封面
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-semibold">{p.title}</span>
                    <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/60">{p.category}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${p.isPublic ? "bg-emerald-600/70 text-white" : "bg-white/10 text-white/50"}`}>
                      {p.isPublic ? "公开" : "私密"}
                    </span>
                  </div>
                  <div className="truncate text-xs text-white/50">
                    {[p.startDate, p.endDate].filter(Boolean).join(" ~ ")}
                    {p.role ? ` · ${p.role}` : ""}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button onClick={() => move(p.id, -1)} disabled={i === 0} className="rounded px-1.5 py-1 text-xs text-white/50 disabled:opacity-20">↑</button>
                  <button onClick={() => move(p.id, 1)} disabled={i === items.length - 1} className="rounded px-1.5 py-1 text-xs text-white/50 disabled:opacity-20">↓</button>
                  <button onClick={() => setEditing(p)} className="rounded px-2 py-1 text-xs text-[#8FB4FF] hover:bg-white/10">编辑</button>
                  <button onClick={() => remove(p.id)} className="rounded px-2 py-1 text-xs text-red-400 hover:bg-white/10">删除</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 编辑弹窗 */}
        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#0F2342] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-bold">{items.some((p) => p.id === editing.id) ? "编辑项目" : "新建项目"}</h2>
                <button onClick={() => setEditing(null)} className="text-sm text-white/50 hover:text-white">关闭</button>
              </div>
              <div className="grid gap-3">
                <label className="block text-xs text-white/60">
                  项目名称 *
                  <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[#2F6FED]" />
                </label>
                <label className="block text-xs text-white/60">
                  类别
                  <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0F2342] px-3 py-2 text-sm text-white outline-none">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block text-xs text-white/60">
                  简介 / 成果
                  <textarea rows={3} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[#2F6FED]" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs text-white/60">
                    开始（YYYY-MM）
                    <input placeholder="2025-01" value={editing.startDate} onChange={(e) => setEditing({ ...editing, startDate: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />
                  </label>
                  <label className="block text-xs text-white/60">
                    结束（YYYY-MM）
                    <input placeholder="2025-06" value={editing.endDate} onChange={(e) => setEditing({ ...editing, endDate: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />
                  </label>
                </div>
                <label className="block text-xs text-white/60">
                  担任角色
                  <input value={editing.role} onChange={(e) => setEditing({ ...editing, role: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />
                </label>
                <label className="block text-xs text-white/60">
                  相关链接
                  <input placeholder="https://…" value={editing.externalUrl} onChange={(e) => setEditing({ ...editing, externalUrl: e.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none" />
                </label>
                <div className="flex items-center gap-2">
                  <input ref={coverRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCover(f); e.target.value = ""; }} />
                  <button onClick={() => coverRef.current?.click()} className="rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/80 hover:bg-white/20">上传封面</button>
                  {editing.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={editing.imageUrl} alt="" className="h-8 w-12 rounded object-cover" />
                  )}
                </div>
                <label className="flex items-center gap-2 text-sm text-white/70">
                  <input type="checkbox" checked={editing.isPublic} onChange={(e) => setEditing({ ...editing, isPublic: e.target.checked })} />
                  公开到个人主页
                </label>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setEditing(null)} className="rounded-full px-4 py-2 text-sm text-white/60 hover:text-white">取消</button>
                <button onClick={saveEdit} className="rounded-full bg-[#2F6FED] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E5BD8]">保存</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
