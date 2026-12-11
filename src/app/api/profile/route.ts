import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

// GET /api/profile → { profile }（本人全量，含私密字段）
// PUT /api/profile body: { name, college?, major?, intro?, nickname?, avatarUrl?, grade?, bio?, studentId?, phone?, wechat?, email?, website?, github? }
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const profile = await prisma.profile.findUnique({ where: { userId } });
  return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const name = str(body?.name, 50);
    if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

    // 头像必须是本人上传的 avatar 文件（防止盗用他人 URL）
    let avatarUrl = str(body?.avatarUrl, 400);
    if (avatarUrl) {
      const asset = await prisma.fileAsset.findFirst({
        where: { userId, url: avatarUrl, purpose: "avatar" },
      });
      if (!asset) return NextResponse.json({ error: "avatar not owned" }, { status: 400 });
      avatarUrl = asset.url;
    }

    const data = {
      name,
      college: str(body?.college, 100),
      major: str(body?.major, 100),
      intro: str(body?.intro, 200),
      nickname: str(body?.nickname, 50),
      avatarUrl,
      grade: str(body?.grade, 20),
      bio: str(body?.bio, 2000),
      studentId: str(body?.studentId, 50),
      phone: str(body?.phone, 30),
      wechat: str(body?.wechat, 50),
      email: str(body?.email, 100),
      website: str(body?.website, 300),
      github: str(body?.github, 100),
      researchDirection: str(body?.researchDirection, 200),
      interests: str(body?.interests, 300),
      skills: str(body?.skills, 300),
      tags: str(body?.tags, 300),
      motto: str(body?.motto, 300),
    };
    const profile = await prisma.profile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return NextResponse.json({ profile });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
