"""prop_shed_a — back-yard garden shed, barn (gambrel) roof.

2.4 m wide x 2.0 m deep, ridge 2.6. Board-and-batten walls M_Siding (paint
A: barn red, sage, cream...), roof M_Roof (paint C), white trim, X-braced
double doors, a wooden ramp, a side window with a flower box. Faces -Y,
origin = footprint centre.
"""
import os
import sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _b6b_kit import Kit, SIDING, ROOF, B, flowers  # noqa: E402

W, D, WALL, KNEE_X, KNEE_Z, RIDGE, FL = 2.4, 2.0, 1.75, 0.82, 2.28, 2.62, 0.14


def build(ctx):
    k = Kit(ctx)
    white = B('trim.white')
    hw = W / 2
    k.box('skirt', (W + 0.04, D + 0.04, FL), (0, 0, FL / 2), B('wood.deck'), open=('-z',))
    prof = [(-hw, FL), (hw, FL), (hw, WALL), (KNEE_X, KNEE_Z), (0, RIDGE), (-KNEE_X, KNEE_Z), (-hw, WALL)]
    k.prism('body', prof, D, (0, 0, 0), SIDING, axis='Y')
    # battens (sides and back) + corner boards
    for s in (-1, 1):
        for i in range(1, 6):
            y = -D / 2 + i * D / 6
            k.box(f'bat{s}{i}', (0.025, 0.045, WALL - FL - 0.05), (s * (hw + 0.012), y, (WALL + FL) / 2), SIDING,
                  open=('-x' if s > 0 else '+x', '-z', '+z'))
    for i in range(1, 8):
        x = -hw + i * W / 8
        k.box(f'batb{i}', (0.045, 0.025, WALL - FL - 0.05), (x, D / 2 + 0.012, (WALL + FL) / 2), SIDING,
              open=('-y', '-z', '+z'))
    for sx in (-1, 1):
        for sy in (-1, 1):
            k.box(f'cb{sx}{sy}', (0.09, 0.09, WALL - FL), (sx * (hw - 0.02), sy * (D / 2 - 0.02), (WALL + FL) / 2),
                  white, open=('-z', '+z'))
    # double doors
    fy = -D / 2
    dw, dh = 1.2, 1.62
    z0 = FL
    k.box('dframe', (dw + 0.16, 0.05, dh + 0.08), (0, fy - 0.02, z0 + (dh + 0.08) / 2), white, bevel=0.008, open=('+y',))
    for s in (-1, 1):
        cx = s * dw / 4
        k.box(f'leaf{s}', (dw / 2 - 0.03, 0.04, dh - 0.04), (cx, fy - 0.045, z0 + dh / 2), SIDING, open=('+y',))
        for z in (z0 + 0.12, z0 + dh - 0.12):
            k.box(f'rail{s}{z:.1f}', (dw / 2 - 0.06, 0.03, 0.09), (cx, fy - 0.075, z), white, open=('+y',))
        k.beam(f'x{s}a', (cx - dw / 4 + 0.07, fy - 0.075, z0 + 0.18), (cx + dw / 4 - 0.07, fy - 0.075, z0 + dh - 0.18), 0.08,
               0.03, white, open=('-y',))
        k.beam(f'x{s}b', (cx + dw / 4 - 0.07, fy - 0.075, z0 + 0.18), (cx - dw / 4 + 0.07, fy - 0.075, z0 + dh - 0.18), 0.08,
               0.03, white, open=('-y',))
        k.box(f'hng{s}', (0.12, 0.02, 0.035), (s * (dw / 2 - 0.08), fy - 0.095, z0 + 0.4), B('ink'))
    k.box('handle', (0.03, 0.04, 0.16), (0.07, fy - 0.1, z0 + 0.85), B('ink'))
    # gable: white fascia following the gambrel, little loft vent
    pts = [(-hw - 0.12, WALL - 0.08), (-KNEE_X - 0.05, KNEE_Z + 0.05), (0, RIDGE + 0.07), (KNEE_X + 0.05, KNEE_Z + 0.05),
           (hw + 0.12, WALL - 0.08)]
    for y in (-D / 2 - 0.13, D / 2 + 0.13):
        for (x0, z0_), (x1, z1) in zip(pts, pts[1:]):
            k.beam(f'fas{y:.1f}{x0:.1f}', (x0, y, z0_), (x1, y, z1), 0.05, 0.11, white)
    k.box('vent', (0.36, 0.04, 0.22), (0, fy - 0.02, 2.2), white, bevel=0.008, open=('+y',))
    for i in range(3):
        k.box(f'vs{i}', (0.28, 0.015, 0.025), (0, fy - 0.045, 2.14 + i * 0.06), B('ink'), open=('+y',))
    # roof slabs (normal offset outward)
    over = 0.12
    for (x0, z0_), (x1, z1) in (((-hw - over, WALL - over * 1.6), (-KNEE_X, KNEE_Z)), ((-KNEE_X, KNEE_Z), (0, RIDGE)),
                                ((0, RIDGE), (KNEE_X, KNEE_Z)), ((KNEE_X, KNEE_Z), (hw + over, WALL - over * 1.6))):
        a, b = Vector((x0, 0, z0_)), Vector((x1, 0, z1))
        t = (b - a).normalized()
        n = Vector((-t.z, 0, t.x)) if x1 > x0 else Vector((t.z, 0, -t.x))
        if n.z < 0:
            n = -n
        a2, b2 = a + n * 0.04 - t * 0.03, b + n * 0.04 + t * 0.03
        k.beam(f'roof{x0:.1f}', a2, b2, D + 2 * 0.15, 0.07, ROOF, bevel=0.01)
    k.beam('ridgecap', (0, -D / 2 - 0.15, RIDGE + 0.08), (0, D / 2 + 0.15, RIDGE + 0.08), 0.14, 0.05, ROOF)
    # side window (+X) with flower box
    x = hw + 0.012
    k.box('wfr', (0.05, 0.62, 0.55), (x + 0.02, 0.1, 1.2), white, bevel=0.008, open=('-x',))
    k.box('wgl', (0.02, 0.5, 0.43), (x + 0.045, 0.1, 1.2), B('glass.dark'), open=('-x',))
    k.box('wmv', (0.02, 0.035, 0.43), (x + 0.055, 0.1, 1.2), white, open=('-x',))
    k.box('wbox', (0.16, 0.66, 0.14), (x + 0.1, 0.1, 0.84), B('wood.natural'), bevel=0.01)
    flowers(k, 'wfl', (x + 0.1, 0.1, 0.9), 0.28, 9, ('flower.red', 'flower.yellow', 'flower.white'), h=0.15,
            size=0.055)
    # ramp
    k.poly('ramp', [(-0.65, fy, 0), (0.65, fy, 0), (0.65, fy, FL), (-0.65, fy, FL),
                    (-0.65, fy - 0.55, 0), (0.65, fy - 0.55, 0)],
           [(0, 1, 2, 3), (4, 5, 2, 3), (1, 5, 2), (0, 3, 4)], B('wood.deck'), fix=True)
    for i in range(1, 4):
        y = fy - i * 0.13
        z = FL * (1 - i * 0.13 / 0.55) + 0.006
        k.box(f'cleat{i}', (1.26, 0.03, 0.012), (0, y, z), B('wood.natural'), open=('-z',))
    k.finish(dist=0.6, strength=0.55)
