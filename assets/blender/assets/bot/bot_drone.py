"""bot_drone — delivery quadcopter (rests on its skids in this pose).

White rounded shell with an orange top hatch, four ink arms with motor pods
and orange-tipped two-blade props, red/green nav LEDs at the front arms and
white ones at the back, a camera gimbal under the nose (front = -Y), two
landing skids, and a parcel hook under the belly.

Nodes
  rotor_FL/FR/RL/RR  pivot at the motor hub; spin about local Z Blender =
                     three.js Y. (FL = front-left = -Y, +X.)
Anchors
  payload            the belly hook: hang a parcel from here (it hangs below
                     the skid line in flight).
"""
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'veh'))
import gb  # noqa: E402
from gb import mesh, kit_vehicle as kv  # noqa: E402
from mathutils import Matrix, Vector as V  # noqa: E402
import _a5_kit as A  # noqa: E402

WHITE = ('M_Base', 'trim.white')
INK = ('M_Base', 'ink')
ORANGE = ('M_Base', 'paint.gig_orange')
ARM = 0.40                 # rotor hub |x| = |y|
HUB_Z = 0.37
BODY_Z = 0.27


def build(ctx):
    P = []
    # shell: flattened rounded body, a bit longer than wide
    P.append(A.lathe_z('shell', [(0.0, BODY_Z - 0.10), (0.20, BODY_Z - 0.09), (0.265, BODY_Z - 0.02), (0.255, BODY_Z + 0.05),
                                 (0.18, BODY_Z + 0.10), (0.0, BODY_Z + 0.115)], segs=12, mc=WHITE, caps=False, sharp=60))
    sh = P[-1]
    A.xform(sh, Matrix.Translation((0, 0, BODY_Z)) @ Matrix.Diagonal((1.0, 1.2, 1.0, 1.0)) @
            Matrix.Translation((0, 0, -BODY_Z)))
    # orange hatch + battery stripe on top
    P.append(A.cy('hatch', 0.13, 0.03, (0, 0.02, BODY_Z + 0.108), ORANGE, segs=10, open=('-z',)))
    # arms + motor pods
    for sx in (-1, 1):
        for sy in (-1, 1):
            a = math.atan2(sy, sx)
            L = math.hypot(ARM, ARM)
            mid = (sx * ARM / 2, sy * ARM / 2, BODY_Z + 0.03)
            P.append(A.bx(f'arm{sx}{sy}', (L - 0.06, 0.07, 0.05), mid, INK, rot=(0, 0, math.degrees(a)),
                          open=()))
            P.append(A.cy(f'motor{sx}{sy}', 0.058, 0.09, (sx * ARM, sy * ARM, HUB_Z - 0.06), INK, segs=10, open=('-z',)))
            P.append(A.cy(f'motor_ring{sx}{sy}', 0.064, 0.02, (sx * ARM, sy * ARM, HUB_Z - 0.09), ORANGE, segs=10,
                          open=('-z', '+z')))
    # nav LEDs under the front arm tips: red left? (aviation: red = left/port +X, green = right/starboard -X)
    for sx, col in ((1, 'emit.led_red'), (-1, 'emit.led_green')):
        P.append(A.bx(f'nav{sx}', (0.05, 0.05, 0.03), (sx * ARM, -ARM, HUB_Z - 0.12), ('M_Emit', col), open=('+z',)))
        P.append(A.bx(f'navr{sx}', (0.05, 0.05, 0.03), (sx * ARM, ARM, HUB_Z - 0.12), ('M_Emit', 'emit.headlight'),
                      open=('+z',)))
    # gimbal: yoke + camera ball + lens under the nose
    gz = BODY_Z - 0.13
    P.append(A.bx('yoke', (0.12, 0.04, 0.08), (0, -0.24, gz + 0.06), INK, open=('+z',)))
    P.append(A.lathe_z('cam', [(0.0, gz - 0.06), (0.05, gz - 0.045), (0.065, gz), (0.05, gz + 0.045), (0.0, gz + 0.06)],
                       segs=8, loc=(0, -0.26, 0), mc=INK, caps=False, sharp=60))
    P.append(A.cy('lens', 0.03, 0.03, (0, -0.32, gz), ('M_Glass', 'glass.dark'), segs=8, rot=(90, 0, 0), open=('-z',)))
    # landing skids: two bent tubes along Y
    for sx in (-1, 1):
        x = sx * 0.19
        P.append(kv.tube(f'skid{sx}', [(x, -0.22, 0.04), (x, -0.17, 0.02), (x, 0.17, 0.02), (x, 0.22, 0.04)], 0.018,
                         mat=INK[0], color=INK[1], segs=6, bevel=0.0))
        for sy in (-1, 1):
            P.append(kv.tube(f'leg{sx}{sy}', [(x, sy * 0.12, 0.03), (sx * 0.12, sy * 0.10, BODY_Z - 0.06)], 0.016,
                             mat=INK[0], color=INK[1], segs=6, bevel=0.0, caps=False))
    # belly hook
    P.append(A.bx('hook', (0.05, 0.05, 0.06), (0, 0.04, BODY_Z - 0.11), ('M_Base', 'metal.aluminium'), open=('+z',)))
    A.report(P, 'lod0')
    A.tag()
    gb.ao.bake(P, rays=32, dist=0.25, strength=0.5)
    mesh.join(P, 'lod0')
    gb.anchor('payload', (0, 0.04, BODY_Z - 0.14))

    # rotors: two-blade props with orange tips, modelled at the origin
    for nm, sx, sy, spin in (('rotor_FL', 1, -1, 20), ('rotor_FR', -1, -1, -20), ('rotor_RL', 1, 1, -20),
                             ('rotor_RR', -1, 1, 20)):
        R = []
        R.append(A.cy(f'{nm}_hub', 0.028, 0.035, (0, 0, 0.0), ('M_Base', 'metal.aluminium'), segs=8, open=('-z',)))
        for k in (-1, 1):
            R.append(A.bx(f'{nm}_blade{k}', (0.17, 0.05, 0.014), (k * 0.105, 0, 0.0), INK, rot=(k * 6, 0, 0)))
            R.append(A.bx(f'{nm}_tip{k}', (0.06, 0.052, 0.016), (k * 0.215, 0, 0.0), ORANGE, rot=(k * 6, 0, 0)))
        rr = kv.join(R, nm)
        A.xform(rr, Matrix.Rotation(math.radians(45 + spin), 4, 'Z'))
        rr.location = (sx * ARM, sy * ARM, HUB_Z)

    gb.collider(0, (0, 0, 0.22), (0.6, 0.6, 0.18))
