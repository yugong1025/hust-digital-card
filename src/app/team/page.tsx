"use client";

import { useState } from "react";
import Link from "next/link";
import { teamData, timeline, projects, type TeamMember } from "@/lib/team";
import ShareButton from "@/components/ShareButton";
import SiteNav from "@/components/SiteNav";

const AVATAR_COLORS = ["#2F6FED", "#E14B4B", "#2EA56B", "#C98B1F", "#7A5CD6"];

function avatarColor(id: string) {
  const sum = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function Avatar({ name, id, size = 44 }: { name: string; id: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ background: avatarColor(id), width: size, height: size, fontSize: size / 2.2 }}
    >
      {name[0]}
    </span>
  );
}

// 3D 翻转卡（CSS preserve-3d）：正面团队名+口号，背面展示馆入口
function TeamFlipCard({
  name,
  slogan,
  flipped,
  onFlip,
}: {
  name: string;
  slogan: string;
  flipped: boolean;
  onFlip: () => void;
}) {
  return (
    <div className="cursor-pointer" style={{ perspective: "1400px" }} onClick={onFlip}>
      <div
        className="relative h-56 w-full transition-transform duration-700 sm:h-64"
        style={{
          transformStyle: "preserve-3d",
          transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
        }}
      >
        {/* 正面 */}
        <div
          className="absolute inset-0 flex flex-col justify-center rounded-2xl bg-gradient-to-br from-[#2F6FED] to-[#7A5CD6] p-8 shadow-xl shadow-black/30"
          style={{ backfaceVisibility: "hidden" }}
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-white/60">团队名片</span>
          <h1 className="mt-2 text-4xl font-bold">{name}</h1>
          <p className="mt-3 text-lg text-white/85">{slogan}</p>
          <p className="mt-6 text-sm text-white/50">点击卡片翻转</p>
        </div>
        {/* 背面 */}
        <div
          className="absolute inset-0 flex flex-col justify-center rounded-2xl bg-gradient-to-br from-[#2EA56B] to-[#3E7A3A] p-8 shadow-xl shadow-black/30"
          style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
        >
          <span className="text-xs font-semibold uppercase tracking-widest text-white/60">展示馆</span>
          <h2 className="mt-2 text-2xl font-bold">走进展示馆</h2>
          <p className="mt-3 text-white/85">团队时间线 · 获奖项目 · 成员墙</p>
          <p className="mt-6 text-sm text-white/50">向下滚动查看详情</p>
        </div>
      </div>
    </div>
  );
}

export default function TeamPage() {
  const [selected, setSelected] = useState<TeamMember | null>(null);
  const [flipped, setFlipped] = useState(false);
  const { name, slogan, intro, leader, members } = teamData;

  return (
    <main className="min-h-screen bg-[#0B1B33] px-6 pt-20 pb-10 text-white">
      <SiteNav />
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex justify-end">
          <ShareButton label="分享团队" />
        </div>

        {/* 3D 翻转卡 */}
        <TeamFlipCard name={name} slogan={slogan} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />

        <p className="mt-6 text-sm leading-relaxed text-white/70">{intro}</p>

        {/* 团队时间线 */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">团队时间线</h2>
          <ol className="relative ml-2 border-l border-white/15 pl-5">
            {timeline.map((t) => (
              <li key={t.id} className="relative mb-6 last:mb-0">
                <span className="absolute -left-[27px] top-1 h-3.5 w-3.5 rounded-full bg-[#FFC24A] ring-4 ring-[#0B1B33]" />
                <div className="text-xs font-semibold text-[#FFC24A]">{t.date}</div>
                <div className="mt-0.5 font-medium">{t.title}</div>
                <p className="mt-1 text-sm text-white/60">{t.description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* 获奖项目 */}
        <section className="mt-10">
          <h2 className="mb-4 text-lg font-semibold">获奖项目</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {projects.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-xl bg-white/10">
                <div className="flex h-28 items-center justify-center text-3xl font-bold text-white/70" style={{ background: p.gradient }}>
                  {p.name.slice(0, 2)}
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{p.name}</span>
                    {p.award && (
                      <span className="shrink-0 rounded-full bg-[#FFC24A]/20 px-2 py-0.5 text-xs text-[#FFC24A]">
                        {p.award}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-white/60">{p.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 主理人（队长）联系方式 */}
        <section className="mt-10 rounded-xl bg-white/10 p-5">
          <h2 className="mb-3 text-sm font-semibold text-white/50">主理人</h2>
          <div className="flex items-center gap-4">
            <Avatar name={leader.name} id="leader" size={56} />
            <div>
              <div className="font-semibold">
                {leader.name} <span className="ml-1 text-sm font-normal text-white/60">{leader.role}</span>
              </div>
              <div className="mt-0.5 text-sm text-white/70">{leader.intro}</div>
              <div className="mt-1 text-xs text-white/50">
                {leader.contact.wechat && <span>微信 {leader.contact.wechat} · </span>}
                {leader.contact.email}
              </div>
            </div>
          </div>
        </section>

        {/* 成员墙 */}
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold text-white/50">成员墙</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {members.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelected(m)}
                className="flex items-center gap-3 rounded-xl bg-white/10 p-4 text-left transition hover:bg-white/15"
              >
                <Avatar name={m.name} id={m.id} />
                <div className="min-w-0">
                  <div className="font-medium">
                    {m.name} <span className="ml-1 text-xs font-normal text-white/60">{m.role}</span>
                  </div>
                  <div className="truncate text-sm text-white/60">{m.college}</div>
                  <div className="truncate text-xs text-white/50">{m.intro}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-20 flex items-center justify-center bg-black/50"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-[min(92vw,380px)] rounded-xl bg-white p-6 text-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <Avatar name={selected.name} id={selected.id} size={56} />
              <div>
                <div className="text-lg font-bold">{selected.name}</div>
                <div className="text-sm text-gray-500">{selected.role}</div>
              </div>
            </div>
            <div className="mt-3 text-sm text-gray-600">{selected.college}</div>
            <p className="mt-2 text-sm text-gray-700">{selected.intro}</p>
            {selected.contact && (
              <div className="mt-3 space-y-1 text-xs text-gray-500">
                {selected.contact.wechat && <div>微信：{selected.contact.wechat}</div>}
                {selected.contact.email && <div>邮箱：{selected.contact.email}</div>}
              </div>
            )}
            {selected.userId ? (
              <Link
                href={`/site?user=${selected.userId}`}
                onClick={() => setSelected(null)}
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#2F6FED] py-2 text-sm font-medium text-white transition hover:bg-[#1E5BD8]"
              >
                查看名片
              </Link>
            ) : (
              <div className="mt-4 flex items-center justify-center gap-1.5 rounded-full bg-gray-100 py-2 text-sm text-gray-400">
                示例成员 · 演示
              </div>
            )}
            <button
              onClick={() => setSelected(null)}
              className="mt-2 w-full rounded-full border border-gray-200 py-2 text-sm font-medium text-gray-600 transition hover:bg-gray-50"
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
