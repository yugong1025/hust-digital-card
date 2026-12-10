"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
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

// 细针状观赏草叶片：极细、微弯、顶部收尖（宽高比约 1:36）
function createThinBladeGeometry(): THREE.BufferGeometry {
  const h = 1;
  const w = 0.028;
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
  // 二维码花田（右下角方形平台，无草，白花在深色底板上清晰）
  if (x > 0 && x < 2.0 && z > -0.4 && z < 1.6) return true;
  return false;
}

// 植被高度分区：返回该位置允许的最高草叶层级（0 短 / 1 中 / 2 高）
function maxTierAt(x: number, z: number): number {
  // B区：校史馆 / 亭子前方（紧邻的视线走廊）→ 只短草
  const museumFront = Math.hypot((x - 0.5) / 1.5, (z + 0.8) / 0.55);
  if (museumFront < 1) return 0;
  const pavilionFront = Math.hypot((x + 1.9) / 1.3, (z + 0.8) / 0.6);
  if (pavilionFront < 1) return 0;

  // A区前景 / C区池塘岸边 → 短中层（无高草）
  if (z > 0.45) return 1;
  const pondShore = Math.hypot((x + 1.2) / 1.5, (z - 0.4) / 1.0);
  if (pondShore < 1) return 1;

  // 中景 / D区边缘 → 允许高层
  return 2;
}

// 按层级取高度（短/中/高，各自带随机范围）
function tierHeight(tier: number, rng: () => number): number {
  if (tier === 0) return 0.04 + rng() * 0.02; // 短 0.04-0.06
  if (tier === 1) return 0.07 + rng() * 0.03; // 中 0.07-0.10
  return 0.11 + rng() * 0.04; // 高 0.11-0.15
}

const BLADE_GREENS = ["#5A8A3C", "#6B9A4A", "#4E7A34", "#7FA04F", "#8A9A3C", "#A8983A"];

// 细针状观赏草参数（加长：普通 1.4-1.6H / 较长 1.6-1.9H / 突出 1.9-2.1H）
const THIN_HEIGHTS = [0.115, 0.14, 0.16]; // 普通 / 较长 / 突出
const THIN_RATIO = [0.2, 0.55, 0.25]; // 普通 12000 / 较长 33000 / 突出 15000
const THIN_GREENS = ["#6B9A4A", "#7FA04F", "#8A9A3C", "#A8983A", "#B8A03C"];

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

// 高度比例：短 40% / 中 45% / 高 15%
const HEIGHT_RATIO = [0.4, 0.45, 0.15];

