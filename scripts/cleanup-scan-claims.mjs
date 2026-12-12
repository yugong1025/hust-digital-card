// 扫描导入孤儿清理：原子取清理权（含展品引用检查）→ 删文件 → 删记录
import { PrismaClient } from "@prisma/client";
import { unlink } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const CLEANUP_LEASE_MS = 30_000;
const now = new Date();

const candidates = await prisma.fileAsset.findMany({
  where: { purpose: "model", OR: [{ leaseUntil: { lt: now } }, { leaseUntil: null }] },
  select: { id: true, path: true },
});

const stats = { scanned: candidates.length, removed: 0, skipped: 0, failed: 0 };
for (const asset of candidates) {
  if (!asset.path || !path.resolve(asset.path).startsWith(UPLOAD_ROOT)) { stats.skipped++; continue; }
  const marker = new Date(Date.now() + CLEANUP_LEASE_MS);
  const acquired = await prisma.$executeRaw`
    UPDATE "FileAsset" SET "cleaningUntil" = ${marker}
    WHERE "id" = ${asset.id}
      AND ("leaseUntil" IS NULL OR "leaseUntil" < ${now})
      AND ("cleaningUntil" IS NULL OR "cleaningUntil" < ${now})
      AND NOT EXISTS (SELECT 1 FROM "ShowcaseItem" WHERE "modelUrl" = ${"/api/files/" + asset.id})
  `;
  if (Number(acquired) !== 1) { stats.skipped++; continue; }
  try {
    await unlink(asset.path);
  } catch (e) {
    if (!(e && e.code === "ENOENT")) {
      await prisma.$executeRaw`UPDATE "FileAsset" SET "cleaningUntil" = NULL WHERE "id" = ${asset.id} AND "cleaningUntil" = ${marker}`;
      stats.failed++;
      console.error("unlink failed", asset.id, e?.message);
      continue;
    }
  }
  const deleted = await prisma.fileAsset.deleteMany({ where: { id: asset.id, cleaningUntil: marker } });
  if (deleted.count === 1) stats.removed++;
  else stats.skipped++;
}

console.log(JSON.stringify({ at: now.toISOString(), ...stats }));
await prisma.$disconnect();
