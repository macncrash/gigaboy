// Raw Blender GLB -> small runtime GLB (quantized + meshopt). Anchors are
// empty leaf nodes, so prune must keep leaves.
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, reorder, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

let io;
export async function getIO() {
  if (!io) {
    await MeshoptEncoder.ready;
    await MeshoptDecoder.ready;
    io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  }
  return io;
}

// Animation libraries are bound to characters of different proportions by bone
// name: only hips/root may translate, and nothing may scale.
function stripTracks(doc) {
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      const path = ch.getTargetPath();
      const node = ch.getTargetNode()?.getName() ?? '';
      const keepPos = node === 'hips' || node === 'root';
      if (path === 'scale' || (path === 'translation' && !keepPos)) {
        const s = ch.getSampler();
        ch.dispose();
        if (s && s.listParents().every((p) => p === anim)) s.dispose();
      }
    }
  }
}

// Quantisation re-centres every mesh node on its bounding box, which moves the
// origin a moving part is rotated about (a flag swings about its middle
// instead of its hinge). So every moving part — and every mesh node that has
// children — becomes an empty at the authored pivot with its mesh in a child
// named `<name>_mesh`. Runtime code rotates the pivot node and never has to
// know.
const MOVING = /^(wheel_|rotor_|pedal_|door_|flag$|lid$|crank$|boom$|beacon$|steer_pivot$|boom_pivot$)/;
function keepPivots(doc) {
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh() || node.getSkin()) continue;
    const name = node.getName();
    if (!MOVING.test(name) && node.listChildren().length === 0) continue;
    const child = doc.createNode(`${name}_mesh`).setMesh(node.getMesh());
    node.setMesh(null).addChild(child);
  }
}

export async function optimize(src, dst, { kind = 'static' } = {}) {
  const io = await getIO();
  const doc = await io.read(src);
  if (kind === 'skinned' || kind === 'animlib') stripTracks(doc);
  keepPivots(doc);
  await doc.transform(
    // Library materials share identical values and are told apart by NAME, so
    // materials must never be deduplicated.
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.SKIN] }),
    prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }),
    weld(),
    resample(),
    reorder({ encoder: MeshoptEncoder }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8, quantizeTexcoord: 12 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(dst, doc);
  return doc;
}

// Facts used by the validator and the catalogue report.
export async function inspect(file) {
  const io = await getIO();
  const doc = await io.read(file);
  const root = doc.getRoot();
  const nodes = root.listNodes().map((n) => ({
    name: n.getName(),
    t: n.getWorldTranslation().map((v) => +v.toFixed(4)),
    s: n.getWorldScale().map((v) => +v.toFixed(4)),
    mesh: !!n.getMesh(),
  }));
  let tris = 0;
  const trisByNode = {};
  const materials = new Set();
  let missingColor = 0;
  let textures = root.listTextures().length;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const n of root.listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const m = n.getWorldMatrix();
    let t = 0;
    for (const p of mesh.listPrimitives()) {
      const idx = p.getIndices();
      const pos = p.getAttribute('POSITION');
      t += (idx ? idx.getCount() : pos.getCount()) / 3;
      materials.add(p.getMaterial()?.getName() ?? '(none)');
      if (!p.getAttribute('COLOR_0')) missingColor++;
      if (!n.getSkin()) {
        const v = [0, 0, 0];
        for (let i = 0; i < pos.getCount(); i++) {
          pos.getElement(i, v);
          const w = [
            m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
            m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
            m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
          ];
          for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); }
        }
      }
    }
    tris += t;
    trisByNode[n.getName()] = (trisByNode[n.getName()] ?? 0) + t;
  }
  const clips = root.listAnimations().map((a) => a.getName());
  const bones = [...new Set(root.listSkins().flatMap((s) => s.listJoints().map((j) => j.getName())))];
  return { nodes, tris, trisByNode, materials: [...materials].sort(), missingColor, textures, clips, bones,
    bounds: Number.isFinite(lo[0]) ? { min: lo.map((v) => +v.toFixed(3)), max: hi.map((v) => +v.toFixed(3)) } : null };
}
