"use client";

import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, GradientTexture } from "@react-three/drei";
import { useRouter } from "next/navigation";
import { DoubleSide, type Group } from "three";

const CARD_W = 3;
const CARD_H = 1.9;

type Vec3 = [number, number, number];

// 背景剪影（喻家山）
function Mountain({
  position,
  rx,
  ry,
  opacity = 1,
}: {
  position: Vec3;
  rx: number;
  ry: number;
  opacity?: number;
}) {
  return (
    <mesh position={position} scale={[rx, ry, 0.22]}>
      <sphereGeometry args={[0.5, 24, 16]} />
      <meshBasicMaterial color="#12356B" transparent opacity={opacity} />
    </mesh>
  );
}

// 梧桐树
function PlaneTree({
  position,
  scale = 1,
  autumn = false,
}: {
  position: Vec3;
  scale?: number;
  autumn?: boolean;
}) {
  const canopy = autumn ? "#C9A227" : "#3E7D44";
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.05, 0.09, 0.6, 8]} />
        <meshStandardMaterial color="#7A5C43" />
      </mesh>
      <mesh position={[0, 0.66, 0]} scale={[1, 0.82, 1]}>
        <sphereGeometry args={[0.28, 16, 12]} />
        <meshStandardMaterial color={canopy} />
      </mesh>
    </group>
  );
}

// 红色钢架细梁
function Beam({
  position,
  size,
  rotation = [0, 0, 0],
  color = "#C0392B",
}: {
  position: Vec3;
  size: Vec3;
  rotation?: Vec3;
  color?: string;
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} />
    </mesh>
  );
}

