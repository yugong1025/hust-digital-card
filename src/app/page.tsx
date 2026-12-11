import Link from "next/link";
import FlipCard from "@/components/FlipCard";
import ShareButton from "@/components/ShareButton";
import FadingHint from "@/components/FadingHint";
import UserMenu from "@/components/UserMenu";

// /?user=<id>：访客扫码打开 → 3D 名片正面显示对方姓名/学院
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  const { user } = await searchParams;
  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <FlipCard targetUserId={user ?? null} />
      <FadingHint text="点击卡片翻转 · 拖拽旋转视角" />
      <div className="absolute right-5 top-5 z-10 flex items-center gap-2">
        <Link
          href="/team"
          className="flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          团队
        </Link>
        <ShareButton shareTarget="site" />
        <UserMenu />
      </div>
    </main>
  );
}
