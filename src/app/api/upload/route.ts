import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

// POST /api/upload
// body: FormData，字段 file = 一张图片
// 返回: { url: string }
//
// ⚠️ 已知限制（MVP）：url 目前是本站相对路径 /uploads/xxx.jpg。
// Tripo 的 input 需要公网可下载的图片 URL，localhost 相对路径喂不进去。
// 两条补齐路线（见交付说明）：
//   1) 部署到公网域名后，设置环境变量 UPLOAD_PUBLIC_BASE_URL=https://你的域名，
//      本接口即返回绝对 URL，可直接喂 /api/scan；
//   2) 接对象存储（COS/OSS/S3）时替换下方「存储」一段即可，接口形状不变。

// 注：Next 16 + cacheComponents 下不允许 export const runtime（POST 路由默认 Node 运行时）

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB，手机照片足够

// 只按 MIME 白名单收图，扩展名由白名单决定（不用用户文件名，杜绝路径穿越）
const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
};

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file required" }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "empty file" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `file too large (max ${MAX_BYTES / 1024 / 1024}MB)` },
        { status: 413 }
      );
    }
    const ext = EXT_BY_MIME[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: `unsupported image type: ${file.type || "unknown"}` },
        { status: 415 }
      );
    }

    const filename = `${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
    const bytes = Buffer.from(await file.arrayBuffer());

    // —— 存储（MVP：本地 public/uploads；换对象存储时只改这一段）——
    const dir = path.join(process.cwd(), "public", "uploads");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, filename), bytes);
    const relUrl = `/uploads/${filename}`;
    // ————————————————————————————————————————————————

    const base = process.env.UPLOAD_PUBLIC_BASE_URL?.replace(/\/+$/, "");
    const url = base ? `${base}${relUrl}` : relUrl;
    return NextResponse.json({ url });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}