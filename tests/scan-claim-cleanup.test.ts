// @vitest-environment node
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import { rm, unlink as unlinkReal } from "node:fs/promises";
import { existsSync } from "node:fs";
import type * as NodeFsPromises from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

const GLB = Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);
const fsState = vi.hoisted(() => ({ unlinkHook: null as null | ((p: string) => Promise<void>) }));
const dlState = vi.hoisted(() => ({ mode: "instant" as "instant" | "deferred", resolvers: [] as Array<(v: Buffer) => void>, starts: [] as Array<() => void>, calls: 0 }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const orig = await importOriginal<typeof NodeFsPromises>();
  return {
    ...orig,
    unlink: async (p: string) => (fsState.unlinkHook ? fsState.unlinkHook(p) : orig.unlink(p)),
  };
});
vi.mock("@/lib/auth", () => ({ userIdFromRequest: async () => "u_clean" }));
vi.mock("@/lib/scanModelDownload", () => ({
  downloadModel: () => {
    dlState.calls++;
    if (dlState.mode === "deferred") {
      dlState.starts.shift()?.();
      return new Promise<Buffer>((res) => dlState.resolvers.push(res));
    }
    return Promise.resolve(GLB);
  },
}));

import { POST } from "@/app/api/showcase/scan-import/route";
import { cleanupScanClaims } from "@/lib/scanClaimCleanup";

const UID = "u_clean";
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

async function mkAsset(taskId: string, opts: { lease?: Date | null; bytes?: number; url?: string } = {}) {
  const p = assetPath(taskId);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, GLB);
  return prisma.fileAsset.create({
    data: {
      userId: UID,
      purpose: "model",
      url: opts.url ?? "",
      path: p,
      mime: "model/gltf-binary",
      bytes: opts.bytes ?? 0,
      sha256: "",
      leaseUntil: opts.lease === undefined ? new Date(Date.now() - 1000) : opts.lease,
    },
  });
}

