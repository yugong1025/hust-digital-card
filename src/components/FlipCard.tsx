"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, GradientTexture } from "@react-three/drei";
import { useRouter } from "next/navigation";
import type { Group } from "three";

const BASE_W = 3;
const BASE_D = 2.4;

type Vec3 = [number, number, number];

// 梧桐树：树干（沿 z 立起）+ 低多边形树冠
function ParasolTree({
  position,
  shade = "#3E7D44",
  scale = 1,
}: {
  position: Vec3;
  shade?: string;
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0, 0.13]}>
        <cylinderGeometry args={[0.02, 0.036, 0.26, 6]} />
        <meshStandardMaterial color="#8A7A6A" />
      </mesh>
      <mesh position={[0, 0, 0.34]} scale={[1, 1, 0.78]}>
        <icosahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial color={shade} flatShading />
      </mesh>
    </group>
  );
}

// 喻家山（低多边形绿色山体）
function Mountain({
  position,
  rx,
  ry,
  rz = 0.4,
  color = "#4E8A57",
}: {
  position: Vec3;
  rx: number;
  ry: number;
  rz?: number;
  color?: string;
}) {
  return (
    <mesh position={position} scale={[rx, ry, rz]}>
      <icosahedronGeometry args={[0.5, 0]} />
      <meshStandardMaterial color={color} flatShading />
    </mesh>
  );
}

// 细梁（红钢架）
function Beam({
  position,
  size,
  rotation = [0, 0, 0],
  color = "#C0392B",
}: {
  position: Vec3;
  size: Vec3;
  rotation?: Vec3;
  color?: string;
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

// 校史馆：红砖 + 红钢架拱 + 校徽
function Museum({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      {/* 主体红砖 */}
      <mesh position={[0, 0, 0.27]}>
        <boxGeometry args={[1.2, 0.24, 0.54]} />
        <meshStandardMaterial color="#9A3B2A" />
      </mesh>
      {/* 灰瓦屋顶 */}
      <mesh position={[0, 0, 0.57]}>
        <boxGeometry args={[1.26, 0.28, 0.08]} />
        <meshStandardMaterial color="#6E7278" />
      </mesh>
      {/* 窗户（前立面） */}
      {[-0.4, -0.13, 0.13, 0.4].map((x) => (
        <mesh key={x} position={[x, 0.125, 0.3]}>
          <planeGeometry args={[0.1, 0.18]} />
          <meshBasicMaterial color="#E8ECF0" />
        </mesh>
      ))}
      {/* 中央玻璃门 */}
      <mesh position={[0, 0.125, 0.3]}>
        <planeGeometry args={[0.18, 0.3]} />
        <meshBasicMaterial color="#BFCEDD" />
      </mesh>

      {/* 红钢架拱（前侧，x-z 平面） */}
      <group position={[0, 0.13, 0]}>
        <Beam position={[-0.16, 0, 0.32]} size={[0.03, 0.03, 0.64]} />
        <Beam position={[0.16, 0, 0.32]} size={[0.03, 0.03, 0.64]} />
        <Beam position={[0, 0, 0.64]} size={[0.35, 0.03, 0.03]} />
        <Beam position={[-0.08, 0, 0.74]} size={[0.22, 0.03, 0.03]} rotation={[0, -0.78, 0]} />
        <Beam position={[0.08, 0, 0.74]} size={[0.22, 0.03, 0.03]} rotation={[0, 0.78, 0]} />

        {/* 圆形校徽 */}
        <mesh position={[0, 0.01, 0.84]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.1, 20]} />
          <meshBasicMaterial color="#1E4FD8" />
        </mesh>
        <mesh position={[0, 0.02, 0.84]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.07, 20]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
      </group>
    </group>
  );
}

// 云
function Cloud({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0, 0]} scale={[1.4, 0.7, 0.35]}>
        <icosahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color="#FFFFFF" />
      </mesh>
    </group>
  );
}

