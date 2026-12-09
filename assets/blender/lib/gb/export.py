"""glTF export with the project's fixed settings."""
import bpy


def glb(ctx, path, kind='static'):
    """kind: 'static' | 'rigid_anim' | 'skinned' | 'animlib'."""
    for o in bpy.context.scene.objects:
        o.select_set(False)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB',
        use_selection=False, use_visible=False, use_renderable=False,
        export_yup=True, export_apply=True,
        export_normals=True, export_tangents=False, export_texcoords=True,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True, export_attributes=False,
        export_materials='EXPORT', export_image_format='NONE',
        export_cameras=False, export_lights=False, export_extras=True,
        export_skins=True, export_def_bones=True, export_leaf_bone=False,
        export_influence_nb=4, export_all_influences=False,
        export_animations=(kind != 'static'),
        export_animation_mode='NLA_TRACKS' if kind in ('skinned', 'animlib') else 'ACTIONS',
        export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_anim_slide_to_zero=True,
        export_reset_pose_bones=True, export_morph=False,
        export_draco_mesh_compression_enable=False,
    )
    return path
