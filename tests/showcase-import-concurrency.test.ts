// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

vi.mock("@/lib/auth", () => ({ userIdFromRequest: async () => "u_conc" }));
// 下载层单独测试（scan-model-download.test.ts），此处固定为合法 GLB
vi.mock("@/lib/scanModelDownload", () => ({
  downloadModel: async () => Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]),
}));

import { POST } from "@/app/api/showcase/scan-import/route";

const UID = "u_conc";
let showcaseId = "";
let t1 = "";
let t2 = "";

function req(taskId: string) {
  return new NextRequest("http://localhost/api/showcase/scan-import", {
    method: "POST",
    body: JSON.stringify({ taskId }),
    headers: { "Content-Type": "application/json" },
  });
}

async function wipe() {
  await prisma.scanTask.deleteMany({ where: { userId: UID } });
  await prisma.showcaseItem.deleteMany({ where: { showcase: { card: { userId: UID } } } });
  await prisma.fileAsset.deleteMany({ where: { userId: UID } });
  await prisma.showcase.deleteMany({ where: { card: { userId: UID } } });
  await prisma.businessCard.deleteMany({ where: { userId: UID } });
  await prisma.user.deleteMany({ where: { id: UID } });
}

async function mkTask(idem: string) {
  const t = await prisma.scanTask.create({
    data: {
      userId: UID,
      idempotencyKey: idem,
      imageUrl: "/uploads/a.png",
      provider: "mock",
      status: "SUCCEEDED",
      modelUrl: "https://cdn.tripo3d.ai/model.glb",
    },
  });
  return t.id;
}

async function reset7() {
  await prisma.showcaseItem.deleteMany({ where: { showcaseId } });
  await prisma.fileAsset.deleteMany({ where: { userId: UID, purpose: "model" } });
  for (let i = 0; i < 7; i++) {
    await prisma.showcaseItem.create({
      data: { showcaseId, title: `旧展品${i}`, modelUrl: `/models/Flamingo.glb`, sortOrder: i },
    });
  }
}

beforeAll(async () => {
  await wipe();
  await prisma.user.create({ data: { id: UID, email: "conc@test.dev", password: "x" } });
  const card = await prisma.businessCard.create({ data: { userId: UID } });
  const sc = await prisma.showcase.create({ data: { cardId: card.id } });
  showcaseId = sc.id;
  t1 = await mkTask("k-conc-1");
  t2 = await mkTask("k-conc-2");
});

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

describe("scan-import 并发（真实数据库）", () => {
  it("同 taskId 两请求并发 × 20 轮：无 5xx，数据始终唯一", async () => {
    const failures: Array<{ round: number; statuses: number[] }> = [];
    for (let round = 0; round < 20; round++) {
      await reset7();
      const [a, b] = await Promise.all([POST(req(t1)), POST(req(t1))]);
      const statuses = [a.status, b.status];
      if (statuses.some((s) => s >= 500)) failures.push({ round, statuses });
      expect(statuses.some((s) => s === 200 || s === 201)).toBe(true);
      expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
      expect(await prisma.showcaseItem.count({ where: { showcaseId, modelUrl: { startsWith: "/api/files/" } } })).toBe(1);
    }
    expect(failures).toEqual([]);
  });

  it("同 taskId 三请求并发：全部成功幂等，仅一条数据", async () => {
    for (let round = 0; round < 5; round++) {
      await reset7();
      const res = await Promise.all([POST(req(t2)), POST(req(t2)), POST(req(t2))]);
      const statuses = res.map((r) => r.status);
      expect(statuses.every((s) => s === 200 || s === 201)).toBe(true);
      expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
      expect(await prisma.showcaseItem.count({ where: { showcaseId, modelUrl: { startsWith: "/api/files/" } } })).toBe(1);
    }
  });

  it("不同 taskId 并发：最多 8 件，失败方无遗留资产", async () => {
    for (let round = 0; round < 5; round++) {
      await reset7();
      const [a, b] = await Promise.all([POST(req(t1)), POST(req(t2))]);
      const statuses = [a.status, b.status].sort();
      expect(statuses[0]).toBe(201);
      expect(statuses[1]).toBe(409);
      expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(8);
      expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
      // 清理已导入，避免下一轮命中幂等
      await prisma.showcaseItem.deleteMany({ where: { showcaseId, modelUrl: { startsWith: "/api/files/" } } });
      await prisma.fileAsset.deleteMany({ where: { userId: UID, purpose: "model" } });
    }
  });

  it("已导入后重复请求：返回同一条展品（duplicated）", async () => {
    await reset7();
    const first = await POST(req(t1));
    expect(first.status).toBe(201);
    const again = await POST(req(t1));
    expect(again.status).toBe(200);
    expect((await again.json()).duplicated).toBe(true);
    expect(await prisma.showcaseItem.count({ where: { showcaseId, modelUrl: { startsWith: "/api/files/" } } })).toBe(1);
  });
});