// 校史馆：红砖两层楼 + 红色钢架拱（还原真实样貌）
function HistoryMuseum({ position }: { position: Vec3 }) {
  const brick = "#9A3B2A";
  const roof = "#6E7278";
  const window = "#E8ECF0";

  return (
    <group position={position}>
      {/* 主体建筑（红砖，两层） */}
      <mesh position={[0, 0.28, 0]}>
        <boxGeometry args={[1.4, 0.56, 0.3]} />
        <meshStandardMaterial color={brick} />
      </mesh>
      {/* 灰瓦屋顶 */}
      <mesh position={[0, 0.6, 0]}>
        <boxGeometry args={[1.46, 0.09, 0.34]} />
        <meshStandardMaterial color={roof} />
      </mesh>

      {/* 上排小窗 */}
      {[-0.52, -0.26, 0, 0.26, 0.52].map((x) => (
        <mesh key={`u${x}`} position={[x, 0.48, 0.151]}>
          <planeGeometry args={[0.09, 0.07]} />
          <meshBasicMaterial color={window} />
        </mesh>
      ))}
      {/* 下排高窗 */}
      {[-0.42, -0.14, 0.14, 0.42].map((x) => (
        <mesh key={`l${x}`} position={[x, 0.16, 0.151]}>
          <planeGeometry args={[0.11, 0.18]} />
          <meshBasicMaterial color={window} />
        </mesh>
      ))}
      {/* 中央玻璃门 */}
      <mesh position={[0, 0.08, 0.151]}>
        <planeGeometry args={[0.2, 0.3]} />
        <meshBasicMaterial color="#BFCEDD" />
      </mesh>

      {/* 红色钢架拱（建筑前方） */}
      <group position={[0, 0, 0.2]}>
        {/* 中央门柱 */}
        <Beam position={[-0.16, 0.37, 0]} size={[0.03, 0.74, 0.03]} />
        <Beam position={[0.16, 0.37, 0]} size={[0.03, 0.74, 0.03]} />
        {/* 门楣横梁 */}
        <Beam position={[0, 0.74, 0]} size={[0.35, 0.03, 0.03]} />
        {/* 山墙尖顶（两根斜梁） */}
        <Beam position={[-0.08, 0.84, 0]} size={[0.26, 0.03, 0.03]} rotation={[0, 0, 0.93]} />
        <Beam position={[0.08, 0.84, 0]} size={[0.26, 0.03, 0.03]} rotation={[0, 0, -0.93]} />
        {/* 两侧立柱 */}
        <Beam position={[-0.42, 0.31, 0]} size={[0.03, 0.62, 0.03]} />
        <Beam position={[-0.64, 0.25, 0]} size={[0.03, 0.5, 0.03]} />
        <Beam position={[0.42, 0.31, 0]} size={[0.03, 0.62, 0.03]} />
        <Beam position={[0.64, 0.25, 0]} size={[0.03, 0.5, 0.03]} />
        {/* 斜撑（侧柱顶 → 中央） */}
        <Beam position={[-0.29, 0.52, 0]} size={[0.3, 0.03, 0.03]} rotation={[0, 0, -0.5]} />
        <Beam position={[0.29, 0.52, 0]} size={[0.3, 0.03, 0.03]} rotation={[0, 0, 0.5]} />

        {/* 圆形校徽 */}
        <mesh position={[0, 0.98, 0.02]}>
          <circleGeometry args={[0.11, 24]} />
          <meshBasicMaterial color="#1E4FD8" />
        </mesh>
        <mesh position={[0, 0.98, 0.025]}>
          <circleGeometry args={[0.075, 24]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>

        {/* 竖排校名（示意，白色方块列） */}
        {[0.3, 0.2, 0.1].map((y, i) => (
          <mesh key={`sl${i}`} position={[-0.16, y, 0.02]}>
            <planeGeometry args={[0.07, 0.07]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
        ))}
        {[0.3, 0.2, 0.1].map((y, i) => (
          <mesh key={`sr${i}`} position={[0.16, y, 0.02]}>
            <planeGeometry args={[0.07, 0.07]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// 南大门：棕色纪念碑石牌 + 旗杆红旗 + 白色雕像（简化）
function SouthGate({ position }: { position: Vec3 }) {
  return (
    <group position={position}>
      {/* 纪念碑石牌 */}
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[0.9, 0.16, 0.1]} />
        <meshStandardMaterial color="#8B5A3C" />
      </mesh>
      {/* 金色校名（示意） */}
      <mesh position={[0, 0.1, 0.052]}>
        <planeGeometry args={[0.56, 0.05]} />
        <meshBasicMaterial color="#D9B44A" />
      </mesh>

      {/* 旗杆 */}
      <mesh position={[0.6, 0.3, -0.02]}>
        <cylinderGeometry args={[0.012, 0.012, 0.6, 8]} />
        <meshStandardMaterial color="#C9CDD3" />
      </mesh>
      {/* 红旗 */}
      <mesh position={[0.69, 0.52, -0.02]}>
        <planeGeometry args={[0.17, 0.11]} />
        <meshBasicMaterial color="#D32F2F" side={DoubleSide} />
      </mesh>

      {/* 白色雕像（简化，纪念碑后方） */}
      <group position={[0, 0.32, -0.1]}>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.06, 0.08, 0.1, 12]} />
          <meshStandardMaterial color="#F5F5F0" />
        </mesh>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.035, 0.045, 0.14, 12]} />
          <meshStandardMaterial color="#F5F5F0" />
        </mesh>
        <mesh position={[0, 0.27, 0]}>
          <sphereGeometry args={[0.03, 12, 10]} />
          <meshStandardMaterial color="#F5F5F0" />
        </mesh>
      </group>
    </group>
  );
}

function Card({ flipped, onFlip }: { flipped: boolean; onFlip: () => void }) {
  const group = useRef<Group>(null);
  const target = useRef(0);

  useEffect(() => {
    target.current = flipped ? Math.PI : 0;
  }, [flipped]);

  useFrame(() => {
    if (group.current) {
      group.current.rotation.y += (target.current - group.current.rotation.y) * 0.12;
    }
  });

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        onFlip();
      }}
    >
      {/* 背景天空（校色蓝渐变） */}
      <mesh>
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshBasicMaterial>
          <GradientTexture
            stops={[0, 0.55, 1]}
            colors={["#0B2A6B", "#2F6FED", "#8EC5FC"]}
            size={512}
          />
        </meshBasicMaterial>
      </mesh>

      {/* 喻家山背景剪影 */}
      <Mountain position={[-0.6, 0.08, 0.03]} rx={1.8} ry={0.55} opacity={0.85} />
      <Mountain position={[0.3, 0.0, 0.03]} rx={1.6} ry={0.6} opacity={0.7} />
      <Mountain position={[1.05, 0.05, 0.03]} rx={1.2} ry={0.5} opacity={0.6} />

      {/* 校史馆（主景，立在纸面） */}
      <HistoryMuseum position={[0, -0.85, 0.12]} />

      {/* 南大门（前景入口） */}
      <SouthGate position={[0, -0.92, 0.42]} />

      {/* 梧桐树（前景夹道） */}
      <PlaneTree position={[-1.3, -0.85, 0.4]} scale={0.95} />
      <PlaneTree position={[-0.95, -0.88, 0.45]} scale={0.7} autumn />
      <PlaneTree position={[0.95, -0.88, 0.45]} scale={0.72} />
      <PlaneTree position={[1.3, -0.85, 0.4]} scale={0.95} autumn />

      {/* 背面：浅色展示台占位 */}
      <mesh rotation={[0, Math.PI, 0]} position={[0, 0, -0.02]}>
        <planeGeometry args={[CARD_W, CARD_H]} />
        <meshStandardMaterial color="#E9F0FE" />
      </mesh>
    </group>
  );
}

export default function FlipCard() {
  const [flipped, setFlipped] = useState(false);
  const router = useRouter();

  return (
    <div className="relative h-full w-full">
      <Canvas camera={{ position: [0.9, 0.6, 4.4], fov: 45 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 5, 4]} intensity={1.3} />
        <directionalLight position={[-3, 2, 3]} intensity={0.35} color="#BFD8FF" />
        <Card flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
        <OrbitControls enablePan={false} target={[0, -0.08, 0]} />
      </Canvas>

      {/* 正面：昵称 + 二维码占位 */}
      {!flipped && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-[22%] -translate-x-1/2 select-none whitespace-nowrap text-lg font-semibold text-white drop-shadow">
            华科学子 · 昵称
          </div>
          <div className="absolute bottom-[20%] right-[22%] flex flex-col items-center gap-1">
            <div className="h-16 w-16 rounded bg-white" />
            <div className="whitespace-nowrap text-[10px] text-white/90">二维码占位</div>
          </div>
        </div>
      )}

      {/* 背面：进入展示台入口 */}
      {flipped && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <button
            onClick={() => router.push("/showcase")}
            className="pointer-events-auto whitespace-nowrap rounded-full bg-[#2F6FED] px-6 py-3 text-base font-semibold text-white shadow-lg transition hover:bg-[#1E5BD8]"
          >
            进入展示台
          </button>
        </div>
      )}
    </div>
  );
}
