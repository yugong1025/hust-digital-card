import { NextRequest, NextResponse } from "next/server";
import { userIdFromRequest } from "@/lib/auth";
import { ApiError, runScanTask } from "@/lib/scanService";

// POST /api/scan/retry body: { id }（FAILED 任务重试，受 MAX_RETRIES 限制）
export async function POST(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const task = await runScanTask(userId, typeof body?.id === "string" ? body.id : "");
    return NextResponse.json({ task });
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: "retry failed" }, { status: 500 });
  }
}
