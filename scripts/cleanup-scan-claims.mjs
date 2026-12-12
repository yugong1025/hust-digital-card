// 扫描导入孤儿资产清理：逾期认领且无展品引用 → 删记录 + 删文件
import { PrismaClient } from "@prisma/client";
import { unlink } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const now = new Date();

const candidates = await prisma.fileAsset.findMany({
  where: { purpose: "model", OR: [{ leaseUntil: { lt: now } }, { leaseUntil: null, bytes: 0, url: "" }] },
  select: { id: true, path: true, userId: true },
});

let removed = 0, skipped = 0, failed = 0;
for (const asset of candidates) {
  const referenced = await prisma.showcaseItem.findFirst({ where: { modelUrl: `/api/files/${asset.id}` }, select: { id: true } });
  if (referenced) { skipped++; continue; }
  if (!asset.path || !path.resolve(asset.path).startsWith(UPLOAD_ROOT)) { skipped++; continue; }
  const deleted = await prisma.fileAsset.deleteMany({
    where: { id: asset.id, OR: [{ leaseUntil: { lt: new Date() } }, { leaseUntil: null, bytes: 0, url: "" }] },
  });
  if (deleted.count === 0) { skipped++; continue; }
  try { await unlink(asset.path); removed++; }
  catch (e) { if (e && e.code === "ENOENT") { removed++; } else { failed++; console.error("unlink failed", asset.id, e?.message); } }
}

console.log(JSON.stringify({ at: now.toISOString(), scanned: candidates.length, removed, skipped, failed }));
await prisma.$disconnect();
