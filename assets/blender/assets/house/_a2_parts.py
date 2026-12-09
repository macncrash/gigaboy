"""_a2_parts — extra house pieces for package A2 (craftsman_b, ranch, cottage).

Same conventions as gb.kit_house: world space, house faces -Y, wall-mounted
pieces take `at` on the wall line + `face`, every function returns a flat
list of finalised objects (or (parts, panes) where glass must stay separate
for the breakable `window_pane`). ``lod=1`` gives a cheap version.
"""
import math
from mathutils import Matrix
from gb import mesh, kit_house as K

STONE_KEYS = ('concrete.foundation', 'concrete.curb', 'concrete.driveway', 'concrete.sidewalk')
IRON = ('M_Base', 'metal.steel')
WOOD = ('M_Base', 'wood.natural')
SHRUB = ('M_Base', 'foliage.hedge')
LEAF = ('M_Base', 'foliage.lime')


# --------------------------------------------------------------------------
# generic solids
# --------------------------------------------------------------------------
def strip_solid(name, top, bot, y0, y1, M=K.I4, mc=K.ROOF, bevel=0.0, sharp=35.0):
    """Closed solid between two polylines in the XZ plane (`top`, `bot`,
    same length, ordered left -> right), extruded from y0 to y1. Concave
    outlines are fine: everything is quads."""
    n = len(top)
    v = [(x, y0, z) for x, z in bot] + [(x, y0, z) for x, z in top] + \
        [(x, y1, z) for x, z in bot] + [(x, y1, z) for x, z in top]
    B0, T0, B1, T1 = 0, n, 2 * n, 3 * n
    f = []
    for i in range(n - 1):
        j = i + 1
        f.append((B0 + i, B0 + j, T0 + j, T0 + i))       # front
        f.append((B1 + j, B1 + i, T1 + i, T1 + j))       # back
        f.append((T0 + i, T0 + j, T1 + j, T1 + i))       # top
        f.append((B0 + j, B0 + i, B1 + i, B1 + j))       # bottom
    f.append((B0, T0, T1, B1))                            # left end
    f.append((B0 + n - 1, B1 + n - 1, T1 + n - 1, T0 + n - 1))
    return K.poly(name, v, f, M, mc, bevel=bevel, sharp=sharp, fix_normals=True)


def arch_outline(w, h, n=8, grow=0.0):
    """Round-top opening outline (bottom-left -> up -> over -> bottom-right)
    in the XZ plane, width w, total height h, bottom at z=0. `grow` widens
    it uniformly (casings)."""
    r = w / 2
    hs = h - r
    R = r + grow
    pts = [(-R, 0.0)]
    for i in range(n + 1):
        a = math.pi * (1 - i / n)
        pts.append((R * math.cos(a), hs + R * math.sin(a)))
    pts.append((R, 0.0))
    return pts


def arch_ring(name, w, h, t, depth, F, mc=K.TRIM, y=0.0, n=8, bevel=0.0):
    """Arched casing: a U-shaped band of width t around a round-top opening,
    `depth` deep, its back on y (frame-local, wall face) going toward -y."""
    inner = arch_outline(w, h, n)
    outer = arch_outline(w, h, n, grow=t)
    m = len(inner)
    v = [(x, y - depth, z) for x, z in inner] + [(x, y - depth, z) for x, z in outer] + \
        [(x, y, z) for x, z in inner] + [(x, y, z) for x, z in outer]
    I0, O0, I1, O1 = 0, m, 2 * m, 3 * m
    f = []
    for i in range(m - 1):
        j = i + 1
        f.append((I0 + i, O0 + i, O0 + j, I0 + j))
        f.append((O0 + i, O1 + i, O1 + j, O0 + j))
        f.append((I0 + j, I1 + j, I1 + i, I0 + i))
    f.append((I0, I1, O1, O0))
    f.append((I0 + m - 1, O0 + m - 1, O1 + m - 1, I1 + m - 1))
    return K.poly(name, v, f, F, mc, bevel=bevel, sharp=40, fix_normals=True)


