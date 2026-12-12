import type { ShowcaseItemView } from "@/components/showcase/ShowcaseItems";

// /api/site 的公开展品投影 → 3D 场景视图（不做任何私有数据补充）
export type SiteShowcaseItem = {
  id: string;
  modelUrl: string | null;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scale: number;
  title?: string | null;
  category?: string | null;
  description?: string | null;
  imageUrl?: string | null;
};

export function siteItemsToViews(items: SiteShowcaseItem[]): ShowcaseItemView[] {
  return items.map((it) => ({
    id: it.id,
    modelUrl: it.modelUrl,
    pos: [it.positionX, it.positionY, it.positionZ],
    rot: [it.rotationX, it.rotationY, it.rotationZ],
    scale: it.scale,
    title: it.title ?? null,
    category: it.category ?? null,
    description: it.description ?? null,
    imageUrl: it.imageUrl ?? null,
    isPublic: true,
  }));
}
