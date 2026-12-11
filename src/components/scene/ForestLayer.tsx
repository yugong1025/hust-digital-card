"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { terrainHeight, inPond } from "./terrain";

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

// 蕨类羽叶：扇形 7 片小叶（扁平，站立）
function createFernGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const N = 7;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const a = (t - 0.5) * Math.PI * 0.85;
    const len = 0.42 * (1 - Math.abs(t - 0.5) * 0.35);
    const w = 0.025;
    const tx = Math.sin(a) * len;
    const ty = Math.cos(a) * len;
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(
      Math.sin(a) * len * 0.6 + Math.cos(a) * w,
      Math.cos(a) * len * 0.6 - Math.sin(a) * w,
      tx,
      ty,
    );
    shape.quadraticCurveTo(
      Math.sin(a) * len * 0.6 - Math.cos(a) * w,
      Math.cos(a) * len * 0.6 + Math.sin(a) * w,
      0,
      0,
    );
    shape.closePath();
  }
  return new THREE.ShapeGeometry(shape, 6);
}

type Item = { x: number; z: number; yaw: number; s: number; ci: number };

// 避让建筑/池塘/二维码区域（森林元素不干扰）
function forestAvoid(x: number, z: number): boolean {
  if (inPond(x, z)) return true;
  if (x > -0.7 && x < 1.7 && z > -1.6 && z < -0.95) return true; // 校史馆
  if (Math.hypot(x + 1.9, z + 1.15) < 1.05) return true; // 亭子
  if (x > 0 && x < 2.0 && z > -0.4 && z < 1.6) return true; // 二维码区域
  return false;
}

// 树根/池塘岸边/土坡 = 蕨类聚集区
function fernZone(x: number, z: number): boolean {
  const shore = Math.hypot((x + 1.2) / 1.6, (z - 0.4) / 1.05);
  if (shore > 0.9 && shore < 1.3) return true; // 池塘岸边
  const trees: [number, number][] = [
    [-2.35, 0.2], [-2.2, -0.5], [-1.3, -1.75], [2.45, 0.5], [2.4, -0.8], [2.2, -1.5],
    [-2.42, -1.5], [2.42, -1.58], [-2.4, 1.3], [2.48, 1.6],
  ];
  for (const [tx, tz] of trees) {
    if (Math.hypot(x - tx, z - tz) < 0.7) return true;
  }
  return false;
}

// 中部林间草地（填补建筑/池塘/二维码之间的空缺，植被疏密自然过渡）
function meadowZone(x: number, z: number): boolean {
  // 中部核心带
  if (x > -0.85 && x < 1.45 && z > -0.95 && z < 0.9) return true;
  // 校史馆与亭子之间的过渡带
  if (x > -0.85 && x < 0.4 && z > -1.2 && z < -0.8) return true;
  return false;
}

