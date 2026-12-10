"""_b6c_kit — B6c's private pieces for city-street buildings (shops, flats,
terraces, a church, a garage). Built on gb.kit_house and _a8_kit (both
read-only here).

Same conventions as kit_house: world space, the building faces -Y,
wall-mounted pieces take `at` = a point ON THE WALL LINE and `face`
('front', 'back', 'left', 'right' or degrees, local -y = out of the wall);
every function returns a flat list of finalised objects; `lod=1` returns a
cheap version with the same silhouette (often nothing for small dressing).

Pieces: letters (painted block lettering), shopfront, shop_door, awning,
roll_shutter, blade_sign, crate_stand, bench, bistro_set, parasol,
hvac, roof_hatch, sat_dish, antenna, scaffold, tyre_stack, downpipe,
poster, neon, var_node (variant node from parts).
"""
import math
from mathutils import Matrix, Vector
import gb
from gb import mesh, kit_house as K
import _a8_kit as A

F = K.frame
box = K.box
STEEL = A.STEEL
ALU = A.ALU
STONE = A.STONE
INK = A.INK
WOOD = A.WOOD
GLASS = K.GLASS
GLASS_D = A.GLASS_D
RUBBER = ('M_Base', 'rubber')
EMIT_L = ('M_Emit', 'emit.lamp')


# --------------------------------------------------------------------------
# lettering (3 x 5 block font, merged into rectangles)
# --------------------------------------------------------------------------
FONT = {
    'A': ('.#.', '#.#', '###', '#.#', '#.#'), 'B': ('##.', '#.#', '##.', '#.#', '##.'),
    'C': ('.##', '#..', '#..', '#..', '.##'), 'D': ('##.', '#.#', '#.#', '#.#', '##.'),
    'E': ('###', '#..', '##.', '#..', '###'), 'F': ('###', '#..', '##.', '#..', '#..'),
    'G': ('.##', '#..', '#.#', '#.#', '.##'), 'H': ('#.#', '#.#', '###', '#.#', '#.#'),
    'I': ('###', '.#.', '.#.', '.#.', '###'), 'K': ('#.#', '##.', '#..', '##.', '#.#'),
    'L': ('#..', '#..', '#..', '#..', '###'), 'M': ('#.#', '###', '###', '#.#', '#.#'),
    'N': ('##.', '#.#', '#.#', '#.#', '#.#'), 'O': ('###', '#.#', '#.#', '#.#', '###'),
    'P': ('##.', '#.#', '##.', '#..', '#..'), 'R': ('##.', '#.#', '##.', '#.#', '#.#'),
    'S': ('###', '#..', '###', '..#', '###'), 'T': ('###', '.#.', '.#.', '.#.', '.#.'),
    'U': ('#.#', '#.#', '#.#', '#.#', '###'), 'W': ('#.#', '#.#', '###', '###', '#.#'),
    'Y': ('#.#', '#.#', '.#.', '.#.', '.#.'), 'Z': ('###', '..#', '.#.', '#..', '###'),
    'V': ('#.#', '#.#', '#.#', '#.#', '.#.'), 'X': ('#.#', '#.#', '.#.', '#.#', '#.#'),
    '2': ('##.', '..#', '.#.', '#..', '###'), '4': ('#.#', '#.#', '###', '..#', '..#'),
    '7': ('###', '..#', '.#.', '.#.', '.#.'), '1': ('##.', '.#.', '.#.', '.#.', '###'),
    '-': ('...', '...', '###', '...', '...'), ' ': ('...', '...', '...', '...', '...'),
}


def _glyph_rects(rows):
    """Cells -> rectangles (col0, row0, w, h): horizontal runs, then runs
    with the same span in consecutive rows are merged vertically."""
    runs = []
    for r, row in enumerate(rows):
        c = 0
        while c < 3:
            if row[c] == '#':
                c0 = c
                while c < 3 and row[c] == '#':
                    c += 1
                runs.append([c0, r, c - c0, 1])
            else:
                c += 1
    merged = []
    for run in runs:
        for m in merged:
            if m[0] == run[0] and m[2] == run[2] and m[1] + m[3] == run[1]:
                m[3] += 1
                break
        else:
            merged.append(run)
    return merged


def text_width(text, h):
    c = h / 5
    return len(text) * 3 * c + (len(text) - 1) * c


def letters(name, text, at, face, h=0.5, depth=0.04, mc=('M_Base', 'trim.cream'), lod=0):
    """Raised block lettering centred on `at` (wall point at the middle of
    the text), `h` tall, standing `depth` proud of the wall."""
    if lod:
        return []
    M = F(at, face)
    c = h / 5
    W = text_width(text, h)
    p = []
    for i, ch in enumerate(text):
        x0 = -W / 2 + i * 4 * c
        for k, (c0, r0, w, hh) in enumerate(_glyph_rects(FONT[ch])):
            cx = x0 + (c0 + w / 2) * c
            cz = h / 2 - (r0 + hh / 2) * c
            p.append(box(f'{name}_{i}_{k}', (w * c, depth, hh * c), (cx, -depth / 2, cz), M, mc, open=('+y',)))
    return p


