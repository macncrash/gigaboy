import gb
from gb import mesh, rig


def character(height, head_scale=1.0):
    arm = rig.humanoid(height)
    s = height / 1.75
    P = lambda bone, t=0.5: tuple(rig.bone_pos(arm, bone, t))
    parts = {}

    def part(bone, obj):
        mesh.finalize(obj, bevel=0.015 * s)
        parts.setdefault(bone, []).append(obj)

    part('hips', mesh.box('p_hips', (0.30 * s, 0.20 * s, 0.20 * s), P('hips', 0.3), 'M_Cloth', 'cloth.denim'))
    part('spine', mesh.box('p_spine', (0.30 * s, 0.19 * s, 0.22 * s), P('spine'), 'M_Cloth', 'cloth.teal'))
    part('chest', mesh.box('p_chest', (0.36 * s, 0.21 * s, 0.24 * s), P('chest'), 'M_Cloth', 'cloth.teal'))
    part('head', mesh.sphere('p_head', 0.13 * s * head_scale, P('head', 0.45), 'M_Skin', 'skin.b'))
    for sd in ('L', 'R'):
        part(f'upper_arm_{sd}', mesh.cyl(f'p_uarm_{sd}', 0.05 * s, 0.30 * s, P(f'upper_arm_{sd}'), 'M_Cloth', 'cloth.teal', segs=8))
        part(f'forearm_{sd}', mesh.cyl(f'p_farm_{sd}', 0.042 * s, 0.28 * s, P(f'forearm_{sd}'), 'M_Skin', 'skin.b', segs=8))
        part(f'hand_{sd}', mesh.sphere(f'p_hand_{sd}', 0.05 * s, P(f'hand_{sd}'), 'M_Skin', 'skin.b', segs=8, rings=6))
        part(f'thigh_{sd}', mesh.cyl(f'p_thigh_{sd}', 0.075 * s, 0.45 * s, P(f'thigh_{sd}'), 'M_Cloth', 'cloth.denim', segs=8))
        part(f'shin_{sd}', mesh.cyl(f'p_shin_{sd}', 0.06 * s, 0.44 * s, P(f'shin_{sd}'), 'M_Cloth', 'cloth.denim', segs=8))
        part(f'foot_{sd}', mesh.box(f'p_foot_{sd}', (0.09 * s, 0.24 * s, 0.08 * s), P(f'foot_{sd}'), 'M_Base', 'rubber'))
    gb.ao.bake([o for v in parts.values() for o in v], ground=False, strength=0.4)
    rig.skin_rigid(arm, parts)
    return arm
