import { describe, it, expect } from "vitest";
import { newItem, nextSelected, MAX_ITEMS } from "@/hooks/useShowcaseEditor";

describe("多展品编辑器：纯逻辑", () => {
  it("新展品：稳定本地 ID、默认私密、自动位置", () => {
    const a = newItem("https://x/a.glb", 0);
    const b = newItem("https://x/a.glb", 0);
    expect(a.id).not.toBe(b.id);
    expect(a.id.startsWith("local-")).toBe(true);
    expect(a.isPublic).toBe(false);
    expect(a.pos).toEqual([0, 0, 0]);
    const c = newItem("https://x/a.glb", 1);
    expect(c.pos).not.toEqual([0, 0, 0]);
  });

  it("删除后选中回落", () => {
    const items = [newItem("https://x/a.glb", 0), newItem("https://x/b.glb", 1)];
    expect(nextSelected(items[0].id, items)).toBe(items[0].id);
    expect(nextSelected(items[0].id, [items[1]])).toBe(items[1].id);
    expect(nextSelected("x", [])).toBeNull();
  });

  it("展品上限为 8", () => {
    expect(MAX_ITEMS).toBe(8);
  });
});
