// Asset library.
//
// ALL game code obtains models through `assets.instance(name, opts)` using the
// canonical asset names (docs/overhaul/CONTRACTS.md, assets/catalog/*.json).
// A name is served by the packed GLB when one is loaded, otherwise by the
// procedural placeholder registered from src/placeholders/ — so a missing
// model never breaks the game.
//   - animated parts are looked up via  obj.userData.gb.nodes[<name>]
//   - gameplay targets via              obj.userData.gb.anchors[<name>] (asset-local Vector3)
//   - obj.userData.gb.placeholder tells the two apart
// GLB geometry and materials are shared between instances and flagged
// `userData.gbShared`; never dispose or mutate them (use uniqueMaterial()).
import * as THREE from 'three';
import { glbs } from './GlbLibrary.js';

const factories = new Map(); // name -> factory(opts) => Object3D | { object, anchors?, nodes? }

function normalise(name, made) {
  const object = made?.isObject3D ? made : made.object;
  const gb = object.userData.gb || {};
  object.userData.gb = {
    name,
    placeholder: true,
    anchors: { ...(gb.anchors || {}), ...(made.isObject3D ? {} : made.anchors || {}) },
    nodes: { ...(gb.nodes || {}), ...(made.isObject3D ? {} : made.nodes || {}) },
    colliders: [],
    clips: [],
  };
  return object;
}

function missing(name) {
  console.warn(`[assets] no asset or placeholder for '${name}'`);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xff00ff }));
  return m;
}

export const assets = {
  /** Unpack and parse every GLB in the bundle. */
  async loadAll(onProgress) {
    await glbs.loadAll(onProgress);
    onProgress?.(1);
  },

  /** True when a real (non-placeholder) asset named `name` is loaded. */
  has(name) {
    return glbs.has(name);
  },

  /**
   * A new Object3D for `name`.
   * GLB:         opts = { paint: { A, B, C, skin }, lod: 0 | 1 }
   * placeholder: opts are passed to the factory ({ color, side, seed } ...)
   * opts.placeholder = true forces the placeholder.
   * The result always carries userData.gb = { name, placeholder, anchors, nodes, colliders, clips }.
   */
  instance(name, opts = {}) {
    if (!opts.placeholder && glbs.has(name)) return glbs.instance(name, opts);
    const f = factories.get(name);
    return normalise(name, f ? f(opts) : missing(name));
  },

  /** AnimationClips stored in asset `name` (animation libraries, animated props). */
  clips(name) {
    return glbs.has(name) ? glbs.clips(name) : [];
  },

  /** Static geometry of a GLB merged per material, for batching: [{ materialKey, geometry }]. */
  parts(name, lod = 0) {
    return glbs.has(name) ? glbs.parts(name, lod) : [];
  },

  /** Catalogue facts for `name`: { kind, size: [w, h, d], paint, lots?, variants? } (lots = 15 m slots a building
   *  spans; variants = optional `var_*` part nodes the street may show or hide per instance). */
  info(name) {
    return glbs.catalog[name] ?? null;
  },

  /** Loaded GLB names matching a prefix, sorted (e.g. every 'house_' model). */
  list(prefix = '') {
    return glbs.list().map((a) => a.name).filter((n) => n.startsWith(prefix)).sort();
  },

  /** Register (or replace) the placeholder factory for `name`. */
  definePlaceholder(name, factory) {
    factories.set(name, factory);
  },

  /** Every name that resolves, GLB or placeholder (debug/line-up). */
  names() {
    return [...new Set([...factories.keys(), ...glbs.list().map((a) => a.name)])].sort();
  },
};
