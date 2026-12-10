"""B1 people builder: the A1 action-figure body (char_rider construction),
authored in the 1.75 m DESIGN space and then re-proportioned per character.

Why: the street needs people of different heights and builds (a child, a
stocky older man, a lanky teen) that all play the same anim_npc clips. The
clips bind by bone name and store rotations, so every character keeps the
shared bone names, hierarchy and rest orientations (all limbs straight up /
down, bone Z facing front) — only the bone LENGTHS and the body-part sizes
change. Each part is built where it would sit on the standard 1.75 m figure,
then mapped onto its bone of the re-proportioned rig:

    p' = H'[bone] + S[bone] * (p - H[bone])          (S = per-axis scale)

with every custom bone head placed through its parent's scale, so joints stay
closed. `Shape` turns a few intentions (height, leg length, girth, head size)
into the per-bone scales.

    b = Person(Shape(height=1.62, girth=0.95, head=1.0), skin=('M_Skin', 'skin.b'))
    b.head(...); b.arms(...); ...; b.add('chest', obj)
    arm, body = b.finish()
"""
import math
import os
from mathutils import Vector, Matrix
import bpy
import gb
from gb import rig, mesh
from gb import kit_vehicle as kv
import _toy as T
from _a1_courier import Courier, patch, INK, WHITE, SOLE  # noqa: F401

V = Vector
DESIGN = {b[0]: b for b in rig.BONES}
TORSO = ('hips', 'spine', 'chest')
ARM = ('upper_arm', 'forearm')
LEG = ('thigh', 'shin')


class _Bone:
    def __init__(self, head, tail):
        self.head_local = V(head)
        self.tail_local = V(tail)


class _DesignArm:
    """Stand-in for the 1.75 m armature (rig.bone_pos only reads bones)."""
    class data:
        bones = {b[0]: _Bone(b[2], b[3]) for b in rig.BONES}


class Shape:
    """Body proportions. height = target standing height (top of the head).
    leg / torso / arm: length factors vs. the design figure; girth: torso
    width+depth; limb: limb thickness; shoulders: shoulder width; head:
    ABSOLUTE head size factor (a child's head stays big); hand: hand size."""

    def __init__(self, height=1.75, leg=1.0, torso=1.0, arm=1.0, girth=1.0, depth=None, limb=1.0, shoulders=1.0,
                 head=1.0, hand=1.0, neck=1.0, hips=None, top=1.77):
        self.leg, self.torso, self.arm, self.girth = leg, torso, arm, girth
        self.depth = girth if depth is None else depth
        self.limb, self.shoulders, self.head, self.hand, self.neck = limb, shoulders, head, hand, neck
        self.hipw = girth if hips is None else hips
        # top of head in design space (1.77 bare head; hats are extra)
        h_body = 0.95 * leg + (1.56 - 0.95) * torso       # neck top, in s units
        self.s = (height - (top - 1.56) * head) / h_body
        self.height = height

    def scales(self):
        s = self.s
        g, d, t, L, A, lg = self.girth, self.depth, self.torso, self.leg, self.arm, self.limb
        S = {
            'root': (1.0, 1.0, s * L),
            'hips': (s * self.hipw, s * d, s * t),
            'spine': (s * g, s * d, s * t),
            'chest': (s * g, s * d, s * t),
            'neck': (s * self.neck, s * self.neck, s * t),
            'head': (self.head,) * 3,
        }
        for sd in ('L', 'R'):
            S[f'shoulder_{sd}'] = (s * self.shoulders, s * d * 0.5 + s * lg * 0.5, s * lg)
            S[f'upper_arm_{sd}'] = (s * lg, s * lg, s * A)
            S[f'forearm_{sd}'] = (s * lg, s * lg, s * A)
            S[f'hand_{sd}'] = (s * self.hand,) * 3
            S[f'prop_{sd}'] = (s * self.hand,) * 3
            S[f'thigh_{sd}'] = (s * lg, s * lg, s * L)
            S[f'shin_{sd}'] = (s * lg, s * lg, s * L)
            S[f'foot_{sd}'] = (s * L,) * 3
        return {k: V(v) for k, v in S.items()}