# --------------------------------------------------------------------------
# shopfronts
# --------------------------------------------------------------------------
def shopfront(name, x0, x1, y, z0=0.0, h=3.0, door=None, door_w=1.0, recess=0.9, riser=0.5,
              transom=0.45, frame=('M_Trim', 'trim.forest'), riser_mc=None, glass=GLASS, mullions=2,
              panes=None, pane_range=None, lod=0, step=STONE, door_color='door.navy', side_glass=True):
    """Traditional shopfront filling the opening x0..x1 on the front wall
    line y, from z0 to z0+h (the fascia goes above, see fascia()). `door` =
    x of a recessed door (or None); the recess runs `recess` m back with
    glazed returns and a tiled floor at z0. Display glass between x
    positions in `pane_range` goes into `panes` (breakable feature window).
    Returns (parts, info) with info['door'] = threshold point."""
    p = []
    riser_mc = riser_mc or frame
    fw = 0.12                     # frame member width
    zr, zt = z0 + riser, z0 + h - transom
    bev = 0 if lod else 0.012
    # glazed bays between the door opening and the ends
    bays = []
    if door is None:
        bays.append((x0, x1))
    else:
        dl, dr = door - door_w / 2 - 0.25, door + door_w / 2 + 0.25
        if dl - x0 > 0.3:
            bays.append((x0, dl))
        if x1 - dr > 0.3:
            bays.append((dr, x1))
    for bi, (a, b) in enumerate(bays):
        # stall riser with a sunk panel
        p.append(box(f'{name}_riser{bi}', (b - a, 0.14, riser), ((a + b) / 2, y - 0.07, z0 + riser / 2), mc=riser_mc,
                     bevel=bev, open=('+y', '-z')))
        if not lod and b - a > 1.0:
            p.append(box(f'{name}_rpan{bi}', (b - a - 0.4, 0.04, riser - 0.22), ((a + b) / 2, y - 0.16, z0 + riser / 2),
                         mc=riser_mc, bevel=0.008, open=('+y',)))
        # sill on the riser
        p.append(box(f'{name}_sill{bi}', (b - a + 0.04, 0.2, 0.06), ((a + b) / 2, y - 0.1, zr + 0.03), mc=frame,
                     open=('+y',)))
        # display glass, split by mullions
        n = max(1, mullions if b - a > 2.6 else 1)
        gw = (b - a) / n
        for k in range(n):
            ga, gb_ = a + k * gw, a + (k + 1) * gw
            gx = (ga + gb_) / 2
            into = panes is not None and pane_range and pane_range[0] <= gx <= pane_range[1]
            g = box(f'{name}_g{bi}{k}', (gw, 0.03, zt - zr - 0.06), (gx, y - 0.02, (zr + 0.06 + zt) / 2), mc=glass,
                    open=('+y',))
            (panes if into else p).append(g)
        if not lod:
            for k in range(1, n):
                xm = a + k * gw
                p.append(box(f'{name}_mul{bi}{k}', (0.08, 0.1, zt - zr), (xm, y - 0.07, (zr + zt) / 2), mc=frame,
                             open=('+y', '-z', '+z')))
        # transom bar + transom lights
        p.append(box(f'{name}_tbar{bi}', (b - a, 0.14, 0.1), ((a + b) / 2, y - 0.07, zt), mc=frame, open=('+y',)))
        if lod:
            p.append(box(f'{name}_tg{bi}', (b - a, 0.03, transom - 0.05), ((a + b) / 2, y - 0.02, zt + transom / 2),
                         mc=glass, open=('+y',)))
        else:
            nt = max(2, round((b - a) / 1.0))
            tw = (b - a) / nt
            for k in range(nt):
                p.append(box(f'{name}_tg{bi}{k}', (tw - 0.07, 0.02, transom - 0.12),
                             (a + (k + 0.5) * tw, y - 0.015, zt + transom / 2 + 0.01), mc=glass, open=('+y',)))
            p.append(box(f'{name}_tback{bi}', (b - a, 0.03, transom), ((a + b) / 2, y + 0.005, zt + transom / 2),
                         mc=frame, open=('+y',)))
    # pilasters at the ends and the door piers
    piers = [x0, x1] + ([door - door_w / 2 - 0.25, door + door_w / 2 + 0.25] if door is not None else [])
    for k, px in enumerate(piers):
        wdt = 0.3 if k < 2 else 0.16
        sx = px + (wdt / 2 if k == 0 else -wdt / 2 if k == 1 else 0)
        p.append(box(f'{name}_pil{k}', (wdt, 0.2, h), (sx, y - 0.1, z0 + h / 2), mc=frame, bevel=bev, open=('+y', '-z')))
        if not lod and k < 2:
            p.append(box(f'{name}_pilb{k}', (wdt + 0.08, 0.26, 0.4), (sx, y - 0.13, z0 + 0.2), mc=frame, bevel=0.012,
                         open=('+y', '-z')))
            p.append(box(f'{name}_pilc{k}', (wdt + 0.1, 0.28, 0.14), (sx, y - 0.14, z0 + h - 0.07), mc=frame,
                         bevel=0.012, open=('+y',)))
    info = {}
    if door is not None and recess <= 0.05:
        p += shop_door(f'{name}_door', (door, y, z0), 'front', w=door_w, h=min(2.25, h - transom - 0.05), mc=frame,
                       color=door_color, lod=lod)
        dh = min(2.25, h - transom - 0.05)
        p.append(box(f'{name}_dhead', (door_w + 0.3, 0.1, h - dh), (door, y - 0.05, z0 + dh + (h - dh) / 2), mc=frame,
                     open=('+y',)))
        if not lod:
            p.append(box(f'{name}_dtg', (door_w - 0.1, 0.02, h - dh - 0.3), (door, y - 0.105, z0 + dh + (h - dh) / 2 + 0.05),
                         mc=glass, open=('+y',)))
        info['door'] = (door, y, z0)
    elif door is not None:
        dl, dr = door - door_w / 2 - 0.17, door + door_w / 2 + 0.17
        yb = y + recess
        # recess: returns (glazed), ceiling, back wall above the door, tiled floor
        for k, rx in enumerate((dl, dr)):
            ang = 'right' if k == 0 else 'left'
            p.append(box(f'{name}_ret{k}', (0.06, recess, h), (rx + (-0.03 if k == 0 else 0.03), y + recess / 2, z0 + h / 2),
                         mc=frame, open=('-z',)))
            if side_glass and not lod:
                p.append(box(f'{name}_retg{k}', (0.03, recess - 0.2, zt - zr - 0.1),
                             (rx + (0.0 if k == 0 else 0.0), y + recess / 2, (zr + zt) / 2), mc=glass,
                             open=('-z', '+z')))
                p.append(box(f'{name}_retr{k}', (0.1, recess, riser), (rx, y + recess / 2, z0 + riser / 2), mc=riser_mc,
                             open=('-z',)))
        p.append(box(f'{name}_rceil', (dr - dl, recess, 0.06), (door, y + recess / 2, z0 + h - 0.03), mc=frame,
                     open=('+z',)))
        p.append(box(f'{name}_rback', (dr - dl, 0.05, h - 2.25), (door, yb + 0.02, z0 + 2.25 + (h - 2.25) / 2), mc=frame,
                     open=('+y',)))
        p.append(box(f'{name}_floor', (dr - dl, recess + 0.3, 0.06), (door, y + recess / 2 - 0.15, z0 + 0.03 - 0.0),
                     mc=step, bevel=bev))
        p += shop_door(f'{name}_door', (door, yb, z0), 'front', w=door_w, h=2.25, mc=frame, color=door_color, lod=lod)
        info['door'] = (door, yb, z0)
    return p, info


def fascia(name, x0, x1, y, z, h=0.7, proj=0.22, mc=('M_Trim', 'trim.forest'), cap=None, brackets=True,
           text=None, text_mc=('M_Base', 'trim.cream'), text_h=None, lod=0):
    """Sign fascia over a shopfront: board from z to z+h standing `proj`
    proud, capped with a moulding and end consoles; optional lettering."""
    cap = cap or mc
    p = [box(f'{name}_board', (x1 - x0, proj, h), ((x0 + x1) / 2, y - proj / 2, z + h / 2), mc=mc,
             bevel=0 if lod else 0.015, open=('+y',)),
         box(f'{name}_cap', (x1 - x0 + 0.2, proj + 0.14, 0.12), ((x0 + x1) / 2, y - (proj + 0.14) / 2, z + h + 0.06),
             mc=cap, bevel=0 if lod else 0.015, open=('+y',))]
    if lod:
        return p
    p.append(box(f'{name}_bed', (x1 - x0, proj + 0.06, 0.06), ((x0 + x1) / 2, y - (proj + 0.06) / 2, z - 0.03), mc=cap,
                 open=('+y',)))
    if brackets:
        for k, x in enumerate((x0 + 0.12, x1 - 0.12)):
            p.append(box(f'{name}_con{k}', (0.24, proj + 0.12, h + 0.3), (x, y - (proj + 0.12) / 2, z + h / 2 - 0.1),
                         mc=cap, bevel=0.015, open=('+y',)))
    if text:
        th = text_h or h * 0.56
        p += letters(f'{name}_t', text, ((x0 + x1) / 2, y - proj, z + h / 2), 'front', h=th, mc=text_mc)
    return p


