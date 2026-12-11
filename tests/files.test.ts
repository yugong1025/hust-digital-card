import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { signToken } from "@/lib/auth";
import { POST as uploadPOST } from "@/app/api/upload/route";
import { GET as fileGET, DELETE as fileDELETE } from "@/app/api/files/[id]/route";

let seq = 0;
const email = () => `file-${Date.now()}-${seq++}@test.local`;
const PNG8 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

async function upload(token: string | null, file: File, purpose = "showcase") {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("purpose", purpose);
  const req = new NextRequest("http://localhost/api/upload", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: fd,
  });
  return uploadPOST(req);
}

describe("文件权限专项", () => {
  let userA: { id: string };
  let userB: { id: string };
  let tokenA = "";
  let tokenB = "";

  beforeAll(async () => {
    userA = await prisma.user.create({ data: { email: email(), password: "salt:hash" } });
    userB = await prisma.user.create({ data: { email: email(), password: "salt:hash" } });
    tokenA = await signToken(userA.id);
    tokenB = await signToken(userB.id);
  });

  afterAll(async () => {
    for (const u of [userA, userB]) {
      await prisma.fileAsset.deleteMany({ where: { userId: u.id } });
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  });

  it("未登录上传 → 401", async () => {
    const res = await upload(null, new File([PNG8], "a.png", { type: "image/png" }));
    expect(res.status).toBe(401);
  });

  it("伪造图片（文本改名 png）→ 415", async () => {
    const res = await upload(tokenA, new File(["not an image"], "a.png", { type: "image/png" }));
    expect(res.status).toBe(415);
  });

  it("超过单文件限制 → 413", async () => {
    const big = new File([new Uint8Array(11 * 1024 * 1024)], "big.png", { type: "image/png" });
    const res = await upload(tokenA, big);
    expect(res.status).toBe(413);
  });

  it("超出用户总存储额度 → 413", async () => {
    await prisma.fileAsset.create({
      data: {
        userId: userA.id,
        purpose: "showcase",
        url: "/quota-marker",
        mime: "image/png",
        bytes: 50 * 1024 * 1024,
        sha256: "marker",
        isPublic: true,
      },
    });
    const res = await upload(tokenA, new File([PNG8], "a.png", { type: "image/png" }));
    expect(res.status).toBe(413);
    await prisma.fileAsset.deleteMany({ where: { userId: userA.id, url: "/quota-marker" } });
  });

  it("私有文件：private 存储 + /api/files 鉴权；A 可删，B/未登录不可读", async () => {
    const res = await upload(tokenA, new File([PNG8], "cert.png", { type: "image/png" }), "certificate");
    expect(res.status).toBe(201);
    const d = await res.json();
    const asset = await prisma.fileAsset.findUnique({ where: { id: d.fileId } });
    expect(asset?.isPublic).toBe(false);
    expect(asset?.path ?? "").toContain("private");
    expect(asset?.url).toBe(`/api/files/${d.fileId}`);

    // 未登录
    const noAuth = await fileGET(
      new NextRequest(`http://localhost/api/files/${d.fileId}`),
      { params: Promise.resolve({ id: d.fileId }) },
    );
    expect(noAuth.status).toBe(401);

    // 用户 B：不可读
    const asB = await fileGET(
      new NextRequest(`http://localhost/api/files/${d.fileId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      { params: Promise.resolve({ id: d.fileId }) },
    );
    expect([403, 404]).toContain(asB.status);

    // 用户 A：可读
    const asA = await fileGET(
      new NextRequest(`http://localhost/api/files/${d.fileId}`, { headers: { Authorization: `Bearer ${tokenA}` } }),
      { params: Promise.resolve({ id: d.fileId }) },
    );
    expect(asA.status).toBe(200);

    // A 删除 → DB 引用清除
    const del = await fileDELETE(
      new NextRequest(`http://localhost/api/files/${d.fileId}`, { method: "DELETE", headers: { Authorization: `Bearer ${tokenA}` } }),
      { params: Promise.resolve({ id: d.fileId }) },
    );
    expect(del.status).toBe(200);
    expect(await prisma.fileAsset.findUnique({ where: { id: d.fileId } })).toBeNull();
  });

  it("公开文件经 /api/files 可被他人读取", async () => {
    const res = await upload(tokenA, new File([PNG8], "qr.png", { type: "image/png" }), "qr");
    expect(res.status).toBe(201);
    const d = await res.json();
    const asB = await fileGET(
      new NextRequest(`http://localhost/api/files/${d.fileId}`, { headers: { Authorization: `Bearer ${tokenB}` } }),
      { params: Promise.resolve({ id: d.fileId }) },
    );
    expect(asB.status).toBe(200);
    // 清理
    await prisma.fileAsset.deleteMany({ where: { id: d.fileId } });
  });
});
