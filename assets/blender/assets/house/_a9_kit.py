"""_a9_kit — A9's private house pieces (colonial, Tudor, modern, split-level).

Additions on top of gb.kit_house (which is shared and must not be edited).
Same conventions as kit_house: world space, the house faces -Y, every
function finalises its pieces and returns a flat list; wall-mounted pieces
take `at` = a point on the wall line and `face`; `lod=1` returns a cheap
version with the same silhouette and colour blocking.
"""
import math
import os
from mathutils import Matrix, Vector
import gb
from gb import mesh, materials, kit_house as K

WHITE = ('M_Base', 'trim.white')          # fixed white trim (paint B goes elsewhere)
INK = ('M_Base', 'ink')                   # dark window frames, leading, hardware
STEEL = ('M_Base', 'metal.steel')
CONCRETE = K.CONCRETE
BRICK = K.BRICK
GLASS = K.GLASS
HEDGE = ('M_Base', 'foliage.hedge')
WOOD = ('M_Wood', 'wood.natural')


# --------------------------------------------------------------------------
# build plumbing
# --------------------------------------------------------------------------
def prime(siding, trim, roof):
    """Create the paint-slot materials first so their Blender preview colour
    is the catalogue's default paint (the cache keeps the first one)."""
    materials.mat('M_Siding', preview=siding)
    materials.mat('M_Trim', preview=trim)
    materials.mat('M_Roof', preview=roof)


def remap(parts, src='M_Base', dst='M_Wood'):
    """Swap a non-paint material for another non-paint one (vertex colours
    are kept, so the look is unchanged) to stay inside the 6-material cap."""
    m = materials.mat(dst)
    for o in parts:
        if o.type != 'MESH':
            continue
        for i, s in enumerate(o.data.materials):
            if s is not None and s.name == src:
                o.data.materials[i] = m


def finish(house, rng, base_to=None):
    """Standard house assembly: lod0 + window_pane (pivot at the glass
    centre) + lod1. `house(lod, rng)` -> (parts, siding, panes, info)."""
    P0, sid0, panes, info = house(0, rng)
    if os.environ.get('GB_A9_DEBUG'):
        _report(P0 + panes)
    if base_to:
        remap(P0 + panes, 'M_Base', base_to)
    K.bake_ao(P0 + panes, siding=sid0)
    lod0 = mesh.join(P0, 'lod0')
    pane = mesh.join(panes, 'window_pane')
    c = sum((Vector(b) for b in pane.bound_box), Vector()) / 8
    pane.data.transform(Matrix.Translation(-c))
    pane.location = c
    P1, _s, panes1, _i = house(1, None)
    if base_to:
        remap(P1 + panes1, 'M_Base', base_to)
    K.bake_ao(P1 + panes1, siding=(), strength=0.5)
    lod1 = mesh.join(P1 + panes1, 'lod1')
    lod1.hide_render = True
    print(f'GB_TRIS lod0={mesh.tri_count(lod0)} pane={mesh.tri_count(pane)} lod1={mesh.tri_count(lod1)}')
    return info


def _report(parts):
    """Debug: triangles per name prefix and the lowest parts."""
    agg = {}
    low = []
    for o in parts:
        key = o.name.split('_')[0].rstrip('0123456789-')
        agg[key] = agg.get(key, 0) + mesh.tri_count(o)
        zmin = min((o.matrix_world @ v.co).z for v in o.data.vertices) if len(o.data.vertices) else 0
        low.append((zmin, o.name))
    for k, v in sorted(agg.items(), key=lambda kv: -kv[1]):
        print(f'GB_A9 {k:14s} {v}')
    for z, n in sorted(low)[:5]:
        print(f'GB_A9 low {n} {z:.3f}')


def split_glass(parts, panes):
    """Move a K.window's glass into `panes` (feature window); returns the rest."""
    rest = []
    for o in parts:
        (panes if o.name.endswith('_glass') else rest).append(o)
    return rest


# --------------------------------------------------------------------------
# walls & roofs
# --------------------------------------------------------------------------
def plain_walls(name, x0, x1, y0, y1, z0, z1, mc):
    """Smooth (stucco / render / panel) wall ring, open top and bottom."""
    return K.siding_bands(name, x0, x1, y0, y1, z0, z1, mc=mc, lod=1)