def shop_door(name, at, face, w=1.0, h=2.25, mc=('M_Trim', 'trim.forest'), color='door.navy', glass=GLASS, lod=0):
    """Glazed shop door: thick stiles and a kick rail in `mc`, big lite,
    push bar. `at` = wall-line point at the threshold centre."""
    M = F(at, face)
    if lod:
        return [box(f'{name}_slab', (w, 0.06, h), (0, -0.03, h / 2), M, mc, open=('+y', '-z'))]
    p = [box(f'{name}_glass', (w - 0.24, 0.02, h - 0.62), (0, -0.02, 0.4 + (h - 0.62) / 2 + 0.06), M, glass,
             open=('+y',))]
    for k in (-1, 1):
        p.append(box(f'{name}_stile{k}', (0.12, 0.07, h), (k * (w / 2 - 0.06), -0.035, h / 2), M, mc, open=('+y', '-z')))
    p.append(box(f'{name}_kick', (w - 0.24, 0.07, 0.42), (0, -0.035, 0.21), M, mc, open=('+y', '-z')))
    p.append(box(f'{name}_head', (w - 0.24, 0.07, 0.14), (0, -0.035, h - 0.07), M, mc, open=('+y',)))
    p.append(box(f'{name}_bar', (w * 0.6, 0.06, 0.05), (0, -0.1, 1.05), M, ('M_Base', 'metal.chrome')))
    p.append(box(f'{name}_plate', (0.5, 0.02, 0.18), (0, -0.075, 1.55), M, ('M_Base', color), open=('+y',)))
    return p


# --------------------------------------------------------------------------
# awnings, shutters, signs
# --------------------------------------------------------------------------
def awning(name, x0, x1, y, z_top, proj=1.3, drop=0.75, valance=0.3, stripe=0.5,
           colors=('cloth.red', 'cloth.white'), mat='M_Base', frame=STEEL, cheeks=True, lod=0):
    """Sloped canvas awning hung from the wall line y at z_top, `proj` out
    and `drop` down, with a hanging valance; stripes run down the slope."""
    yf, zl = y - proj, z_top - drop
    t = 0.04
    prof = [(y, z_top), (y, z_top - 0.08), (yf + t, zl - t * 0.6), (yf + t, zl - valance), (yf, zl - valance), (yf, zl)]
    L = x1 - x0
    p = []
    if lod:
        p.append(K.prism(f'{name}_c', prof, L, ((x0 + x1) / 2, 0, 0), mc=(mat, colors[0]), axis='X'))
        return p
    n = max(2, round(L / stripe))
    sw = L / n
    for i in range(n):
        p.append(K.prism(f'{name}_s{i}', prof, sw + 0.002, (x0 + (i + 0.5) * sw, 0, 0), mc=(mat, colors[i % 2]),
                         axis='X'))
    if cheeks:
        tri = [(y, z_top - 0.02), (yf + 0.02, zl - 0.02), (y, zl - 0.02)]
        for k, x in enumerate((x0 + 0.015, x1 - 0.015)):
            p.append(K.prism(f'{name}_ch{k}', tri, 0.03, (x, 0, 0), mc=(mat, colors[0]), axis='X'))
    # roller bar at the head + two arms to the front rail
    p.append(K.cyl(f'{name}_roll', 0.06, L + 0.1, ((x0 + x1) / 2, y - 0.08, z_top + 0.02), mc=frame, segs=6,
                   rot=(0, 90, 0)))
    for k, x in enumerate((x0 + 0.25, x1 - 0.25)):
        a, b = Vector((y, z_top - drop * 0.9 - 0.05)), Vector((yf + 0.08, zl - 0.06))
        d = b - a
        ang = math.degrees(math.atan2(d.y, d.x))
        p.append(box(f'{name}_arm{k}', (0.04, d.length, 0.04), (x, (a.x + b.x) / 2, (a.y + b.y) / 2), mc=frame,
                     rot=(ang, 0, 0)))
    return p


def flat_canopy(name, x0, x1, y, z, proj=1.2, h=0.35, mc=('M_Trim', 'trim.forest'), soffit=STEEL, lod=0):
    """Box canopy (modern shop / garage office): deep fascia, soffit."""
    return [box(f'{name}_b', (x1 - x0, proj, h), ((x0 + x1) / 2, y - proj / 2, z + h / 2), mc=mc,
                bevel=0 if lod else 0.02, open=('+y',))]


def roll_shutter(name, x0, x1, y, z0, z1, mc=ALU, housing=None, rib=0.16, lod=0):
    """Ribbed roll-down security shutter in front of an opening, with its
    housing box at the head. Built in a local frame whose origin is the
    centre of the TOP edge of the opening (x mid, y, z1): pass the result
    through var_node/pivot for an animated door."""
    housing = housing or mc
    H = z1 - z0
    L = x1 - x0
    cx = (x0 + x1) / 2
    p = []
    if lod:
        p.append(box(f'{name}_sh', (L, 0.06, H), (cx, y - 0.05, z0 + H / 2), mc=mc, open=('+y',)))
    else:
        # zig-zag rib profile in (y, z), extruded along X
        prof = []
        n = max(2, int(H / rib))
        r = H / n
        prof.append((y, z0))
        for i in range(n):
            za = z0 + i * r
            prof += [(y - 0.06, za + 0.015), (y - 0.08, za + r * 0.5), (y - 0.06, za + r - 0.015)]
        prof.append((y, z1))
        p.append(K.prism(f'{name}_sh', prof[::-1], L, (cx, 0, 0), mc=mc, axis='X'))
        p.append(box(f'{name}_bot', (L, 0.1, 0.06), (cx, y - 0.07, z0 + 0.03), mc=STEEL))
        for k, x in enumerate((x0 - 0.03, x1 + 0.03)):
            p.append(box(f'{name}_guide{k}', (0.07, 0.1, H), (x, y - 0.06, z0 + H / 2), mc=STEEL, open=('+y', '-z')))
    p.append(box(f'{name}_hous', (L + 0.16, 0.32, 0.34), (cx, y - 0.16, z1 + 0.17), mc=housing,
                 bevel=0 if lod else 0.015, open=('+y',)))
    return p


