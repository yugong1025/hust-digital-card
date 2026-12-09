import * as THREE from "three";

// 树根轻微隆起（银杏树位置）
const TREE_SPOTS: [number, number][] = [
  [-2.35, 0.2],
  [-2.2, -0.5],
  [-1.3, -1.75],
  [2.0, 0.45],
  [1.9, -0.25],
  [2.15, -1.6],
];

function treeMound(x: number, z: number): number {
  let h = 0;
  for (const [tx, tz] of TREE_SPOTS) {
    const d = Math.hypot(x - tx, z - tz) / 0.45;
    h += 0.03 * Math.max(0, 1 - d);
  }
  return h;
}

// 非常轻微的不规则起伏
function subtleNoise(x: number, z: number): number {
  return 0.012 * Math.sin(x * 1.7 + 1.3) * Math.cos(z * 1.9 + 0.7) + 0.008 * Math.sin(x * 3.1 - z * 2.3);
}

// 地势起伏：柔和、连续，幅度控制在短边（3.4）的约 1.5% 以内
export function terrainHeight(x: number, z: number): number {
  let h = 0;

  // 最左侧略高（x<-0.4 往左 +0.05）
  if (x < -0.4) h += 0.05 * Math.min(1, (-x - 0.4) / 2.1);

  // 最右侧略升（x>0.7 往右 +0.04）
  if (x > 0.7) h += 0.04 * Math.min(1, (x - 0.7) / 1.8);

  // 水池附近轻微凹陷（-0.05）
  const pondD = Math.hypot((x + 1.2) / 1.15, (z - 0.4) / 0.9);
  h -= 0.05 * Math.max(0, 1 - pondD);

  // 校史馆前轻微低洼（-0.06）+ 微小波浪
  const frontD = Math.hypot((x - 0.5) / 1.6, (z + 0.25) / 1.1);
  const front = Math.max(0, 1 - frontD);
  h -= 0.06 * front;
  h += 0.012 * Math.sin(x * 5.5 + z * 3.0) * front;

  // 树根隆起 + 轻微起伏
  h += treeMound(x, z);
  h += subtleNoise(x, z);

  return h;
}

// 是否在水池内（不种草/绒毛，椭圆匹配池塘轮廓 rx0.85/ry0.52 + 岸线余量）
export function inPond(x: number, z: number): boolean {
  const dx = (x + 1.2) / 0.98;
  const dz = (z - 0.4) / 0.62;
  return dx * dx + dz * dz < 1;
}

// 生成带地势起伏的地面网格（5×3.4，y-up），yOffset 用于绒毛层逐层抬高
export function createTerrainGeometry(
  yOffset = 0,
  segW = 80,
  segD = 56,
  skipPond = false,
): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(5, 3.4, segW, segD);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const worldX = pos.getX(i);
    const worldZ = -pos.getY(i); // rotateX(-π/2) 后 z = -y
    let h = terrainHeight(worldX, worldZ) + yOffset;
    if (skipPond && inPond(worldX, worldZ)) h = -0.6; // 水池处下沉，隐藏绒毛避免湖水变绿
    pos.setZ(i, h);
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}
