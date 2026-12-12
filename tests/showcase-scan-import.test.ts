// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockTask = vi.hoisted(() => ({
  value: { status: "SUCCEEDED", modelUrl: "https://tripo.example/model.glb", imageUrl: "/uploads/a.png" } as Record<string, unknown>,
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
const mockDb = vi.hoisted(() => ({
  findFirst: vi.fn(),
  count: vi.fn(),
  create: vi.fn(),
}));
const mockShowcase = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("@/lib/db", () => ({ prisma: { showcaseItem: mockDb, showcase: mockShowcase } }));
vi.mock("node:fs", () => ({ promises: { writeFile: vi.fn(async () => {}) } }));

import { POST } from "@/app/api/showcase/scan-import/route";

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);

function req(body: unknown) {
  return new NextRequest("http://localhost/api/showcase/scan-import", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockTask.value = { status: "SUCCEEDED", modelUrl: "https://tripo.example/model.glb", imageUrl: "/uploads/a.png" };
  mockShowcase.findFirst.mockResolvedValue({ id: "sh_1" });
  mockDb.findFirst.mockResolvedValue(null);
  mockDb.count.mockResolvedValue(1);
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => GLB.buffer }) as unknown as Response));
});

describe("POST /api/showcase/scan-import", () => {
  it("成功把扫描任务转成默认私密展品", async () => {
    mockDb.create.mockResolvedValue({ id: "sc_1" });
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(201);
    const body = await r.json();
    expect(body.item.id).toBe("sc_1");
    expect(mockDb.create).toHaveBeenCalledTimes(1);
    const data = mockDb.create.mock.calls[0][0].data;
    expect(data.isPublic).toBe(false);
    expect(data.showcaseId).toBe("sh_1");
    expect(data.modelUrl).toMatch(/^\/models\/scan-t1-/);
    expect(data.imageUrl).toBe("/uploads/a.png");
    expect(data.projectId).toBeNull();
  });

  it("同一任务重复导入不重复创建", async () => {
    mockDb.findFirst.mockResolvedValue({ id: "existing" });
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(200);
    expect((await r.json()).duplicated).toBe(true);
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it("任务未成功（无 modelUrl）返回 409", async () => {
    mockTask.value = { status: "PROCESSING", modelUrl: null, imageUrl: "/uploads/a.png" };
    expect((await POST(req({ taskId: "t1" }))).status).toBe(409);
  });

  it("达到 8 件上限返回 409", async () => {
    mockDb.count.mockResolvedValue(8);
    expect((await POST(req({ taskId: "t1" }))).status).toBe(409);
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it("下载失败返回 502 且不落盘", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404 }) as unknown as Response));
    const r = await POST(req({ taskId: "t1" }));
    expect(r.status).toBe(502);
    expect(mockDb.create).not.toHaveBeenCalled();
  });

  it("非 GLB 内容返回 400", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).buffer }) as unknown as Response));
    expect((await POST(req({ taskId: "t1" }))).status).toBe(400);
  });

  it("缺少 taskId 返回 400", async () => {
    expect((await POST(req({}))).status).toBe(400);
  });
});
