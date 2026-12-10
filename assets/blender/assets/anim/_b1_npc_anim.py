"""Pose + clip authoring for anim_npc (B1): the street's people.

Built on the A1 pose solver (_rider_anim: Skel / Pose / two-bone IK). Every
clip is authored on the 1.75 m design rig with the character's root on the
ground at the origin, facing -Y. The game moves the root; the clips never
translate it (only `hips` carries a location, which the runtime rescales by
hip height for shorter characters).

Locomotion is solved, not hand-keyed: each foot follows a planted contact
(heel rock -> flat -> toe roll) that travels backward at exactly the clip's
ground speed, and the swing foot follows a spline from toe-off to the next
heel strike. Leg IK keeps the soles on the ground; the pelvis dips where the
legs cannot reach. So a walk played while the root moves at SPEED[clip] m/s
(x hip height / 0.95) does not slide.
"""
import math
from mathutils import Vector, Matrix
from gb import rig, anim
import _rider_anim as RA
from _rider_anim import E, Pose, Skel

V = Vector
FPS = 30
HEEL = V((0.0, 0.065, -0.10))     # heel contact relative to the ankle (rest foot)
BALL = V((0.0, -0.115, -0.10))    # ball of the foot relative to the ankle
ANKLE_Z = 0.10                    # ankle height with the foot flat
STANCE_X = 0.095

# ground speed (m/s, adult 1.75 m rig) of every locomotion clip: the root must
# move this fast (times hip height / 0.95) for the feet not to slide
SPEED = {}


def Rx(deg):
    return Matrix.Rotation(math.radians(deg), 3, 'X')


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- feet
class Gait:
    """One foot's path over a cycle. phase 0 = this foot's initial contact."""

    def __init__(self, T, v, duty, y_strike, pitch_strike=-14.0, pitch_off=34.0, heel_frac=0.14, roll_frac=0.58,
                 swing=((0.5, None, 0.075, -4.0),), x=STANCE_X):
        self.T, self.v, self.duty = T, v, duty
        self.ps, self.po = pitch_strike, pitch_off
        self.th = heel_frac * duty * T
        self.tb = roll_frac * duty * T
        self.to = duty * T
        self.x = x
        # heel position at strike (contact point, world-fixed during the rock)
        a0 = V((0, y_strike, 0)) - Rx(self.ps) @ HEEL
        self.a_strike = V((0, y_strike, -(Rx(self.ps) @ HEEL).z))
        self.heel0 = y_strike + (Rx(self.ps) @ HEEL).y   # heel y at t=0
        self.flat0 = self.heel0 + v * self.th - HEEL.y   # ankle y when the foot lands flat
        self.ball0 = self.flat0 + v * (self.tb - self.th) + BALL.y
        self.swing = swing
        self._key = []
        p0, q0 = self._stance(self.to)
        p1, q1 = self._stance(0.0)
        dt = 1e-3
        v0 = (self._stance(self.to)[0] - self._stance(self.to - dt)[0]) / dt
        v1 = (self._stance(dt)[0] - self._stance(0.0)[0]) / dt
        Ts = T - self.to
        pts = [(0.0, p0, q0, v0)]
        for s, y, dz, pitch in swing:
            yy = lerp(p0.y, p1.y, s) if y is None else y
            pts.append((s, V((0, yy, ANKLE_Z + dz)), pitch, None))
        pts.append((1.0, p1, q1, v1))
        # tangents (per unit s) for the interior points: centred differences
        for i in range(1, len(pts) - 1):
            s0, P0, _, _ = pts[i - 1]
            s2, P2, _, _ = pts[i + 1]
            pts[i] = (pts[i][0], pts[i][1], pts[i][2], (P2 - P0) / (s2 - s0) / Ts)
        self.pts = pts
        self.Ts = Ts

    def _stance(self, t):
        if t <= self.th:
            k = smooth(t / self.th) if self.th > 0 else 1.0
            pitch = lerp(self.ps, 0.0, k)
            heel = self.heel0 + self.v * t
            r = Rx(pitch) @ HEEL
            return V((0, heel - r.y, -r.z)), pitch
        if t <= self.tb:
            return V((0, self.flat0 + self.v * (t - self.th), ANKLE_Z)), 0.0
        k = (t - self.tb) / (self.to - self.tb)
        pitch = self.po * k * k * (1.6 - 0.6 * k)
        ball = self.ball0 + self.v * (t - self.tb)
        r = Rx(pitch) @ BALL
        return V((0, ball - r.y, -r.z)), pitch

    def at(self, phase):
        """(ankle position, toe pitch) at cycle phase [0, 1)."""
        t = (phase % 1.0) * self.T
        if t <= self.to:
            return self._stance(t)
        s = (t - self.to) / self.Ts
        for i in range(len(self.pts) - 1):
            s0, P0, q0, m0 = self.pts[i]
            s1, P1, q1, m1 = self.pts[i + 1]
            if s <= s1 + 1e-9:
                u = (s - s0) / (s1 - s0)
                h = s1 - s0
                h00, h10 = 2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u
                h01, h11 = -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2
                P = P0 * h00 + m0 * (self.Ts * h) * h10 + P1 * h01 + m1 * (self.Ts * h) * h11
                return P, lerp(q0, q1, smooth(u))
        return self.pts[-1][1], self.pts[-1][2]


