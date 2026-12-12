import { unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

export interface CleanupResult {
  scanned: number;
  removed: number;
  skipped: number;
  failed: number;
  removedIds: string[];
}

// 只清理：模型资产、租约已过期（或从未写入且无租约）、未被任何展品引用、路径位于 uploads 下
// 删除前再次以条件删除确认状态，避免与正在执行的导入竞争
export async function cleanupScanClaims(now = new Date()): Promise<CleanupResult> {
  const candidates = await prisma.fileAsset.findMany({
    where: {
      purpose: "model",
      OR: [{ leaseUntil: { lt: now } }, { leaseUntil: null, bytes: 0, url: "" }],
    },
    select: { id: true, path: true },
  });
  const result: CleanupResult = { scanned: candidates.length, removed: 0, skipped: 0, failed: 0, removedIds: [] };

  for (const asset of candidates) {
    const referenced = await prisma.showcaseItem.findFirst({
      where: { modelUrl: `/api/files/${asset.id}` },
      select: { id: true },
    });
    if (referenced) {
      result.skipped++;
      continue;
    }
    if (!asset.path || !path.resolve(asset.path).startsWith(UPLOAD_ROOT)) {
      result.skipped++;
      continue;
    }
    const deleted = await prisma.fileAsset.deleteMany({
      where: { id: asset.id, OR: [{ leaseUntil: { lt: new Date() } }, { leaseUntil: null, bytes: 0, url: "" }] },
    });
    if (deleted.count === 0) {
      result.skipped++;
      continue;
    }
    try {
      await unlink(asset.path);
      result.removed++;
      result.removedIds.push(asset.id);
    } catch (e) {
      const missing = e instanceof Error && "code" in e && e.code === "ENOENT";
      if (missing) {
        result.removed++;
        result.removedIds.push(asset.id);
      } else {
        result.failed++;
      }
    }
  }
  return result;
}
