"use client";

import * as THREE from "three";

const steel = "#B03A2E";

// x-y 平面红钢梁（from→to）
function Beam2D({
  from,
  to,
  thickness = 0.03,
}: {
  from: [number, number];
  to: [number, number];
  thickness?: number;
}) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.sqrt(dx * dx + dy * dy);
  const angle = Math.atan2(dy, dx);
  return (
    <mesh position={[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, 0]} rotation={[0, 0, angle]}>
      <boxGeometry args={[len, thickness, thickness]} />
      <meshStandardMaterial color={steel} roughness={0.4} metalness={0.55} />
    </mesh>
  );
}

// 一根斜向外格构柱（细、收尖）
function LatticeColumn({ x, side }: { x: number; side: 1 | -1 }) {
  const topX = x + side * 0.3;
  const topY = 1.1;
  return (
    <group>
      <Beam2D from={[x, 0]} to={[x, 0.72]} thickness={0.026} />
      <Beam2D from={[x, 0.72]} to={[topX, topY]} thickness={0.026} />
      <mesh position={[topX, topY + 0.04, 0]}>
        <coneGeometry args={[0.035, 0.08, 4]} />
        <meshStandardMaterial color={steel} roughness={0.4} metalness={0.3} />
      </mesh>
    </group>
  );
}

// 校史馆：完整红砖楼（墙体连续）+ 灰瓦顶 + 门窗 + 红钢架（外部，非主体）
export function Museum({ position }: { position: [number, number, number] }) {
  const brick = "#8C3B2E";
  const cols = [0.32, 0.55, 0.78, 1.01, 1.24];

  return (
    <group position={position}>
      {/* 主体红砖楼（连续墙体，两层，有厚度） */}
      <mesh castShadow receiveShadow position={[0, 0.4, 0]}>
        <boxGeometry args={[2.3, 0.8, 0.55]} />
        <meshStandardMaterial color={brick} roughness={0.75} />
      </mesh>
      {/* 灰瓦顶（完整、有厚度、出挑） */}
      <mesh castShadow position={[0, 0.86, 0]}>
        <boxGeometry args={[2.5, 0.16, 0.65]} />
        <meshStandardMaterial color="#6E7278" roughness={0.85} />
      </mesh>

      {/* 上排窗带 */}
      {[-0.75, -0.375, 0, 0.375, 0.75].map((x) => (
        <mesh key={`u${x}`} position={[x, 0.62, 0.276]}>
          <planeGeometry args={[0.28, 0.14]} />
          <meshStandardMaterial color="#BFCEDD" roughness={0.2} metalness={0.4} />
        </mesh>
      ))}
      {/* 底层落地玻璃窗（带竖梃） */}
      {[-0.62, 0, 0.62].map((x) => (
        <mesh key={`l${x}`} position={[x, 0.22, 0.276]}>
          <planeGeometry args={[0.38, 0.44]} />
          <meshStandardMaterial color="#9FB8CC" roughness={0.15} metalness={0.5} />
        </mesh>
      ))}
      {/* 中央入口玻璃门（深色） */}
      <mesh position={[0, 0.12, 0.276]}>
        <planeGeometry args={[0.42, 0.5]} />
        <meshStandardMaterial color="#5A7A90" roughness={0.2} metalness={0.5} />
      </mesh>

      {/* 红钢架（外部结构，细，不遮挡墙体） */}
      <group position={[0, 0, 0.3]}>
        {/* 中央三角形 A 型拱（门廊） */}
        <Beam2D from={[-0.17, 0]} to={[0, 1.28]} thickness={0.034} />
        <Beam2D from={[0.17, 0]} to={[0, 1.28]} thickness={0.034} />
        <Beam2D from={[-0.17, 0.4]} to={[0.17, 0.4]} thickness={0.022} />
        <Beam2D from={[-0.17, 0.7]} to={[0.17, 0.7]} thickness={0.022} />

        {/* 校徽（贴于拱顶、随建筑，不悬浮） */}
        <mesh position={[0, 1.14, 0.02]}>
          <circleGeometry args={[0.13, 28]} />
          <meshStandardMaterial color="#1E4FD8" roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.14, 0.03]}>
          <circleGeometry args={[0.09, 28]} />
          <meshStandardMaterial color="#F5F5F0" roughness={0.3} />
        </mesh>

        {/* 竖排校名（贴于门柱内侧） */}
        {[0.5, 0.38, 0.26].map((y, i) => (
          <mesh key={`sl${i}`} position={[-0.14, y, 0.005]}>
            <planeGeometry args={[0.08, 0.08]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}
        {[0.5, 0.38, 0.26].map((y, i) => (
          <mesh key={`sr${i}`} position={[0.14, y, 0.005]}>
            <planeGeometry args={[0.08, 0.08]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}

        {/* 两侧各 5 根细格构柱（斜向外收尖） */}
        {cols.map((x) => (
          <LatticeColumn key={`l${x}`} x={-x} side={-1} />
        ))}
        {cols.map((x) => (
          <LatticeColumn key={`r${x}`} x={x} side={1} />
        ))}
      </group>

      {/* 门前绿篱 */}
      {[-0.85, -0.55, -0.25, 0.25, 0.55, 0.85].map((x) => (
        <mesh key={`b${x}`} castShadow position={[x, 0.12, 0.42]} scale={[1, 0.8, 1]}>
          <sphereGeometry args={[0.1, 16, 12]} />
          <meshStandardMaterial color="#3E6B3A" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export { THREE };
