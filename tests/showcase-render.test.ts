import { describe, it, expect } from "vitest";
import { computeLayout, type ShowcaseItemView } from "@/components/showcase/ShowcaseItems";
import { SHOWCASE_LAYOUT } from "@/components/showcase/ShowcaseItemModel";

const mk = (id: string, pos: [number, number, number]): ShowcaseItemView => ({
  id,
  modelUrl: "https://example.com/model.glb",
  pos,
  rot: [0, 0, 0],
  scale: 1,
});

describe("多展品渲染：布局与尺度配置", () => {
  it("空列表返回空", () => {
    expect(computeLayout([])).toEqual([]);
  });

  it("全部无位置时自动环绕且互不重叠", () => {
    const out = computeLayout([mk("a", [0, 0, 0]), mk("b", [0, 0, 0]), mk("c", [0, 0, 0])]);
    expect(out[0].pos).toEqual([0, 0, 0]);
    const keys = new Set(out.map((i) => i.pos.join(",")));
    expect(keys.size).toBe(3);
  });

  it("已保存位置不被自动布局覆盖", () => {
    const out = computeLayout([mk("a", [0.1, 0.2, 0.3]), mk("b", [0.5, 0, 0])]);
    expect(out[0].pos).toEqual([0.1, 0.2, 0.3]);
    expect(out[1].pos).toEqual([0.5, 0, 0]);
  });

  it("混合场景只补全缺失位置", () => {
    const out = computeLayout([mk("a", [0.1, 0, 0]), mk("b", [0, 0, 0])]);
    expect(out[0].pos).toEqual([0.1, 0, 0]);
    expect(out[1].pos).not.toEqual([0, 0, 0]);
  });

  it("尺度配置集中且合理", () => {
    expect(SHOWCASE_LAYOUT.maxItems).toBe(8);
    expect(SHOWCASE_LAYOUT.mainTarget).toBeGreaterThan(SHOWCASE_LAYOUT.itemTarget);
    expect(SHOWCASE_LAYOUT.minTarget).toBeLessThan(SHOWCASE_LAYOUT.maxTarget);
    expect(SHOWCASE_LAYOUT.minSpacing).toBeGreaterThan(0);
  });
});
