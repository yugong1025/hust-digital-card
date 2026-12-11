import { NextRequest, NextResponse } from "next/server";
import { userIdFromRequest } from "@/lib/auth";
import { getCard, saveShowcase, ShowcaseConflictError } from "@/lib/cardService";

// GET /api/showcase → { version, items }
// PUT /api/showcase body: { version, items:[{title?,category?,imageUrl?,modelUrl?,pos:[x,y,z],rot:[x,y,z],scale,sortOrder?,isPublic?}] }
//   版本不符 → 409 { error:"conflict", currentVersion }
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { showcase } = await getCard(userId);
  return NextResponse.json(
    { version: showcase.version, items: showcase.items },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const result = await saveShowcase(userId, body?.version, body?.items);
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof ShowcaseConflictError) {
      return NextResponse.json({ error: "conflict", currentVersion: e.currentVersion }, { status: 409 });
    }
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
