import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { getCard, saveShowcase, updateCard, ShowcaseConflictError } from "@/lib/cardService";

describe("展示台持久化 + 乐观锁 + QR 版本", () => {
  let userId = "";

  beforeAll(async () => {
    const u = await prisma.user.create({
      data: { email: `showcase-${Date.now()}@test.local`, password: "salt:hash" },
    });
    userId = u.id;
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  });

  it("保存布局后读取一致，版本 +1", async () => {
    const { showcase } = await getCard(userId);
    const items = [
      { modelUrl: null, pos: [0.1, 0.2, 0.3] as [number, number, number], rot: [0, 1, 0] as [number, number, number], scale: 1.5, isPublic: true },
    ];
    const saved = await saveShowcase(userId, showcase.version, items);
    expect(saved.version).toBe(showcase.version + 1);
    expect(saved.items).toHaveLength(1);
    expect(saved.items[0].positionX).toBeCloseTo(0.1);
    expect(saved.items[0].scale).toBeCloseTo(1.5);
  });

  it("旧版本保存 → 409 冲突，不覆盖", async () => {
    const { showcase } = await getCard(userId);
    await expect(saveShowcase(userId, showcase.version - 1, [])).rejects.toBeInstanceOf(
      ShowcaseConflictError,
    );
    const { showcase: after } = await getCard(userId);
    expect(after.version).toBe(showcase.version);
  });

  it("非法变换值被拒绝", async () => {
    const { showcase } = await getCard(userId);
    await expect(
      saveShowcase(userId, showcase.version, [
        { modelUrl: null, pos: [999, 0, 0] as [number, number, number], rot: [0, 0, 0] as [number, number, number], scale: 1 },
      ]),
    ).rejects.toThrow();
  });

  it("QR 矩阵版本过期 → 拒绝；合法版本 → READY", async () => {
    const m = Array.from({ length: 21 }, () => Array(21).fill(0));
    await expect(updateCard(userId, { qrMatrix: m, qrMatrixVersion: 0 })).rejects.toThrow(/stale/);
    const card = await updateCard(userId, { qrMatrix: m, qrMatrixVersion: 1 });
    expect(card.qrMatrixStatus).toBe("READY");
    expect(card.qrMatrixVersion).toBe(1);
  });

  it("非法 QR 尺寸 → 拒绝", async () => {
    await expect(
      updateCard(userId, { qrMatrix: Array.from({ length: 22 }, () => Array(22).fill(0)), qrMatrixVersion: 2 }),
    ).rejects.toThrow(/invalid qr matrix/);
  });
});
