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

// 飘落银杏叶（-y 下落）
function FallingLeaves({
  count,
  texture,
  bounds,
}: {
  count: number;
  texture: THREE.Texture;
  bounds: { x: number; z: number; y: number };
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const data = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() * 2 - 1) * bounds.x,
        z: (Math.random() * 2 - 1) * bounds.z,
        y: Math.random() * bounds.y,
        vx: (Math.random() - 0.5) * 0.3,
        vz: (Math.random() - 0.5) * 0.3,
        vy: -(0.2 + Math.random() * 0.35),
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
      d.y += d.vy * delta;
      d.x += d.vx * delta + Math.sin(t * 1.5 + d.phase) * 0.0012;
      d.z += d.vz * delta;
      d.rx += d.vr * delta;
      d.rz += d.vr * delta;
      if (d.y < 0.04) {
        d.y = bounds.y;
        d.x = (Math.random() * 2 - 1) * bounds.x;
        d.z = (Math.random() * 2 - 1) * bounds.z;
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

// 地面散落落叶（平躺草坪）
function GroundLeaves({
  count,
  texture,
  bounds,
}: {
  count: number;
  texture: THREE.Texture;
  bounds: { x: number; z: number };
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) {
      dummy.position.set((Math.random() * 2 - 1) * bounds.x, 0.035, (Math.random() * 2 - 1) * bounds.z);
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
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
function PondLeaves({
  count,
  texture,
  position,
  radius,
}: {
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
      dummy.position.set(position[0] + Math.cos(a) * r, 0.045, position[2] + Math.sin(a) * r);
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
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

      {/* 草坪底座（水平，y=0） */}
      <mesh receiveShadow position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5, 3.4]} />
        <meshStandardMaterial color={config.groundColor} roughness={0.95} />
      </mesh>
      <mesh receiveShadow position={[-0.8, 0.005, 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.9, 20]} />
        <meshStandardMaterial color={config.groundColor2} roughness={0.95} transparent opacity={0.5} />
      </mesh>
      <mesh receiveShadow position={[1.3, 0.005, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.1, 20]} />
        <meshStandardMaterial color={config.groundColor2} roughness={0.95} transparent opacity={0.4} />
      </mesh>

      {/* 喻家山（背景） */}
      <mesh position={[-0.9, 0.16, -1.7]} scale={[1.6, 0.4, 0.5]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#4E8A57" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0.1, 0.14, -1.8]} scale={[1.8, 0.42, 0.55]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#4E8A57" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[1.1, 0.15, -1.7]} scale={[1.3, 0.38, 0.45]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#5B9A63" flatShading roughness={0.9} />
      </mesh>

      {/* 池塘（左） */}
      <group position={[-1.5, 0, -0.3]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
          <circleGeometry args={[0.62, 24]} />
          <meshStandardMaterial color="#4A5A52" roughness={0.9} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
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
        {[
          [0.2, 0.35],
          [0.02, 0.12],
          [-0.18, -0.1],
          [-0.34, -0.3],
        ].map(([x, z], i) => (
          <mesh key={i} castShadow position={[x, 0.05, z]}>
            <cylinderGeometry args={[0.07, 0.09, 0.06, 12]} />
            <meshStandardMaterial color="#8F9188" roughness={0.85} />
          </mesh>
        ))}
        <PondLeaves count={8} texture={leafTexture} position={[0, 0, 0]} radius={0.5} />
      </group>

      {/* 亭子（池塘左后，放大） */}
      <Pavilion position={[-1.75, 0, -0.95]} />

      {/* 校史馆（最后方、最高，放大） */}
      <Museum position={[0.5, 0, -1.25]} />

      {/* 银杏树：池塘周边 */}
      <GinkgoTree position={[-0.95, 0, 0.3]} scale={1.05} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[-2.1, 0, -0.4]} scale={0.85} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[-1.25, 0, -1.0]} scale={0.7} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 银杏树：右侧 */}
      <GinkgoTree position={[1.4, 0, -0.5]} scale={1.1} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[1.85, 0, 0.15]} scale={0.85} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[1.5, 0, 0.72]} scale={0.7} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 校史馆两侧树 */}
      <GinkgoTree position={[-1.1, 0, -1.6]} scale={0.8} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[2.0, 0, -1.5]} scale={0.8} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 落叶系统 */}
      <FallingLeaves count={60} texture={leafTexture} bounds={{ x: 2.4, z: 1.6, y: 1.8 }} />
      <GroundLeaves count={90} texture={leafTexture} bounds={{ x: 2.3, z: 1.5 }} />
    </group>
  );
}
