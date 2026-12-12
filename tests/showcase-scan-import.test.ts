// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
  download: async () => Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]),
  assetCreateError: null as Error | null,
  existingItem: null as Record<string, unknown> | null,
  count: 1,
  txError: null as Error | null,
}));

vi.mock("@/lib/auth", () => ({ userIdFromRequest: async () => "u1" }));
vi.mock("@/lib/scanService", () => {
  class ApiError extends Error {
    constructor(message: string, public status: number) {
      super(message);
    }
  }
  return {
    ApiError,
    getScanTask: async () => ({ status: "SUCCEEDED", modelUrl: "https://cdn.tripo3d.ai/m.glb", imageUrl: "/u/a.png" }),
  };
});
vi.mock("@/lib/scanModelDownload", () => ({ downloadModel: () => state.download() }));

const mockDb = vi.hoisted(() => ({
  findFirst: vi.fn(),
  count: vi.fn(),
  create: vi.fn(),
}));
const mockFile = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  updateMany: vi.fn(),
  delete: vi.fn(),
  deleteMany: vi.fn(),
}));
const mockShowcase = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    showcaseItem: mockDb,
    fileAsset: mockFile,
    showcase: mockShowcase,
    $transaction: async (fn: (tx: unknown) => unknown) => {
      if (state.txError) throw state.txError;
      return fn({ showcaseItem: mockDb, fileAsset: mockFile });
    },
  },
}));

const mockFs = vi.hoisted(() => ({
  mkdir: vi.fn(async () => {}),
  writeFile: vi.fn(async () => {}),
  unlink: vi.fn(async () => {}),
}));
vi.mock("node:fs/promises", () => mockFs);

import { POST } from "@/app/api/showcase/scan-import/route";

function req(body: unknown) {
  return new NextRequest("http://localhost/api/showcase/scan-import", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  state.download = async () => Buffer.from([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);
  state.assetCreateError = null;
  state.existingItem = null;
  state.count = 1;
  state.txError = null;
  mockShowcase.findFirst.mockResolvedValue({ id: "sh_1" });
  mockFile.create.mockResolvedValue({ id: "fa_1" });
  mockFile.update.mockResolvedValue({});
  mockFile.updateMany.mockResolvedValue({ count: 1 });
  mockFile.deleteMany.mockResolvedValue({ count: 1 });
  mockFile.delete.mockResolvedValue({});
  mockFile.findFirst.mockResolvedValue(null);
  mockDb.findFirst.mockResolvedValue(null);
  mockDb.count.mockResolvedValue(1);
  mockDb.create.mockResolvedValue({ id: "sc_1" });
});

describe("POST /api/showcase/scan-import", () => {
  it("成功导入：私有文件写入 uploads、modelUrl 指向 /api/files", async () => {
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(201);
    const body = await r.json();
    expect(body.duplicated).toBe(false);
    expect(mockFile.create.mock.calls[0][0].data.path).toContain("scan-t1.glb");
    expect(mockDb.create.mock.calls[0][0].data.modelUrl).toBe("/api/files/fa_1");
    expect(mockDb.create.mock.calls[0][0].data.isPublic).toBe(false);
    expect(mockFs.writeFile).toHaveBeenCalledTimes(1);
  });

  it("已导入则直接返回（不下载、不建记录）", async () => {
    mockFile.findFirst.mockResolvedValue({ id: "fa_1" });
    mockDb.findFirst.mockResolvedValue({ id: "sc_1" });
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(200);
    expect((await r.json()).duplicated).toBe(true);
    expect(mockFile.create).not.toHaveBeenCalled();
    expect(mockFs.writeFile).not.toHaveBeenCalled();
  });

  it("认领冲突（P2002）时等待并返回已有展品", async () => {
    mockFile.create.mockRejectedValue(Object.assign(new Error("dup"), { code: "P2002" }));
    let calls = 0;
    mockFile.findFirst.mockImplementation(async () => (++calls >= 1 ? { id: "fa_1" } : null));
    mockDb.findFirst.mockResolvedValue({ id: "sc_1" });
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(200);
    expect((await r.json()).duplicated).toBe(true);
  });

  it("达到 8 件上限：409 且回滚资产和文件", async () => {
    mockDb.count.mockResolvedValue(8);
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(409);
    expect(mockFile.deleteMany).toHaveBeenCalledTimes(1);
    expect(mockFs.unlink).toHaveBeenCalledTimes(1);
  });

  it("下载内容非法 GLB：400 且回滚", async () => {
    state.download = async () => Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(400);
    expect(mockFile.deleteMany).toHaveBeenCalledTimes(1);
  });

  it("下载失败：502 且回滚", async () => {
    state.download = async () => {
      throw new Error("扫描模型域名解析到非公网地址，已拒绝下载");
    };
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(502);
    expect(mockFile.deleteMany).toHaveBeenCalledTimes(1);
  });

  it("数据库瞬时冲突：503 可恢复错误（非 500）", async () => {
    state.txError = Object.assign(new Error("busy"), { code: "P2034" });
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(503);
    expect((await r.json()).recoverable).toBe(true);
  });

  it("缺少 taskId 返回 400", async () => {
    expect((await POST(req({}))).status).toBe(400);
  });
});
