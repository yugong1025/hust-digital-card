"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, useGLTF, Environment } from "@react-three/drei";
import * as THREE from "three";

const PEDESTAL_TOP = 0.87;

// 展台底座（平台/托盘）
function Pedestal() {
  return (
    <group>
      {/* 底座 */}
      <mesh castShadow receiveShadow position={[0, 0.075, 0]}>
        <cylinderGeometry args={[1.4, 1.5, 0.15, 48]} />
        <meshStandardMaterial color="#8A8F98" roughness={0.6} />
      </mesh>
      {/* 立柱 */}
      <mesh castShadow position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.3, 0.4, 0.6, 48]} />
        <meshStandardMaterial color="#7A7F88" roughness={0.55} />
      </mesh>
      {/* 托盘 */}
      <mesh castShadow receiveShadow position={[0, 0.81, 0]}>
        <cylinderGeometry args={[0.95, 1.05, 0.12, 48]} />
        <meshStandardMaterial color="#9A9FA8" roughness={0.5} />
      </mesh>
    </group>
  );
}

// 加载 GLB 并居中、缩放到底座上方
function Model({ url, onLoaded }: { url: string; onLoaded?: () => void }) {
  const { scene } = useGLTF(url);

  useEffect(() => {
    onLoaded?.();
  }, [scene, onLoaded]);

  const { scale, position } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene);
    if (box.isEmpty()) {
      return { scale: 1, position: [0, PEDESTAL_TOP, 0] as [number, number, number] };
    }
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const s = 1.4 / maxDim;
    return {
      scale: s,
      position: [
        -center.x * s,
        PEDESTAL_TOP - box.min.y * s,
        -center.z * s,
      ] as [number, number, number],
    };
  }, [scene]);

  return <primitive object={scene} scale={scale} position={position} />;
}

type Status = "idle" | "scanning" | "loading" | "done" | "error";

export default function ShowcasePage() {
  const [url, setUrl] = useState("");
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  async function handleScan() {
    if (!url.trim() || status === "scanning") return;
    setStatus("scanning");
    setError("");
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: url.trim(), provider: "tripo" }),
      });
      const data = await res.json();
      if (!res.ok || !data.modelUrl) {
        throw new Error(data?.error || `扫描失败（HTTP ${res.status}）`);
      }
      setModelUrl(data.modelUrl);
      setStatus("loading");
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "扫描失败");
    }
  }

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <Canvas shadows camera={{ position: [3, 2.5, 4], fov: 45 }}>
        <color attach="background" args={["#EDF0F4"]} />
        <ambientLight intensity={0.55} />
        <directionalLight
          castShadow
          position={[4, 6, 3]}
          intensity={1.2}
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-3, 2, -2]} intensity={0.35} color="#BFD8FF" />
        <Environment preset="studio" />
        <Pedestal />
        {modelUrl && (
          <Suspense fallback={null}>
            <Model url={modelUrl} onLoaded={() => setStatus("done")} />
          </Suspense>
        )}
        <OrbitControls enablePan={false} target={[0, 0.6, 0]} />
      </Canvas>

      {/* 控制面板 */}
      <div className="absolute left-1/2 top-5 flex w-[min(92vw,560px)] -translate-x-1/2 items-center gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleScan()}
          placeholder="图片 URL（如 https://picsum.photos/512/512）"
          className="min-w-0 flex-1 rounded-full border border-gray-300 bg-white/95 px-4 py-2 text-sm shadow outline-none focus:border-[#2F6FED]"
        />
        <button
          onClick={handleScan}
          disabled={status === "scanning" || status === "loading"}
          className="shrink-0 rounded-full bg-[#2F6FED] px-5 py-2 text-sm font-semibold text-white shadow transition hover:bg-[#1E5BD8] disabled:opacity-60"
        >
          {status === "scanning" || status === "loading" ? "处理中…" : "扫描"}
        </button>
      </div>

      {/* 状态提示 */}
      {status === "scanning" && (
        <div className="absolute left-1/2 top-20 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">
          扫描中（约 40 秒），请稍候…
        </div>
      )}
      {status === "loading" && (
        <div className="absolute left-1/2 top-20 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">
          模型下载中…
        </div>
      )}
      {status === "error" && (
        <div className="absolute left-1/2 top-20 w-[min(92vw,560px)] -translate-x-1/2 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600">
          {error}
        </div>
      )}
      {status === "done" && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-4 py-2 text-xs text-white">
          拖拽旋转 · 滚轮缩放
        </div>
      )}
    </main>
  );
}
