import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomUUID, createHash } from "crypto";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

// POST /api/upload
// body: FormData { file: File, purpose?: "qr"|"avatar"|"showcase"|"certificate" }
// 返回: { url, fileId, isPublic }
//
// 安全：
// - 必须登录；文件归属当前用户
// - 真实内容校验（魔法字节），不信任客户端 MIME/文件名
// - 文件名由服务端生成（随机 id）
// - 每用户存储额度 50MB
// - certificate 等私有文件写入 private/uploads（不在 public 目录），只能经 /api/files/<id> 鉴权读取

const MAX_BYTES = 10 * 1024 * 1024;
const USER_QUOTA_BYTES = 50 * 1024 * 1024;

const PUBLIC_PURPOSES: Record<string, true> = { qr: true, avatar: true, showcase: true };

function detectImage(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (buf.length >= 4 && buf.toString("ascii", 0, 4) === "GIF8") return { ext: "gif", mime: "image/gif" };
  return null;
}

export async function POST(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "file required" }, { status: 400 });
    if (file.size === 0) return NextResponse.json({ error: "empty file" }, { status: 400 });
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: `file too large (max ${MAX_BYTES / 1024 / 1024}MB)` }, { status: 413 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const detected = detectImage(bytes);
    if (!detected) {
      return NextResponse.json({ error: "unsupported or fake image content" }, { status: 415 });
    }

    // 额度
    const used = await prisma.fileAsset.aggregate({ where: { userId }, _sum: { bytes: true } });
    if ((used._sum.bytes ?? 0) + file.size > USER_QUOTA_BYTES) {
      return NextResponse.json({ error: "storage quota exceeded" }, { status: 413 });
    }

    const rawPurpose = form.get("purpose");
    const purpose = typeof rawPurpose === "string" && /^(qr|avatar|showcase|certificate|cover)$/.test(rawPurpose) ? rawPurpose : "showcase";
    const isPublic = PUBLIC_PURPOSES[purpose] === true;

    const id = randomUUID().replace(/-/g, "");
    const filename = `${id}.${detected.ext}`;
    const dir = isPublic
      ? path.join(process.cwd(), "public", "uploads", userId)
      : path.join(process.cwd(), "private", "uploads", userId);
    await mkdir(dir, { recursive: true });
    const absPath = path.join(dir, filename);
    await writeFile(absPath, bytes);

    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const base = process.env.UPLOAD_PUBLIC_BASE_URL?.replace(/\/+$/, "") ?? "";
    const url = isPublic ? `${base}/uploads/${userId}/${filename}` : `/api/files/${id}`;

    const asset = await prisma.fileAsset.create({
      data: {
        id,
        userId,
        purpose,
        url,
        path: absPath,
        mime: detected.mime,
        bytes: bytes.length,
        sha256,
        isPublic,
      },
    });

    return NextResponse.json({ url: asset.url, fileId: asset.id, isPublic: asset.isPublic }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
