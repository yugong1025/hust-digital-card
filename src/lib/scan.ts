// image-to-3D 扫描调用（MVP：单图 → 3D 模型，够用近似）
// 支持 Tripo（V3，主推，国内）与 Meshy，二选一配 key（在 .env.local 里）。
//
// 字段以官方文档为准（报错时对照微调）：
//   Tripo V3: https://developers.tripo3d.ai/en/docs/generation-image-to-model
//   Meshy:    https://docs.meshy.ai/en/api/image-to-3d
//
// 两阶段设计：createProviderTask（创建，返回第三方任务 ID）→ pollProviderTask（轮询结果）。
// 用于「第三方成功但本地保存失败」时按任务 ID 恢复，避免重复创建/重复扣费。

export type Provider = "tripo" | "meshy";

export interface ScanResult {
  provider: Provider;
  modelUrl: string; // glb / gltf 下载链接，前端用 useGLTF 加载
  thumbnailUrl?: string;
  providerTaskId: string;
}

// 按路径从外部 JSON 取字符串，缺字段返回 undefined
function stringAt(obj: unknown, ...path: string[]): string | undefined {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return typeof cur === "string" ? cur : undefined;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface PollHandlers {
  getStatus: (d: unknown) => string | undefined;
  getResult: (d: unknown) => { modelUrl: string; thumbnailUrl?: string } | null;
}

function tripoConfig(): { key: string; statusUrl: (taskId: string) => string; handlers: PollHandlers } {
  const key = process.env.TRIPO_API_KEY;
  if (!key) throw new Error("TRIPO_API_KEY not set");
  return {
    key,
    statusUrl: (taskId) => `https://openapi.tripo3d.com/v3/tasks/${taskId}`,
    handlers: {
      getStatus: (d) => stringAt(d, "data", "status"),
      getResult: (d) => {
        const modelUrl = stringAt(d, "data", "output", "model_url");
        return modelUrl ? { modelUrl, thumbnailUrl: stringAt(d, "data", "output", "rendered_image_url") } : null;
      },
    },
  };
}

function meshyConfig(): { key: string; statusUrl: (taskId: string) => string; handlers: PollHandlers } {
  const key = process.env.MESHY_API_KEY;
  if (!key) throw new Error("MESHY_API_KEY not set");
  return {
    key,
    statusUrl: (taskId) => `https://api.meshy.ai/openapi/v1/image-to-3d/${taskId}`,
    handlers: {
      getStatus: (d) => stringAt(d, "status"),
      getResult: (d) => {
        const modelUrl = stringAt(d, "model_urls", "glb") ?? stringAt(d, "model_urls", "gltf");
        return modelUrl ? { modelUrl, thumbnailUrl: stringAt(d, "thumbnail_url") } : null;
      },
    },
  };
}

async function pollTask(
  url: string,
  key: string,
  handlers: PollHandlers,
  timeoutMs = 180_000,
): Promise<{ modelUrl: string; thumbnailUrl?: string }> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    const data: unknown = await res.json();
    const status = handlers.getStatus(data);
    if (status === "SUCCEEDED" || status === "success") {
      const result = handlers.getResult(data);
      if (result) return result;
    }
    if (status && ["FAILED", "CANCELED", "failed", "canceled"].includes(status)) {
      throw new Error(`scan failed: ${status}`);
    }
    await sleep(3000);
  }
  throw new Error("scan timeout");
}

// 阶段一：创建第三方任务，返回任务 ID（不轮询）
export async function createProviderTask(
  provider: Provider,
  imageUrl: string,
): Promise<{ providerTaskId: string }> {
  if (provider === "tripo") {
    const { key } = tripoConfig();
    const res = await fetch("https://openapi.tripo3d.com/v3/generation/image-to-model", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ input: imageUrl, model: "v3.5-20261108", texture: true, pbr: true }),
    });
    const data: unknown = await res.json();
    const taskId =
      stringAt(data, "task_id") ?? stringAt(data, "data", "task_id") ?? stringAt(data, "result");
    if (!taskId) throw new Error(`tripo create failed: ${JSON.stringify(data)}`);
    return { providerTaskId: taskId };
  }

  const { key } = meshyConfig();
  const res = await fetch("https://api.meshy.ai/openapi/v1/image-to-3d", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ image_url: imageUrl }),
  });
  const data: unknown = await res.json();
  const taskId = stringAt(data, "result");
  if (!taskId) throw new Error(`meshy create failed: ${JSON.stringify(data)}`);
  return { providerTaskId: taskId };
}

// 阶段二：按第三方任务 ID 轮询结果（不重新创建）
export async function pollProviderTask(provider: Provider, providerTaskId: string): Promise<ScanResult> {
  const cfg = provider === "tripo" ? tripoConfig() : meshyConfig();
  const result = await pollTask(cfg.statusUrl(providerTaskId), cfg.key, cfg.handlers);
  return { provider, providerTaskId, ...result };
}

// 兼容入口：创建 + 轮询
export async function imageTo3D(imageUrl: string, provider: Provider = "tripo"): Promise<ScanResult> {
  const { providerTaskId } = await createProviderTask(provider, imageUrl);
  return pollProviderTask(provider, providerTaskId);
}
