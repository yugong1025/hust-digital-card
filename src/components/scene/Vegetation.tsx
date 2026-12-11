"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { terrainHeight, inPond } from "./terrain";

export type QrGrid = (0 | 1)[][];

// 二维码花田（右下角）
const QR_REGION = { cx: 1.0, cz: 0.6, size: 2.0 };

// 全场景草地区（整个底板）
const GROUND_REGION = { x0: -2.5, x1: 2.5, z0: -1.7, z1: 1.7 };

// 固定随机种子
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

// 细长弯曲叶片（根部窄、微弯、顶部收尖），宽高比约 1:10
function createBladeGeometry(): THREE.BufferGeometry {
  const h = 1;
  const w = 0.1;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-w * 0.3, 0.25 * h, -w * 0.7, 0.55 * h);
  s.quadraticCurveTo(-w * 0.35, 0.85 * h, 0, h);
  s.quadraticCurveTo(w * 0.35, 0.85 * h, w * 0.7, 0.55 * h);
  s.quadraticCurveTo(w * 0.3, 0.25 * h, 0, 0);
  return new THREE.ShapeGeometry(s, 6);
}

// 细针状野草叶片：极细、微弯、顶部收尖（第二层高草）
function createThinBladeGeometry(): THREE.BufferGeometry {
  const h = 1;
  const w = 0.03;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-w * 0.3, 0.28 * h, -w * 0.75, 0.55 * h);
  s.quadraticCurveTo(-w * 0.4, 0.85 * h, 0, h);
  s.quadraticCurveTo(w * 0.4, 0.85 * h, w * 0.75, 0.55 * h);
  s.quadraticCurveTo(w * 0.3, 0.28 * h, 0, 0);
  return new THREE.ShapeGeometry(s, 6);
}

// 避让区（池塘、校史馆、亭子、二维码花田）
function avoid(x: number, z: number): boolean {
  if (inPond(x, z)) return true;
  if (x > -0.7 && x < 1.7 && z > -1.6 && z < -0.95) return true;
  if (Math.hypot(x + 1.9, z + 1.15) < 1.05) return true;
  // 二维码花田（普通草避让，白花/深绿模块独立生成，避免遮挡码）
  if (x > 0 && x < 2.0 && z > -0.4 && z < 1.6) return true;
  return false;
}

// 基础草坪（加高 20-30%，0.13-0.18）
function tierHeight(_tier: number, rng: () => number): number {
  return 0.13 + rng() * 0.05;
}

const BLADE_GREENS = ["#5A8A3C", "#6B9A4A", "#4E7A34", "#7FA04F", "#8A9A3C", "#A8983A"];
const THIN_GREENS = ["#5E7A34", "#6B8A3C", "#54682E", "#7A8A3A", "#8A9A3C"];

// 细针草密度遮罩：局部高草区（池塘边、土坡、树根、亭子外围）
function thinDensity(x: number, z: number): boolean {
  // 池塘岸边（环形高草带）
  const shore = Math.hypot((x + 1.2) / 1.5, (z - 0.4) / 1.0);
  if (shore > 0.6 && shore < 1.25) return true;
  // 亭子外围（不遮挡内部）
  const pav = Math.hypot((x + 1.9) / 1.7, (z + 1.15) / 1.2);
  if (pav > 0.55 && pav < 1.1) return true;
  // 树根周边
  const trees: [number, number][] = [
    [-2.35, 0.2], [-2.2, -0.5], [-1.3, -1.75],
    [2.05, 0.3], [1.98, -0.35], [2.2, -1.5],
    [-2.42, -1.5], [2.42, -1.58], [-2.4, 1.3], [2.42, 1.3],
  ];
  for (const [tx, tz] of trees) {
    if (Math.hypot(x - tx, z - tz) < 0.55) return true;
  }
  return false;
}

type Blade = {
  x: number;
  z: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  s: number;
  colorIdx: number;
  tier: number;
};

