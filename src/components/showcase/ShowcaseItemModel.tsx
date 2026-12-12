"use client";

import { Component, Suspense, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { SkeletonUtils } from "three-stdlib";

// 展品展示尺度（集中配置，不散落在组件中）
export const SHOWCASE_LAYOUT = {
  maxItems: 8,
  mainTarget: 1.2, // 主展品目标最大尺寸
  itemTarget: 0.8, // 普通展品目标最大尺寸
  minTarget: 0.4,
  maxTarget: 1.6,
  minSpacing: 0.55, // 展品中心最小间距
  groundY: 0.87, // 底座顶面高度（展品底部接触面）
} as const;

// 目标尺寸 clamp 到 [minTarget, maxTarget] 后按真实最大边求缩放（保持比例）
export function computeFitScale(maxDim: number, target: number): number {
  const desired = Math.min(SHOWCASE_LAYOUT.maxTarget, Math.max(SHOWCASE_LAYOUT.minTarget, target));
  return desired / (maxDim || 1);
}

// 单模型加载：克隆 useGLTF 缓存场景（共享几何/材质，不改缓存本身），
// 独立变换由外层 group 负责；组件卸载不 dispose 缓存资源。
function ModelInstance({ url, target }: { url: string; target: number }) {
  const { scene } = useGLTF(url);
  const inst = useMemo(() => {
    const clone = SkeletonUtils.clone(scene);
    // 骨骼模型包围球可能异常，禁用视锥剔除避免被误剔除
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).frustumCulled = false;
    });
    return clone;
  }, [scene]);
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(inst);
    if (box.isEmpty()) return { pos: [0, 0, 0] as [number, number, number], scale: 1 };
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const s = computeFitScale(maxDim, target);
    // 底部对齐 y=0、x/z 居中，保持原始比例
    return {
      pos: [-center.x * s, -box.min.y * s, -center.z * s] as [number, number, number],
      scale: s,
    };
  }, [inst, target]);
  // 克隆实例的几何/材质与 useGLTF 缓存共享，禁止 R3F 卸载时 dispose（保护共享缓存）
  return <primitive object={inst} position={fit.pos} scale={fit.scale} dispose={null} />;
}


function LoadingPlaceholder() {
  return (
    <mesh position={[0, 0.15, 0]}>
      <boxGeometry args={[0.28, 0.28, 0.28]} />
      <meshStandardMaterial color="#9CA3AF" transparent opacity={0.45} />
    </mesh>
  );
}

function FailedPlaceholder() {
  return (
    <group>
      <mesh position={[0, 0.15, 0]}>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
        <meshStandardMaterial color="#EF4444" transparent opacity={0.5} />
      </mesh>
      <mesh position={[0, 0.33, 0]}>
        <boxGeometry args={[0.07, 0.07, 0.07]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

// 单件加载失败不影响其他展品
export class ModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function ShowcaseItemModel({ url, target }: { url: string; target: number }) {
  return (
    <ModelErrorBoundary fallback={<FailedPlaceholder />}>
      <Suspense fallback={<LoadingPlaceholder />}>
        <ModelInstance url={url} target={target} />
      </Suspense>
    </ModelErrorBoundary>
  );
}
