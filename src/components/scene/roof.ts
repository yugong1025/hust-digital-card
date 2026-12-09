import * as THREE from "three";

// 筒瓦几何：半圆柱壳（弧朝 +x 凸起、开口朝 -x），y 轴为长度方向
export function createTileGeometry(): THREE.CylinderGeometry {
  // radius 0.5, height 1, theta 0..π → 弧朝 +x 的半圆筒
  return new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, true, 0, Math.PI);
}

// 生成六角锥屋顶的筒瓦变换矩阵（6 面 × 固定 列×行 网格，尺寸统一、纵向叠瓦搭接）
// 返回矩阵：单位半圆筒 → 定位到坡面、沿坡定向、按瓦片尺寸缩放
export function buildRoofTileMatrices(
  radius: number,
  baseY: number,
  apexY: number,
  cols: number,
  rows: number,
): THREE.Matrix4[] {
  const matrices: THREE.Matrix4[] = [];
  const apex = new THREE.Vector3(0, apexY, 0);
  const height = apexY - baseY;
  const apothem = radius * Math.cos(Math.PI / 6); // 中心到边中点
  const slopeLen = Math.sqrt(height * height + apothem * apothem); // 坡面斜长
  const vStart = 0.25; // 顶点区域被上层顶/宝顶覆盖，从 vStart 开始
  const vRange = 1 - vStart;
  const dummy = new THREE.Object3D();

  for (let face = 0; face < 6; face++) {
    const a0 = (face / 6) * Math.PI * 2;
    const a1 = ((face + 1) / 6) * Math.PI * 2;
    const b0 = new THREE.Vector3(Math.cos(a0) * radius, baseY, Math.sin(a0) * radius);
    const b1 = new THREE.Vector3(Math.cos(a1) * radius, baseY, Math.sin(a1) * radius);

    const uAxis = new THREE.Vector3().subVectors(b1, b0).normalize(); // 横向（沿底边）
    const normal = new THREE.Vector3()
      .crossVectors(uAxis, new THREE.Vector3().subVectors(apex, b0))
      .normalize();
    const midFace = new THREE.Vector3().addVectors(b0, b1).multiplyScalar(0.5);
    if (normal.dot(new THREE.Vector3(midFace.x, 0, midFace.z)) < 0) normal.negate();

    const edgeLen = b0.distanceTo(b1);
    const tileW = (edgeLen / cols) * 0.92; // 统一瓦宽
    const tileRiseScale = tileW * 0.7; // scale.x，半圆筒半径0.5 → 实际弧高 = 0.5*scale.x ≈ 0.35*瓦宽
    const tileD = ((slopeLen * vRange) / rows) * 1.18; // 统一坡长，叠瓦搭接

    for (let row = 0; row < rows; row++) {
      const v = vStart + ((row + 0.5) / rows) * vRange;
      for (let col = 0; col < cols; col++) {
        const u = (col + 0.5) / cols;
        const k = face * rows * cols + row * cols + col;
        const j1 = hash01(k * 7.3 + 1.1);
        const j2 = hash01(k * 13.7 + 5.3);
        const j3 = hash01(k * 17.9 + 11.9);

        const basePt = new THREE.Vector3().lerpVectors(b0, b1, u);
        const pos = new THREE.Vector3().lerpVectors(apex, basePt, v);
        pos.addScaledVector(normal, 0.006 + j1 * 0.007); // 法向微浮（自然高差）
        pos.addScaledVector(uAxis, (j2 - 0.5) * 0.009); // 切向微偏移

        const vAxis = new THREE.Vector3().subVectors(apex, basePt).normalize(); // 坡向（底→顶）
        const negU = uAxis.clone().negate();

        dummy.position.copy(pos);
        dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(normal, vAxis, negU));
        dummy.scale.set(
          tileRiseScale * (0.96 + j3 * 0.08),
          tileD,
          tileW * (0.97 + j1 * 0.06),
        );
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
    }
  }
  return matrices;
}

// 屋脊线：沿 6 条棱（顶点→底角）的脊瓦，略高于棱线
export function buildRidgeMatrices(radius: number, baseY: number, apexY: number): THREE.Matrix4[] {
  const matrices: THREE.Matrix4[] = [];
  const apex = new THREE.Vector3(0, apexY, 0);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bv = new THREE.Vector3(Math.cos(a) * radius, baseY, Math.sin(a) * radius);
    const dir = new THREE.Vector3().subVectors(bv, apex);
    const len = dir.length();
    const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const mid = new THREE.Vector3().addVectors(apex, bv).multiplyScalar(0.5);
    mid.addScaledVector(radial, 0.035); // 脊瓦略凸出棱线

    dummy.position.copy(mid);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    dummy.scale.set(0.06, len, 0.07);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
  }
  return matrices;
}

// 椽子：屋檐下从中心向檐口辐射的木质细梁（仰视可见）
export function buildRafterMatrices(count: number, innerR: number, outerR: number, y: number): THREE.Matrix4[] {
  const matrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const mid = dir.clone().multiplyScalar((innerR + outerR) / 2);
    mid.y = y;

    dummy.position.copy(mid);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    dummy.scale.set(outerR - innerR, 0.035, 0.06);
    dummy.updateMatrix();
    matrices.push(dummy.matrix.clone());
  }
  return matrices;
}

// 确定性伪随机哈希 → [0,1)，用于瓦片自然微变（位置/缩放/颜色）
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 瓦片颜色：暖陶土色 + 逐片明暗/饱和变化（自然老化感）
export function tileColor(i: number): THREE.Color {
  const base = new THREE.Color("#B5672A");
  const n = hash01(i * 12.9898);
  const m = hash01(i * 78.233 + 7.1);
  return base.clone().offsetHSL((n - 0.5) * 0.03, (m - 0.5) * 0.06, (n - 0.5) * 0.12);
}
