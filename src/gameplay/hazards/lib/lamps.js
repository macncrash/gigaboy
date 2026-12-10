// On/off states for M_Emit parts (crossing lamps, the parcel-van beacon).
// Rather than cloning a material per instance and animating it, flashing
// parts swap between the library's shared M_Emit and ONE shared dimmed copy
// made here (flagged gbShared, so per-instance disposal never touches it).
import { materials, paletteColor } from '../../../render/MaterialLibrary.js';

let dim = null;

/** The library's glowing M_Emit (shared). */
export function emitOn() {
  return materials.get('M_Emit');
}

/** A shared, unlit copy of M_Emit: the lamp lens with the bulb off. */
export function emitOff() {
  if (dim) return dim;
  const on = materials.get('M_Emit');
  dim = on.clone();
  // Material.clone() does not carry the vertex-colour emissive patch over.
  dim.onBeforeCompile = on.onBeforeCompile;
  dim.customProgramCacheKey = on.customProgramCacheKey;
  dim.emissiveIntensity = 0.06;
  dim.userData = { ...on.userData, gbShared: true, gbName: 'M_Emit_off' };
  return dim;
}

/** Every Mesh under `node` (the node itself included) — e.g. a Group pivot and its `<name>_mesh`. */
export function meshesOf(node) {
  const out = [];
  node?.traverse((o) => o.isMesh && out.push(o));
  return out;
}

/** Set a list of M_Emit meshes on or off. */
export function setLit(meshes, on) {
  const m = on ? emitOn() : emitOff();
  for (const mesh of meshes) if (mesh.material !== m) mesh.material = m;
}

/** Palette colours used for lights (linear THREE.Color). */
export const LIGHT = {
  head: paletteColor('emit.headlight'),
  tail: paletteColor('emit.taillight'),
  lamp: paletteColor('emit.lamp'),
  amber: paletteColor('hazard.orange'),
  yellow: paletteColor('hazard.yellow'),
  red: paletteColor('emit.led_red'),
  green: paletteColor('emit.led_green'),
  blue: paletteColor('emit.led_blue'),
  white: paletteColor('white'),
};
