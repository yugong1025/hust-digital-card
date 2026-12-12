// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventEmitter } from "node:events";

const state = vi.hoisted(() => ({
  dnsResult: [] as { address: string; family: number }[],
  dnsError: null as Error | null,
  next: null as null | { status: number; headers?: Record<string, string>; chunks?: Uint8Array[]; error?: Error },
  requests: [] as Array<Record<string, unknown>>,
  dnsByHost: {} as Record<string, Array<{ address: string; family: number }>>,
}));

vi.mock("node:dns/promises", () => ({
  lookup: async (host: string) => {
    if (state.dnsError) throw state.dnsError;
    if (state.dnsByHost[host]) return state.dnsByHost[host];
    return state.dnsResult;
  },
}));

vi.mock("node:https", () => ({
  default: {
    request: (opts: Record<string, unknown>, cb: (res: unknown) => void) => {
      state.requests.push(opts);
      const req = new EventEmitter() as EventEmitter & { end: () => void; destroy: () => void };
      req.end = () => {
        const spec = state.next;
        if (!spec) return;
        if (spec.error) {
          req.emit("error", spec.error);
          return;
        }
        process.nextTick(() => {
          const res = new EventEmitter() as EventEmitter & Record<string, unknown>;
          res.statusCode = spec.status;
          res.headers = spec.headers ?? {};
          res.resume = () => {};
          res.destroy = () => {};
          cb(res);
          for (const c of spec.chunks ?? []) res.emit("data", Buffer.from(c));
          res.emit("end");
        });
      };
      req.destroy = () => {};
      return req;
    },
  },
}));

import { isPublicIp, resolvePublicAddress, downloadModel } from "@/lib/scanModelDownload";

const GLB = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0]);

beforeEach(() => {
  state.dnsResult = [{ address: "93.184.216.34", family: 4 }];
  state.dnsError = null;
  state.next = null;
  state.requests = [];
  state.dnsByHost = {};
});

describe("IP 公网判定", () => {
  it.each([
    ["8.8.8.8", true],
    ["1.1.1.1", true],
    ["127.0.0.1", false],
    ["10.0.0.1", false],
    ["10.255.255.255", false],
    ["172.16.0.1", false],
    ["172.31.255.255", false],
    ["172.32.0.1", true],
    ["192.168.0.1", false],
    ["192.168.255.255", false],
    ["169.254.1.1", false],
    ["100.64.0.1", false],
    ["0.0.0.0", false],
    ["224.0.0.1", false],
    ["255.255.255.255", false],
    ["::1", false],
    ["::", false],
    ["fe80::1", false],
    ["fc00::1", false],
    ["fd12:3456::1", false],
    ["ff02::1", false],
    ["::ffff:127.0.0.1", false],
    ["::ffff:10.0.0.1", false],
    ["::ffff:8.8.8.8", true],
    ["2606:4700:4700::1111", true],
    ["not-an-ip", false],
  ])("%s → %s", (ip, expected) => {
    expect(isPublicIp(ip)).toBe(expected);
  });
});

describe("DNS 解析校验", () => {
  it("全部公网 IP 时通过", async () => {
    state.dnsResult = [{ address: "93.184.216.34", family: 4 }, { address: "2606:4700:4700::1111", family: 6 }];
    await expect(resolvePublicAddress("cdn.tripo3d.ai")).resolves.toEqual({ address: "93.184.216.34", family: 4 });
  });

  it("同时返回公网与私网 IP 时整体拒绝", async () => {
    state.dnsResult = [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.8", family: 4 }];
    await expect(resolvePublicAddress("cdn.tripo3d.ai")).rejects.toThrow(/非公网/);
  });

  it("DNS 解析失败时拒绝", async () => {
    state.dnsError = new Error("ENOTFOUND");
    await expect(resolvePublicAddress("cdn.tripo3d.ai")).rejects.toThrow(/解析失败/);
  });

  it("空解析结果时拒绝", async () => {
    state.dnsResult = [];
    await expect(resolvePublicAddress("cdn.tripo3d.ai")).rejects.toThrow(/解析失败/);
  });
});

describe("下载：固定 IP 与逐跳校验", () => {
  it("使用已校验 IP 建连，保留 SNI（防 DNS 重绑定）", async () => {
    state.next = { status: 200, chunks: [GLB] };
    const buf = await downloadModel("https://cdn.tripo3d.ai/model.glb");
    expect(buf.toString("ascii", 0, 4)).toBe("glTF");
    const opts = state.requests[0];
    expect(opts.servername).toBe("cdn.tripo3d.ai");
    const lookup = opts.lookup as (h: string, o: unknown, cb: (e: null, a: string, f: number) => void) => void;
    const got = await new Promise<string>((resolve) => lookup("cdn.tripo3d.ai", {}, (_e, a) => resolve(a)));
    expect(got).toBe("93.184.216.34");
  });

  it("DNS 在验证后改为私网也不影响连接（连接使用已校验 IP）", async () => {
    state.next = { status: 200, chunks: [GLB] };
    await downloadModel("https://cdn.tripo3d.ai/model.glb");
    state.dnsResult = [{ address: "127.0.0.1", family: 4 }]; // 模拟重绑定
    const opts = state.requests[0];
    const lookup = opts.lookup as (h: string, o: unknown, cb: (e: null, a: string, f: number) => void) => void;
    const got = await new Promise<string>((resolve) => lookup("cdn.tripo3d.ai", {}, (_e, a) => resolve(a)));
    expect(got).toBe("93.184.216.34");
  });

  it("重定向到非白名单域名被拒绝", async () => {
    state.next = { status: 302, headers: { location: "https://evil.example/x.glb" } };
    await expect(downloadModel("https://cdn.tripo3d.ai/model.glb")).rejects.toThrow(/可信域名/);
  });

  it("重定向到白名单域名但该域名解析为私网被拒绝", async () => {
    state.next = { status: 302, headers: { location: "https://evil.tripo3d.ai/evil.glb" } };
    state.dnsByHost = {
      "cdn.tripo3d.ai": [{ address: "93.184.216.34", family: 4 }],
      "evil.tripo3d.ai": [{ address: "10.1.2.3", family: 4 }],
    };
    await expect(downloadModel("https://cdn.tripo3d.ai/model.glb")).rejects.toThrow(/非公网/);
  });

  it("超过 10MB 流式内容被中止", async () => {
    state.next = { status: 200, chunks: [new Uint8Array(11 * 1024 * 1024)] };
    await expect(downloadModel("https://cdn.tripo3d.ai/model.glb")).rejects.toThrow(/10MB/);
  });

  it("非 HTTPS 与不可信域名直接拒绝", async () => {
    await expect(downloadModel("http://cdn.tripo3d.ai/x.glb")).rejects.toThrow(/可信域名/);
    await expect(downloadModel("https://tripo3d.ai.attacker.com/x.glb")).rejects.toThrow(/可信域名/);
    await expect(downloadModel("https://localhost/x.glb")).rejects.toThrow(/可信域名/);
  });
});
