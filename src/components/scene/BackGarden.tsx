"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GinkgoTree } from "./GinkgoTree";
import { createGinkgoLeafTexture } from "./leafTexture";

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

// 背面花园地形（中央展示区平整，四角缓坡树根土丘）
function backElevation(x: number, z: number): number {
  const d = Math.hypot(x, z);
  if (d < 1.6) return 0;
  let h = 0;
  h += 0.12 * Math.max(0, 1 - Math.hypot((x - 1.9) / 1.1, (z - 1.1) / 0.9));
  h += 0.1 * Math.max(0, 1 - Math.hypot((x + 1.9) / 1.1, (z + 1.1) / 0.9));
  h += 0.09 * Math.max(0, 1 - Math.hypot((x + 1.9) / 1.1, (z - 1.1) / 0.9));
  h += 0.11 * Math.max(0, 1 - Math.hypot((x - 1.9) / 1.1, (z + 1.1) / 0.9));
  return h;
}

function createBackTerrain(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(5, 3.4, 40, 28);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = -pos.getY(i);
    pos.setZ(i, backElevation(x, z));
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// 土壤侧壁（三层剖面，底部收窄）
function createBackSoil(thickness = 0.22): THREE.BufferGeometry {
  const x0 = -2.5, x1 = 2.5, z0 = -1.7, z1 = 1.7;
  const by = thickness; // 背面旋转 π，土壤伸向 local +y（世界 -y，远离卡片）
  const cx = 0, cz = 0;
  const taper = 0.86;
  const topsoil = new THREE.Color("#5D4230");
  const main = new THREE.Color("#7A5C43");
  const deep = new THREE.Color("#453224");
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const seg = 32;

  const addWall = (pts: [number, number][]) => {
    const start = positions.length / 3;
    for (const [x, z] of pts) {
      const topY = backElevation(x, z);
      const midY = topY + 0.09;
      positions.push(x, topY, z);
      positions.push(cx + (x - cx) * 0.93, midY, cz + (z - cz) * 0.93);
      positions.push(cx + (x - cx) * taper, by, cz + (z - cz) * taper);
      colors.push(...topsoil.toArray(), ...main.toArray(), ...deep.toArray());
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = start + i * 3;
      const b = start + (i + 1) * 3;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  };

  const e0: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e0.push([x0, z0 + ((z1 - z0) * i) / seg]);
  addWall(e0);
  const e1: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e1.push([x1, z1 - ((z1 - z0) * i) / seg]);
  addWall(e1);
  const e2: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e2.push([x0 + ((x1 - x0) * i) / seg, z0]);
  addWall(e2);
  const e3: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e3.push([x1 - ((x1 - x0) * i) / seg, z1]);
  addWall(e3);

  const b = positions.length / 3;
  const bx0 = cx + (x0 - cx) * taper, bx1 = cx + (x1 - cx) * taper;
  const bz0 = cz + (z0 - cz) * taper, bz1 = cz + (z1 - cz) * taper;
  positions.push(bx0, by, bz0, bx1, by, bz0, bx1, by, bz1, bx0, by, bz1);
  colors.push(...deep.toArray(), ...deep.toArray(), ...deep.toArray(), ...deep.toArray());
  indices.push(b, b + 2, b + 1, b, b + 3, b + 2);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// 草叶几何
function createBladeGeometry(): THREE.BufferGeometry {
  const h = 1, w = 0.09;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-w * 0.3, 0.25 * h, -w * 0.7, 0.55 * h);
  s.quadraticCurveTo(-w * 0.35, 0.85 * h, 0, h);
  s.quadraticCurveTo(w * 0.35, 0.85 * h, w * 0.7, 0.55 * h);
  s.quadraticCurveTo(w * 0.3, 0.25 * h, 0, 0);
  return new THREE.ShapeGeometry(s, 5);
}

// 白色野花（花瓣 + 花心）
function createPetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    shape.moveTo(Math.cos(a) * 0.03 + 0.025, Math.sin(a) * 0.03);
    shape.absarc(Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0.025, 0, Math.PI * 2, false);
  }
  const g = new THREE.ShapeGeometry(shape, 12);
  g.rotateX(-Math.PI / 2);
  return g;
}

const GINKGO_COLORS = ["#E8B52A", "#D9A020", "#C98B1F", "#F2C84B"];
const GREENS = ["#5A8A3C", "#6B9A4A", "#4E7A34", "#7FA04F"];

// 背面山脉剪影（与正面山峰呼应，供湖面倒影）
function backMountainHeight(x: number): number {
  let h = 0;
  const peaks = [
    { x: -1.5, h: 0.85, w: 0.9 },
    { x: -0.3, h: 1.4, w: 1.0 },
    { x: 1.0, h: 1.0, w: 0.85 },
    { x: 2.1, h: 0.7, w: 0.75 },
  ];
  for (const p of peaks) {
    const d = (x - p.x) / p.w;
    h += p.h * Math.exp(-d * d);
  }
  return Math.max(0, h - 0.03);
}

