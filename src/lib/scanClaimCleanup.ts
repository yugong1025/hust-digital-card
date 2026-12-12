import { unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
// 清理权租约：取得后独占该资产，导入方在此期间无法接管
const CLEANUP_LEASE_MS = 30_000;

export interface CleanupResult {
  scanned: number;
  removed: number;
  skipped: number;
  failed: number;
  removedIds: string[];
}

function isEnoent(e: unknown): boolean {
  return e instanceof Error && "code" in e && e.code === "ENOENT";
}

// 原子取得清理权：数据库层条件更新，同一条语句内完成
//   ① 租约可清理（无租约或已过期）② 未被任何展品引用
// 返回 true 表示本进程独占该资产（导入方的接管条件 leaseUntil < now 不再成立）
async function acquireCleanupRight(id: string, marker: Date, now: Date): Promise<boolean> {
  const affected = await prisma.$executeRaw`
    UPDATE "FileAsset" SET "cleaningUntil" = ${marker}
    WHERE "id" = ${id}
      AND ("leaseUntil" IS NULL OR "leaseUntil" < ${now})
      AND ("cleaningUntil" IS NULL OR "cleaningUntil" < ${now})
      AND NOT EXISTS (SELECT 1 FROM "ShowcaseItem" WHERE "modelUrl" = ${"/api/files/" + id})
  `;
  return Number(affected) === 1;
}

// 文件删除失败：释放清理权（置为已过期），后续清理任务可再次找到
async function releaseCleanupRight(id: string, marker: Date): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "FileAsset" SET "cleaningUntil" = NULL
    WHERE "id" = ${id} AND "cleaningUntil" = ${marker}
  `;
}

// 顺序：原子取清理权 → 删物理文件 → 删数据库记录
// 文件删不掉 → 保留记录（可重试）；记录删不掉 → 文件已不存在，下一轮以 ENOENT 完成记录清理
export async function cleanupScanClaims(now = new Date()): Promise<CleanupResult> {
  const candidates = await prisma.fileAsset.findMany({
    where: { purpose: "model", OR: [{ leaseUntil: { lt: now } }, { leaseUntil: null }] },
    select: { id: true, path: true },
  });
  const result: CleanupResult = { scanned: candidates.length, removed: 0, skipped: 0, failed: 0, removedIds: [] };

  for (const asset of candidates) {
    if (!asset.path || !path.resolve(asset.path).startsWith(UPLOAD_ROOT)) {
      result.skipped++;
      continue;
    }
    const marker = new Date(Date.now() + CLEANUP_LEASE_MS);
    if (!(await acquireCleanupRight(asset.id, marker, now))) {
      result.skipped++;
      continue;
    }
    try {
      await unlink(asset.path);
    } catch (e) {
      if (!isEnoent(e)) {
        await releaseCleanupRight(asset.id, marker);
        result.failed++;
        continue;
      }
    }
    const deleted = await prisma.fileAsset.deleteMany({ where: { id: asset.id, cleaningUntil: marker } });
    if (deleted.count === 1) {
      result.removed++;
      result.removedIds.push(asset.id);
    } else {
      // 记录状态已被改变（例如被导入方接管）：文件已不存在，下一轮以过期租约/ENOENT 完成清理
      result.skipped++;
    }
  }
  return result;
}
