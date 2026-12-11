import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { signToken } from "@/lib/auth";
import { getCard, saveShowcase } from "@/lib/cardService";
import { GET as scGET, PUT as scPUT } from "@/app/api/showcase/route";
import { GET as siteGET } from "@/app/api/site/route";

function req(url: string, method: string, token: string | null, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

let seq = 0;
const makeUser = () =>
  prisma.user.create({ data: { email: `b3b-${Date.now()}-${seq++}@test.local`, password: "salt:hash" } });

describe("第三批 B1：多展品数据结构与 API", () => {
  let a: { id: string };
  let b: { id: string };
  let ta = "";
  let tb = "";

  beforeAll(async () => {
    a = await makeUser();
    b = await makeUser();
    ta = await signToken(a.id);
    tb = await signToken(b.id);
    // /api/site 无档案会提前返回，创建基础档案用于公开展品投影测试
    await prisma.profile.create({ data: { userId: a.id, name: "A" } });
  });

  afterAll(async () => {
    for (const id of [a.id, b.id]) {
      const c = await prisma.businessCard.findUnique({ where: { userId: id } });
      if (c) {
        const s = await prisma.showcase.findUnique({ where: { cardId: c.id } });
        if (s) await prisma.showcaseItem.deleteMany({ where: { showcaseId: s.id } });
        await prisma.showcase.deleteMany({ where: { cardId: c.id } });
        await prisma.businessCard.deleteMany({ where: { id: c.id } });
      }
      await prisma.project.deleteMany({ where: { userId: id } });
      await prisma.fileAsset.deleteMany({ where: { userId: id } });
      await prisma.profile.deleteMany({ where: { userId: id } });
      await prisma.user.delete({ where: { id } }).catch(() => {});
    }
  });

  it("旧单展品数据兼容：新字段为 null 且可读取", async () => {
    const { showcase } = await getCard(a.id);
    await prisma.showcaseItem.create({
      data: { showcaseId: showcase.id, title: "旧展品", positionX: 0.1, scale: 1, isPublic: true },
    });
    const res = await scGET(req("http://x/api/showcase", "GET", ta));
    const d = await res.json();
    expect(d.items.length).toBe(1);
    expect(d.items[0].title).toBe("旧展品");
    expect(d.items[0].description).toBeNull();
    expect(d.items[0].projectId).toBeNull();
    expect(d.items[0].createdAt).toBeTruthy();
  });

  it("多展品批量创建与读取（含 description/projectId）", async () => {
    const { showcase } = await getCard(a.id);
    const res = await scPUT(
      req("http://x/api/showcase", "PUT", ta, {
        version: showcase.version,
        items: [
          { title: "展品A", description: "介绍A", pos: [0, 0.5, 0], rot: [0, 0, 0], scale: 1, isPublic: true },
          { title: "展品B", description: "介绍B", pos: [0.5, 0.5, 0.5], rot: [0, 1, 0], scale: 1.2, isPublic: false },
          { title: "展品C", description: "介绍C", pos: [-0.5, 0.5, -0.5], rot: [0, -1, 0], scale: 0.8, isPublic: true },
        ],
      }),
    );
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.items.length).toBe(3);
    expect(d.items[0].description).toBe("介绍A");

    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    expect(g.items.map((i: { title: string }) => i.title)).toEqual(["展品A", "展品B", "展品C"]);
  });

  it("多展品修改/删除/排序持久化", async () => {
    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    const kept = [g.items[2], g.items[0]].map((it: Record<string, unknown>, i: number) => ({
      id: it.id,
      title: it.title,
      description: it.description,
      pos: [it.positionX, it.positionY, it.positionZ],
      rot: [it.rotationX, it.rotationY, it.rotationZ],
      scale: it.scale,
      sortOrder: i,
      isPublic: it.isPublic,
    }));
    const res = await scPUT(req("http://x/api/showcase", "PUT", ta, { version: g.version, items: kept }));
    expect(res.status).toBe(200);
    const g2 = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    expect(g2.items.length).toBe(2);
    expect(g2.items[0].id).toBe(g.items[2].id);
  });

  it("版本冲突返回 409", async () => {
    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    const res = await scPUT(req("http://x/api/showcase", "PUT", ta, { version: g.version - 1, items: [] }));
    expect(res.status).toBe(409);
    const d = await res.json();
    expect(d.currentVersion).toBe(g.version);
  });

  it("非法位置/缩放被拒绝（NaN/Infinity/超大）", async () => {
    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    const tooBig = await scPUT(
      req("http://x/api/showcase", "PUT", ta, {
        version: g.version,
        items: [{ title: "x", pos: [999, 0, 0], rot: [0, 0, 0], scale: 1 }],
      }),
    );
    expect(tooBig.status).toBe(400);
    const badScale = await scPUT(
      req("http://x/api/showcase", "PUT", ta, {
        version: g.version,
        items: [{ title: "x", pos: [0, 0, 0], rot: [0, 0, 0], scale: 999 }],
      }),
    );
    expect(badScale.status).toBe(400);

    // NaN / Infinity 走服务层校验（JSON 无法表达，直接调用服务）
    await expect(
      saveShowcase(a.id, g.version, [
        { pos: [Number.NaN, 0, 0], rot: [0, 0, 0], scale: 1 },
      ]),
    ).rejects.toThrow();
    await expect(
      saveShowcase(a.id, g.version, [
        { pos: [0, 0, 0], rot: [0, 0, Number.POSITIVE_INFINITY], scale: 1 },
      ]),
    ).rejects.toThrow();
  });

  it("projectId 跨用户关联被拒绝", async () => {
    const bProject = await prisma.project.create({
      data: { userId: b.id, title: "B的项目", category: "科研项目", isPublic: true },
    });
    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    const res = await scPUT(
      req("http://x/api/showcase", "PUT", ta, {
        version: g.version,
        items: [{ title: "x", pos: [0, 0, 0], rot: [0, 0, 0], scale: 1, projectId: bProject.id }],
      }),
    );
    expect(res.status).toBe(400);
  });

  it("删除项目后 ShowcaseItem.projectId 置空", async () => {
    const proj = await prisma.project.create({
      data: { userId: a.id, title: "待删项目", category: "个人创作", isPublic: true },
    });
    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    const res = await scPUT(
      req("http://x/api/showcase", "PUT", ta, {
        version: g.version,
        items: [{ title: "关联展品", pos: [0, 0, 0], rot: [0, 0, 0], scale: 1, projectId: proj.id }],
      }),
    );
    expect(res.status).toBe(200);
    await prisma.project.delete({ where: { id: proj.id } });
    const item = await prisma.showcaseItem.findFirst({ where: { showcase: { card: { userId: a.id } } } });
    expect(item?.projectId).toBeNull();
  });

  it("私密展品不出现在 /api/site；公开展品关联私密项目不泄露摘要", async () => {
    const privateProj = await prisma.project.create({
      data: { userId: a.id, title: "私密项目", category: "个人创作", isPublic: false },
    });
    const g = await (await scGET(req("http://x/api/showcase", "GET", ta))).json();
    const res = await scPUT(
      req("http://x/api/showcase", "PUT", ta, {
        version: g.version,
        items: [
          { title: "公开展品", description: "公开", pos: [0, 0, 0], rot: [0, 0, 0], scale: 1, isPublic: true, projectId: privateProj.id },
          { title: "私密展品", description: "私密", pos: [1, 0, 0], rot: [0, 0, 0], scale: 1, isPublic: false, projectId: privateProj.id },
        ],
      }),
    );
    expect(res.status).toBe(200);

    const site = await (await siteGET(req(`http://x/api/site?userId=${a.id}`, "GET", null))).json();
    expect(site.showcaseItems.map((i: { title: string }) => i.title)).toEqual(["公开展品"]);
    expect(site.showcaseItems[0].project).toBeNull();
    expect(JSON.stringify(site)).not.toContain("私密项目");
    expect(JSON.stringify(site)).not.toContain("私密展品");
  });
});
