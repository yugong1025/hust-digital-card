"use client";

import * as THREE from "three";

const steel = "#C0392B";

// x-y 平面内的红钢梁（from→to）
function Beam2D({
  from,
  to,
  thickness = 0.04,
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
      <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
    </mesh>
  );
}

// 一根斜向外的格构柱：竖段 + 斜向外段 + 尖顶 + 交叉斜撑
function LatticeColumn({ x, side }: { x: number; side: 1 | -1 }) {
  const topX = x + side * 0.38;
  const topY = 1.2;
  return (
    <group>
      {/* 竖段 */}
      <Beam2D from={[x, 0]} to={[x, 0.78]} thickness={0.035} />
      {/* 斜向外段（收尖） */}
      <Beam2D from={[x, 0.78]} to={[topX, topY]} thickness={0.035} />
      {/* 尖顶 */}
      <mesh position={[topX, topY + 0.05, 0]}>
        <coneGeometry args={[0.045, 0.1, 4]} />
        <meshStandardMaterial color={steel} roughness={0.4} metalness={0.3} />
      </mesh>
      {/* 交叉斜撑（格构） */}
      <Beam2D from={[x, 0.12]} to={[topX, topY - 0.06]} thickness={0.022} />
      <Beam2D from={[topX, 0.12]} to={[x, 0.66]} thickness={0.022} />
    </group>
  );
}

// 校史馆：红砖两层 + 中央 A 型红钢架 + 两侧格构柱 + 校徽 + 窗带（放大）
export function Museum({ position }: { position: [number, number, number] }) {
  const brick = "#8C3B2E";
  const cols = [0.3, 0.52, 0.74, 0.96, 1.18];

  return (
    <group position={position}>
      {/* 主体红砖（两层，放大） */}
      <mesh castShadow receiveShadow position={[0, 0.38, 0]}>
        <boxGeometry args={[2.2, 0.76, 0.42]} />
        <meshStandardMaterial color={brick} roughness={0.75} />
      </mesh>
      {/* 灰瓦顶 */}
      <mesh castShadow position={[0, 0.82, 0]}>
        <boxGeometry args={[2.32, 0.12, 0.48]} />
        <meshStandardMaterial color="#6E7278" roughness={0.85} />
      </mesh>

      {/* 上排窗带 */}
      {[-0.7, -0.35, 0, 0.35, 0.7].map((x) => (
        <mesh key={`u${x}`} position={[x, 0.6, 0.212]}>
          <planeGeometry args={[0.26, 0.13]} />
          <meshStandardMaterial color="#BFCEDD" roughness={0.2} metalness={0.4} />
        </mesh>
      ))}
      {/* 底层落地玻璃窗（带竖梃） */}
      {[-0.55, 0, 0.55].map((x) => (
        <mesh key={`l${x}`} position={[x, 0.2, 0.212]}>
          <planeGeometry args={[0.34, 0.4]} />
          <meshStandardMaterial color="#9FB8CC" roughness={0.15} metalness={0.5} />
        </mesh>
      ))}

      {/* 红色钢架（前侧，x-y 平面） */}
      <group position={[0, 0, 0.24]}>
        {/* 中央 A 型拱 */}
        <Beam2D from={[-0.16, 0]} to={[0, 1.32]} thickness={0.045} />
        <Beam2D from={[0.16, 0]} to={[0, 1.32]} thickness={0.045} />
        {/* 中央交叉斜撑 */}
        <Beam2D from={[-0.16, 0.2]} to={[0.16, 0.5]} thickness={0.03} />
        <Beam2D from={[0.16, 0.2]} to={[-0.16, 0.5]} thickness={0.03} />
        <Beam2D from={[-0.16, 0.75]} to={[0.16, 1.05]} thickness={0.03} />
        <Beam2D from={[0.16, 0.75]} to={[-0.16, 1.05]} thickness={0.03} />

        {/* 校徽（拱顶） */}
        <mesh position={[0, 1.18, 0.02]}>
          <circleGeometry args={[0.14, 28]} />
          <meshStandardMaterial color="#1E4FD8" roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.18, 0.03]}>
          <circleGeometry args={[0.1, 28]} />
          <meshStandardMaterial color="#F5F5F0" roughness={0.3} />
        </mesh>

        {/* 竖排校名（示意白牌列） */}
        {[0.5, 0.38, 0.26].map((y, i) => (
          <mesh key={`sl${i}`} position={[-0.13, y, 0.01]}>
            <planeGeometry args={[0.09, 0.09]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}
        {[0.5, 0.38, 0.26].map((y, i) => (
          <mesh key={`sr${i}`} position={[0.13, y, 0.01]}>
            <planeGeometry args={[0.09, 0.09]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}

        {/* 两侧各 5 根格构柱 */}
        {cols.map((x) => (
          <LatticeColumn key={`l${x}`} x={-x} side={-1} />
        ))}
        {cols.map((x) => (
          <LatticeColumn key={`r${x}`} x={x} side={1} />
        ))}
      </group>

      {/* 门前绿篱（放大、加密） */}
      {[-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].map((x) => (
        <mesh key={`b${x}`} castShadow position={[x, 0.12, 0.36]} scale={[1, 0.8, 1]}>
          <sphereGeometry args={[0.11, 16, 12]} />
          <meshStandardMaterial color="#3E6B3A" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

export { THREE };
