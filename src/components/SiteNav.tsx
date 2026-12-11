"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";

const LINKS = [
  { href: "/", label: "名片" },
  { href: "/site", label: "个人网站" },
  { href: "/resume3d", label: "智能简历" },
  { href: "/team", label: "团队空间" },
];

// 全局导航顶栏：固定顶部、半透明、圆角、hover 高亮（打印页不显示）
// 移动端：链接组横向可滚动（紧凑菜单），触控尺寸 40px+
export default function SiteNav() {
  const { loggedIn } = useAuth();
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3 py-2 print:hidden sm:px-4">
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto rounded-full border border-white/10 bg-black/40 px-1.5 py-1 shadow-lg backdrop-blur [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {LINKS.map((l) => {
          const active = pathname === l.href || (l.href !== "/" && pathname.startsWith(l.href));
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                active ? "bg-[#2F6FED] text-white" : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </div>
      <Link
        href={loggedIn ? "/profile" : "/login"}
        className="shrink-0 rounded-full border border-white/10 bg-black/40 px-4 py-2 text-sm font-medium text-white/85 shadow-lg backdrop-blur transition hover:bg-black/60 hover:text-white"
      >
        {loggedIn ? "个人中心" : "登录"}
      </Link>
    </nav>
  );
}
