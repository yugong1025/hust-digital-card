"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { terrainHeight } from "./terrain";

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

// 湖边湿地植物：芦苇（茎+穗）+ 高茎野花（茎+花，白/黄/紫）
const POND = { cx: -1.2, cz: 0.4, rx: 0.85, ry: 0.52 };

export function WetlandPlants() {
  // 芦苇茎 + 穗
  const reedStemRef = useRef<THREE.InstancedMesh>(null);
  const reedHeadRef = useRef<THREE.InstancedMesh>(null);
  const reedStemGeom = useMemo(() => new THREE.CylinderGeometry(0.012, 0.02, 1, 5), []);
  const reedHeadGeom = useMemo(() => new THREE.CylinderGeometry(0.014, 0.02, 1, 5), []);
  // 野花茎 + 花瓣 + 花心
  const flowerStemRef = useRef<THREE.InstancedMesh>(null);
  const flowerPetalRef = useRef<THREE.InstancedMesh>(null);
  const flowerCenterRef = useRef<THREE.InstancedMesh>(null);
  const flowerStemGeom = useMemo(() => new THREE.CylinderGeometry(0.005, 0.008, 1, 4), []);
  const flowerPetalGeom = useMemo(() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const cx = Math.cos(a) * 0.03;
      const cy = Math.sin(a) * 0.03;
      shape.moveTo(cx + 0.025, cy);
      shape.absarc(cx, cy, 0.025, 0, Math.PI * 2, false);
    }
    const g = new THREE.ShapeGeometry(shape, 12);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const flowerCenterGeom = useMemo(() => {
    const g = new THREE.CircleGeometry(0.014, 10);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  const PETAL_COLORS = ["#FFFFFF", "#FFFFFF", "#F5E6A8", "#B89AE0"]; // 白/淡黄/淡紫

  const reeds = useMemo(() => {
    const rng = mulberry32(202501);
    const items: { x: number; z: number; h: number; yaw: number }[] = [];
    let guard = 0;
    while (items.length < 28 && guard < 20000) {
      guard++;
      const a = rng() * Math.PI * 2;
      const r = 0.9 + rng() * 0.45; // 岸边环
      const x = POND.cx + Math.cos(a) * POND.rx * r;
      const z = POND.cz + Math.sin(a) * POND.ry * r;
      // 只放岸边（非水面）
      const nr = Math.hypot((x - POND.cx) / POND.rx, (z - POND.cz) / POND.ry);
      if (nr < 1.05) continue;
      items.push({ x, z, h: 0.5 + rng() * 0.3, yaw: rng() * 0.15 });
    }
    return items;
  }, []);

  const flowers = useMemo(() => {
    const rng = mulberry32(202502);
    const items: { x: number; z: number; h: number; ci: number; yaw: number }[] = [];
    let guard = 0;
    while (items.length < 32 && guard < 20000) {
      guard++;
      const a = rng() * Math.PI * 2;
      const r = 1.0 + rng() * 0.5;
      const x = POND.cx + Math.cos(a) * POND.rx * r;
      const z = POND.cz + Math.sin(a) * POND.ry * r;
      const nr = Math.hypot((x - POND.cx) / POND.rx, (z - POND.cz) / POND.ry);
      if (nr < 1.1) continue;
      items.push({ x, z, h: 0.4 + rng() * 0.25, ci: Math.floor(rng() * PETAL_COLORS.length), yaw: rng() * 0.2 });
    }
    return items;
  }, []);

  useLayoutEffect(() => {
    const rs = reedStemRef.current;
    const rh = reedHeadRef.current;
    if (rs && rh) {
      reeds.forEach((it, i) => {
        const gy = terrainHeight(it.x, it.z);
        // 茎
        dummy.position.set(it.x, gy + it.h * 0.5, it.z);
        dummy.rotation.set(it.yaw, 0, it.yaw);
        dummy.scale.set(1, it.h, 1);
        dummy.updateMatrix();
        rs.setMatrixAt(i, dummy.matrix);
        // 穗（顶部）
        dummy.position.set(it.x, gy + it.h + 0.05, it.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 0.12, 1);
        dummy.updateMatrix();
        rh.setMatrixAt(i, dummy.matrix);
      });
      rs.count = reeds.length;
      rh.count = reeds.length;
      rs.instanceMatrix.needsUpdate = true;
      rh.instanceMatrix.needsUpdate = true;
    }

    const fs = flowerStemRef.current;
    const fp = flowerPetalRef.current;
    const fc = flowerCenterRef.current;
    if (fs && fp && fc) {
      flowers.forEach((it, i) => {
        const gy = terrainHeight(it.x, it.z);
        // 茎
        dummy.position.set(it.x, gy + it.h * 0.5, it.z);
        dummy.rotation.set(it.yaw, 0, it.yaw);
        dummy.scale.set(1, it.h, 1);
        dummy.updateMatrix();
        fs.setMatrixAt(i, dummy.matrix);
        // 花头
        dummy.position.set(it.x, gy + it.h + 0.03, it.z);
        dummy.rotation.set(0, i * 0.7, 0);
        dummy.scale.setScalar(0.8 + (i % 3) * 0.15);
        dummy.updateMatrix();
        fp.setMatrixAt(i, dummy.matrix);
        fc.setMatrixAt(i, dummy.matrix);
        tmpColor.set(PETAL_COLORS[it.ci]);
        fp.setColorAt(i, tmpColor);
      });
      fs.count = flowers.length;
      fp.count = flowers.length;
      fc.count = flowers.length;
      fs.instanceMatrix.needsUpdate = true;
      fp.instanceMatrix.needsUpdate = true;
      fc.instanceMatrix.needsUpdate = true;
      if (fp.instanceColor) fp.instanceColor.needsUpdate = true;
    }
  }, [reeds, flowers, dummy, tmpColor]);

  return (
    <group>
      <instancedMesh ref={reedStemRef} args={[reedStemGeom, undefined, 28]} frustumCulled={false}>
        <meshStandardMaterial color="#6B8A3C" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={reedHeadRef} args={[reedHeadGeom, undefined, 28]} frustumCulled={false}>
        <meshStandardMaterial color="#A8783C" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={flowerStemRef} args={[flowerStemGeom, undefined, 32]} frustumCulled={false}>
        <meshStandardMaterial color="#5A7A34" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={flowerPetalRef} args={[flowerPetalGeom, undefined, 32]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flowerCenterRef} args={[flowerCenterGeom, undefined, 32]} frustumCulled={false}>
        <meshStandardMaterial color="#F2C14E" roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}