# ---------------------------------------------------------------- body helpers
def relax_arm(p, sd, fwd=0.0, out=8.0, bend=10.0, twist=0.0, wrist=-4.0):
    """FK arm hanging from the shoulder: out > 0 lifts it away from the
    body (abduction), fwd > 0 swings it BACK, bend = elbow flex."""
    sx = 1 if sd == 'L' else -1
    p.W[f'upper_arm_{sd}'] = E(fwd, -sx * out, sx * twist)
    p.W[f'forearm_{sd}'] = E(-bend, 0, 0)
    p.W[f'hand_{sd}'] = E(wrist, 0, 0)


def torso(p, hips=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0)):
    p.W['hips'] = E(*hips)
    p.W['spine'] = E(*spine)
    p.W['chest'] = E(*chest)
    p.W['neck'] = E(*neck)
    p.W['head'] = E(*head)


def plant(p, feet=None, pitch=(0.0, 0.0), knees_out=0.0):
    """IK both feet onto the ground. feet = {'L': (x, y), 'R': (x, y)} ankle xy."""
    feet = feet or {'L': (STANCE_X, -0.005), 'R': (-STANCE_X, 0.01)}
    err = 0.0
    for i, sd in enumerate(('L', 'R')):
        sx = 1 if sd == 'L' else -1
        x, y = feet[sd][:2]
        z = feet[sd][2] if len(feet[sd]) > 2 else ANKLE_Z
        err = max(err, p.leg(sd, V((x, y, z)), toe_pitch=pitch[i], pole=(sx * (0.12 + knees_out), -1.0, 0.0)))
    return err


def stand(sk, dz=-0.012, dx=0.0, dy=0.0, feet=None, knees_out=0.0, pitch=(0.0, 0.0), **tor):
    p = Pose(sk)
    torso(p, **tor)
    p.loc = V((dx, dy, dz))
    p.fk()
    for sd in ('L', 'R'):
        relax_arm(p, sd)
    p.fk()
    p.err = plant(p, feet, pitch, knees_out)
    return p


def reach(p, sd, wrist, hand_dir, palm, pole=None):
    return p.arm(sd, V(wrist), V(hand_dir).normalized(), V(palm).normalized(), pole=pole)


def fcurves(act):
    try:
        return list(act.fcurves)
    except AttributeError:
        return [fc for layer in act.layers for st in layer.strips for cb in st.channelbags for fc in cb.fcurves]


_WANT = None


def _clip(arm, name, frames, interp='LINEAR'):
    """Keys -> clip. LINEAR keys: the exporter samples every frame and the
    optimiser's resample() then drops every in-between sample again, so a clip
    costs ~ one key per authored key (Bezier would keep all 30/s)."""
    if _WANT is not None and name not in _WANT:
        return None
    act = anim.clip(arm, name, {f: (pose.keys() if isinstance(pose, Pose) else pose) for f, pose in frames})
    for fc in fcurves(act):
        for kp in fc.keyframe_points:
            kp.interpolation = interp
    return act


