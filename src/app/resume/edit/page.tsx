"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { getToken } from "@/lib/authClient";
import type { Experience, Education, Project } from "@/lib/resume";
import SiteNav from "@/components/SiteNav";

const inputCls =
  "rounded-lg bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-white/40 focus:ring-2 focus:ring-[#2F6FED]";

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-base font-semibold">{title}</h2>
      {hint && <span className="text-xs text-white/40">{hint}</span>}
    </div>
  );
}

function AddButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-dashed border-white/25 px-3 py-2 text-sm text-white/60 transition hover:border-[#2F6FED] hover:text-white"
    >
      + {label}
    </button>
  );
}

function DelButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="shrink-0 self-start rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/50 transition hover:bg-red-500/60 hover:text-white"
    >
      删除
    </button>
  );
}

export default function ResumeEditPage() {
  const router = useRouter();
  const { loading, loggedIn, logout } = useAuth();

  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");
  const [education, setEducation] = useState<Education[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // 未登录 → /login
  useEffect(() => {
    if (!loading && !loggedIn) router.replace("/login");
  }, [loading, loggedIn, router]);

  // 回填已有素材
  useEffect(() => {
    if (!loggedIn) return;
    const token = getToken();
    fetch("/api/resume", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (d?.resume) {
          setExperiences(d.resume.experiences ?? []);
          setSkills(d.resume.skills ?? []);
          setEducation(d.resume.education ?? []);
          setProjects(d.resume.projects ?? []);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [loggedIn]);

  // 经历
  const addExp = () => setExperiences((p) => [...p, { title: "", org: "", start: "", end: null, description: "" }]);
  const updExp = (i: number, k: keyof Experience, v: string) =>
    setExperiences((p) => p.map((e, idx) => (idx === i ? { ...e, [k]: v } : e)));
  const delExp = (i: number) => setExperiences((p) => p.filter((_, idx) => idx !== i));

  // 技能（逗号/回车添加）
  const addSkill = () => {
    const parts = skillInput.split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean);
    if (parts.length) setSkills((p) => Array.from(new Set([...p, ...parts])));
    setSkillInput("");
  };
  const delSkill = (s: string) => setSkills((p) => p.filter((x) => x !== s));

  // 教育
  const addEdu = () => setEducation((p) => [...p, { school: "", degree: "", major: "", start: "", end: "" }]);
  const updEdu = (i: number, k: keyof Education, v: string) =>
    setEducation((p) => p.map((e, idx) => (idx === i ? { ...e, [k]: v } : e)));
  const delEdu = (i: number) => setEducation((p) => p.filter((_, idx) => idx !== i));

  // 项目
  const addProj = () => setProjects((p) => [...p, { name: "", description: "" }]);
  const updProj = (i: number, k: keyof Project, v: string) =>
    setProjects((p) => p.map((e, idx) => (idx === i ? { ...e, [k]: v } : e)));
  const delProj = (i: number) => setProjects((p) => p.filter((_, idx) => idx !== i));

  async function save() {
    setError("");
    setSaved(false);
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    // 过滤空条目（后端要求经历需 title+start、项目需 name）
    const exp = experiences.filter((e) => e.title.trim() && e.start.trim());
    const sk = skills.filter((s) => s.trim());
    const edu = education.filter(
      (e) => (e.school ?? "").trim() || (e.degree ?? "").trim() || (e.major ?? "").trim(),
    );
    const proj = projects.filter((p) => p.name.trim());
    setSaving(true);
    try {
      const res = await fetch("/api/resume", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ experiences: exp, skills: sk, education: edu, projects: proj }),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      } else {
        const d = await res.json().catch(() => ({}));
        setError(d?.error || "保存失败，请重试");
      }
    } catch {
      setError("网络错误，请重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0B1B33] px-6 pt-20 pb-10 text-white">
      <SiteNav />
      <div className="mx-auto max-w-2xl">
        {/* 顶栏 */}
        <div className="flex items-center justify-between">
          <Link href="/resume3d" className="text-sm text-white/50 transition hover:text-white/80">
            ← 返回 3D 简历
          </Link>
          <button
            onClick={() => {
              logout();
              router.replace("/login");
            }}
            className="rounded-full bg-white/10 px-4 py-1.5 text-sm text-white/70 transition hover:bg-white/20"
          >
            登出
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">简历素材</h1>
            <p className="mt-1 text-sm text-white/50">
              填写经历/技能/教育/项目，保存后 3D 简历会自动判型排版。
            </p>
          </div>
          <button
            onClick={save}
            disabled={saving}
            className="rounded-lg bg-[#2F6FED] px-5 py-2.5 text-sm font-semibold transition hover:bg-[#1E5BD8] disabled:opacity-60"
          >
            {saving ? "保存中…" : "保存"}
          </button>
        </div>

        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        {saved && <p className="mt-3 text-sm text-emerald-400">已保存 ✓ 去 3D 简历查看效果</p>}
        {loaded && (
          <div className="mt-6 flex flex-col gap-8">
            {/* 经历 */}
            <section className="rounded-2xl bg-white/10 p-5 backdrop-blur">
              <SectionTitle title="经历" hint="start 必填；end 留空 = 至今" />
              <div className="flex flex-col gap-4">
                {experiences.map((e, i) => (
                  <div key={i} className="flex gap-2 rounded-xl bg-black/20 p-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex gap-2">
                        <input
                          className={inputCls + " flex-1"}
                          placeholder="职位 / 头衔（必填）"
                          value={e.title}
                          onChange={(ev) => updExp(i, "title", ev.target.value)}
                        />
                        <input
                          className={inputCls + " flex-1"}
                          placeholder="组织 / 公司"
                          value={e.org ?? ""}
                          onChange={(ev) => updExp(i, "org", ev.target.value)}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="month"
                          className={inputCls + " flex-1"}
                          value={e.start}
                          onChange={(ev) => updExp(i, "start", ev.target.value)}
                        />
                        <span className="text-white/40">至</span>
                        <input
                          type="month"
                          className={inputCls + " flex-1"}
                          value={e.end ?? ""}
                          onChange={(ev) => updExp(i, "end", ev.target.value)}
                        />
                        <span className="shrink-0 text-xs text-white/40">留空=至今</span>
                      </div>
                      <textarea
                        className={inputCls + " resize-none"}
                        placeholder="一句话描述"
                        rows={2}
                        value={e.description ?? ""}
                        onChange={(ev) => updExp(i, "description", ev.target.value)}
                      />
                    </div>
                    <DelButton onClick={() => delExp(i)} />
                  </div>
                ))}
                <AddButton onClick={addExp} label="添加经历" />
              </div>
            </section>

            {/* 技能 */}
            <section className="rounded-2xl bg-white/10 p-5 backdrop-blur">
              <SectionTitle title="技能" hint="逗号或回车添加" />
              <div className="flex flex-wrap gap-2">
                {skills.map((s) => (
                  <span
                    key={s}
                    className="group flex items-center gap-1 rounded-full bg-[#2F6FED]/20 px-3 py-1 text-sm text-[#8FB4FF]"
                  >
                    {s}
                    <button
                      type="button"
                      onClick={() => delSkill(s)}
                      className="text-white/40 transition hover:text-white"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <input
                className={inputCls + " mt-3 w-full"}
                placeholder="输入技能后回车（如 TypeScript, Next.js）"
                value={skillInput}
                onChange={(ev) => setSkillInput(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === ",") {
                    ev.preventDefault();
                    addSkill();
                  }
                }}
              />
            </section>

            {/* 教育 */}
            <section className="rounded-2xl bg-white/10 p-5 backdrop-blur">
              <SectionTitle title="教育" hint="至少填一项即可" />
              <div className="flex flex-col gap-4">
                {education.map((e, i) => (
                  <div key={i} className="flex gap-2 rounded-xl bg-black/20 p-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex gap-2">
                        <input
                          className={inputCls + " flex-1"}
                          placeholder="学校"
                          value={e.school ?? ""}
                          onChange={(ev) => updEdu(i, "school", ev.target.value)}
                        />
                        <input
                          className={inputCls + " flex-1"}
                          placeholder="学历（如本科）"
                          value={e.degree ?? ""}
                          onChange={(ev) => updEdu(i, "degree", ev.target.value)}
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          className={inputCls + " flex-1"}
                          placeholder="专业"
                          value={e.major ?? ""}
                          onChange={(ev) => updEdu(i, "major", ev.target.value)}
                        />
                        <input
                          type="month"
                          className={inputCls + " flex-1"}
                          value={e.start ?? ""}
                          onChange={(ev) => updEdu(i, "start", ev.target.value)}
                        />
                        <input
                          type="month"
                          className={inputCls + " flex-1"}
                          value={e.end ?? ""}
                          onChange={(ev) => updEdu(i, "end", ev.target.value)}
                        />
                      </div>
                    </div>
                    <DelButton onClick={() => delEdu(i)} />
                  </div>
                ))}
                <AddButton onClick={addEdu} label="添加教育" />
              </div>
            </section>

            {/* 项目 */}
            <section className="rounded-2xl bg-white/10 p-5 backdrop-blur">
              <SectionTitle title="项目" hint="name 必填" />
              <div className="flex flex-col gap-4">
                {projects.map((p, i) => (
                  <div key={i} className="flex gap-2 rounded-xl bg-black/20 p-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <input
                        className={inputCls}
                        placeholder="项目名（必填）"
                        value={p.name}
                        onChange={(ev) => updProj(i, "name", ev.target.value)}
                      />
                      <textarea
                        className={inputCls + " resize-none"}
                        placeholder="项目简介"
                        rows={2}
                        value={p.description ?? ""}
                        onChange={(ev) => updProj(i, "description", ev.target.value)}
                      />
                    </div>
                    <DelButton onClick={() => delProj(i)} />
                  </div>
                ))}
                <AddButton onClick={addProj} label="添加项目" />
              </div>
            </section>

            {/* 底部保存 */}
            <button
              onClick={save}
              disabled={saving}
              className="rounded-lg bg-[#2F6FED] py-3 text-sm font-semibold transition hover:bg-[#1E5BD8] disabled:opacity-60"
            >
              {saving ? "保存中…" : "保存简历素材"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
