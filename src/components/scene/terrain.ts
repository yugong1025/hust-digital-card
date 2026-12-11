import * as THREE from "three";

// 平滑阶跃（连续缓坡过渡）
function smoothstep(edge0: number, edge1: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// 建筑基座平整（返回平整高度，或 null 表示非建筑区域）
export function buildingPlatform(x: number, z: number): number | null {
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

// 后方山脊高程（多峰高斯叠加 + 前缘淡出，山脚与主体地形自然衔接）
export function mountainHeight(x: number, z: number): number {
  let h = 0;
  // 山峰分布在后方两侧，中央留给校史馆/亭子（其基座保持平整）
  const peaks = [
    { x: -2.35, z: -1.5, h: 0.42, w: 0.5 },
    { x: -1.55, z: -1.6, h: 0.5, w: 0.55 },
    { x: 1.95, z: -1.52, h: 0.46, w: 0.55 },
    { x: 2.45, z: -1.45, h: 0.34, w: 0.45 },
  ];
  for (const p of peaks) {
    const d = Math.hypot((x - p.x) / p.w, (z - p.z) / (p.w * 0.5));
    h += p.h * Math.exp(-d * d);
  }
  // 前缘淡出：z 越靠后越高，到 z≈-0.9 归零（山脚与地表衔接，不侵入池塘/二维码/前景）
  const fade = smoothstep(-0.9, -1.7, z);
  return Math.max(0, h - 0.02) * fade;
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

  // 后方山脊（与主体地形连续，非独立平台）
  h += mountainHeight(x, z);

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

// 悬浮岛底座（侧壁随地形起伏 + 向下锥形收窄 + 三层土壤剖面顶点色 + 封闭底）
export function createIslandBaseGeometry(
  thickness = 0.26,
  taper = 0.85,
  seg = 40,
): THREE.BufferGeometry {
  const x0 = -2.5;
  const x1 = 2.5;
  const z0 = -1.7;
  const z1 = 1.7;
  const by = -thickness; // 底部（固定，支座贴附面）
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;

  // 三层土壤：表层深棕 / 主要棕褐 / 深层深棕
  const topsoil = new THREE.Color("#5D4230");
  const main = new THREE.Color("#7A5C43");
  const deep = new THREE.Color("#453224");

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const addWall = (pts: [number, number][]) => {
    const start = positions.length / 3;
    for (const [x, z] of pts) {
      const topY = terrainHeight(x, z);
      const thick = topY - by; // 该处实际厚度
      const midDepth = Math.min(0.14, thick * 0.5); // 主要土层深度（薄处按比例）
      const midY = topY - midDepth;
      const midTaper = taper + (1 - taper) * 0.55; // 中间层轻度收窄

      // 顶（全轮廓）/ 中（轻收窄）/ 底（收窄）
      positions.push(x, topY, z);
      positions.push(cx + (x - cx) * midTaper, midY, cz + (z - cz) * midTaper);
      positions.push(cx + (x - cx) * taper, by, cz + (z - cz) * taper);
      colors.push(...topsoil.toArray(), ...main.toArray(), ...deep.toArray());
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = start + i * 3;
      const b = start + (i + 1) * 3;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  };

  const wall = (pts: [number, number][]) => addWall(pts);
  const e0: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e0.push([x0, z0 + ((z1 - z0) * i) / seg]);
  wall(e0);
  const e1: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e1.push([x1, z1 - ((z1 - z0) * i) / seg]);
  wall(e1);
  const e2: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e2.push([x0 + ((x1 - x0) * i) / seg, z0]);
  wall(e2);
  const e3: [number, number][] = [];
  for (let i = 0; i <= seg; i++) e3.push([x1 - ((x1 - x0) * i) / seg, z1]);
  wall(e3);

  // 底部封口（收窄后的矩形，朝下）
  const b = positions.length / 3;
  const bx0 = cx + (x0 - cx) * taper;
  const bx1 = cx + (x1 - cx) * taper;
  const bz0 = cz + (z0 - cz) * taper;
  const bz1 = cz + (z1 - cz) * taper;
  positions.push(bx0, by, bz0, bx1, by, bz0, bx1, by, bz1, bx0, by, bz1);
  colors.push(...deep.toArray(), ...deep.toArray(), ...deep.toArray(), ...deep.toArray());
  indices.push(b, b + 2, b + 1, b, b + 3, b + 2);

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}