# ---------------------------------------------------------------- locomotion
def locomotion(sk, name, *, T, v, duty, y_strike, bob, h0, lean, arm_swing, elbow, pelvis_yaw, sway, ps=-14.0, po=34.0,
               heel_frac=0.14, roll_frac=0.58, swing=((0.5, None, 0.075, -4.0),), run=False, arms=None, head_pitch=0.0,
               step=2, report=print):
    """Frames for one gait cycle (left foot strikes at frame 0)."""
    n = round(T * FPS)
    T = n / FPS
    SPEED[name] = v
    g = Gait(T, v, duty, y_strike, ps, po, heel_frac, roll_frac, swing)
    frames = []
    slip = 0.0
    dips = 0.0
    assert n % step == 0, (name, n, step)
    for f in range(0, n + 1, step):
        ph = (f % n) / n
        if run:     # lowest at mid-stance, highest in flight
            z = h0 - bob * math.cos(2 * math.pi * 2 * (ph - duty / 2))
        else:       # lowest at double support
            z = h0 - bob * math.cos(2 * math.pi * 2 * ph)
        c = math.cos(2 * math.pi * ph)
        s = math.sin(2 * math.pi * ph)
        targets = {}
        for sd, off in (('L', 0.0), ('R', 0.5)):
            P, q = g.at(ph + (1 - off) % 1.0 if off else ph)
            sx = 1 if sd == 'L' else -1
            targets[sd] = (V((sx * STANCE_X, P.y, P.z)), q)
        for it in range(6):
            p = Pose(sk)
            torso(p, hips=(lean * 0.5, -2.0 * s, -pelvis_yaw * c),
                  spine=(lean * 0.3, 0, pelvis_yaw * c * 0.5),
                  chest=(lean * 0.2, 0, pelvis_yaw * c * 0.8),
                  neck=(-lean * 0.4 + head_pitch * 0.5, 0, 0), head=(-lean * 0.4 + head_pitch * 0.5, 0, 0))
            p.loc = V((sway * s, 0.0, z - sk.head('hips').z))
            p.fk()
            for sd, sgn in (('L', 1.0), ('R', -1.0)):
                # contralateral swing: each arm swings back while its own leg
                # is forward (a = +1), slightly lagging the legs. At phase 0
                # the left foot is forward (ph_l ~ +1).
                ph_l = math.cos(2 * math.pi * (ph - 0.04))
                a = sgn * ph_l
                fwd = a * arm_swing          # relax_arm: fwd > 0 = back
                relax_arm(p, sd, fwd=fwd, out=9, bend=elbow[0] + elbow[1] * max(0.0, -a), wrist=-6)
            if arms:
                arms(p, ph)
            p.fk()
            err = 0.0
            for sd in ('L', 'R'):
                tgt, q = targets[sd]
                sx = 1 if sd == 'L' else -1
                err = max(err, p.leg(sd, tgt, toe_pitch=q, pole=(sx * 0.10, -1.0, 0.0)))
            if err < 0.002:
                break
            z -= err + 0.002
            dips = max(dips, err)
        slip = max(slip, err)
        frames.append((f, p))
    frames[-1] = (n, frames[0][1])
    report(f'{name}: {n} frames, {v:.2f} m/s, worst leg reach {slip * 100:.1f} cm (pelvis dipped up to {dips * 100:.1f} cm)')
    return frames


# ---------------------------------------------------------------- the library
def design_skel():
    """Skel of the 1.75 m design rig (the armature is removed again): author
    with it onto a re-proportioned character's armature so a clip stored in a
    character GLB matches the library convention exactly."""
    import bpy
    import gb
    a = rig.humanoid(1.75, name='design_rig')
    sk = Skel(a)
    c = gb.ctx()
    c.objects[:] = [o for o in c.objects if o is not a]
    data = a.data
    bpy.data.objects.remove(a)
    bpy.data.armatures.remove(data)
    return sk


