"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { createGreenLeafTexture } from "./leafTexture";

const LEAF_COUNT = 240;
const GREENS = ["#4E8A57", "#5B9A63", "#3E7A47", "#6BA96E", "#589356"];

// 绿叶树（与银杏树对比）：锥形树干 + 绿色阔叶冠
export function GreenTree({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  const canopy = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const leafTexture = useMemo(() => createGreenLeafTexture(), []);

  useLayoutEffect(() => {
    const m = canopy.current;
    if (!m) return;
    for (let i = 0; i < LEAF_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = Math.cbrt(Math.random()) * 0.55;
      dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta) * 1.15,
        r * Math.cos(phi) * 0.7 + 0.6,
        r * Math.sin(phi) * Math.sin(theta) * 0.95,
      );
      dummy.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI,
      );
      const s = 0.6 + Math.random() * 0.7;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(GREENS[i % GREENS.length]);
      m.setColorAt(i, color);
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [dummy, color]);

  return (
    <group position={position} scale={scale}>
      {/* 树干 */}
      <mesh castShadow position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.035, 0.09, 0.56, 8]} />
        <meshStandardMaterial color="#5A4330" roughness={0.9} />
      </mesh>
      {/* 一级分枝（多方向） */}
      <mesh castShadow position={[0.11, 0.44, 0.04]} rotation={[0, 0, -0.65]}>
        <cylinderGeometry args={[0.015, 0.03, 0.38, 6]} />
        <meshStandardMaterial color="#5A4330" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[-0.1, 0.42, -0.03]} rotation={[0, 0, 0.55]}>
        <cylinderGeometry args={[0.015, 0.028, 0.36, 6]} />
        <meshStandardMaterial color="#5A4330" roughness={0.9} />
      </mesh>
      <mesh castShadow position={[0.01, 0.48, -0.11]} rotation={[0.45, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.026, 0.32, 6]} />
        <meshStandardMaterial color="#5A4330" roughness={0.9} />
      </mesh>
      {/* 二级小枝 */}
      <mesh castShadow position={[0.22, 0.58, 0.08]} rotation={[0, 0, -1.1]}>
        <cylinderGeometry args={[0.007, 0.014, 0.16, 5]} />
        <meshStandardMaterial color="#5A4330" roughness={0.9} />
      </mesh>
      {/* 绿色叶冠 */}
      <instancedMesh ref={canopy} args={[undefined, undefined, LEAF_COUNT]} castShadow>
        <planeGeometry args={[0.16, 0.16]} />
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
