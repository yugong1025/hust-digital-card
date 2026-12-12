import { describe, it, expect } from "vitest";
import { computeFitScale, SHOWCASE_LAYOUT } from "@/components/showcase/ShowcaseItemModel";

describe("模型自动缩放（目标尺寸 clamp）", () => {
  it("大模型按目标尺寸缩放（176 单位 → 1.2）", () => {
    const s = computeFitScale(176, SHOWCASE_LAYOUT.mainTarget);
    expect(s * 176).toBeCloseTo(SHOWCASE_LAYOUT.mainTarget, 5);
  });

  it("小模型不小于最小目标尺寸", () => {
    const s = computeFitScale(1, 0.1);
    expect(s * 1).toBeCloseTo(SHOWCASE_LAYOUT.minTarget, 5);
  });

  it("超大目标不超过最大尺寸", () => {
    const s = computeFitScale(10, 999);
    expect(s * 10).toBeCloseTo(SHOWCASE_LAYOUT.maxTarget, 5);
  });

  it("普通展品按 itemTarget 缩放", () => {
    const s = computeFitScale(50, SHOWCASE_LAYOUT.itemTarget);
    expect(s * 50).toBeCloseTo(SHOWCASE_LAYOUT.itemTarget, 5);
  });

  it("零尺寸不产生 NaN/Infinity", () => {
    const s = computeFitScale(0, 1);
    expect(Number.isFinite(s)).toBe(true);
    expect(s).toBeGreaterThan(0);
  });
});