def arch_slab(name, w, h, depth, F, mc, y=0.0, n=8, bevel=0.0):
    """Solid round-top slab (door leaf, glass) centred on frame-local y."""
    prof = arch_outline(w, h, n)[1:-1]     # convex outline without duplicate corners
    prof = [(-w / 2, 0.0)] + prof + [(w / 2, 0.0)]
    # dedupe the spring points (outline already starts/ends on the sides)
    clean = []
    for p in prof:
        if not clean or (abs(clean[-1][0] - p[0]) > 1e-5 or abs(clean[-1][1] - p[1]) > 1e-5):
            clean.append(p)
    return K.prism(name, clean, depth, (0, y, 0), F, mc, bevel=bevel, axis='Y')


# --------------------------------------------------------------------------
# openings
# --------------------------------------------------------------------------
def arched_door(name, at, face, w=0.95, h=2.15, color='door.teal', mc=K.TRIM, lod=0):
    """Storybook plank door with a round top: arched casing with keystone,
    iron strap hinges, ring pull and a small grilled peep window."""
    F = K.frame(at, face)
    yo = -K.LIP
    dm = ('M_Base', color)
    if lod:
        return [arch_slab(f'{name}_slab', w + 0.2, h + 0.1, 0.06, F, mc, y=yo - 0.03, n=5),
                arch_slab(f'{name}_leaf', w, h, 0.06, F, dm, y=yo - 0.05, n=5)]
    p = [arch_slab(f'{name}_leaf', w, h, 0.06, F, dm, y=yo - 0.01, bevel=0.012),
         arch_ring(f'{name}_case', w, h, 0.13, 0.08, F, mc, y=yo + 0.01, bevel=0.012)]
    # keystone
    p.append(K.box(f'{name}_key', (0.16, 0.1, 0.22), (0, yo - 0.06, h + 0.06), F, mc, bevel=0.015, open=('+y',)))
    # plank battens (vertical) + two iron straps
    for i, x in enumerate((-w * 0.25, 0.0, w * 0.25)):
        hh = h - 0.12 - (w / 2 - math.sqrt(max(0.0, (w / 2) ** 2 - x * x)))
        p.append(K.box(f'{name}_plank{i}', (0.025, 0.02, hh - 0.1), (x, yo - 0.045, (hh - 0.1) / 2 + 0.06), F, dm,
                       open=('+y',)))
    for i, z in enumerate((0.45, h - w / 2 - 0.15)):
        p.append(K.box(f'{name}_strap{i}', (w * 0.7, 0.03, 0.07), (-w * 0.12, yo - 0.055, z), F, IRON, bevel=0.008,
                       open=('+y',)))
        p.append(K.cyl(f'{name}_strapend{i}', 0.055, 0.03, (w * 0.23, yo - 0.055, z), F, IRON, segs=6, rot=(90, 0, 0)))
    # peep window with iron grille
    pz = h - w / 2 - 0.05
    p.append(K.box(f'{name}_peep', (0.26, 0.02, 0.26), (0, yo - 0.045, pz + 0.1), F, K.GLASS, open=('+y',)))
    p.append(K.box(f'{name}_peepf', (0.34, 0.025, 0.05), (0, yo - 0.05, pz - 0.05), F, mc, open=('+y',)))
    for i, x in enumerate((-0.06, 0.06)):
        p.append(K.box(f'{name}_bar{i}', (0.02, 0.02, 0.26), (x, yo - 0.06, pz + 0.1), F, IRON, open=('+y',)))
    p.append(K.cyl(f'{name}_ring', 0.06, 0.025, (w / 2 - 0.16, yo - 0.07, 1.0), F, ('M_Base', 'door.yellow'), segs=8,
                   rot=(90, 0, 0)))
    p.append(K.box(f'{name}_thresh', (w + 0.2, 0.12, 0.03), (0, yo - 0.05, 0.0), F, WOOD, open=('+y', '-z')))
    return p


