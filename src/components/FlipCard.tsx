"use client";

import { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { Group } from "three";

function Card() {
  const group = useRef<Group>(null);
  const target = useRef(0);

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
        target.current = target.current === 0 ? Math.PI : 0;
      }}
    >
      {/* 正面：华科蓝 */}
      <mesh>
        <planeGeometry args={[3, 1.9]} />
        <meshStandardMaterial color="#2F6FED" />
      </mesh>
      {/* 背面：浅色 */}
      <mesh rotation={[0, Math.PI, 0]} position={[0, 0, -0.02]}>
        <planeGeometry args={[3, 1.9]} />
        <meshStandardMaterial color="#E9F0FE" />
      </mesh>
    </group>
  );
}

export default function FlipCard() {
  return (
    <Canvas camera={{ position: [0, 0, 5], fov: 45 }}>
      <ambientLight intensity={0.7} />
      <directionalLight position={[5, 5, 5]} intensity={1.2} />
      <Card />
      <OrbitControls enablePan={false} />
    </Canvas>
  );
}
