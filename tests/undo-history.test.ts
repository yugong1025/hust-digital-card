import { describe, it, expect } from "vitest";
import { createHistory } from "@/lib/undoHistory";

describe("useUndoRedo 历史引擎", () => {
  it("commit 后 canUndo=true，undo 回到上一状态", () => {
    const h = createHistory(0);
    h.commit(1);
    expect(h.present).toBe(1);
    expect(h.canUndo).toBe(true);
    h.undo();
    expect(h.present).toBe(0);
    expect(h.canRedo).toBe(true);
  });

  it("redo 回到提交后的状态", () => {
    const h = createHistory(0);
    h.commit(1);
    h.undo();
    h.redo();
    expect(h.present).toBe(1);
    expect(h.canRedo).toBe(false);
  });

  it("新 commit 会截断 redo 栈", () => {
    const h = createHistory(0);
    h.commit(1);
    h.undo();
    h.commit(2);
    expect(h.present).toBe(2);
    expect(h.canRedo).toBe(false);
  });

  it("历史上限：超出丢弃最旧", () => {
    const h = createHistory(0, 3);
    for (let i = 1; i <= 5; i++) h.commit(i);
    h.undo();
    h.undo();
    h.undo();
    h.undo();
    expect(h.present).toBe(2); // 0,1 被丢弃后最早可回溯到 2
    expect(h.canUndo).toBe(false);
  });

  it("连续多次操作后可逐步回溯且顺序正确", () => {
    const h = createHistory(0);
    h.commit(1);
    h.commit(2);
    h.commit(3);
    h.undo();
    expect(h.present).toBe(2);
    h.undo();
    expect(h.present).toBe(1);
    h.redo();
    expect(h.present).toBe(2);
  });

  it("reset 清空历史并设新值", () => {
    const h = createHistory(0);
    h.commit(1);
    h.reset(9);
    expect(h.present).toBe(9);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });

  it("空栈 undo/redo 不产生变化", () => {
    const h = createHistory("a");
    h.undo();
    h.redo();
    expect(h.present).toBe("a");
  });
});