def arched_window(name, at, face, w=0.85, h=1.45, mc=K.TRIM, glass=K.GLASS, lod=0):
    """Round-top casement window: `at` = wall-line point at sill height under
    the centre. Returns (parts, panes)."""
    F = K.frame(at, face)
    yo = -K.LIP
    if lod:
        return ([arch_slab(f'{name}_case', w + 0.2, h + 0.1, 0.04, F, mc, y=yo - 0.02, n=5)],
                [arch_slab(f'{name}_glass', w, h, 0.04, F, glass, y=yo - 0.04, n=5)])
    panes = [arch_slab(f'{name}_glass', w + 0.02, h + 0.01, 0.03, F, glass, y=yo + 0.0)]
    p = [arch_ring(f'{name}_case', w, h, 0.11, 0.06, F, mc, y=yo + 0.005, bevel=0.01)]
    p.append(K.box(f'{name}_key', (0.13, 0.08, 0.17), (0, yo - 0.05, h + 0.05), F, mc, bevel=0.012, open=('+y',)))
    p.append(K.box(f'{name}_sill', (w + 0.34, 0.13, 0.06), (0, yo - 0.065, -0.03), F, mc, bevel=0.015, open=('+y',)))
    hs = h - w / 2
    p.append(K.box(f'{name}_mull', (0.05, 0.04, h - 0.02), (0, yo - 0.02, (h - 0.02) / 2), F, mc, open=('+y', '-z', '+z')))
    p.append(K.box(f'{name}_rail', (w, 0.04, 0.045), (0, yo - 0.025, hs), F, mc, open=('+y', '-x', '+x')))
    p.append(K.box(f'{name}_rail2', (w, 0.04, 0.035), (0, yo - 0.022, hs * 0.5), F, mc, open=('+y', '-x', '+x')))
    for sd in (-1, 1):   # two spokes in the fanlight
        a = math.radians(90 - sd * 50)
        r = w / 2 - 0.02
        cx, cz = math.cos(a) * r / 2, hs + math.sin(a) * r / 2
        p.append(K.box(f'{name}_spoke{sd}', (0.035, 0.035, r), (cx, yo - 0.02, cz), F, mc,
                       rot=(0, sd * 40, 0), open=('+y',)))
    return p, panes


def picture_window(name, at, face, w=2.7, h=1.5, side=0.55, mc=K.TRIM, glass=K.GLASS, lod=0):
    """Mid-century picture window: one big fixed light flanked by narrow
    awning lights, deep sill. `at` = wall-line point at sill height under the
    centre. Returns (parts, panes): the big light is the pane."""
    F = K.frame(at, face)
    yo = -K.LIP
    c = 0.1
    cw = w - 2 * side - 0.08                     # centre light width
    if lod:
        return ([K.box(f'{name}_case', (w + 2 * c, 0.04, h + 0.16), (0, yo - 0.02, h / 2 + 0.03), F, mc, open=('+y', '-z')),
                 K.box(f'{name}_side', (w, 0.045, h), (0, yo - 0.035, h / 2), F, glass, open=('+y', '-z', '+z'))],
                [K.box(f'{name}_glass', (cw, 0.05, h - 0.04), (0, yo - 0.045, h / 2), F, glass, open=('+y',))])
    panes = [K.box(f'{name}_glass', (cw + 0.04, 0.03, h + 0.02), (0, yo - 0.01, h / 2), F, glass, open=('+y',))]
    p = []
    for sd in (-1, 1):
        x = sd * (w / 2 - side / 2)
        p.append(K.box(f'{name}_lite{sd}', (side + 0.02, 0.02, h + 0.02), (x, yo - 0.005, h / 2), F, glass, open=('+y',)))
        p.append(K.box(f'{name}_jamb{sd}', (c, 0.06, h), (sd * (w + c) / 2, yo - 0.03, h / 2), F, mc, open=('+y', '-z', '+z')))
        p.append(K.box(f'{name}_mull{sd}', (0.08, 0.05, h), (sd * (cw / 2 + 0.04), yo - 0.025, h / 2), F, mc,
                       open=('+y', '-z', '+z')))
        p.append(K.box(f'{name}_awn{sd}', (side - 0.02, 0.04, 0.04), (x, yo - 0.02, h * 0.55), F, mc, open=('+y',)))
    p.append(K.box(f'{name}_head', (w + 2 * c + 0.06, 0.07, 0.14), (0, yo - 0.035, h + 0.07), F, mc, bevel=0.012, open=('+y',)))
    p.append(K.box(f'{name}_sill', (w + 2 * c + 0.16, 0.16, 0.07), (0, yo - 0.08, -0.035), F, mc, bevel=0.015, open=('+y',)))
    return p, panes


