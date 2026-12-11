"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 山脉高程（多峰高斯叠加，非等间距尖峰）
function mountainHeight(x: number, z: number): number {
  let h = 0;
  const peaks = [
    { x: -1.6, z: 0.4, h: 0.85, w: 0.95 },
    { x: -0.4, z: 0.0, h: 1.45, w: 1.05 },
    { x: 0.9, z: 0.3, h: 1.05, w: 0.9 },
    { x: 2.2, z: 0.1, h: 0.7, w: 0.75 },
    { x: -2.8, z: 0.15, h: 0.65, w: 0.7 },
  ];
  for (const p of peaks) {
    const d = Math.hypot((x - p.x) / p.w, (z - p.z) / (p.w * 0.55));
    h += p.h * Math.exp(-d * d);
  }
  return Math.max(0, h - 0.03);
}

// 正面真实山脉：连续地形网格 + 山坡森林
export function MountainRange({ position }: { position: [number, number, number] }) {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(9, 3.4, 60, 24);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = -pos.getY(i);
      pos.setZ(i, mountainHeight(x, z));
    }
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }, []);

  const treeRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const FOREST_GREENS = ["#3E6B3A", "#4E7A44", "#35632E", "#5A8A4A"];

  // 山坡森林（成片，大小密度变化）
  const trees = useMemo(() => {
    const rng = mulberry32(202601);
    const items: { x: number; z: number; h: number; ci: number }[] = [];
    let guard = 0;
    while (items.length < 320 && guard < 200000) {
      guard++;
      const x = -4.2 + rng() * 8.4;
      const z = rng() * 3.2;
      const eh = mountainHeight(x, z);
      if (eh < 0.12) continue; // 只在山坡上
      if (rng() < 0.15) continue; // 疏密
      items.push({ x, z, h: 0.08 + rng() * 0.14, ci: Math.floor(rng() * FOREST_GREENS.length) });
    }
    return items;
  }, []);

  useLayoutEffect(() => {
    const m = treeRef.current;
    if (!m) return;
    trees.forEach((it, i) => {
      const eh = mountainHeight(it.x, it.z);
      dummy.position.set(it.x, eh + it.h * 0.4, it.z);
      dummy.rotation.set(0, i * 1.7, 0);
      dummy.scale.set(it.h * 0.8, it.h, it.h * 0.8);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      tmpColor.set(FOREST_GREENS[it.ci]);
      m.setColorAt(i, tmpColor);
    });
    m.count = trees.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [trees, dummy, tmpColor]);

  return (
    <group position={position}>
      <mesh geometry={geom} castShadow receiveShadow>
        <meshStandardMaterial color="#5A7A4A" flatShading roughness={0.95} />
      </mesh>
      <instancedMesh ref={treeRef} args={[undefined, undefined, 320]} frustumCulled={false}>
        <coneGeometry args={[0.5, 1, 5]} />
        <meshStandardMaterial color="#4E7A44" flatShading roughness={0.9} />
      </instancedMesh>
    </group>
  );
}
