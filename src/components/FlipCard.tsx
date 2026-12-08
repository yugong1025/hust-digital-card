"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useRouter } from "next/navigation";
import type { Group } from "three";
import { CampusScene } from "./scene/CampusScene";
import { SEASONS, DEFAULT_SEASON } from "./scene/seasons";

const config = SEASONS[DEFAULT_SEASON];

type ViewName = "front" | "side" | "top";

const VIEWS: Record<ViewName, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [3, 1.7, 5.5], target: [0, 0.5, 0] },
  side: { pos: [5.5, 2.6, 2.5], target: [0, 0.4, 0] },
  top: { pos: [0.4, 7, 0.6], target: [0, 0, 0] },
};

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
      <CampusScene />
      {/* 背面（翻转后朝上，展示台占位） */}
      <mesh position={[0, -0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5, 3.4]} />
        <meshStandardMaterial color="#E9F0FE" roughness={0.9} />
      </mesh>
    </group>
  );
}

export default function FlipCard() {
  const [flipped, setFlipped] = useState(false);
  const [view, setView] = useState<ViewName>("front");
  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);
  const router = useRouter();

  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const { pos, target } = VIEWS[view];
    c.object.position.set(pos[0], pos[1], pos[2]);
    c.target.set(target[0], target[1], target[2]);
    c.update();
  }, [view]);

  return (
    <div className="relative h-full w-full">
      <Canvas shadows camera={{ position: [3, 1.7, 5.5], fov: 40 }}>
        <color attach="background" args={[config.skyColor]} />
        <Card flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <OrbitControls ref={controlsRef} makeDefault enablePan={false} target={[0, 0.5, 0]} />
      </Canvas>

      {/* 昵称（正面左上角） */}
      {!flipped && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-6 top-6 select-none whitespace-nowrap rounded-full bg-black/35 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
            华科学子 · 昵称
          </div>
        </div>
      )}

      {/* 验收视角切换 */}
      {!flipped && (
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