export function ForestLayer() {
  // 蕨类
  const fernRef = useRef<THREE.InstancedMesh>(null);
  const fernGeom = useMemo(() => createFernGeometry(), []);
  // 灌木（绿色 + 秋季橙红）
  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const shrubColor = useMemo(() => new THREE.Color(), []);
  // 散落石块
  const stoneRef = useRef<THREE.InstancedMesh>(null);
  const stoneColor = useMemo(() => new THREE.Color(), []);
  const tmpColor2 = useMemo(() => new THREE.Color(), []);
  // 蘑菇（菌盖 + 菌柄）
  const mushCapRef = useRef<THREE.InstancedMesh>(null);
  const mushStemRef = useRef<THREE.InstancedMesh>(null);
  const mushCapGeom = useMemo(() => new THREE.SphereGeometry(0.5, 8, 6), []);
  const mushStemGeom = useMemo(() => new THREE.CylinderGeometry(0.04, 0.06, 0.2, 6), []);
  // 枯枝（细圆柱横卧）
  const branchRef = useRef<THREE.InstancedMesh>(null);
  const branchGeom = useMemo(() => new THREE.CylinderGeometry(0.02, 0.03, 1, 5), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const FERN_GREENS = ["#3E7A3A", "#4E8A4A", "#356B34", "#5A9A50"];
  const SHRUB_COLORS = ["#4E7A34", "#5B8A3C", "#6B6A2E", "#8A5A2E", "#A8682E", "#7A4A2A"]; // 绿 + 秋色
  const STONE_GREYS = ["#7A7D74", "#8A8C84", "#6E7169", "#84867E"];

  const ferns = useMemo(() => {
    const rng = mulberry32(202401);
    const items: Item[] = [];
    let guard = 0;
    while (items.length < 70 && guard < 40000) {
      guard++;
      const x = -2.45 + rng() * 4.9;
      const z = -1.6 + rng() * 3.2;
      if (forestAvoid(x, z) || (!fernZone(x, z) && !meadowZone(x, z))) continue;
      items.push({ x, z, yaw: rng() * Math.PI * 2, s: 0.5 + rng() * 0.5, ci: Math.floor(rng() * FERN_GREENS.length) });
    }
    return items;
  }, []);

  const shrubs = useMemo(() => {
    const rng = mulberry32(202402);
    const items: Item[] = [];
    let guard = 0;
    while (items.length < 42 && guard < 40000) {
      guard++;
      const x = -2.4 + rng() * 4.8;
      const z = -1.55 + rng() * 3.1;
      if (forestAvoid(x, z)) continue;
      // 灌木分布在树周边 + 中部林间草地（疏密变化）
      const nearTree = fernZone(x, z) || meadowZone(x, z) || rng() < 0.12;
      if (!nearTree) continue;
      items.push({ x, z, yaw: rng() * Math.PI * 2, s: 0.18 + rng() * 0.2, ci: Math.floor(rng() * SHRUB_COLORS.length) });
    }
    return items;
  }, []);

  const stones = useMemo(() => {
    const rng = mulberry32(202403);
    const items: Item[] = [];
    let guard = 0;
    while (items.length < 30 && guard < 30000) {
      guard++;
      const x = -2.45 + rng() * 4.9;
      const z = -1.6 + rng() * 3.2;
      if (forestAvoid(x, z)) continue;
      items.push({ x, z, yaw: rng() * Math.PI * 2, s: 0.06 + rng() * 0.12, ci: Math.floor(rng() * STONE_GREYS.length) });
    }
    return items;
  }, []);

  // 蘑菇（树根/潮湿处点缀）
  const mushrooms = useMemo(() => {
    const rng = mulberry32(202404);
    const items: Item[] = [];
    let guard = 0;
    while (items.length < 14 && guard < 20000) {
      guard++;
      const x = -2.4 + rng() * 4.8;
      const z = -1.55 + rng() * 3.1;
      if (forestAvoid(x, z) || !fernZone(x, z)) continue;
      items.push({ x, z, yaw: rng() * Math.PI * 2, s: 0.06 + rng() * 0.06, ci: Math.floor(rng() * 3) });
    }
    return items;
  }, []);

  // 枯枝（横卧草丛）
  const branches = useMemo(() => {
    const rng = mulberry32(202405);
    const items: Item[] = [];
    let guard = 0;
    while (items.length < 12 && guard < 20000) {
      guard++;
      const x = -2.4 + rng() * 4.8;
      const z = -1.55 + rng() * 3.1;
      if (forestAvoid(x, z) || !fernZone(x, z)) continue;
      items.push({ x, z, yaw: rng() * Math.PI * 2, s: 0.2 + rng() * 0.2, ci: 0 });
    }
    return items;
  }, []);

  useLayoutEffect(() => {
    const f = fernRef.current;
    if (f) {
      const c = new THREE.Color();
      ferns.forEach((it, i) => {
        dummy.position.set(it.x, terrainHeight(it.x, it.z) + 0.02, it.z);
        dummy.rotation.set(0.1 + Math.random() * 0.25, it.yaw, 0.1 + Math.random() * 0.25);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix();
        f.setMatrixAt(i, dummy.matrix);
        c.set(FERN_GREENS[it.ci]);
        f.setColorAt(i, c);
      });
      f.count = ferns.length;
      f.instanceMatrix.needsUpdate = true;
      if (f.instanceColor) f.instanceColor.needsUpdate = true;
    }

    const s = shrubRef.current;
    if (s) {
      shrubs.forEach((it, i) => {
        dummy.position.set(it.x, terrainHeight(it.x, it.z) + it.s * 0.35, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix();
        s.setMatrixAt(i, dummy.matrix);
        shrubColor.set(SHRUB_COLORS[it.ci]);
        s.setColorAt(i, shrubColor);
      });
      s.count = shrubs.length;
      s.instanceMatrix.needsUpdate = true;
      if (s.instanceColor) s.instanceColor.needsUpdate = true;
    }

    const st = stoneRef.current;
    if (st) {
      stones.forEach((it, i) => {
        dummy.position.set(it.x, terrainHeight(it.x, it.z) + it.s * 0.3, it.z);
        dummy.rotation.set(rng01(i) * Math.PI, rng01(i + 7) * Math.PI, 0);
        dummy.scale.set(it.s, it.s * 0.6, it.s);
        dummy.updateMatrix();
        st.setMatrixAt(i, dummy.matrix);
        stoneColor.set(STONE_GREYS[it.ci]);
        st.setColorAt(i, stoneColor);
      });
      st.count = stones.length;
      st.instanceMatrix.needsUpdate = true;
      if (st.instanceColor) st.instanceColor.needsUpdate = true;
    }

    const mc = mushCapRef.current;
    const ms = mushStemRef.current;
    if (mc && ms) {
      const caps = ["#C0603C", "#B85030", "#D0804C"];
      mushrooms.forEach((it, i) => {
        const gy = terrainHeight(it.x, it.z);
        // 菌柄
        dummy.position.set(it.x, gy + it.s * 0.5, it.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, it.s, 1);
        dummy.updateMatrix();
        ms.setMatrixAt(i, dummy.matrix);
        // 菌盖（半球）
        dummy.position.set(it.x, gy + it.s, it.z);
        dummy.scale.set(it.s * 1.4, it.s * 0.9, it.s * 1.4);
        dummy.updateMatrix();
        mc.setMatrixAt(i, dummy.matrix);
        tmpColor2.set(caps[it.ci]);
        mc.setColorAt(i, tmpColor2);
      });
      mc.count = mushrooms.length;
      ms.count = mushrooms.length;
      mc.instanceMatrix.needsUpdate = true;
      ms.instanceMatrix.needsUpdate = true;
      if (mc.instanceColor) mc.instanceColor.needsUpdate = true;
    }

    const br = branchRef.current;
    if (br) {
      branches.forEach((it, i) => {
        dummy.position.set(it.x, terrainHeight(it.x, it.z) + 0.02, it.z);
        dummy.rotation.set(0, it.yaw, Math.PI * 0.4 + rng01(i) * 0.2);
        dummy.scale.set(1, it.s, 1);
        dummy.updateMatrix();
        br.setMatrixAt(i, dummy.matrix);
      });
      br.count = branches.length;
      br.instanceMatrix.needsUpdate = true;
    }
  }, [ferns, shrubs, stones, mushrooms, branches, dummy, shrubColor, stoneColor]);

  return (
    <group>
      <instancedMesh ref={fernRef} args={[fernGeom, undefined, 70]} frustumCulled={false}>
        <meshStandardMaterial color="#4E8A4A" side={THREE.DoubleSide} roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={shrubRef} args={[undefined, undefined, 42]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#5B8A3C" flatShading roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={stoneRef} args={[undefined, undefined, 30]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#7A7D74" flatShading roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={mushStemRef} args={[mushStemGeom, undefined, 14]} frustumCulled={false}>
        <meshStandardMaterial color="#E8DCC0" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={mushCapRef} args={[mushCapGeom, undefined, 14]} frustumCulled={false}>
        <meshStandardMaterial color="#C0603C" flatShading roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={branchRef} args={[branchGeom, undefined, 12]} frustumCulled={false}>
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </instancedMesh>
    </group>
  );
}

function rng01(n: number): number {
  return (Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1;
}
