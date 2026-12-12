import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";
import { ApiError, getScanTask } from "@/lib/scanService";

export const runtime = "nodejs";

const MAX_MODEL_BYTES = 10 * 1024 * 1024;
const MAX_ITEMS = 8;

// POST /api/showcase/scan-import body: { taskId }
// 把已成功的扫描任务转成展品：校验归属/模型文件 → 下载到 /models → 创建私密展品（幂等：同一任务只生成一条）
export async function POST(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: { taskId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const taskId = typeof body?.taskId === "string" ? body.taskId : "";
  if (!taskId) return NextResponse.json({ error: "taskId required" }, { status: 400 });

  // 任务归属 + 状态（只能导入自己的、已成功的任务）
  let task;
  try {
    task = await getScanTask(userId, taskId);
  } catch (e) {
    if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
  if (task.status !== "SUCCEEDED" || !task.modelUrl) {
    return NextResponse.json({ error: "扫描尚未成功完成" }, { status: 409 });
  }

  // 展馆归属（一张名片一个展示台）
  const showcase = await prisma.showcase.findFirst({ where: { card: { userId } } });
  if (!showcase) return NextResponse.json({ error: "尚未创建展示台" }, { status: 404 });

  // 幂等：同一扫描任务（同 modelUrl）只生成一条展品
  const existing = await prisma.showcaseItem.findFirst({ where: { showcaseId: showcase.id, modelUrl: task.modelUrl } });
  if (existing) return NextResponse.json({ item: existing, duplicated: true }, { status: 200 });

  const count = await prisma.showcaseItem.count({ where: { showcaseId: showcase.id } });
  if (count >= MAX_ITEMS) return NextResponse.json({ error: `展品数量已达上限（${MAX_ITEMS}）` }, { status: 409 });

  // 下载真实扫描模型：超时/大小/魔数校验，失败不落盘不建记录
  let buf: Buffer;
  try {
    const res = await fetch(task.modelUrl, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`下载失败 HTTP ${res.status}`);
    buf = Buffer.from(await res.arrayBuffer());
  } catch (e) {
    return NextResponse.json({ error: "扫描模型下载失败：" + (e as Error).message }, { status: 502 });
  }
  if (buf.length > MAX_MODEL_BYTES) return NextResponse.json({ error: "扫描模型超过 10MB 上限" }, { status: 400 });
  if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "glTF") {
    return NextResponse.json({ error: "扫描结果不是合法的 GLB 模型" }, { status: 400 });
  }

  const fileName = `scan-${taskId}-${randomUUID().slice(0, 8)}.glb`;
  await fs.writeFile(path.join(process.cwd(), "public", "models", fileName), buf);

  // 初始位置按已有数量错位，避免叠在原点；默认私密
  const pos = [((count % 3) - 1) * 0.9, 0, Math.floor(count / 3) * 0.8 - 0.8];
  const item = await prisma.showcaseItem.create({
    data: {
      showcaseId: showcase.id,
      title: "扫描展品",
      category: "扫描",
      imageUrl: task.imageUrl,
      modelUrl: `/models/${fileName}`,
      projectId: null,
      isPublic: false,
      positionX: pos[0],
      positionY: pos[1],
      positionZ: pos[2],
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      scale: 1,
      sortOrder: count,
    },
  });

  return NextResponse.json({ item, duplicated: false }, { status: 201 });
}