def blade_sign(name, at, face, w=0.8, h=0.8, panel=('M_Base', 'door.red'), edge=('M_Base', 'trim.cream'),
               icon=None, icon_mc=('M_Base', 'trim.cream'), arm=STEEL, lod=0):
    """Projecting blade sign: wall plate, arm, hanging panel perpendicular
    to the wall. `at` = wall point at the arm. `icon` in ('cup', 'disc',
    'shirt', 'key', 'cross', 'wrench', text) drawn on both faces."""
    M = F(at, face)
    off = 0.25
    p = [box(f'{name}_panel', (0.08, w, h), (0, -off - w / 2, -h / 2 - 0.12), M, panel, bevel=0 if lod else 0.015)]
    if lod:
        return p
    p.append(box(f'{name}_edge', (0.1, w + 0.08, 0.08), (0, -off - w / 2, -0.12 + 0.02), M, edge))
    p.append(box(f'{name}_arm', (0.05, w + off + 0.1, 0.05), (0, -(w + off) / 2 - 0.05, 0.02), M, arm))
    p.append(box(f'{name}_plate', (0.2, 0.04, 0.4), (0, -0.02, -0.08), M, arm, open=('+y',)))
    p.append(box(f'{name}_brace', (0.04, 0.5, 0.04), (0, -0.25, -0.2), M, arm, rot=(-30, 0, 0)))
    for k in (-1, 1):
        p.append(box(f'{name}_hook{k}', (0.03, 0.03, 0.12), (0, -off - w / 2 + k * (w / 2 - 0.1), -0.06), M, arm))
    cy, cz = -off - w / 2, -h / 2 - 0.12
    for s in (-1, 1):
        sx = s * 0.045
        def b(nm, size, loc, mc=icon_mc, rot=(0, 0, 0)):
            p.append(box(f'{name}_{nm}{s}', (0.02, size[0], size[1]), (sx + s * 0.005, cy + loc[0], cz + loc[1]), M, mc,
                         rot=rot))
        if icon == 'cup':
            b('cup', (w * 0.36, h * 0.3), (0.03, -0.05))
            b('cuph', (w * 0.1, h * 0.14), (-w * 0.22, -0.02))
            b('sauc', (w * 0.56, h * 0.06), (0.03, -h * 0.24))
            b('steam', (w * 0.05, h * 0.2), (0.0, h * 0.24))
        elif icon == 'disc':
            p.append(K.cyl(f'{name}_disc{s}', min(w, h) * 0.3, 0.02, (sx + s * 0.005, cy, cz), M, icon_mc, segs=12,
                           rot=(0, 90, 0)))
        elif icon == 'shirt':
            b('body', (w * 0.36, h * 0.42), (0, -0.05))
            b('slv', (w * 0.68, h * 0.14), (0, h * 0.1))
        elif icon == 'cross':
            b('v', (w * 0.14, h * 0.6), (0, 0))
            b('h', (w * 0.44, h * 0.14), (0, h * 0.08))
        elif icon == 'wrench':
            b('shaft', (w * 0.12, h * 0.62), (0, 0), rot=(35, 0, 0))
            b('jaw', (w * 0.3, h * 0.16), (w * 0.18, h * 0.24), rot=(35, 0, 0))
        elif isinstance(icon, str) and icon:
            # small text turned to face along the wall (both sides)
            ang = (90 if s > 0 else -90)
            Mt = M @ Matrix.Translation((sx + s * 0.01, cy, cz)) @ Matrix.Rotation(math.radians(ang), 4, 'Z')
            th = min(h * 0.3, w * 0.9 / (len(icon) * 0.8))
            for o in letters(f'{name}_tx{s}', icon, (0, 0, 0), 0, h=th, depth=0.02, mc=icon_mc):
                o.data.transform(Mt)
                p.append(o)
    return p


def poster(name, at, face, w, h, mc, lod=0):
    """Flat poster / decal panel stuck on glass or a wall (`at` = centre)."""
    if lod:
        return []
    return [box(name, (w, 0.02, h), (0, -0.02, 0), F(at, face), mc, open=('+y',))]


def neon(name, at, face, text='OPEN', h=0.22, mc=('M_Emit', 'emit.led_red'), lod=0):
    """Glowing window sign (M_Emit lettering on a dark back plate)."""
    if lod:
        return []
    M = F(at, face)
    W = text_width(text, h)
    p = [box(f'{name}_back', (W + 0.16, 0.02, h + 0.14), (0, -0.04, 0), M, INK, open=('+y',))]
    for o in letters(f'{name}_t', text, (0, -0.05, 0), 0, h=h, depth=0.02, mc=mc):
        o.data.transform(M)
        p.append(o)
    return p