def shutters(name, at, face, w, h, color='trim.navy', lod=0):
    """Pair of louvred shutters beside a window of width w (casing incl.),
    `at` = wall-line point at sill height under the window centre."""
    F = K.frame(at, face)
    sw = min(0.42, h * 0.3)
    p = []
    for sd in (-1, 1):
        x = sd * (w / 2 + sw / 2 + 0.03)
        p.append(K.box(f'{name}_{sd}', (sw, 0.04, h), (x, -K.LIP - 0.02, h / 2), F, ('M_Base', color),
                       bevel=0 if lod else 0.01, open=('+y',)))
        if lod:
            continue
        n = max(3, int(h / 0.16))
        for i in range(1, n - 1):
            z = h * i / (n - 1)
            if abs(z - h / 2) < 0.06:
                continue
            p.append(K.box(f'{name}_{sd}_l{i}', (sw - 0.1, 0.025, 0.05), (x, -K.LIP - 0.045, z), F, ('M_Base', color),
                           rot=(-30, 0, 0), open=('+y',)))
        p.append(K.box(f'{name}_{sd}_rail', (sw - 0.1, 0.03, 0.07), (x, -K.LIP - 0.05, h / 2), F, ('M_Base', color),
                       open=('+y',)))
    return p


def flower_box(name, at, face, w=1.0, flowers='flower.pink', rng=None, lod=0):
    """Window box on two brackets; `at` = wall-line point at the top of the
    box under the window centre (put it just below the sill)."""
    F = K.frame(at, face)
    d, hb = 0.26, 0.22
    p = [K.box(f'{name}_box', (w, d, hb), (0, -K.LIP - d / 2, -hb / 2), F, WOOD, bevel=0 if lod else 0.015,
               open=('+y',))]
    if lod:
        p.append(K.box(f'{name}_leaf', (w - 0.06, d - 0.04, 0.12), (0, -K.LIP - d / 2, 0.06), F, LEAF, open=('-z',)))
        return p
    for sd in (-1, 1):
        p.append(K.box(f'{name}_brk{sd}', (0.05, d - 0.06, 0.14), (sd * (w / 2 - 0.12), -K.LIP - (d - 0.06) / 2, -hb - 0.07),
                       F, WOOD, open=('+y',)))
    n = max(2, int(w / 0.3))
    for i in range(n):
        x = -w / 2 + w * (i + 0.5) / n
        o = mesh.sphere(f'{name}_leaf{i}', 0.15, (0, 0, 0), mat='M_Base', color='foliage.lime', segs=6, rings=4,
                        scale=(1.25, 0.95, 0.85))
        o.data.transform(F @ Matrix.Translation((x, -K.LIP - d / 2, 0.06)))
        p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
        for k in range(2):
            j = (rng.random() - 0.5) * 0.12 if rng else 0.0
            fl = mesh.sphere(f'{name}_fl{i}_{k}', 0.05, (0, 0, 0), mat='M_Base', color=flowers, segs=4, rings=2)
            fl.data.transform(F @ Matrix.Translation(
                (x + (k - 0.5) * 0.14 + j, -K.LIP - d / 2 - 0.08 + k * 0.06, 0.17 + 0.03 * k)))
            p.append(mesh.finalize(fl, bevel=0, sharp_deg=180))
    return p


def garage_door(name, at, face, w=2.7, h=2.15, rows=4, cols=4, mc=K.TRIM, lod=0):
    """Sectional garage door with raised panels and a row of small lites.
    `at` = wall-line point at the centre of the opening on the ground."""
    F = K.frame(at, face)
    yo = -K.LIP
    c = 0.14
    if lod:
        return [K.box(f'{name}_case', (w + 2 * c, 0.04, h + 0.12), (0, yo - 0.02, (h + 0.12) / 2), F, mc, open=('+y', '-z')),
                K.box(f'{name}_slab', (w, 0.06, h), (0, yo - 0.03, h / 2), F, mc, open=('+y', '-z'))]
    p = [K.box(f'{name}_slab', (w, 0.04, h), (0, yo + 0.01, h / 2), F, mc, open=('+y', '-z'))]
    for sd in (-1, 1):
        p.append(K.box(f'{name}_jamb{sd}', (c, 0.08, h), (sd * (w + c) / 2, yo - 0.04, h / 2), F, mc, bevel=0.012,
                       open=('+y', '-z')))
    p.append(K.box(f'{name}_head', (w + 2 * c + 0.06, 0.09, 0.18), (0, yo - 0.045, h + 0.09), F, mc, bevel=0.014,
                   open=('+y',)))
    rh = h / rows
    pw = (w - 0.12 * (cols + 1)) / cols
    for r in range(rows):
        z = r * rh + rh / 2
        # section joint
        if r:
            p.append(K.box(f'{name}_joint{r}', (w, 0.02, 0.025), (0, yo - 0.005, r * rh), F, ('M_Base', 'concrete.foundation'),
                           open=('+y',)))
        for k in range(cols):
            x = -w / 2 + 0.12 + pw / 2 + k * (pw + 0.12)
            if r == rows - 1:
                p.append(K.box(f'{name}_lite{k}', (pw, 0.02, rh * 0.5), (x, yo - 0.01, z + 0.02), F, K.GLASS, open=('+y',)))
            else:
                p.append(K.box(f'{name}_pan{r}{k}', (pw, 0.035, rh * 0.62), (x, yo - 0.015, z), F, mc, bevel=0.012,
                               open=('+y',)))
    p.append(K.box(f'{name}_handle', (0.22, 0.04, 0.035), (0, yo - 0.04, 0.45), F, IRON, open=('+y',)))
    return p