def flat_roof(name, x0, x1, y0, y1, z, over=0.2, thick=0.28, edge=WHITE, roof=K.ROOF, parapet=0.0, lod=0):
    """Flat roof slab sitting on walls whose top is z: a fascia slab with
    `over` overhang (edge material) and a roof membrane on top. parapet > 0
    instead raises a parapet ring flush with the walls and caps it."""
    bev = 0 if lod else 0.02
    p = []
    if parapet:
        p.append(K.box(f'{name}_deck', (x1 - x0 - 0.1, y1 - y0 - 0.1, 0.06), ((x0 + x1) / 2, (y0 + y1) / 2, z + 0.12), mc=roof,
                       open=('-z',)))
        t = 0.22
        for i, (cx, cy, sx, sy) in enumerate((((x0 + x1) / 2, y0 + t / 2, x1 - x0, t), ((x0 + x1) / 2, y1 - t / 2, x1 - x0, t),
                                              (x0 + t / 2, (y0 + y1) / 2, t, y1 - y0 - 2 * t), (x1 - t / 2, (y0 + y1) / 2, t, y1 - y0 - 2 * t))):
            p.append(K.box(f'{name}_par{i}', (sx, sy, parapet), (cx, cy, z + parapet / 2), mc=edge, open=('-z',)))
        if not lod:
            p += K.trim_ring(f'{name}_cope', x0, x1, y0, y1, z + parapet, z + parapet + 0.07, 0.05, mc=edge, bevel=0.012)
        return p
    p.append(K.box(f'{name}_fascia', (x1 - x0 + 2 * over, y1 - y0 + 2 * over, thick),
                   ((x0 + x1) / 2, (y0 + y1) / 2, z + thick / 2), mc=edge, bevel=bev))
    p.append(K.box(f'{name}_top', (x1 - x0 + 2 * over - 0.14, y1 - y0 + 2 * over - 0.14, 0.04),
                   ((x0 + x1) / 2, (y0 + y1) / 2, z + thick + 0.015), mc=roof, open=('-z',)))
    return p


def shed_gable(name, xl, xr, xp, zl, zr, zp, y0, y1, thick=0.16, mc=K.ROOF, kink=None, lod=0):
    """Asymmetric gable roof (two slabs) whose ridge runs along Y from y0 to
    y1. Left eave edge at (xl, zl), ridge at (xp, zp), right eave at (xr, zr).
    kink = (xk, zk) bends the right slope (a Tudor catslide sweep)."""
    bev = 0 if lod else 0.025
    p = []
    L, ym = y1 - y0, (y0 + y1) / 2
    left = [(xl, zl), (xp, zp)]
    right = [(xp, zp)] + ([kink] if kink else []) + [(xr, zr)]
    for side, pts in (('L', left), ('R', right)):
        for k in range(len(pts) - 1):
            (ua, va), (ub, vb) = pts[k], pts[k + 1]
            if abs(ub - ua) < 1e-6:
                continue
            prof =[(ua, va), (ub, vb), (ub, vb - thick), (ua, va - thick)]
            # counter-clockwise in XZ
            area = sum(prof[i][0] * prof[(i + 1) % 4][1] - prof[(i + 1) % 4][0] * prof[i][1] for i in range(4))
            if area < 0:
                prof = prof[::-1]
            p.append(K.prism(f'{name}_{side}{k}', prof, L, (0, ym, 0), mc=mc, axis='Y', bevel=bev))
    return p


def gable_wall(name, M, pts, mc, depth=0.06):
    """Flat wall infill polygon `pts` [(x, z)...] (CCW, front frame) on the
    plane of frame M; its face sits at local y = -depth/2..+depth/2 behind
    the wall line."""
    return [K.prism(name, pts, depth, (0, depth / 2, 0), M, mc, axis='Y')]


# --------------------------------------------------------------------------
# openings
# --------------------------------------------------------------------------
def simple_window(name, at, face, w=0.9, h=1.5, mc=WHITE, glass=GLASS, lod=0):
    """Cheap window for backs: casing, glass, meeting rail, sill (~30 tris)."""
    F = K.frame(at, face)
    yo = -K.LIP
    p = K.window(name, at, face, w, h, mc=mc, glass=glass, lod=1)
    if not lod:
        p.append(K.box(f'{name}_sill', (w + 0.3, 0.1, 0.05), (0, yo - 0.05, -0.025), F, mc, open=('+y',)))
        p.append(K.box(f'{name}_rail', (w, 0.04, 0.05), (0, yo - 0.05, h * 0.5), F, mc, open=('+y',)))
    return p


