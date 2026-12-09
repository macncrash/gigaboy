"""prop_mailbox_a — classic US curbside mailbox on a wooden post.

Rounded-top box (M_Trim = paint B, so the game can recolour it) with a door
facing the street (-Y), latch, side reflector numbers, on a 4x4 post with a
support arm and brace. The red flag is a separate rigid node `flag`: pivot
at its hinge, lowered it lies along the box pointing at the street; rotate
-90 deg about its local X (Blender) to raise it.
"""
import math
from mathutils import Matrix
import gb
from gb import mesh, kit_house as K

BOX_W, BOX_L, BOX_H = 0.22, 0.50, 0.25
BOTTOM = 1.0


def profile(w, h, n=6, grow=0.0):
    """Mailbox cross-section (XZ): flat bottom, straight sides, half-round top."""
    r = w / 2 + grow
    side = h - w / 2
    return [(-r, -grow), (r, -grow)] + [(r * math.cos(math.pi * i / n), side + r * math.sin(math.pi * i / n))
                                       for i in range(n + 1)]


def build(ctx):
    P = []
    trim = ('M_Trim', 'trim.navy')
    wood = ('M_Base', 'wood.natural')
    # post, support arm and brace
    P.append(K.box('post', (0.09, 0.09, BOTTOM - 0.04), (0, 0.06, (BOTTOM - 0.04) / 2), mc=wood, bevel=0.012, open=('-z',)))
    P.append(K.box('arm', (0.13, 0.44, 0.04), (0, 0.0, BOTTOM - 0.02), mc=wood, open=('+z',)))
    P.append(K.box('brace', (0.05, 0.26, 0.04), (0, -0.07, BOTTOM - 0.13), mc=wood, rot=(-38, 0, 0)))
    # box body: prism along Y
    body = K.prism('box', profile(BOX_W, BOX_H), BOX_L - 0.025, (0, 0.0125, BOTTOM), mc=trim, bevel=0.008, axis='Y')
    P.append(body)
    # door: a slightly larger plate so its rim catches the light
    P.append(K.prism('door', profile(BOX_W, BOX_H, grow=0.014), 0.03, (0, -BOX_L / 2 + 0.015, BOTTOM - 0.0),
                     mc=trim, axis='Y'))
    # latch tab on the door top + reflector numbers on the street-facing side
    P.append(K.box('latch', (0.04, 0.03, 0.05), (0, -BOX_L / 2 - 0.012, BOTTOM + BOX_H - 0.01), mc=('M_Base', 'metal.chrome'),
                   open=('+y', '-z')))
    P.append(K.box('plate', (0.006, 0.17, 0.07), (-BOX_W / 2 - 0.002, -0.05, BOTTOM + 0.09), mc=('M_Base', 'trim.white'),
                   open=('+x', '-y', '+y', '-z', '+z')))
    for i in range(3):
        P.append(K.box(f'num{i}', (0.004, 0.03 if i else 0.012, 0.045), (-BOX_W / 2 - 0.006, -0.1 + i * 0.05, BOTTOM + 0.09),
                       mc=('M_Base', 'ink'), open=('+x', '-y', '+y', '-z', '+z')))
    hinge = (BOX_W / 2 + 0.006, 0.12, BOTTOM + 0.1)
    # flag, modelled at the origin (= hinge) then moved there
    red = ('M_Base', 'hazard.red')
    f = [K.box('flag_arm', (0.012, 0.2, 0.025), (0.0, -0.09, 0.0), mc=red),
         K.box('flag_plate', (0.012, 0.1, 0.08), (0.0, -0.17, 0.032), mc=red)]
    for o in f:
        o.data.transform(Matrix.Translation((hinge[0] + 0.006, hinge[1], hinge[2])))
    gb.ao.bake(P + f, rays=48, dist=0.35, strength=0.5)

    mesh.join(P, 'lod0')
    flag = mesh.join(f, 'flag')
    flag.data.transform(Matrix.Translation((-hinge[0] - 0.006, -hinge[1], -hinge[2])))
    flag.location = (hinge[0] + 0.006, hinge[1], hinge[2])
    gb.anchor('slot', (0, -BOX_L / 2 - 0.02, BOTTOM + 0.1))
