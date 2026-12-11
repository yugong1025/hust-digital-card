"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const LEAF_COUNT = 260;

// 银杏树（y-up）：锥形树干沿 y 立起 + 扇形叶冠
export function GinkgoTree({
  position,
  scale = 1,
  leafTexture,
  leafColors,
}: {
  position: [number, number, number];
  scale?: number;
  leafTexture: THREE.Texture;
  leafColors: string[];
}) {
  const canopy = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const m = canopy.current;
    if (!m) return;
    for (let i = 0; i < LEAF_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = Math.cbrt(Math.random()) * 0.55;
      dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta) * 1.2,
        r * Math.cos(phi) * 0.72 + 0.62,
        r * Math.sin(phi) * Math.sin(theta) * 1.0,
      );
      dummy.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      const s = 0.65 + Math.random() * 0.75;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(leafColors[i % leafColors.length]);
      m.setColorAt(i, color);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [dummy, leafColors, color]);

  return (
    <group position={position} scale={scale}>
      {/* 树干（沿 y） */}
      <mesh castShadow position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.04, 0.1, 0.6, 8]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      {/* 一级分枝（从主干顶部向外伸展，多方向） */}
      <mesh castShadow position={[0.14, 0.46, 0.05]} rotation={[0, 0, -0.7]}>
        <cylinderGeometry args={[0.016, 0.034, 0.42, 6]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[-0.12, 0.44, -0.04]} rotation={[0, 0, 0.62]}>
        <cylinderGeometry args={[0.016, 0.032, 0.4, 6]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0.02, 0.5, -0.13]} rotation={[0.5, 0, 0]}>
        <cylinderGeometry args={[0.015, 0.03, 0.36, 6]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[-0.03, 0.51, 0.12]} rotation={[-0.4, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.028, 0.34, 6]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      {/* 二级小枝 */}
      <mesh castShadow position={[0.26, 0.62, 0.1]} rotation={[0, 0, -1.2]}>
        <cylinderGeometry args={[0.008, 0.016, 0.18, 5]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[-0.22, 0.6, -0.08]} rotation={[0, 0, 1.0]}>
        <cylinderGeometry args={[0.008, 0.015, 0.16, 5]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      {/* 扇形叶冠 */}
      <instancedMesh ref={canopy} args={[undefined, undefined, LEAF_COUNT]} castShadow>
        <planeGeometry args={[0.17, 0.17]} />
        <meshStandardMaterial
          map={leafTexture}
          transparent
          alphaTest={0.35}
          side={THREE.DoubleSide}
          roughness={0.65}
        />
      </instancedMesh>
    </group>
  );
}
