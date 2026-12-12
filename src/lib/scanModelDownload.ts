import net from "node:net";
import https from "node:https";
import { lookup as dnsLookup } from "node:dns/promises";

const ALLOWED_MODEL_HOSTS = ["tripo3d.ai", "meshy.ai"];
const MAX_MODEL_BYTES = 10 * 1024 * 1024;

export function isAllowedModelHostUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_MODEL_HOSTS.some((d) => host === d || host.endsWith("." + d));
  } catch {
    return false;
  }
}

// 是否公网单播地址（IPv4 / IPv6 / IPv4-mapped IPv6）；loopback/私网/链路本地/保留/组播一律拒绝
export function isPublicIp(raw: string): boolean {
  const ip = String(raw).trim().toLowerCase();
  if (!ip) return false;

  const v4mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (v4mapped) return isPublicIp(v4mapped[1]);
  const v4compat = /^::(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (v4compat) return isPublicIp(v4compat[1]);

  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127) return false; // this/ private/ loopback
    if (a === 169 && b === 254) return false; // link-local
    if (a === 172 && b >= 16 && b <= 31) return false; // private
    if (a === 192 && b === 168) return false; // private
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 192 && b === 0) return false; // 192.0.0.0/24 + TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
    if (a === 198 && b === 51) return false; // TEST-NET-2
    if (a === 203 && b === 0) return false; // TEST-NET-3
    if (a >= 224) return false; // multicast + reserved
    return true;
  }

  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return false;
    if (/^fe[89ab]/.test(ip)) return false; // link-local fe80::/10
    if (/^f[cd]/.test(ip)) return false; // unique local fc00::/7
    if (/^ff/.test(ip)) return false; // multicast
    if (/^64:ff9b:/.test(ip)) return false; // NAT64
    if (/^2001:db8:/.test(ip)) return false; // documentation
    return true;
  }
  return false;
}

// 解析全部 A/AAAA，任何一个命中非公网地址即整体拒绝（防"公网+私网混返"）
export async function resolvePublicAddress(host: string): Promise<{ address: string; family: number }> {
  let all: { address: string; family: number }[];
  try {
    all = await dnsLookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("扫描模型域名解析失败");
  }
  if (!all || all.length === 0) throw new Error("扫描模型域名解析失败");
  for (const a of all) {
    if (!isPublicIp(a.address)) throw new Error("扫描模型域名解析到非公网地址，已拒绝下载");
  }
  return { address: all[0].address, family: all[0].family };
}

type HopResult = { status: number; location?: string; body?: Buffer };

// 单跳 HTTPS：lookup 固定为已校验 IP（DNS 重绑定无效），保留 servername(SNI) 与默认证书校验
function httpsGetOnce(url: URL, vetted: { address: string; family: number }, timeoutMs: number): Promise<HopResult> {
  const { promise, resolve, reject } = Promise.withResolvers<HopResult>();
  {
    const req = https.request(
      {
        protocol: "https:",
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname + url.search,
        method: "GET",
        servername: url.hostname,
        headers: { host: url.host },
        lookup: (_h: string, _o: unknown, cb: (err: Error | null, address: string, family: number) => void) =>
          cb(null, vetted.address, vetted.family),
        timeout: Math.max(1, timeoutMs),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          resolve({ status, location: res.headers.location });
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`扫描模型下载失败 HTTP ${status}`));
          return;
        }
        const declared = Number(res.headers["content-length"] ?? 0);
        if (declared > MAX_MODEL_BYTES) {
          res.destroy();
          reject(new Error("扫描模型超过 10MB 上限"));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_MODEL_BYTES) {
            res.destroy();
            reject(new Error("扫描模型超过 10MB 上限"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => resolve({ status, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("扫描模型下载超时")));
    req.on("error", reject);
    req.end();
  }
  return promise;
}

// 下载总超时预算：覆盖 DNS 校验 + 全部重定向 + 下载，留出写文件的余量，确保小于 60s 认领租约
const DOWNLOAD_TOTAL_MS = 45_000;

// 逐跳：URL/域名校验 → DNS 解析校验 → 固定 IP 拉取；每一跳都重新执行，受同一总截止时间约束
export async function downloadModel(modelUrl: string, totalMs = DOWNLOAD_TOTAL_MS): Promise<Buffer> {
  const deadline = Date.now() + totalMs;
  const remaining = () => deadline - Date.now();
  let current = modelUrl;
  for (let hop = 0; hop < 3; hop++) {
    if (remaining() <= 0) throw new Error("扫描模型下载超时");
    if (!isAllowedModelHostUrl(current)) throw new Error("扫描模型来源不在可信域名内");
    const host = new URL(current).hostname;
    const vetted = await resolvePublicAddress(host);
    if (remaining() <= 0) throw new Error("扫描模型下载超时");
    const r = await httpsGetOnce(new URL(current), vetted, remaining());
    if (r.location) {
      current = new URL(r.location, current).toString();
      continue;
    }
    return r.body ?? Buffer.alloc(0);
  }
  throw new Error("扫描模型重定向次数过多");
}

