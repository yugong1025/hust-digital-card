import { prisma } from "./db";
import { createProviderTask, pollProviderTask, type Provider } from "./scan";

// 额度规则（沿用已确认设计）：Asia/Shanghai 当日 00:00 起算；
// FAILED/CANCELED 不占扫描额度；PROCESSING/SUCCEEDED 各占 1；创建次数另设上限。
export const DAILY_SCAN_QUOTA = 5;
export const DAILY_CREATE_LIMIT = 10;
export const MAX_RETRIES = 3;
export const PROCESSING_TIMEOUT_MS = 3 * 60 * 1000;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

// Asia/Shanghai（UTC+8）当日 00:00
export function startOfDayShanghai(now = new Date()): Date {
  const sh = new Date(now.getTime() + 8 * 3600_000);
  return new Date(Date.UTC(sh.getUTCFullYear(), sh.getUTCMonth(), sh.getUTCDate()) - 8 * 3600_000);
}

// 回收超时 PROCESSING（懒检测；保留 providerTaskId 以便恢复）
export async function sweepTimeouts(): Promise<number> {
  const cutoff = new Date(Date.now() - PROCESSING_TIMEOUT_MS);
  const r = await prisma.scanTask.updateMany({
    where: { status: "PROCESSING", updatedAt: { lt: cutoff } },
    data: { status: "FAILED", error: "timeout", retryCount: { increment: 1 } },
  });
  return r.count;
}

async function ownedTask(userId: string, id: string) {
  if (!id) throw new ApiError(400, "id required");
  const task = await prisma.scanTask.findUnique({ where: { id } });
  // 他人任务按 404 处理，避免泄露存在性
  if (!task || task.userId !== userId) throw new ApiError(404, "task not found");
  return task;
}

async function markFailed(id: string, msg: string) {
  await prisma.scanTask
    .update({
      where: { id },
      data: { status: "FAILED", error: msg.slice(0, 300), retryCount: { increment: 1 } },
    })
    .catch(() => {});
}

// 轮询并保存结果。第三方已成功但本地保存失败时：任务置 FAILED（providerTaskId 已保存），
// 后续重试走 resume（只轮询、不重新创建），避免重复扣费。
async function pollAndSave(id: string, provider: Provider, providerTaskId: string) {
  const result = await pollProviderTask(provider, providerTaskId);
  try {
    return await prisma.scanTask.update({
      where: { id },
      data: { status: "SUCCEEDED", modelUrl: result.modelUrl, error: null },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "save result failed";
    await markFailed(id, msg);
    throw new ApiError(502, msg.slice(0, 300));
  }
}

export async function createScanTask(
  userId: string,
  input: { imageUrl?: unknown; provider?: unknown; idempotencyKey?: unknown },
) {
  const imageUrl = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";
  if (!imageUrl) throw new ApiError(400, "imageUrl required");
  const provider: Provider = input.provider === "meshy" ? "meshy" : "tripo";
  const idempotencyKey = typeof input.idempotencyKey === "string" ? input.idempotencyKey.trim() : "";
  if (!idempotencyKey || idempotencyKey.length > 64) throw new ApiError(400, "idempotencyKey required");

  const dup = await prisma.scanTask.findUnique({
    where: { userId_idempotencyKey: { userId, idempotencyKey } },
  });
  if (dup) return { task: dup, duplicated: true };

  await sweepTimeouts();

  return prisma.$transaction(async (tx) => {
    const again = await tx.scanTask.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey } },
    });
    if (again) return { task: again, duplicated: true };

    const dayStart = startOfDayShanghai();
    const createdToday = await tx.scanTask.count({ where: { userId, createdAt: { gte: dayStart } } });
    if (createdToday >= DAILY_CREATE_LIMIT) {
      throw new ApiError(429, `daily task creation limit reached (${DAILY_CREATE_LIMIT})`);
    }
    const used = await tx.scanTask.count({
      where: { userId, createdAt: { gte: dayStart }, status: { in: ["PROCESSING", "SUCCEEDED"] } },
    });
    if (used >= DAILY_SCAN_QUOTA) {
      throw new ApiError(429, `daily scan quota reached (${DAILY_SCAN_QUOTA})`);
    }
    const task = await tx.scanTask.create({
      data: { userId, idempotencyKey, imageUrl, provider, status: "CREATED" },
    });
    return { task, duplicated: false };
  });
}

export async function getScanTask(userId: string, id: string) {
  await sweepTimeouts();
  return ownedTask(userId, id);
}

export async function cancelScanTask(userId: string, id: string) {
  const task = await ownedTask(userId, id);
  if (task.status !== "CREATED" && task.status !== "PROCESSING") {
    throw new ApiError(409, "task not cancelable");
  }
  return prisma.scanTask.update({ where: { id: task.id }, data: { status: "CANCELED" } });
}

// 执行：CREATED → 创建第三方任务 → 落库 ID → 轮询 → 保存结果
// FAILED 且已有 providerTaskId → 只恢复轮询（不重复创建）；FAILED 无 ID → 重新创建（受重试上限）
export async function runScanTask(userId: string, id: string) {
  const task = await ownedTask(userId, id);
  if (task.status !== "CREATED" && task.status !== "FAILED") throw new ApiError(409, "task not runnable");
  if (task.retryCount >= MAX_RETRIES) throw new ApiError(429, "max retries exceeded");

  if (task.providerTaskId) return resumeScanTask(userId, task.id);

  let providerTaskId: string;
  try {
    ({ providerTaskId } = await createProviderTask(task.provider as Provider, task.imageUrl));
  } catch (e) {
    const msg = e instanceof Error ? e.message : "scan create failed";
    await markFailed(task.id, msg);
    throw new ApiError(502, msg.slice(0, 300));
  }

  try {
    await prisma.scanTask.update({
      where: { id: task.id },
      data: { status: "PROCESSING", providerTaskId, error: null },
    });
  } catch (e) {
    // 任务 ID 未能落库 → 无法恢复，明确失败
    const msg = e instanceof Error ? e.message : "save provider task failed";
    await markFailed(task.id, msg);
    throw new ApiError(502, msg.slice(0, 300));
  }

  return pollAndSave(task.id, task.provider as Provider, providerTaskId);
}

// 恢复：按已保存的第三方任务 ID 重新轮询（不创建、不扣费）
export async function resumeScanTask(userId: string, id: string) {
  const task = await ownedTask(userId, id);
  if (!task.providerTaskId) throw new ApiError(409, "no provider task to resume");
  if (task.status !== "PROCESSING" && task.status !== "FAILED") throw new ApiError(409, "task not resumable");
  try {
    return await pollAndSave(task.id, task.provider as Provider, task.providerTaskId);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const msg = e instanceof Error ? e.message : "scan failed";
    await markFailed(task.id, msg);
    throw new ApiError(502, msg.slice(0, 300));
  }
}
