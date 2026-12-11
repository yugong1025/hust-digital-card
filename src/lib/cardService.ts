import { prisma } from "./db";
import { unlink } from "fs/promises";

// QR Code 合法矩阵尺寸：版本 1..40 → 4v+17（21,25,29,...,177）
const QR_SIZES = new Set(Array.from({ length: 40 }, (_, i) => 4 * (i + 1) + 17));

export function isValidQrMatrix(m: unknown): m is number[][] {
  if (!Array.isArray(m) || m.length === 0) return false;
  const n = m.length;
  if (!QR_SIZES.has(n)) return false;
  for (const row of m) {
    if (!Array.isArray(row) || row.length !== n) return false;
    for (const v of row) {
      if (v !== 0 && v !== 1) return false;
    }
  }
  return true;
}

function num(v: unknown, min: number, max: number, name: string): number {
  const n = typeof v === "number" ? v : NaN;
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`invalid ${name}`);
  return n;
}

type ItemInput = {
  title?: string | null;
  category?: string | null;
  imageUrl?: string | null;
  modelUrl?: string | null;
  pos: [number, number, number];
  rot: [number, number, number];
  scale: number;
  sortOrder?: number;
  isPublic?: boolean;
};

function validateItems(userId: string, items: unknown): ItemInput[] {
  if (!Array.isArray(items)) throw new Error("items must be an array");
  if (items.length > 50) throw new Error("too many items");
  const ownUpload = (u: unknown) => {
    if (typeof u !== "string" || !u) return null;
    if (u.startsWith("/uploads/")) {
      if (!u.startsWith(`/uploads/${userId}/`)) throw new Error("file not owned by user");
      return u;
    }
    if (u.startsWith("https://")) return u; // 第三方生成的模型 URL
    throw new Error("invalid file url");
  };
  return items.map((raw, i) => {
    const it = (raw ?? {}) as Record<string, unknown>;
    const arr3 = (v: unknown): [number, number, number] =>
      Array.isArray(v) && v.length === 3
        ? [num(v[0], -2, 2, "x"), num(v[1], -2, 2, "y"), num(v[2], -2, 2, "z")]
        : [0, 0, 0];
    return {
      title: typeof it.title === "string" && it.title ? it.title.slice(0, 100) : null,
      category: typeof it.category === "string" && it.category ? it.category.slice(0, 40) : null,
      imageUrl: ownUpload(it.imageUrl),
      modelUrl: ownUpload(it.modelUrl),
      pos: arr3(it.pos),
      rot: Array.isArray(it.rot) && it.rot.length === 3 ? [num(it.rot[0], -6.2832, 6.2832, "rx"), num(it.rot[1], -6.2832, 6.2832, "ry"), num(it.rot[2], -6.2832, 6.2832, "rz")] : [0, 0, 0],
      scale: num(it.scale ?? 1, 0.01, 100, "scale"),
      sortOrder: typeof it.sortOrder === "number" ? Math.max(0, Math.min(999, Math.floor(it.sortOrder))) : i,
      isPublic: it.isPublic === true,
    };
  });
}

