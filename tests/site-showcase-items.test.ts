// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { GET } from "@/app/api/site/route";
import { siteItemsToViews } from "@/lib/siteShowcase";

describe("访客公开展品：接口白名单与场景映射", () => {
  let userId = "";

  beforeAll(async () => {
    const u = await prisma.user.create({ data: { email: `visitor-${Date.now()}@test.local`, password: "salt:hash" } });
    userId = u.id;
    await prisma.profile.create({ data: { userId, name: "访客测试", college: "计算机学院" } });
    const card = await prisma.businessCard.create({ data: { userId } });
    const sc = await prisma.showcase.create({ data: { cardId: card.id } });
    await prisma.showcaseItem.createMany({
      data: [
        { showcaseId: sc.id, title: "公开甲", modelUrl: "/models/Flamingo.glb", isPublic: true, sortOrder: 0, positionX: 0, positionY: 0, positionZ: 0, scale: 1 },
        { showcaseId: sc.id, title: "私密乙", modelUrl: "/models/Horse.glb", isPublic: false, sortOrder: 1, positionX: 1, positionY: 0, positionZ: 0, scale: 1 },
        { showcaseId: sc.id, title: "公开丙", modelUrl: "/models/Parrot.glb", isPublic: true, sortOrder: 2, positionX: -1, positionY: 0, positionZ: 0.5, scale: 2, rotationY: 1.2 },
      ],
    });
  });

  afterAll(async () => {
    await prisma.showcaseItem.deleteMany({ where: { showcase: { card: { userId } } } });
    await prisma.showcase.deleteMany({ where: { card: { userId } } });
    await prisma.businessCard.deleteMany({ where: { userId } });
    await prisma.profile.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("只返回公开展品，按 sortOrder 升序，且不含私密展品", async () => {
    const res = await GET(new NextRequest(`http://localhost/api/site?userId=${userId}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    const items = body.showcaseItems as Array<Record<string, unknown>>;
    expect(items.map((i) => i.title)).toEqual(["公开甲", "公开丙"]);
    expect(items.some((i) => i.title === "私密乙")).toBe(false);
  });

  it("公开展品包含位置/旋转/缩放字段（供 3D 场景使用）", async () => {
    const res = await GET(new NextRequest(`http://localhost/api/site?userId=${userId}`));
    const items = (await res.json()).showcaseItems as Array<Record<string, unknown>>;
    const third = items.find((i) => i.title === "公开丙");
    expect(third).toMatchObject({ positionX: -1, positionZ: 0.5, scale: 2, rotationY: 1.2, modelUrl: "/models/Parrot.glb" });
  });

  it("映射为场景视图时保留位置/旋转/缩放与模型地址", () => {
    const views = siteItemsToViews([
      {
        id: "s1",
        modelUrl: "/models/Flamingo.glb",
        positionX: 1,
        positionY: 0,
        positionZ: -2,
        rotationX: 0,
        rotationY: 0.5,
        rotationZ: 0,
        scale: 1.5,
        title: "展品",
        category: "扫描",
        description: null,
        imageUrl: null,
      },
    ]);
    expect(views[0]).toMatchObject({ id: "s1", modelUrl: "/models/Flamingo.glb", pos: [1, 0, -2], rot: [0, 0.5, 0], scale: 1.5 });
  });

  it("未知用户返回空展品（不报错、不泄露）", async () => {
    const res = await GET(new NextRequest("http://localhost/api/site?userId=not-exist-user"));
    expect(res.status).toBe(200);
    expect((await res.json()).showcaseItems).toEqual([]);
  });
});