# --------------------------------------------------------------------------
# street furniture & dressing
# --------------------------------------------------------------------------
def crate_stand(name, x0, x1, y_wall, colors=('hazard.orange', 'flower.red', 'foliage.lime', 'hazard.yellow'),
                lod=0):
    """Fruit & veg display along a shop window: a sloped trestle of open
    crates heaped with produce, more crates stacked below."""
    p = []
    L = x1 - x0
    d = 0.9
    yb, yf = y_wall - 0.05, y_wall - 0.05 - d
    if lod:
        p.append(K.prism(f'{name}_tab', [(yb, 1.05), (yf, 0.78), (yf, 0.0), (yb, 0.0)], L, ((x0 + x1) / 2, 0, 0),
                         mc=WOOD, axis='X'))
        return p
    for k, x in enumerate((x0 + 0.06, x1 - 0.06)):
        p.append(K.prism(f'{name}_leg{k}', [(yb, 1.0), (yf + 0.05, 0.72), (yf + 0.05, 0.0), (yf + 0.12, 0.0),
                                            (yb - 0.08, 0.0), (yb, 0.0)], 0.08, (x, 0, 0), mc=WOOD, axis='X'))
    n = max(2, round(L / 0.62))
    cw = L / n
    tilt = math.degrees(math.atan2(0.28, d))
    for i in range(n):
        cx = x0 + (i + 0.5) * cw
        p.append(box(f'{name}_cr{i}', (cw - 0.06, d - 0.04, 0.2), (cx, (yb + yf) / 2, 0.98), mc=WOOD,
                     rot=(-tilt, 0, 0), open=('-z',)))
        o = mesh.sphere(f'{name}_pr{i}', 0.5, (0, 0, 0), mat='M_Base', color=colors[i % len(colors)], segs=6, rings=3,
                        scale=((cw - 0.14), (d - 0.14), 0.22))
        o.rotation_euler = (math.radians(-tilt), 0, 0)
        o.location = (cx, (yb + yf) / 2, 1.08)
        p.append(K._place(o, Matrix.Identity(4), 0, sharp=180))
    # crates on the ground under the table
    nl = max(1, (n + 1) // 2)
    for i in range(nl):
        cx = x0 + 0.4 + i * (L - 0.8) / max(1, nl - 1)
        p.append(box(f'{name}_low{i}', (0.55, 0.4, 0.3), (cx, yb - 0.32, 0.15), mc=WOOD, open=('-z',)))
        o = mesh.sphere(f'{name}_lp{i}', 0.5, (cx, yb - 0.32, 0.32), mat='M_Base', color=colors[(i + 2) % len(colors)],
                        segs=6, rings=3, scale=(0.45, 0.3, 0.14))
        p.append(mesh.finalize(o, bevel=0, sharp_deg=180))
    return p


def bench(name, at, face, w=1.6, mc=('M_Base', 'wood.natural'), frame=STEEL, lod=0):
    """Slatted bench, `at` = ground point at the centre of its back edge."""
    M = F(at, face)
    if lod:
        return [box(f'{name}_seat', (w, 0.45, 0.08), (0, -0.25, 0.45), M, mc)]
    p = [box(f'{name}_seat', (w, 0.42, 0.05), (0, -0.23, 0.45), M, mc, bevel=0.01),
         box(f'{name}_bk', (w, 0.04, 0.28), (0, -0.03, 0.7), M, mc, bevel=0.01, rot=(-8, 0, 0))]
    for k in (-1, 1):
        x = k * (w / 2 - 0.12)
        p.append(K.prism(f'{name}_end{k}', [(0.0, 0.85), (-0.04, 0.85), (-0.06, 0.43), (-0.42, 0.43), (-0.4, 0.0),
                                           (-0.34, 0.0), (-0.34, 0.38), (-0.04, 0.38), (0.0, 0.0), (0.02, 0.0)],
                         0.05, (x, 0, 0), M, frame, axis='X'))
    return p


def bistro_set(name, at, rot=0.0, chairs=2, top=('M_Base', 'trim.white'), frame=STEEL, chair_mc=None, lod=0):
    """Round café table with chairs; `at` = ground point under the table."""
    chair_mc = chair_mc or frame
    M = F(at, rot)
    if lod:
        return [K.cyl(f'{name}_top', 0.36, 0.74, (0, 0, 0.37), M, top, segs=6)]
    p = [K.cyl(f'{name}_top', 0.36, 0.04, (0, 0, 0.74), M, top, segs=10),
         K.cyl(f'{name}_stem', 0.035, 0.7, (0, 0, 0.37), M, frame, segs=6, open=('-z', '+z')),
         K.cyl(f'{name}_foot', 0.22, 0.04, (0, 0, 0.02), M, frame, segs=8)]
    for i in range(chairs):
        a = math.radians(i * 360 / chairs + 90)
        cx, cy = math.cos(a) * 0.62, math.sin(a) * 0.62
        Mc = M @ F((cx, cy, 0), math.degrees(a) - 90)
        p.append(box(f'{name}_seat{i}', (0.4, 0.4, 0.04), (0, 0, 0.46), Mc, chair_mc, bevel=0.008))
        p.append(box(f'{name}_back{i}', (0.38, 0.04, 0.36), (0, 0.2, 0.68), Mc, chair_mc, rot=(-6, 0, 0)))
        for j, lx in enumerate((-0.17, 0.17)):
            p.append(box(f'{name}_leg{i}{j}', (0.03, 0.36, 0.45), (lx, 0.0, 0.225), Mc, frame, open=('-z', '+z')))
    return p


def parasol(name, at, colors=('cloth.white', 'cloth.teal'), r=1.2, h=2.3, lod=0):
    x, y, z = at
    p = [K.cyl(f'{name}_pole', 0.03, h, (x, y, z + h / 2), mc=WOOD, segs=6, open=('-z',))]
    p.append(K.cyl(f'{name}_can', r, 0.45, (x, y, z + h - 0.15), mc=('M_Base', colors[0]), segs=8 if not lod else 6,
                   r_top=0.06, bevel=0 if lod else 0.01))
    if not lod:
        p.append(K.cyl(f'{name}_val', r, 0.12, (x, y, z + h - 0.43), mc=('M_Base', colors[1]), segs=8,
                       open=('-z', '+z')))
    return p


def tyre_stack(name, at, n=4, r=0.34, w=0.22, lod=0):
    x, y, z = at
    p = []
    for i in range(n if not lod else 1):
        hh = w if not lod else w * n
        zz = z + (i * w if not lod else 0)
        p.append(K.cyl(f'{name}_t{i}', r, hh - 0.01, (x + (0.02 * ((i * 7) % 3 - 1)), y, zz + hh / 2), mc=RUBBER,
                       segs=10 if not lod else 6, bevel=0 if lod else 0.03))
    if not lod:
        p.append(K.cyl(f'{name}_hole', r * 0.55, 0.02, (x, y, z + n * w + 0.0), mc=INK, segs=8))
    return p


def hvac(name, at, w=1.4, d=1.0, h=0.9, mc=ALU, lod=0):
    """Rooftop package unit: cabinet, louvre bands, fan disc on top."""
    x, y, z = at
    p = [box(f'{name}_cab', (w, d, h), (x, y, z + 0.12 + h / 2), mc=mc, bevel=0 if lod else 0.02, open=('-z',))]
    if lod:
        return p
    p.append(box(f'{name}_rail', (w + 0.1, d - 0.1, 0.12), (x, y, z + 0.06), mc=STEEL, open=('-z',)))
    p.append(K.cyl(f'{name}_fan', min(w, d) * 0.34, 0.06, (x + w * 0.18, y, z + 0.12 + h + 0.03), mc=INK, segs=10))
    p.append(K.cyl(f'{name}_hub', 0.08, 0.1, (x + w * 0.18, y, z + 0.12 + h + 0.06), mc=STEEL, segs=6))
    for k in range(3):
        p.append(box(f'{name}_lv{k}', (w * 0.5, 0.03, 0.05), (x - w * 0.15, y - d / 2 - 0.015, z + 0.35 + k * 0.17),
                     mc=STEEL, open=('+y',)))
    # duct into the roof
    p.append(box(f'{name}_duct', (0.4, 0.5, 0.4), (x - w / 2 - 0.2, y, z + 0.2), mc=mc, open=('-z', '+x')))
    return p


def roof_hatch(name, at, s=1.0, lod=0):
    x, y, z = at
    p = [box(f'{name}_curb', (s, s, 0.35), (x, y, z + 0.175), mc=ALU, bevel=0 if lod else 0.015, open=('-z',))]
    if not lod:
        p.append(box(f'{name}_lid', (s + 0.08, s + 0.08, 0.06), (x, y, z + 0.38), mc=STEEL, bevel=0.01))
    return p


def sat_dish(name, at, face=200.0, r=0.38, lod=0):
    """Satellite dish on a wall/parapet bracket. `at` = mount point."""
    if lod:
        return []
    M = F(at, face)
    p = [box(f'{name}_mast', (0.05, 0.05, 0.6), (0, 0, 0.3), M, STEEL, open=('-z',))]
    d = K.cyl(f'{name}_dish', r, 0.12, (0, -0.15, 0.62), M, ('M_Base', 'trim.white'), segs=10, r_top=r * 0.55,
              rot=(-70, 0, 0))
    p.append(d)
    p.append(box(f'{name}_arm', (0.03, 0.5, 0.03), (0, -0.35, 0.5), M, STEEL, rot=(20, 0, 0)))
    p.append(box(f'{name}_lnb', (0.07, 0.1, 0.07), (0, -0.58, 0.58), M, INK))
    return p


def antenna(name, at, h=1.8, lod=0):
    if lod:
        return []
    x, y, z = at
    p = [box(f'{name}_mast', (0.04, 0.04, h), (x, y, z + h / 2), mc=STEEL, open=('-z',))]
    for k, (L, zz) in enumerate(((1.1, 0.75), (0.8, 0.88), (0.55, 0.98))):
        p.append(box(f'{name}_el{k}', (L, 0.03, 0.03), (x, y, z + h * zz), mc=STEEL, rot=(0, 0, 30)))
    return p


def downpipe(name, x, y, z0, z1, face='front', mc=ALU, lod=0):
    """Rain-water pipe down a wall with a hopper head; `y` = wall line."""
    if lod:
        return []
    M = F((x, y, 0), face)
    return [box(f'{name}_pipe', (0.09, 0.09, z1 - z0), (0, -0.07, (z0 + z1) / 2), M, mc, open=()),
            box(f'{name}_hop', (0.24, 0.2, 0.22), (0, -0.1, z1 + 0.05), M, mc, bevel=0.01, open=('+y',)),
            box(f'{name}_shoe', (0.12, 0.2, 0.08), (0, -0.14, z0 + 0.04), M, mc)]


def scaffold(name, x0, x1, y_wall, z_top, depth=1.0, lift=2.0, mc=('M_Base', 'metal.aluminium'),
             plank=('M_Base', 'wood.deck'), board=('M_Base', 'hazard.yellow'), face='front', lod=0):
    """Tube-and-board scaffold against a front wall (toward -Y): standards
    every ~2.4 m, ledgers and boarded lifts every `lift` m, diagonal braces
    and a yellow toe board. For a building under repair."""
    p = []
    L = x1 - x0
    n = max(1, round(L / 2.4))
    xs = [x0 + i * L / n for i in range(n + 1)]
    ys = (y_wall - 0.25, y_wall - 0.25 - depth)
    lifts = []
    z = lift
    while z < z_top - 0.4:
        lifts.append(z)
        z += lift
    lifts.append(z_top)
    s = 0.05
    for xi, x in enumerate(xs):
        for yi, y in enumerate(ys):
            p.append(box(f'{name}_std{xi}{yi}', (s, s, z_top + 1.0), (x, y, (z_top + 1.0) / 2), mc=mc, open=('-z',)))
            if not lod:
                p.append(box(f'{name}_bp{xi}{yi}', (0.16, 0.16, 0.03), (x, y, 0.015), mc=('M_Base', 'wood.deck'),
                             open=('-z',)))
    for li, z in enumerate(lifts):
        p.append(box(f'{name}_pl{li}', (L + 0.3, depth + 0.1, 0.05), ((x0 + x1) / 2, (ys[0] + ys[1]) / 2, z), mc=plank,
                     open=() if not lod else ('-z',)))
        if lod:
            continue
        for yi, y in enumerate(ys):
            p.append(box(f'{name}_led{li}{yi}', (L + 0.3, s, s), ((x0 + x1) / 2, y, z - 0.08), mc=mc))
        # guard rail + toe board on the outside
        p.append(box(f'{name}_gr{li}', (L + 0.3, s, s), ((x0 + x1) / 2, ys[1], z + 1.0), mc=mc))
        p.append(box(f'{name}_toe{li}', (L + 0.3, 0.03, 0.18), ((x0 + x1) / 2, ys[1] - 0.04, z + 0.12), mc=board))
    if not lod:
        # facade braces zig-zag on the outer face
        for xi in range(n):
            za, zb = 0.1, lifts[0]
            for li in range(len(lifts)):
                za = 0.1 if li == 0 else lifts[li - 1]
                zb = lifts[li]
                a, b = Vector((xs[xi], za)), Vector((xs[xi + 1], zb))
                if (xi + li) % 2:
                    a, b = Vector((xs[xi], zb)), Vector((xs[xi + 1], za))
                d = b - a
                ang = math.degrees(math.atan2(d.y, d.x))
                p.append(box(f'{name}_br{xi}{li}', (d.length, 0.04, 0.04), ((a.x + b.x) / 2, ys[1] - 0.05, (a.y + b.y) / 2),
                             mc=mc, rot=(0, -ang, 0)))
                if li > 0:
                    break
    return p


def wall_vent(name, at, face, w=0.3, lod=0):
    """Dryer / kitchen exhaust hood on a wall (`at` = wall point)."""
    if lod:
        return []
    M = F(at, face)
    return [box(f'{name}_hood', (w, 0.22, w), (0, -0.11, 0), M, ALU, bevel=0.01, open=('+y',)),
            box(f'{name}_mouth', (w - 0.06, 0.02, 0.06), (0, -0.2, -w / 2 + 0.02), M, INK, rot=(0, 0, 0))]


def meter_box(name, at, face, lod=0):
    if lod:
        return []
    M = F(at, face)
    return [box(f'{name}_box', (0.4, 0.16, 0.55), (0, -0.08, 0), M, ('M_Base', 'concrete.curb'), bevel=0.01,
                open=('+y',)),
            K.cyl(f'{name}_dial', 0.1, 0.06, (0, -0.18, 0.08), M, GLASS, segs=8, rot=(90, 0, 0)),
            box(f'{name}_pipe', (0.05, 0.05, 1.0), (0.12, -0.04, -0.75), M, STEEL)]


def bins(name, at, n=2, colors=('foliage.pine', 'cloth.denim'), lod=0):
    """Wheelie bins (household / shop refuse), `at` = ground centre."""
    x, y, z = at
    p = []
    for i in range(n):
        bx = x + (i - (n - 1) / 2) * 0.66
        p.append(box(f'{name}_b{i}', (0.58, 0.7, 0.95), (bx, y, z + 0.5), mc=('M_Base', colors[i % len(colors)]),
                     bevel=0 if lod else 0.04, open=('-z',)))
        if not lod:
            p.append(box(f'{name}_l{i}', (0.62, 0.76, 0.06), (bx, y - 0.02, z + 1.0), mc=('M_Base', colors[i % len(colors)])))
            for k in (-1, 1):
                p.append(K.cyl(f'{name}_w{i}{k}', 0.09, 0.06, (bx + k * 0.25, y + 0.33, z + 0.09), mc=RUBBER, segs=6,
                               rot=(0, 90, 0)))
    return p


# --------------------------------------------------------------------------
# nodes
# --------------------------------------------------------------------------
def var_node(parts, name, parent):
    """Join a variant's parts into a `var_<what>` child of lod0 (world-space
    geometry, so the parent at the origin keeps it in place)."""
    o = mesh.join(parts, name)
    o.parent = parent
    return o


def pivot_node(parts, name, pivot, parent=None):
    """Join parts into a mesh node whose origin is `pivot` (world), e.g. a
    roll-up door hinged at the head of its opening."""
    o = mesh.join(parts, name)
    o.data.transform(Matrix.Translation(-Vector(pivot)))
    o.location = pivot
    if parent is not None:
        o.parent = parent
    return o


# --------------------------------------------------------------------------
# AO with optional parts
# --------------------------------------------------------------------------
def _ao(receivers, occluders, rays=48, dist=1.4, strength=0.55):
    """gb.ao.bake, but only `receivers` are darkened (against `occluders` +
    the ground). Optional parts must not leave shadows on the base model
    when they are hidden, but should themselves sit in the base's AO."""
    from mathutils.bvhtree import BVHTree
    from gb.ao import _fibonacci_hemisphere
    occ_objs = [o for o in occluders if o.type == 'MESH']
    verts, polys = [], []
    for o in occ_objs:
        base = len(verts)
        mw = o.matrix_world
        verts.extend(mw @ v.co for v in o.data.vertices)
        polys.extend(tuple(base + i for i in p.vertices) for p in o.data.polygons)
    b = len(verts)
    s = 200.0
    verts.extend(Vector(c) for c in ((-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)))
    polys.append((b, b + 1, b + 2, b + 3))
    tree = BVHTree.FromPolygons(verts, polys, all_triangles=False)
    hemi = _fibonacci_hemisphere(rays)
    up = Vector((0, 0, 1))
    for o in receivers:
        if o.type != 'MESH':
            continue
        me = o.data
        attr = me.color_attributes.get(mesh.COL)
        if attr is None:
            continue
        mw = o.matrix_world
        nmat = mw.to_3x3().inverted_safe().transposed()
        normals = me.corner_normals
        cache = {}
        for p in me.polygons:
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                n = (nmat @ normals[li].vector).normalized()
                key = (vi, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                occ = cache.get(key)
                if occ is None:
                    origin = (mw @ me.vertices[vi].co) + n * 0.01
                    rot = up.rotation_difference(n)
                    hit = 0.0
                    for d in hemi:
                        loc, _n, _i, t = tree.ray_cast(origin, rot @ d, dist)
                        if loc is not None:
                            hit += 1.0 - (t / dist)
                    occ = hit / rays
                    cache[key] = occ
                k = 1.0 - strength * occ
                c = attr.data[li].color
                attr.data[li].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)


def bake(base, variants=(), siding=(), strength=0.55):
    """AO for a building: the base against itself; every variant group
    against the base + itself (so hidden variants leave no dark ghosts)."""
    K.tag_materials()
    _ao(base, base, strength=strength)
    for v in variants:
        _ao(v, list(base) + list(v), strength=strength)
    if siding:
        gb.ao.bake(list(siding), rays=24, dist=0.14, strength=0.45, ground=False)


# --------------------------------------------------------------------------
# placement helpers
# --------------------------------------------------------------------------
def xform(parts, at, face):
    """Move parts built in a local "front" frame (wall line y=0, x along the
    wall to the viewer's right) onto a wall at `at` facing `face`."""
    M = F(at, face)
    for o in parts:
        o.data.transform(M)
    return parts


def flat_roof_poly(name, pts, z, parapet=0.8, t=0.25, wall=A.BRICK, coping=STONE, deck=K.ROOF, out=0.06, lod=0):
    """Flat roof inside a parapet on any CCW footprint `pts`: deck at z, the
    parapet's inner face, and a coping cap (top + lip). The outer wall must
    already rise to z + parapet."""
    zt = z + parapet
    inner = A.offset(pts, -t)
    p = [K.poly(f'{name}_deck', [(x, y, z) for x, y in inner], [tuple(range(len(inner)))], mc=deck)]
    p += A.walls(f'{name}_pin', inner[::-1], [z, zt], mc=wall, lod=1)
    o = A.offset(pts, out)
    ii = A.offset(pts, -t - 0.03)
    n = len(pts)
    v = [(x, y, zt + 0.12) for x, y in o] + [(x, y, zt + 0.12) for x, y in ii]
    f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    p.append(K.poly(f'{name}_captop', v, f, mc=coping))
    p += A.ring_band(f'{name}_lip', pts, zt, zt + 0.12, out=out, mc=coping, bevel=0 if lod else 0.012)
    return p


def oriel(name, at, face, w=2.4, depth=0.6, h=1.6, knee=0.6, mc=K.TRIM, panel=None, roof=K.ROOF, glass=GLASS,
          corbel=0.7, cap='hip', panes=None, lod=0):
    """Canted oriel bay hung on an upper floor. `at` = wall point at the bay
    centre at the floor level; corbel underneath, panelled knee, glass band
    (into `panes` if given), head band and a hipped or flat cap."""
    M = F(at, face)
    panel = panel or mc
    fw = w - 2 * depth

    def ol(off, z, inset=0.0):
        d = depth + off
        k = math.tan(math.radians(22.5)) * off
        return [(-w / 2 - off * 1.414 + inset, 0, z), (-fw / 2 - k, -d, z), (fw / 2 + k, -d, z),
                (w / 2 + off * 1.414 - inset, 0, z)]

    def shell(nm, z0, z1, off0, off1, mcx, top=False, bot=False, bev=0.0):
        lo, hi = ol(off0, z0), ol(off1, z1)
        v = lo + hi
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)]
        if top:
            f.append((4, 5, 6, 7))
        if bot:
            f.append((3, 2, 1, 0))
        return K.poly(nm, v, f, M, mcx, bevel=0 if lod else bev, fix_normals=True)

    z1, z2 = knee, knee + h
    p = [shell(f'{name}_corb', -corbel, 0.0, -depth + 0.05, 0.04, mc, bot=True, bev=0.012),
         shell(f'{name}_knee', 0.0, z1, 0.0, 0.0, panel),
         shell(f'{name}_sill', z1, z1 + 0.07, 0.06, 0.06, mc, top=True, bot=True, bev=0.012),
         shell(f'{name}_head', z2, z2 + 0.3, 0.04, 0.04, mc, bot=True, bev=0.012)]
    g = shell(f'{name}_glass', z1 + 0.07, z2, -0.04, -0.04, glass)
    (panes if panes is not None else p).append(g)
    if not lod:
        corners = ol(0.0, 0)
        for i, (x, y, _z) in enumerate(corners):
            if i in (0, 3):
                x += 0.07 if i == 0 else -0.07
            p.append(box(f'{name}_post{i}', (0.12, 0.12, h), (x, y - 0.04 if i in (0, 3) else y + 0.0, z1 + 0.07 + h / 2),
                         M, mc, rot=(0, 0, 22.5 if i in (1, 2) else 0), open=('-z', '+z')))
        p.append(box(f'{name}_mull', (0.07, 0.06, h), (0, -depth - 0.0, z1 + 0.07 + h / 2), M, mc, open=('-z', '+z')))
    ze = z2 + 0.3
    if cap == 'hip':
        o = ol(0.12, ze)
        tz = ze + 0.45
        ri = [(-w / 2 + depth * 0.5, 0, tz), (w / 2 - depth * 0.5, 0, tz)]
        lo = [(x, y, z - 0.08) for x, y, z in o]
        v = o + lo + ri
        f = [(4, 5, 1, 0), (5, 6, 2, 1), (6, 7, 3, 2), (0, 1, 8), (1, 2, 9, 8), (2, 3, 9), (7, 6, 5, 4), (3, 9, 8, 0)]
        p.append(K.poly(f'{name}_roof', v, f, M, roof, bevel=0 if lod else 0.015, fix_normals=True))
    else:
        p.append(shell(f'{name}_cap', ze, ze + 0.14, 0.14, 0.14, mc, top=True, bot=True, bev=0.012))
    return p


