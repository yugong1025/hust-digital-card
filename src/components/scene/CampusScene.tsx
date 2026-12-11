"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import * as THREE from "three";
import { SEASONS, DEFAULT_SEASON } from "./seasons";
import { createGinkgoLeafTexture } from "./leafTexture";
import { GinkgoTree } from "./GinkgoTree";
import { GreenTree } from "./GreenTree";
import { Museum } from "./Museum";
import { Pavilion } from "./Pavilion";
import { Pond } from "./Pond";
import { Vegetation, type QrGrid } from "./Vegetation";
import { ForestLayer } from "./ForestLayer";
import { Background } from "./Background";
import { WetlandPlants } from "./WetlandPlants";
import { createTerrainGeometry, terrainHeight, createIslandBaseGeometry } from "./terrain";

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

// 地面散落落叶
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

export function CampusScene({ flowerGrid, lowQuality = false }: { flowerGrid?: QrGrid | null; lowQuality?: boolean }) {
  const leafTexture = useMemo(() => createGinkgoLeafTexture(config.ginkgoLeafColors[0]), []);
  const terrainGeom = useMemo(() => createTerrainGeometry(), []);
  const soilGeom = useMemo(() => createIslandBaseGeometry(0.26), []);

  return (
    <group>
      {/* 秋日森林背景：天空渐变 + 远景森林 + 山体 */}
      <Background />

      {/* 光照：秋日方向光 + 天空/地面半球环境 + 低平光 */}
      <Environment files="/venice_sunset_1k.hdr" />
      <hemisphereLight args={["#BFD9EE", "#4A5A38", 0.5]} />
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
        shadow-normalBias={0.02}
      />
      {/* 侧逆光：提亮建筑/树冠轮廓，增加空间纵深 */}
      <directionalLight position={[3.5, 2.5, -4]} intensity={0.7} color="#BFD8FF" />
      <fog attach="fog" args={[config.fogColor, config.fogNear, config.fogFar]} />

      {/* 草坪底座（地势起伏） */}
      <mesh geometry={terrainGeom} receiveShadow>
        <meshStandardMaterial color={config.groundColor} roughness={0.95} />
      </mesh>
      {/* 悬浮岛底座（锥形收窄 + 三层土壤剖面顶点色） */}
      <mesh geometry={soilGeom} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>

      {/* 喻家山（背景，随地形） */}
      <mesh position={[-0.9, terrainHeight(-0.9, -1.75) + 0.15, -1.75]} scale={[1.6, 0.4, 0.5]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#4E8A57" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[0.1, terrainHeight(0.1, -1.85) + 0.15, -1.85]} scale={[1.8, 0.42, 0.55]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#4E8A57" flatShading roughness={0.9} />
      </mesh>
      <mesh position={[1.1, terrainHeight(1.1, -1.75) + 0.15, -1.75]} scale={[1.3, 0.38, 0.45]}>
        <icosahedronGeometry args={[0.5, 0]} />
        <meshStandardMaterial color="#5B9A63" flatShading roughness={0.9} />
      </mesh>

      {/* 池塘（左前方，独立自然池塘，随地形下沉） */}
      <Pond position={[-1.2, terrainHeight(-1.2, 0.4), 0.4]} rx={0.85} ry={0.52} leafTexture={leafTexture} lowQuality={lowQuality} />

      {/* 亭子（左后方，独立陆地，随地形抬升） */}
      <Pavilion position={[-1.9, terrainHeight(-1.9, -1.15), -1.15]} />

      {/* 校史馆（最后方、最高，随地形） */}
      <Museum position={[0.5, terrainHeight(0.5, -1.25), -1.25]} />

      {/* 银杏树：疏植、不遮挡建筑，随地形 */}
      <GinkgoTree position={[-2.35, terrainHeight(-2.35, 0.2), 0.2]} scale={0.9} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[-2.2, terrainHeight(-2.2, -0.5), -0.5]} scale={0.7} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[-1.3, terrainHeight(-1.3, -1.75), -1.75]} scale={0.8} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[2.05, terrainHeight(2.05, 0.3), 0.3]} scale={0.8} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[1.98, terrainHeight(1.98, -0.35), -0.35]} scale={0.74} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />
      <GinkgoTree position={[2.2, terrainHeight(2.2, -1.5), -1.5]} scale={0.7} leafTexture={leafTexture} leafColors={config.ginkgoLeafColors} />

      {/* 绿叶树：点缀在角落/边缘，不挡亭子、校史馆正脸 */}
      <GreenTree position={[-2.42, terrainHeight(-2.42, -1.5), -1.5]} scale={0.72} />
      <GreenTree position={[2.42, terrainHeight(2.42, -1.58), -1.58]} scale={0.78} />
      <GreenTree position={[-2.4, terrainHeight(-2.4, 1.3), 1.3]} scale={0.68} />
      <GreenTree position={[2.42, terrainHeight(2.42, 1.3), 1.3]} scale={0.68} />

      {/* 右下角空地：草地 + 绒毛 + 灌木 + 二维码白花 */}
      <Vegetation flowerGrid={flowerGrid ?? null} />

      {/* 森林生态元素：蕨类 + 灌木 + 散落石块 */}
      <ForestLayer />

      {/* 湖边湿地植物：芦苇 + 高茎野花 */}
      <WetlandPlants />

      {/* 落叶系统（低画质下关闭） */}
      {!lowQuality && (
        <>
          <FallingLeaves count={40} texture={leafTexture} bounds={{ x: 2.4, z: 1.6, y: 1.8 }} />
          <GroundLeaves count={70} texture={leafTexture} bounds={{ x: 2.3, z: 1.5 }} />
        </>
      )}
    </group>
  );
}
