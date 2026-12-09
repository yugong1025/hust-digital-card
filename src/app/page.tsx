import FlipCard from "@/components/FlipCard";
import ShareButton from "@/components/ShareButton";

export default function Home() {
  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <FlipCard />
      <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/60 px-4 py-2 text-sm text-white">
        点击卡片翻转 · 拖拽旋转视角
      </div>
      <div className="absolute right-5 top-5 z-10">
        <ShareButton />
      </div>
    </main>
  );
}