def sash_window(name, at, face, w=0.9, h=1.5, mc=WHITE, glass=GLASS, six=True, lod=0):
    """Six-over-six double-hung window (K.window + the extra muntins);
    six=False: a cheap plain one-over-one sash (backs, sides)."""
    p = K.window(name, at, face, w, h, upper=2 if six else 0, meeting=0.5, mc=mc, glass=glass, lod=lod)
    if lod or not six:
        return p
    F = K.frame(at, face)
    yo = -K.LIP
    zm = h * 0.5
    for i in range(2):
        x = -w / 2 + w * (i + 1) / 3
        p.append(K.box(f'{name}_lm{i}', (0.035, 0.03, zm - 0.02), (x, yo - 0.025, zm / 2), F, mc, open=('+y', '+z', '-z')))
    for k, z in enumerate((zm / 2, (zm + h) / 2)):
        p.append(K.box(f'{name}_hm{k}', (w, 0.03, 0.035), (0, yo - 0.025, z), F, mc, open=('+y',)))
    return p


def shutter(name, at, face, w=0.45, h=1.6, mc=K.TRIM, lod=0):
    """Two-field panelled shutter; `at` = wall point at its bottom centre."""
    F = K.frame(at, face)
    yo = -K.LIP
    if lod:
        return [K.box(name, (w, 0.04, h), (0, yo - 0.02, h / 2), F, mc, open=('+y',))]
    p = [K.box(f'{name}_frame', (w, 0.045, h), (0, yo - 0.0225, h / 2), F, mc, open=('+y',))]
    for k, (zb, zt) in enumerate(((0.09, h * 0.42), (h * 0.5, h - 0.09))):
        p.append(K.box(f'{name}_f{k}', (w - 0.14, 0.02, zt - zb), (0, yo - 0.05, (zb + zt) / 2), F, mc,
                       open=('+y', '-z')))
    return p


def panel_door(name, at, face, w=0.95, h=2.1, color='door.red', mc=WHITE, transom=0.34, lod=0):
    """Colonial six-panel door with pilasters, a glazed transom and an
    entablature head. `at` = wall point at the threshold centre."""
    F = K.frame(at, face)
    yo = -K.LIP
    dm = ('M_Base', color)
    top = h + transom
    if lod:
        return [K.box(f'{name}_case', (w + 0.36, 0.05, top + 0.2), (0, yo - 0.025, (top + 0.2) / 2), F, mc, open=('+y', '-z')),
                K.box(f'{name}_slab', (w, 0.07, h), (0, yo - 0.03, h / 2), F, dm, open=('+y', '-z'))]
    p = [K.box(f'{name}_slab', (w, 0.05, h), (0, yo + 0.01, h / 2), F, dm, bevel=0.01, open=('+y',))]
    pw = w / 2 - 0.15
    for c in (-1, 1):
        for r, (zb, ph) in enumerate(((0.18, 0.7), (1.02, 0.62), (1.76, 0.24))):
            p.append(K.box(f'{name}_pn{c}{r}', (pw, 0.03, ph), (c * w / 4, yo - 0.02, zb + ph / 2), F, dm,
                           open=('+y',)))
    p.append(K.cyl(f'{name}_knob', 0.04, 0.08, (w / 2 - 0.11, yo - 0.05, 1.0), F, ('M_Base', 'door.yellow'), segs=6,
                   rot=(90, 0, 0)))
    # transom: glass + bar + muntins
    p.append(K.box(f'{name}_tglass', (w, 0.02, transom - 0.06), (0, yo - 0.005, h + transom / 2), F, GLASS, open=('+y',)))
    p.append(K.box(f'{name}_tbar', (w + 0.02, 0.07, 0.07), (0, yo - 0.03, h + 0.02), F, mc, open=('+y',)))
    for i in range(3):
        x = -w / 2 + w * (i + 1) / 4
        p.append(K.box(f'{name}_tm{i}', (0.03, 0.03, transom - 0.06), (x, yo - 0.02, h + transom / 2), F, mc,
                       open=('+y', '+z', '-z')))
    # pilasters + entablature
    for sd in (-1, 1):
        x = sd * (w / 2 + 0.09)
        p.append(K.box(f'{name}_pil{sd}', (0.18, 0.09, top), (x, yo - 0.045, top / 2), F, mc, bevel=0.012, open=('+y', '-z')))
        p.append(K.box(f'{name}_plb{sd}', (0.24, 0.12, 0.2), (x, yo - 0.06, 0.1), F, mc, bevel=0.012, open=('+y', '-z')))
    p.append(K.box(f'{name}_frieze', (w + 0.5, 0.1, 0.22), (0, yo - 0.05, top + 0.11), F, mc, bevel=0.012, open=('+y',)))
    p.append(K.box(f'{name}_crown', (w + 0.62, 0.16, 0.06), (0, yo - 0.08, top + 0.25), F, mc, bevel=0.015, open=('+y',)))
    p.append(K.box(f'{name}_thresh', (w + 0.1, 0.1, 0.03), (0, yo - 0.04, 0.0), F, ('M_Base', 'wood.natural'),
                   open=('+y', '-z')))
    return p


