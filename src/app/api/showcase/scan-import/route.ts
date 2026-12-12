import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";
import { ApiError, getScanTask } from "@/lib/scanService";
import { downloadModel } from "@/lib/scanModelDownload";

export const runtime = "nodejs";

const MAX_ITEMS = 8;
const CLAIM_WAIT_MS = Number(process.env.SCAN_CLAIM_WAIT_MS ?? 20000);
// 认领租约：执行中占用；超过租约视为进程崩溃，可被其他请求原子接管
const LEASE_MS = 60000;
const leaseDeadline = () => new Date(Date.now() + LEASE_MS);
const UPLOAD_ROOT = path.join(process.cwd(), "uploads");
class HttpStatusError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// Prisma 错误码（唯一冲突/事务冲突/锁冲突）
function prismaErrorCode(e: unknown): string | undefined {
  if (e && typeof e === "object" && "code" in e) {
    const code = e.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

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

  const absPath = path.join(UPLOAD_ROOT, userId, `scan-${taskId}.glb`);

  // 已导入则直接返回（不重复下载/建记录）
  const findImported = async () => {
    const asset = await prisma.fileAsset.findFirst({ where: { userId, purpose: "model", path: absPath } });
    if (!asset) return null;
    const item = await prisma.showcaseItem.findFirst({
      where: { showcaseId: showcase.id, modelUrl: `/api/files/${asset.id}` },
    });
    return item ?? null;
  };
  const existing = await findImported();
  if (existing) return NextResponse.json({ item: existing, duplicated: true }, { status: 200 });

  // 认领：唯一路径保证同一任务只有一个请求进入下载
  // 认领（可恢复）：唯一路径占用；失效租约可原子接管；已导入直接返回
  let assetId = "";
  const waitDeadline = Date.now() + CLAIM_WAIT_MS;
  claimLoop: while (Date.now() < waitDeadline) {
    const got = await findImported();
    if (got) return NextResponse.json({ item: got, duplicated: true }, { status: 200 });

    let created = "";
    for (let attempt = 0; ; attempt++) {
      try {
        const asset = await prisma.fileAsset.create({
          data: {
            userId,
            purpose: "model",
            url: "",
            path: absPath,
            mime: "model/gltf-binary",
            bytes: 0,
            sha256: "",
            leaseUntil: leaseDeadline(),
          },
        });
        created = asset.id;
        break;
      } catch (e) {
        const code = prismaErrorCode(e);
        if (code === "P2002") break; // 已有认领，走恢复/等待
        if ((code === "P2034" || code === "SQLITE_BUSY" || code === "P2028") && attempt < 4) {
          await delay(50 * (attempt + 1));
          continue;
        }
        throw e;
      }
    }
    if (created) {
      assetId = created;
      break claimLoop;
    }

    // 已有认领：存活则等待，过期则原子接管（同一时刻仅一个请求能接管成功）
    const asset = await prisma.fileAsset.findFirst({ where: { userId, purpose: "model", path: absPath } });
    if (!asset) continue; // 已被清理，重试认领
    if (asset.leaseUntil && asset.leaseUntil.getTime() > Date.now()) {
      await delay(100);
      continue;
    }
    // 清理锁有效期内不得接管（可能正在删除该文件）
    if (asset.cleaningUntil && asset.cleaningUntil.getTime() > Date.now()) {
      await delay(100);
      continue;
    }
    const taken = await prisma.fileAsset.updateMany({
      where: {
        id: asset.id,
        leaseUntil: { lt: new Date() },
        OR: [{ cleaningUntil: null }, { cleaningUntil: { lt: new Date() } }],
      },
      data: { leaseUntil: leaseDeadline(), cleaningUntil: null },
    });
    if (taken.count === 1) {
      assetId = asset.id;
      break;
    }
    await delay(100);
  }
  if (!assetId) {
    return NextResponse.json({ error: "导入正在进行中，请稍后重试", recoverable: true }, { status: 409 });
  }

  let wroteFile = false;
  try {
    const buf = await downloadModel(task.modelUrl);
    if (buf.length < 12 || buf.toString("ascii", 0, 4) !== "glTF") {
      throw new HttpStatusError("扫描结果不是合法的 GLB 模型", 400);
    }
    // 续期：写文件与提交也必须在有效租约内；若已被接管/清理则中止且不动他人资产
    const renewed = await prisma.fileAsset.updateMany({
      where: {
        id: assetId,
        leaseUntil: { gt: new Date() },
        OR: [{ cleaningUntil: null }, { cleaningUntil: { lt: new Date() } }],
      },
      data: { leaseUntil: leaseDeadline() },
    });
    if (renewed.count !== 1) throw new HttpStatusError("认领已失效，请重试", 409);

    await mkdir(path.dirname(absPath), { recursive: true });
    await writeFile(absPath, buf);
    wroteFile = true;
    const sha256 = createHash("sha256").update(buf).digest("hex");

    const item = await prisma.$transaction(
      async (tx) => {
        await tx.fileAsset.update({
          where: { id: assetId },
          data: { url: `/api/files/${assetId}`, bytes: buf.length, sha256, leaseUntil: null },
        });
        const count = await tx.showcaseItem.count({ where: { showcaseId: showcase.id } });
        if (count >= MAX_ITEMS) throw new HttpStatusError(`展品数量已达上限（${MAX_ITEMS}）`, 409);
        const pos = [((count % 3) - 1) * 0.9, 0, Math.floor(count / 3) * 0.8 - 0.8];
        return tx.showcaseItem.create({
          data: {
            showcaseId: showcase.id,
            title: "扫描展品",
            category: "扫描",
            imageUrl: task.imageUrl,
            modelUrl: `/api/files/${assetId}`,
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
      },
      { isolationLevel: "Serializable" },
    );
    return NextResponse.json({ item, duplicated: false }, { status: 201 });
  } catch (e) {
    // 回滚：删除本次认领的资产记录与文件（仅本用户/本次 path）
    const owned = await prisma.fileAsset
      .deleteMany({ where: { id: assetId, leaseUntil: { gt: new Date() } } })
      .catch(() => ({ count: 0 }));
    if (owned.count === 0) {
      // 已被接管/清理：不删除他人资产，仅返回可恢复错误
      return NextResponse.json({ error: "认领已失效，请重试", recoverable: true }, { status: 503 });
    }
    if (wroteFile) await unlink(absPath).catch(() => {});
    const message = e instanceof Error ? e.message : "展品创建失败";
    const status = e instanceof HttpStatusError ? e.status : undefined;

    if (status === 409 || status === 400) return NextResponse.json({ error: message }, { status });
    if (/下载|域名|10MB|重定向|超时|来源/.test(message)) {
      return NextResponse.json({ error: message }, { status: 502 });
    }
    // 数据库瞬时冲突等：可恢复错误，明确告知可重试
    const code = prismaErrorCode(e);
    if (code === "P2034" || code === "SQLITE_BUSY" || code === "P2028" || code === "P2002") {
      return NextResponse.json({ error: "导入暂时冲突，请重试", recoverable: true }, { status: 503 });
    }
    return NextResponse.json({ error: message, recoverable: false }, { status: 500 });
  }
}
