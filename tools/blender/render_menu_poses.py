"""Renders the avatar poses shown in the recruiter-mode menus (Phase 6).

Usage (from the repo root):
  blender -b --factory-startup -P tools/blender/render_menu_poses.py -- \
      --glb <rigged.glb> --clips src/game/avatar/avatarClips.json --out <dir> [--only about,projects]

Imports the rigged avatar GLB written by build_avatar.py, poses it on a clip frame per menu entry,
and renders a transparent, flat cel-shaded cut-out: two-tone toon shading of each material's base
colour, an ink outline (inverted hull), one hard key light. Everything comes from the project's own
avatar; nothing third-party.
"""
import argparse
import json
import math
import re
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('--glb', required=True)
ap.add_argument('--clips', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--only', default='')
ap.add_argument('--size', type=int, default=900, help='output height in px (width = 2/3)')
args = ap.parse_args(argv)

# linear values (Standard view transform): this is the project's ink #111116
INK = (0.0056, 0.0056, 0.008, 1)
BALL = (0.93, 0.42, 0.13, 1)
FPS = 30
# the clear glasses are worn (as in game): the sunglasses lens set is not drawn
HIDDEN = {'toon_face_lens_sun', 'toon_face_lens_glint', 'toon_locks_far'}
CLEAR_LENS = 'toon_face_lens_clear'

# menu entry → (clip, time in s, yaw of the body in degrees, ball?)
POSES = {
    'about': ('Idle', 0.6, 18, None),
    'journey': ('Walk', 0.02, 35, None),  # heel strike: the widest stride reads best in silhouette
    'education': ('BasketballIdle', 0.5, -24, None),
    'projects': ('Shoot', 0.42, 14, 'release'),
    'experience': ('Run', 0.36, 40, None),  # the widest stride of the run, front foot landing
    'skills': ('Dribble', 0.12, 25, 'dribble'),
    'hobbies': ('Celebrate', 0.72, 12, None),  # fist up, arm extended (not the mid-raise right angle)
    'contact': ('Walk', 0.62, -28, None),  # a step toward the viewer
}

clips = json.load(open(args.clips))


def gl_to_bl(v):
    """glTF (x, y up, z forward) → Blender (x, y = -z, z up)."""
    return Vector((v[0], -v[2], v[1]))


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            continue
    scene.render.film_transparent = True
    scene.render.resolution_y = args.size
    scene.render.resolution_x = round(args.size * 2 / 3)
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 82
    scene.view_settings.view_transform = 'Standard'
    scene.render.fps = FPS
    return scene


def toon_material(name, base, base_tex=None, alpha=1.0):
    """Two flat tones of the base colour: lit, and a darker shadow band (Shader to RGB + constant ramp)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    diff = nt.nodes.new('ShaderNodeBsdfDiffuse')
    s2r = nt.nodes.new('ShaderNodeShaderToRGB')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.42, 0.42, 0.46, 1)
    ramp.color_ramp.elements[1].position = 0.18
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs['Factor'].default_value = 1.0
    emit = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(diff.outputs[0], s2r.inputs[0])
    nt.links.new(s2r.outputs['Color'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], mix.inputs['B'])
    if base_tex is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = base_tex
        nt.links.new(tex.outputs['Color'], mix.inputs['A'])
    else:
        mix.inputs['A'].default_value = base
    nt.links.new(mix.outputs['Result'], emit.inputs['Color'])
    if alpha < 1:
        transp = nt.nodes.new('ShaderNodeBsdfTransparent')
        mixs = nt.nodes.new('ShaderNodeMixShader')
        mixs.inputs[0].default_value = alpha
        nt.links.new(transp.outputs[0], mixs.inputs[1])
        nt.links.new(emit.outputs[0], mixs.inputs[2])
        nt.links.new(mixs.outputs[0], out.inputs['Surface'])
        if hasattr(m, 'surface_render_method'):
            m.surface_render_method = 'BLENDED'
    else:
        nt.links.new(emit.outputs[0], out.inputs['Surface'])
    return m


def ink_material():
    m = bpy.data.materials.new('menu_ink')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emit = nt.nodes.new('ShaderNodeEmission')
    emit.inputs['Color'].default_value = INK
    nt.links.new(emit.outputs[0], out.inputs['Surface'])
    m.use_backface_culling = True
    return m


def restyle(meshes):
    """Swap every imported material for its toon version; add the ink hull."""
    ink = ink_material()
    hidden = toon_material('menu_hidden', (0, 0, 0, 1), alpha=0.0)
    cache = {}
    for ob in meshes:
        for slot in ob.material_slots:
            src = slot.material
            if src is None:
                continue
            if src.name in HIDDEN:
                slot.material = hidden
                continue
            if src.name not in cache:
                base, tex, alpha = (0.8, 0.8, 0.8, 1), None, 1.0
                bsdf = next((n for n in src.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if src.use_nodes else None
                if bsdf:
                    bc = bsdf.inputs['Base Color']
                    if bc.is_linked and bc.links[0].from_node.type == 'TEX_IMAGE':
                        tex = bc.links[0].from_node.image
                    else:
                        base = tuple(bc.default_value)
                    alpha = bsdf.inputs['Alpha'].default_value
                if src.name == CLEAR_LENS:
                    alpha = 0.22
                cache[src.name] = toon_material('menu_' + src.name, base, tex, alpha)
            slot.material = cache[src.name]
        if 'lens' in ob.name.lower():
            continue
        # like the game (toonify.ts): no outline on face details and drawn fold lines
        bare = {i for i, slot in enumerate(ob.material_slots) if no_hull(slot.material)}
        group = None
        if bare:
            group = ob.vertex_groups.new(name='ink_hull')
            keep = {v for p in ob.data.polygons if p.material_index not in bare for v in p.vertices}
            group.add(list(keep), 1.0, 'REPLACE')
        ob.data.materials.append(ink)
        mod = ob.modifiers.new('ink_hull', 'SOLIDIFY')
        if group is not None:
            mod.vertex_group = group.name
        mod.thickness = -0.008
        mod.use_flip_normals = True
        mod.use_rim = False
        mod.material_offset = len(ob.material_slots) - 1
        # the hull must follow the skin: solidify after the armature
        while ob.modifiers[0].name == 'ink_hull' and len(ob.modifiers) > 1:
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.modifier_move_down(modifier='ink_hull')


def no_hull(m):
    name = (m.name if m else '').removeprefix('menu_')
    return name.startswith('toon_face_') or re.fullmatch(r'toon_\w+_fold', name) is not None


def add_ball(scene, pos):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, location=pos, segments=32, ring_count=16)
    ball = bpy.context.active_object
    ball.name = 'menu_ball'
    bpy.ops.object.shade_smooth()
    ball.data.materials.append(toon_material('menu_ball', BALL))
    ball.data.materials.append(ink_material())
    mod = ball.modifiers.new('ink_hull', 'SOLIDIFY')
    mod.thickness = 0.01
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_rim = False
    mod.material_offset = 1
    return ball


def pose(scene, rig, clip, t):
    act = bpy.data.actions.get(clip)
    if act is None:
        act = next((a for a in bpy.data.actions if a.name.split('|')[-1] == clip or a.name.startswith(clip)), None)
    if act is None:
        raise RuntimeError(f'no action {clip}: {[a.name for a in bpy.data.actions]}')
    ad = rig.animation_data or rig.animation_data_create()
    for tr in list(ad.nla_tracks):
        tr.mute = True
    ad.action = act
    if hasattr(ad, 'action_slot') and ad.action_slot is None and len(getattr(act, 'slots', [])):
        ad.action_slot = act.slots[0]
    start = act.frame_range[0]
    f = start + t * FPS
    scene.frame_set(int(math.floor(f)), subframe=f - math.floor(f))


def frame_camera(scene, objs):
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for ob in objs:
        ev = ob.evaluated_get(deps)
        me = ev.to_mesh()
        for v in me.vertices:
            w = ev.matrix_world @ v.co
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
        ev.to_mesh_clear()
    cam_data = bpy.data.cameras.new('menu_cam')
    cam_data.type = 'ORTHO'
    cam = bpy.data.objects.new('menu_cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    centre = (lo + hi) / 2
    # in front and slightly low (looking up a little): the avatar faces -y in Blender (+z in glTF)
    direction = Vector((0.0, 1.0, 0.06)).normalized()
    cam.location = centre - direction * 10
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    h = hi.z - lo.z
    w = max(hi.x - lo.x, hi.y - lo.y)
    cam_data.ortho_scale = max(h * 1.08, w * 1.08 * 1.5)
    return cam


def light(scene):
    sun_data = bpy.data.lights.new('menu_key', 'SUN')
    sun_data.energy = 4.0
    sun_data.angle = 0.02
    sun = bpy.data.objects.new('menu_key', sun_data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    world = bpy.data.worlds.new('menu_world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.0
    scene.world = world


def render_one(key):
    clip, t, yaw, ball = POSES[key]
    scene = reset_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.glb))
    rig = next(o for o in scene.objects if o.type == 'ARMATURE')
    # only the skinned body: the rig's bone-shape widgets (an icosphere) stay out of the render
    meshes = [o for o in scene.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
    for o in scene.objects:
        if o.type == 'MESH' and o not in meshes:
            o.hide_render = True
    pose(scene, rig, clip, t)
    root = rig
    while root.parent:
        root = root.parent
    root.rotation_mode = 'XYZ'
    root.rotation_euler.z += math.radians(yaw)
    restyle(meshes)
    objs = list(meshes)
    if ball:
        bpy.context.view_layer.update()
        sock = {'aim': clips['aimBall'], 'release': clips['releaseBall'], 'dribble': clips['dribble']['ballAtTop']}[ball]
        p = gl_to_bl(sock)
        c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        p = Vector((p.x * c - p.y * s, p.x * s + p.y * c, p.z))
        objs.append(add_ball(scene, p))
    light(scene)
    frame_camera(scene, objs)
    scene.render.filepath = os.path.join(os.path.abspath(args.out), f'pose-{key}.webp')
    bpy.ops.render.render(write_still=True)
    print('rendered', key, scene.render.filepath)


os.makedirs(args.out, exist_ok=True)
keys = [k for k in POSES if not args.only or k in args.only.split(',')]
for k in keys:
    render_one(k)
