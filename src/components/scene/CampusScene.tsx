"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, MeshReflectorMaterial } from "@react-three/drei";
import * as THREE from "three";
import { SEASONS, DEFAULT_SEASON } from "./seasons";
import { createGinkgoLeafTexture } from "./leafTexture";
import { GinkgoTree } from "./GinkgoTree";
import { Museum } from "./Museum";
import { Pavilion } from "./Pavilion";

const config = SEASONS[DEFAULT_SEASON];

// 飘落银杏叶（InstancedMesh 动画）
function FallingLeaves({
  count,
  texture,
  bounds,
}: {
  count: number;
  texture: THREE.Texture;
  bounds: { x: number; y: number; z: number };
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() * 2 - 1) * bounds.x,
        y: (Math.random() * 2 - 1) * bounds.y,
        z: Math.random() * bounds.z,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        vz: -(0.2 + Math.random() * 0.35),
        rx: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 2.5,
        phase: Math.random() * Math.PI * 2,
      })),
    [count, bounds],
  );

  useFrame((state, delta) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const d = data[i];
      d.z += d.vz * delta;
      d.x += d.vx * delta + Math.sin(t * 1.5 + d.phase) * 0.0012;
      d.y += d.vy * delta;
      d.rx += d.vr * delta;
      d.rz += d.vr * delta;
      if (d.z < 0.04) {
        d.z = bounds.z;
        d.x = (Math.random() * 2 - 1) * bounds.x;
        d.y = (Math.random() * 2 - 1) * bounds.y;
      }
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(d.rx, 0, d.rz);
      dummy.scale.setScalar(0.6 + (i % 3) * 0.2);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <planeGeometry args={[0.11, 0.11]} />
      <meshStandardMaterial
        map={texture}
        transparent
        alphaTest={0.3}
        side={THREE.DoubleSide}
        roughness={0.7}
      />
    </instancedMesh>
  );
}

// 地面散落落叶
function GroundLeaves({
  count,
  texture,
  bounds,
}: {
  count: number;
  texture: THREE.Texture;
  bounds: { x: number; y: number };
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) {
      dummy.position.set((Math.random() * 2 - 1) * bounds.x, (Math.random() * 2 - 1) * bounds.y, 0.035);
      dummy.rotation.set(0, 0, Math.random() * Math.PI * 2);
      dummy.scale.setScalar(0.5 + Math.random() * 0.6);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [dummy, count, bounds]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <planeGeometry args={[0.12, 0.12]} />
      <meshStandardMaterial
        map={texture}
        transparent
        alphaTest={0.3}
        side={THREE.DoubleSide}
        roughness={0.8}
      />
    </instancedMesh>
  );
}

// 水上漂浮落叶
function PondLeaves({ count, texture, position, radius }: {
  count: number;
  texture: THREE.Texture;
  position: [number, number, number];
  radius: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius * 0.8;
      dummy.position.set(position[0] + Math.cos(a) * r, position[1] + Math.sin(a) * r, 0.045);
      dummy.rotation.set(0, 0, Math.random() * Math.PI * 2);
      dummy.scale.setScalar(0.5 + Math.random() * 0.4);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [dummy, count, position, radius]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <planeGeometry args={[0.1, 0.1]} />
      <meshStandardMaterial
        map={texture}
        transparent
        alphaTest={0.3}
        side={THREE.DoubleSide}
        roughness={0.6}
      />
    </instancedMesh>
  );
}

export function CampusScene() {
  const leafTexture = useMemo(() => createGinkgoLeafTexture(config.ginkgoLeafColors[0]), []);

  return (
    <group>
      {/* 光照 */}
      <Environment preset={config.environmentPreset} />
      <ambientLight intensity={config.ambientIntensity} />
      <directionalLight
        castShadow
        position={config.sunPosition}
        intensity={config.sunIntensity}
        color={config.sunColor}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={0.5}
        shadow-camera-far={20}
        shadow-bias={-0.0004}
      />
      <fog attach="fog" args={[config.fogColor, config.fogNear, config.fogFar]} />

      {/* 草坪底座（秋季色调） */}
      <mesh receiveShadow position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5, 3.4]} />
        <meshStandardMaterial color={config.groundColor} roughness={0.95} />
      </mesh>
      {/* 草坪色斑（增强真实感） */}
      <mesh receiveShadow position={[-0.8, 0.5, 0.005]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.9, 20]} />
        <meshStandardMaterial color={config.groundColor2} roughness={0.95} transparent opacity={0.5} />
      </mesh>
      <mesh receiveShadow position={[1.3, -0.6, 0.005]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.1, 20]} />
        <meshStandardMaterial color={config.groundColor2} roughness={0.95} transparent opacity={0.4} />
      </mesh>

      {/* 池塘（左） */}
      <group position={[-1.5, -0.3, 0]}>
        {/* 塘底（深色） */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.005]}>
          <circleGeometry args={[0.62, 24]} />
          <meshStandardMaterial color="#4A5A52" roughness={0.9} />
        </mesh>
        {/* 水面（真实反射 + 波纹模糊） */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.035]}>
          <circleGeometry args={[0.56, 24]} />
          <MeshReflectorMaterial
            blur={[300, 100]}
            resolution={512}
            mixBlur={0.85}
            mixStrength={2.5}
            roughness={0.35}
            depthScale={1.2}
            color={config.waterColor}
            metalness={0.3}
            mirror={0.6}
          />
        </mesh>
        {/* 踏石（通向亭子） */}
        {[
          [0.2, 0.35],
          [0.02, 0.12],
          [-0.18, -0.1],
          [-0.34, -0.3],
        ].map(([x, y], i) => (
          <mesh key={i} castShadow position={[x, y, 0.05]}>
            <cylinderGeometry args={[0.07, 0.09, 0.06, 12]} />
            <meshStandardMaterial color="#8F9188" roughness={0.85} />
          </mesh>
        ))}
        <PondLeaves count={8} texture={leafTexture} position={[0, 0, 0]} radius={0.5} />
      </group>

      {/* 亭子（池塘左后） */}
      <Pavilion position={[-1.55, -0.72, 0]} />

      {/* 校史馆（最后方、最高） */}
      <Museum position={[0.55, -1.25, 0]} />

      {/* 银杏树：池塘周边 */}
      <GinkgoTree position={[-0.95, 0.22, 0]} scale={1.05} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[-2.1, -0.4, 0]} scale={0.85} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[-1.25, -0.95, 0]} scale={0.7} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 银杏树：右侧 */}
      <GinkgoTree position={[1.4, -0.5, 0]} scale={1.1} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[1.85, 0.15, 0]} scale={0.85} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[1.5, 0.72, 0]} scale={0.7} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 校史馆两侧树 */}
      <GinkgoTree position={[-0.35, -1.5, 0]} scale={0.8} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[1.5, -1.45, 0]} scale={0.8} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 落叶系统 */}
      <FallingLeaves count={60} texture={leafTexture} bounds={{ x: 2.4, y: 1.6, z: 1.8 }} />
      <GroundLeaves count={90} texture={leafTexture} bounds={{ x: 2.3, y: 1.5 }} />
    </group>
  );
}
