import FlipCard from "@/components/FlipCard";
import ShareButton from "@/components/ShareButton";
import FadingHint from "@/components/FadingHint";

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
      <div className="absolute right-5 top-5 z-10">
        <ShareButton shareTarget="site" />
      </div>
    </main>
  );
}
