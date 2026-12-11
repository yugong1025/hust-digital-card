import { describe, it, expect } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";

describe("数据库一致性备份/恢复", () => {
  it("VACUUM INTO 备份可打开，且各表计数与原库一致", () => {
    const dbPath = path.resolve("prisma/dev.db");
    const bakPath = path.resolve("prisma/dev.db.test-bak");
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
