import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import {
  createScanTask,
  getScanTask,
  cancelScanTask,
  runScanTask,
  sweepTimeouts,
  DAILY_SCAN_QUOTA,
  DAILY_CREATE_LIMIT,
  MAX_RETRIES,
  PROCESSING_TIMEOUT_MS,
} from "@/lib/scanService";

let seq = 0;
const email = () => `scan-${Date.now()}-${seq++}@test.local`;

async function makeUser() {
  return prisma.user.create({ data: { email: email(), password: "salt:hash" } });
}

describe("扫描任务安全闭环", () => {
  let userA: { id: string };
  let userB: { id: string };

  beforeAll(async () => {
    userA = await makeUser();
    userB = await makeUser();
  });

  afterAll(async () => {
    for (const u of [userA, userB]) {
      await prisma.scanTask.deleteMany({ where: { userId: u.id } });
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  });

  it("创建任务（无幂等键 → 400）", async () => {
    await expect(
      createScanTask(userA.id, { imageUrl: "https://x/y.jpg" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("创建成功为 CREATED", async () => {
    const { task, duplicated } = await createScanTask(userA.id, {
      imageUrl: "https://x/y.jpg",
      idempotencyKey: "k-1",
    });
    expect(duplicated).toBe(false);
    expect(task.status).toBe("CREATED");
  });

  it("重复幂等请求返回同一任务，不重复创建", async () => {
    const a = await createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-dup" });
    const b = await createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-dup" });
    expect(b.duplicated).toBe(true);
    expect(b.task.id).toBe(a.task.id);
  });

  it("并发重复请求只产生一个任务", async () => {
    const key = `k-concurrent-${Date.now()}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: key }).catch((e) => e),
      ),
    );
    const tasks = results.flatMap((r) => (r && typeof r === "object" && "task" in r ? [r.task] : []));
    const ids = new Set(tasks.map((t: { id: string }) => t.id));
    expect(ids.size).toBe(1);
  });

  it("越权读取他人任务 → 404", async () => {
    const { task } = await createScanTask(userB.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-b" });
    await expect(getScanTask(userA.id, task.id)).rejects.toMatchObject({ status: 404 });
  });

  it("取消 CREATED；已取消不可再取消（409）", async () => {
    const { task } = await createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-cancel" });
    const c = await cancelScanTask(userA.id, task.id);
    expect(c.status).toBe("CANCELED");
    await expect(cancelScanTask(userA.id, task.id)).rejects.toMatchObject({ status: 409 });
  });

  it("PROCESSING 超时回收为 FAILED", async () => {
    const { task } = await createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-timeout" });
    await prisma.scanTask.update({
      where: { id: task.id },
      data: { status: "PROCESSING", updatedAt: new Date(Date.now() - PROCESSING_TIMEOUT_MS - 1000) },
    });
    const n = await sweepTimeouts();
    expect(n).toBeGreaterThan(0);
    const t = await prisma.scanTask.findUnique({ where: { id: task.id } });
    expect(t?.status).toBe("FAILED");
  });

  it("超过最大重试次数 → 429", async () => {
    const { task } = await createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-retry" });
    await prisma.scanTask.update({
      where: { id: task.id },
      data: { status: "FAILED", retryCount: MAX_RETRIES },
    });
    await expect(runScanTask(userA.id, task.id)).rejects.toMatchObject({ status: 429 });
  });

  it("FAILED 任务可重试（未配置第三方 key 时失败为 502，不占新额度）", async () => {
    const { task } = await createScanTask(userA.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "k-fail" });
    await prisma.scanTask.update({ where: { id: task.id }, data: { status: "FAILED", retryCount: 0 } });
    await expect(runScanTask(userA.id, task.id)).rejects.toMatchObject({ status: 502 });
    const t = await prisma.scanTask.findUnique({ where: { id: task.id } });
    expect(t?.status).toBe("FAILED");
    expect(t?.retryCount).toBe(1);
  });

  it("每日创建次数耗尽 → 429", async () => {
    const u = await makeUser();
    for (let i = 0; i < DAILY_CREATE_LIMIT; i++) {
      await prisma.scanTask.create({
        data: {
          userId: u.id,
          idempotencyKey: `fill-${i}`,
          imageUrl: "https://x/y.jpg",
          provider: "tripo",
          status: "CANCELED",
        },
      });
    }
    await expect(
      createScanTask(u.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "over" }),
    ).rejects.toMatchObject({ status: 429 });
    await prisma.scanTask.deleteMany({ where: { userId: u.id } });
    await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
  });

  it("每日扫描额度耗尽 → 429", async () => {
    const u = await makeUser();
    for (let i = 0; i < DAILY_SCAN_QUOTA; i++) {
      await prisma.scanTask.create({
        data: {
          userId: u.id,
          idempotencyKey: `q-${i}`,
          imageUrl: "https://x/y.jpg",
          provider: "tripo",
          status: "SUCCEEDED",
          modelUrl: "https://m/x.glb",
        },
      });
    }
    await expect(
      createScanTask(u.id, { imageUrl: "https://x/y.jpg", idempotencyKey: "q-over" }),
    ).rejects.toMatchObject({ status: 429 });
    await prisma.scanTask.deleteMany({ where: { userId: u.id } });
    await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
  });
});
