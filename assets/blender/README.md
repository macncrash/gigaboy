# Blender asset pipeline

Every hero model is a small Python script run by headless Blender 5.3. Read
`docs/overhaul/STYLE.md` first — it defines the look, scale, naming and rules.

## Loop

```bash
npm run assets:one -- <asset_name> --preview   # build + optimise + validate + render previews
```

- script:    `assets/blender/assets/<category>/<asset_name>.py` (defines `build(ctx)`, optional `KIND`)
- contract:  `assets/catalog/<asset_name>.json` (size, tris, required nodes/anchors/clips)
- output:    `assets/glb/<asset_name>.glb` (committed), previews in `assets/previews/<asset_name>/*.png` (ignored)
- validate:  `npm run assets:check -- <asset_name>`

**Look at your previews** (`front`, `three_quarter`, `side`, `back`) with the
Read tool after every build and iterate until the model scores ≥ 16/20 on the
STYLE rubric. The white post in each preview is 1.75 m tall. Paint-slot
materials preview with the colour you pass as `color=`.

`KIND` is `'static'` (default), `'rigid_anim'`, `'skinned'` or `'animlib'`.
Files starting with `_` are shared helpers for that category, not assets.

## `gb` API (the only way scripts should touch Blender)

```python
import gb
from gb import mesh, rig, anim

def build(ctx):                       # ctx.rng is a seeded random.Random
    a = mesh.box('name', (sx, sy, sz), (cx, cy, cz), mat='M_Base', color='wood.natural', rot=(0, 0, 0))
    b = mesh.cyl('name', radius, depth, loc, mat, color, segs=16, rot=(90, 0, 0), radius_top=None)
    c = mesh.sphere('name', radius, loc, mat, color, segs=12, rings=8, scale=(1, 1, 1))
    d = mesh.prism('name', [(u, v), ...], depth, loc, mat, color, axis='Y')   # extruded 2D profile
    mesh.paint(a, 'door.red', faces=[...])   # repaint some/all faces (palette key)
    mesh.finalize(a, bevel=0.03)             # bevel + sharp edges + weighted normals; once per part
    gb.ao.bake([a, b, c, d])                 # vertex AO for the whole asset (after finalize)
    body = mesh.join([a, b], 'lod0')         # merge static parts -> one node
    gb.anchor('porch', (x, y, z))            # -> empty "anchor_porch"
    gb.collider(0, centre, half_extents)     # -> empty "col_box_0"
```

- Box/cyl/sphere `loc` is the **centre**. Cylinders run along local Z; use
  `rot=(90, 0, 0)` to lay one along Y, `rot=(0, 90, 0)` along X.
- `mesh.prism` profile is counter-clockwise; `axis='Y'` puts the profile in XZ
  and extrudes along Y (gable roofs: use `axis='X'` or `'Y'` as needed).
- Order: build parts → `paint` → `finalize` each → `ao.bake` all → `join`.
- Moving parts (wheels, flags, lids) stay separate objects with reserved names.
  To put the pivot at an axle, build the part centred on the origin and pass
  the axle position as `loc`. Parent with `parent=` or `obj.parent = other`
  (child `location` is then relative to the parent).
- Extra geometry needs go in your own `_helpers.py` next to your assets (build
  with `bmesh`, finish through `mesh._new_object`). Do not edit `lib/gb/*` —
  ask the lead for a library change in your report.

### Characters

```python
KIND = 'skinned'
arm = rig.humanoid(height=1.75)                 # shared rig; bones in rig.BONE_NAMES
p = rig.bone_pos(arm, 'upper_arm_L', 0.5)       # point along a bone (place parts with this)
rig.skin_rigid(arm, {'head': [head_obj], 'chest': [torso, collar], ...})   # one bone per part
```

Rest pose: standing, arms straight down, facing −Y. See
`assets/spike/_spike_char.py` for a minimal working character.

### Animation

```python
KIND = 'animlib'                                 # armature only, no mesh
arm = rig.humanoid(1.75)
anim.clip(arm, 'walk', {0: {'thigh_L': {'rot': (-30, 0, 0)}, 'hips': {'loc': (0, 0, 0.02)}}, 15: {...}, 30: {...}})
```

Rotations are **armature-space Euler XYZ degrees relative to the rest pose**
(+X = character's left, −Y = front, +Z = up): `(-40,0,0)` swings a limb
forward, `(40,0,0)` back, `(0,25,0)` on a left arm lifts it sideways,
`(0,0,30)` yaws left. Children inherit parents. 30 fps; make the last frame
equal the first for loops. Only `hips`/`root` may use `loc`. Every animation
library must include a 2-frame `rest` clip keying all bones at zero (it is the
reference for additive poses). Preview a pose by rendering a still: build a
test character, apply the pose, render — see `gb.preview`.

## Blender 5.x traps

- Engines: `BLENDER_EEVEE`, `BLENDER_WORKBENCH`, `CYCLES` (not `BLENDER_EEVEE_NEXT`).
- `Action.fcurves` is gone (slotted/layered actions). Key with
  `pbone.keyframe_insert(...)`; `gb.anim.clip` handles slots and NLA.
- Vertex colours are `mesh.color_attributes` (`'BYTE_COLOR'`, `'CORNER'`), not `vertex_colors`.
- No auto-smooth, no `Mesh.set_sharp_from_angle`; `mesh.finalize` does it.
- Principled inputs: `'Emission Color'`, `'Specular IOR Level'`, `'Transmission Weight'`.
- Avoid `bpy.ops`; where unavoidable wrap in `bpy.context.temp_override(...)`.
- Python 3.13, numpy available. No `random` — use `ctx.rng`.

## Pivots survive optimisation

Build every moving part with its object origin at the axle or hinge. The
optimiser turns each reserved moving node (`wheel_*`, `rotor_*`, `pedal_*`,
`door_*`, `flag`, `lid`, `crank`, `boom`, `beacon`, `steer_pivot`,
`boom_pivot`) and every mesh node that has children into an **empty at that
origin** with the mesh in a child called `<name>_mesh`, so the game can rotate
the named node about the right point. (Without this, quantisation re-centres a
mesh node on its bounding box.) Making the pivot an empty yourself — see
`gb.kit_vehicle.pivot_node` — is equally fine.

`gb.anchor(..., parent=node)` and `gb.mesh.join(...)` both take world-space
input and leave clean local axes: an anchor is placed through the parent's full
transform, and a joined node has its rotation/scale baked into the mesh.