// 高密度簇状生成（统一短草坪）
function generateBlades(
  seed: number,
  region: { x0: number; x1: number; z0: number; z1: number },
  targetBlades: number,
): Blade[] {
  const rng = mulberry32(seed);
  const blades: Blade[] = [];
  let guard = 0;

  while (blades.length < targetBlades && guard < 200000) {
    guard++;
    const cx = region.x0 + rng() * (region.x1 - region.x0);
    const cz = region.z0 + rng() * (region.z1 - region.z0);
    if (avoid(cx, cz)) continue;

    const n = 32 + Math.floor(rng() * 12); // 32-43 片
    const spread = 0.06 + rng() * 0.04; // 簇根部半径（交叠邻居）

    for (let b = 0; b < n; b++) {
      const dx = (rng() - 0.5) * spread * 2;
      const dz = (rng() - 0.5) * spread * 2;
      const dist = Math.hypot(dx, dz) || 0.001;
      const h = tierHeight(0, rng);
      const lean = 0.32 + rng() * 0.2; // 更柔和弯曲（0.32-0.52）
      blades.push({
        x: cx + dx,
        z: cz + dz,
        yaw: rng() * Math.PI * 2,
        leanX: (dx / dist) * lean,
        leanZ: (dz / dist) * lean,
        s: h,
        colorIdx: Math.floor(rng() * BLADE_GREENS.length),
        tier: 0,
      });
    }
  }
  return blades;
}

