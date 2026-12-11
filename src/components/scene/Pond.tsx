"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";

// 不规则椭圆岸线（样条平滑闭合）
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

// 岸边石：大/中/小三级，不规则形态，部分嵌入地面/浅水
type Rock = {
  a: number; // 椭圆角度（rad）
  r: number; // 半径系数
  s: [number, number, number]; // 非均匀缩放（长宽高比例不同）
  color: string;
  sink: number; // 嵌入地面深度
  angular: boolean; // 棱角/圆润
};

const ROCKS: Rock[] = [
  // 大型主景观石（前侧·观察者方向，3 块，1.6x）
  { a: 0.32 * Math.PI, r: 1.06, s: [0.48, 0.35, 0.42], color: "#787A72", sink: 0.08, angular: true },
  { a: 0.55 * Math.PI, r: 1.1, s: [0.54, 0.4, 0.48], color: "#8F9188", sink: 0.09, angular: true },
  { a: 0.76 * Math.PI, r: 1.04, s: [0.42, 0.32, 0.38], color: "#6E7169", sink: 0.06, angular: false },
  // 中型石块（左右两端 + 穿插，约 6 块，1.4x）
  { a: 0.06 * Math.PI, r: 1.06, s: [0.2, 0.15, 0.18], color: "#8A8C84", sink: 0.03, angular: true },
  { a: 0.9 * Math.PI, r: 1.08, s: [0.22, 0.17, 0.2], color: "#7E8078", sink: 0.03, angular: false },
  { a: 1.02 * Math.PI, r: 1.05, s: [0.18, 0.14, 0.17], color: "#919388", sink: 0.03, angular: true },
  { a: 1.13 * Math.PI, r: 1.1, s: [0.2, 0.15, 0.18], color: "#7C7E76", sink: 0.03, angular: false },
  { a: 0.16 * Math.PI, r: 1.12, s: [0.17, 0.13, 0.15], color: "#898B82", sink: 0.03, angular: true },
  { a: 1.5 * Math.PI, r: 1.04, s: [0.18, 0.14, 0.17], color: "#84867E", sink: 0.03, angular: false },
  // 小型碎石（保留少量，填补空隙）
  { a: 0.42 * Math.PI, r: 1.0, s: [0.055, 0.042, 0.05], color: "#84867E", sink: 0.012, angular: false },
  { a: 0.66 * Math.PI, r: 1.02, s: [0.05, 0.038, 0.046], color: "#797B73", sink: 0.01, angular: true },
  { a: 0.2 * Math.PI, r: 1.04, s: [0.048, 0.036, 0.044], color: "#8E9088", sink: 0.01, angular: false },
  // 靠近水边、底部浸入浅水（2 块，1.3x）
  { a: 0.48 * Math.PI, r: 0.94, s: [0.14, 0.1, 0.13], color: "#6B6D65", sink: 0.0, angular: false },
  { a: 0.82 * Math.PI, r: 0.9, s: [0.12, 0.09, 0.11], color: "#82847B", sink: 0.0, angular: true },
];

// 岸边草（少量点缀）
const GRASS = [
  { a: 0.26 * Math.PI, r: 1.14, s: 0.6 },
  { a: 0.98 * Math.PI, r: 1.15, s: 0.55 },
  { a: 1.42 * Math.PI, r: 1.12, s: 0.5 },
];

