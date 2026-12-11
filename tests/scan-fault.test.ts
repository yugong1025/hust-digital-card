import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";

const { createMock, pollMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  pollMock: vi.fn(),
}));

vi.mock("@/lib/scan", () => ({
  createProviderTask: createMock,
  pollProviderTask: pollMock,
}));

import { prisma } from "@/lib/db";
import {
  createScanTask,
  runScanTask,
  sweepTimeouts,
  PROCESSING_TIMEOUT_MS,
} from "@/lib/scanService";

let seq = 0;
const email = () => `fault-${Date.now()}-${seq++}@test.local`;

describe("第三方成功 + 本地保存失败 故障注入", () => {
  let user: { id: string };

  beforeAll(async () => {
    user = await prisma.user.create({ data: { email: email(), password: "salt:hash" } });
    createMock.mockResolvedValue({ providerTaskId: "tripo-task-1" });
    pollMock.mockResolvedValue({
      provider: "tripo",
      providerTaskId: "tripo-task-1",
      modelUrl: "https://cdn.example/x.glb",
    });
  });

  afterAll(async () => {
    await prisma.scanTask.deleteMany({ where: { userId: user.id } });
    await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
  });

  it("保存结果失败 → FAILED 且保留第三方 ID；恢复只轮询不重复创建，额度不变", async () => {
    const { task } = await createScanTask(user.id, {
      imageUrl: "https://x/y.jpg",
      idempotencyKey: "fault-1",
    });

    // 注入一次数据库写入失败：发生在保存 SUCCEEDED 时
    const originalUpdate = prisma.scanTask.update.bind(prisma.scanTask);
    const statusOf = (args: unknown): string | undefined => {
      if (!args || typeof args !== "object" || !("data" in args)) return undefined;
      const data = args.data;
      if (!data || typeof data !== "object" || !("status" in data)) return undefined;
      return typeof data.status === "string" ? data.status : undefined;
    };
    let injected = false;
    let recovered = false;
    const spy = vi.spyOn(prisma.scanTask, "update").mockImplementation(((args: unknown) => {
      if (!injected && !recovered && statusOf(args) === "SUCCEEDED") {
        injected = true;
        return Promise.reject(new Error("injected db write failure"));
      }
      return originalUpdate(args as Parameters<typeof prisma.scanTask.update>[0]);
    }) as typeof prisma.scanTask.update);

    await expect(runScanTask(user.id, task.id)).rejects.toMatchObject({ status: 502 });

    const failed = await prisma.scanTask.findUnique({ where: { id: task.id } });
    expect(failed?.status).toBe("FAILED");
    expect(failed?.providerTaskId).toBe("tripo-task-1");
    expect(failed?.modelUrl).toBeNull();
    expect(failed?.retryCount).toBe(1);

    // 服务恢复（清除直通标志，spy 保持但直通原方法）
    recovered = true;
    expect(spy).toBeDefined();

    // 重试 = 按第三方任务 ID 恢复（不重新创建）
    const ok = await runScanTask(user.id, task.id);
    expect(ok.status).toBe("SUCCEEDED");
    expect(ok.modelUrl).toBe("https://cdn.example/x.glb");
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(pollMock).toHaveBeenCalledTimes(2);

    // 额度：只有 1 个任务
    expect(await prisma.scanTask.count({ where: { userId: user.id } })).toBe(1);
  });

  it("并发重试不会重复创建第三方任务", async () => {
    const { task } = await createScanTask(user.id, {
      imageUrl: "https://x/y2.jpg",
      idempotencyKey: "fault-concurrent",
    });
    // 直接构造一个已有第三方 ID 的 FAILED 任务
    await prisma.scanTask.update({
      where: { id: task.id },
      data: { status: "FAILED", providerTaskId: "tripo-task-2", retryCount: 0 },
    });
    createMock.mockClear();
    pollMock.mockClear();
    pollMock.mockResolvedValue({
      provider: "tripo",
      providerTaskId: "tripo-task-2",
      modelUrl: "https://cdn.example/y.glb",
    });
    const results = await Promise.all([
      runScanTask(user.id, task.id),
      runScanTask(user.id, task.id),
    ]);
    expect(results.every((r) => r.status === "SUCCEEDED")).toBe(true);
    // 两个并发恢复都没有重新创建
    expect(createMock).toHaveBeenCalledTimes(0);
  });

  it("超时回收与并发查询无竞争：只 FAILED 一次，retryCount 只加 1", async () => {
    const { task } = await createScanTask(user.id, {
      imageUrl: "https://x/y3.jpg",
      idempotencyKey: "fault-timeout",
    });
    await prisma.scanTask.update({
      where: { id: task.id },
      data: { status: "PROCESSING", updatedAt: new Date(Date.now() - PROCESSING_TIMEOUT_MS - 1000) },
    });
    await Promise.all([sweepTimeouts(), sweepTimeouts(), sweepTimeouts()]);
    const t = await prisma.scanTask.findUnique({ where: { id: task.id } });
    expect(t?.status).toBe("FAILED");
    expect(t?.retryCount).toBe(1);
  });
});
