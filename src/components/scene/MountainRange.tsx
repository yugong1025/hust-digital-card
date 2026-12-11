"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { terrainHeight, mountainHeight, buildingPlatform } from "./terrain";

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

// 后方山脊森林：树木随山体高程散布（无独立山体平面，山体已并入主体地形）
export function MountainRange() {
  const treeRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const FOREST_GREENS = ["#3E6B3A", "#4E7A44", "#35632E", "#5A8A4A", "#2E5A28"];

  const trees = useMemo(() => {
    const rng = mulberry32(202601);
    const items: { x: number; z: number; h: number; ci: number; yaw: number }[] = [];
    let guard = 0;
    while (items.length < 150 && guard < 120000) {
      guard++;
      const x = -2.45 + rng() * 4.9;
      const z = -1.68 + rng() * 1.0; // 后方山脊范围 z -1.68..-0.68
      if (buildingPlatform(x, z) !== null) continue; // 不在建筑基座上
      const eh = mountainHeight(x, z);
      if (eh < 0.12) continue; // 只在山坡上
      if (rng() < 0.16) continue; // 疏密变化
      items.push({
        x,
        z,
        h: 0.07 + rng() * 0.13 * (0.6 + eh), // 坡度越高树越矮，自然层次
        ci: Math.floor(rng() * FOREST_GREENS.length),
        yaw: rng() * Math.PI * 2,
      });
    }
    return items;
  }, []);

  useLayoutEffect(() => {
    const m = treeRef.current;
    if (!m) return;
    trees.forEach((it, i) => {
      const gy = terrainHeight(it.x, it.z);
      dummy.position.set(it.x, gy + it.h * 0.42, it.z);
      dummy.rotation.set(0, it.yaw, 0);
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
    <instancedMesh ref={treeRef} args={[undefined, undefined, 150]} frustumCulled={false}>
      <coneGeometry args={[0.5, 1, 6]} />
      <meshStandardMaterial color="#4E7A44" flatShading roughness={0.9} />
    </instancedMesh>
  );
}
