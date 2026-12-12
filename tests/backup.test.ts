import { describe, it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

// 使用测试库（DATABASE_URL 解析，Prisma 相对 schema 目录），不依赖开发库 dev.db
const url = process.env.DATABASE_URL ?? "file:./test.db";
const rel = url.replace(/^file:/, "").split("?")[0];
const clean = rel.replace(/^\.\//, "");
const candidates = [path.resolve("prisma", clean), path.resolve(clean)];
const dbPath = candidates.find((p) => existsSync(p)) ?? candidates[0];
const bakPath = `${dbPath}.test-bak`;

describe.skipIf(!existsSync(dbPath))("数据库一致性备份/恢复", () => {
  it("VACUUM INTO 备份可打开，且各表计数与原库一致", () => {
    if (existsSync(bakPath)) rmSync(bakPath);

    const db = new DatabaseSync(dbPath);
    db.exec(`VACUUM INTO '${bakPath.replace(/\\/g, "/").replace(/'/g, "''")}'`);
    db.close();
    expect(existsSync(bakPath)).toBe(true);

    const bak = new DatabaseSync(bakPath);
    const orig = new DatabaseSync(dbPath);
    for (const t of ["User", "Profile", "Resume", "BusinessCard", "Showcase", "Project"]) {
      const a = bak.prepare(`SELECT count(*) AS c FROM ${t}`).get() as { c: number };
      const b = orig.prepare(`SELECT count(*) AS c FROM ${t}`).get() as { c: number };
      expect(a.c).toBe(b.c);
    }
    bak.close();
    orig.close();
    rmSync(bakPath);
  });
});