beforeAll(async () => {
  await wipe();
  await prisma.user.create({ data: { id: UID, email: "clean@test.dev", password: "x" } });
  const card = await prisma.businessCard.create({ data: { userId: UID } });
  const sc = await prisma.showcase.create({ data: { cardId: card.id } });
  showcaseId = sc.id;
  for (let i = 0; i < 4; i++) {
    const t = await prisma.scanTask.create({
      data: {
        userId: UID,
        idempotencyKey: `k-clean-${i}`,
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
  fsState.unlinkHook = null;
  dlState.mode = "instant";
  dlState.resolvers = [];
  dlState.starts = [];
  dlState.calls = 0;
  await prisma.showcaseItem.deleteMany({ where: { showcaseId } });
  await prisma.fileAsset.deleteMany({ where: { userId: UID } });
});

afterAll(async () => {
  await wipe();
  await prisma.$disconnect();
});

describe("孤儿清理可靠性（真实数据库）", () => {
  it("文件删除失败：记录保留且下一轮可重试清理", async () => {
    const asset = await mkAsset(taskIds[0]);
    fsState.unlinkHook = async () => {
      throw Object.assign(new Error("EACCES"), { code: "EACCES" });
    };
    const first = await cleanupScanClaims();
    expect(first.failed).toBe(1);
    expect(first.removed).toBe(0);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).not.toBeNull();
    expect(existsSync(assetPath(taskIds[0]))).toBe(true);

    fsState.unlinkHook = null;
    const second = await cleanupScanClaims();
    expect(second.removed).toBe(1);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).toBeNull();
    expect(existsSync(assetPath(taskIds[0]))).toBe(false);
  });

  it("文件已删、记录删除失败：下一轮以过期租约补删记录", async () => {
    const asset = await mkAsset(taskIds[0]);
    // 构造"文件已删、记录未删"的现场：清理权标记 + 文件不存在（模拟清理权过期后的下一轮）
    await prisma.fileAsset.update({ where: { id: asset.id }, data: { leaseUntil: new Date(Date.now() - 1000) } });
    await unlinkReal(assetPath(taskIds[0]));
    expect(existsSync(assetPath(taskIds[0]))).toBe(false);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).not.toBeNull();

    const second = await cleanupScanClaims();
    expect(second.removed).toBe(1);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).toBeNull();
  });

  it("文件不存在（ENOENT）视为成功", async () => {
    const asset = await prisma.fileAsset.create({
      data: { userId: UID, purpose: "model", url: "", path: assetPath(taskIds[1]), mime: "model/gltf-binary", bytes: 0, sha256: "", leaseUntil: new Date(Date.now() - 1000) },
    });
    const r = await cleanupScanClaims();
    expect(r.removed).toBe(1);
    expect(r.failed).toBe(0);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).toBeNull();
  });

  it("清理与接管并发：取得清理权后导入方无法接管（不会误删）", async () => {
    const asset = await mkAsset(taskIds[0]);
    let takeoverCount = -1;
    fsState.unlinkHook = async () => {
      // 清理程序已持有清理权；导入方的接管条件（租约已过期）不再成立
      // 与路由接管条件一致：租约过期 且 不在清理中
      const taken = await prisma.fileAsset.updateMany({
        where: {
          id: asset.id,
          leaseUntil: { lt: new Date() },
          OR: [{ cleaningUntil: null }, { cleaningUntil: { lt: new Date() } }],
        },
        data: { leaseUntil: new Date(Date.now() + 60_000) },
      });
      takeoverCount = taken.count;
    };
    const r = await cleanupScanClaims();
    expect(takeoverCount).toBe(0);
    expect(r.removed).toBe(1);
  });

  it("清理与完成并发：被展品引用的资产不会被清理", async () => {
    const asset = await mkAsset(taskIds[0], { lease: null, bytes: GLB.length, url: "" });
    await prisma.fileAsset.update({ where: { id: asset.id }, data: { url: `/api/files/${asset.id}` } });
    await prisma.showcaseItem.create({ data: { showcaseId, title: "扫描展品", modelUrl: `/api/files/${asset.id}` } });

    const r = await cleanupScanClaims();
    expect(r.removed).toBe(0);
    expect(r.skipped).toBeGreaterThanOrEqual(1);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).not.toBeNull();
    expect(existsSync(assetPath(taskIds[0]))).toBe(true);
  });

  it("清理任务重复执行：不会误删正常文件", async () => {
    const orphan = await mkAsset(taskIds[0]);
    const done = await mkAsset(taskIds[1], { lease: null, bytes: GLB.length });
    await prisma.fileAsset.update({ where: { id: done.id }, data: { url: `/api/files/${done.id}` } });
    await prisma.showcaseItem.create({ data: { showcaseId, title: "扫描展品", modelUrl: `/api/files/${done.id}` } });

    const first = await cleanupScanClaims();
    expect(first.removed).toBe(1);
    expect(await prisma.fileAsset.findUnique({ where: { id: orphan.id } })).toBeNull();
    const second = await cleanupScanClaims();
    expect(second.removed).toBe(0);
    expect(existsSync(assetPath(taskIds[1]))).toBe(true);
    expect(await prisma.fileAsset.findUnique({ where: { id: done.id } })).not.toBeNull();
  });

  it("下载进行中（租约有效）：其他请求超时返回 409 且不接管", async () => {
    dlState.mode = "deferred";
    const started = new Promise<void>((resolve) => dlState.starts.push(resolve));
    const a = POST(req(taskIds[2]));
    await started;
    const b = await POST(req(taskIds[2]));
    expect(b.status).toBe(409);
    expect(dlState.calls).toBe(1);
    dlState.resolvers[0](GLB);
    const ra = await a;
    expect(ra.status).toBe(201);
    expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
    expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(1);
  });
  it("清理锁有效（超过原 30s 窗口语义）：导入不得接管该资产", async () => {
    const asset = await mkAsset(taskIds[0], { lease: new Date(Date.now() - 5000) });
    // 模拟清理已执行很久：下载租约早已过期，但清理锁仍有效
    await prisma.fileAsset.update({ where: { id: asset.id }, data: { cleaningUntil: new Date(Date.now() + 300_000) } });
    const r = await POST(req(taskIds[0]));
    expect(r.status).toBe(409);
    expect(dlState.calls).toBe(0);
    expect(existsSync(assetPath(taskIds[0]))).toBe(true);
    expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
    // 清理锁过期后才可重新处理
    await prisma.fileAsset.update({ where: { id: asset.id }, data: { cleaningUntil: new Date(Date.now() - 1000) } });
    const c = await cleanupScanClaims();
    expect(c.removed).toBe(1);
  });

  it("清理锁有效期间：另一个清理任务无法重复取得清理权", async () => {
    await mkAsset(taskIds[0]);
    let concurrentRemoved = -1;
    fsState.unlinkHook = async (p) => {
      const second = await cleanupScanClaims();
      concurrentRemoved = second.removed;
      await rm(p, { force: true });
    };
    const first = await cleanupScanClaims();
    expect(first.removed).toBe(1);
    expect(concurrentRemoved).toBe(0);
  });

  it("清理失败释放清理锁后，下一轮可以恢复", async () => {
    const asset = await mkAsset(taskIds[0]);
    fsState.unlinkHook = async () => {
      throw Object.assign(new Error("EACCES"), { code: "EACCES" });
    };
    const first = await cleanupScanClaims();
    expect(first.failed).toBe(1);
    const after = await prisma.fileAsset.findUnique({ where: { id: asset.id } });
    expect(after?.cleaningUntil).toBeNull();
    fsState.unlinkHook = null;
    const second = await cleanupScanClaims();
    expect(second.removed).toBe(1);
  });

  it("下载接近租约边界：仍只有一个执行者", async () => {
    dlState.mode = "deferred";
    const started = new Promise<void>((resolve) => dlState.starts.push(resolve));
    const a = POST(req(taskIds[0]));
    await started; // A 已认领并进入下载
    const claimed = await prisma.fileAsset.findFirst({ where: { userId: UID, purpose: "model", path: assetPath(taskIds[0]) } });
    // 把租约压到接近边界（仅剩 5s，仍有效）
    await prisma.fileAsset.update({ where: { id: claimed!.id }, data: { leaseUntil: new Date(Date.now() + 5000) } });
    const b = await POST(req(taskIds[0]));
    expect(b.status).toBe(409);
    expect(dlState.calls).toBe(1);
    dlState.resolvers[0](GLB);
    expect((await a).status).toBe(201);
    expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
    expect(await prisma.showcaseItem.count({ where: { showcaseId } })).toBe(1);
    expect(await prisma.fileAsset.count({ where: { userId: UID, purpose: "model" } })).toBe(1);
  });

  it("文件已写入但数据库尚未提交（租约有效）：清理不得误删", async () => {
    const asset = await mkAsset(taskIds[0], { lease: new Date(Date.now() + 60_000), bytes: GLB.length, url: "" });
    await prisma.fileAsset.update({ where: { id: asset.id }, data: { url: `/api/files/${asset.id}` } });
    const r = await cleanupScanClaims();
    expect(r.removed).toBe(0);
    expect(existsSync(assetPath(taskIds[0]))).toBe(true);
    expect(await prisma.fileAsset.findUnique({ where: { id: asset.id } })).not.toBeNull();
  });
});
