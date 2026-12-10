"""veh_euni — the third courier ride: a chunky 16-inch electric unicycle.

A tall rounded shell (paint A) straddles a single fat tyre; the rider stands
on two fold-out pedals either side of the wheel with the shins against the
black leg pads, no bars, no seat. Carry handle on top, LED head and tail
lights, a battery bar on the crown.

Rigid hierarchy:
  lod0          shell, pads, handle, lights, pedals (static; the pedals are
                fixed fold-out platforms, they do not rotate)
  wheel_front   the wheel, spins about local X at the axle (0, 0, R)
Anchors (bike space, front = -Y; L = +X = the rider's left):
  pedal_L/R     top centre of each pedal platform (the rider's sole lands here)
  throw         where the parcel leaves the standing rider's hand
  headlight     front lens centre;  taillight  rear lens centre
NOTE for the runtime: Rider.js takes the spin radius from wheel_rear (absent
here) and falls back to 0.34 m; this wheel's radius is R_WHEEL = 0.205 m.
"""
import gb
from gb import mesh
from gb import kit_vehicle as kv

PAINT = 'paint.player_cyan'
R_WHEEL = 0.205
TYRE_W = 0.078
AXLE = (0.0, 0.0, R_WHEEL)
SHELL_W = 0.15
PEDAL_Z = 0.118            # pedal platform centre height
PEDAL_T = 0.02
PEDAL_X = 0.122            # platform centre (|x|)
PEDAL_TOP = PEDAL_Z + PEDAL_T / 2
LAMP_Z = 0.43


def build(ctx):
    static = []

    def S(o):
        static.append(o)
        return o

    # ---------------- shell: tall rounded slab, tyre shows below and at the ends
    prof = [(-0.115, 0.165), (0.115, 0.165), (0.19, 0.26), (0.195, 0.43), (0.125, 0.545),
            (-0.125, 0.545), (-0.195, 0.43), (-0.19, 0.26)]
    S(kv.rounded_prism('shell', prof, SHELL_W, round_r=0.032, round_segs=2, taper=(0.30, 0.545, 0.82),
                       mat='M_CarPaint', color=PAINT, bevel=0, cuts=(0.33,)))
    # dark lower skirt around the tyre slot (reads as the motor housing)
    skirt = [(-0.12, 0.15), (0.12, 0.15), (0.165, 0.215), (-0.165, 0.215)]
    S(kv.rounded_prism('skirt', skirt, SHELL_W + 0.012, round_r=0.012, round_segs=1, mat='M_Base',
                       color='rubber', bevel=0))
    # side trim seam + leg pads (black rubber, where the shins press)
    for sx in (1, -1):
        x = sx * (SHELL_W / 2 * 0.92 + 0.008)
        S(kv.tube(f'seam_{sx}', [(x, -0.17, 0.30), (x, 0.0, 0.25), (x, 0.17, 0.30)], 0.006,
                  'M_Base', 'ink', segs=3, bevel=0))
        S(mesh.finalize(mesh.box(f'pad_{sx}', (0.022, 0.17, 0.13), (sx * (SHELL_W / 2 * 0.86 + 0.01), 0.0, 0.445),
                                 'M_Base', 'rubber'), bevel=0.012))
    # carry handle (arched) on the crown
    S(kv.tube('handle', [(0, 0.075, 0.53), (0, 0.06, 0.6), (0, -0.06, 0.6), (0, -0.075, 0.53)], 0.016,
              'M_Base', 'rubber', segs=6, bevel=0))
    # battery bar on the crown (green LED strip in a dark well)
    S(mesh.finalize(mesh.box('batt', (0.026, 0.10, 0.012), (0, 0.0, 0.547), 'M_Emit', 'emit.led_green'), bevel=0))
    # lamps
    for o in kv.light('headlight', (0.085, 0.03), (0, -0.192, LAMP_Z), facing=-1, color='emit.headlight',
                      bezel='rubber', depth=0.02):
        S(o)
    for o in kv.light('taillight', (0.085, 0.022), (0, 0.192, LAMP_Z - 0.01), facing=1, color='emit.taillight',
                      bezel='rubber', depth=0.02):
        S(o)
    # fold-out pedals: hinge bracket on the shell + grippy platform
    for sd, sx in (('L', 1), ('R', -1)):
        S(mesh.finalize(mesh.box(f'hinge_{sd}', (0.03, 0.06, 0.05), (sx * (SHELL_W / 2 + 0.008), 0, PEDAL_Z + 0.012),
                                 'M_Metal', 'metal.steel'), bevel=0))
        S(mesh.finalize(mesh.box(f'pedal_{sd}', (0.095, 0.125, PEDAL_T), (sx * PEDAL_X, 0, PEDAL_Z),
                                 'M_Metal', 'metal.aluminium'), bevel=0.006))
        S(mesh.finalize(mesh.box(f'grip_{sd}', (0.08, 0.10, 0.004), (sx * PEDAL_X, 0, PEDAL_TOP + 0.001),
                                 'M_Base', 'rubber'), bevel=0))

    gb.ao.bake(static, rays=32, dist=0.3, strength=0.5)
    kv.join(static, 'lod0')

    kv.wheel('wheel_front', R_WHEEL, TYRE_W, AXLE, segs=16, style='disc', spokes=4, rim_ratio=0.66,
             rim_mat='M_Metal', rim_color='metal.steel', hub_color='metal.aluminium')

    for sd, sx in (('L', 1), ('R', -1)):
        gb.anchor(f'pedal_{sd}', (sx * PEDAL_X, 0.0, PEDAL_TOP + 0.003))
    gb.anchor('headlight', (0, -0.215, LAMP_Z))
    gb.anchor('taillight', (0, 0.215, LAMP_Z - 0.01))
    gb.anchor('throw', (0, -0.08, 1.30))
