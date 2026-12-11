// 第二批回填脚本（幂等，可重复执行）
// 1) Profile：nickname <- name，bio <- intro
// 2) Resume JSON -> Project（sourceType+sourceId 唯一，重复执行不产生重复行）
// 运行：node scripts/backfill-batch2.mjs
import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";

const prisma = new PrismaClient();
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const ym = (v) => (typeof v === "string" && /^\d{4}-\d{1,2}/.test(v) ? v.slice(0, 7) : null);

async function main() {
  const before = {
    users: await prisma.user.count(),
    profiles: await prisma.profile.count(),
    resumes: await prisma.resume.count(),
    projects: await prisma.project.count(),
  };
  console.log("[backfill] before:", before);

  // 1) Profile 昵称/简介
  let pUpdated = 0;
  for (const p of await prisma.profile.findMany()) {
    const data = {};
    if (!p.nickname) data.nickname = p.name;
    if (!p.bio && p.intro) data.bio = p.intro;
    if (Object.keys(data).length) {
      await prisma.profile.update({ where: { id: p.id }, data });
      pUpdated++;
    }
  }
  console.log("[backfill] profiles updated:", pUpdated);

  // 2) Resume JSON -> Project
  let attempts = 0;
  let errors = 0;
  for (const r of await prisma.resume.findMany()) {
    let json;
    try {
      json = JSON.parse(r.data);
    } catch (e) {
      errors++;
      console.error("[backfill] parse error resume=", r.id, e instanceof Error ? e.message : e);
      continue;
    }
    const upsert = async (sourceType, sourceId, data) => {
      attempts++;
      try {
        await prisma.project.upsert({
          where: { userId_sourceType_sourceId: { userId: r.userId, sourceType, sourceId } },
          create: { userId: r.userId, sourceType, sourceId, ...data },
          update: {},
        });
      } catch (e) {
        errors++;
        console.error("[backfill] upsert error", r.id, sourceType, sourceId, e instanceof Error ? e.message : e);
      }
    };
    for (const e of json.experiences ?? []) {
      if (!e?.title) continue;
      const start = ym(e.start);
      await upsert("resume-experience", hash(`${e.title}|${start ?? ""}|${e.org ?? ""}`), {
        title: e.title,
        category: "实习/工作",
        startDate: start,
        endDate: ym(e.end),
        role: e.org ?? null,
        description: e.description ?? null,
      });
    }
    for (const ed of json.education ?? []) {
      if (!ed?.school) continue;
      const start = ym(ed.start);
      await upsert("resume-education", hash(`${ed.school}|${start ?? ""}`), {
        title: ed.school,
        category: "教育",
        startDate: start,
        endDate: ym(ed.end),
        role: ed.degree ?? null,
        description: ed.major ? `专业：${ed.major}` : null,
      });
    }
    for (const pj of json.projects ?? []) {
      if (!pj?.name) continue;
      await upsert("resume-project", hash(`${pj.name}|${(pj.tags ?? []).join(",")}`), {
        title: pj.name,
        category: "项目",
        description: pj.description ?? null,
      });
    }
  }
  console.log("[backfill] project upsert attempts:", attempts, "errors:", errors);

  const after = {
    users: await prisma.user.count(),
    profiles: await prisma.profile.count(),
    resumes: await prisma.resume.count(),
    projects: await prisma.project.count(),
  };
  console.log("[backfill] after:", after);
  console.log("[backfill] delta profiles:", after.profiles - before.profiles, "resumes:", after.resumes - before.resumes, "projects:", after.projects - before.projects);
}

main()
  .catch((e) => {
    console.error("[backfill] fatal:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
