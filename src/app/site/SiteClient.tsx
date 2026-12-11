"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { getToken } from "@/lib/authClient";
import type { Experience, Education, Project, ResumeInput } from "@/lib/resume";

type PublicProfile = {
  name: string;
  college: string | null;
  major: string | null;
  intro: string | null;
  researchDirection?: string | null;
  interests?: string | null;
  skills?: string | null;
  tags?: string | null;
  motto?: string | null;
};

type PublicProject = {
  id: string;
  title: string;
  category: string;
  description?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  role?: string | null;
  imageUrl?: string | null;
  externalUrl?: string | null;
  sortOrder: number;
};

type SectionKey = "intro" | "education" | "experience" | "skills" | "projects";

interface SceneConfig {
  key: string;
  label: string;
  order: SectionKey[];
  educationLabel?: string;
  skillLabel?: string;
}

const SCENES: SceneConfig[] = [
  { key: "job", label: "求职", order: ["education", "experience", "skills", "projects"] },
  { key: "academic", label: "学术", order: ["education", "projects", "experience"], educationLabel: "教育 / 研究方向" },
  { key: "social", label: "交友", order: ["intro", "skills", "experience"], skillLabel: "兴趣" },
  { key: "club", label: "社团", order: ["projects", "experience", "education"] },
];

const SECTION_LABELS: Record<SectionKey, string> = {
  intro: "一句话介绍",
  education: "教育",
  experience: "经历",
  skills: "技能",
  projects: "项目",
};