// 高密度簇状生成（目标数量，短/中/高比例，受区域高度上限约束）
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
    const maxTier = maxTierAt(cx, cz);

    for (let b = 0; b < n; b++) {
      const dx = (rng() - 0.5) * spread * 2;
      const dz = (rng() - 0.5) * spread * 2;
      const dist = Math.hypot(dx, dz) || 0.001;
      const r = rng();
      const tier = Math.min(
        r < HEIGHT_RATIO[0] ? 0 : r < HEIGHT_RATIO[0] + HEIGHT_RATIO[1] ? 1 : 2,
        maxTier,
      );
      const h = tierHeight(tier, rng);
      const lean = tier === 2 ? 0.4 + rng() * 0.15 : 0.22 + rng() * 0.2;
      blades.push({
        x: cx + dx,
        z: cz + dz,
        yaw: rng() * Math.PI * 2,
        leanX: (dx / dist) * lean,
        leanZ: (dz / dist) * lean,
        s: h,
        colorIdx: Math.floor(rng() * BLADE_GREENS.length),
        tier,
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

// 细针状观赏草生成（独立种子/参数，目标数量）
function generateThinBlades(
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
    const n = 40 + Math.floor(rng() * 10); // 40-49 片/簇（有体积的草簇，60000/45≈1330 簇）
    const spread = 0.05 + rng() * 0.03;
    const maxTier = maxTierAt(cx, cz);
    for (let b = 0; b < n; b++) {
      const dx = (rng() - 0.5) * spread * 2;
      const dz = (rng() - 0.5) * spread * 2;
      const dist = Math.hypot(dx, dz) || 0.001;
      const r = rng();
      const tier = Math.min(
        r < THIN_RATIO[0] ? 0 : r < THIN_RATIO[0] + THIN_RATIO[1] ? 1 : 2,
        maxTier,
      );
      const h = THIN_HEIGHTS[tier] * (0.85 + rng() * 0.3);
      const lean = tier === 2 ? 0.45 + rng() * 0.15 : 0.24 + rng() * 0.2;
      blades.push({
        x: cx + dx,
        z: cz + dz,
        yaw: rng() * Math.PI * 2,
        leanX: (dx / dist) * lean,
        leanZ: (dz / dist) * lean,
        s: h,
        colorIdx: Math.floor(rng() * THIN_GREENS.length),
        tier,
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
      <meshStandardMaterial color="#7FA04F" side={THREE.DoubleSide} roughness={0.85} />
    </instancedMesh>
  );
}

// 白花（二维码矩阵决定位置）
function Flowers({ grid }: { grid: QrGrid | null }) {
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
  const MAX = 64 * 64;

  const positions = useMemo(() => {
    if (!grid || grid.length === 0) return [] as [number, number, boolean][];
    const n = grid.length;
    const cell = QR_REGION.size / n;
    const isFinder = (r: number, c: number) => {
      const inBlock = (r0: number, c0: number) => r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7;
      return inBlock(0, 0) || inBlock(0, n - 7) || inBlock(n - 7, 0);
    };
    const pts: [number, number, boolean][] = [];
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (grid[r][col] === 1) {
          pts.push([
            QR_REGION.cx - QR_REGION.size / 2 + col * cell + cell / 2,
            QR_REGION.cz - QR_REGION.size / 2 + r * cell + cell / 2,
            isFinder(r, col),
          ]);
        }
      }
    }
    return pts;
  }, [grid]);

  useLayoutEffect(() => {
    const p = petalRef.current;
    const c = centerRef.current;
    if (!p || !c) return;
    positions.forEach(([x, z, finder], i) => {
      dummy.position.set(x, terrainHeight(x, z) + 0.02, z);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      const base = 0.42 + Math.random() * 0.2;
      dummy.scale.setScalar(finder ? base * 1.2 : base); // 定位角加密/放大强调
      dummy.updateMatrix();
      p.setMatrixAt(i, dummy.matrix);
      c.setMatrixAt(i, dummy.matrix);
    });
    p.count = positions.length;
    c.count = positions.length;
    p.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
  }, [positions, dummy]);

  return (
    <group>
      {/* 深绿色草坪衬底（白花在其上清晰，非黑是深绿） */}
      {grid && grid.length > 0 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[QR_REGION.cx, 0.045, QR_REGION.cz]} receiveShadow>
          <planeGeometry args={[QR_REGION.size, QR_REGION.size]} />
          <meshStandardMaterial color="#245224" roughness={0.9} />
        </mesh>
      )}
      <instancedMesh ref={petalRef} args={[petalGeom, undefined, MAX]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.6} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={centerRef} args={[centerGeom, undefined, MAX]} frustumCulled={false}>
        <meshStandardMaterial color="#F2C14E" roughness={0.5} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  );
}

export function Vegetation({ flowerGrid }: { flowerGrid: QrGrid | null }) {
  // 原草叶（32000 根）+ 细针状观赏草（30000 根），固定种子
  const blades = useMemo(() => {
    const b = generateBlades(42, GROUND_REGION, 32000);
    if (typeof window !== "undefined") {
      const short = b.filter((x) => x.tier === 0).length;
      const mid = b.filter((x) => x.tier === 1).length;
      const tall = b.filter((x) => x.tier === 2).length;
      console.log(`[草坪] 原草叶 ${b.length} | 短 ${short} / 中 ${mid} / 高 ${tall}`);
    }
    return b;
  }, []);

  const thinBlades = useMemo(() => {
    const t = generateThinBlades(12345, GROUND_REGION, 60000);
    if (typeof window !== "undefined") {
      const low = t.filter((x) => x.tier === 0).length;
      const mid = t.filter((x) => x.tier === 1).length;
      const high = t.filter((x) => x.tier === 2).length;
      console.log(`[草坪] 细针草 ${t.length} | 低 ${low} / 中 ${mid} / 高 ${high}`);
    }
    return t;
  }, []);

  return (
    <group>
      <BladeLayer blades={blades} />
      <ThinBladeLayer blades={thinBlades} />
      <Flowers grid={flowerGrid} />
    </group>
  );
}