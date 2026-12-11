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

// 水面波光：小白点随机闪烁（useFrame 动画，低画质关闭）
function Sparkles({ rx, ry, count = 36 }: { rx: number; ry: number; count?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const geom = useMemo(() => {
    const g = new THREE.CircleGeometry(1, 8);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const data = useMemo(() => {
    const pts: { x: number; z: number; phase: number; speed: number; size: number }[] = [];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random());
      pts.push({
        x: Math.cos(a) * rx * r * 0.75,
        z: Math.sin(a) * ry * r * 0.75,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 2.2,
        size: 0.006 + Math.random() * 0.014,
      });
    }
    return pts;
  }, [rx, ry, count]);

  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    data.forEach((p, i) => {
      const tw = Math.sin(t * p.speed + p.phase);
      const s = tw > 0.1 ? p.size * (0.4 + tw * 0.6) : p.size * 0.15;
      dummy.position.set(p.x, 0.045, p.z);
      dummy.scale.set(s, s, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[geom, undefined, count]} frustumCulled={false}>
      <meshBasicMaterial color="#FFFFFF" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
    </instancedMesh>
  );
}

// 程序化水面法线贴图（多层正弦波，tileable，供 MeshReflectorMaterial distortion 用）
function createWaterNormalTexture(size = 128): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const h = (x: number, y: number) =>
    Math.sin((x / size) * Math.PI * 2 * 4) * Math.cos((y / size) * Math.PI * 2 * 4) * 0.5 +
    Math.sin((x / size) * Math.PI * 2 * 9 + (y / size) * Math.PI * 2 * 5) * 0.25 +
    Math.sin((x / size) * Math.PI * 2 * 2 - (y / size) * Math.PI * 2 * 3) * 0.6;
  const strength = 1.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hx = h(x + 1, y) - h(x - 1, y);
      const hy = h(x, y + 1) - h(x, y - 1);
      const nx = -hx * strength;
      const ny = -hy * strength;
      const len = Math.sqrt(nx * nx + ny * ny + 1);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx / len) * 127 + 128);
      data[idx + 1] = Math.round((ny / len) * 127 + 128);
      data[idx + 2] = Math.round(127 + 128 / len);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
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
  const normalMap = useMemo(() => createWaterNormalTexture(), []);

  // 动态波纹：滚动法线贴图
  useFrame((state) => {
    if (!normalMap) return;
    normalMap.offset.x = state.clock.elapsedTime * 0.02;
    normalMap.offset.y = state.clock.elapsedTime * 0.014;
  });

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
          distortionMap={normalMap}
          distortion={0.35}
        />
      </mesh>

      {/* 波光粼粼（低画质关闭） */}
      {!lowQuality && <Sparkles rx={rx} ry={ry} />}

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