def flush_window(name, at, face, w, h, mullions=0, transom=None, frame=INK, glass=GLASS, depth=0.05, lod=0):
    """Modern window: slim dark frame, no casing, glass set back. `at` =
    wall point under the centre at the bottom of the glass. Returns
    (frame parts, glass parts)."""
    F = K.frame(at, face)
    yo = -K.LIP
    t = 0.07
    g = [K.box(f'{name}_glass', (w, 0.02, h), (0, yo + 0.03, h / 2), F, glass, open=('+y', '-x', '+x', '-z', '+z'))]
    p = []
    if lod:
        p.append(K.box(f'{name}_rim', (w + 2 * t, 0.03, t), (0, yo - 0.005, -t / 2), F, frame, open=('+y',)))
        p.append(K.box(f'{name}_head', (w + 2 * t, 0.03, t), (0, yo - 0.005, h + t / 2), F, frame, open=('+y',)))
        return p, g
    for sd in (-1, 1):
        p.append(K.box(f'{name}_jamb{sd}', (t, depth + 0.03, h + 2 * t), (sd * (w + t) / 2, yo + 0.0, h / 2), F, frame,
                       open=('+y',)))
    p.append(K.box(f'{name}_head', (w, depth + 0.03, t), (0, yo, h + t / 2), F, frame, open=('+y',)))
    p.append(K.box(f'{name}_sill', (w + 2 * t + 0.04, depth + 0.08, 0.05), (0, yo - 0.03, -0.025), F, frame, open=('+y',)))
    for i in range(mullions):
        x = -w / 2 + w * (i + 1) / (mullions + 1)
        p.append(K.box(f'{name}_mull{i}', (0.06, 0.05, h), (x, yo + 0.01, h / 2), F, frame, open=('+y', '+z', '-z')))
    if transom:
        p.append(K.box(f'{name}_tr', (w, 0.05, 0.06), (0, yo + 0.01, transom), F, frame, open=('+y',)))
    return p, g


