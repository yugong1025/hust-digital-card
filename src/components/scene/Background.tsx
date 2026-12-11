"use client";

import { useMemo } from "react";
import * as THREE from "three";

// 天空渐变（浅蓝 → 暖金）
function createSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 2;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#A9CDEF"); // 顶部浅蓝
  grad.addColorStop(0.55, "#C8DCEF");
  grad.addColorStop(0.85, "#EAD9B0"); // 近地平线暖金
  grad.addColorStop(1, "#F2DBA8");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 秋日森林背景：天空渐变球 + 远景森林轮廓 + 柔和山体
export function Background() {
  const skyTex = useMemo(() => createSkyTexture(), []);

  // 远景森林（低多边形环，浓雾下呈剪影）
  const forest = useMemo(() => {
    const items: { x: number; z: number; h: number; r: number }[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 + (i % 3) * 0.04;
      const rad = 14 + (i % 4) * 0.8;
      items.push({
        x: Math.cos(a) * rad,
        z: Math.sin(a) * rad,
        h: 2.5 + (i % 5) * 0.6,
        r: 0.9 + (i % 3) * 0.3,
      });
    }
    return items;
  }, []);

  // 远山（柔和轮廓）
  const mountains = useMemo(() => {
    const items: { x: number; z: number; h: number; r: number }[] = [];
    const peaks = [
      { a: 0.4, r: 18, h: 5, w: 6 },
      { a: 2.0, r: 19, h: 4, w: 7 },
      { a: 3.6, r: 18, h: 4.5, w: 5 },
      { a: 5.0, r: 20, h: 3.5, w: 6 },
    ];
    for (const p of peaks) {
      items.push({ x: Math.cos(p.a) * p.r, z: Math.sin(p.a) * p.r, h: p.h, r: p.w });
    }
    return items;
  }, []);

  return (
    <group>
      {/* 天空渐变球（不参与雾） */}
      <mesh>
        <sphereGeometry args={[40, 16, 16]} />
        <meshBasicMaterial map={skyTex} side={THREE.BackSide} fog={false} />
      </mesh>

      {/* 远景森林轮廓 */}
      {forest.map((f, i) => (
        <mesh key={`f${i}`} position={[f.x, -0.5, f.z]}>
          <coneGeometry args={[f.r, f.h, 6]} />
          <meshStandardMaterial color="#4A7050" flatShading roughness={1} />
        </mesh>
      ))}

      {/* 远山 */}
      {mountains.map((m, i) => (
        <mesh key={`m${i}`} position={[m.x, -0.6, m.z]}>
          <coneGeometry args={[m.r, m.h, 7]} />
          <meshStandardMaterial color="#8A9A88" flatShading roughness={1} />
        </mesh>
      ))}
    </group>
  );
}