def mansard(name, x0, x1, y0, y1, z, h=2.0, inset=0.9, eave=0.25, mc=K.ROOF, deck=None, curb=K.TRIM, lod=0):
    """Mansard: steep slate sides from an eave line `eave` outside the wall
    up `h` to a flat top inset `inset` from the wall (deck in `deck`),
    with a curb moulding at the break."""
    deck = deck or mc
    lo = [(x0 - eave, y0 - eave, z), (x1 + eave, y0 - eave, z), (x1 + eave, y1 + eave, z), (x0 - eave, y1 + eave, z)]
    hi = [(x0 + inset, y0 + inset, z + h), (x1 - inset, y0 + inset, z + h), (x1 - inset, y1 - inset, z + h),
          (x0 + inset, y1 - inset, z + h)]
    v = lo + hi
    f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0)]
    p = [K.poly(f'{name}_sl', v, f, mc=mc, bevel=0 if lod else 0.02, sharp=20)]
    p.append(box(f'{name}_top', (x1 - x0 - 2 * inset, y1 - y0 - 2 * inset, 0.06), ((x0 + x1) / 2, (y0 + y1) / 2, z + h + 0.03),
                 mc=deck))
    p += K.trim_ring(f'{name}_curb', x0 + inset, x1 - inset, y0 + inset, y1 - inset, z + h, z + h + 0.14, out=0.08,
                     mc=curb, bevel=0 if lod else 0.012)
    return p


