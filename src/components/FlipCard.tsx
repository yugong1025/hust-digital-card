"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { Group } from "three";
import { CampusScene } from "./scene/CampusScene";
import { SEASONS, DEFAULT_SEASON } from "./scene/seasons";

const config = SEASONS[DEFAULT_SEASON];
const PEDESTAL_TOP = 0.87;

type ViewName = "front" | "side" | "top";

const VIEWS: Record<ViewName, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [3, 1.7, 5.5], target: [0, 0.5, 0] },
  side: { pos: [5.5, 2.6, 2.5], target: [0, 0.4, 0] },
  top: { pos: [0.4, 7, 0.6], target: [0, 0, 0] },
};

// 展台底座（立在卡片背面）
function Pedestal() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.075, 0]}>
        <cylinderGeometry args={[1.3, 1.4, 0.15, 48]} />
        <meshStandardMaterial color="#8A8F98" roughness={0.6} />
      </mesh>
      <mesh castShadow position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.28, 0.38, 0.55, 48]} />
        <meshStandardMaterial color="#7A7F88" roughness={0.55} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.76, 0]}>
        <cylinderGeometry args={[0.9, 1.0, 0.12, 48]} />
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
    const s = 1.2 / maxDim;
    return {
      scale: s,
      position: [-center.x * s, PEDESTAL_TOP - box.min.y * s, -center.z * s] as [number, number, number],
    };
  }, [scene]);

  return <primitive object={scene} scale={scale} position={position} />;
}

type Status = "idle" | "scanning" | "loading" | "done" | "error";

function Card({
  flipped,
  onFlip,
  modelUrl,
  onModelLoaded,
}: {
  flipped: boolean;
  onFlip: () => void;
  modelUrl: string | null;
  onModelLoaded: () => void;
}) {
  const group = useRef<Group>(null);
  const target = useRef(0);

  useEffect(() => {
    target.current = flipped ? Math.PI : 0;
  }, [flipped]);

  useFrame(() => {
    if (group.current) {
      group.current.rotation.x += (target.current - group.current.rotation.x) * 0.12;
    }
  });

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        onFlip();
      }}
    >
      {/* 正面：校园场景 */}
      <CampusScene />

      {/* 背面：展示台（旋转 π，翻面后朝上） */}
      <group position={[0, -0.06, 0]} rotation={[Math.PI, 0, 0]}>
        {/* 背面底板 */}
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[5, 3.4]} />
          <meshStandardMaterial color="#E9F0FE" roughness={0.9} />
        </mesh>
        {/* 展台底座 + 模型 */}
        <Pedestal />
        {modelUrl && (
          <Suspense fallback={null}>
            <Model url={modelUrl} onLoaded={onModelLoaded} />
          </Suspense>
        )}
      </group>
    </group>
  );
}

export default function FlipCard() {
  const [flipped, setFlipped] = useState(false);
  const [view, setView] = useState<ViewName>("front");
  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);

  const [imageUrl, setImageUrl] = useState("");
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const { pos, target } = VIEWS[view];
    c.object.position.set(pos[0], pos[1], pos[2]);
    c.target.set(target[0], target[1], target[2]);
    c.update();
  }, [view]);

  async function handleScan() {
    if (!imageUrl.trim() || status === "scanning") return;
    setStatus("scanning");
    setError("");
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: imageUrl.trim(), provider: "tripo" }),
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
    <div className="relative h-full w-full">
      <Canvas shadows camera={{ position: [3, 1.7, 5.5], fov: 40 }}>
        <color attach="background" args={[config.skyColor]} />
        <Card
          flipped={flipped}
          onFlip={() => setFlipped((f) => !f)}
          modelUrl={modelUrl}
          onModelLoaded={() => setStatus("done")}
        />
        <OrbitControls ref={controlsRef} makeDefault enablePan={false} target={[0, 0.5, 0]} />
      </Canvas>

      {/* 正面：昵称 + 视角切换 */}
      {!flipped && (
        <>
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-6 top-6 select-none whitespace-nowrap rounded-full bg-black/35 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
              华科学子 · 昵称
            </div>
          </div>
          <div className="absolute bottom-5 right-5 flex gap-2">
            {(
              [
                ["front", "正面"],
                ["side", "斜侧"],
                ["top", "俯视"],
              ] as [ViewName, string][]
            ).map(([name, label]) => (
              <button
                key={name}
                onClick={() => setView(name)}
                className={`rounded-full px-4 py-2 text-sm font-medium shadow transition ${
                  view === name ? "bg-[#2F6FED] text-white" : "bg-white/90 text-gray-700 hover:bg-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}

      {/* 背面：扫描展示台 UI */}
      {flipped && (
        <>
          <div className="absolute left-1/2 top-5 flex w-[min(92vw,560px)] -translate-x-1/2 items-center gap-2">
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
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
        </>
      )}
    </div>
  );
}