# --------------------------------------------------------------------------
# masonry
# --------------------------------------------------------------------------
def stone_chimney(name, at, face, w=1.05, d=0.62, top=5.2, shoulder=2.0, stack_w=0.66, course=0.34, rng=None, lod=0):
    """Fieldstone chimney against a wall: rough courses of slightly jittered
    stones in four greys, sloped shoulder, slim stack, flat cap and two
    clay pots. `at` = wall-line point at the chimney centre on the ground."""
    F = K.frame(at, face)
    mc = ('M_Brick', 'concrete.foundation')
    if lod:
        return [K.box(f'{name}_base', (w, d, shoulder + 0.3), (0, -d / 2, (shoulder + 0.3) / 2), F, mc, open=('+y', '-z')),
                K.box(f'{name}_stack', (stack_w, d - 0.08, top - shoulder), (0, -d / 2 + 0.04, (top + shoulder) / 2), F, mc,
                      open=('+y', '-z')),
                K.box(f'{name}_cap', (stack_w + 0.12, d + 0.04, 0.1), (0, -d / 2 + 0.04, top + 0.05), F, K.CONCRETE)]
    p = []
    z = 0.0
    i = 0
    while z < top - 0.05:
        hgt = min(course * (0.8 + 0.4 * rng.random()) if rng else course, top - z)
        zc = z + hgt / 2
        if zc < shoulder:
            ww, dd = w, d
        elif zc < shoulder + 0.45:
            t = (zc - shoulder) / 0.45
            ww, dd = w + (stack_w - w) * t, d - 0.04 * t
        else:
            ww, dd = stack_w, d - 0.06
        jx = (rng.random() - 0.5) * 0.05 if rng else 0.0
        jw = (rng.random() - 0.3) * 0.06 if rng else 0.0
        key = STONE_KEYS[(i * 3 + (int(rng.random() * 4) if rng else 0)) % 4]
        p.append(K.box(f'{name}_c{i}', (ww + jw, dd + abs(jw) * 0.5, hgt + 0.012), (jx, -dd / 2, zc), F,
                       ('M_Brick', key), bevel=0.03, open=('+y',)))
        z += hgt
        i += 1
    p.append(K.box(f'{name}_cap', (stack_w + 0.16, d + 0.02, 0.1), (0, -d / 2 + 0.03, top + 0.05), F, K.CONCRETE, bevel=0.02))
    for k, x in enumerate((-0.13, 0.14)):
        p.append(K.cyl(f'{name}_pot{k}', 0.085, 0.26 + 0.06 * k, (x, -d / 2 + 0.03, top + 0.1 + (0.26 + 0.06 * k) / 2), F,
                       ('M_Brick', 'roof.terracotta'), segs=7, r_top=0.07, bevel=0.01, open=('-z',)))
    return p