def fire_escape(name, x0, x1, levels, depth=1.05, mc=STEEL, ladder=True, lod=0):
    """Light fire escape in a local front frame (wall line y=0, platforms
    toward -y): per level a slab, a three-post railing with top and middle
    rails and side returns, two brackets; a stair flight between levels and
    a drop ladder under the lowest. ~1/3 the triangles of _a8_kit's."""
    p = []
    L = x1 - x0
    cx = (x0 + x1) / 2
    yf = -depth
    for li, z in enumerate(levels):
        p.append(box(f'{name}_pl{li}', (L, depth, 0.06), (cx, -depth / 2, z - 0.03), mc=mc, open=('+y',)))
        if lod:
            p.append(box(f'{name}_rl{li}', (L, 0.04, 0.9), (cx, yf, z + 0.45), mc=mc, open=('-z',)))
            continue
        for k, zz in enumerate((0.95, 0.5)):
            p.append(box(f'{name}_rf{li}{k}', (L + 0.04, 0.05, 0.05), (cx, yf, z + zz), mc=mc))
            for s, xx in enumerate((x0, x1)):
                p.append(box(f'{name}_rs{li}{k}{s}', (0.05, depth, 0.05), (xx, -depth / 2, z + zz), mc=mc, open=('+y',)))
        for k, xx in enumerate((x0, cx, x1)):
            p.append(box(f'{name}_po{li}{k}', (0.05, 0.05, 0.95), (xx, yf, z + 0.475), mc=mc, open=('-z', '+z')))
        for k, xx in enumerate((x0 + 0.3, x1 - 0.3)):
            p.append(box(f'{name}_br{li}{k}', (0.05, 0.05, 1.0), (xx, -depth * 0.45, z - 0.45), mc=mc,
                         rot=(-38, 0, 0)))
    for li in range(len(levels) - 1):
        za, zb = levels[li], levels[li + 1]
        run = min(L - 0.9, (zb - za) * 0.95)
        right = li % 2 == 0
        sx0 = x0 + 0.35 if right else x1 - 0.35
        sx1 = sx0 + run if right else sx0 - run
        sy = -depth * 0.55
        Ls = math.hypot(run, zb - za)
        ang = math.degrees(math.atan2(zb - za, run)) * (1 if right else -1)
        p.append(box(f'{name}_st{li}', (Ls, 0.6, 0.05), ((sx0 + sx1) / 2, sy, (za + zb) / 2), mc=mc, rot=(0, -ang, 0)))
        if not lod:
            p.append(box(f'{name}_sr{li}', (Ls, 0.04, 0.04), ((sx0 + sx1) / 2, sy - 0.32, (za + zb) / 2 + 0.85), mc=mc,
                         rot=(0, -ang, 0)))
            nt = 5
            for t in range(1, nt):
                u = t / nt
                p.append(box(f'{name}_tr{li}{t}', (0.06, 0.6, 0.04), (sx0 + (sx1 - sx0) * u, sy, za + (zb - za) * u + 0.04),
                             mc=mc, open=('-z',)))
    if ladder and levels and not lod:
        z = levels[0]
        lx, ly = x1 - 0.6, yf + 0.15
        lz0 = max(0.9, z - 2.6)
        hl = z - lz0 + 0.9
        for k in (-1, 1):
            p.append(box(f'{name}_lad{k}', (0.05, 0.05, hl), (lx + k * 0.22, ly, lz0 + hl / 2), mc=mc))
        for r in range(4):
            p.append(box(f'{name}_rung{r}', (0.44, 0.03, 0.03), (lx, ly, lz0 + 0.2 + r * (hl - 0.4) / 3), mc=mc))
    return p


