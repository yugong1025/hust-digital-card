import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

// GET /api/files/<id>
// 私有文件只能由所有者读取；公开文件也可经此读取（但通常走 /uploads/）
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
