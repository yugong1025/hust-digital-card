import FlipCard from "@/components/FlipCard";
import ShareButton from "@/components/ShareButton";
import FadingHint from "@/components/FadingHint";

export default function Home() {
  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <FlipCard />
      <FadingHint text="点击卡片翻转 · 拖拽旋转视角" />
      <div className="absolute right-5 top-5 z-10">
        <ShareButton />
      </div>
    </main>
  );
}