def high_stoop(name, x, y_front, y_wall, z_top, w=1.6, n=8, tread=0.26, solid=0.85, mc=STONE, rail=STEEL,
               rail_h=0.9, lod=0):
    """Brownstone stoop whose upper flight and landing are carried on
    sloped stone cheeks, leaving an opening underneath for a garden-level
    door. Treads below `solid` m are solid blocks. Landing nose at
    (x, y_front, z_top); the toe is (n-1) treads further toward -y."""
    p = []
    rh = z_top / n
    bev = 0 if lod else 0.015
    th = 0.32
    p.append(box(f'{name}_land', (w, y_wall - y_front, th), (x, (y_front + y_wall) / 2, z_top - th / 2), mc=mc, bevel=bev))
    for i in range(1, n):
        zt = z_top - i * rh
        y1 = y_front - (i - 1) * tread
        if zt <= solid:
            p.append(box(f'{name}_st{i}', (w - 0.02, tread + 0.02, zt), (x, y1 - tread / 2, zt / 2), mc=mc,
                         open=('-z',)))
        else:
            p.append(box(f'{name}_st{i}', (w - 0.02, tread + 0.02, th), (x, y1 - tread / 2, zt - th / 2), mc=mc,
                         open=()))
    y_toe = y_front - (n - 1) * tread
    k_ = z_top / (y_front - y_toe)
    cw = 0.26
    y_sol = y_toe + solid / k_
    for s in (-1, 1):
        cx = x + s * (w / 2 + cw / 2)
        prof = [(y_wall, z_top + 0.35), (y_front, z_top + 0.35), (y_toe, 0.35), (y_toe, 0.0), (y_sol, 0.0),
                (y_front, z_top - 0.55), (y_wall, z_top - 0.55)]
        p.append(K.prism(f'{name}_ch{s}', prof, cw, (cx, 0, 0), mc=mc, axis='X', bevel=bev))
        if not lod:
            p.append(box(f'{name}_cap{s}', (cw + 0.08, 0.36, 0.42), (cx, y_toe + 0.18, 0.21), mc=mc, bevel=0.015))
            rx = x + s * (w / 2 + 0.1)
            a = (y_toe + 0.15, 0.42 + rail_h)
            b = (y_front + 0.05, z_top + 0.35 + rail_h - 0.3)
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            p.append(box(f'{name}_hr{s}', (0.06, L + 0.08, 0.06), (rx, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), mc=rail,
                         rot=(ang, 0, 0)))
            p.append(box(f'{name}_lr{s}', (0.06, y_wall - y_front, 0.06), (rx, (y_front + y_wall) / 2, b[1]), mc=rail))
            for j, t in enumerate((0.0, 0.5, 1.0)):
                py, pz = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                p.append(box(f'{name}_po{s}{j}', (0.05, 0.05, rail_h - 0.1), (rx, py, pz - rail_h / 2 + 0.05), mc=rail))
            p.append(K.cyl(f'{name}_newel{s}', 0.07, 0.25, (rx, a[0], a[1] + 0.1), mc=rail, segs=6))
    return p, y_toe