def _mul(a, b):
    return V((a.x * b.x, a.y * b.y, a.z * b.z))


def custom_rig(shape, name='rig'):
    """The shared humanoid (same names/parents/roll rule as rig.humanoid) with
    per-bone lengths from `shape`. Returns (armature, H, S, Hd) where H are
    the custom bone heads, S the scales and Hd the design heads."""
    S = shape.scales()
    H, Tl, Hd = {}, {}, {}
    for bname, parent, head, tail, deform in rig.BONES:
        Hd[bname] = V(head)
        if parent is None:
            H[bname] = V(head)
        else:
            H[bname] = H[parent] + _mul(S[parent], V(head) - V(DESIGN[parent][2]))
        Tl[bname] = H[bname] + _mul(S[bname], V(tail) - V(head))
    data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    with bpy.context.temp_override(active_object=arm, object=arm, selected_objects=[arm]):
        bpy.ops.object.mode_set(mode='EDIT')
        eb = data.edit_bones
        for bname, parent, head, tail, deform in rig.BONES:
            b = eb.new(bname)
            b.head = H[bname]
            b.tail = Tl[bname]
            # NPC rig = the catalogue's 17 deform bones: the shoulders are
            # never animated, so they are plain (non-deform) bones; the upper
            # arms then hang off the chest in the GLB exactly as in anim_npc
            b.use_deform = deform and not bname.startswith('shoulder')
            if parent:
                b.parent = eb[parent]
            b.align_roll(V((0, 0, 1)) if bname.startswith(('foot', 'prop')) else V((0, -1, 0)))
        bpy.ops.object.mode_set(mode='OBJECT')
    arm['gb_hip_height'] = H['hips'].z
    gb.ctx().add(arm)
    return arm, H, S, Hd


