import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { GET } from "@/app/api/site/route";

describe("/api/site 隐私白名单", () => {
  let userId = "";

  beforeAll(async () => {
    const u = await prisma.user.create({
      data: { email: `privacy-${Date.now()}@test.local`, password: "salt:hash" },
    });
    userId = u.id;
    await prisma.profile.create({
      data: {
        userId,
        name: "隐私测试",
        college: "计算机学院",
        studentId: "U-STUDENT-ID",
        phone: "13800000000",
        wechat: "secret-wx",
        email: "private@x.com",
      },
    });
    await prisma.project.create({
      data: { userId, title: "私有项目", category: "项目", isPublic: false },
    });
    await prisma.project.create({
      data: { userId, title: "公开项目", category: "项目", isPublic: true },
    });
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  });

  it("不泄露学号/未公开联系方式/私有项目", async () => {
    const req = new NextRequest(`http://localhost/api/site?userId=${userId}`);
    const res = await GET(req);
    expect(res.status).toBe(200);
    const d = await res.json();

    expect(d.profile.name).toBe("隐私测试");
    expect(d.profile.college).toBe("计算机学院");
    // 学号永不返回
    expect(d.profile.studentId).toBeUndefined();
    // 联系方式默认私密
    expect(d.profile.phone).toBeUndefined();
    expect(d.profile.wechat).toBeUndefined();
    expect(d.profile.email).toBeUndefined();
    // 只返回公开项目
    expect(d.projects.map((p: { title: string }) => p.title)).toEqual(["公开项目"]);
    // 不返回完整 User/Resume 对象
    expect(d.user).toBeUndefined();
    expect(d.profile.password).toBeUndefined();
  });

  it("缓存头为 no-store（防止 A 的数据被复用给 B）", async () => {
    const req = new NextRequest(`http://localhost/api/site?userId=${userId}`);
    const res = await GET(req);
    expect(res.headers.get("cache-control")).toContain("no-store");
  });
});
