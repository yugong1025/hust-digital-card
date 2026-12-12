// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

vi.mock("@/lib/auth", () => ({ userIdFromRequest: async () => "u_conc" }));

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);
function streamRes(bytes: Uint8Array) {
  let sent = false;
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    body: {
      getReader: () => ({
        read: async () => {
          if (sent) return { done: true, value: undefined };
          sent = true;
          return { done: false, value: bytes };
        },
        cancel: async () => {},
      }),
    },
  } as unknown as Response;
}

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

async function wipe() {
  await prisma.scanTask.deleteMany({ where: { userId: UID } });
  await prisma.fileAsset.deleteMany({ where: { userId: UID } });
  await prisma.showcaseItem.deleteMany({ where: { showcase: { card: { userId: UID } } } });
  await prisma.showcase.deleteMany({ where: { card: { userId: UID } } });
  await prisma.businessCard.deleteMany({ where: { userId: UID } });
  await prisma.user.deleteMany({ where: { id: UID } });
}

beforeAll(async () => {
  await wipe();
  await prisma.user.create({ data: { id: UID, email: "conc@test.dev", password: "x" } });
  const card = await prisma.businessCard.create({ data: { userId: UID } });
  const sc = await prisma.showcase.create({ data: { cardId: card.id } });
  showcaseId = sc.id;
  // 已有 7 件
  for (let i = 0; i < 7; i++) {
    await prisma.showcaseItem.create({
      data: { showcaseId, title: `旧展品${i}`, modelUrl: `/models/Flamingo.glb`, sortOrder: i },
    });
  }
  t1 = await mkTask("k-conc-1");
  t2 = await mkTask("k-conc-2");
  vi.stubGlobal("fetch", vi.fn(async () => streamRes(GLB)));
});

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

describe("scan-import 并发安全（真实数据库）", () => {
  it("7 件时两个不同 taskId 并发导入：仅一个成功，最终 8 件", async () => {
    const [a, b] = await Promise.all([POST(req(t1)), POST(req(t2))]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);
    const count = await prisma.showcaseItem.count({ where: { showcaseId } });
    expect(count).toBe(8);
    const assets = await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } });
    expect(assets).toBe(1); // 失败方不得遗留文件/资产
  });

  it("同一 taskId 并发重复导入：只生成一个 FileAsset 和一个 ShowcaseItem", async () => {
    const before = await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } });
    const [a, b] = await Promise.all([POST(req(t1)), POST(req(t1))]);
    console.log("CONC2", "a=", a.status, "b=", b.status, JSON.stringify(await a.json().catch(()=>null)), JSON.stringify(await b.json().catch(()=>null)));
    expect([a.status, b.status].every((s) => s === 200 || s === 201)).toBe(true);
    const after = await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } });
    expect(after).toBe(before);
    const items = await prisma.showcaseItem.findMany({ where: { showcaseId, modelUrl: { startsWith: "/api/files/" } } });
    expect(items.length).toBe(1);
  });
});
