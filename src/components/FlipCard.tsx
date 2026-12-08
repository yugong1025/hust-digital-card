"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, GradientTexture } from "@react-three/drei";
import { useRouter } from "next/navigation";
import type { Group } from "three";

const CARD_W = 3;
const CARD_H = 1.9;

type Vec3 = [number, number, number];

// 背景剪影（喻家山，扁平纸雕）
function Mountain({
  position,
  rx,
  ry,
  opacity = 1,
}: {
  position: Vec3;
  rx: number;
  ry: number;
  opacity?: number;
}) {
  return (
    <mesh position={position} scale={[rx, ry, 0.25]}>
      <sphereGeometry args={[0.5, 24, 16]} />
      <meshBasicMaterial color="#12356B" transparent opacity={opacity} />
    </mesh>
  );
}

// 梧桐树：斑驳树干 + 圆树冠
function PlaneTree({
  position,
  scale = 1,
  autumn = false,
}: {
  position: Vec3;
  scale?: number;
  autumn?: boolean;
}) {
  const canopy = autumn ? "#C9A227" : "#3E7D44";
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.05, 0.08, 0.56, 8]} />
        <meshStandardMaterial color="#7A5C43" />
      </mesh>
      <mesh position={[0, 0.62, 0]} scale={[1, 0.82, 1]}>
        <sphereGeometry args={[0.26, 16, 12]} />
        <meshStandardMaterial color={canopy} />
      </mesh>
    </group>
  );
}

// 通用方盒建筑（纸白 + 深色屋顶）
function BoxBuilding({
  position,
  w,
  h,
  d,
  body = "#F3EFE4",
  roof = "#8A8F98",
}: {
  position: Vec3;
  w: number;
  h: number;
  d: number;
  body?: string;
  roof?: string;
}) {
  return (
    <group position={position}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={body} />
      </mesh>
      <mesh position={[0, h + 0.06, 0]}>
        <boxGeometry args={[w * 1.08, 0.12, d * 1.08]} />
        <meshStandardMaterial color={roof} />
      </mesh>
    </group>
  );
}

// 校史馆：红砖塔楼
function HistoryMuseum({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      {/* 主体 */}
      <mesh position={[0, 0.32, 0]}>
        <boxGeometry args={[0.72, 0.64, 0.18]} />
        <meshStandardMaterial color="#B5452E" />
      </mesh>
      {/* 塔楼 */}
      <mesh position={[0, 0.72, 0]}>
        <boxGeometry args={[0.34, 0.26, 0.18]} />
        <meshStandardMaterial color="#B5452E" />
      </mesh>
      {/* 塔顶 */}
      <mesh position={[0, 0.92, 0]}>
        <coneGeometry args={[0.16, 0.16, 4]} />
        <meshStandardMaterial color="#5E2B22" />
      </mesh>
      {/* 塔楼钟面 */}
      <mesh position={[0, 0.72, 0.093]}>
        <circleGeometry args={[0.06, 16]} />
        <meshBasicMaterial color="#F3EFE4" />
      </mesh>
      {/* 主体门窗 */}
      <mesh position={[-0.18, 0.36, 0.093]}>
        <planeGeometry args={[0.12, 0.16]} />
        <meshBasicMaterial color="#F3EFE4" />
      </mesh>
      <mesh position={[0.18, 0.36, 0.093]}>
        <planeGeometry args={[0.12, 0.16]} />
        <meshBasicMaterial color="#F3EFE4" />
      </mesh>
      <mesh position={[0, 0.1, 0.093]}>
        <planeGeometry args={[0.16, 0.24]} />
        <meshBasicMaterial color="#5E2B22" />
      </mesh>
    </group>
  );
}

// 南大门
function SouthGate({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      <mesh position={[-0.2, 0.2, 0]}>
        <boxGeometry args={[0.08, 0.4, 0.08]} />
        <meshStandardMaterial color="#E8E2D4" />
      </mesh>
      <mesh position={[0.2, 0.2, 0]}>
        <boxGeometry args={[0.08, 0.4, 0.08]} />
        <meshStandardMaterial color="#E8E2D4" />
      </mesh>
      <mesh position={[0, 0.44, 0]}>
        <boxGeometry args={[0.5, 0.08, 0.08]} />
        <meshStandardMaterial color="#E8E2D4" />
      </mesh>
    </group>
  );
}

function Card({ flipped, onFlip }: { flipped: boolean; onFlip: () => void }) {
  const group = useRef<Group>(null);
  const target = useRef(0);

  useEffect(() => {
    target.current = flipped ? Math.PI : 0;
  }, [flipped]);

  useFrame(() => {
    if (group.current) {
      group.current.rotation.y += (target.current - group.current.rotation.y) * 0.12;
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
      {/* 背景天空（校色蓝渐变） */}
      <mesh>
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshBasicMaterial>
          <GradientTexture
            stops={[0, 0.55, 1]}
            colors={["#0B2A6B", "#2F6FED", "#8EC5FC"]}
            size={512}
          />
        </meshBasicMaterial>
      </mesh>

      {/* 喻家山背景剪影 */}
      <Mountain position={[-0.55, 0.05, 0.04]} rx={1.8} ry={0.55} opacity={0.85} />
      <Mountain position={[0.3, -0.02, 0.04]} rx={1.6} ry={0.6} opacity={0.7} />
      <Mountain position={[1.05, 0.03, 0.04]} rx={1.2} ry={0.5} opacity={0.6} />

      {/* 主楼 / 图书馆 */}
      <BoxBuilding position={[-1.05, -0.68, 0.12]} w={0.5} h={0.42} d={0.16} />
      <BoxBuilding position={[1.05, -0.68, 0.12]} w={0.62} h={0.5} d={0.16} />

      {/* 校史馆红砖塔楼 */}
      <HistoryMuseum position={[0, -0.68, 0.18]} />

      {/* 梧桐道 */}
      <mesh position={[0, -0.88, 0.05]}>
        <planeGeometry args={[0.5, 0.34]} />
        <meshBasicMaterial color="#E8DCC0" />
      </mesh>

      {/* 梧桐树（前景夹道） */}
      <PlaneTree position={[-1.28, -0.82, 0.3]} />
      <PlaneTree position={[-0.88, -0.86, 0.34]} scale={0.75} autumn />
      <PlaneTree position={[0.88, -0.86, 0.34]} scale={0.8} />
      <PlaneTree position={[1.28, -0.82, 0.3]} autumn />

      {/* 南大门 */}
      <SouthGate position={[0, -0.85, 0.42]} />

      {/* 背面：浅色展示台占位 */}
      <mesh rotation={[0, Math.PI, 0]} position={[0, 0, -0.02]}>
        <planeGeometry args={[CARD_W, CARD_H]} />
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
      <Canvas camera={{ position: [0, 0, 5], fov: 45 }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[3, 4, 5]} intensity={1.4} />
        <directionalLight position={[-3, 1, 2]} intensity={0.4} color="#BFD8FF" />
        <Card flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <OrbitControls enablePan={false} />
      </Canvas>

      {/* 正面：昵称 + 二维码占位（DOM overlay，随翻转状态切换） */}
      {!flipped && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-[26%] -translate-x-1/2 select-none whitespace-nowrap text-lg font-semibold text-white drop-shadow">
            华科学子 · 昵称
          </div>
          <div className="absolute bottom-[22%] right-[24%] flex flex-col items-center gap-1">
            <div className="h-16 w-16 rounded bg-white" />
            <div className="whitespace-nowrap text-[10px] text-white/90">二维码占位</div>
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
