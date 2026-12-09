import * as THREE from "three";

// 地势起伏：最左侧最高 → 水池附近凹陷 → 校史馆前最低（带波浪）→ 最右侧慢慢升高
export function terrainHeight(x: number, z: number): number {
  let h = 0;

  // 最左侧最高（x<-0.4 往左逐渐升到 +0.3）
  if (x < -0.4) h += 0.3 * Math.min(1, (-x - 0.4) / 2.1);

  // 最右侧慢慢升高（x>0.7 往右升到 +0.16）
  if (x > 0.7) h += 0.16 * Math.min(1, (x - 0.7) / 1.8);

  // 水池附近凹陷（最低平缓，-0.16）
  const pondD = Math.hypot((x + 1.2) / 1.15, (z - 0.4) / 0.9);
  h -= 0.16 * Math.max(0, 1 - pondD);

  // 校史馆前低洼（最低 -0.2）+ 小幅波浪状突起
  const frontD = Math.hypot((x - 0.5) / 1.6, (z + 0.25) / 1.1);
  const front = Math.max(0, 1 - frontD);
  h -= 0.2 * front;
  h += 0.04 * Math.sin(x * 5.5 + z * 3.0) * front;

  return h;
}

// 是否在水池内（不种草）
export function inPond(x: number, z: number): boolean {
  return Math.hypot(x + 1.2, z - 0.4) < 0.62;
}

// 生成带地势起伏的地面网格（5×3.4，y-up），yOffset 用于绒毛层逐层抬高
export function createTerrainGeometry(yOffset = 0, segW = 80, segD = 56): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(5, 3.4, segW, segD);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const worldX = pos.getX(i);
    const worldZ = -pos.getY(i); // rotateX(-π/2) 后 z = -y
    pos.setZ(i, terrainHeight(worldX, worldZ) + yOffset);
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}
