"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const LEAF_COUNT = 260;

// 银杏树：锥形树干 + 扇形叶冠（InstancedMesh，沿 z 轴立起）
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
        r * Math.sin(phi) * Math.sin(theta) * 1.0,
        r * Math.cos(phi) * 0.72 + 0.62,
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
      {/* 树干（锥形，沿 z 立起） */}
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.3]}>
        <cylinderGeometry args={[0.04, 0.1, 0.6, 8]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      {/* 侧枝 */}
      <mesh castShadow rotation={[Math.PI / 2 - 0.7, 0, 0]} position={[0.12, 0.05, 0.44]}>
        <cylinderGeometry args={[0.018, 0.036, 0.4, 6]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
      <mesh castShadow rotation={[Math.PI / 2 + 0.6, 0, 0.15]} position={[-0.1, -0.04, 0.42]}>
        <cylinderGeometry args={[0.018, 0.034, 0.38, 6]} />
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
