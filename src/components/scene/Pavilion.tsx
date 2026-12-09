"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  buildRoofTileMatrices,
  buildRidgeMatrices,
  buildRafterMatrices,
  createTileGeometry,
  tileColor,
} from "./roof";

// 通用实例化部件：几何体 → 按矩阵定位/定向/缩放
function Instanced({
  matrices,
  color,
  geometry,
  roughness = 0.85,
  varyColor = false,
  castShadow = true,
}: {
  matrices: THREE.Matrix4[];
  color: string;
  geometry: THREE.BufferGeometry;
  roughness?: number;
  varyColor?: boolean;
  castShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < matrices.length; i++) {
      m.setMatrixAt(i, matrices[i]);
      if (varyColor) m.setColorAt(i, tileColor(i));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [matrices, varyColor]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, matrices.length]} castShadow={castShadow} receiveShadow>
      <primitive object={geometry} attach="geometry" />
      <meshStandardMaterial color={varyColor ? "#FFFFFF" : color} roughness={roughness} metalness={0} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

// 单层六角锥屋顶（筒瓦 + 屋脊 + 底衬）
function Roof({
  radius,
  baseY,
  apexY,
  cols,
  rows,
  woodColor,
  tileGeom,
  ridgeGeom,
}: {
  radius: number;
  baseY: number;
  apexY: number;
  cols: number;
  rows: number;
  woodColor: string;
  tileGeom: THREE.BufferGeometry;
  ridgeGeom: THREE.BufferGeometry;
}) {
  const tileMatrices = useMemo(
    () => buildRoofTileMatrices(radius, baseY, apexY, cols, rows),
    [radius, baseY, apexY, cols, rows],
  );
  const ridgeMatrices = useMemo(() => buildRidgeMatrices(radius, baseY, apexY), [radius, baseY, apexY]);

  return (
    <group>
      {/* 屋顶底衬（木质坡面，仰视可见 + 瓦片衬底） */}
      <mesh castShadow position={[0, (baseY + apexY) / 2, 0]}>
        <coneGeometry args={[radius, apexY - baseY, 6]} />
        <meshStandardMaterial color={woodColor} roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* 陶土筒瓦 */}
      <Instanced matrices={tileMatrices} geometry={tileGeom} color="#B5672A" roughness={0.72} varyColor />
      {/* 屋脊瓦 */}
      <Instanced matrices={ridgeMatrices} geometry={ridgeGeom} color="#8A4A22" roughness={0.7} />
    </group>
  );
}

// 中式六角亭：石台 + 立柱(柱脚/柱顶) + 檐口横枋 + 双层瓦顶(瓦片/屋脊/椽子) + 宝顶
export function Pavilion({ position }: { position: [number, number, number] }) {
  const pillarColor = "#8C2F2A";
  const pillarRadius = 0.6;

  const rafterMatrices = useMemo(() => buildRafterMatrices(24, 0.35, 0.95, 0.87), []);
  const tileGeom = useMemo(() => createTileGeometry(), []);
  const ridgeGeom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const rafterGeom = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  return (
    <group position={position}>
      {/* 石台基座（六角，落地） */}
      <mesh castShadow receiveShadow position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.8, 0.92, 0.24, 6]} />
        <meshStandardMaterial color="#9A938A" roughness={0.85} />
      </mesh>

      {/* 6 根垂直立柱 + 柱脚 + 柱顶 */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.cos(a) * pillarRadius;
        const z = Math.sin(a) * pillarRadius;
        return (
          <group key={i}>
            <mesh castShadow position={[x, 0.5, z]}>
              <cylinderGeometry args={[0.033, 0.037, 0.56, 10]} />
              <meshStandardMaterial color={pillarColor} roughness={0.55} />
            </mesh>
            {/* 柱脚 */}
            <mesh castShadow position={[x, 0.24, z]}>
              <cylinderGeometry args={[0.042, 0.05, 0.05, 10]} />
              <meshStandardMaterial color="#6B4F35" roughness={0.8} />
            </mesh>
            {/* 柱顶（斗栱简化） */}
            <mesh castShadow position={[x, 0.78, z]}>
              <boxGeometry args={[0.08, 0.05, 0.08]} />
              <meshStandardMaterial color="#7A3E1E" roughness={0.7} />
            </mesh>
          </group>
        );
      })}

      {/* 檐口横枋（六角环梁，连接柱顶） */}
      <mesh castShadow position={[0, 0.82, 0]}>
        <cylinderGeometry args={[0.66, 0.7, 0.1, 6]} />
        <meshStandardMaterial color={pillarColor} roughness={0.6} />
      </mesh>

      {/* 檐口水平延伸（薄六角板，屋顶外挑） */}
      <mesh castShadow position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.98, 0.98, 0.06, 6]} />
        <meshStandardMaterial color="#A85B28" roughness={0.65} />
      </mesh>

      {/* 屋檐下椽子（辐射细梁，仰视可见） */}
      <Instanced matrices={rafterMatrices} geometry={rafterGeom} color="#8A5A32" roughness={0.9} />

      {/* 下层屋顶（筒瓦 + 屋脊） */}
      <Roof radius={0.92} baseY={0.9} apexY={1.42} cols={6} rows={6} woodColor="#7A4A28" tileGeom={tileGeom} ridgeGeom={ridgeGeom} />

      {/* 上层屋顶（筒瓦 + 屋脊） */}
      <Roof radius={0.5} baseY={1.34} apexY={1.66} cols={4} rows={4} woodColor="#7A4A28" tileGeom={tileGeom} ridgeGeom={ridgeGeom} />

      {/* 宝顶（尖 + 球） */}
      <mesh castShadow position={[0, 1.74, 0]}>
        <coneGeometry args={[0.06, 0.16, 6]} />
        <meshStandardMaterial color="#7A3E1E" roughness={0.5} />
      </mesh>
      <mesh castShadow position={[0, 1.86, 0]}>
        <sphereGeometry args={[0.06, 12, 10]} />
        <meshStandardMaterial color="#8A4A22" roughness={0.45} />
      </mesh>

      {/* 柱间座椅（朝外观景：坐面朝池塘/校园，靠背朝亭内，木板分段） */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        return (
          <group
            key={`bench${i}`}
            position={[Math.cos(a) * 0.62, 0.32, Math.sin(a) * 0.62]}
            rotation={[0, Math.PI / 2 - a, 0]}
          >
            {/* 坐面：3 段木板 */}
            {[-0.035, 0, 0.035].map((off, si) => (
              <mesh key={`seat${si}`} castShadow position={[0, 0, off]}>
                <boxGeometry args={[0.5, 0.03, 0.028]} />
                <meshStandardMaterial color="#6B4F35" roughness={0.9} />
              </mesh>
            ))}
            {/* 靠背：2 段木板（亭内侧，上下两层） */}
            {[0.06, 0.12].map((by, bi) => (
              <mesh key={`back${bi}`} castShadow position={[0, by, -0.06]}>
                <boxGeometry args={[0.5, 0.055, 0.026]} />
                <meshStandardMaterial color="#6B4F35" roughness={0.9} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}
