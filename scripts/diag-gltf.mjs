// 临时诊断：解析本地 GLB，输出场景/网格/蒙皮/材质/顶点与包围盒信息
import { NodeIO } from "@gltf-transform/core";

const io = new NodeIO();

for (const f of ["Flamingo", "Horse", "Parrot"]) {
  const doc = await io.read(`public/models/${f}.glb`);
  const root = doc.getRoot();
  const scenes = root.listScenes();
  const nodes = root.listNodes();
  const meshes = root.listMeshes();
  const skins = root.listSkins();
  const mats = root.listMaterials();
  console.log(`=== ${f} ===`);
  console.log(`scenes=${scenes.length} nodes=${nodes.length} meshes=${meshes.length} skins=${skins.length} materials=${mats.length}`);
  for (const m of meshes) {
    const prims = m.listPrimitives();
    const pos = prims[0]?.getAttribute("POSITION");
    console.log(
      "  mesh:",
      m.getName() || "(unnamed)",
      "prims:",
      prims.length,
      "verts:",
      pos ? pos.getCount() : 0,
      "min:",
      pos ? pos.getMin([]).map((v) => +v.toFixed(3)) : null,
      "max:",
      pos ? pos.getMax([]).map((v) => +v.toFixed(3)) : null,
    );
  }
  for (const s of skins) console.log("  skin:", s.getName() || "(unnamed)", "joints:", s.listJoints().length);
  for (const mat of mats)
    console.log(
      "  mat:",
      mat.getName() || "(unnamed)",
      "alpha:",
      mat.getAlphaMode(),
      "baseColor:",
      mat.getBaseColorFactor().map((v) => +v.toFixed(2)),
    );
  for (const n of nodes.slice(0, 10)) {
    console.log(
      "  node:",
      n.getName() || "(unnamed)",
      "mesh:",
      n.getMesh()?.getName() || "-",
      "skin:",
      n.getSkin()?.getName() || "-",
      "scale:",
      n.getScale().map((v) => +v.toFixed(3)),
      "translation:",
      n.getTranslation().map((v) => +v.toFixed(3)),
    );
  }
}
