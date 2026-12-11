import FlipCard from "@/components/FlipCard";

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
    </main>
  );
}