def wainscot(name, x0, x1, y0, y1, z1, gaps=(), out=0.07, mc=K.BRICK, cap=K.CONCRETE, lod=0):
    """Brick wainscot band around a rectangle from the ground to z1, with a
    cap course. `gaps` = [(side, a, b)] openings: side in 'front','back',
    'left','right'; a..b along the wall (x for front/back, y for sides)."""
    p = []
    o = out
    walls = {
        'front': ((x0 - o, x1 + o), y0 - o / 2, 'x'),
        'back': ((x0 - o, x1 + o), y1 + o / 2, 'x'),
        'left': ((y0, y1), x0 - o / 2, 'y'),
        'right': ((y0, y1), x1 + o / 2, 'y'),
    }
    for side, ((a, b), c, ax) in walls.items():
        cuts = sorted((g[1], g[2]) for g in gaps if g[0] == side)
        segs, s = [], a
        for ga, gb_ in cuts:
            if ga > s:
                segs.append((s, ga))
            s = max(s, gb_)
        if s < b:
            segs.append((s, b))
        for k, (sa, sb) in enumerate(segs):
            m = (sa + sb) / 2
            L = sb - sa
            if ax == 'x':
                size, loc, csz, cloc = (L, o, z1), (m, c, z1 / 2), (L + 0.04, o + 0.06, 0.07), (m, c - (0.03 if side == 'front' else -0.03), z1 + 0.035)
            else:
                size, loc, csz, cloc = (o, L, z1), (c, m, z1 / 2), (o + 0.06, L, 0.07), (c - (0.03 if side == 'left' else -0.03), m, z1 + 0.035)
            p.append(K.box(f'{name}_{side}{k}', size, loc, mc=mc, bevel=0 if lod else 0.015, open=('-z',)))
            if not lod:
                p.append(K.box(f'{name}_{side}cap{k}', csz, cloc, mc=cap, bevel=0.012))
    return p


def shrub(name, at, r=0.45, rng=None, flowers=None, lod=0):
    """Rounded foundation shrub (2-3 overlapping blobs), optional flowers."""
    x, y, z = at
    p = []
    n = 1 if lod else 3
    for i in range(n):
        dx = (i - 1) * r * 0.55 if n > 1 else 0
        rr = r * (1.0 if i == 1 or n == 1 else 0.78)
        jz = (rng.random() * 0.06) if rng else 0
        o = mesh.sphere(f'{name}_b{i}', rr, (x + dx, y, z + rr * 0.75 + jz), mat='M_Base', color='foliage.hedge',
                        segs=7 if not lod else 5, rings=4 if not lod else 3, scale=(1.0, 0.9, 0.82))
        p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    if flowers and not lod:
        for i in range(4):
            a = (i / 4 + (rng.random() * 0.1 if rng else 0)) * math.tau
            fx, fy = x + math.cos(a) * r * 0.75, y + math.sin(a) * r * 0.6 - 0.1
            f = mesh.sphere(f'{name}_fl{i}', 0.05, (fx, fy, z + r * 1.15 + 0.05 * (i % 2)), mat='M_Base', color=flowers,
                            segs=4, rings=2)
            p.append(mesh.finalize(f, bevel=0, sharp_deg=180))
    return p


