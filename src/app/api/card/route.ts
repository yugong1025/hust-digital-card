import { NextRequest, NextResponse } from "next/server";
import { userIdFromRequest } from "@/lib/auth";
import { getCard, updateCard } from "@/lib/cardService";

// GET /api/card  → { card, showcase }（无则自动创建空名片/展示台）
// PUT /api/card  body: { theme?, sceneConfig?, qrMatrix?, qrMatrixVersion?, isPublished? }
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { card, showcase } = await getCard(userId);
  return NextResponse.json({ card, showcase }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const card = await updateCard(userId, body ?? {});
    return NextResponse.json({ card });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