class Person(Courier):
    """Courier builder working in design space; finish() re-proportions."""

    def __init__(self, shape, skin, build):
        super().__init__(_DesignArm, skin, build)
        self.shape = shape

    # ------------------------------------------------------------ lean versions of the A1 pieces (NPC budget 2.5k)
    def head(self, hair=None, brows='hair.black', cheeks=None, smile=True, ears=True, mouth=None, eye_y=0.0):
        """Toy head at ~half the A1 cost. brows: palette key (straight) or
        'angry:<key>'; mouth: 'smile' | 'frown' | 'flat' | 'o'."""
        S = self.skin
        rx, ry, rz = self.b['head']
        hc = (0, -0.008, 1.645)
        add = lambda *o: self.add('head', *o)
        add(T.ellipsoid('head', (rx, ry, rz), hc, *S, segs=10, rings=8))
        fy = hc[1] - ry
        ez = 1.648 + eye_y
        for sx in (1, -1):
            if ears:
                add(T.ellipsoid(f'ear_{sx}', (0.02, 0.03, 0.038), (sx * (rx - 0.004), 0.004, 1.632), *S, segs=5, rings=3))
            add(T.ellipsoid(f'eye_{sx}', (0.017, 0.012, 0.024), (sx * 0.042, fy + 0.014, ez), *INK, segs=6, rings=3))
            add(T.ellipsoid(f'glint_{sx}', (0.006, 0.005, 0.007), (sx * 0.046, fy + 0.006, ez + 0.009), *WHITE, segs=4, rings=2))
            if brows:
                key = brows.split(':')[-1]
                if brows.startswith('angry'):
                    pts = [(sx * 0.018, fy + 0.012, ez + 0.03), (sx * 0.066, fy + 0.024, ez + 0.052)]
                else:
                    pts = [(sx * 0.024, fy + 0.014, ez + 0.04), (sx * 0.064, fy + 0.022, ez + 0.046)]
                add(kv.tube(f'brow_{sx}', pts, 0.0085, 'M_Base', key, segs=4, bevel=0))
            if cheeks:
                add(T.ellipsoid(f'cheek_{sx}', (0.022, 0.01, 0.016), (sx * 0.068, fy + 0.028, 1.605), 'M_Base', cheeks,
                                segs=5, rings=3))
        add(T.ellipsoid('nose', (0.02, 0.022, 0.024), (0, fy + 0.004, 1.622), *S, segs=5, rings=3))
        mouth = mouth or ('smile' if smile else None)
        if mouth:
            mz = 1.588
            dz = {'smile': (0.008, -0.002), 'frown': (-0.008, 0.0), 'flat': (0.0, 0.0)}.get(mouth)
            if mouth == 'o':
                add(T.ellipsoid('mouth', (0.016, 0.008, 0.02), (0, fy + 0.012, mz - 0.004), *INK, segs=6, rings=3))
            else:
                add(kv.tube('mouth', [(-0.03, fy + 0.016, mz + dz[0]), (-0.011, fy + 0.009, mz + dz[1]),
                                      (0.011, fy + 0.009, mz + dz[1]), (0.03, fy + 0.016, mz + dz[0])], 0.0055, *INK,
                            segs=4, bevel=0))
        if hair:
            add(T.ellipsoid('hair', (rx + 0.004, ry - 0.002, 0.10), (0, 0.016, 1.665), 'M_Base', hair, segs=8, rings=5))
        return hc

    def arms(self, upper, lower, cuff=None, shoulder=None, glove=None, cuff_h=0.04):
        """A1 arms (sleeves, wrist, mitten hand + thumb) at lower poly."""
        r0, r1, r2, r3 = self.b['arm_r']
        hx, hy, hz = self.b['hand']
        hand = glove or self.skin
        for sd, sx in (('L', 1), ('R', -1)):
            sh = self.P(f'upper_arm_{sd}', 0.0)
            el = self.P(f'forearm_{sd}', 0.0)
            wr = self.P(f'hand_{sd}', 0.0)
            self.add(f'shoulder_{sd}', T.ellipsoid(f'shoulder_cap_{sd}', self.b['shoulder'], (sh[0] - sx * 0.01, 0.0, sh[2] - 0.01),
                                                   *(shoulder or upper), segs=8, rings=4))
            self.add(f'upper_arm_{sd}', T.capsule(f'sleeve_up_{sd}', (sh[0], 0, sh[2] - 0.04), el, r0, r1, *upper, segs=7,
                                                  cap_rings=1))
            self.add(f'forearm_{sd}', T.capsule(f'sleeve_lo_{sd}', el, (wr[0], 0, wr[2] + 0.05), r2, r3, *lower, segs=7,
                                                cap_rings=1))
            if cuff_h:
                self.add(f'forearm_{sd}', mesh.finalize(mesh.cyl(f'cuff_{sd}', r3 + 0.002, cuff_h, (wr[0], 0, wr[2] + 0.035),
                                                                *(cuff or lower), segs=7), bevel=0))
            self.add(f'forearm_{sd}', T.capsule(f'wrist_{sd}', (wr[0], 0, wr[2] + 0.03), (wr[0], 0, wr[2] - 0.01), 0.031, 0.031,
                                                *hand, segs=6, cap_rings=1))
            self.hand(sd, hand)

    def legs(self, pants, cuff=None, hem=0.19, baggy=0.0, stripe=None):
        """Long trousers to `hem` (A1 legs at lower poly). baggy widens the
        shin; stripe=(mat, color) runs down the outer seam."""
        r0, r1, r2, r3 = self.b['leg_r']
        for sd, sx in (('L', 1), ('R', -1)):
            hp = self.P(f'thigh_{sd}', 0.0)
            kn = self.P(f'shin_{sd}', 0.0)
            x = hp[0]
            self.add(f'thigh_{sd}', T.capsule(f'thigh_{sd}', (x, 0.0, hp[2] - 0.02), kn, r0, r1, *pants, segs=8, cap_rings=1))
            self.add(f'shin_{sd}', T.capsule(f'shin_{sd}', kn, (x, 0, hem), r2 + baggy * 0.5, r3 + baggy, *pants, segs=8,
                                             cap_rings=1))
            if cuff is not False:
                self.add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'ankle_cuff_{sd}', r3 + baggy + 0.006, 0.045, (x, 0, hem),
                                                              *(cuff or pants), segs=8), bevel=0))
            if stripe:
                self.add(f'thigh_{sd}', mesh.finalize(mesh.box(f'stripe_up_{sd}', (0.018, 0.02, 0.36),
                                                               (x + sx * (r0 - 0.006), 0, 0.73), *stripe, rot=(0, -sx * 1.5, 0)), bevel=0))
                self.add(f'shin_{sd}', mesh.finalize(mesh.box(f'stripe_lo_{sd}', (0.018, 0.02, 0.30),
                                                              (x + sx * (r2 + baggy * 0.5 - 0.004), 0, 0.36), *stripe,
                                                              rot=(0, -sx * 1.0, 0)), bevel=0))

    def sneakers(self, upper=WHITE, sole=SOLE, accent=None, chunky=1.0, high=False):
        """Lean sneakers (A1 shape, segs=1 rounding)."""
        for sd, sx in (('L', 1), ('R', -1)):
            x = self.P(f'thigh_{sd}', 0.0)[0]
            w, l, h = 0.118 * chunky, 0.265 * chunky, 0.10 * chunky
            self.add(f'foot_{sd}', T.rbox(f'shoe_{sd}', (w, l, h), (x, -0.06, 0.035 + h / 2), 0.04, *upper, segs=1))
            self.add(f'foot_{sd}', T.rbox(f'sole_{sd}', (w + 0.008, l + 0.014, 0.038), (x, -0.06, 0.019), 0.014, *sole, segs=1))
            if high:
                self.add(f'foot_{sd}', T.capsule(f'hightop_{sd}', (x, 0.02, 0.08), (x, 0.01, 0.17), 0.058, 0.058, *upper,
                                                 segs=7, cap_rings=1))
            if accent:
                self.add(f'foot_{sd}', mesh.finalize(mesh.box(f'swoosh_{sd}', (w + 0.006, 0.11, 0.022), (x, -0.03, 0.07),
                                                              *accent, rot=(12, 0, 0)), bevel=0))

    def hand(self, sd, mat):
        sx = 1 if sd == 'L' else -1
        hx, hy, hz = self.b['hand']
        wr = self.P(f'hand_{sd}', 0.0)
        self.add(f'hand_{sd}', T.rbox(f'hand_{sd}', (hx, hy, hz), (wr[0], 0.0, wr[2] - 0.055), 0.02, *mat, segs=1))
        self.add(f'hand_{sd}', T.capsule(f'thumb_{sd}', (wr[0] - sx * 0.005, -0.033, wr[2] - 0.02),
                                         (wr[0] - sx * 0.012, -0.05, wr[2] - 0.068), 0.015, 0.013, *mat, segs=5, cap_rings=1))

    # ------------------------------------------------------------ extra pieces
    def tube(self, bone, name, pts, r, mat, **kw):
        kw.setdefault('segs', 5)
        kw.setdefault('bevel', 0)
        return self.add(bone, kv.tube(name, pts, r, *mat, **kw))

    def box(self, bone, name, size, loc, mat, rot=(0, 0, 0)):
        return self.add(bone, mesh.finalize(mesh.box(name, size, loc, *mat, rot=rot), bevel=0))

    def rbox(self, bone, name, size, loc, r, mat, segs=1, rot=(0, 0, 0)):
        return self.add(bone, T.rbox(name, size, loc, r, *mat, segs=segs, rot=rot))

    def ell(self, bone, name, radii, loc, mat, segs=8, rings=5, rot=(0, 0, 0)):
        return self.add(bone, T.ellipsoid(name, radii, loc, *mat, segs=segs, rings=rings, rot=rot))

    def cap(self, bone, name, p0, p1, r0, r1, mat, segs=8, cap_rings=1, scale_x=1.0):
        return self.add(bone, T.capsule(name, p0, p1, r0, r1, *mat, segs=segs, cap_rings=cap_rings, scale_x=scale_x))

    def lathe_z(self, bone, name, profile, mat, segs=12, loc=(0, 0, 0), scale=(1, 1, 1), bevel=0.0):
        """Revolve [(r, z), ...] about +Z (skirts, hats, cones). Open ends
        are capped flat."""
        import bmesh
        bm = bmesh.new()
        rings = []
        for r, z in profile:
            if r < 1e-5:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * math.cos(2 * math.pi * k / segs) * scale[0],
                                            r * math.sin(2 * math.pi * k / segs) * scale[1], z)) for k in range(segs)])
        for A, B in zip(rings, rings[1:]):
            if len(A) == 1 and len(B) == 1:
                continue
            for k in range(segs):
                k2 = (k + 1) % segs
                if len(A) == 1:
                    bm.faces.new((A[0], B[k], B[k2]))
                elif len(B) == 1:
                    bm.faces.new((A[k], B[0], A[k2]))
                else:
                    bm.faces.new((A[k], B[k], B[k2], A[k2]))
        for R in (rings[0], rings[-1]):
            if len(R) > 2:
                bm.faces.new(R)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = mesh._new_object(name, bm, mat[0], mat[1], loc)
        return self.add(bone, mesh.finalize(o, bevel=bevel, sharp_deg=50))

    def sleeves_short(self, mat, skin=None, cuff=None):
        """T-shirt arms: short sleeve on the upper arm, bare skin below."""
        S = skin or self.skin
        r0, r1, r2, r3 = self.b['arm_r']
        hx, hy, hz = self.b['hand']
        for sd, sx in (('L', 1), ('R', -1)):
            sh = self.P(f'upper_arm_{sd}', 0.0)
            el = self.P(f'forearm_{sd}', 0.0)
            wr = self.P(f'hand_{sd}', 0.0)
            self.add(f'shoulder_{sd}', T.ellipsoid(f'shoulder_cap_{sd}', self.b['shoulder'], (sh[0] - sx * 0.01, 0.0, sh[2] - 0.01),
                                                   *mat, segs=8, rings=5))
            self.add(f'upper_arm_{sd}', T.capsule(f'sleeve_{sd}', (sh[0], 0, sh[2] - 0.04), (sh[0], 0, sh[2] - 0.15),
                                                  r0 + 0.006, r0 + 0.008, *mat, segs=8, cap_rings=1))
            if cuff:
                self.add(f'upper_arm_{sd}', mesh.finalize(mesh.cyl(f'sleeve_cuff_{sd}', r0 + 0.012, 0.025,
                                                                   (sh[0], 0, sh[2] - 0.16), *cuff, segs=8), bevel=0))
            self.add(f'upper_arm_{sd}', T.capsule(f'arm_up_{sd}', (sh[0], 0, sh[2] - 0.12), el, r0 - 0.012, r1 - 0.008, *S,
                                                  segs=7, cap_rings=1))
            self.add(f'forearm_{sd}', T.capsule(f'arm_lo_{sd}', el, (wr[0], 0, wr[2] + 0.01), r2 - 0.008, r3 - 0.01, *S,
                                                segs=7, cap_rings=1))
            self.hand(sd, S)

    def legs_shorts(self, shorts, skin=None, hem=0.62, sock=None, sock_top=0.24):
        """Shorts to `hem` (z) then bare legs; optional socks."""
        S = skin or self.skin
        r0, r1, r2, r3 = self.b['leg_r']
        for sd, sx in (('L', 1), ('R', -1)):
            hp = self.P(f'thigh_{sd}', 0.0)
            kn = self.P(f'shin_{sd}', 0.0)
            x = hp[0]
            self.add(f'thigh_{sd}', T.capsule(f'shorts_leg_{sd}', (x, 0.0, hp[2] - 0.02), (x, 0.0, hem + 0.03), r0 + 0.012,
                                              r0 + 0.006, *shorts, segs=8, cap_rings=1))
            self.add(f'thigh_{sd}', mesh.finalize(mesh.cyl(f'shorts_hem_{sd}', r0 + 0.008, 0.035, (x, 0, hem + 0.02), *shorts,
                                                           segs=8), bevel=0))
            self.add(f'thigh_{sd}', T.capsule(f'thigh_skin_{sd}', (x, 0, hem + 0.04), kn, r1 - 0.012, r1 - 0.016, *S, segs=7,
                                              cap_rings=1))
            self.add(f'shin_{sd}', T.capsule(f'calf_{sd}', kn, (x, 0, 0.17), r2 - 0.006, r3 - 0.006, *S, segs=7, cap_rings=1))
            if sock:
                self.add(f'shin_{sd}', mesh.finalize(mesh.cyl(f'sock_{sd}', r3 + 0.002, sock_top - 0.12,
                                                              (x, 0, 0.12 + (sock_top - 0.12) / 2), *sock, segs=8), bevel=0))

    def flats(self, mat, sole=SOLE, heel=0.0):
        """Low shoes (flats / loafers / ankle boots when heel>0 raises the back)."""
        for sd, sx in (('L', 1), ('R', -1)):
            x = self.P(f'thigh_{sd}', 0.0)[0]
            self.add(f'foot_{sd}', T.rbox(f'shoe_{sd}', (0.10, 0.235, 0.075), (x, -0.055, 0.055), 0.035, *mat, segs=1))
            self.add(f'foot_{sd}', T.rbox(f'sole_{sd}', (0.104, 0.24, 0.024), (x, -0.055, 0.012), 0.01, *sole, segs=1))
            # ankle filler so the trouser / skin meets the shoe
            self.add(f'foot_{sd}', T.capsule(f'ankle_{sd}', (x, 0.0, 0.07), (x, 0.0, 0.13), 0.045, 0.045, *mat, segs=6,
                                             cap_rings=1))

    # ------------------------------------------------------------ finish
    def finish(self, ao=True):
        if ao:
            for bone, objs in self.parts.items():
                gb.ao.bake(objs, ground=False, rays=24, dist=0.12, strength=0.45)
        armature, H, S, Hd = custom_rig(self.shape)
        for bone, objs in self.parts.items():
            Mi = Matrix.Translation(-Hd[bone])
            Ms = Matrix.Diagonal((S[bone].x, S[bone].y, S[bone].z, 1.0))
            Mo = Matrix.Translation(H[bone])
            M = Mo @ Ms @ Mi
            for o in objs:
                o.data.transform(M @ o.matrix_basis)
                o.matrix_basis = Matrix.Identity(4)
                o.data.update()
        tot = sum(mesh.tri_count(o) for objs in self.parts.values() for o in objs)
        if os.environ.get('GB_TRIS'):
            for o in sorted((o for objs in self.parts.values() for o in objs), key=lambda o: -mesh.tri_count(o)):
                print(f'GB_TRIS {o.name:22s} {mesh.tri_count(o)}')
        print(f'GB_TRIS total {tot}')
        skin = {}
        for bone, objs in self.parts.items():
            skin.setdefault('chest' if bone.startswith('shoulder') else bone, []).extend(objs)
        body = rig.skin_rigid(armature, skin)
        self.arm = armature
        return armature, body
