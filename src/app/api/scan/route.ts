import { NextRequest, NextResponse } from "next/server";
import { userIdFromRequest } from "@/lib/auth";
import { ApiError, createScanTask, getScanTask, runScanTask } from "@/lib/scanService";

function fail(e: unknown) {
  if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
  // 不把内部异常/密钥/第三方凭据直接回传
  return NextResponse.json({ error: "scan failed" }, { status: 500 });
}

// POST /api/scan body: { imageUrl, provider?, idempotencyKey }
// 创建（幂等+额度）后立即执行；成功 201 { task }，重复请求 200 { task, duplicated:true }
export async function POST(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const { task, duplicated } = await createScanTask(userId, body ?? {});
    if (duplicated) return NextResponse.json({ task, duplicated: true }, { status: 200 });
    try {
      const done = await runScanTask(userId, task.id);
      return NextResponse.json({ task: done, duplicated: false }, { status: 201 });
    } catch (e) {
      if (e instanceof ApiError && e.status === 502) {
        return NextResponse.json({ error: e.message, taskId: task.id }, { status: 502 });
      }
      throw e;
    }
  } catch (e) {
    return fail(e);
  }
}

// GET /api/scan?id=<taskId>  （只能读自己的）
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const id = req.nextUrl.searchParams.get("id") ?? "";
    const task = await getScanTask(userId, id);
    return NextResponse.json({ task }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return fail(e);
  }
}
