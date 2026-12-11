import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { userIdFromRequest } from "@/lib/auth";

const STR = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
const YM = (v: unknown): string | null =>
  typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : null;

type ProjectInput = {
  id: string | null;
  title: string;
  category: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  role: string | null;
  imageUrl: string | null;
  externalUrl: string | null;
  sortOrder: number;
  isPublic: boolean;
};

function validate(userId: string, items: unknown): ProjectInput[] {
  if (!Array.isArray(items)) throw new Error("items must be an array");
  if (items.length > 50) throw new Error("too many items");
  const ownUrl = (v: unknown) => {
    const u = STR(v, 400);
    if (!u) return null;
    if (u.startsWith(`/uploads/${userId}/`) || u.startsWith("/api/files/")) return u;
    throw new Error("image not owned");
  };
  return items.map((raw, i) => {
    const it = (raw ?? {}) as Record<string, unknown>;
    const title = STR(it.title, 100);
    const category = STR(it.category, 40);
    if (!title) throw new Error("title required");
    if (!category) throw new Error("category required");
    const externalUrl = STR(it.externalUrl, 400);
    if (externalUrl && !/^https?:\/\//.test(externalUrl)) throw new Error("invalid external url");
    return {
      id: typeof it.id === "string" && it.id ? it.id : null,
      title,
      category,
      description: STR(it.description, 2000),
      startDate: YM(it.startDate),
      endDate: YM(it.endDate),
      role: STR(it.role, 50),
      imageUrl: ownUrl(it.imageUrl),
      externalUrl,
      sortOrder: typeof it.sortOrder === "number" ? Math.max(0, Math.min(999, Math.floor(it.sortOrder))) : i,
      isPublic: it.isPublic === true,
    };
  });
}

// GET /api/projects → 本人全部（含私密）
export async function GET(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const items = await prisma.project.findMany({ where: { userId }, orderBy: { sortOrder: "asc" } });
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

// PUT /api/projects body: { items:[{id?,title,category,description?,startDate?,endDate?,role?,imageUrl?,externalUrl?,sortOrder?,isPublic?}] }
// 事务：有 id 的更新（保留回填 sourceType）、无 id 的新建、列表外的删除
export async function PUT(req: NextRequest) {
  const userId = await userIdFromRequest(req);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const validated = validate(userId, body?.items);
    const own = new Set(
      (await prisma.project.findMany({ where: { userId }, select: { id: true } })).map((p) => p.id),
    );
    for (const p of validated) {
      if (p.id && !own.has(p.id)) return NextResponse.json({ error: "project not owned" }, { status: 403 });
    }
    const keep = new Set<string>();
    await prisma.$transaction(async (tx) => {
      for (const p of validated) {
        // 封面：/api/files/<id> 必须属于本人，且公开状态跟随项目（私密项目封面匿名不可读）
        if (p.imageUrl?.startsWith("/api/files/")) {
          const fid = p.imageUrl.split("/").pop() ?? "";
          const synced = await tx.fileAsset.updateMany({
            where: { id: fid, userId },
            data: { isPublic: p.isPublic },
          });
          if (synced.count === 0) throw new Error("cover not owned");
        }
        const data = {
          title: p.title,
          category: p.category,
          description: p.description,
          startDate: p.startDate,
          endDate: p.endDate,
          role: p.role,
          imageUrl: p.imageUrl,
          externalUrl: p.externalUrl,
          sortOrder: p.sortOrder,
          isPublic: p.isPublic,
        };
        if (p.id) {
          await tx.project.update({ where: { id: p.id }, data });
          keep.add(p.id);
        } else {
          const created = await tx.project.create({ data: { userId, ...data } });
          keep.add(created.id);
        }
      }
      await tx.project.deleteMany({ where: { userId, id: { notIn: [...keep] } } });
    });
    const items = await prisma.project.findMany({ where: { userId }, orderBy: { sortOrder: "asc" } });
    return NextResponse.json({ items });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