export function SiteClient({ targetUserId }: { targetUserId: string | null }) {
  const { profile: myProfile, loggedIn, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [resume, setResume] = useState<ResumeInput | null>(null);
  const [projectsRaw, setProjectsRaw] = useState<PublicProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scene, setScene] = useState("job");

  // 是否本人（登录且查看自己的网站）
  const isOwner = loggedIn && !!myProfile && (!targetUserId || myProfile.userId === targetUserId);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (isOwner) {
          // 本人：完整档案（含新字段）+ 简历 + 项目
          const token = getToken();
          const [pr, rr, pj] = await Promise.all([
            fetch("/api/profile", { headers: { Authorization: `Bearer ${token}` } }),
            fetch("/api/resume", { headers: { Authorization: `Bearer ${token}` } }),
            fetch("/api/projects", { headers: { Authorization: `Bearer ${token}` } }),
          ]);
          const prd = await pr.json();
          const rd = await rr.json();
          const pjd = await pj.json();
          if (!rr.ok) throw new Error(rd?.error || "加载失败");
          if (!cancelled) {
            const p = (prd.profile ?? {}) as Record<string, unknown>;
            setProfile({
              name: String(p.name ?? myProfile!.name),
              college: typeof p.college === "string" ? p.college : myProfile!.college,
              major: typeof p.major === "string" ? p.major : myProfile!.major,
              intro: typeof p.intro === "string" ? p.intro : myProfile!.intro,
              researchDirection: typeof p.researchDirection === "string" ? p.researchDirection : null,
              interests: typeof p.interests === "string" ? p.interests : null,
              skills: typeof p.skills === "string" ? p.skills : null,
              tags: typeof p.tags === "string" ? p.tags : null,
              motto: typeof p.motto === "string" ? p.motto : null,
            });
            setResume(rd.resume ?? null);
            setProjectsRaw(pjd.items ?? []);
          }
        } else if (targetUserId) {
          // 访客：公开接口
          const res = await fetch(`/api/site?userId=${encodeURIComponent(targetUserId)}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || "加载失败");
          if (!cancelled) {
            setProfile(data.profile ?? null);
            setResume(data.resume ?? null);
            setProjectsRaw(data.projects ?? []);
          }
        } else {
          if (!cancelled) {
            setProfile(null);
            setResume(null);
          }
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [authLoading, isOwner, targetUserId, myProfile]);

  const activeScene = SCENES.find((s) => s.key === scene) ?? SCENES[0];

  if (authLoading || loading) {
    return (
      <main className="min-h-screen bg-[#0B1B33] flex items-center justify-center text-white/60">
        加载中…
      </main>
    );
  }

  // 未登录且无目标用户 → 引导登录
  if (!isOwner && !targetUserId) {
    return (
      <main className="min-h-screen bg-[#0B1B33] px-6 py-16 text-white flex flex-col items-center text-center">
        <h1 className="text-2xl font-bold">个人详细网站</h1>
        <p className="mt-3 text-white/60">登录后即可查看和编辑你的个人网站。</p>
        <Link
          href="/login"
          className="mt-6 rounded-full bg-[#2F6FED] px-6 py-2.5 text-sm font-medium text-white transition hover:bg-[#1E5BD8]"
        >
          去登录
        </Link>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="min-h-screen bg-[#0B1B33] px-6 py-16 text-white flex flex-col items-center text-center">
        <h1 className="text-xl font-bold">无法加载</h1>
        <p className="mt-3 text-white/60">{error || "该用户尚未建立档案"}</p>
      </main>
    );
  }

  const edu = resume?.education ?? [];
  const exps = resume?.experiences ?? [];
  const skills = resume?.skills ?? [];
  const projects = resume?.projects ?? [];

  const hasContent = (key: SectionKey) => {
    if (key === "intro") return !!profile.intro;
    if (key === "education") return edu.length > 0;
    if (key === "experience") return exps.length > 0;
    if (key === "skills") return skills.length > 0;
    if (key === "projects") return projects.length > 0;
    return false;
  };

  const sectionTitle = (key: SectionKey) =>
    key === "education" && activeScene.educationLabel
      ? activeScene.educationLabel
      : key === "skills" && activeScene.skillLabel
        ? activeScene.skillLabel
        : SECTION_LABELS[key];

  return (
    <main className="min-h-screen bg-[#0B1B33] px-6 pt-20 pb-10 text-white">
      <div className="mx-auto max-w-3xl">
        {/* 头部：姓名 + 学院/专业 + 一句话介绍 + 编辑入口（仅本人） */}
        <header className="rounded-2xl bg-white/10 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold">{profile.name}</h1>
              <p className="mt-2 text-sm text-white/70">
                {[profile.college, profile.major].filter(Boolean).join(" · ") || "华科学子"}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {isOwner && (
                <>
                  <Link
                    href="/profile"
                    className="rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 transition hover:bg-white/10"
                  >
                    编辑资料
                  </Link>
                  <Link
                    href="/resume/edit"
                    className="rounded-full bg-[#2F6FED] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1E5BD8]"
                  >
                    编辑简历
                  </Link>
                </>
              )}
              <Link
                href="/resume3d"
                className="rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 transition hover:bg-white/10"
              >
                查看 3D 简历
              </Link>
            </div>
          </div>
          {profile.intro && <p className="mt-4 text-sm leading-relaxed text-white/70">{profile.intro}</p>}
          {(profile.researchDirection || profile.skills || profile.tags) && (
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              {profile.researchDirection && (
                <span className="rounded-full bg-[#2F6FED]/20 px-2.5 py-1 text-[#8FB4FF]">
                  研究方向：{profile.researchDirection}
                </span>
              )}
              {profile.skills && (
                <span className="rounded-full bg-emerald-600/20 px-2.5 py-1 text-emerald-300">技能：{profile.skills}</span>
              )}
              {profile.tags && (
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-white/60">标签：{profile.tags}</span>
              )}
            </div>
          )}
        </header>

        {/* 场景模板 tab */}
        <div className="mt-6 flex gap-2">
          {SCENES.map((s) => (
            <button
              key={s.key}
              onClick={() => setScene(s.key)}
              className={`flex-1 rounded-full py-2 text-sm font-medium transition ${
                scene === s.key ? "bg-[#2F6FED] text-white" : "bg-white/10 text-white/70 hover:bg-white/15"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* 按场景顺序渲染版块 */}
        <div className="mt-6 flex flex-col gap-4 pb-24">
          {activeScene.order.filter(hasContent).map((key) => (
            <section key={key} className="rounded-2xl bg-white/10 p-6">
              <h2 className="text-lg font-semibold text-white/90">{sectionTitle(key)}</h2>
              {renderSection(key, profile)}
            </section>
          ))}
          {activeScene.order.every((k) => !hasContent(k)) && (
            <p className="text-center text-sm text-white/40">该场景暂无内容，先去「编辑简历」完善一下吧。</p>
          )}

          {projectsRaw.length > 0 && (
            <section className="rounded-2xl bg-white/10 p-6">
              <h2 className="text-lg font-semibold text-white/90">公开项目</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {projectsRaw.map((p) => (
                  <div key={p.id} className="rounded-xl bg-white/5 p-3">
                    {p.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt="" className="mb-2 h-28 w-full rounded-lg object-cover" />
                    )}
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{p.title}</span>
                      <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/60">
                        {p.category}
                      </span>
                    </div>
                    {(p.startDate || p.endDate) && (
                      <div className="mt-1 text-[11px] text-white/40">
                        {[p.startDate, p.endDate].filter(Boolean).join(" ~ ")}
                      </div>
                    )}
                    {p.description && <p className="mt-1 line-clamp-3 text-xs text-white/60">{p.description}</p>}
                    {p.externalUrl && (
                      <a
                        href={p.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block text-[11px] text-[#8FB4FF] hover:underline"
                      >
                        查看链接 →
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* 导出简历浮窗（仅本人可见） */}
      {isOwner && (
        <a
          href={`/resume/print?token=${encodeURIComponent(getToken() ?? "")}`}
          className="fixed bottom-6 right-6 z-30 flex items-center gap-2 rounded-full bg-[#2F6FED] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-black/30 transition hover:bg-[#1E5BD8]"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          导出简历
        </a>
      )}
    </main>
  );

  function renderSection(key: SectionKey, profile: PublicProfile) {
    switch (key) {
      case "intro":
        return <p className="mt-3 text-sm leading-relaxed text-white/70">{profile.intro}</p>;
      case "education":
        return (
          <ul className="mt-3 flex flex-col gap-3">
            {edu.map((e: Education, i) => (
              <li key={i} className="rounded-xl bg-white/5 p-4">
                <p className="font-medium">{e.school || "学校"}</p>
                <p className="mt-1 text-sm text-white/60">
                  {[e.degree, e.major].filter(Boolean).join(" · ")}
                  {e.start ? ` · ${e.start}${e.end ? ` - ${e.end}` : ""}` : ""}
                </p>
              </li>
            ))}
          </ul>
        );
      case "experience":
        return (
          <ul className="mt-3 flex flex-col gap-3">
            {exps.map((e: Experience, i) => (
              <li key={i} className="rounded-xl bg-white/5 p-4">
                <p className="font-medium">{e.title}</p>
                <p className="mt-1 text-xs text-white/50">
                  {[e.org, `${e.start} - ${e.end || "至今"}`].filter(Boolean).join(" · ")}
                </p>
                {e.description && <p className="mt-2 text-sm text-white/70">{e.description}</p>}
              </li>
            ))}
          </ul>
        );
      case "skills":
        return (
          <div className="mt-3 flex flex-wrap gap-2">
            {skills.map((s, i) => (
              <span key={i} className="rounded-full bg-white/10 px-3 py-1.5 text-sm text-white/80">
                {s}
              </span>
            ))}
          </div>
        );
      case "projects":
        return (
          <ul className="mt-3 flex flex-col gap-3">
            {projects.map((p: Project, i) => (
              <li key={i} className="rounded-xl bg-white/5 p-4">
                <p className="font-medium">{p.name}</p>
                {p.description && <p className="mt-2 text-sm text-white/70">{p.description}</p>}
              </li>
            ))}
          </ul>
        );
    }
  }
}
