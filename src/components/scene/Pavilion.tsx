"use client";

import { useMemo } from "react";
import * as THREE from "three";

// 中式亭子：石台 + 红柱 + 橙棕飞檐屋顶（多层）+ 宝顶
export function Pavilion({ position }: { position: [number, number, number] }) {
  // 飞檐屋顶（LatheGeometry 旋转体，轮廓末端上翘）
  const roofGeom = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(0.22, 0.08),
      new THREE.Vector2(0.48, 0.22),
      new THREE.Vector2(0.74, 0.36),
      new THREE.Vector2(0.95, 0.48),
      new THREE.Vector2(1.0, 0.52),
      new THREE.Vector2(1.08, 0.5),
    ];
    return new THREE.LatheGeometry(pts, 8);
  }, []);

  const upperRoofGeom = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.02, 0.0),
      new THREE.Vector2(0.2, 0.08),
      new THREE.Vector2(0.4, 0.2),
      new THREE.Vector2(0.5, 0.26),
      new THREE.Vector2(0.55, 0.28),
    ];
    return new THREE.LatheGeometry(pts, 8);
  }, []);

  const pillarColor = "#8C2F2A";
  const roofColor = "#B5672A";

  return (
    <group position={position}>
      {/* 石台基座 */}
      <mesh castShadow receiveShadow position={[0, 0, 0.1]}>
        <cylinderGeometry args={[0.62, 0.7, 0.2, 8]} />
        <meshStandardMaterial color="#9A938A" roughness={0.85} />
      </mesh>

      {/* 红柱（6 根） */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh
            key={i}
            castShadow
            position={[Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.42]}
          >
            <cylinderGeometry args={[0.035, 0.035, 0.5, 8]} />
            <meshStandardMaterial color={pillarColor} roughness={0.55} />
          </mesh>
        );
      })}

      {/* 檐下横枋 */}
      <mesh castShadow position={[0, 0, 0.66]}>
        <cylinderGeometry args={[0.5, 0.52, 0.08, 8]} />
        <meshStandardMaterial color={pillarColor} roughness={0.6} />
      </mesh>

      {/* 下层飞檐屋顶 */}
      <mesh castShadow position={[0, 0, 0.74]} geometry={roofGeom}>
        <meshStandardMaterial color={roofColor} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* 上层屋顶 */}
      <mesh castShadow position={[0, 0, 1.18]} geometry={upperRoofGeom}>
        <meshStandardMaterial color={roofColor} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* 宝顶 */}
      <mesh castShadow position={[0, 0, 1.4]}>
        <sphereGeometry args={[0.06, 12, 10]} />
        <meshStandardMaterial color="#7A3E1E" roughness={0.5} />
      </mesh>

      {/* 围栏凳（简化为矮环） */}
      <mesh position={[0, 0, 0.24]}>
        <cylinderGeometry args={[0.55, 0.55, 0.06, 8]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>
    </group>
  );
}
