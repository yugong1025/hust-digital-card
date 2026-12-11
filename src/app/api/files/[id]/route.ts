import { NextRequest, NextResponse } from "next/server";
import { readFile, unlink } from "fs/promises";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

// GET /api/files/<id>：私有文件仅所有者可读；公开文件也可经此读取
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const asset = await prisma.fileAsset.findUnique({ where: { id } });
  if (!asset || !asset.path) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (asset.userId !== userId && !asset.isPublic) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  try {
    const buf = await readFile(asset.path);
    return new NextResponse(new Uint8Array(buf), {
      headers: { "Content-Type": asset.mime, "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}

// DELETE /api/files/<id>：仅所有者可删；先删 DB 引用，再清理磁盘（失败记录，由孤儿清理脚本兜底）
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const asset = await prisma.fileAsset.findUnique({ where: { id } });
  if (!asset || asset.userId !== userId) return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.fileAsset.delete({ where: { id } });
  if (asset.path) {
    try {
      await unlink(asset.path);
    } catch (e) {
      // 记录清理失败，交由 scripts/cleanup-orphans.mjs 后续处理
      console.error("[file-cleanup] unlink failed", asset.id, asset.path, e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ deleted: true });
}
