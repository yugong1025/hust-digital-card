"use client";

import type { RefObject } from "react";
import type { Group } from "three";
import { SHOWCASE_LAYOUT, ShowcaseItemModel } from "./ShowcaseItemModel";

export type ShowcaseItemView = {
  id: string;
  modelUrl: string | null;
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
  title?: string | null;
  category?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  isPublic?: boolean;
  projectId?: string | null;
};

// 自动布局：仅对缺少有效位置（0,0,0）的展品分配环绕坐标；已保存布局一律保留
function autoPos(count: number, i: number): [number, number, number] {
  if (i === 0) return [0, 0, 0];
  const angle = ((i - 1) / Math.max(1, count - 1)) * Math.PI * 2;
  const r = 0.9 + (i % 2) * 0.15;
  return [Math.cos(angle) * r, 0, Math.sin(angle) * r];
}

export function computeLayout(items: ShowcaseItemView[]): ShowcaseItemView[] {
  return items.map((it, i) => {
    const hasPos = it.pos[0] !== 0 || it.pos[1] !== 0 || it.pos[2] !== 0;
    return hasPos ? it : { ...it, pos: autoPos(items.length, i) };
  });
}

// 多展品渲染：每件独立变换/加载态/失败态；选中展品挂 placementRef 并高亮
export function ShowcaseItems({
  items,
  placementRef,
  selectedId,
  onSelect,
}: {
  items: ShowcaseItemView[];
  placementRef?: RefObject<Group | null>;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  const shown = computeLayout(items)
    .filter((it) => !!it.modelUrl)
    .slice(0, SHOWCASE_LAYOUT.maxItems);
  if (shown.length === 0) return null;

  return (
    <group position={[0, SHOWCASE_LAYOUT.groundY, 0]}>
      {shown.map((it, i) => (
        <group
          key={it.id}
          ref={it.id === selectedId ? placementRef : undefined}
          position={it.pos}
          rotation={it.rot}
          scale={it.scale}
          onClick={
            onSelect
              ? (e) => {
                  e.stopPropagation();
                  onSelect(it.id);
                }
              : undefined
          }
        >
          <ShowcaseItemModel
            url={it.modelUrl as string}
            target={i === 0 ? SHOWCASE_LAYOUT.mainTarget : SHOWCASE_LAYOUT.itemTarget}
          />
          {it.id === selectedId && (
            <mesh position={[0, 0.5, 0]}>
              <boxGeometry args={[1.15, 1.0, 1.15]} />
              <meshBasicMaterial color="#2F6FED" wireframe transparent opacity={0.55} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