function BladeLayer({ blades }: { blades: Blade[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => createBladeGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    blades.forEach((b, i) => {
      dummy.position.set(b.x, terrainHeight(b.x, b.z), b.z);
      dummy.rotation.set(b.leanX, b.yaw, b.leanZ);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(BLADE_GREENS[b.colorIdx]);
      m.setColorAt(i, color);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [blades, dummy, color]);

  return (
    <instancedMesh ref={ref} args={[geom, undefined, blades.length]} frustumCulled={false}>
      <meshStandardMaterial color="#6B9A4A" side={THREE.DoubleSide} roughness={0.85} />
    </instancedMesh>
  );
}

// 细针状野草生成（第二层，局部高草区，密度遮罩）
function generateThinBlades(
  seed: number,
  region: { x0: number; x1: number; z0: number; z1: number },
  targetBlades: number,
): Blade[] {
  const rng = mulberry32(seed);
  const blades: Blade[] = [];
  let guard = 0;
  while (blades.length < targetBlades && guard < 400000) {
    guard++;
    const cx = region.x0 + rng() * (region.x1 - region.x0);
    const cz = region.z0 + rng() * (region.z1 - region.z0);
    if (avoid(cx, cz)) continue;
    if (!thinDensity(cx, cz)) continue; // 只在局部高草区
    const n = 30 + Math.floor(rng() * 12); // 30-41 片/簇
    const spread = 0.05 + rng() * 0.03;
    for (let b = 0; b < n; b++) {
      const dx = (rng() - 0.5) * spread * 2;
      const dz = (rng() - 0.5) * spread * 2;
      const dist = Math.hypot(dx, dz) || 0.001;
      const h = 0.18 + rng() * 0.12; // 1.3-1.7x 基础草
      const lean = 0.3 + rng() * 0.2;
      blades.push({
        x: cx + dx,
        z: cz + dz,
        yaw: rng() * Math.PI * 2,
        leanX: (dx / dist) * lean,
        leanZ: (dz / dist) * lean,
        s: h,
        colorIdx: Math.floor(rng() * THIN_GREENS.length),
        tier: 0,
      });
    }
  }
  return blades;
}

function ThinBladeLayer({ blades }: { blades: Blade[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => createThinBladeGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    blades.forEach((b, i) => {
      dummy.position.set(b.x, terrainHeight(b.x, b.z), b.z);
      dummy.rotation.set(b.leanX, b.yaw, b.leanZ);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(THIN_GREENS[b.colorIdx % THIN_GREENS.length]);
      m.setColorAt(i, color);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [blades, dummy, color]);

  return (
    <instancedMesh ref={ref} args={[geom, undefined, blades.length]} frustumCulled={false}>
      <meshStandardMaterial color="#6B8A3C" side={THREE.DoubleSide} roughness={0.85} />
    </instancedMesh>
  );
}

// 白花簇（二维码矩阵决定位置：每个深色模块一簇 3-5 朵小花，定位角更密）
function Flowers({ grid }: { grid: QrGrid | null }) {
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const centerRef = useRef<THREE.InstancedMesh>(null);
  const stemRef = useRef<THREE.InstancedMesh>(null);
  const petalGeom = useMemo(() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cx = Math.cos(a) * 0.03;
      const cy = Math.sin(a) * 0.03;
      shape.moveTo(cx + 0.027, cy);
      shape.absarc(cx, cy, 0.027, 0, Math.PI * 2, false);
    }
    const g = new THREE.ShapeGeometry(shape, 16);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const centerGeom = useMemo(() => {
    const g = new THREE.CircleGeometry(0.015, 12);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const stemGeom = useMemo(() => new THREE.CylinderGeometry(0.004, 0.006, 1, 4), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const MAX = 8192;

  const positions = useMemo(() => {
    if (!grid || grid.length === 0) return [] as [number, number, boolean][];
    const n = grid.length;
    const cell = QR_REGION.size / n;
    const rng = mulberry32(777); // 固定种子，花簇位置稳定
    const isFinder = (r: number, c: number) => {
      const inBlock = (r0: number, c0: number) => r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7;
      return inBlock(0, 0) || inBlock(0, n - 7) || inBlock(n - 7, 0);
    };
    const pts: [number, number, boolean][] = [];
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (grid[r][col] === 0) { // 浅色模块 → 白花（亮区）
          const cx = QR_REGION.cx - QR_REGION.size / 2 + col * cell + cell / 2;
          const cz = QR_REGION.cz - QR_REGION.size / 2 + r * cell + cell / 2;
          const finder = isFinder(r, col);
          const count = finder ? 8 : 6; // 花簇更密，填满格子成白色
          for (let k = 0; k < count; k++) {
            const jx = (rng() - 0.5) * cell * 0.75;
            const jz = (rng() - 0.5) * cell * 0.75;
            pts.push([cx + jx, cz + jz, finder]);
          }
        }
      }
    }
    return pts;
  }, [grid]);

  useLayoutEffect(() => {
    const p = petalRef.current;
    const c = centerRef.current;
    const st = stemRef.current;
    if (!p || !c || !st) return;
    const rng = mulberry32(999);
    positions.forEach(([x, z, finder], i) => {
      const gy = terrainHeight(x, z);
      dummy.position.set(x, gy + 0.38, z); // 花冠高于草地最高点(0.30)
      dummy.rotation.y = rng() * Math.PI * 2;
      const s = (finder ? 0.44 : 0.38) + rng() * 0.06; // 花更大，填满格子
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      p.setMatrixAt(i, dummy.matrix);
      c.setMatrixAt(i, dummy.matrix);
      // 花茎（从地面到花冠）
      dummy.position.set(x, gy + 0.19, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.38, 1);
      dummy.updateMatrix();
      st.setMatrixAt(i, dummy.matrix);
    });
    p.count = positions.length;
    c.count = positions.length;
    st.count = positions.length;
    p.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
    st.instanceMatrix.needsUpdate = true;
  }, [positions, dummy]);

  return (
    <group>
      {/* 浅色底板（二维码静区 + 浅色模块背景，提高扫码对比） */}
      {grid && grid.length > 0 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[QR_REGION.cx, 0.01, QR_REGION.cz]} receiveShadow>
          <planeGeometry args={[QR_REGION.size + 0.5, QR_REGION.size + 0.5]} />
          <meshStandardMaterial color="#E8E4D8" roughness={0.9} />
        </mesh>
      )}
      <instancedMesh ref={stemRef} args={[stemGeom, undefined, MAX]} frustumCulled={false}>
        <meshStandardMaterial color="#5A7A34" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={petalRef} args={[petalGeom, undefined, MAX]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={centerRef} args={[centerGeom, undefined, MAX]} frustumCulled={false}>
        <meshStandardMaterial color="#F2C14E" roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

// 草丛中自然散落的小白花（非二维码，点缀）
function ScatteredFlowers() {
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const centerRef = useRef<THREE.InstancedMesh>(null);
  const petalGeom = useMemo(() => {
    const shape = new THREE.Shape();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cx = Math.cos(a) * 0.03;
      const cy = Math.sin(a) * 0.03;
      shape.moveTo(cx + 0.027, cy);
      shape.absarc(cx, cy, 0.027, 0, Math.PI * 2, false);
    }
    const g = new THREE.ShapeGeometry(shape, 16);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const centerGeom = useMemo(() => {
    const g = new THREE.CircleGeometry(0.015, 12);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const COUNT = 160;

  const positions = useMemo(() => {
    const rng = mulberry32(4321);
    const pts: [number, number][] = [];
    let guard = 0;
    while (pts.length < COUNT && guard < 20000) {
      guard++;
      const x = -2.4 + rng() * 4.8;
      const z = -1.6 + rng() * 3.2;
      if (inPond(x, z)) continue;
      if (x > -0.7 && x < 1.7 && z > -1.6 && z < -0.95) continue;
      if (Math.hypot(x + 1.9, z + 1.15) < 1.05) continue;
      if (x > 0 && x < 2.0 && z > -0.4 && z < 1.6) continue; // 避开二维码区域
      pts.push([x, z]);
    }
    return pts;
  }, []);

  const flowerData = useMemo(() => {
    const rng = mulberry32(5678);
    return positions.map(([x, z]) => ({
      x,
      z,
      yaw: rng() * Math.PI * 2,
      scale: 0.16 + rng() * 0.14,
      phase: rng() * Math.PI * 2,
    }));
  }, [positions]);

  useFrame((state) => {
    const p = petalRef.current;
    const c = centerRef.current;
    if (!p || !c) return;
    const t = state.clock.elapsedTime;
    flowerData.forEach((f, i) => {
      const sway = Math.sin(t * 1.3 + f.phase) * 0.06; // 轻微风吹摇曳
      dummy.position.set(f.x, terrainHeight(f.x, f.z) + 0.11, f.z);
      dummy.rotation.set(sway, f.yaw, sway * 0.6);
      dummy.scale.setScalar(f.scale);
      dummy.updateMatrix();
      p.setMatrixAt(i, dummy.matrix);
      c.setMatrixAt(i, dummy.matrix);
    });
    p.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={petalRef} args={[petalGeom, undefined, COUNT]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={centerRef} args={[centerGeom, undefined, COUNT]} frustumCulled={false}>
        <meshStandardMaterial color="#F2C14E" roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

// 深色模块 → 深绿略高草（暗区，与白花形成黑白对比）
function QrDarkGrass({ grid }: { grid: QrGrid | null }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => createBladeGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const MAX = 8192;
  const DARK_GREENS = ["#1A3015", "#20401A", "#14300E"]; // 深绿（提高对比，便于扫码）

  const positions = useMemo(() => {
    if (!grid || grid.length === 0) return [] as [number, number][];
    const n = grid.length;
    const cell = QR_REGION.size / n;
    const rng = mulberry32(555);
    const pts: [number, number][] = [];
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (grid[r][col] === 1) {
          const cx = QR_REGION.cx - QR_REGION.size / 2 + col * cell + cell / 2;
          const cz = QR_REGION.cz - QR_REGION.size / 2 + r * cell + cell / 2;
          for (let k = 0; k < 10; k++) { // 更高密度
            const jx = (rng() - 0.5) * cell * 0.72;
            const jz = (rng() - 0.5) * cell * 0.72;
            pts.push([cx + jx, cz + jz]);
          }
        }
      }
    }
    return pts;
  }, [grid]);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const rng = mulberry32(666);
    positions.forEach(([x, z], i) => {
      dummy.position.set(x, terrainHeight(x, z), z);
      dummy.rotation.set(0.18 + rng() * 0.2, rng() * Math.PI * 2, 0.18 + rng() * 0.2);
      dummy.scale.setScalar(0.32 + rng() * 0.06); // 深色模块高草，略低于花冠(0.38)
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      color.set(DARK_GREENS[i % DARK_GREENS.length]);
      m.setColorAt(i, color);
    });
    m.count = positions.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [positions, dummy, color]);

  return (
    <instancedMesh ref={ref} args={[geom, undefined, MAX]} frustumCulled={false}>
      <meshStandardMaterial color="#2E5A24" side={THREE.DoubleSide} roughness={0.85} />
    </instancedMesh>
  );
}

export function Vegetation({ flowerGrid }: { flowerGrid: QrGrid | null }) {
  // 第一层：基础草坪 60000 根
  const blades = useMemo(() => generateBlades(42, GROUND_REGION, 60000), []);
  // 第二层：细针状野草 60000 根（局部高草区）
  const thinBlades = useMemo(() => generateThinBlades(12345, GROUND_REGION, 60000), []);

  return (
    <group>
      <BladeLayer blades={blades} />
      <ThinBladeLayer blades={thinBlades} />
      <ScatteredFlowers />
      <QrDarkGrass grid={flowerGrid} />
      <Flowers grid={flowerGrid} />
    </group>
  );
}