function createBackMountain(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(6.5, 1.6, 44, 12);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = -pos.getY(i);
    pos.setZ(i, backMountainHeight(x) * (1 - z / 1.6) * 0.7);
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

export function BackGarden() {
  const terrain = useMemo(() => createBackTerrain(), []);
  const soil = useMemo(() => createBackSoil(), []);
  const mountain = useMemo(() => createBackMountain(), []);
  const leafTexture = useMemo(() => createGinkgoLeafTexture("#E8B52A"), []);

  const grassRef = useRef<THREE.InstancedMesh>(null);
  const shrubRef = useRef<THREE.InstancedMesh>(null);
  const flowerRef = useRef<THREE.InstancedMesh>(null);
  const flowerCenterRef = useRef<THREE.InstancedMesh>(null);
  const slabRef = useRef<THREE.InstancedMesh>(null);
  const stoneRef = useRef<THREE.InstancedMesh>(null);
  const bladeGeom = useMemo(() => createBladeGeometry(), []);
  const petalGeom = useMemo(() => createPetalGeometry(), []);
  const centerGeom = useMemo(() => {
    const g = new THREE.CircleGeometry(0.013, 10);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  // 草地（避开中央石板区 r<1.4）
  const grass = useMemo(() => {
    const rng = mulberry32(30101);
    const items: { x: number; z: number; yaw: number; h: number; ci: number }[] = [];
    let guard = 0;
    while (items.length < 12000 && guard < 100000) {
      guard++;
      const x = -2.4 + rng() * 4.8;
      const z = -1.6 + rng() * 3.2;
      const d = Math.hypot(x, z);
      if (d < 1.4) continue;
      items.push({ x, z, yaw: rng() * Math.PI * 2, h: 0.06 + rng() * 0.06, ci: Math.floor(rng() * GREENS.length) });
    }
    return items;
  }, []);

  // 灌木（边缘）
  const shrubs = useMemo(() => {
    const rng = mulberry32(30102);
    const items: { x: number; z: number; s: number; ci: number }[] = [];
    let guard = 0;
    while (items.length < 18 && guard < 30000) {
      guard++;
      const a = rng() * Math.PI * 2;
      const r = 1.8 + rng() * 0.8;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.68;
      if (Math.abs(x) > 2.4 || Math.abs(z) > 1.6) continue;
      items.push({ x, z, s: 0.16 + rng() * 0.18, ci: Math.floor(rng() * GREENS.length) });
    }
    return items;
  }, []);

  // 白花（簇状，避开中央）
  const flowers = useMemo(() => {
    const rng = mulberry32(30103);
    const items: { x: number; z: number; s: number }[] = [];
    let guard = 0;
    while (items.length < 70 && guard < 40000) {
      guard++;
      const x = -2.35 + rng() * 4.7;
      const z = -1.55 + rng() * 3.1;
      const d = Math.hypot(x, z);
      if (d < 1.5) continue;
      items.push({ x, z, s: 0.16 + rng() * 0.14 });
    }
    return items;
  }, []);

  // 石板环（围绕中央展示台，天然拼接）
  const slabs = useMemo(() => {
    const rng = mulberry32(30104);
    const items: { x: number; z: number; yaw: number; s: number }[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rng() * 0.15;
      const r = 1.45 + rng() * 0.25;
      items.push({ x: Math.cos(a) * r, z: Math.sin(a) * r * 0.8, yaw: rng() * Math.PI, s: 0.3 + rng() * 0.25 });
    }
    return items;
  }, []);

  // 散落石块
  const stones = useMemo(() => {
    const rng = mulberry32(30105);
    const items: { x: number; z: number; s: number; yaw: number }[] = [];
    let guard = 0;
    while (items.length < 16 && guard < 30000) {
      guard++;
      const x = -2.3 + rng() * 4.6;
      const z = -1.5 + rng() * 3.0;
      const d = Math.hypot(x, z);
      if (d < 1.6) continue;
      items.push({ x, z, s: 0.05 + rng() * 0.1, yaw: rng() * Math.PI });
    }
    return items;
  }, []);

  useLayoutEffect(() => {
    const g = grassRef.current;
    if (g) {
      grass.forEach((it, i) => {
        dummy.position.set(it.x, backElevation(it.x, it.z), it.z);
        dummy.rotation.set(0.25, it.yaw, 0.25);
        dummy.scale.setScalar(it.h);
        dummy.updateMatrix();
        g.setMatrixAt(i, dummy.matrix);
        tmpColor.set(GREENS[it.ci]);
        g.setColorAt(i, tmpColor);
      });
      g.count = grass.length;
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
    }
    const s = shrubRef.current;
    if (s) {
      shrubs.forEach((it, i) => {
        dummy.position.set(it.x, backElevation(it.x, it.z) + it.s * 0.35, it.z);
        dummy.rotation.set(0, i * 1.3, 0);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix();
        s.setMatrixAt(i, dummy.matrix);
        tmpColor.set(GREENS[it.ci]);
        s.setColorAt(i, tmpColor);
      });
      s.count = shrubs.length;
      s.instanceMatrix.needsUpdate = true;
      if (s.instanceColor) s.instanceColor.needsUpdate = true;
    }
    const f = flowerRef.current;
    const fc = flowerCenterRef.current;
    if (f && fc) {
      flowers.forEach((it, i) => {
        const gy = backElevation(it.x, it.z);
        dummy.position.set(it.x, gy + 0.14, it.z);
        dummy.rotation.set(0, i * 0.6, 0);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix();
        f.setMatrixAt(i, dummy.matrix);
        fc.setMatrixAt(i, dummy.matrix);
      });
      f.count = flowers.length;
      fc.count = flowers.length;
      f.instanceMatrix.needsUpdate = true;
      fc.instanceMatrix.needsUpdate = true;
    }
    const sl = slabRef.current;
    if (sl) {
      slabs.forEach((it, i) => {
        dummy.position.set(it.x, backElevation(it.x, it.z) + 0.02, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(it.s, 0.05, it.s * 0.8);
        dummy.updateMatrix();
        sl.setMatrixAt(i, dummy.matrix);
      });
      sl.count = slabs.length;
      sl.instanceMatrix.needsUpdate = true;
    }
    const st = stoneRef.current;
    if (st) {
      stones.forEach((it, i) => {
        dummy.position.set(it.x, backElevation(it.x, it.z) + it.s * 0.3, it.z);
        dummy.rotation.set(it.yaw, i, 0);
        dummy.scale.set(it.s, it.s * 0.6, it.s);
        dummy.updateMatrix();
        st.setMatrixAt(i, dummy.matrix);
      });
      st.count = stones.length;
      st.instanceMatrix.needsUpdate = true;
    }
  }, [grass, shrubs, flowers, slabs, stones, dummy, tmpColor]);

  return (
    <group>
      {/* 地形 */}
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial color="#6E8F4A" roughness={0.95} />
      </mesh>
      {/* 土壤剖面 */}
      <mesh geometry={soil} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>

      {/* 背面山脉剪影（远景，湖面倒影来源） */}
      <mesh geometry={mountain} position={[0, 0.02, -1.7]}>
        <meshStandardMaterial color="#4A6B42" flatShading roughness={0.95} />
      </mesh>
      {/* 浅水湖面（映出山脉剪影） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, -0.7]}>
        <planeGeometry args={[5, 1.8]} />
        <meshStandardMaterial color="#3E6E7E" transparent opacity={0.72} roughness={0.15} metalness={0.2} />
      </mesh>

      {/* 银杏树（边缘，前后错落） */}
      <GinkgoTree position={[-2.1, backElevation(-2.1, 1.1), 1.1]} scale={0.75} leafTexture={leafTexture} leafColors={GINKGO_COLORS} />
      <GinkgoTree position={[2.15, backElevation(2.15, -1.2), -1.2]} scale={0.7} leafTexture={leafTexture} leafColors={GINKGO_COLORS} />
      <GinkgoTree position={[-2.2, backElevation(-2.2, -1.2), -1.2]} scale={0.62} leafTexture={leafTexture} leafColors={GINKGO_COLORS} />
      <GinkgoTree position={[2.05, backElevation(2.05, 1.15), 1.15]} scale={0.55} leafTexture={leafTexture} leafColors={GINKGO_COLORS} />
      <GinkgoTree position={[-1.85, backElevation(-1.85, -0.05), -0.05]} scale={0.5} leafTexture={leafTexture} leafColors={GINKGO_COLORS} />
      <GinkgoTree position={[1.9, backElevation(1.9, 0.05), 0.05]} scale={0.48} leafTexture={leafTexture} leafColors={GINKGO_COLORS} />

      {/* 草地 */}
      <instancedMesh ref={grassRef} args={[bladeGeom, undefined, 12000]} frustumCulled={false}>
        <meshStandardMaterial color="#6B9A4A" side={THREE.DoubleSide} roughness={0.85} />
      </instancedMesh>
      {/* 灌木 */}
      <instancedMesh ref={shrubRef} args={[undefined, undefined, 18]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#5B8A3C" flatShading roughness={0.9} />
      </instancedMesh>
      {/* 白花 */}
      <instancedMesh ref={flowerRef} args={[petalGeom, undefined, 70]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flowerCenterRef} args={[centerGeom, undefined, 70]} frustumCulled={false}>
        <meshStandardMaterial color="#F2C14E" roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
      {/* 石板环 */}
      <instancedMesh ref={slabRef} args={[undefined, undefined, 18]} frustumCulled={false} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#9A938A" roughness={0.85} />
      </instancedMesh>
      {/* 散落石块 */}
      <instancedMesh ref={stoneRef} args={[undefined, undefined, 16]} frustumCulled={false}>
        <dodecahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#7A7D74" flatShading roughness={0.9} />
      </instancedMesh>
    </group>
  );
}
