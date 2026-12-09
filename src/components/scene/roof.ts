import * as THREE from "three";

// 生成六角锥屋顶的瓦片变换矩阵（6 个三角面 × 行排布，InstancedMesh 用）
// 每个矩阵：单位立方体 → 定位到瓦片位置、沿坡面定向、按瓦片尺寸缩放
export function buildRoofTileMatrices(
  radius: number,
  baseY: number,
  apexY: number,
  rows: number,
): THREE.Matrix4[] {
  const matrices: THREE.Matrix4[] = [];
  const apex = new THREE.Vector3(0, apexY, 0);
  const height = apexY - baseY;
  const apothem = radius * Math.cos(Math.PI / 6); // 中心到边中点的距离
  const slopeLen = Math.sqrt(height * height + apothem * apothem); // 坡面斜长
  const dummy = new THREE.Object3D();

  for (let face = 0; face < 6; face++) {
    const a0 = (face / 6) * Math.PI * 2;
    const a1 = ((face + 1) / 6) * Math.PI * 2;
    const b0 = new THREE.Vector3(Math.cos(a0) * radius, baseY, Math.sin(a0) * radius);
    const b1 = new THREE.Vector3(Math.cos(a1) * radius, baseY, Math.sin(a1) * radius);

    const uAxis = new THREE.Vector3().subVectors(b1, b0).normalize(); // 沿底边
    const normal = new THREE.Vector3().crossVectors(uAxis, new THREE.Vector3().subVectors(apex, b0)).normalize();
    // 法线朝外（远离中轴）
    const midFace = new THREE.Vector3().addVectors(b0, b1).multiplyScalar(0.5);
    if (normal.dot(new THREE.Vector3(midFace.x, 0, midFace.z)) < 0) normal.negate();

    const edgeLen = b0.distanceTo(b1);

    for (let row = 0; row < rows; row++) {
      const v = (row + 0.5) / rows; // 0=顶 1=底
      const tilesThisRow = Math.max(1, Math.round((row + 1) * 1.5));
      const rowWidth = edgeLen * v;
      const tileW = (rowWidth / tilesThisRow) * 0.92;
      const tileD = (slopeLen / rows) * 1.18; // 沿坡斜长，轻微重叠成叠瓦

      for (let t = 0; t < tilesThisRow; t++) {
        const u = (t + 0.5) / tilesThisRow;
        const basePt = new THREE.Vector3().lerpVectors(b0, b1, u);
        const pos = new THREE.Vector3().lerpVectors(apex, basePt, v);
        pos.addScaledVector(normal, 0.012); // 略高于坡面

        const vAxis = new THREE.Vector3().subVectors(apex, basePt).normalize(); // 底→顶

        dummy.position.copy(pos);
        dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(uAxis, normal, vAxis));
        dummy.scale.set(tileW, 0.018, tileD);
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
    mid.addScaledVector(radial, 0.03); // 脊瓦略凸出棱线

    dummy.position.copy(mid);
    dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    dummy.scale.set(0.055, len, 0.06);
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

// 瓦片颜色：暖陶土色 + 轻微逐片变化
export function tileColor(i: number): THREE.Color {
  const base = new THREE.Color("#B5672A");
  const n = Math.sin(i * 12.9898) * 0.5 + 0.5; // 确定性伪随机 [0,1]
  const c = base.clone().offsetHSL((n - 0.5) * 0.02, (n - 0.5) * 0.03, (n - 0.5) * 0.05);
  return c;
}