# --------------------------------------------------------------------------
# roofs
# --------------------------------------------------------------------------
def shed_dormer(name, x0, x1, y_front, y_back, z_low, z_eave, z_back, overhang=0.3, side=0.22, thick=0.13,
                windows=3, win_w=0.95, win_h=0.72, win_z=None, mc=K.TRIM, siding=K.SIDING, roof_mc=K.ROOF, lod=0):
    """Wide shed dormer on a front roof slope: body from z_low (buried in the
    main roof) to the eave line, shed roof rising back from z_eave at
    y_front to z_back at y_back (tuck y_back under the main ridge), ribbon of
    `windows` craftsman windows on the face."""
    p = []
    sl = (z_back - z_eave) / (y_back - y_front)
    prof = [(y_front, z_low), (y_back, z_low), (y_back, z_back - 0.02), (y_front, z_eave)]
    p.append(K.prism(f'{name}_body', prof, x1 - x0, ((x0 + x1) / 2, 0, 0), mc=siding, axis='X',
                     bevel=0 if lod else 0.015))
    ya = y_front - overhang
    yb = y_back + 0.05
    za = z_eave - overhang * sl
    roof = [(ya, za), (yb, z_back + 0.05 * sl), (yb, z_back + 0.05 * sl + thick), (ya, za + thick)]
    p.append(K.prism(f'{name}_roof', roof, x1 - x0 + 2 * side, ((x0 + x1) / 2, 0, 0), mc=roof_mc, axis='X',
                     bevel=0 if lod else 0.02))
    # fascia board along the front edge
    p.append(K.box(f'{name}_fascia', (x1 - x0 + 2 * side + 0.04, 0.05, 0.2), ((x0 + x1) / 2, ya - 0.02, za + thick / 2 - 0.04),
                   mc=mc, bevel=0 if lod else 0.012))
    if not lod:
        for sd, x in ((-1, x0), (1, x1)):
            p.append(K.box(f'{name}_cb{sd}', (0.12, 0.1, z_eave - z_low - 0.05), (x - sd * 0.045, y_front - 0.03,
                                                                                  (z_eave + z_low) / 2 - 0.03),
                           mc=mc, bevel=0.01, open=('-z',)))
            # side fascia (rake) following the shed slope
            ln = math.hypot(yb - ya, (yb - ya) * sl)
            ang = math.degrees(math.atan(sl))
            p.append(K.box(f'{name}_rake{sd}', (0.05, ln, 0.16), (x + sd * (side + 0.02), (ya + yb) / 2,
                                                                  (za + z_back) / 2 + thick / 2 - 0.03),
                           mc=mc, rot=(ang, 0, 0)))
    # window ribbon
    span = x1 - x0
    zw = win_z if win_z is not None else z_low + (z_eave - z_low - win_h) * 0.62
    gap = (span - windows * win_w) / (windows + 1)
    for i in range(windows):
        x = x0 + gap + win_w / 2 + i * (win_w + gap)
        p += K.window(f'{name}_win{i}', (x, y_front, zw), 'front', w=win_w, h=win_h, upper=2, meeting=0.55, lod=lod)
    return p


def swept_gable(name, xc, hw, y0, y1, z_eave, pitch, sweep=1.1, drop=0.6, over_l=0.28, thick=0.15, n=6,
                mc=K.ROOF, trim=K.TRIM, lod=0):
    """Steep front-gable roof whose right-hand eave sweeps out and down in a
    concave curve (storybook catslide). The ridge runs along Y from y0 (front,
    rake included) to y1 (bury it in the main roof). Returns (parts, apex_z,
    right_end_x)."""
    za = z_eave + hw * pitch + thick
    xl = xc - hw - over_l
    top = [(xl, za - (hw + over_l) * pitch), (xc, za)]
    # straight right slope to the wall line, then the swoop
    x1 = xc + hw
    z1 = za - hw * pitch
    k = pitch
    L = sweep
    for i in range(1, n + 1):
        d = L * i / n
        # slope eases from k to 0.22k; drop the end `drop` below the eave line
        z = z1 - k * d + (k * 0.78 / (2 * L)) * d * d
        top.append((x1 + d, z))
    top.insert(2, (x1, z1))
    # adjust to hit the requested drop at the end
    zend = top[-1][1]
    want = z_eave - drop + thick
    if abs(zend - want) > 1e-3:
        for i in range(3, len(top)):
            t = (top[i][0] - x1) / L
            top[i] = (top[i][0], top[i][1] + (want - zend) * t * t)
    bot = [(x, z - thick) for x, z in top]
    p = [strip_solid(f'{name}_slab', top, bot, y0, y1, mc=mc, bevel=0 if lod else 0.02)]
    if not lod:
        # barge board on the front edge, following the profile
        btop = [(x, z + 0.015) for x, z in top]
        bbot = [(x, z - thick - 0.2) for x, z in top]
        p.append(strip_solid(f'{name}_barge', btop, bbot, y0 - 0.06, y0 + 0.02, mc=trim, bevel=0.012))
        # ridge cap
        p.append(K.box(f'{name}_ridge', (0.14, y1 - y0, 0.14), (xc, (y0 + y1) / 2, za - 0.04), mc=mc, rot=(0, 45, 0),
                       bevel=0.015))
    return p, za, top[-1][0]


def report(parts):
    """Debug: print triangles per name prefix when A2_TRIS is set."""
    import os
    if not os.environ.get('A2_TRIS'):
        return
    agg = {}
    for o in parts:
        if o.type == 'MESH':
            k = o.name.split('_')[0]
            agg[k] = agg.get(k, 0) + mesh.tri_count(o)
    print('GB_PARTS ' + ' '.join(f'{k}={v}' for k, v in sorted(agg.items(), key=lambda kv: -kv[1])))