// 生成梧桐树林（网格排布，未来可映射二维码）
const TREE_SHADES = ["#2F6B3A", "#3E7D44", "#4E8A57", "#2F6B3A", "#3E7D44", "#4E8A57"];
const trees: { x: number; y: number; shade: string; scale: number }[] = [];
for (let row = 0; row < 3; row++) {
  for (let col = 0; col < 6; col++) {
    trees.push({
      x: -0.9 + col * 0.36,
      y: 0.35 + row * 0.34,
      shade: TREE_SHADES[(row * 6 + col) % TREE_SHADES.length],
      scale: 0.9 + ((row * 6 + col) % 3) * 0.08,
    });
  }
}

function Card({ flipped, onFlip }: { flipped: boolean; onFlip: () => void }) {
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
      {/* 草坪底座（纸张，x-y 平面） */}
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[BASE_W, BASE_D]} />
        <meshStandardMaterial color="#6FA84F" />
      </mesh>

      {/* 天空背景（远侧竖立，x-z 平面） */}
      <mesh position={[0, -1.35, 0.85]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.6, 1.9]} />
        <meshBasicMaterial>
          <GradientTexture
            stops={[0, 0.6, 1]}
            colors={["#0B2A6B", "#2F6FED", "#8EC5FC"]}
            size={512}
          />
        </meshBasicMaterial>
      </mesh>

      {/* 云 */}
      <Cloud position={[-1.0, -1.05, 1.25]} scale={1} />
      <Cloud position={[0.7, -1.15, 1.4]} scale={0.7} />

      {/* 喻家山（背景） */}
      <Mountain position={[-0.9, -0.75, 0.18]} rx={1.6} ry={0.5} rz={0.42} />
      <Mountain position={[0.1, -0.85, 0.16]} rx={1.8} ry={0.55} rz={0.45} color="#4E8A57" />
      <Mountain position={[1.1, -0.72, 0.15]} rx={1.3} ry={0.45} rz={0.38} color="#5B9A63" />

      {/* 校史馆（中景，唯一建筑） */}
      <Museum position={[0, -0.28, 0]} />

      {/* 梧桐树林（前景，沿 z 立起） */}
      {trees.map((t, i) => (
        <ParasolTree key={i} position={[t.x, t.y, 0]} shade={t.shade} scale={t.scale} />
      ))}

      {/* 背面（展示台占位，翻转后朝上） */}
      <mesh position={[0, 0, -0.06]} rotation={[Math.PI, 0, 0]}>
        <planeGeometry args={[BASE_W, BASE_D]} />
        <meshStandardMaterial color="#E9F0FE" />
      </mesh>
    </group>
  );
}

export default function FlipCard() {
  const [flipped, setFlipped] = useState(false);
  const router = useRouter();

  return (
    <div className="relative h-full w-full">
      <Canvas camera={{ position: [2.4, 3.2, 2.9], fov: 42 }}>
        <color attach="background" args={["#A9CDEF"]} />
        <ambientLight intensity={0.65} />
        <directionalLight position={[3, 4, 5]} intensity={1.3} />
        <directionalLight position={[-2, 1, 2]} intensity={0.35} color="#BFD8FF" />
        <Card flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <OrbitControls enablePan={false} target={[0, 0, 0.15]} />
      </Canvas>

      {/* 昵称（正面左上角提示） */}
      {!flipped && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-6 top-6 select-none whitespace-nowrap rounded-full bg-black/40 px-4 py-2 text-sm font-semibold text-white">
            华科学子 · 昵称
          </div>
        </div>
      )}

      {/* 背面：进入展示台入口 */}
      {flipped && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <button
            onClick={() => router.push("/showcase")}
            className="pointer-events-auto whitespace-nowrap rounded-full bg-[#2F6FED] px-6 py-3 text-base font-semibold text-white shadow-lg transition hover:bg-[#1E5BD8]"
          >
            进入展示台
          </button>
        </div>
      )}
    </div>
  );
}