// 水面波光：闪烁亮点粒子（Additive 混合，随时间明暗起伏，低画质关闭）
function WaterSparkle({ rx, ry, lowQuality }: { rx: number; ry: number; lowQuality: boolean }) {
  const material = useRef<THREE.ShaderMaterial>(null);
  const count = lowQuality ? 0 : 72;

  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    if (count === 0) return g;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.82; // 椭圆内均匀分布
      positions[i * 3] = Math.cos(a) * rx * r;
      positions[i * 3 + 1] = 0.05; // 水面略上方
      positions[i * 3 + 2] = Math.sin(a) * ry * r;
      phases[i] = Math.random() * Math.PI * 2;
      sizes[i] = 2.0 + Math.random() * 3.5;
    }
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    g.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    return g;
  }, [count, rx, ry]);

  useFrame((state) => {
    if (material.current) {
      material.current.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  if (count === 0) return null;

  return (
    <points geometry={geom} frustumCulled={false}>
      <shaderMaterial
        ref={material}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={{ uTime: { value: 0 } }}
        vertexShader={`
          attribute float aPhase;
          attribute float aSize;
          uniform float uTime;
          varying float vAlpha;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize;
            gl_Position = projectionMatrix * mv;
            float t = sin(uTime * 1.6 + aPhase);
            vAlpha = 0.25 + 0.75 * (0.5 + 0.5 * t);
          }
        `}
        fragmentShader={`
          varying float vAlpha;
          void main() {
            vec2 c = gl_PointCoord - 0.5;
            float d = length(c);
            if (d > 0.5) discard;
            float a = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(1.0, 1.0, 0.92, a * vAlpha);
          }
        `}
      />
    </points>
  );
}

export function Pond({
  position,
  rx = 0.85,
  ry = 0.52,
  leafTexture,
  lowQuality = false,
}: {
  position: [number, number, number];
  rx?: number;
  ry?: number;
  leafTexture: THREE.Texture;
  lowQuality?: boolean;
}) {
  const shape = useMemo(() => createPondShape(rx, ry), [rx, ry]);
  const waterGeom = useMemo(() => {
    const g = new THREE.ShapeGeometry(shape, 48);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const shallow = new THREE.Color("#7FB8B4"); // 浅水（岸边，偏青）
    const deep = new THREE.Color("#2E5664"); // 深水（中央，偏深蓝绿）
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getY(i);
      const d = Math.sqrt(x * x + z * z);
      const t = Math.min(1, d / 0.78); // 0=中心, 1=岸边
      const c = deep.clone().lerp(shallow, t);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [shape]);
  const bedGeom = useMemo(() => new THREE.ShapeGeometry(shape, 48), [shape]);

  return (
    <group position={position}>
      {/* 池底（浅色沙质，下沉） */}
      <mesh geometry={bedGeom} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]} scale={[1.12, 1.12, 1]}>
        <meshStandardMaterial color="#CBB98B" roughness={0.95} />
      </mesh>
      {/* 水面（浅蓝绿，反射） */}
      <mesh geometry={waterGeom} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <MeshReflectorMaterial
          blur={[0, 0]}
          resolution={1024}
          mixBlur={0.1}
          mixStrength={1.6}
          roughness={0.18}
          depthScale={1.2}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          vertexColors
          metalness={0.05}
          mirror={0.72}
        />
      </mesh>

      {/* 波光粼粼（低画质关闭） */}
      <WaterSparkle rx={rx} ry={ry} lowQuality={lowQuality} />

      {/* 岸边景观石（大/中/小三级，自然分布） */}
      {ROCKS.map((rock, i) => {
        const y = 0.5 * rock.s[1] - rock.sink;
        return (
          <mesh
            key={`rock${i}`}
            castShadow
            position={[Math.cos(rock.a) * rx * rock.r, y, Math.sin(rock.a) * ry * rock.r]}
            scale={rock.s}
          >
            {rock.angular ? (
              <dodecahedronGeometry args={[0.5, 0]} />
            ) : (
              <sphereGeometry args={[0.5, 18, 14]} />
            )}
            <meshStandardMaterial
              color={rock.color}
              roughness={0.9}
              flatShading={rock.angular}
            />
          </mesh>
        );
      })}

      {/* 岸边草丛 */}
      {GRASS.map((g, i) => (
        <group key={`g${i}`} position={[Math.cos(g.a) * rx * g.r, 0, Math.sin(g.a) * ry * g.r]}>
          <mesh position={[0, 0.06 * g.s, 0]}>
            <coneGeometry args={[0.05 * g.s, 0.13 * g.s, 6]} />
            <meshStandardMaterial color="#5B8A3C" roughness={0.9} />
          </mesh>
        </group>
      ))}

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
