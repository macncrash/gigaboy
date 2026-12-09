// Ownership-aware GPU resource release.
//
// three.js does NOT free geometry/material/texture buffers when an object is
// removed from the scene — dispose() is required, or a streamed world leaks
// VRAM. Resources flagged `userData.gbShared = true` belong to a library
// (e.g. a loaded GLB shared by many instances) and are never disposed here.

const isShared = (r) => r?.userData?.gbShared === true;

function disposeMaterial(m) {
  if (!m || isShared(m)) return;
  for (const key in m) {
    const v = m[key];
    if (v && v.isTexture && !isShared(v)) v.dispose();
  }
  m.dispose();
}

/** Dispose every unshared geometry/material/texture under `obj`. */
export function disposeObject3D(obj) {
  if (!obj) return;
  obj.traverse((o) => {
    if (o.geometry && !isShared(o.geometry)) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach(disposeMaterial);
      else disposeMaterial(o.material);
    }
  });
}

/** Remove `obj` from its parent and dispose it. */
export function removeAndDispose(obj) {
  if (!obj) return;
  obj.parent?.remove(obj);
  disposeObject3D(obj);
}

/**
 * Return a material that only `mesh` uses, cloning it once if it is shared.
 * Every per-instance material mutation (recolours, flashing lights, …) must go
 * through this so it stays correct when library materials become shared.
 */
export function uniqueMaterial(mesh) {
  const m = mesh.material;
  if (mesh.userData.gbUniqueMaterial === m) return m;
  let own = m;
  if (isShared(m)) {
    own = m.clone();
    own.userData = { ...m.userData, gbShared: false };
    mesh.material = own;
  }
  mesh.userData.gbUniqueMaterial = own;
  return own;
}
