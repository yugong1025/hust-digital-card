// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

const GLB = Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);
const state = vi.hoisted(() => ({
  calls: 0,
  mode: "instant" as "instant" | "deferred",
  resolvers: [] as Array<(v: Buffer) => void>,
  startSignals: [] as Array<() => void>,
}));

vi.mock("@/lib/auth", () => ({ userIdFromRequest: async () => "u_claim" }));
vi.mock("@/lib/scanModelDownload", () => ({
  downloadModel: () => {
    state.calls++;
    if (state.mode === "deferred") {
      state.startSignals.shift()?.();
      return new Promise<Buffer>((res) => state.resolvers.push(res));
    }
    return Promise.resolve(GLB);
  },
}));

import { POST } from "@/app/api/showcase/scan-import/route";
import { cleanupScanClaims } from "@/lib/scanClaimCleanup";

const UID = "u_claim";
let showcaseId = "";
const taskIds: string[] = [];

function req(taskId: string) {
  return new NextRequest("http://localhost/api/showcase/scan-import", {
    method: "POST",
    body: JSON.stringify({ taskId }),
    headers: { "Content-Type": "application/json" },
  });
}

function assetPath(taskId: string) {
  return path.join(process.cwd(), "uploads", UID, `scan-${taskId}.glb`);
}

async function wipe() {
  await prisma.scanTask.deleteMany({ where: { userId: UID } });
  await prisma.showcaseItem.deleteMany({ where: { showcase: { card: { userId: UID } } } });
  await prisma.fileAsset.deleteMany({ where: { userId: UID } });
  await prisma.showcase.deleteMany({ where: { card: { userId: UID } } });
  await prisma.businessCard.deleteMany({ where: { userId: UID } });
  await prisma.user.deleteMany({ where: { id: UID } });
}

beforeAll(async () => {
  await wipe();
  await prisma.user.create({ data: { id: UID, email: "claim@test.dev", password: "x" } });
  const card = await prisma.businessCard.create({ data: { userId: UID } });
  const sc = await prisma.showcase.create({ data: { cardId: card.id } });
  showcaseId = sc.id;
  for (let i = 0; i < 3; i++) {
    const t = await prisma.scanTask.create({
      data: {
        userId: UID,
        idempotencyKey: `k-claim-${i}`,
        imageUrl: "/uploads/a.png",
        provider: "mock",
        status: "SUCCEEDED",
        modelUrl: "https://cdn.tripo3d.ai/m.glb",
      },
    });
    taskIds.push(t.id);
  }
});

beforeEach(async () => {
  state.calls = 0;
  state.mode = "instant";
  state.resolvers = [];
  state.startSignals = [];
  await prisma.showcaseItem.deleteMany({ where: { showcaseId } });
  await prisma.fileAsset.deleteMany({ where: { userId: UID } });
});

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

describe("认领租约与恢复（真实数据库）", () => {
  it("A 下载中 B 到达：不重复下载，B 等待后返回同一展品", async () => {
    state.mode = "deferred";
    const started = new Promise<void>((resolve) => state.startSignals.push(resolve));
    const a = POST(req(taskIds[0]));
    await started; // A 已认领并进入下载
    const b = POST(req(taskIds[0]));
    state.resolvers[0](GLB);
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.status).toBe(201);
    expect(rb.status).toBe(200);
    expect(state.calls).toBe(1);
    expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
    expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(1);
  });

  it("租约未过期：其他请求不得接管，返回 409 且不下载", async () => {
    await prisma.fileAsset.create({
      data: {
        userId: UID,
        purpose: "model",
        url: "",
        path: assetPath(taskIds[1]),
        mime: "model/gltf-binary",
        bytes: 0,
        sha256: "",
        leaseUntil: new Date(Date.now() + 60_000),
      },
    });
    const r = await POST(req(taskIds[1]));
    expect(r.status).toBe(409);
    expect(state.calls).toBe(0);
  });

  it("租约过期：接管成功并完成导入，只留一条记录", async () => {
    await prisma.fileAsset.create({
      data: {
        userId: UID,
        purpose: "model",
        url: "",
        path: assetPath(taskIds[1]),
        mime: "model/gltf-binary",
        bytes: 0,
        sha256: "",
        leaseUntil: new Date(Date.now() - 1000),
      },
    });
    const r = await POST(req(taskIds[1]));
    expect(r.status).toBe(201);
    expect(state.calls).toBe(1);
    const asset = await prisma.fileAsset.findFirst({ where: { userId: UID, purpose: "model" } });
    expect(asset?.leaseUntil).toBeNull();
    expect(asset?.bytes).toBeGreaterThan(0);
    expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(1);
  });

  it("两个请求同时接管过期认领：仅一个成功建记录", async () => {
    await prisma.fileAsset.create({
      data: {
        userId: UID,
        purpose: "model",
        url: "",
        path: assetPath(taskIds[1]),
        mime: "model/gltf-binary",
        bytes: 0,
        sha256: "",
        leaseUntil: new Date(Date.now() - 1000),
      },
    });
    const res = await Promise.all([POST(req(taskIds[1])), POST(req(taskIds[1]))]);
    const statuses = res.map((r) => r.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.every((s) => s === 201 || s === 200 || s === 409)).toBe(true);
    expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(1);
    expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
  });

  it("已完成后重复请求返回原记录", async () => {
    const first = await POST(req(taskIds[0]));
    expect(first.status).toBe(201);
    const again = await POST(req(taskIds[0]));
    expect(again.status).toBe(200);
    expect(state.calls).toBe(1);
  });

  it("孤儿清理：删除逾期且无引用的资产与文件，保留已引用资产", async () => {
    // 已完成的（有展品引用）
    const done = await POST(req(taskIds[0]));
    expect(done.status).toBe(201);
    const doneAsset = await prisma.fileAsset.findFirst({ where: { userId: UID, purpose: "model" } });

    // 逾期孤儿（无展品引用）
    const orphanPath = assetPath(taskIds[2]);
    await mkdir(path.dirname(orphanPath), { recursive: true });
    await writeFile(orphanPath, GLB);
    await prisma.fileAsset.create({
      data: {
        userId: UID,
        purpose: "model",
        url: "",
        path: orphanPath,
        mime: "model/gltf-binary",
        bytes: 0,
        sha256: "",
        leaseUntil: new Date(Date.now() - 60_000),
      },
    });

    const result = await cleanupScanClaims();
    expect(result.removed).toBe(1);
    expect(result.failed).toBe(0);
    expect(await prisma.fileAsset.findFirst({ where: { id: doneAsset!.id } })).not.toBeNull();
    expect(await prisma.fileAsset.findFirst({ where: { path: orphanPath } })).toBeNull();
    expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(1);
  });
});
