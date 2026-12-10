import * as THREE from "three";

// 银杏扇形叶 canvas 纹理（客户端调用）
export function createGinkgoLeafTexture(color = "#E8B52A"): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.42;

  ctx.clearRect(0, 0, size, size);

  // 叶柄
  ctx.strokeStyle = "rgba(140,100,30,0.9)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy + R * 0.9);
  ctx.lineTo(cx, cy + R * 0.5);
  ctx.stroke();

  // 扇形叶片（对称，顶部 V 形缺刻）
  const grad = ctx.createRadialGradient(cx, cy + R * 0.3, R * 0.2, cx, cy + R * 0.2, R);
  grad.addColorStop(0, "#F2C84B");
  grad.addColorStop(0.6, color);
  grad.addColorStop(1, "#C98B1F");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, cy + R * 0.5);
  ctx.quadraticCurveTo(cx - R, cy + R * 0.5, cx - R * 0.55, cy - R * 0.35);
  ctx.quadraticCurveTo(cx - R * 0.15, cy - R * 0.72, cx, cy - R * 0.45);
  ctx.quadraticCurveTo(cx + R * 0.15, cy - R * 0.72, cx + R * 0.55, cy - R * 0.35);
  ctx.quadraticCurveTo(cx + R, cy + R * 0.5, cx, cy + R * 0.5);
  ctx.closePath();
  ctx.fill();

  // 放射状叶脉
  ctx.strokeStyle = "rgba(150,105,25,0.5)";
  ctx.lineWidth = 1.5;
  for (let a = -1.05; a <= 1.05; a += 0.21) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + R * 0.5);
    ctx.lineTo(cx + Math.sin(a) * R * 0.85, cy + R * 0.5 - Math.cos(a) * R * 0.85);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 绿色阔叶 canvas 纹理（客户端调用，用于绿叶树）
export function createGreenLeafTexture(color = "#4E8A57"): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // 椭圆叶片（顶部微尖）
  const grad = ctx.createRadialGradient(cx, cy, size * 0.05, cx, cy, size * 0.44);
  grad.addColorStop(0, "#8FBE6E");
  grad.addColorStop(0.55, color);
  grad.addColorStop(1, "#2E5A32");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, size * 0.33, size * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // 中脉
  ctx.strokeStyle = "rgba(35,75,35,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.4);
  ctx.lineTo(cx, cy + size * 0.4);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
