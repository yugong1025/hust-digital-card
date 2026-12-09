"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { terrainHeight, inPond } from "./terrain";

export type QrGrid = (0 | 1)[][];

// 二维码花田（右下角）
const QR_REGION = { cx: 1.3, cz: 0.85, size: 1.1 };

// 样板区域：右侧前景空旷草坪
const SAMPLE_REGION = { x0: 0.7, x1: 2.3, z0: 0.2, z1: 1.6 };

// 固定随机种子（刷新布局不变）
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

// 叶片几何：根部窄 → 中部展开 → 顶部收尖，微弯
function createBladeGeometry(): THREE.BufferGeometry {
  const h = 1;
  const w = 0.3;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(-0.5 * w, 0.32 * h, -w, 0.58 * h);
  s.quadraticCurveTo(-0.5 * w, 0.86 * h, 0, h);
  s.quadraticCurveTo(0.5 * w, 0.86 * h, w, 0.58 * h);
  s.quadraticCurveTo(0.5 * w, 0.32 * h, 0, 0);
  return new THREE.ShapeGeometry(s, 8);
}

// 避让区（池塘、校史馆、亭子）
function avoid(x: number, z: number): boolean {
  if (inPond(x, z)) return true;
  if (x > -0.7 && x < 1.7 && z > -1.6 && z < -0.95) return true; // 校史馆
  if (Math.hypot(x + 1.9, z + 1.15) < 1.05) return true; // 亭子
  return false;
}

const BLADE_GREENS = ["#4E7A34", "#5A8A3C", "#6B9A4A", "#7FA04F", "#8A9A3C"];

type Blade = {
  x: number;
  z: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  s: number;
  tall: boolean;
  colorIdx: number;
};

// 簇状生成草叶（固定种子）
function generateBlades(
  seed: number,
  region: { x0: number; x1: number; z0: number; z1: number },
  clusters: number,
  perCluster: number,
  tallRatio: number,
): Blade[] {
  const rng = mulberry32(seed);
  const blades: Blade[] = [];
  for (let c = 0; c < clusters; c++) {
    const cx = region.x0 + rng() * (region.x1 - region.x0);
    const cz = region.z0 + rng() * (region.z1 - region.z0);
    for (let m = 0; m < perCluster; m++) {
      const x = cx + (rng() - 0.5) * 0.6;
      const z = cz + (rng() - 0.5) * 0.6;
      if (x < region.x0 || x > region.x1 || z < region.z0 || z > region.z1) continue;
      if (avoid(x, z)) continue;
      const tall = rng() < tallRatio;
      const n = tall ? 4 + Math.floor(rng() * 3) : 5 + Math.floor(rng() * 5);
      const spread = tall ? 0.03 : 0.02;
      const h = tall ? 0.11 + rng() * 0.03 : 0.06 + rng() * 0.03;
      const lean = tall ? 0.5 : 0.26;
      for (let b = 0; b < n; b++) {
        blades.push({
          x: x + (rng() - 0.5) * spread * 2,
          z: z + (rng() - 0.5) * spread * 2,
          yaw: rng() * Math.PI * 2,
          leanX: (rng() - 0.5) * lean,
          leanZ: (rng() - 0.5) * lean,
          s: h * (0.8 + rng() * 0.4),
          tall,
          colorIdx: Math.floor(rng() * BLADE_GREENS.length),
        });
      }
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
      <meshStandardMaterial color="#5A8A3C" side={THREE.DoubleSide} roughness={0.85} />
    </instancedMesh>
  );
}

// 白花（二维码矩阵决定位置）
function Flowers({ grid }: { grid: QrGrid | null }) {
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const centerRef = useRef<THREE.InstancedMesh>(null);
  const petalGeom = useMemo(
    () => {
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
    },
    [],
  );
  const centerGeom = useMemo(() => {
    const g = new THREE.CircleGeometry(0.015, 12);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const MAX = 33 * 33;

  const positions = useMemo(() => {
    if (!grid || grid.length === 0) return [] as [number, number][];
    const n = grid.length;
    const cell = QR_REGION.size / n;
    const pts: [number, number][] = [];
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (grid[r][col] === 1) {
          pts.push([
            QR_REGION.cx - QR_REGION.size / 2 + col * cell + cell / 2,
            QR_REGION.cz - QR_REGION.size / 2 + r * cell + cell / 2,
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
    positions.forEach(([x, z], i) => {
      dummy.position.set(x, terrainHeight(x, z) + 0.02, z);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.setScalar(0.7 + Math.random() * 0.5);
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
  // 样板区域：簇状草叶（中层 + 高层）
  const { medium, tall } = useMemo(() => {
    const all = generateBlades(42, SAMPLE_REGION, 22, 4, 0.2);
    return { medium: all.filter((b) => !b.tall), tall: all.filter((b) => b.tall) };
  }, []);

  return (
    <group>
      <BladeLayer blades={medium} />
      <BladeLayer blades={tall} />
      <Flowers grid={flowerGrid} />
    </group>
  );
}