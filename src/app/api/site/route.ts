import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { classifyResume, type ResumeInput } from "@/lib/resume";

// GET /api/site?userId=<id> → { profile, resume, classification }
// 公开接口（无需鉴权），仅返回可对外展示的资料 + 简历内容，供「个人详细网站」访客视图使用。
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  const profile = await prisma.profile.findUnique({ where: { userId } });
  if (!profile) {
    return NextResponse.json({ profile: null, resume: null, classification: null });
  }

  const row = await prisma.resume.findUnique({ where: { userId } });
  const resume: ResumeInput | null = row ? (JSON.parse(row.data) as ResumeInput) : null;

  return NextResponse.json({
    profile: {
      name: profile.name,
      college: profile.college,
      major: profile.major,
      intro: profile.intro,
    },
    resume,
    classification: classifyResume(resume ?? {}),
  });
}
