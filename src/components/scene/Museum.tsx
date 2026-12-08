"use client";

// 校史馆（y-up）：红砖两层 + 红钢架拱 + 校徽 + 竖排校名 + 窗带，立面朝 +z
export function Museum({ position }: { position: [number, number, number] }) {
  const brick = "#8C3B2E";
  const steel = "#C0392B";
  return (
    <group position={position}>
      {/* 主体红砖（两层），高沿 y */}
      <mesh castShadow receiveShadow position={[0, 0.3, 0]}>
        <boxGeometry args={[1.5, 0.6, 0.3]} />
        <meshStandardMaterial color={brick} roughness={0.75} />
      </mesh>
      {/* 灰瓦顶 */}
      <mesh castShadow position={[0, 0.64, 0]}>
        <boxGeometry args={[1.6, 0.1, 0.36]} />
        <meshStandardMaterial color="#6E7278" roughness={0.85} />
      </mesh>

      {/* 上排窗带（立面 z=0.15） */}
      {[-0.45, -0.15, 0.15, 0.45].map((x) => (
        <mesh key={`u${x}`} position={[x, 0.46, 0.152]}>
          <planeGeometry args={[0.2, 0.12]} />
          <meshStandardMaterial color="#BFCEDD" roughness={0.2} metalness={0.4} />
        </mesh>
      ))}
      {/* 底层落地玻璃窗 */}
      {[-0.35, 0, 0.35].map((x) => (
        <mesh key={`l${x}`} position={[x, 0.16, 0.152]}>
          <planeGeometry args={[0.22, 0.34]} />
          <meshStandardMaterial color="#9FB8CC" roughness={0.15} metalness={0.5} />
        </mesh>
      ))}

      {/* 红钢架拱（前侧，x-y 平面） */}
      <group position={[0, 0, 0.2]}>
        <mesh castShadow position={[-0.17, 0.35, 0]}>
          <boxGeometry args={[0.035, 0.7, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[0.17, 0.35, 0]}>
          <boxGeometry args={[0.035, 0.7, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[0, 0.7, 0]}>
          <boxGeometry args={[0.37, 0.035, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[-0.085, 0.82, 0]} rotation={[0, 0, 0.8]}>
          <boxGeometry args={[0.26, 0.035, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>
        <mesh castShadow position={[0.085, 0.82, 0]} rotation={[0, 0, -0.8]}>
          <boxGeometry args={[0.26, 0.035, 0.035]} />
          <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
        </mesh>

        {/* 两侧斜撑 */}
        {[-0.5, -0.3, 0.3, 0.5].map((x) => (
          <mesh key={`s${x}`} castShadow position={[x, 0.5, 0]} rotation={[0, 0, Math.sign(x) * 0.35]}>
            <boxGeometry args={[0.035, 0.62, 0.035]} />
            <meshStandardMaterial color={steel} roughness={0.45} metalness={0.3} />
          </mesh>
        ))}

        {/* 圆形校徽 */}
        <mesh position={[0, 0.96, 0.02]}>
          <circleGeometry args={[0.12, 24]} />
          <meshStandardMaterial color="#1E4FD8" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.96, 0.03]}>
          <circleGeometry args={[0.085, 24]} />
          <meshStandardMaterial color="#F5F5F0" roughness={0.3} />
        </mesh>

        {/* 竖排校名（示意白牌列） */}
        {[0.42, 0.32, 0.22].map((y, i) => (
          <mesh key={`sl${i}`} position={[-0.15, y, 0.01]}>
            <planeGeometry args={[0.08, 0.08]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}
        {[0.42, 0.32, 0.22].map((y, i) => (
          <mesh key={`sr${i}`} position={[0.15, y, 0.01]}>
            <planeGeometry args={[0.08, 0.08]} />
            <meshStandardMaterial color="#F2EFE6" roughness={0.4} />
          </mesh>
        ))}
      </group>

      {/* 门前绿篱 */}
      {[-0.6, -0.3, 0, 0.3, 0.6].map((x) => (
        <mesh key={`b${x}`} castShadow position={[x, 0.1, 0.28]} scale={[1, 0.8, 1]}>
          <sphereGeometry args={[0.1, 16, 12]} />
          <meshStandardMaterial color="#3E6B3A" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}
