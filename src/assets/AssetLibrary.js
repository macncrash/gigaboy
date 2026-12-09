// Asset library — STUB (placeholder-only).
//
// ALL game code obtains models through `assets.instance(name, opts)` using the
// canonical asset names (see docs/overhaul/CONTRACTS.md). Today every name is
// served by a procedural placeholder registered from src/placeholders/; a real
// GLB loader will replace this module later without callers noticing:
//   - animated parts are looked up via  obj.userData.gb.nodes[<name>]
//   - gameplay targets via              obj.userData.gb.anchors[<name>] (asset-local Vector3)
import * as THREE from 'three';

const factories = new Map(); // name -> factory(opts) => Object3D | { object, anchors?, nodes? }

function normalise(name, made) {
  const object = made?.isObject3D ? made : made.object;
  const gb = object.userData.gb || {};
  object.userData.gb = {
    name,
    placeholder: true,
    anchors: { ...(gb.anchors || {}), ...(made.isObject3D ? {} : made.anchors || {}) },
    nodes: { ...(gb.nodes || {}), ...(made.isObject3D ? {} : made.nodes || {}) },
  };
  return object;
}

function missing(name) {
  console.warn(`[assets] no asset or placeholder for '${name}'`);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0xff00ff }));
  return m;
}

export const assets = {
  /** Load every packed asset. Placeholder-only for now: resolves immediately. */
  async loadAll(onProgress) {
    onProgress?.(1);
  },

  /** True when a real (non-placeholder) asset named `name` is loaded. */
  has(name) {
    return false;
  },

  /**
   * A new Object3D for `name`. `opts` are passed to the factory (placeholders
   * accept things like { color, side, seed }). The result always carries
   * `userData.gb = { name, placeholder, anchors, nodes }`.
   */
  instance(name, opts = {}) {
    const f = factories.get(name);
    return normalise(name, f ? f(opts) : missing(name));
  },

  /** Register (or replace) the placeholder factory for `name`. */
  definePlaceholder(name, factory) {
    factories.set(name, factory);
  },

  /** Names that currently resolve (debug/line-up). */
  names() {
    return [...factories.keys()];
  },
};
