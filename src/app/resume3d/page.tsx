"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { mockResume } from "@/lib/mockResume";
import { RESUME_TYPE_LABELS, type ResumeInput, type ResumeClassification } from "@/lib/resume";
import { getToken } from "@/lib/authClient";
import ShareButton from "@/components/ShareButton";
import SiteNav from "@/components/SiteNav";

type SectionKey = "experiences" | "education" | "skills" | "projects";

const SECTION_META: { key: SectionKey; title: string }[] = [
  { key: "experiences", title: "经历" },
  { key: "education", title: "教育" },
  { key: "skills", title: "技能" },
  { key: "projects", title: "项目" },
];

const RADIUS = 3.4;
const ANGLES = [-48, -16, 16, 48].map((a) => (a * Math.PI) / 180);

function getCount(resume: ResumeInput, key: SectionKey): number {
  if (key === "experiences") return resume.experiences?.length ?? 0;
  if (key === "education") return resume.education?.length ?? 0;
  if (key === "skills") return resume.skills?.length ?? 0;
  return resume.projects?.length ?? 0;
}

function createPanelTexture(title: string, count: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, "#2F6FED");
  grad.addColorStop(1, "#1E5BD8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 6;
  ctx.strokeRect(22, 22, 468, 276);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 72px 'Microsoft YaHei', sans-serif";
  ctx.fillText(title, 256, 128);
  ctx.font = "28px 'Microsoft YaHei', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillText(`${count} 条`, 256, 216);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function Panel({
  position,
  rotationY,
  texture,
  selected,
  onClick,
}: {
  position: [number, number, number];
  rotationY: number;
  texture: THREE.Texture;
  selected: boolean;
  onClick: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!group.current) return;
    const s = group.current.scale.x;
    const target = selected ? 1.12 : 1;
    group.current.scale.setScalar(s + (target - s) * 0.15);
  });
  return (
    <group
      ref={group}
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "auto")}
    >
      {selected && (
        <mesh position={[0, 0, -0.01]} scale={[1.07, 1.07, 1]}>
          <planeGeometry args={[2.4, 1.5]} />
          <meshBasicMaterial color="#FFC24A" />
        </mesh>
      )}
      <mesh>
        <planeGeometry args={[2.4, 1.5]} />
        <meshStandardMaterial map={texture} roughness={0.4} metalness={0.1} />
      </mesh>
    </group>
  );
}

// 展示层统一结构（真实数据 / mock 回退共用）
interface DisplayData {
  name: string;
  college: string;
  major: string;
  resume: ResumeInput;
  primaryLabel: string;
  secondaryLabel: string;
  reasons: string[];
  hasRealResume: boolean;
}

interface ResumeApiResponse {
  profile: { name?: string; college?: string | null; major?: string | null } | null;
  resume: ResumeInput | null;
  classification: ResumeClassification;
}

const MOCK_DATA: DisplayData = {
  name: mockResume.profile.name,
  college: mockResume.profile.college,
  major: mockResume.profile.major,
  resume: mockResume.resume,
  primaryLabel: mockResume.classification.primary,
  secondaryLabel: mockResume.classification.secondary,
  reasons: mockResume.classification.reasons,
  hasRealResume: false,
};

