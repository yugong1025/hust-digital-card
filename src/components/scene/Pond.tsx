"use client";

import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";

// 池塘：真实水面（反射+波纹模糊）+ 嵌入地面的岸线 + 岸边石块 + 水生植物
export function Pond({
  position,
  radius = 0.72,
  leafTexture,
}: {
  position: [number, number, number];
  radius?: number;
  leafTexture: THREE.Texture;
}) {
  // 岸边石块（环形分布）
  const rocks = Array.from({ length: 9 }).map((_, i) => {
    const a = (i / 9) * Math.PI * 2 + 0.4;
    return { a, s: 0.7 + (i % 3) * 0.35 };
  });

  return (
    <group position={position}>
      {/* 塘岸（略低于地面、深色，嵌入地面） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[radius + 0.18, 28]} />
        <meshStandardMaterial color="#5A5A48" roughness={0.95} />
      </mesh>
      {/* 水面（真实反射 + 波纹模糊） */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <circleGeometry args={[radius, 28]} />
        <MeshReflectorMaterial
          blur={[400, 100]}
          resolution={1024}
          mixBlur={0.6}
          mixStrength={2.5}
          roughness={0.15}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#2E6E7E"
          metalness={0.1}
          mirror={0.7}
        />
      </mesh>

      {/* 岸边石块（不规则灰色，自然分布） */}
      {rocks.map((r, i) => (
        <mesh
          key={i}
          castShadow
          position={[Math.cos(r.a) * (radius + 0.08), 0.04, Math.sin(r.a) * (radius + 0.08)]}
          scale={[r.s, r.s * 0.7, r.s]}
        >
          <icosahedronGeometry args={[0.07, 0]} />
          <meshStandardMaterial color={i % 2 ? "#8F9188" : "#7A7C74"} roughness={0.9} flatShading />
        </mesh>
      ))}

      {/* 岸边水草 */}
      {[-0.5, 0.2, 0.9].map((a, i) => (
        <group key={`g${i}`} position={[Math.cos(a * Math.PI) * (radius + 0.12), 0, Math.sin(a * Math.PI) * (radius + 0.12)]}>
          <mesh position={[0, 0.06, 0]}>
            <coneGeometry args={[0.05, 0.12, 6]} />
            <meshStandardMaterial color="#5B8A3C" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* 水面漂浮落叶 */}
      {[0.3, 1.6, 2.7].map((a, i) => (
        <mesh
          key={`f${i}`}
          position={[Math.cos(a) * radius * 0.5, 0.05, Math.sin(a) * radius * 0.5]}
          rotation={[-Math.PI / 2, 0, a]}
        >
          <planeGeometry args={[0.1, 0.1]} />
          <meshStandardMaterial map={leafTexture} transparent alphaTest={0.3} side={THREE.DoubleSide} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}