def author(arm, report=print, names=None, sk=None):
    """Author the clips in `names` (default: all) onto `arm` (poses solved on
    `sk`, default the armature itself)."""
    global _WANT
    _WANT = set(names) if names else None
    sk = sk or Skel(arm)
    allb = [n for n in rig.BONE_NAMES if n != 'root' and not n.startswith('prop')]
    zero = {b: {'rot': (0, 0, 0)} for b in allb}
    zero['hips'] = {'rot': (0, 0, 0), 'loc': (0, 0, 0)}
    _clip(arm, 'rest', [(0, zero), (1, zero)])

    # ---------------- idle: 4 s, breathing, weight shift, glance around
    fr = []
    for f in range(0, 91, 15):
        t = f / 90.0
        s1 = math.sin(2 * math.pi * t)
        s2 = math.sin(2 * math.pi * 2 * t)
        look = 22 * math.sin(2 * math.pi * t + 0.6) * smooth(abs(math.sin(2 * math.pi * t + 0.6)) * 1.4)
        p = stand(sk, dz=-0.014 - 0.004 * (1 - s1 * s1), dx=0.018 * s1,
                  hips=(0, -2.2 * s1, 3 * s1), spine=(1 + 0.8 * s2, 1.2 * s1, -1.5 * s1),
                  chest=(-0.8 * s2, 0.8 * s1, -1 * s1), neck=(0, 0, look * 0.35), head=(2, -1.5 * s1, look * 0.65),
                  feet={'L': (0.10, -0.02), 'R': (-0.10, 0.03)})
        for sd, sx in (('L', 1), ('R', -1)):
            relax_arm(p, sd, fwd=-2 + 1.5 * s2, out=8 + sx * 1.5 * s1, bend=10 + 2 * s2, twist=8)
        p.fk()
        fr.append((f, p))
    fr[-1] = (90, fr[0][1])
    _clip(arm, 'idle', fr)

    # ---------------- walk / jog / run
    _clip(arm, 'walk', locomotion(sk, 'walk', T=1.0, v=1.25, duty=0.6, y_strike=-0.29, bob=0.016, h0=0.935, lean=3,
                                  arm_swing=20, elbow=(10, 14), pelvis_yaw=6, sway=0.018, report=report))
    _clip(arm, 'jog', locomotion(sk, 'jog', T=20 / 30, v=2.3, duty=0.42, y_strike=-0.27, bob=0.03, h0=0.925, lean=7,
                                 arm_swing=26, elbow=(70, 15), pelvis_yaw=8, sway=0.012, ps=-6, po=40, heel_frac=0.08,
                                 roll_frac=0.45, swing=((0.35, 0.30, 0.20, 40.0), (0.72, -0.22, 0.14, 0.0)), run=True,
                                 report=report))
    _clip(arm, 'run', locomotion(sk, 'run', T=0.6, v=3.8, duty=0.34, y_strike=-0.30, bob=0.04, h0=0.93, lean=13,
                                 arm_swing=40, elbow=(85, 10), pelvis_yaw=10, sway=0.008, ps=-3, po=48, heel_frac=0.0,
                                 roll_frac=0.4, swing=((0.32, 0.36, 0.34, 60.0), (0.7, -0.32, 0.24, 5.0)), run=True,
                                 head_pitch=-4, report=report))

    # ---------------- drag_bin: slow walk towing a wheelie bin behind with the right hand
    def tow(p, ph):
        p.fk()
        sh = p.H['upper_arm_R']
        reach(p, 'R', sh + V((-0.05, 0.42, -0.50)), (0, 0.6, -0.8), (0.3, -0.2, -1), pole=(-0.6, 0.5, 0.0))
    _clip(arm, 'drag_bin', locomotion(sk, 'drag_bin', T=1.2, v=0.9, duty=0.62, y_strike=-0.24, bob=0.012, h0=0.93, lean=9,
                                      arm_swing=14, elbow=(12, 10), pelvis_yaw=5, sway=0.02, arms=tow, step=3, report=report))

    # ---------------- carry_walk: walk holding a parcel at the chest
    def hold(p, ph=0.0, dz=0.0):
        p.fk()
        for sd, sx in (('L', 1), ('R', -1)):
            reach(p, sd, (sx * 0.17, -0.31, 1.10 + dz), (0, -0.7, 0.35), (-sx, 0, 0.1), pole=(sx * 0.9, 0.3, -0.4))
    _clip(arm, 'carry_walk', locomotion(sk, 'carry_walk', T=1.0, v=1.15, duty=0.6, y_strike=-0.27, bob=0.016, h0=0.935, lean=1,
                                        arm_swing=0, elbow=(10, 0), pelvis_yaw=5, sway=0.02, arms=hold, step=3, report=report))

    # ---------------- wave: right hand up by the head, forearm waggling (1.2 s)
    fr = []
    for f in range(0, 37, 3):
        t = f / 36.0
        w = math.sin(2 * math.pi * 2 * t)
        s = math.sin(2 * math.pi * t)
        p = stand(sk, dx=-0.012, hips=(0, 2, 2), spine=(0, -2, 2), chest=(-2, -2 + w, 4), neck=(0, 0, 3), head=(-4, 4 + 2 * w, 6))
        sh = p.H['upper_arm_R']
        wr = sh + V((-0.30 + 0.07 * w, -0.10, 0.33 - 0.02 * abs(w)))
        reach(p, 'R', wr, (-0.25 * w, -0.15, 1.0), (0.05, -1, 0), pole=(-1.0, 0.2, -0.6))
        relax_arm(p, 'L', fwd=-3, out=5, bend=12 + 2 * s)
        p.fk()
        fr.append((f, p))
    fr[-1] = (36, fr[0][1])
    _clip(arm, 'wave', fr)

    # ---------------- shake_fist: right fist up and shaking, left hand on the hip (1 s)
    def akimbo(p, sd):
        sx = 1 if sd == 'L' else -1
        p.fk()
        reach(p, sd, (sx * 0.23, 0.02, 1.00), (-sx * 0.6, -0.3, -0.75), (-sx * 0.6, 0.0, 0.6), pole=(sx * 1.0, 0.4, 0.0))

    def fist_up(p, k, sd='R', h=0.36):
        sx = 1 if sd == 'L' else -1
        p.fk()
        sh = p.H[f'upper_arm_{sd}']
        reach(p, sd, sh + V((-sx * 0.02 * k - sx * 0.04, -0.24, h + 0.06 * k)), (sx * 0.1, -0.35, 1), (-sx, -0.3, 0),
              pole=(sx * 0.9, 0.1, -0.5))

    fr = []
    for f in range(0, 31, 5):
        k = 1.0 if (f // 5) % 2 == 0 else -1.0
        p = stand(sk, dy=-0.01, hips=(4, 0, 4), spine=(4, 0, 2), chest=(3 + 1.5 * k, 0, 3), neck=(5, 0, 0),
                  head=(4 + 3 * k, 0, 4), feet={'L': (0.11, 0.04), 'R': (-0.10, -0.08)})
        fist_up(p, k)
        akimbo(p, 'L')
        p.fk()
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    _clip(arm, 'shake_fist', fr)

    # ---------------- phone: phone held up in the left hand (filming / reading), right arm relaxed (2 s)
    def phone_up(p, k=0.0, out=0.0):
        p.fk()
        reach(p, 'L', (0.11 + out, -0.33 - 0.01 * k, 1.36 + 0.01 * k), (0.1, -0.45, 1.0), (-0.5, 0.75, 0.0),
              pole=(0.9, 0.3, -0.5))

    fr = []
    for f in range(0, 61, 10):
        t = f / 60.0
        s = math.sin(2 * math.pi * t)
        p = stand(sk, hips=(0, 0, 2), spine=(2, 0, 0), chest=(2, 0, -2 * s), neck=(8, 0, 2 * s),
                  head=(10 + 2 * s, 0, 3 * s))
        phone_up(p, s)
        relax_arm(p, 'R', fwd=-4, out=6, bend=14 + 3 * s)
        p.fk()
        fr.append((f, p))
    fr[-1] = (60, fr[0][1])
    _clip(arm, 'phone', fr)

    # ---------------- film_fist (Karen): phone up filming you in the left hand + right fist shaking (1 s)
    fr = []
    for f in range(0, 31, 5):
        k = 1.0 if (f // 5) % 2 == 0 else -1.0
        p = stand(sk, dy=-0.01, hips=(3, 0, -4), spine=(3, 0, -3), chest=(2 + 1.2 * k, 0, -3), neck=(-2, 0, 4),
                  head=(-2 + 2.5 * k, 3, 6), feet={'L': (0.10, -0.08), 'R': (-0.11, 0.05)})
        p.fk()
        reach(p, 'L', (0.16, -0.40, 1.40), (0.05, -0.35, 1.0), (-0.3, 0.9, 0.0), pole=(0.9, 0.2, -0.6))
        fist_up(p, k, h=0.30)
        p.fk()
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    _clip(arm, 'film_fist', fr)

    # ---------------- phone_talk: phone at the left ear, right hand gesturing, pacing weight (3 s)
    fr = []
    for f in range(0, 61, 6):
        t = f / 60.0
        s = math.sin(2 * math.pi * t)
        g = math.sin(2 * math.pi * 2 * t)
        p = stand(sk, hips=(0, 0, 4), spine=(1, 0, 2), chest=(1, 1, 3 * s), neck=(0, -4, -3),
                  head=(2 + 2 * g, -8, -4 + 5 * s))
        p.fk()
        hd = p.pt('head', (0.11, -0.02, 1.62))
        reach(p, 'L', hd + V((0.035, -0.005, -0.05)), (-0.15, -0.3, 1.0), (-1, 0.1, 0.0), pole=(0.9, 0.1, -0.6))
        sh = p.H['upper_arm_R']
        reach(p, 'R', sh + V((-0.07 - 0.05 * g, -0.30 - 0.04 * g, -0.27 + 0.06 * max(0.0, g))), (-0.15, -0.9, 0.1),
              (0.4, 0.2, 1), pole=(-0.9, 0.3, -0.4))
        p.fk()
        fr.append((f, p))
    fr[-1] = (60, fr[0][1])
    _clip(arm, 'phone_talk', fr)

    # ---------------- point: right arm out at the street, small jabs (1 s)
    fr = []
    for f in range(0, 31, 3):
        t = f / 30.0
        k = max(0.0, math.sin(2 * math.pi * 2 * t)) ** 2
        p = stand(sk, hips=(2, 0, 10), spine=(2, 0, 6), chest=(3 + 2 * k, 0, 6), neck=(2, 0, -4), head=(2 + 2 * k, 0, -6),
                  feet={'L': (0.10, 0.03), 'R': (-0.10, -0.08)})
        sh = p.H['upper_arm_R']
        reach(p, 'R', sh + V((-0.12, -0.50 - 0.05 * k, 0.05 + 0.02 * k)), (-0.2, -1, 0.05), (0.2, 0, -1), pole=(-0.6, 0.1, -1.0))
        relax_arm(p, 'L', fwd=-2, out=7, bend=12)
        p.fk()
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    _clip(arm, 'point', fr)

    # ---------------- yell: hands cupped at the mouth, leaning in, pulses (1 s)
    fr = []
    for f in range(0, 31, 5):
        t = f / 30.0
        k = max(0.0, math.sin(2 * math.pi * 2 * t))
        p = stand(sk, dy=-0.01, hips=(5 + 2 * k, 0, 0), spine=(4 + 2 * k, 0, 0), chest=(2 + 2 * k, 0, 0),
                  neck=(-4 - 4 * k, 0, 0), head=(-6 - 6 * k, 0, 0), feet={'L': (0.10, 0.05), 'R': (-0.11, -0.06)})
        p.fk()
        m = p.pt('head', (0, -0.13, 1.59))
        for sd, sx in (('L', 1), ('R', -1)):
            reach(p, sd, m + V((sx * 0.08, 0.02, -0.06)), (-sx * 0.35, -0.6, 0.7), (-sx * 0.8, 0.2, 0.0), pole=(sx * 1.0, 0.0, -0.5))
        p.fk()
        fr.append((f, p))
    fr[-1] = (30, fr[0][1])
    _clip(arm, 'yell', fr)

    # ---------------- cheer: arms up in a V, little hops (0.8 s loop)
    fr = []
    n = 24
    for f in range(0, n + 1, 3):
        t = f / n
        hop = max(0.0, math.sin(2 * math.pi * t)) * 0.09
        crouch = max(0.0, -math.sin(2 * math.pi * t)) * 0.07
        lift = max(0.0, hop - 0.025)
        p = stand(sk, dz=-0.014 + hop - crouch, hips=(4 * crouch / 0.07, 0, 0), spine=(-3, 0, 0), chest=(-4, 0, 0),
                  neck=(-4, 0, 0), head=(-10, 0, 0),
                  feet={'L': (0.11, 0.0, ANKLE_Z + lift), 'R': (-0.11, 0.0, ANKLE_Z + lift)}, pitch=(lift * 250, lift * 250))
        for sd, sx in (('L', 1), ('R', -1)):
            sh = p.H[f'upper_arm_{sd}']
            wv = math.sin(2 * math.pi * t + (0 if sd == 'L' else 0.5))
            reach(p, sd, sh + V((sx * (0.22 + 0.03 * wv), -0.08, 0.48 - 0.04 * wv)), (sx * 0.3, -0.1, 1), (-sx * 0.2, -1, 0),
                  pole=(sx * 1.0, 0.2, -0.3))
        p.fk()
        fr.append((f, p))
    fr[-1] = (n, fr[0][1])
    _clip(arm, 'cheer', fr)

    # ---------------- dodge_jump: one-shot 0.9 s; startled jump straight up, arms flung, land
    def jump(f, h, crouch, tuck, arms_up, lean=0.0):
        p = stand(sk, dz=-0.014 + h - crouch, hips=(6 * crouch / 0.14 + lean, 0, 0), spine=(-4 * arms_up + lean * 0.5, 0, 0),
                  chest=(-3 * arms_up, 0, 0), neck=(-6 * arms_up, 0, 0), head=(-6 * arms_up + 4, 0, 0),
                  feet={'L': (0.13, 0.02 - tuck * 0.5, ANKLE_Z + max(0.0, h - 0.03) * 0.9 + tuck),
                        'R': (-0.13, 0.02 - tuck * 0.5, ANKLE_Z + max(0.0, h - 0.03) * 0.9 + tuck)},
                  pitch=(20 * min(1.0, h * 6), 20 * min(1.0, h * 6)), knees_out=0.15)
        for sd, sx in (('L', 1), ('R', -1)):
            sh = p.H[f'upper_arm_{sd}']
            reach(p, sd, sh + V((sx * (0.25 + 0.15 * arms_up), -0.12, -0.45 + 0.85 * arms_up)), (sx * 0.5, -0.2, 0.6 * arms_up - 0.3),
                  (0, -1, 0), pole=(sx * 1.0, 0.3, -0.3))
        p.fk()
        return p
    fr = [(0, jump(0, 0, 0, 0, 0)), (4, jump(4, 0, 0.14, 0, 0.3, 6)), (8, jump(8, 0.30, 0, 0.12, 1.0)),
          (11, jump(11, 0.38, 0, 0.16, 1.0)), (14, jump(14, 0.22, 0, 0.06, 0.8)), (18, jump(18, 0.0, 0.12, 0, 0.4, 4)),
          (24, stand(sk))]
    _clip(arm, 'dodge_jump', fr)

    # ---------------- water / water_lawn: hose nozzle in the right hand, left hand holding the hose
    def hose(p, aim_yaw, aim_down, two_hands):
        p.fk()
        sh = p.H['upper_arm_R']
        q = E(0, 0, aim_yaw)
        d = q @ V((0, -0.9, -aim_down)).normalized()
        wr = sh + q @ V((0.04, -0.36, -0.30))
        reach(p, 'R', wr, d, q @ V((1, 0, 0.1)), pole=(-0.8, 0.4, -0.6))
        if two_hands:
            reach(p, 'L', wr + q @ V((0.06, 0.16, -0.04)), d, q @ V((-1, 0, 0.1)), pole=(0.8, 0.4, -0.6))
        else:
            reach(p, 'L', (0.17, -0.12, 0.98), (0.2, -0.6, -0.6), (-1, 0, 0), pole=(0.9, 0.5, -0.2))

    fr = []
    for f in range(0, 61, 6):
        t = f / 60.0
        s = math.sin(2 * math.pi * t)
        p = stand(sk, hips=(2, 0, -4), spine=(3, 0, -3), chest=(2, 0, -2 + 2 * s), neck=(6, 0, -2 + 5 * s),
                  head=(10, 0, -3 + 6 * s), feet={'L': (0.10, -0.06), 'R': (-0.11, 0.06)})
        hose(p, -8 + 8 * s, 0.75 + 0.05 * math.sin(4 * math.pi * t), True)
        p.fk()
        fr.append((f, p))
    fr[-1] = (60, fr[0][1])
    _clip(arm, 'water', fr)

    fr = []
    for f in range(0, 91, 9):
        t = f / 90.0
        s = math.sin(2 * math.pi * t)
        p = stand(sk, hips=(1, -2.5 * s, 14 * s), spine=(2, 0, 7 * s), chest=(1, 0, 6 * s), neck=(4, 0, 6 * s),
                  head=(6, 0, 8 * s), feet={'L': (0.12, -0.02), 'R': (-0.12, 0.04)})
        hose(p, 10 * s, 0.45, False)
        p.fk()
        fr.append((f, p))
    fr[-1] = (90, fr[0][1])
    _clip(arm, 'water_lawn', fr)

    # ---------------- sit: on a step / bench, seat 0.42 m high, 0.08 m behind the root; hands on knees (3 s)
    SEAT = V((0.0, 0.08, 0.42))
    fr = []
    for f in range(0, 91, 15):
        t = f / 90.0
        s = math.sin(2 * math.pi * t)
        p = Pose(sk)
        torso(p, hips=(-4, 0, 0), spine=(8 + 1.2 * s, 0, 0), chest=(4 - 0.8 * s, 0, 1.5 * s), neck=(-4, 0, 6 * s),
              head=(-2 + 1.5 * s, 0, 8 * s))
        p.place_hips(RA.SIT_POINT, SEAT)
        for sd, sx in (('L', 1), ('R', -1)):
            p.leg(sd, V((sx * 0.12, -0.40, ANKLE_Z)), toe_pitch=0.0, pole=(sx * 0.15, -1.0, 0.6))
        p.fk()
        for sd, sx in (('L', 1), ('R', -1)):
            kn = p.H[f'shin_{sd}']
            reach(p, sd, kn + V((sx * 0.01, 0.06, 0.10)), (0, -0.6, -0.8), (-sx * 0.1, 0, -1), pole=(sx * 0.8, 0.5, -0.3))
        p.fk()
        fr.append((f, p))
    fr[-1] = (90, fr[0][1])
    _clip(arm, 'sit', fr)

    # ---------------- catch (one-shot 1.0 s): arms up to meet a thrown parcel, pull it in, hold (ends in `carry`)
    def catch(f, wrist_z, wrist_y, spread, lean, dz=-0.014):
        p = stand(sk, dz=dz, hips=(lean, 0, 0), spine=(lean * 0.6, 0, 0), chest=(lean * 0.3, 0, 0), neck=(-lean, 0, 0),
                  head=(-6 - lean * 0.5 + (wrist_z - 1.1) * 30, 0, 0), feet={'L': (0.11, 0.0), 'R': (-0.11, -0.04)})
        for sd, sx in (('L', 1), ('R', -1)):
            reach(p, sd, (sx * spread, wrist_y, wrist_z), (0, -0.7, 0.45), (-sx, 0, 0.15), pole=(sx * 0.9, 0.3, -0.4))
        p.fk()
        return p
    carry = catch(0, 1.10, -0.31, 0.17, 0)
    fr = [(0, stand(sk)), (6, catch(6, 1.40, -0.46, 0.22, -4)), (10, catch(10, 1.32, -0.48, 0.18, -2)),
          (16, catch(16, 1.08, -0.30, 0.17, 7, dz=-0.05)), (22, catch(22, 1.12, -0.31, 0.17, 1)), (30, carry)]
    _clip(arm, 'catch', fr)

    # ---------------- carry: standing, parcel held at the chest (2 s loop)
    fr = []
    for f in range(0, 61, 10):
        s = math.sin(2 * math.pi * f / 60.0)
        p = catch(f, 1.10 + 0.006 * s, -0.31, 0.17, 0)
        p.W['chest'] = E(1.2 * s, 0, 0)
        p.W['head'] = E(-1.5 * s - 6, 0, 2 * s)
        p.fk()
        for sd, sx in (('L', 1), ('R', -1)):
            reach(p, sd, (sx * 0.17, -0.31, 1.10 + 0.006 * s), (0, -0.7, 0.45), (-sx, 0, 0.15), pole=(sx * 0.9, 0.3, -0.4))
        p.fk()
        fr.append((f, p))
    fr[-1] = (60, fr[0][1])
    _clip(arm, 'carry', fr)

    for k, v in SPEED.items():
        report(f'speed {k} {v:.2f} m/s')
    return SPEED