export default function Resume3DPage() {
  const [selected, setSelected] = useState<SectionKey | null>(null);
  const [textures, setTextures] = useState<Record<SectionKey, THREE.Texture> | null>(null);
  const [data, setData] = useState<DisplayData>(MOCK_DATA);

  // 挂载时取真实 /api/resume（有 token 才取；无 token/无数据/失败 → 保持 mock）
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let cancelled = false;
    fetch("/api/resume", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? (res.json() as Promise<ResumeApiResponse>) : null))
      .then((d) => {
        if (cancelled || !d) return;
        const r = d.resume;
        const hasData =
          !!r &&
          ((r.experiences?.length ?? 0) > 0 ||
            (r.skills?.length ?? 0) > 0 ||
            (r.education?.length ?? 0) > 0 ||
            (r.projects?.length ?? 0) > 0);
        if (!r || !hasData) return; // 无简历数据 → 回退 mock
        const cls = d.classification;
        setData({
          name: d.profile?.name || "华科学子",
          college: d.profile?.college || "",
          major: d.profile?.major || "",
          resume: r,
          primaryLabel: RESUME_TYPE_LABELS[cls.primary] ?? cls.primary,
          secondaryLabel: RESUME_TYPE_LABELS[cls.secondary] ?? cls.secondary,
          reasons: cls.reasons ?? [],
          hasRealResume: true,
        });
      })
      .catch(() => {
        // 请求失败 → 保持 mock
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 面板贴图（数据变化时重建）
  useEffect(() => {
    const map = {} as Record<SectionKey, THREE.Texture>;
    for (const s of SECTION_META) map[s.key] = createPanelTexture(s.title, getCount(data.resume, s.key));
    setTextures(map);
  }, [data.resume]);

  const { name, college, major, primaryLabel, secondaryLabel, reasons, hasRealResume } = data;
  const profileLine = [name, college, major].filter(Boolean).join(" · ");
  const selectedMeta = SECTION_META.find((s) => s.key === selected);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0B1B33]">
      <SiteNav />
      <Canvas camera={{ position: [0, 1.4, 6.6], fov: 45 }}>
        <color attach="background" args={["#0B1B33"]} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 3]} intensity={1.2} />
        <directionalLight position={[-3, 2, -2]} intensity={0.4} color="#BFD8FF" />
        {textures &&
          SECTION_META.map((s, i) => (
            <Panel
              key={s.key}
              position={[Math.sin(ANGLES[i]) * RADIUS, 0, Math.cos(ANGLES[i]) * RADIUS]}
              rotationY={-ANGLES[i]}
              texture={textures[s.key]}
              selected={selected === s.key}
              onClick={() => setSelected((cur) => (cur === s.key ? null : s.key))}
            />
          ))}
        <OrbitControls enablePan={false} target={[0, 0, 0]} maxPolarAngle={Math.PI * 0.7} />
      </Canvas>

      {/* 分享 */}
      <div className="absolute right-5 top-5 z-10">
        <ShareButton label="分享简历" />
      </div>

      {/* 去填写简历（示例数据提示） */}
      {!hasRealResume && (
        <Link
          href="/resume/edit"
          className="absolute left-5 top-5 z-10 flex items-center gap-1.5 rounded-full bg-black/40 px-4 py-2 text-sm backdrop-blur transition hover:bg-black/60"
        >
          <span className="text-white/70">当前为示例数据</span>
          <span className="font-semibold text-[#FFC24A]">去填写简历 →</span>
        </Link>
      )}

      {/* 判型 badge */}
      <div className="pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 text-center text-white">
        <div className="mb-1 text-sm text-white/80">{profileLine}</div>
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 backdrop-blur">
          <span className="text-sm font-semibold">
            主推荐：<span className="text-[#FFC24A]">{primaryLabel}</span>
          </span>
          <span className="text-white/40">·</span>
          <span className="text-sm font-semibold">
            次推荐：<span className="text-[#FFC24A]">{secondaryLabel}</span>
          </span>
        </div>
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {reasons.map((r) => (
            <span key={r} className="rounded bg-white/10 px-2 py-0.5 text-xs text-white/80">
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* 选中版块详情 */}
      {selectedMeta && (
        <div className="absolute bottom-5 left-1/2 w-[min(92vw,560px)] -translate-x-1/2 rounded-xl bg-white/95 p-4 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-bold text-gray-800">{selectedMeta.title}</h2>
            <button
              onClick={() => setSelected(null)}
              className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500 hover:bg-gray-200"
            >
              关闭
            </button>
          </div>
          <DetailContent section={selectedMeta.key} resume={data.resume} />
        </div>
      )}

      <div className="pointer-events-none absolute bottom-5 right-5 text-xs text-white/50">
        拖拽旋转 · 点击面板查看详情
      </div>
    </main>
  );
}

function DetailContent({ section, resume }: { section: SectionKey; resume: ResumeInput }) {
  const experiences = resume.experiences ?? [];
  const education = resume.education ?? [];
  const skills = resume.skills ?? [];
  const projects = resume.projects ?? [];
  if (section === "experiences") {
    return (
      <ul className="space-y-2">
        {experiences.map((e, i) => (
          <li key={i} className="border-l-2 border-[#2F6FED] pl-3">
            <div className="font-medium text-gray-800">
              {e.title}
              {e.org && <span className="ml-2 text-sm text-gray-500">@ {e.org}</span>}
            </div>
            {e.start && (
              <div className="text-xs text-gray-400">{e.start}{e.end ? ` — ${e.end}` : " — 至今"}</div>
            )}
            {e.description && <div className="text-sm text-gray-600">{e.description}</div>}
          </li>
        ))}
      </ul>
    );
  }
  if (section === "education") {
    return (
      <ul className="space-y-2">
        {education.map((e, i) => (
          <li key={i} className="border-l-2 border-[#2F6FED] pl-3">
            <div className="font-medium text-gray-800">{e.school}</div>
            <div className="text-sm text-gray-600">
              {[e.degree, e.major].filter(Boolean).join(" · ")}
            </div>
            {e.start && <div className="text-xs text-gray-400">{e.start} — {e.end}</div>}
          </li>
        ))}
      </ul>
    );
  }
  if (section === "skills") {
    return (
      <div className="flex flex-wrap gap-2">
        {skills.map((s) => (
          <span key={s} className="rounded-full bg-[#2F6FED]/10 px-3 py-1 text-sm font-medium text-[#2F6FED]">
            {s}
          </span>
        ))}
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {projects.map((p, i) => (
        <li key={i} className="border-l-2 border-[#2F6FED] pl-3">
          <div className="font-medium text-gray-800">{p.name}</div>
          {p.description && <div className="text-sm text-gray-600">{p.description}</div>}
        </li>
      ))}
    </ul>
  );
}