"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, GradientTexture } from "@react-three/drei";
import { useRouter } from "next/navigation";
import type { Group } from "three";

const CARD_W = 3;
const CARD_H = 1.9;

type Vec3 = [number, number, number];

function Tree({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      {/* 树冠 */}
      <mesh position={[0, 0.45, 0]}>
        <coneGeometry args={[0.2, 0.5, 8]} />
        <meshStandardMaterial color="#2E7D32" />
      </mesh>
      {/* 树干 */}
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.05, 0.07, 0.28, 8]} />
        <meshStandardMaterial color="#6D4C41" />
      </mesh>
    </group>
  );
}

function Building({
  position,
  w = 0.7,
  h = 0.55,
  d = 0.35,
  color = "#D6E4F0",
}: {
  position: Vec3;
  w?: number;
  h?: number;
  d?: number;
  color?: string;
}) {
  return (
    <group position={position}>
      {/* 主体 */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {/* 顶部 */}
      <mesh position={[0, h + 0.1, 0]}>
        <boxGeometry args={[w * 0.5, 0.2, d * 0.8]} />
        <meshStandardMaterial color={color} />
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
      {/* 正面：蓝色渐变背景打底 */}
      <mesh>
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshStandardMaterial>
          <GradientTexture stops={[0, 1]} colors={["#1E3A8A", "#5B8DEF"]} size={512} />
        </meshStandardMaterial>
      </mesh>

      {/* 地标建筑占位 */}
      <Building position={[0.1, -0.12, 0.12]} w={0.85} h={0.65} d={0.45} color="#E3EAF5" />
      <Building position={[-0.5, -0.4, 0.08]} w={0.4} h={0.35} d={0.3} color="#C9DCF0" />

      {/* 花草树木占位 */}
      <Tree position={[-1.05, -0.4, 0.08]} scale={1.1} />
      <Tree position={[-0.15, -0.55, 0.06]} scale={0.8} />
      <Tree position={[0.9, -0.45, 0.1]} scale={0.9} />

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
        <directionalLight position={[5, 5, 5]} intensity={1.2} />
        <Card flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <OrbitControls enablePan={false} />
      </Canvas>

      {/* 正面：昵称 + 二维码占位（DOM overlay，随翻转状态切换） */}
      {!flipped && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-[28%] -translate-x-1/2 select-none whitespace-nowrap text-lg font-semibold text-white drop-shadow">
            华科学子 · 昵称
          </div>
          <div className="absolute bottom-[22%] right-[26%] flex flex-col items-center gap-1">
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