// 取/建名片 + 展示台
export async function getCard(userId: string) {
  let card = await prisma.businessCard.findUnique({ where: { userId } });
  if (!card) card = await prisma.businessCard.create({ data: { userId } });
  let showcase = await prisma.showcase.findUnique({
    where: { cardId: card.id },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  if (!showcase) {
    showcase = await prisma.showcase.create({
      data: { cardId: card.id },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
  }
  return { card, showcase };
}

export type CardUpdate = {
  theme?: string;
  sceneConfig?: string | null;
  qrImageUrl?: string | null;
  qrMatrix?: unknown;
  qrMatrixVersion?: number;
  isPublished?: boolean;
};

export async function updateCard(userId: string, input: CardUpdate) {
  const { card } = await getCard(userId);
  const data: Record<string, unknown> = {};
  if (typeof input.theme === "string" && input.theme.trim()) data.theme = input.theme.trim().slice(0, 40);
  if (input.sceneConfig !== undefined) data.sceneConfig = typeof input.sceneConfig === "string" ? input.sceneConfig : null;
  if (typeof input.isPublished === "boolean") data.isPublished = input.isPublished;

  // 原图：必须是自己上传的 qr 文件；hash 变化 → 旧矩阵失效（PENDING，允许重新提取）
  if (input.qrImageUrl !== undefined) {
    const url = typeof input.qrImageUrl === "string" ? input.qrImageUrl : null;
    if (!url) {
      data.qrImageUrl = null;
      data.qrImageHash = null;
      data.qrMatrix = null;
      data.qrMatrixStatus = "PENDING";
    } else {
      const asset = await prisma.fileAsset.findFirst({ where: { userId, url, purpose: "qr" } });
      if (!asset) throw new Error("qr image not owned");
      data.qrImageUrl = asset.url;
      data.qrImageHash = asset.sha256;
      if (asset.sha256 !== card.qrImageHash) {
        data.qrMatrix = null;
        data.qrMatrixStatus = "PENDING";
      }
    }
  }

  if (input.qrMatrix !== undefined) {
    if (!isValidQrMatrix(input.qrMatrix)) throw new Error("invalid qr matrix");
    const version = Number(input.qrMatrixVersion ?? 0);
    if (!Number.isInteger(version) || version <= card.qrMatrixVersion) throw new Error("stale qrMatrixVersion");
    data.qrMatrix = JSON.stringify(input.qrMatrix);
    data.qrMatrixStatus = "READY";
    data.qrMatrixVersion = version;
  }
  const updated = await prisma.businessCard.update({ where: { userId }, data });

  // 原图替换/清除：清理旧 qr 文件（DB 引用 + 磁盘；unlink 失败记录，由孤儿清理脚本兜底）
  if (data.qrImageUrl !== undefined && card.qrImageUrl && card.qrImageUrl !== updated.qrImageUrl) {
    const old = await prisma.fileAsset.findFirst({
      where: { userId, url: card.qrImageUrl, purpose: "qr" },
    });
    if (old) {
      await prisma.fileAsset.delete({ where: { id: old.id } }).catch(() => {});
      if (old.path) {
        try {
          await unlink(old.path);
        } catch (e) {
          console.error(
            "[file-cleanup] unlink failed",
            old.id,
            old.path,
            e instanceof Error ? e.message : e,
          );
        }
      }
    }
  }
  return updated;
}

export class ShowcaseConflictError extends Error {
  currentVersion: number;
  constructor(currentVersion: number) {
    super("conflict");
    this.currentVersion = currentVersion;
    this.name = "ShowcaseConflictError";
  }
}

// 事务性保存布局：版本不符 → 409；全部 items 原子替换
export async function saveShowcase(userId: string, version: unknown, items: unknown) {
  if (!Number.isInteger(version)) throw new Error("invalid version");
  const v = version as number;
  const validated = validateItems(userId, items);
  const { card } = await getCard(userId);
  return prisma.$transaction(async (tx) => {
    const current = await tx.showcase.findUnique({ where: { cardId: card.id } });
    if (!current) throw new Error("showcase missing");
    if (current.version !== v) throw new ShowcaseConflictError(current.version);
    await tx.showcaseItem.deleteMany({ where: { showcaseId: current.id } });
    if (validated.length > 0) {
      await tx.showcaseItem.createMany({
        data: validated.map((it, i) => ({
          showcaseId: current.id,
          title: it.title,
          category: it.category,
          imageUrl: it.imageUrl,
          modelUrl: it.modelUrl,
          positionX: it.pos[0],
          positionY: it.pos[1],
          positionZ: it.pos[2],
          rotationX: it.rot[0],
          rotationY: it.rot[1],
          rotationZ: it.rot[2],
          scale: it.scale,
          sortOrder: it.sortOrder ?? i,
          isPublic: it.isPublic,
        })),
      });
    }
    const updated = await tx.showcase.update({ where: { id: current.id }, data: { version: current.version + 1 } });
    const savedItems = await tx.showcaseItem.findMany({ where: { showcaseId: current.id }, orderBy: { sortOrder: "asc" } });
    return { version: updated.version, items: savedItems };
  });
}
