import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

// GET /api/profile  → { profile }（未建档案时 profile: null）
// PUT /api/profile  body: { name, college?, major?, intro? } → { profile }（upsert）
// 均需 Authorization: Bearer <token>；401 未登录/ token 无效
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const profile = await prisma.profile.findUnique({ where: { userId } });
  return NextResponse.json({ profile });
}

export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "name required" }, { status: 400 });
    }
    const optional = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
    const data = {
      name,
      college: optional(body?.college),
      major: optional(body?.major),
      intro: optional(body?.intro),
    };
    const profile = await prisma.profile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return NextResponse.json({ profile });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}