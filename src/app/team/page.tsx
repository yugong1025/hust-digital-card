"use client";

import { useState } from "react";
import { teamData, type TeamMember } from "@/lib/team";
import ShareButton from "@/components/ShareButton";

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

export default function TeamPage() {
  const [selected, setSelected] = useState<TeamMember | null>(null);
  const { name, slogan, intro, leader, members } = teamData;

  return (
    <main className="min-h-screen bg-[#0B1B33] px-6 py-10 text-white">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">{name}</h1>
            <p className="mt-1 text-sm text-[#FFC24A]">{slogan}</p>
          </div>
          <ShareButton label="分享团队" />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-white/70">{intro}</p>

        {/* 主理人（队长）联系方式 */}
        <section className="mt-8 rounded-xl bg-white/10 p-5">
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
        <section className="mt-8">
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
            <button
              onClick={() => setSelected(null)}
              className="mt-4 w-full rounded-full bg-[#2F6FED] py-2 text-sm font-medium text-white transition hover:bg-[#1E5BD8]"
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </main>
  );
}