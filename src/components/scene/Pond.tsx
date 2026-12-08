"use client";

import { useMemo } from "react";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";

// 不规则椭圆岸线（样条平滑闭合，无直角/尖角）
function createPondShape(rx: number, ry: number): THREE.Shape {
  const N = 22;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const w =
      0.86 + 0.1 * Math.sin(a * 2 + 0.6) + 0.08 * Math.sin(a * 3 + 1.9) + 0.05 * Math.sin(a * 5 + 0.3);
    pts.push(new THREE.Vector2(Math.cos(a) * rx * w, Math.sin(a) * ry * w));
  }
  const s = new THREE.Shape();
  s.moveTo(pts[0].x, pts[0].y);
  s.splineThru(pts.slice(1));
  s.closePath();
  return s;
}

// 池塘：不规则椭圆自然池塘（水面 + 下沉沙底 + 岸线石块草坡，无蓝色竖直侧壁）
export function Pond({
  position,
  rx = 0.85,
  ry = 0.52,
  leafTexture,
}: {
  position: [number, number, number];
  rx?: number;
  ry?: number;
  leafTexture: THREE.Texture;
}) {
  const shape = useMemo(() => createPondShape(rx, ry), [rx, ry]);
  const waterGeom = useMemo(() => new THREE.ShapeGeometry(shape, 48), [shape]);
  const bedGeom = useMemo(() => new THREE.ShapeGeometry(shape, 48), [shape]);

  // 岸边石块 / 草坡位置（沿岸线不规则分布）
  const edge = useMemo(() => {
    const out: { a: number; r: number; s: number; kind: "rock" | "grass" }[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.35;
      const w =
        0.86 + 0.1 * Math.sin(a * 2 + 0.6) + 0.08 * Math.sin(a * 3 + 1.9) + 0.05 * Math.sin(a * 5 + 0.3);
      out.push({
        a,
        r: w + 0.1 + (i % 3) * 0.04,
        s: 0.7 + (i % 3) * 0.3,
        kind: i % 2 ? "grass" : "rock",
      });
    }
    return out;
  }, []);

  return (
    <group position={position}>
      {/* 池底（浅色沙质，下沉于地面，无水侧壁） */}
      <mesh geometry={bedGeom} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]} scale={[1.12, 1.12, 1]}>
        <meshStandardMaterial color="#CBB98B" roughness={0.95} />
      </mesh>
      {/* 水面（浅蓝绿，反射，完全水平） */}
      <mesh geometry={waterGeom} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <MeshReflectorMaterial
          blur={[400, 100]}
          resolution={1024}
          mixBlur={0.7}
          mixStrength={2.2}
          roughness={0.18}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#3E7E8E"
          metalness={0.1}
          mirror={0.6}
        />
      </mesh>

      {/* 岸边石块 / 草坡（自然分布，不连续成墙） */}
      {edge.map((e, i) =>
        e.kind === "rock" ? (
          <mesh
            key={`r${i}`}
            castShadow
            position={[Math.cos(e.a) * rx * e.r, 0.03, Math.sin(e.a) * ry * e.r]}
            scale={[e.s, e.s * 0.6, e.s]}
          >
            <icosahedronGeometry args={[0.06, 0]} />
            <meshStandardMaterial color={i % 2 ? "#8F9188" : "#7A7C74"} roughness={0.9} flatShading />
          </mesh>
        ) : (
          <group key={`g${i}`} position={[Math.cos(e.a) * rx * e.r, 0, Math.sin(e.a) * ry * e.r]}>
            <mesh position={[0, 0.05, 0]}>
              <coneGeometry args={[0.045, 0.11, 6]} />
              <meshStandardMaterial color="#5B8A3C" roughness={0.9} />
            </mesh>
          </group>
        ),
      )}

      {/* 水面漂浮落叶 */}
      {[0.4, 1.7, 3.1, 4.6].map((a, i) => (
        <mesh
          key={`f${i}`}
          position={[Math.cos(a) * rx * 0.5, 0.05, Math.sin(a) * ry * 0.5]}
          rotation={[-Math.PI / 2, 0, a]}
        >
          <planeGeometry args={[0.1, 0.1]} />
          <meshStandardMaterial map={leafTexture} transparent alphaTest={0.3} side={THREE.DoubleSide} roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}
