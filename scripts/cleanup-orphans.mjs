// 孤儿文件清理（后续清理流程）：
// 1) 删除 public/uploads 与 private/uploads 中不在 FileAsset 表里的文件（替换/删除后残留）
// 2) 报告 FileAsset 中磁盘文件缺失的记录（unlink 失败的兜底信号）
// 运行：node --env-file=.env scripts/cleanup-orphans.mjs
import { PrismaClient } from "@prisma/client";
import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";

const prisma = new PrismaClient();
const roots = [
  path.join(process.cwd(), "public", "uploads"),
  path.join(process.cwd(), "private", "uploads"),
];

async function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

async function main() {
  const assets = await prisma.fileAsset.findMany({ select: { id: true, path: true } });
  const known = new Set(assets.map((a) => a.path).filter(Boolean));
  let removed = 0;

  for (const root of roots) {
    for (const file of await walk(root)) {
      if (known.has(file)) continue;
      try {
        await unlink(file);
        removed++;
        console.log("[cleanup] orphan removed", file);
      } catch (e) {
        console.error("[cleanup] unlink failed", file, e instanceof Error ? e.message : e);
      }
    }
  }

  let missing = 0;
  for (const a of assets) {
    if (!a.path) continue;
    try {
      await stat(a.path);
    } catch {
      missing++;
      console.warn("[cleanup] missing file for asset", a.id, a.path);
    }
  }

  console.log("[cleanup] done. removed:", removed, "missing:", missing);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
