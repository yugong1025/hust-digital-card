"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// 右下角空地区域（草地）
const GRASS_REGION = { x0: 0.6, x1: 2.0, z0: 0.15, z1: 1.6 };
// 二维码花田（正方形，在草地内）
const QR_REGION = { cx: 1.3, cz: 0.85, size: 1.1 };

const GRASS_COUNT = 330000;
const SHELL_LAYERS = 24;

export type QrGrid = (0 | 1)[][];

// 一根草 = 十字交叉的两个薄三角形
function createGrassGeometry(): THREE.BufferGeometry {
  const w = 0.018;
  const h = 0.26;
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.BufferAttribute(
      new Float32Array([-w, 0, 0, w, 0, 0, 0, h, 0, 0, 0, -w, 0, 0, w, 0, h, 0]),
      3,
    ),
  );
  g.computeVertexNormals();
  return g;
}

// 草/绒毛 alpha 贴图（随机草叶笔触）
function createGrassTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 4 + Math.random() * 16;
    const g = 108 + Math.random() * 80;
    const a = 0.25 + Math.random() * 0.6;
    ctx.strokeStyle = `rgba(${34 + Math.random() * 26}, ${g}, ${28 + Math.random() * 26}, ${a})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 6, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 白花花瓣（5 瓣）几何
function createFlowerPetalGeometry(): THREE.BufferGeometry {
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
}

// 花心几何
function createFlowerCenterGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(0.015, 12);
  g.rotateX(-Math.PI / 2);
  return g;
}

// 柔和绒毛层（Shell Texturing）
function FurShell() {
  const texture = useMemo(() => createGrassTexture(), []);
  const w = GRASS_REGION.x1 - GRASS_REGION.x0;
  const d = GRASS_REGION.z1 - GRASS_REGION.z0;
  const cx = (GRASS_REGION.x0 + GRASS_REGION.x1) / 2;
  const cz = (GRASS_REGION.z0 + GRASS_REGION.z1) / 2;
  return (
    <group>
      {Array.from({ length: SHELL_LAYERS }).map((_, i) => {
        const y = 0.012 + (i / (SHELL_LAYERS - 1)) * 0.24;
        return (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[cx, y, cz]}>
            <planeGeometry args={[w, d]} />
            <meshStandardMaterial
              map={texture}
              transparent
              alphaTest={0.08}
              side={THREE.DoubleSide}
              depthWrite={false}
              roughness={0.9}
            />
          </mesh>
        );
      })}
    </group>
  );
}

// 33 万根草（InstancedMesh）
function GrassBlades() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => createGrassGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const { x0, x1, z0, z1 } = GRASS_REGION;

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < GRASS_COUNT; i++) {
      dummy.position.set(x0 + Math.random() * (x1 - x0), 0, z0 + Math.random() * (z1 - z0));
      dummy.rotation.y = Math.random() * Math.PI;
      const s = 0.55 + Math.random() * 0.95;
      dummy.scale.set(s, s * (0.75 + Math.random() * 0.5), s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [dummy, x0, x1, z0, z1]);

  return (
    <instancedMesh ref={ref} args={[geom, undefined, GRASS_COUNT]} frustumCulled={false}>
      <meshStandardMaterial color="#4E8A3C" side={THREE.DoubleSide} roughness={0.9} />
    </instancedMesh>
  );
}

// 白花（由二维码矩阵决定位置，俯视拼二维码）
function Flowers({ grid }: { grid: QrGrid | null }) {
  const petalRef = useRef<THREE.InstancedMesh>(null);
  const centerRef = useRef<THREE.InstancedMesh>(null);
  const petalGeom = useMemo(() => createFlowerPetalGeometry(), []);
  const centerGeom = useMemo(() => createFlowerCenterGeometry(), []);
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
          const x = QR_REGION.cx - QR_REGION.size / 2 + col * cell + cell / 2;
          const z = QR_REGION.cz - QR_REGION.size / 2 + r * cell + cell / 2;
          pts.push([x, z]);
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
      dummy.position.set(x, 0.02, z);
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

// 灌木树丛
function Bushes() {
  const spots: [number, number, number][] = [
    [0.75, 0, 0.35],
    [2.1, 0, 0.55],
    [1.6, 0, 1.5],
  ];
  return (
    <group>
      {spots.map((p, i) => (
        <group key={i} position={p}>
          <mesh position={[0, 0.14, 0]} scale={[1, 0.75, 1]}>
            <icosahedronGeometry args={[0.2, 0]} />
            <meshStandardMaterial color="#3E7D44" flatShading roughness={0.9} />
          </mesh>
          <mesh position={[0.09, 0.11, 0.04]} scale={[0.8, 0.7, 0.8]}>
            <icosahedronGeometry args={[0.14, 0]} />
            <meshStandardMaterial color="#4E8A3C" flatShading roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Vegetation({ flowerGrid }: { flowerGrid: QrGrid | null }) {
  return (
    <group>
      <FurShell />
      <GrassBlades />
      <Flowers grid={flowerGrid} />
      <Bushes />
    </group>
  );
}