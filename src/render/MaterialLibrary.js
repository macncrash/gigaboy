// The closed material library. GLB materials are replaced BY NAME with these
// shared instances at load time (glTF material values are ignored). Paint-slot
// materials are cached per paint colour, so one model yields many schemes.
// Everything here is shared: flagged gbShared and never disposed on cull.
import * as THREE from 'three';
import PALETTE from '../../assets/art/palette.json';

const DEFS = {
  // name: { slot, roughness, metalness, emissive, env }
  M_Base: { roughness: 0.85 },
  M_Wood: { roughness: 0.9 },
  M_Brick: { roughness: 0.9 },
  M_Roof: { slot: 'C', roughness: 0.9 },
  M_Siding: { slot: 'A', roughness: 0.85 },
  M_Trim: { slot: 'B', roughness: 0.8 },
  M_CarPaint: { slot: 'A', roughness: 0.35, metalness: 0.1, env: 1.0 },
  M_Cloth: { slot: 'A', roughness: 0.9 },
  M_Skin: { slot: 'skin', roughness: 0.75 },
  M_Metal: { roughness: 0.4, metalness: 0.6, env: 1.0 },
  M_Glass: { roughness: 0.12, env: 1.0 },
  M_Emit: { roughness: 0.5, emissive: true },
};
const SLOT_DEFAULT = { A: 'siding.sage', B: 'trim.white', C: 'roof.brown', skin: 'skin.b' };

// 'siding.sage' | '#rrggbb' | 0xrrggbb -> THREE.Color
export function paletteColor(key) {
  if (typeof key === 'number') return new THREE.Color(key);
  if (key.startsWith('#')) return new THREE.Color(key);
  let node = PALETTE;
  for (const part of key.split('.')) node = node?.[part];
  if (typeof node !== 'string') throw new Error(`unknown palette key "${key}"`);
  return new THREE.Color(node);
}

const cache = new Map();

export const materials = {
  names: Object.keys(DEFS),
  slotOf(name) { return DEFS[name]?.slot ?? null; },
  has(name) { return name in DEFS; },

  // paint: { A, B, C, skin } (palette keys / hex); only the slot this material
  // belongs to is used.
  get(name, paint) {
    const def = DEFS[name] ?? DEFS.M_Base;
    const key0 = def.slot ? (paint?.[def.slot] ?? SLOT_DEFAULT[def.slot]) : null;
    const color = key0 != null ? paletteColor(key0) : null;
    const key = color ? `${name}|${color.getHexString()}` : name;
    let m = cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        name,
        vertexColors: true,
        color: color ?? 0xffffff,
        roughness: def.roughness ?? 0.85,
        metalness: def.metalness ?? 0,
        envMapIntensity: def.env ?? 0.35,
      });
      if (def.emissive) {
        // Vertex colour drives the glow colour.
        m.emissive.set(0xffffff);
        m.emissiveIntensity = 1.0;
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif',
          );
        };
        m.customProgramCacheKey = () => 'gb_emit';
      }
      m.userData.gbShared = true;
      m.userData.gbName = name;
      cache.set(key, m);
    }
    return m;
  },

  dispose() {
    for (const m of cache.values()) m.dispose();
    cache.clear();
  },
};
