import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";
import { ApiError, getScanTask } from "@/lib/scanService";

export const runtime = "nodejs";

const MAX_MODEL_BYTES = 10 * 1024 * 1024;
const MAX_ITEMS = 8;
const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
// 仅允许可信扫描服务的模型下载域名（HTTPS）
const ALLOWED_MODEL_HOSTS = ["tripo3d.ai", "meshy.ai"];

function isAllowedModelUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_MODEL_HOSTS.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return false;
  }
}

// 流式下载：每次（含重定向）校验域名；超时；边下边计数，超限即中止
async function downloadModel(modelUrl: string): Promise<Buffer> {
  let current = modelUrl;
  for (let hop = 0; hop < 3; hop++) {
    if (!isAllowedModelUrl(current)) throw new Error("扫描模型来源不在可信域名内");
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(20000) });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("扫描模型重定向缺少目标");
      current = new URL(loc, current).toString();
      continue;
    }
    if (!res.ok) throw new Error(`扫描模型下载失败 HTTP ${res.status}`);
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > MAX_MODEL_BYTES) throw new Error("扫描模型超过 10MB 上限");
    if (!res.body) throw new Error("扫描模型下载失败：空响应");
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_MODEL_BYTES) {
        await reader.cancel();
        throw new Error("扫描模型超过 10MB 上限");
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }
  throw new Error("扫描模型重定向次数过多");
}

// POST /api/showcase/scan-import body: { taskId }
// 校验任务归属/状态 → 流式下载可信来源 GLB → 私有落盘 + FileAsset → 事务内幂等创建私密展品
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

  const showcase = await prisma.showcase.findFirst({ where: { card: { userId } } });
  if (!showcase) return NextResponse.json({ error: "尚未创建展示台" }, { status: 404 });

  // 下载（失败即返回，不落盘不建记录）
  let buf: Buffer;
  try {
    buf = await downloadModel(task.modelUrl);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
  if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "glTF") {
    return NextResponse.json({ error: "扫描结果不是合法的 GLB 模型" }, { status: 400 });
  }

  // 私有落盘（不写入 public）
  const userDir = path.join(UPLOAD_ROOT, userId);
  const storedName = `scan-${taskId}.glb`;
  const absPath = path.join(userDir, storedName);
  await mkdir(userDir, { recursive: true });
  await writeFile(absPath, buf);
  const sha256 = createHash("sha256").update(buf).digest("hex");

  let createdNewFile = false;
  const runCapacityTx = () =>
    prisma.$transaction(
      async (tx) => {
        // 幂等：同一任务（稳定 path）已导入则直接返回原展品
        const existingAsset = await tx.fileAsset.findFirst({ where: { userId, purpose: "model", path: absPath } });
        if (existingAsset) {
          const existingItem = await tx.showcaseItem.findFirst({
            where: { showcaseId: showcase.id, modelUrl: `/api/files/${existingAsset.id}` },
          });
          if (existingItem) return { item: existingItem, duplicated: true };
        }

        const count = await tx.showcaseItem.count({ where: { showcaseId: showcase.id } });
        if (count >= MAX_ITEMS) {
          const err = new Error(`展品数量已达上限（${MAX_ITEMS}）`);
          (err as Error & { httpStatus?: number }).httpStatus = 409;
          throw err;
        }

        // 数据库唯一约束（userId+purpose+path）保证并发同任务只产生一个资产
        const asset = await tx.fileAsset.upsert({
          where: { userId_purpose_path: { userId, purpose: "model", path: absPath } },
          update: {},
          create: {
            userId,
            purpose: "model",
            url: "/api/files/pending",
            path: absPath,
            mime: "model/gltf-binary",
            bytes: buf.length,
            sha256,
            isPublic: false,
          },
        });
        createdNewFile = true;
        await tx.fileAsset.update({ where: { id: asset.id }, data: { url: `/api/files/${asset.id}` } });

        const pos = [((count % 3) - 1) * 0.9, 0, Math.floor(count / 3) * 0.8 - 0.8];
        const item = await tx.showcaseItem.create({
          data: {
            showcaseId: showcase.id,
            title: "扫描展品",
            category: "扫描",
            imageUrl: task.imageUrl,
            modelUrl: `/api/files/${asset.id}`,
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
        return { item, duplicated: false };
      },
      { isolationLevel: "Serializable" }
    );
  let result: { item: unknown; duplicated: boolean };
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        createdNewFile = false;
        result = await runCapacityTx();
        break;
      } catch (e) {
        const code = (e as { code?: string }).code;
        if ((code === "P2034" || code === "SQLITE_BUSY" || code === "P2002" || code === "P2028") && attempt < 4) {
          await new Promise((r) => setTimeout(r, 20 * (attempt + 1)));
          continue;
        }
        throw e;
      }
    }
    return NextResponse.json(result, { status: result.duplicated ? 200 : 201 });
  } catch (e) {
    // 事务失败且本次确实新建了文件：清理本次上传（限定本用户目录内本次文件名）
    if (createdNewFile) await unlink(absPath).catch(() => {});
    const status = (e as Error & { httpStatus?: number }).httpStatus ?? 500;
    return NextResponse.json({ error: (e as Error).message || "展品创建失败" }, { status });
  }
}
