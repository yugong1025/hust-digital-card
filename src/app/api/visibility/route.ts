import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

// 允许设置公开状态的字段白名单（严禁接受任意数据库字段名）
const VISIBLE_FIELDS: Record<string, true> = {
  phone: true,
  wechat: true,
  email: true,
  website: true,
  github: true,
  researchDirection: true,
  interests: true,
  skills: true,
  tags: true,
  bio: true,
  motto: true,
};

const hasOwn = (obj: Record<string, unknown>, key: string) =>
  Object.prototype.hasOwnProperty.call(obj, key);

// GET /api/visibility → { fields: { key: boolean } }（未设置=私密，即 false）
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rows = await prisma.userVisibility.findMany({ where: { userId } });
  const fields = Object.fromEntries(rows.map((r) => [r.fieldKey, r.isPublic]));
  return NextResponse.json({ fields }, { headers: { "Cache-Control": "no-store" } });
}

// PUT /api/visibility body: { fields: { key: boolean } } → 仅接受白名单 key
export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const input = body?.fields;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return NextResponse.json({ error: "fields object required" }, { status: 400 });
    }
    const entries = Object.entries(input as Record<string, unknown>);
    for (const [key, value] of entries) {
      if (!hasOwn(VISIBLE_FIELDS, key)) {
        return NextResponse.json({ error: `invalid field: ${key}` }, { status: 400 });
      }
      if (typeof value !== "boolean") {
        return NextResponse.json({ error: `invalid value for ${key}` }, { status: 400 });
      }
    }
    const results = await prisma.$transaction(
      entries.map(([key, value]) =>
        prisma.userVisibility.upsert({
          where: { userId_fieldKey: { userId, fieldKey: key } },
          create: { userId, fieldKey: key, isPublic: value === true },
          update: { isPublic: value === true },
        }),
      ),
    );
    const fields = Object.fromEntries(results.map((r) => [r.fieldKey, r.isPublic]));
    return NextResponse.json({ fields });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
