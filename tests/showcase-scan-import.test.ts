// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockTask = vi.hoisted(() => ({
  value: { status: "SUCCEEDED", modelUrl: "https://cdn.tripo3d.ai/model.glb", imageUrl: "/uploads/a.png" } as Record<string, unknown>,
}));
vi.mock("@/lib/auth", () => ({ userIdFromRequest: async () => "u1" }));
vi.mock("@/lib/scanService", () => {
  class ApiError extends Error {
    constructor(message: string, public status: number) {
      super(message);
    }
  }
  return { ApiError, getScanTask: async () => mockTask.value };
});
const mockDb = vi.hoisted(() => ({ findFirst: vi.fn(), count: vi.fn(), create: vi.fn() }));
const mockFile = vi.hoisted(() => ({ findFirst: vi.fn(), upsert: vi.fn(), create: vi.fn(), update: vi.fn() }));
const mockShowcase = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/db", () => ({
  prisma: {
    showcaseItem: mockDb,
    fileAsset: mockFile,
    showcase: mockShowcase,
    $transaction: async (fn: (tx: unknown) => unknown) => fn({ showcaseItem: mockDb, fileAsset: mockFile }),
  },
}));
const mockFs = vi.hoisted(() => ({ mkdir: vi.fn(async () => {}), writeFile: vi.fn(async () => {}), unlink: vi.fn(async () => {}), readFile: vi.fn(async () => {}) }));
vi.mock("node:fs/promises", () => mockFs);

import { POST } from "@/app/api/showcase/scan-import/route";

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);

function req(body: unknown) {
  return new NextRequest("http://localhost/api/showcase/scan-import", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

function streamRes(bytes: Uint8Array) {
  let sent = false;
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    body: {
      getReader: () => ({
        read: async () => {
          if (sent) return { done: true, value: undefined };
          sent = true;
          return { done: false, value: bytes };
        },
        cancel: async () => {},
      }),
    },
  } as unknown as Response;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockTask.value = { status: "SUCCEEDED", modelUrl: "https://cdn.tripo3d.ai/model.glb", imageUrl: "/uploads/a.png" };
  mockShowcase.findFirst.mockResolvedValue({ id: "sh_1" });
  mockFile.findFirst.mockResolvedValue(null);
  mockFile.upsert.mockResolvedValue({ id: "fa_1" });
  mockFile.update.mockResolvedValue({});
  mockDb.findFirst.mockResolvedValue(null);
  mockDb.count.mockResolvedValue(1);
  mockDb.create.mockResolvedValue({ id: "sc_1" });
  vi.stubGlobal("fetch", vi.fn(async () => streamRes(GLB)));
});

describe("POST /api/showcase/scan-import（安全）", () => {
  it("成功导入：私有文件 + modelUrl 指向受鉴权 /api/files", async () => {
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(201);
    const created = mockFile.upsert.mock.calls[0][0].create;
    expect(created.isPublic).toBe(false);
    expect(created.purpose).toBe("model");
    expect(created.url).toMatch(/^\/api\/files\//);
    const item = mockDb.create.mock.calls[0][0].data;
    expect(item.modelUrl).toBe("/api/files/fa_1");
    expect(item.isPublic).toBe(false);
  });

  it("同一 taskId 重复导入返回原展品，不重复创建", async () => {
    mockFile.findFirst.mockResolvedValue({ id: "fa_1" });
    mockDb.findFirst.mockResolvedValue({ id: "sc_1" });
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(200);
    expect((await r.json()).duplicated).toBe(true);
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it("非可信域名的扫描模型被拒绝（SSRF）", async () => {
    mockTask.value = { status: "SUCCEEDED", modelUrl: "https://evil.example/model.glb", imageUrl: "/uploads/a.png" };
    expect((await POST(req({ taskId: "t1" }))).status).toBe(502);
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it("非 HTTPS 与 localhost 被拒绝", async () => {
    mockTask.value = { status: "SUCCEEDED", modelUrl: "http://cdn.tripo3d.ai/model.glb", imageUrl: "/uploads/a.png" };
    expect((await POST(req({ taskId: "t1" }))).status).toBe(502);
    mockTask.value = { status: "SUCCEEDED", modelUrl: "https://localhost/model.glb", imageUrl: "/uploads/a.png" };
    expect((await POST(req({ taskId: "t1" }))).status).toBe(502);
  });

  it("流式下载超过 10MB 被中止", async () => {
    const big = new Uint8Array(11 * 1024 * 1024);
    big.set(GLB.subarray(0, 4), 0);
    vi.stubGlobal("fetch", vi.fn(async () => streamRes(big)));
    expect((await POST(req({ taskId: "t1" }))).status).toBe(502);
  });

  it("事务失败时清理本次新上传文件", async () => {
    mockDb.create.mockRejectedValue(new Error("db down"));
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(500);
    expect(mockFs.unlink).toHaveBeenCalledTimes(1);
  });

  it("达到 8 件上限返回 409，且不落盘", async () => {
    mockDb.count.mockResolvedValue(8);
    expect((await POST(req({ taskId: "t1" }))).status).toBe(409);
    expect(mockFile.upsert).not.toHaveBeenCalled();
    expect(mockDb.create).not.toHaveBeenCalled();
  });
});
