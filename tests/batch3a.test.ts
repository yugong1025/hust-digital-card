import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { signToken } from "@/lib/auth";
import { GET as visGET, PUT as visPUT } from "@/app/api/visibility/route";
import { GET as profGET, PUT as profPUT } from "@/app/api/profile/route";
import { GET as projGET, PUT as projPUT } from "@/app/api/projects/route";
import { GET as siteGET } from "@/app/api/site/route";
import { POST as uploadPOST } from "@/app/api/upload/route";
import { GET as fileGET } from "@/app/api/files/[id]/route";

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
  prisma.user.create({ data: { email: `b3a-${Date.now()}-${seq++}@test.local`, password: "salt:hash" } });

describe("第三批 A：档案 / 公开权限 / 项目", () => {
  let a: { id: string };
  let b: { id: string };
  let ta = "";
  let tb = "";

  beforeAll(async () => {
    a = await makeUser();
    b = await makeUser();
    ta = await signToken(a.id);
    tb = await signToken(b.id);
  });

  afterAll(async () => {
    const ids = [a.id, b.id];
    await prisma.project.deleteMany({ where: { userId: { in: ids } } });
    await prisma.userVisibility.deleteMany({ where: { userId: { in: ids } } });
    await prisma.profile.deleteMany({ where: { userId: { in: ids } } });
    for (const id of ids) await prisma.user.delete({ where: { id } }).catch(() => {});
  });

  it("公开权限默认私密；PUT 后真实生效；studentId 永不公开", async () => {
    await profPUT(req("http://x/api/profile", "PUT", ta, { name: "A", wechat: "wx-a", studentId: "S1" }));

    const site1 = await (await siteGET(req(`http://x/api/site?userId=${a.id}`, "GET", null))).json();
    expect(site1.profile.wechat).toBeUndefined();
    expect(site1.profile.studentId).toBeUndefined();

    const put = await visPUT(req("http://x/api/visibility", "PUT", ta, { fields: { wechat: true } }));
    expect(put.status).toBe(200);

    const site2 = await (await siteGET(req(`http://x/api/site?userId=${a.id}`, "GET", null))).json();
    expect(site2.profile.wechat).toBe("wx-a");
    expect(site2.profile.studentId).toBeUndefined();
  });

  it("非法字段名 → 400", async () => {
    const r = await visPUT(req("http://x/api/visibility", "PUT", ta, { fields: { password: true } }));
    expect(r.status).toBe(400);
    const r2 = await visPUT(req("http://x/api/visibility", "PUT", ta, { fields: { studentId: true } }));
    expect(r2.status).toBe(400);
  });

  it("未登录写接口 → 401", async () => {
    expect((await visPUT(req("http://x/api/visibility", "PUT", null, { fields: {} }))).status).toBe(401);
    expect((await profPUT(req("http://x/api/profile", "PUT", null, { name: "x" }))).status).toBe(401);
    expect((await projPUT(req("http://x/api/projects", "PUT", null, { items: [] }))).status).toBe(401);
  });

  it("档案新字段保存后可读取（刷新恢复）", async () => {
    await profPUT(
      req("http://x/api/profile", "PUT", ta, {
        name: "A",
        researchDirection: "人工智能",
        skills: "TypeScript,React",
        tags: "华科,3D",
        motto: "用 3D 让华科被看见",
      }),
    );
    const g = await (await profGET(req("http://x/api/profile", "GET", ta))).json();
    expect(g.profile.researchDirection).toBe("人工智能");
    expect(g.profile.skills).toBe("TypeScript,React");
    expect(g.profile.tags).toBe("华科,3D");
    expect(g.profile.motto).toBe("用 3D 让华科被看见");
  });

  it("不同用户档案隔离", async () => {
    await profPUT(req("http://x/api/profile", "PUT", tb, { name: "B" }));
    const gb = await (await profGET(req("http://x/api/profile", "GET", tb))).json();
    expect(gb.profile.name).toBe("B");
    const ga = await (await profGET(req("http://x/api/profile", "GET", ta))).json();
    expect(ga.profile.name).toBe("A");
  });

  it("项目创建 / 排序持久化 / 公开隔离 / 删除", async () => {
    const put = await projPUT(
      req("http://x/api/projects", "PUT", ta, {
        items: [
          { title: "公开项目", category: "科研项目", isPublic: true, sortOrder: 0 },
          { title: "私密项目", category: "个人创作", isPublic: false, sortOrder: 1 },
        ],
      }),
    );
    expect(put.status).toBe(200);
    const created = await put.json();
    expect(created.items.length).toBe(2);
    expect(created.items[0].title).toBe("公开项目");

    // 公开接口只含公开项目
    const site = await (await siteGET(req(`http://x/api/site?userId=${a.id}`, "GET", null))).json();
    expect(site.projects.map((p: { title: string }) => p.title)).toEqual(["公开项目"]);

    // 排序：反转后持久化
    const reversed = [...created.items].reverse();
    await projPUT(
      req("http://x/api/projects", "PUT", ta, {
        items: reversed.map((p: Record<string, unknown>, i: number) => ({
          id: p.id,
          title: p.title,
          category: p.category,
          isPublic: p.isPublic,
          sortOrder: i,
        })),
      }),
    );
    const g = await (await projGET(req("http://x/api/projects", "GET", ta))).json();
    expect(g.items[0].title).toBe("私密项目");

    // 删除一个
    await projPUT(
      req("http://x/api/projects", "PUT", ta, {
        items: [{ id: g.items[0].id, title: g.items[0].title, category: g.items[0].category, isPublic: false, sortOrder: 0 }],
      }),
    );
    const after = await (await projGET(req("http://x/api/projects", "GET", ta))).json();
    expect(after.items.length).toBe(1);
  });

  it("不同用户项目隔离：B 看不到 A 的项目", async () => {
    const gb = await (await projGET(req("http://x/api/projects", "GET", tb))).json();
    expect(gb.items.length).toBe(0);
  });

  it("私密项目封面匿名不可读；公开项目封面匿名可读（可见性跟随项目）", async () => {
    const fd = new FormData();
    fd.append(
      "file",
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], "cover.png", {
        type: "image/png",
      }),
    );
    fd.append("purpose", "cover");
    const up = await uploadPOST(
      new NextRequest("http://x/api/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${ta}` },
        body: fd,
      }),
    );
    expect(up.status).toBe(201);
    const upD = await up.json();

    // 私密项目 → 封面私有，匿名 401
    await projPUT(
      req("http://x/api/projects", "PUT", ta, {
        items: [{ title: "私密项目", category: "个人创作", imageUrl: upD.url, isPublic: false }],
      }),
    );
    const noAuth = await fileGET(
      new NextRequest(`http://x/api/files/${upD.fileId}`),
      { params: Promise.resolve({ id: upD.fileId }) },
    );
    expect(noAuth.status).toBe(401);

    // 公开项目 → 封面公开（同步），匿名 200
    await projPUT(
      req("http://x/api/projects", "PUT", ta, {
        items: [{ title: "公开项目", category: "个人创作", imageUrl: upD.url, isPublic: true }],
      }),
    );
    const anon = await fileGET(
      new NextRequest(`http://x/api/files/${upD.fileId}`),
      { params: Promise.resolve({ id: upD.fileId }) },
    );
    expect(anon.status).toBe(200);
  });
});
