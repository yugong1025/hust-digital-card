"use client";

import * as THREE from "three";

// 校史馆：红砖两层楼 + 红钢架拱 + 校徽 + 竖排校名 + 窗带（写实 PBR）
export function Museum({ position }: { position: [number, number, number] }) {
  const brick = "#8C3B2E";
  const steel = "#C0392B";
  return (
    <group position={position}>
      {/* 主体红砖（两层） */}
      <mesh castShadow receiveShadow position={[0, 0, 0.3]}>
        <boxGeometry args={[1.5, 0.3, 0.6]} />
        <meshStandardMaterial color={brick} roughness={0.75} />
      </mesh>
      {/* 灰色瓦顶（带出挑） */}
      <mesh castShadow position={[0, 0, 0.64]}>
        <boxGeometry args={[1.6, 0.36, 0.1]} />
        <meshStandardMaterial color="#6E7278" roughness={0.85} />
      </mesh>

      {/* 上排窗带（横向） */}
      {[-0.45, -0.15, 0.15, 0.45].map((x) => (
        <mesh key={`u${x}`} position={[x, 0.151, 0.46]}>
          <planeGeometry args={[0.2, 0.12]} />
          <meshStandardMaterial color="#BFCEDD" roughness={0.2} metalness={0.4} />
        </mesh>
      ))}
      {/* 底层落地玻璃窗 */}
      {[-0.35, 0, 0.35].map((x) => (
        <mesh key={`l${x}`} position={[x, 0.151, 0.16]}>
          <planeGeometry args={[0.22, 0.34]} />
          <meshStandardMaterial color="#9FB8CC" roughness={0.15} metalness={0.5} />
        </mesh>
      ))}

      {/* 红钢架拱（前侧） */}
      <group position={[0, 0.16, 0]}>
        {/* 中央门柱 + 横梁 + 山墙尖顶 */}
        <mesh castShadow position={[-0.17, 0, 0.35]}>
          <boxGeometry args={[0.035, 0.035, 0.7]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[0.17, 0, 0.35]}>
          <boxGeometry args={[0.035, 0.035, 0.7]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[0, 0, 0.7]}>
          <boxGeometry args={[0.37, 0.035, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[-0.085, 0, 0.82]} rotation={[0, -0.8, 0]}>
          <boxGeometry args={[0.26, 0.035, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[0.085, 0, 0.82]} rotation={[0, 0.8, 0]}>
          <boxGeometry args={[0.26, 0.035, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>

        {/* 两侧斜撑（倚靠屋面） */}
        {[-0.5, -0.3, 0.3, 0.5].map((x) => (
          <mesh
            key={`s${x}`}
            castShadow
            position={[x, 0, 0.52]}
            rotation={[0, 0, Math.sign(x) * -0.35]}
          >
            <boxGeometry args={[0.035, 0.035, 0.62]} />
            <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
          </mesh>
        ))}

        {/* 圆形校徽 */}
        <mesh position={[0, 0.01, 0.96]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.12, 24]} />
          <meshStandardMaterial color="#1E4FD8" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.02, 0.96]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.085, 24]} />
          <meshStandardMaterial color="#F5F5F0" roughness={0.3} />
        </mesh>

        {/* 竖排校名（示意白牌列） */}
        {[0.34, 0.24, 0.14].map((z, i) => (
          <mesh key={`sl${i}`} position={[-0.17, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.08, 0.08]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}
        {[0.34, 0.24, 0.14].map((z, i) => (
          <mesh key={`sr${i}`} position={[0.17, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.08, 0.08]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}
      </group>

      {/* 门前绿篱 */}
      {[-0.6, -0.3, 0, 0.3, 0.6].map((x) => (
        <mesh key={`b${x}`} castShadow position={[x, 0.24, 0.08]} scale={[1, 1, 0.8]}>
          <sphereGeometry args={[0.1, 16, 12]} />
          <meshStandardMaterial color="#3E6B3A" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export { THREE };
