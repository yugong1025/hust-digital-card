import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { classifyResume, type ResumeInput } from "@/lib/resume";

// GET /api/site?userId=<id>
// 公开接口：字段白名单组装；绝不返回完整 Profile / Resume / User 对象；学号永不返回。
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  const profile = await prisma.profile.findUnique({ where: { userId } });
  if (!profile) {
    return NextResponse.json(
      { profile: null, projects: [], resume: null, classification: null, showcaseItems: [], qrImageUrl: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const visRows = await prisma.userVisibility.findMany({ where: { userId } });
  const vis: Record<string, boolean> = Object.fromEntries(visRows.map((v) => [v.fieldKey, v.isPublic]));

  // 白名单：基础字段公开；可切换字段仅 isPublic；studentId 永不出现
  const publicProfile = {
    name: profile.name,
    nickname: profile.nickname,
    avatarUrl: profile.avatarUrl,
    college: profile.college,
    major: profile.major,
    grade: profile.grade,
    intro: profile.intro,
    ...(vis.bio ? { bio: profile.bio } : {}),
    ...(vis.phone ? { phone: profile.phone } : {}),
    ...(vis.wechat ? { wechat: profile.wechat } : {}),
    ...(vis.email ? { email: profile.email } : {}),
    ...(vis.website ? { website: profile.website } : {}),
    ...(vis.github ? { github: profile.github } : {}),
    ...(vis.researchDirection ? { researchDirection: profile.researchDirection } : {}),
    ...(vis.interests ? { interests: profile.interests } : {}),
    ...(vis.skills ? { skills: profile.skills } : {}),
    ...(vis.tags ? { tags: profile.tags } : {}),
    ...(vis.motto ? { motto: profile.motto } : {}),
  };

  const publicProjects = await prisma.project.findMany({
    where: { userId, isPublic: true },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      title: true,
      category: true,
      description: true,
      startDate: true,
      endDate: true,
      role: true,
      imageUrl: true,
      externalUrl: true,
      sortOrder: true,
    },
  });

  const card = await prisma.businessCard.findUnique({ where: { userId } });
  const showcase = card
    ? await prisma.showcase.findUnique({
        where: { cardId: card.id },
        include: {
          items: {
            where: { isPublic: true },
            orderBy: { sortOrder: "asc" },
            include: { project: { select: { id: true, title: true, category: true, isPublic: true } } },
          },
        },
      })
    : null;

  // 仅返回公开字段；关联项目摘要只在项目 isPublic 时附带，避免私密项目泄露
  const publicShowcaseItems = (showcase?.items ?? []).map((it) => ({
    id: it.id,
    title: it.title,
    category: it.category,
    description: it.description,
    imageUrl: it.imageUrl,
    modelUrl: it.modelUrl,
    positionX: it.positionX,
    positionY: it.positionY,
    positionZ: it.positionZ,
    rotationX: it.rotationX,
    rotationY: it.rotationY,
    rotationZ: it.rotationZ,
    scale: it.scale,
    sortOrder: it.sortOrder,
    project:
      it.project && it.project.isPublic
        ? { id: it.project.id, title: it.project.title, category: it.project.category }
        : null,
  }));

  // 简历：只返回公开项目的「投影」，不返回原始 Resume JSON
  const experienceLike = publicProjects.filter((p) => p.category === "实习/工作");
  const educationLike = publicProjects.filter((p) => p.category === "教育");
  const projectLike = publicProjects.filter((p) => p.category === "项目");
  const resumeProjection: ResumeInput = {
    experiences: experienceLike.map((p) => ({
      title: p.title,
      org: p.role ?? undefined,
      start: p.startDate ?? "",
      end: p.endDate ?? null,
      description: p.description ?? undefined,
    })),
    education: educationLike.map((p) => ({
      school: p.title,
      degree: p.role ?? undefined,
      major: p.description?.replace(/^专业：/, "") || undefined,
      start: p.startDate ?? undefined,
      end: p.endDate ?? undefined,
    })),
    skills: [],
    projects: projectLike.map((p) => ({ name: p.title, description: p.description ?? undefined })),
  };

  return NextResponse.json(
    {
      profile: publicProfile,
      projects: publicProjects,
      resume: resumeProjection,
      classification: classifyResume(resumeProjection),
      qrImageUrl: card?.qrImageUrl ?? null,
      qrMatrixStatus: card?.qrMatrixStatus ?? null,
      showcaseItems: publicShowcaseItems,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
