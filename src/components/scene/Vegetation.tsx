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

// 避让区（池塘、校史馆、亭子、二维码花田）
function avoid(x: number, z: number): boolean {
  if (inPond(x, z)) return true;
  if (x > -0.7 && x < 1.7 && z > -1.6 && z < -0.95) return true;
  if (Math.hypot(x + 1.9, z + 1.15) < 1.05) return true;
  // 二维码花田（右下角方形平台，无草，白花在深色底板上清晰）
  if (x > 0 && x < 2.0 && z > -0.4 && z < 1.6) return true;
  return false;
}

// 统一草坪（加高到 0.10-0.14，与二维码平台白花视觉高度接近，不分档）
function tierHeight(_tier: number, rng: () => number): number {
  return 0.10 + rng() * 0.04;
}

const BLADE_GREENS = ["#5A8A3C", "#6B9A4A", "#4E7A34", "#7FA04F", "#8A9A3C", "#A8983A"];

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
  // 统一短草坪（加密到 50000 根，替代原来的 32000 短草 + 60000 细针草）
  const blades = useMemo(() => generateBlades(42, GROUND_REGION, 50000), []);

  return (
    <group>
      <BladeLayer blades={blades} />
      <Flowers grid={flowerGrid} />
    </group>
  );
}