def lattice_window(name, at, face, w=0.5, h=1.2, n=3, gap=0.1, mc=K.TRIM, lead=INK, glass=GLASS, cell=0.24, lod=0):
    """Tudor group of `n` leaded casements with diamond quarries. `at` = wall
    point under the group centre at the bottom of the glass. Returns
    (parts, glass)."""
    F = K.frame(at, face)
    yo = -K.LIP
    W = n * w + (n - 1) * gap
    c = 0.11
    if lod:
        return [K.box(f'{name}_case', (W + 2 * c, 0.04, h + 0.2), (0, yo - 0.02, h / 2), F, mc, open=('+y', '-z'))], \
            [K.box(f'{name}_glass', (W, 0.03, h), (0, yo - 0.045, h / 2), F, glass, open=('+y', '-x', '+x', '-z', '+z'))]
    g = [K.box(f'{name}_glass', (W, 0.02, h), (0, yo - 0.005, h / 2), F, glass, open=('+y', '-x', '+x', '-z', '+z'))]
    p = []
    for sd in (-1, 1):
        p.append(K.box(f'{name}_jamb{sd}', (c, 0.07, h), (sd * (W + c) / 2, yo - 0.035, h / 2), F, mc, open=('+y', '-z', '+z')))
    p.append(K.box(f'{name}_head', (W + 2 * c + 0.06, 0.09, 0.14), (0, yo - 0.045, h + 0.07), F, mc, bevel=0.012, open=('+y',)))
    p.append(K.box(f'{name}_sill', (W + 2 * c + 0.12, 0.12, 0.07), (0, yo - 0.06, -0.035), F, mc, bevel=0.012, open=('+y',)))
    for i in range(n - 1):
        x = -W / 2 + (i + 1) * (w + gap) - gap / 2
        p.append(K.box(f'{name}_mull{i}', (gap, 0.07, h), (x, yo - 0.035, h / 2), F, mc, open=('+y', '-z', '+z')))
    # transom bar at 3/4 height
    zt = h * 0.74
    p.append(K.box(f'{name}_tr', (W, 0.05, 0.06), (0, yo - 0.03, zt), F, mc, open=('+y',)))
    # diamond leading: lines x - z = k and x + z = k clipped to each light
    for i in range(n):
        xa = -W / 2 + i * (w + gap)
        xb = xa + w
        for sgn in (1, -1):
            k0 = -(h + w)
            k = k0
            j = 0
            while k < h + w:
                # line: z = sgn * (x - xa) + k   (x local to the light)
                pts = []
                for xx in (0.0, w):
                    z = sgn * xx + k
                    if 0 <= z <= zt:
                        pts.append((xx, z))
                for zz in (0.0, zt):
                    xx = (zz - k) * sgn
                    if 0 <= xx <= w:
                        pts.append((xx, zz))
                pts = sorted(set((round(a, 4), round(b, 4)) for a, b in pts))
                if len(pts) >= 2:
                    (ax, az), (bx, bz) = pts[0], pts[-1]
                    ln = math.hypot(bx - ax, bz - az)
                    if ln > 0.08:
                        p.append(K.box(f'{name}_ld{i}{sgn}_{j}', (ln, 0.012, 0.022),
                                       (xa + (ax + bx) / 2, yo - 0.02, (az + bz) / 2), F, lead,
                                       rot=(0, -sgn * 45, 0), open=('+y',)))
                        j += 1
                k += cell * math.sqrt(2)
    return p, g


def garage_door(name, at, face, w=2.8, h=2.2, rows=4, mc=K.TRIM, lites=True, lod=0):
    """Sectional garage door with raised panels and a row of lites. `at` =
    wall point at the bottom centre."""
    F = K.frame(at, face)
    yo = -K.LIP
    if lod:
        return [K.box(f'{name}_door', (w, 0.06, h), (0, yo - 0.0, h / 2), F, mc, open=('+y', '-z')),
                K.box(f'{name}_case', (w + 0.3, 0.04, 0.15), (0, yo - 0.02, h + 0.075), F, WHITE, open=('+y',))]
    p = [K.box(f'{name}_door', (w, 0.05, h), (0, yo + 0.02, h / 2), F, mc, open=('+y', '-z'))]
    rh = h / rows
    cols = 4
    pw = w / cols
    for r in range(rows):
        p.append(K.box(f'{name}_groove{r}', (w, 0.012, 0.025), (0, yo - 0.008, r * rh), F, INK, open=('+y', '-z')))
        for cc in range(cols):
            x = -w / 2 + pw * (cc + 0.5)
            if lites and r == rows - 1:
                p.append(K.box(f'{name}_lite{cc}', (pw - 0.22, 0.02, rh - 0.24), (x, yo - 0.003, r * rh + rh / 2), F,
                               GLASS, open=('+y',)))
            else:
                p.append(K.box(f'{name}_pn{r}{cc}', (pw - 0.18, 0.03, rh - 0.2), (x, yo - 0.01, r * rh + rh / 2), F, mc,
                               bevel=0.008, open=('+y',)))
    for sd in (-1, 1):
        p.append(K.box(f'{name}_jamb{sd}', (0.14, 0.07, h + 0.07), (sd * (w / 2 + 0.07), yo - 0.035, (h + 0.07) / 2), F, WHITE,
                       bevel=0.01, open=('+y', '-z')))
    p.append(K.box(f'{name}_head', (w + 0.36, 0.08, 0.16), (0, yo - 0.04, h + 0.08), F, WHITE, bevel=0.012, open=('+y',)))
    return p


