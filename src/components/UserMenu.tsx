"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "./AuthProvider";

const MENU = [
  { href: "/site", label: "个人网站" },
  { href: "/profile", label: "编辑资料" },
  { href: "/resume/edit", label: "编辑简历" },
  { href: "/resume3d", label: "3D 简历" },
  { href: "/team", label: "团队" },
];

// 首页右上角「我的」菜单：下拉展示个人网站/编辑资料/编辑简历/3D简历/退出登录
export default function UserMenu() {
  const { loggedIn, profile, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // 点击外部关闭
  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (!loggedIn) {
    return (
      <Link
        href="/login"
        className="rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
      >
        登录
      </Link>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
        </svg>
        {profile?.name ? `我的` : "我的"}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-30 w-44 overflow-hidden rounded-xl bg-white shadow-xl">
          {MENU.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              onClick={() => setOpen(false)}
              className="block px-4 py-2.5 text-sm text-gray-700 transition hover:bg-gray-50"
            >
              {m.label}
            </Link>
          ))}
          <button
            onClick={() => {
              setOpen(false);
              logout();
            }}
            className="block w-full border-t border-gray-100 px-4 py-2.5 text-left text-sm text-red-500 transition hover:bg-gray-50"
          >
            退出登录
          </button>
        </div>
      )}
    </div>
  );
}
