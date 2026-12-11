import { NextRequest, NextResponse } from "next/server";
import { userIdFromRequest } from "@/lib/auth";
import { ApiError, cancelScanTask } from "@/lib/scanService";

// POST /api/scan/cancel body: { id }
export async function POST(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const task = await cancelScanTask(userId, typeof body?.id === "string" ? body.id : "");
    return NextResponse.json({ task });
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "cancel failed" }, { status: 500 });
  }
}
