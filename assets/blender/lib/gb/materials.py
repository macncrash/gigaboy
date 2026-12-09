"""Closed material library. The runtime maps materials BY NAME to shared
instances and ignores every glTF material value, so only these names exist.

Paint-slot materials (paint != None) carry AO-only grey in the vertex colours;
the runtime multiplies in the paint colour. `preview` is only used for Blender
preview renders."""
import bpy
from .palette import pal

LIBRARY = {
    # name: (paint slot, roughness, metallic, emissive)
    'M_Base': (None, 0.85, 0.0, False),
    'M_Wood': (None, 0.9, 0.0, False),
    'M_Brick': (None, 0.9, 0.0, False),
    'M_Roof': ('C', 0.9, 0.0, False),
    'M_Siding': ('A', 0.85, 0.0, False),
    'M_Trim': ('B', 0.8, 0.0, False),
    'M_CarPaint': ('A', 0.35, 0.1, False),
    'M_Cloth': ('A', 0.9, 0.0, False),
    'M_Skin': ('skin', 0.75, 0.0, False),
    'M_Metal': (None, 0.4, 0.6, False),
    'M_Glass': (None, 0.12, 0.0, False),
    'M_Emit': (None, 0.5, 0.0, True),
}

_cache = {}


def paint_slot(name):
    return LIBRARY[name][0]


def mat(name, preview=None):
    """Get/create a library material. `preview` = palette key shown in Blender
    previews for paint-slot materials (defaults to a neutral per slot)."""
    if name not in LIBRARY:
        raise KeyError(f'gb.mat: "{name}" is not in the material library: {", ".join(LIBRARY)}')
    if name in _cache:
        return _cache[name]
    slot, rough, metal, emissive = LIBRARY[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    src = col.outputs['Color']
    if slot:
        default = {'A': 'siding.sage', 'B': 'trim.white', 'C': 'roof.brown', 'skin': 'skin.b'}[slot]
        r, g, b = pal(preview or default)
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        nt.links.new(src, mix.inputs['A'])
        mix.inputs['B'].default_value = (r, g, b, 1.0)
        src = mix.outputs['Result']
        m['gb_paint'] = slot
    nt.links.new(src, bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emissive:
        nt.links.new(src, bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 2.0
    _cache[name] = m
    return m
