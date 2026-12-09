import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";
import { classifyResume, type ResumeInput } from "@/lib/resume";

// GET /api/resume → { profile, resume, classification }（resume 未存时为 null，classification 按空素材判）
// PUT /api/resume body: { experiences?, skills?, education?, projects? } → { resume, classification }
// 均需 Authorization: Bearer <token>
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const profile = await prisma.profile.findUnique({ where: { userId } });
  const row = await prisma.resume.findUnique({ where: { userId } });
  const resume: ResumeInput | null = row ? (JSON.parse(row.data) as ResumeInput) : null;
  return NextResponse.json({ profile, resume, classification: classifyResume(resume ?? {}) });
}

function bad(msg: string) {
  return NextResponse.json({ error: msg }, { status: 400 });
}

export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const experiences = body?.experiences ?? [];
    const skills = body?.skills ?? [];
    const education = body?.education ?? [];
    const projects = body?.projects ?? [];
    if (!Array.isArray(experiences) || !Array.isArray(skills) || !Array.isArray(education) || !Array.isArray(projects)) {
      return bad("experiences/skills/education/projects must be arrays");
    }
    for (const e of experiences) {
      if (typeof e?.title !== "string" || !e.title.trim() || typeof e?.start !== "string" || !/^\d{4}-\d{1,2}/.test(e.start)) {
        return bad("each experience needs title and start (YYYY-MM)");
      }
    }
    for (const s of skills) if (typeof s !== "string") return bad("skills must be strings");
    for (const p of projects) if (typeof p?.name !== "string" || !p.name.trim()) return bad("each project needs name");
    const data: ResumeInput = { experiences, skills, education, projects };
    const row = await prisma.resume.upsert({
      where: { userId },
      create: { userId, data: JSON.stringify(data) },
      update: { data: JSON.stringify(data) },
    });
    return NextResponse.json({ resume: JSON.parse(row.data), classification: classifyResume(data) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}