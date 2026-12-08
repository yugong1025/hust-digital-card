"use client";

import { useMemo } from "react";
import * as THREE from "three";

// 中式六角亭（放大 + 飞檐翘角）：石台 + 红柱 + 双层橙棕飞檐 + 宝顶
export function Pavilion({ position }: { position: [number, number, number] }) {
  // 下层飞檐屋顶（轮廓末端上翘 = 翘角）
  const lowerRoof = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.03, 0.0),
      new THREE.Vector2(0.3, 0.08),
      new THREE.Vector2(0.55, 0.2),
      new THREE.Vector2(0.8, 0.34),
      new THREE.Vector2(1.0, 0.46),
      new THREE.Vector2(1.05, 0.5),
      new THREE.Vector2(1.18, 0.44),
    ];
    return new THREE.LatheGeometry(pts, 6);
  }, []);

  const upperRoof = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.03, 0.0),
      new THREE.Vector2(0.22, 0.07),
      new THREE.Vector2(0.42, 0.18),
      new THREE.Vector2(0.56, 0.28),
      new THREE.Vector2(0.62, 0.34),
      new THREE.Vector2(0.68, 0.3),
    ];
    return new THREE.LatheGeometry(pts, 6);
  }, []);

  const pillarColor = "#8C2F2A";
  const roofColor = "#B5672A";

  return (
    <group position={position}>
      {/* 石台基座 */}
      <mesh castShadow receiveShadow position={[0, 0.13, 0]}>
        <cylinderGeometry args={[0.9, 1.0, 0.26, 6]} />
        <meshStandardMaterial color="#9A938A" roughness={0.85} />
      </mesh>

      {/* 红柱（6 根） */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} castShadow position={[Math.cos(a) * 0.68, 0.55, Math.sin(a) * 0.68]}>
            <cylinderGeometry args={[0.045, 0.05, 0.62, 8]} />
            <meshStandardMaterial color={pillarColor} roughness={0.55} />
          </mesh>
        );
      })}

      {/* 檐下横枋 */}
      <mesh castShadow position={[0, 0.88, 0]}>
        <cylinderGeometry args={[0.72, 0.76, 0.1, 6]} />
        <meshStandardMaterial color={pillarColor} roughness={0.6} />
      </mesh>

      {/* 围栏凳（矮环，柱间） */}
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.78, 0.78, 0.08, 6]} />
        <meshStandardMaterial color="#6B4F35" roughness={0.9} />
      </mesh>

      {/* 下层飞檐屋顶 */}
      <mesh castShadow position={[0, 0.95, 0]} geometry={lowerRoof}>
        <meshStandardMaterial color={roofColor} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* 上层屋顶 */}
      <mesh castShadow position={[0, 1.4, 0]} geometry={upperRoof}>
        <meshStandardMaterial color={roofColor} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* 宝顶（尖 + 球） */}
      <mesh castShadow position={[0, 1.72, 0]}>
        <coneGeometry args={[0.07, 0.16, 6]} />
        <meshStandardMaterial color="#7A3E1E" roughness={0.5} />
      </mesh>
      <mesh castShadow position={[0, 1.82, 0]}>
        <sphereGeometry args={[0.07, 12, 10]} />
        <meshStandardMaterial color="#8A4A22" roughness={0.45} />
      </mesh>
    </group>
  );
}