# --------------------------------------------------------------------------
# small things
# --------------------------------------------------------------------------
def shrub(name, at, r=0.45, squash=0.8, mc=HEDGE, lod=0):
    if lod:
        return []
    o = mesh.sphere(name, r, (at[0], at[1], at[2] + r * squash * 0.86), mat=mc[0], color=mc[1], segs=7, rings=4,
                    scale=(1, 1, squash))
    return [mesh.finalize(o, bevel=0, sharp_deg=180)]


def urn(name, at, lod=0):
    """Stone urn with a clipped boxwood ball; `at` = base centre."""
    if lod:
        return []
    x, y, z = at
    p = [K.cyl(f'{name}_bowl', 0.11, 0.34, (x, y, z + 0.17), mc=CONCRETE, segs=8, r_top=0.21, open=('-z',)),
         K.cyl(f'{name}_lip', 0.23, 0.05, (x, y, z + 0.34), mc=CONCRETE, segs=8, open=('-z',))]
    o = mesh.sphere(f'{name}_ball', 0.26, (x, y, z + 0.56), mat='M_Base', color='foliage.hedge', segs=7, rings=4)
    p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    return p


def balustrade(name, x0, x1, y0, y1, z, h=0.75, spacing=0.3, edges=(True, True, True, True), mc=WHITE, lod=0):
    """Railing around a rectangle on a flat roof: corner posts with ball
    finials, top + bottom rail, square balusters. edges = (front, right,
    back, left) to include."""
    pts = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    p = []
    for i, (x, y) in enumerate(pts):
        if not (edges[i] or edges[i - 1]):
            continue
        p.append(K.box(f'{name}_post{i}', (0.16, 0.16, h + 0.08), (x, y, z + (h + 0.08) / 2), mc=mc, open=('-z',)))
        if not lod:
            p.append(K.box(f'{name}_cap{i}', (0.22, 0.22, 0.06), (x, y, z + h + 0.11), mc=mc))
    for i in range(4):
        if not edges[i]:
            continue
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % 4]
        ln = math.hypot(bx - ax, by - ay) - 0.16
        along_x = abs(bx - ax) > abs(by - ay)
        mx, my = (ax + bx) / 2, (ay + by) / 2
        sz = (ln, 0.1, 0.07) if along_x else (0.1, ln, 0.07)
        p.append(K.box(f'{name}_rail{i}', sz, (mx, my, z + h - 0.035), mc=mc))
        if lod:
            continue
        p.append(K.box(f'{name}_brail{i}', (ln, 0.08, 0.06) if along_x else (0.08, ln, 0.06), (mx, my, z + 0.09), mc=mc))
        n = max(1, int(ln / spacing))
        for j in range(n):
            t = (j + 0.5) / n
            bx_, by_ = ax + (bx - ax) * t, ay + (by - ay) * t
            p.append(K.box(f'{name}_bal{i}_{j}', (0.05, 0.05, h - 0.2), (bx_, by_, z + 0.12 + (h - 0.2) / 2), mc=mc,
                           open=('+z', '-z')))
    return p


# --------------------------------------------------------------------------
# Tudor bits
# --------------------------------------------------------------------------
TIMBER = ('M_Wood', 'foliage.bark')


def beam(name, a, b, M, mc=TIMBER, w=0.16, d=0.05, y=-0.03, open=('+y',)):
    """Flat timber strip on a wall plane (frame M, front frame) from local
    (x, z) point a to b, standing `-y` proud of the wall line."""
    (ax, az), (bx, bz) = a, b
    ln = math.hypot(bx - ax, bz - az)
    ang = math.degrees(math.atan2(bz - az, bx - ax))
    return K.box(name, (ln, d, w), ((ax + bx) / 2, y, (az + bz) / 2), M, mc, rot=(0, -ang, 0), open=open)


