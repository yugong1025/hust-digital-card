import * as THREE from "three";

// 平滑阶跃（连续缓坡过渡）
function smoothstep(edge0: number, edge1: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 建筑基座平整（返回平整高度，或 null 表示非建筑区域）
function buildingPlatform(x: number, z: number): number | null {
  if (x > -0.75 && x < 1.75 && z > -1.6 && z < -0.9) return 0.25; // 校史馆基座
  if (Math.hypot(x + 1.9, z + 1.15) < 1.05) return 0.37; // 亭子高台
  return null;
}

// 树根轻微隆起（银杏树位置）
const TREE_SPOTS: [number, number][] = [
  [-2.35, 0.2],
  [-2.2, -0.5],
  [-1.3, -1.75],
  [2.05, 0.3],
  [1.98, -0.35],
  [2.2, -1.5],
];

function treeMound(x: number, z: number): number {
  let h = 0;
  for (const [tx, tz] of TREE_SPOTS) {
    const d = Math.hypot(x - tx, z - tz) / 0.45;
    h += 0.03 * Math.max(0, 1 - d);
  }
  return h;
}

// 校园地势（以总宽 W=5 为参照的比例高程，五区设计 + 平滑插值）
export function terrainHeight(x: number, z: number): number {
  // 建筑基座（校史馆 +0.25、亭子 +0.37 平整）
  const bp = buildingPlatform(x, z);
  if (bp !== null) return bp;

  let h = 0;

  // 后方建筑高地：从前景 z=0.25 向后 z=-1.3 平滑升高到 +0.25
  const backT = 1 - smoothstep(-1.3, 0.25, z);
  h += 0.25 * backT;

  // 亭子独立高台（在高地上局部再抬 +0.12，总约 +0.37）
  const pav = Math.hypot((x + 1.9) / 0.75, (z + 1.15) / 0.55);
  h += 0.12 * Math.max(0, 1 - smoothstep(0.75, 1.05, pav));

  // 池塘低洼区（平底盆地 -0.2，边缘平滑过渡，水面完整不被草地覆盖）
  const pondDist = Math.hypot((x + 1.2) / 1.1, (z - 0.4) / 0.85);
  h -= 0.2 * smoothstep(0.7, 1.0, pondDist);

  // 右侧自然小丘（+0.15）
  const hill = Math.hypot((x - 1.75) / 1.15, (z - 0.1) / 0.9);
  h += 0.15 * Math.max(0, 1 - hill);

  // 中央草坪缓丘（+0.09，缓慢起伏，避开池塘与二维码花区）
  const midHill = Math.hypot((x - 0.1) / 0.95, (z - 0.9) / 0.75);
  h += 0.09 * Math.max(0, 1 - smoothstep(0.5, 1.0, midHill));

  // 左前草坪缓丘（+0.1，前景层次）
  const leftHill = Math.hypot((x + 1.75) / 0.85, (z - 1.05) / 0.7);
  h += 0.1 * Math.max(0, 1 - smoothstep(0.5, 1.0, leftHill));

  // 树根隆起 + 极轻自然起伏
  h += treeMound(x, z);
  h += 0.006 * Math.sin(x * 1.7 + 1.3) * Math.cos(z * 1.9 + 0.7);

  return h;
}

// 是否在水池内（不种草/绒毛，椭圆匹配池塘轮廓 rx0.85/ry0.52 + 岸线余量）
export function inPond(x: number, z: number): boolean {
  const dx = (x + 1.2) / 0.98;
  const dz = (z - 0.4) / 0.62;
  return dx * dx + dz * dz < 1;
}

// 生成带地势起伏的地面网格（5×3.4，y-up）
export function createTerrainGeometry(segW = 80, segD = 56): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(5, 3.4, segW, segD);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const worldX = pos.getX(i);
    const worldZ = -pos.getY(i); // rotateX(-π/2) 后 z = -y
    pos.setZ(i, terrainHeight(worldX, worldZ));
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// 土壤侧壁 + 底部（地形块的立体体积，侧壁顶部随地形起伏）
export function createSoilSkirtGeometry(thickness: number, seg = 48): THREE.BufferGeometry {
  const x0 = -2.5;
  const x1 = 2.5;
  const z0 = -1.7;
  const z1 = 1.7;
  const by = -thickness;
  const positions: number[] = [];
  const indices: number[] = [];

  const addWall = (pts: [number, number][]) => {
    const start = positions.length / 3;
    for (const [x, z] of pts) {
      positions.push(x, terrainHeight(x, z), z); // 顶
      positions.push(x, by, z); // 底
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const t0 = start + i * 2;
      const b0 = t0 + 1;
      const t1 = start + (i + 1) * 2;
      const b1 = t1 + 1;
      indices.push(t0, b0, b1, t0, b1, t1);
    }
  };

  const ex0: [number, number][] = [];
  for (let i = 0; i <= seg; i++) ex0.push([x0, z0 + ((z1 - z0) * i) / seg]);
  addWall(ex0);
  const ex1: [number, number][] = [];
  for (let i = 0; i <= seg; i++) ex1.push([x1, z1 - ((z1 - z0) * i) / seg]);
  addWall(ex1);
  const ez0: [number, number][] = [];
  for (let i = 0; i <= seg; i++) ez0.push([x0 + ((x1 - x0) * i) / seg, z0]);
  addWall(ez0);
  const ez1: [number, number][] = [];
  for (let i = 0; i <= seg; i++) ez1.push([x1 - ((x1 - x0) * i) / seg, z1]);
  addWall(ez1);

  // 底部（朝下）
  const b = positions.length / 3;
  positions.push(x0, by, z0, x1, by, z0, x1, by, z1, x0, by, z1);
  indices.push(b, b + 2, b + 1, b, b + 3, b + 2);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}