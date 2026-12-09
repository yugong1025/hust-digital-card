"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { terrainHeight, inPond } from "./terrain";

const GRASS_COUNT = 30000; // 稀疏草叶（少量细节，主体靠地表材质）
const GROUND_W = 5;
const GROUND_D = 3.4;

// 二维码花田（右下角正方形）
const QR_REGION = { cx: 1.3, cz: 0.85, size: 1.1 };

export type QrGrid = (0 | 1)[][];

// 低矮草叶：十字交叉的两个薄三角形（高约 3.5cm 换算）
function createGrassGeometry(): THREE.BufferGeometry {
  const w = 0.006;
  const h = 0.035;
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

function createFlowerCenterGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(0.015, 12);
  g.rotateX(-Math.PI / 2);
  return g;
}

// 稀疏草叶（贴合地形，跳过水池）
function GrassBlades() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => createGrassGeometry(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < GRASS_COUNT; i++) {
      let x = 0;
      let z = 0;
      do {
        x = -2.5 + Math.random() * GROUND_W;
        z = -1.7 + Math.random() * GROUND_D;
      } while (inPond(x, z));
      dummy.position.set(x, terrainHeight(x, z), z);
      dummy.rotation.y = Math.random() * Math.PI;
      const s = 0.7 + Math.random() * 0.5;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  return (
    <instancedMesh ref={ref} args={[geom, undefined, GRASS_COUNT]} frustumCulled={false}>
      <meshStandardMaterial color="#4E7A34" side={THREE.DoubleSide} roughness={0.9} />
    </instancedMesh>
  );
}

// 白花（二维码矩阵决定位置，随地形）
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
      dummy.position.set(x, terrainHeight(x, z) + 0.015, z);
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

// 灌木树丛（随地形）
function Bushes() {
  const spots: [number, number, number][] = [
    [0.75, 0.35, 1.0],
    [2.1, 0.55, 1.0],
    [1.6, 1.5, 0.9],
  ];
  return (
    <group>
      {spots.map(([sx, sz, scale], i) => {
        const y = terrainHeight(sx, sz);
        return (
          <group key={i} position={[sx, y, sz]} scale={scale}>
            <mesh position={[0, 0.14, 0]} scale={[1, 0.75, 1]}>
              <icosahedronGeometry args={[0.2, 0]} />
              <meshStandardMaterial color="#3E6B3A" flatShading roughness={0.9} />
            </mesh>
            <mesh position={[0.09, 0.11, 0.04]} scale={[0.8, 0.7, 0.8]}>
              <icosahedronGeometry args={[0.14, 0]} />
              <meshStandardMaterial color="#4E8A3C" flatShading roughness={0.9} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function Vegetation({ flowerGrid }: { flowerGrid: QrGrid | null }) {
  return (
    <group>
      <GrassBlades />
      <Flowers grid={flowerGrid} />
      <Bushes />
    </group>
  );
}