def timbers(name, M, zu, x0, x1, zb, spacing=0.55, girts=(), braces=(), mc=TIMBER, w=0.15, lod=0):
    """Half-timbering on a wall/gable face (frame M). `zu(x)` = top of the
    face at local x (the roof underside). Studs every `spacing` from zb up to
    zu, horizontal girts at the listed heights, braces = [(x_a, z_a, x_b,
    z_b), ...]. lod=1: girts only."""
    p = []
    yo = -K.LIP - 0.02
    for k, z in enumerate((zb,) + tuple(girts)):
        # span where the face is taller than z
        xs = [x0 + (x1 - x0) * i / 60 for i in range(61)]
        inside = [x for x in xs if zu(x) > z + w]
        if len(inside) < 2:
            continue
        p.append(beam(f'{name}_g{k}', (inside[0], z), (inside[-1], z), M, mc, w=w + 0.03, y=yo))
    if lod:
        return p
    n = max(1, round((x1 - x0) / spacing))
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        top = zu(x) - 0.03
        if top - zb > 0.25:
            p.append(beam(f'{name}_s{i}', (x, zb), (x, top), M, mc, w=w, y=yo + 0.005, open=('+y', '-x', '+x')))
    for j, (xa, za, xb, zb2) in enumerate(braces):
        p.append(beam(f'{name}_b{j}', (xa, za), (xb, zb2), M, mc, w=w * 0.9, y=yo + 0.008))
    return p


def arched_door(name, at, face, w=1.0, spring=1.7, color=('M_Wood', 'wood.natural'), surround=K.BRICK, lod=0):
    """Round-arched plank door with a brick voussoir surround and strap
    hinges. `at` = wall point at the threshold centre."""
    F = K.frame(at, face)
    yo = -K.LIP
    r = w / 2
    n = 8
    prof = [(-r, 0), (r, 0)] + [(r * math.cos(math.pi * i / n), spring + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    prof = prof[:2] + prof[2:]
    p = [K.prism(f'{name}_slab', prof, 0.06, (0, yo - 0.01, 0), F, color, axis='Y')]
    if lod:
        p.append(K.box(f'{name}_surr', (w + 0.4, 0.06, spring + r + 0.22), (0, yo - 0.03, (spring + r + 0.22) / 2), F, surround,
                       open=('+y', '-z')))
        return p
    # jambs + voussoirs
    t = 0.2
    for sd in (-1, 1):
        p.append(K.box(f'{name}_jamb{sd}', (t, 0.12, spring), (sd * (r + t / 2), yo - 0.06, spring / 2), F, surround,
                       bevel=0.012, open=('+y', '-z')))
    m = 7
    for i in range(m):
        a0 = math.pi * i / m
        a1 = math.pi * (i + 1) / m
        am = (a0 + a1) / 2
        rr = r + t / 2
        cx, cz = rr * math.cos(am), spring + rr * math.sin(am)
        ln = 2 * (r + t) * math.sin((a1 - a0) / 2)
        mc = K.CONCRETE if i == m // 2 else surround
        p.append(K.box(f'{name}_vous{i}', (ln - 0.02, 0.12 if i != m // 2 else 0.15, t + (0.06 if i == m // 2 else 0)),
                       (cx, yo - 0.06, cz), F, mc, bevel=0.01, rot=(0, -math.degrees(am) + 90, 0), open=('+y',)))
    # planks + straps + ring pull
    for i in (-1, 0, 1):
        p.append(K.box(f'{name}_gap{i}', (0.015, 0.012, spring + r * 0.75), (i * w / 4, yo - 0.042, (spring + r * 0.75) / 2),
                       F, INK, open=('+y',)))
    for k, z in enumerate((0.45, spring - 0.25)):
        p.append(K.box(f'{name}_strap{k}', (w * 0.7, 0.02, 0.06), (-w * 0.12, yo - 0.05, z), F, INK, open=('+y',)))
    p.append(K.cyl(f'{name}_ring', 0.06, 0.02, (w * 0.3, yo - 0.05, 1.0), F, ('M_Base', 'metal.steel'), segs=6, rot=(90, 0, 0)))
    return p


def chimney_pot(name, at, r=0.13, h=0.45, lod=0):
    x, y, z = at
    p = [K.cyl(f'{name}_pot', r, h, (x, y, z + h / 2), mc=('M_Brick', 'roof.terracotta'), segs=8 if not lod else 5, r_top=r * 0.8,
               open=('-z',))]
    if not lod:
        p.append(K.cyl(f'{name}_lip', r * 0.95, 0.06, (x, y, z + h + 0.01), mc=('M_Brick', 'roof.terracotta'), segs=8, open=('-z',)))
    return p
