"use client";

import * as THREE from "three";

// 中式六角亭：落地石台 + 6 垂直立柱 + 檐口环梁 + 六角锥屋顶（双层）+ 宝顶
// 开放内部空间，非封闭/倒碗几何体
export function Pavilion({ position }: { position: [number, number, number] }) {
  const pillarColor = "#8C2F2A";
  const roofColor = "#B5672A";
  const pillarRadius = 0.6;
  const pillarTop = 0.8;

  return (
    <group position={position}>
      {/* 石台基座（六角，落地） */}
      <mesh castShadow receiveShadow position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.8, 0.92, 0.24, 6]} />
        <meshStandardMaterial color="#9A938A" roughness={0.85} />
      </mesh>

      {/* 6 根垂直立柱 */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return (
          <mesh key={i} castShadow position={[Math.cos(a) * pillarRadius, 0.5, Math.sin(a) * pillarRadius]}>
            <cylinderGeometry args={[0.04, 0.045, 0.56, 8]} />
            <meshStandardMaterial color={pillarColor} roughness={0.55} />
          </mesh>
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

      {/* 下层屋顶：六角锥（真实亭顶轮廓，非倒碗） */}
      <mesh castShadow position={[0, 1.16, 0]}>
        <coneGeometry args={[0.92, 0.52, 6]} />
        <meshStandardMaterial color={roofColor} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* 上层屋顶：小六角锥（双层） */}
      <mesh castShadow position={[0, 1.5, 0]}>
        <coneGeometry args={[0.5, 0.32, 6]} />
        <meshStandardMaterial color={roofColor} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>

      {/* 宝顶（尖 + 球） */}
      <mesh castShadow position={[0, 1.74, 0]}>
        <coneGeometry args={[0.06, 0.16, 6]} />
        <meshStandardMaterial color="#7A3E1E" roughness={0.5} />
      </mesh>
      <mesh castShadow position={[0, 1.84, 0]}>
        <sphereGeometry args={[0.06, 12, 10]} />
        <meshStandardMaterial color="#8A4A22" roughness={0.45} />
      </mesh>

      {/* 柱间座椅（朝外观景：坐面朝池塘/校园，靠背朝亭内，长轴对齐六角边） */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        return (
          <group
            key={`bench${i}`}
            position={[Math.cos(a) * 0.62, 0.32, Math.sin(a) * 0.62]}
            rotation={[0, Math.PI / 2 - a, 0]}
          >
            {/* 坐面（朝外） */}
            <mesh castShadow position={[0, 0, 0.03]}>
              <boxGeometry args={[0.5, 0.04, 0.14]} />
              <meshStandardMaterial color="#6B4F35" roughness={0.9} />
            </mesh>
            {/* 靠背（亭内侧） */}
            <mesh castShadow position={[0, 0.1, -0.055]}>
              <boxGeometry args={[0.5, 0.16, 0.03]} />
              <meshStandardMaterial color="#6B4F35" roughness={0.9} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
