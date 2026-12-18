"""
GATTA avatar generator (Blender 5.x, headless).

    blender -b --factory-startup -P tools/blender/build_avatar.py -- --variant all --out-dir public/models/variants

Builds the character entirely from code: head + anime face, freeform locs, hands, and one of
three outfits. Blender axes: Z up, the character faces -Y (it faces +Z after glTF export).
Origin between the feet. Materials are flat colours named toon_<role>; the runtime turns them
into MeshToonMaterial + outline. See docs/art/avatar-style.md.
"""
import argparse
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector, noise
from mathutils.bvhtree import BVHTree

# ---------------------------------------------------------------------------- setup

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--variant", default="all", choices=["v1", "v2", "v3", "all"])
    p.add_argument("--out-dir", default="public/models/variants")
    p.add_argument("--save-blend", action="store_true")
    p.add_argument("--rig", action="store_true", help="skin + animate (locomotion + basketball clips) the variant")
    p.add_argument("--clips-json", default=None, help="with --rig: write clip timings + ball sockets (glTF axes) here")
    p.add_argument("--mocap", default=os.environ.get("GATTA_MOCAP", os.path.expanduser("~/.cache/gatta-mocap/cmu")),
                   help="folder holding the CMU ASF/AMC files listed in tools/blender/mocap_clips.json")
    return p.parse_args(argv)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATERIALS.clear()
    GLASSES["temples"] = []


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------------------- materials

MATERIALS = {}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def mat(role, hex_color):
    name = f"toon_{role}"
    if name in MATERIALS:
        return MATERIALS[name]
    h = hex_color.lstrip("#")
    rgb = [srgb_to_linear(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    m = bpy.data.materials.new(name)
    try:
        if not m.use_nodes:
            m.use_nodes = True
    except AttributeError:
        pass
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = 1.0
        bsdf.inputs["Metallic"].default_value = 0.0
    m.diffuse_color = (*rgb, 1.0)
    MATERIALS[name] = m
    return m


SKIN = "#5C3522"
SKIN_DARK = "#3F2216"
LOCKS = "#1B130E"
LOCKS_FAR = "#1C140F"  # one step off LOCKS: the GLB optimizer must not merge the two materials
SCALP = "#24170F"
INK = "#111116"
RED = "#EF3E42"
CREAM = "#FFF4E6"
YELLOW = "#F7C843"
CYAN = "#5BBEC8"
METAL = "#C9C3B8"

# ---------------------------------------------------------------------------- mesh helpers

def obj_from_bmesh(name, bm, material, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    ob = link(bpy.data.objects.new(name, me))
    ob.data.materials.append(material)
    return ob


def skin_chain(name, nodes, edges, material, subdiv=2):
    """nodes: [((x,y,z), (rx, ry)), ...]. Skin modifier + subdivision = organic garment/limb."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([n[0] for n in nodes], edges, [])
    ob = link(bpy.data.objects.new(name, me))
    mod = ob.modifiers.new("Skin", "SKIN")
    mod.use_smooth_shade = True
    mod.branch_smoothing = 0.6
    data = me.skin_vertices[0].data
    for i, n in enumerate(nodes):
        data[i].radius = n[1]
        data[i].use_root = i == 0
    if subdiv:
        s = ob.modifiers.new("Subdiv", "SUBSURF")
        s.levels = subdiv
        s.render_levels = subdiv
    ob.data.materials.append(material)
    return ob


def mirror_nodes(nodes):
    return [((-p[0], p[1], p[2]), r) for p, r in nodes]


def ellipsoid(name, center, radii, material, rot=None, segs=(12, 8)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs[0], v_segments=segs[1], radius=1.0)
    m = Matrix.Translation(center) @ (rot.to_matrix().to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*radii, 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return obj_from_bmesh(name, bm, material)


def rbox(name, center, size, material, rot=None, bevel=0.006):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    m = Matrix.Translation(center) @ (rot.to_matrix().to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*size, 1))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    ob = obj_from_bmesh(name, bm, material, smooth=False)
    if bevel:
        b = ob.modifiers.new("Bevel", "BEVEL")
        b.width = bevel
        b.segments = 2
        b.limit_method = "NONE"
    return ob


def ring(name, center, major, minor, material, rot=None, segs=22, sides=5):
    """Torus (cuffs, chain, collars)."""
    bm = bmesh.new()
    rings = []
    for i in range(segs):
        a = i / segs * math.tau
        c = Vector((math.cos(a) * major, math.sin(a) * major, 0))
        out = Vector((math.cos(a), math.sin(a), 0))
        rings.append([bm.verts.new(c + out * math.cos(b) * minor + Vector((0, 0, math.sin(b) * minor)))
                      for b in (j / sides * math.tau for j in range(sides))])
    for i in range(segs):
        r0, r1 = rings[i], rings[(i + 1) % segs]
        for j in range(sides):
            bm.faces.new((r0[j], r1[j], r1[(j + 1) % sides], r0[(j + 1) % sides]))
    m = Matrix.Translation(center) @ (rot.to_matrix().to_4x4() if rot else Matrix())
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(name, bm, material)


def tube(bm, pts, radius_fn, sides=6, twist=0.0, flatten=1.0, cap_tip=True):
    """Tube along pts with parallel-transport frames. radius_fn(t) -> radius, t in 0..1."""
    n = len(pts)
    tangents = []
    for i in range(n):
        a = pts[max(i - 1, 0)]
        b = pts[min(i + 1, n - 1)]
        tangents.append((b - a).normalized())
    ref = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.9 else Vector((1, 0, 0))
    normal = tangents[0].cross(ref).normalized()
    rings = []
    for i, p in enumerate(pts):
        if i > 0:
            axis = tangents[i - 1].cross(tangents[i])
            if axis.length > 1e-6:
                ang = tangents[i - 1].angle(tangents[i])
                normal = (Matrix.Rotation(ang, 3, axis.normalized()) @ normal).normalized()
        binormal = tangents[i].cross(normal).normalized()
        t = i / (n - 1)
        r = radius_fn(t)
        spin = twist * t
        ring_v = []
        for j in range(sides):
            a = j / sides * math.tau + spin
            off = normal * (math.cos(a) * r * flatten) + binormal * (math.sin(a) * r)
            ring_v.append(bm.verts.new(p + off))
        rings.append(ring_v)
    for i in range(n - 1):
        for j in range(sides):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % sides], rings[i + 1][(j + 1) % sides], rings[i + 1][j]))
    tip = None
    if cap_tip:
        tip = bm.verts.new(pts[-1] + tangents[-1] * radius_fn(1.0) * 0.9)
        for j in range(sides):
            bm.faces.new((rings[-1][j], rings[-1][(j + 1) % sides], tip))
    # root end stays open: it is buried in the scalp
    return rings, tip


def tube_obj(name, pts, radius, material, sides=6, flatten=1.0):
    bm = bmesh.new()
    tube(bm, [Vector(p) for p in pts], (radius if callable(radius) else (lambda t: radius)), sides=sides, flatten=flatten, cap_tip=False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(name, bm, material)


def look_rot(normal):
    """Rotation turning the local -Y axis onto `normal` (decals sitting on a surface)."""
    return Vector((0, -1, 0)).rotation_difference(normal)


# ---------------------------------------------------------------------------- body landmarks

EYE_ANCHORS = {}
HEAD_C = Vector((0, 0, 1.638))
HEAD_R = Vector((0.098, 0.11, 0.12))  # half extents x (width), y (depth), z (height)
SHOULDER = Vector((0.20, 0.0, 1.39))
ELBOW = Vector((0.356, 0.0, 1.182))
WRIST = Vector((0.49, 0.0, 0.99))


def head_shape(v):
    """Unit-sphere vertex -> head: round skull, a jaw that stays wide to the angle, a short firm chin."""
    x, y, z = v
    if z < 0:
        t = -z
        x *= 1 - 0.27 * t ** 1.7  # jaw tapering from the cheekbones to a firm chin
        if y > 0:
            y *= 1 - 0.38 * t
        else:
            y *= 1 - 0.06 * t
    else:
        if y > 0:
            y *= 1.06
        x *= 1 - 0.04 * z ** 2  # temples slightly in
    return Vector((x * HEAD_R.x, y * HEAD_R.y, z * HEAD_R.z)) + HEAD_C


# Face relief: (centre x, centre z relative to the head centre), (sigma x, sigma z), height along
# the normal (m). Front of the face only. A young Black man: broad nose with full wings, full lips,
# marked cheekbones, a firm chin.
FACE_RELIEF = [
    ((0.0, -0.026), (0.0062, 0.02), 0.0085),    # nose bridge
    ((0.0, -0.053), (0.0105, 0.0095), 0.019),   # nose tip
    ((0.0165, -0.058), (0.0085, 0.0072), 0.0095),  # nose wings
    ((-0.0165, -0.058), (0.0085, 0.0072), 0.0095),
    ((0.0, -0.0785), (0.0205, 0.0062), 0.0072),  # upper lip
    ((0.0, -0.0915), (0.0185, 0.0068), 0.0075),  # lower lip
    ((0.0, -0.112), (0.02, 0.011), 0.0062),     # chin
]


def relief(p):
    rel = p - HEAD_C
    if rel.y > -0.02:
        return 0.0
    fall = min(1.0, (-0.02 - rel.y) / 0.04)  # only on the front of the head
    h = 0.0
    for (cx, cz), (sx, sz), amp in FACE_RELIEF:
        h += amp * math.exp(-(((rel.x - cx) / sx) ** 2 + ((rel.z - cz) / sz) ** 2))
    return h * fall


def build_head():
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=28, radius=1.0)
    for v in bm.verts:
        v.co = head_shape(v.co)
    # finer mesh around the nose, mouth and chin so their relief reads in profile
    face = [e for e in bm.edges if all((v.co - HEAD_C).y < -0.05 and abs((v.co - HEAD_C).x) < 0.045
                                       and -0.14 < (v.co - HEAD_C).z < 0.0 for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=face, cuts=1, use_grid_fill=True)
    for v in bm.verts:  # re-project the new vertices onto the head shape
        rel = v.co - HEAD_C
        d = Vector((rel.x / HEAD_R.x, rel.y / HEAD_R.y, rel.z / HEAD_R.z)).normalized()
        v.co = head_shape(d)
    bm.normal_update()
    moved = [(v, v.normal.copy(), relief(v.co)) for v in bm.verts]
    for v, n, h in moved:
        v.co += n * h
    bm.normal_update()
    bvh = BVHTree.FromBMesh(bm)
    obj_from_bmesh("Head", bm, mat("skin", SKIN))
    return bvh


def surface(bvh, origin, direction):
    hit = bvh.ray_cast(Vector(origin), Vector(direction).normalized())
    if hit[0] is None:
        raise RuntimeError(f"no surface hit from {origin}")
    return hit[0], hit[1]


def surface_curve(bvh, pts_xz, lift):
    out = []
    for x, z in pts_xz:
        p, n = surface(bvh, (x, -1, z), (0, 1, 0))
        out.append(p + n * lift)
    return out


EYE_Z = HEAD_C.z - 0.005  # eye line at mid-height of the head (adult proportions)


def build_face(head_bvh):
    white = mat("face_white", "#F1E9DE")
    iris = mat("face_iris", "#3A2414")
    pupil = mat("face_pupil", "#0B0807")
    shine = mat("face_shine", "#FFFFFF")
    dark = mat("face_line", "#120C09")
    lid = mat("face_lid", "#2A160E")
    for side in (1, -1):
        x = 0.043 * side
        p, n = surface(head_bvh, (x, -1, EYE_Z), (0, 1, 0))
        EYE_ANCHORS[side] = Vector((x, p.y - 0.004, EYE_Z + 0.014))
        rot = look_rot(n)
        tilt = Matrix.Rotation(-0.1 * side, 4, n).to_quaternion() @ rot  # outer corner slightly up (almond)
        ellipsoid(f"Face_EyeWhite_{side}", p + n * 0.0012, (0.0245, 0.0055, 0.0135), white, tilt)
        ip = p + n * 0.0046 + Vector((-0.002 * side, 0, 0.0005))
        ellipsoid(f"Face_Iris_{side}", ip, (0.0118, 0.0035, 0.0128), iris, rot)
        ellipsoid(f"Face_Pupil_{side}", ip + n * 0.0026, (0.0052, 0.0016, 0.0062), pupil, rot)
        ellipsoid(f"Face_Shine_{side}", ip + n * 0.0048 + Vector((0.0035 * side, 0, 0.0055)), (0.0034, 0.0012, 0.0034), shine, rot, segs=(8, 6))
        ellipsoid(f"Face_Shine2_{side}", ip + n * 0.0048 + Vector((-0.004 * side, 0, -0.0055)), (0.0015, 0.001, 0.0015), shine, rot, segs=(8, 6))
        # upper lid line: heavy over the iris, thinner at the corners; a fine lower lid
        lash = surface_curve(head_bvh, [(x - 0.026 * side, EYE_Z + 0.002), (x - 0.012 * side, EYE_Z + 0.0115), (x + 0.004 * side, EYE_Z + 0.0135),
                                        (x + 0.018 * side, EYE_Z + 0.0095), (x + 0.028 * side, EYE_Z + 0.004)], 0.0035)
        tube_obj(f"Face_Lash_{side}", lash, lambda t: 0.0026 * (1 - 0.45 * abs(2 * t - 1) ** 1.5), dark, sides=5, flatten=0.6)
        lower = surface_curve(head_bvh, [(x - 0.02 * side, EYE_Z - 0.006), (x, EYE_Z - 0.0115), (x + 0.02 * side, EYE_Z - 0.006)], 0.0025)
        tube_obj(f"Face_LidLow_{side}", lower, lambda t: 0.0011 * (1 - abs(2 * t - 1) ** 2), lid, sides=4, flatten=0.6)
        crease = surface_curve(head_bvh, [(x - 0.017 * side, EYE_Z + 0.0135), (x + 0.004 * side, EYE_Z + 0.02), (x + 0.022 * side, EYE_Z + 0.0135)], 0.0022)
        tube_obj(f"Face_Crease_{side}", crease, lambda t: 0.001 * (1 - abs(2 * t - 1) ** 2), lid, sides=4, flatten=0.6)
        # brows: full but not blocky, rising then tapering to the tail
        brow = surface_curve(head_bvh, [(0.014 * side, EYE_Z + 0.027), (0.03 * side, EYE_Z + 0.0345), (0.05 * side, EYE_Z + 0.037), (0.068 * side, EYE_Z + 0.031)], 0.0035)
        tube_obj(f"Face_Brow_{side}", brow, lambda t: 0.0056 * (1 - 0.55 * t ** 1.4) * (0.8 + 0.2 * min(1, t * 4)), dark, sides=5, flatten=0.5)
        # nostril: a small dark shape under the wing
        np_, nn = surface(head_bvh, (0.0095 * side, -1, HEAD_C.z - 0.0625), (0, 1, 0))
        down = Vector((0.25 * side, -0.45, -0.86)).normalized()  # under the tip, facing down and forward
        ellipsoid(f"Face_Nostril_{side}", np_ + Vector((0, 0.0035, -0.0028)), (0.0042, 0.0016, 0.0024), lid, look_rot(down), segs=(8, 6))
        ear = ellipsoid(f"Ear_{side}", Vector((0.095 * side, 0.012, EYE_Z - 0.012)), (0.011, 0.02, 0.029), mat("skin", SKIN), segs=(12, 8))
        ear.rotation_euler = (0, 0, 0.25 * side)
    # lips: two soft shapes in a deeper tone over the relief, the upper one with a slight bow
    lips = mat("face_lips", "#4A2016")
    for name, z, half, depth, h, arch in (("Upper", -0.0785, 0.0205, 0.0042, 0.0052, 0.0012), ("Lower", -0.0915, 0.0188, 0.0048, 0.0062, -0.0006)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=1.0)
        for v in bm.verts:
            x, y, zz = v.co
            px, pz = x * half, zz * h + arch * (1 - (2 * abs(x) - 1) ** 2 if abs(x) > 0.15 else 0) * (1 if zz > 0 else 0)
            s_, _ = surface(head_bvh, (px, -1, HEAD_C.z + z + pz), (0, 1, 0))
            v.co = Vector((px, s_.y - 0.0012 + y * depth * (1 - x * x) * 0.5 - depth * 0.35 * (1 - x * x), HEAD_C.z + z + pz))
        obj_from_bmesh(f"Face_Lip{name}", bm, lips)
    # mouth: the parting line, a touch of a smile at the corners
    mz = HEAD_C.z - 0.0852
    smile = surface_curve(head_bvh, [(-0.022, mz + 0.002), (-0.011, mz + 0.0003), (0.0, mz), (0.011, mz + 0.0003), (0.022, mz + 0.002)], 0.0015)
    tube_obj("Face_Mouth", smile, lambda t: 0.0014 * (1 - 0.6 * abs(2 * t - 1) ** 2), lid, sides=4, flatten=0.6)


def build_neck_hands():
    skin = mat("skin", SKIN)
    skin_chain("Neck", [((0, 0.006, 1.40), (0.068, 0.062)), ((0, 0.01, 1.49), (0.06, 0.056)), ((0, 0.014, 1.57), (0.056, 0.052))], [(0, 1), (1, 2)], skin, subdiv=2)
    build_hands(skin)


# Hands: palm + five fingers with real joints. Bones: Thumb1-3, Index1-3, and Fingers1-3 shared by
# the middle, ring and little fingers (they curl together). FINGERS[side][finger] keeps the joints
# (base, joint 1, joint 2, tip) in armature space, the curl axis and the bones, for the rig and poses.
FINGERS = {}
HAND_TIP = Vector((0.538, -0.008, 0.865))  # end of the Hand bone (knuckles direction)
FINGER_SPEC = {  # name: (offset across the palm toward the thumb, knuckle distance, spread, lengths, radii)
    "Index": (0.026, 0.086, 0.07, (0.041, 0.025, 0.021), (0.0086, 0.0068)),
    "Middle": (0.0085, 0.089, 0.0, (0.045, 0.028, 0.022), (0.009, 0.0071)),
    "Ring": (-0.009, 0.086, -0.06, (0.042, 0.026, 0.021), (0.0084, 0.0066)),
    "Little": (-0.025, 0.078, -0.13, (0.033, 0.02, 0.018), (0.0074, 0.0058)),
}
FINGER_BONES = {"Thumb": "Thumb", "Index": "Index", "Middle": "Fingers", "Ring": "Fingers", "Little": "Fingers"}


def hand_frame(side):
    """u: wrist -> knuckles, w: palm normal (toward the thigh), v: toward the thumb (forward)."""
    wrist = Vector((WRIST.x * side, WRIST.y, WRIST.z))
    u = (Vector((HAND_TIP.x * side, HAND_TIP.y, HAND_TIP.z)) - wrist).normalized()
    w = Vector((-side, 0.0, 0.0))
    w = (w - u * w.dot(u)).normalized()
    v = Vector((0, -1, 0))
    v = (v - u * v.dot(u) - w * v.dot(w)).normalized()
    return wrist, u, v, w


def finger_tube(bm, joints, r0, r1, sides=6, extend=0.0):
    """Tube through the joints, slightly fuller at the knuckles, rounded tip; `extend` buries the root."""
    pts, radii = [], []
    if extend:
        pts.append(joints[0] - (joints[1] - joints[0]).normalized() * extend)
        radii.append(r0 * 1.05)
    n = len(joints) - 1
    for k in range(n):
        a, b = joints[k], joints[k + 1]
        for j, f in enumerate((0.0, 0.5)):
            t = (k + f) / n
            pts.append(a.lerp(b, f))
            radii.append((r0 + (r1 - r0) * t) * (1.08 if f == 0 else 0.97))
    pts.append(joints[-1])
    radii.append(r1 * 0.85)
    return tube(bm, pts, lambda t, R=radii: R[min(len(R) - 1, round(t * (len(R) - 1)))], sides=sides, flatten=0.88)


def build_hands(skin):
    for side, sfx in ((1, "L"), (-1, "R")):
        wrist, u, v, w = hand_frame(side)
        FINGERS[sfx] = {"frame": (wrist, u, v, w)}
        # palm: rounded section, wider and flatter toward the knuckles, closed at both ends
        bm = bmesh.new()
        rings = []
        for t, a, b in ((-0.012, 0.026, 0.017), (0.02, 0.032, 0.017), (0.05, 0.039, 0.015), (0.08, 0.041, 0.0135), (0.096, 0.036, 0.011)):
            c = wrist + u * t + w * 0.002
            ring_v = []
            for j in range(10):
                ang = j / 10 * math.tau
                ca, sa = math.cos(ang), math.sin(ang)
                ring_v.append(bm.verts.new(c + v * (a * math.copysign(abs(ca) ** 0.7, ca)) + w * (b * math.copysign(abs(sa) ** 0.8, sa))))
            rings.append(ring_v)
        for i in range(len(rings) - 1):
            for j in range(10):
                bm.faces.new((rings[i][j], rings[i][(j + 1) % 10], rings[i + 1][(j + 1) % 10], rings[i + 1][j]))
        for ring_v, flip in ((rings[0], True), (rings[-1], False)):
            c = bm.verts.new(sum((x.co for x in ring_v), Vector()) / len(ring_v))
            for j in range(10):
                tri = (ring_v[j], ring_v[(j + 1) % 10], c)
                bm.faces.new(tuple(reversed(tri)) if flip else tri)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        obj_from_bmesh(f"HandPalm_{sfx}", bm, skin)
        for name, (off, knuckle, spread, lengths, (r0, r1)) in FINGER_SPEC.items():
            d = (u * math.cos(spread) + v * math.sin(spread)).normalized()
            base = wrist + u * knuckle + v * off - w * 0.001
            joints = [base]
            for L in lengths:
                joints.append(joints[-1] + d * L)
            curl = d.cross(w).normalized()  # rotating d about +curl turns it toward the palm
            if (Quaternion(curl, 0.1) @ d).dot(w) < 0:
                curl.negate()
            FINGERS[sfx][name] = {"joints": joints, "curl": curl}
            bm = bmesh.new()
            finger_tube(bm, joints, r0, r1, extend=0.014)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            obj_from_bmesh(f"HandFinger_{name}_{sfx}", bm, skin)
        # thumb: from the heel of the palm, forward and across, toward the index
        d = (u * 0.55 + v * 0.72 + w * 0.42).normalized()
        base = wrist + u * 0.018 + v * 0.02 + w * 0.004
        joints = [base]
        for L in (0.042, 0.03, 0.025):
            joints.append(joints[-1] + d * L)
            d = (d + u * 0.12).normalized()
        curl = d.cross(w).normalized()
        if (Quaternion(curl, 0.1) @ d).dot(w) < 0:
            curl.negate()
        FINGERS[sfx]["Thumb"] = {"joints": joints, "curl": curl}
        bm = bmesh.new()
        finger_tube(bm, joints, 0.0115, 0.0082)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        obj_from_bmesh(f"HandFinger_Thumb_{sfx}", bm, skin)


# ---------------------------------------------------------------------------- hair

def hairline(theta):
    """Relative scalp height (z - head centre) below which there is no hair. theta 0 = front."""
    k = (1 - math.cos(theta)) / 2  # 0 front .. 1 back
    return 0.062 * (1 - k) + (-0.085) * k + 0.012 * math.sin(theta) ** 2


def build_scalp():
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=1.0)
    for v in bm.verts:
        v.co = HEAD_C + (head_shape(v.co) - HEAD_C) * 1.035
    kill = []
    for v in bm.verts:
        rel = v.co - HEAD_C
        theta = math.atan2(abs(rel.x), -rel.y)
        if rel.z < hairline(theta) - 0.004:
            kill.append(v)
    bmesh.ops.delete(bm, geom=kill, context="VERTS")
    obj_from_bmesh("Scalp", bm, mat("scalp", SCALP))


def fibonacci_sphere(n):
    pts = []
    ga = math.pi * (3 - math.sqrt(5))
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        r = math.sqrt(1 - z * z)
        pts.append(Vector((math.cos(ga * i) * r, math.sin(ga * i) * r, z)))
    return pts


def lock_roots(count, rng):
    candidates = []
    for d in fibonacci_sphere(900):
        p = head_shape(d)
        rel = p - HEAD_C
        theta = math.atan2(abs(rel.x), -rel.y)
        if rel.z > hairline(theta) + 0.012:
            candidates.append((p, theta))
    rng.shuffle(candidates)
    chosen = []
    min_d = 0.05
    while len(chosen) < count and min_d > 0.01:
        for p, th in candidates:
            if len(chosen) >= count:
                break
            if all((p - q).length >= min_d for q, _ in chosen):
                chosen.append((p, th))
        min_d *= 0.9
    return chosen



# ---------------------------------------------------------------------------- glasses

GLASSES = {"temples": []}  # temple segments, read by keep_out so locks never pass through them
LENS_Z = 1.634
LENS_A, LENS_B, LENS_N = 0.0275, 0.0225, 2.7  # half width, half height, superellipse exponent (round-ish rect)


def superellipse(t):
    c, s_ = math.cos(t), math.sin(t)
    return (LENS_A * math.copysign(abs(c) ** (2 / LENS_N), c), LENS_B * math.copysign(abs(s_) ** (2 / LENS_N), s_))


def closed_tube(name, pts, radius, material, sides=4):
    """Thin tube along a closed loop (glasses rims)."""
    bm = bmesh.new()
    n = len(pts)
    center = sum(pts, Vector()) / n
    rings = []
    for i, p in enumerate(pts):
        tng = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        out = (p - center)
        out = (out - tng * out.dot(tng)).normalized()
        bi = tng.cross(out).normalized()
        rings.append([bm.verts.new(p + (out * math.cos(a) + bi * math.sin(a)) * radius)
                      for a in (k / sides * math.tau + math.pi / sides for k in range(sides))])
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for k in range(sides):
            bm.faces.new((r0[k], r1[k], r1[(k + 1) % sides], r0[(k + 1) % sides]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(name, bm, material)


def fan(name, center, rim, material, push=0.0, normal=None):
    """Flat lens: a triangle fan from the centre to a closed rim, with back faces so it shows from both sides."""
    bm = bmesh.new()
    off = (normal or Vector()) * push
    for back in (False, True):  # own vertices per side: bmesh refuses a face reusing the same verts
        c = bm.verts.new(center + off)
        vs = [bm.verts.new(p + off) for p in rim]
        for i in range(len(vs)):
            tri = (c, vs[i], vs[(i + 1) % len(vs)])
            bm.faces.new(tuple(reversed(tri)) if back else tri)
    return obj_from_bmesh(name, bm, material, smooth=False)


def build_glasses(head_bvh):
    """Thin round-rect black frame with a gold bridge and hinges; clear and sun lens sets (one shown at runtime)."""
    frame = mat("face_glasses", "#141217")
    gold = mat("face_glasses_gold", "#D6A642")
    clear = mat("face_lens_clear", "#A9C4D6")
    sun = mat("face_lens_sun", "#140F18")
    glint = mat("face_lens_glint", RED)
    # lens plane: 7 mm in front of the most forward point of the face behind either lens
    front = min(surface(head_bvh, (x, -1, z), (0, 1, 0))[0].y
                for x in [0.012 + 0.0045 * i for i in range(15)] for z in (LENS_Z - LENS_B, LENS_Z, LENS_Z + LENS_B))
    lens_y = front - 0.007
    segs = 22
    inner = {}
    for side in (1, -1):
        cx = 0.0455 * side
        rot = Matrix.Rotation(0.17 * side, 3, "Z")  # wrap: the outer edge follows the cheek back
        c = Vector((cx, lens_y, LENS_Z))
        rim = []
        for i in range(segs):
            u, v = superellipse(i / segs * math.tau)
            rim.append(c + rot @ Vector((u, 0, v)))
        # clearance check against the face (lashes and brows sit 4 mm off the skin)
        for q in rim:
            hit = head_bvh.ray_cast(Vector((q.x, -1, q.z)), Vector((0, 1, 0)))
            if hit[0] is not None and q.y > hit[0].y - 0.0055:
                raise RuntimeError(f"glasses rim too close to the face at {tuple(round(k, 4) for k in q)}")
        closed_tube(f"Acc_Glasses_Frame_{side}", rim, 0.0021, frame)
        lens_rim = [c + (q - c) * 0.94 for q in rim[::2]]  # half the rim points: the frame hides the seam
        nrm = rot @ Vector((0, -1, 0))
        fan(f"Acc_GlassesLens_Clear_{side}", c, lens_rim, clear)
        fan(f"Acc_GlassesLens_Sun_{side}", c, lens_rim, sun, push=0.0004, normal=nrm)
        # sunglasses: a slanted red highlight on the upper outer part of the lens
        gl = [c + rot @ Vector((side * (0.006 + 0.012 * k), 0, 0.009 + 0.006 * k)) for k in (0, 1)]
        g_pts = [gl[0] + rot @ Vector((side * -0.003, 0, -0.002)), gl[1] + rot @ Vector((side * 0.002, 0, -0.0015)),
                 gl[1] + rot @ Vector((side * 0.001, 0, 0.0018)), gl[0] + rot @ Vector((side * -0.004, 0, 0.0016))]
        fan(f"Acc_GlassesGlint_Sun_{side}", sum(g_pts, Vector()) / 4, g_pts, glint, push=0.0009, normal=nrm)
        # hinge (gold) and temple back to just in front of the ear
        u, v = LENS_A, LENS_B * 0.45
        hinge = c + rot @ Vector((u * side, 0.0015, v))
        rbox(f"Acc_Glasses_Hinge_{side}", hinge, (0.006, 0.007, 0.0055), gold, bevel=0)
        end = Vector((0.1075 * side, -0.02, LENS_Z + 0.006))
        pts = [hinge + Vector((0.002 * side, 0.004, 0))]
        for k in (1, 2, 3):
            t = k / 4
            q = pts[0].lerp(end, t)
            loc, nrmh, _, dist = head_bvh.find_nearest(q)
            if loc is not None and ((q - loc).dot(nrmh) < 0 or dist < 0.0045):
                q = loc + nrmh * 0.0045
            pts.append(q)
        pts.append(end)
        tube_obj(f"Acc_Glasses_Temple_{side}", pts, 0.0019, frame, sides=4)
        GLASSES["temples"] += list(zip(pts[:-1], pts[1:]))
        inner[side] = c + rot @ Vector((-LENS_A * side, 0, LENS_B * 0.35))
    # gold bridge, arched over the nose and kept off the skin
    mid = (inner[1] + inner[-1]) / 2 + Vector((0, 0, 0.007))
    hit = head_bvh.ray_cast(Vector((0, -1, mid.z)), Vector((0, 1, 0)))
    if hit[0] is not None:
        mid.y = min(mid.y, hit[0].y - 0.006)
    bridge = [inner[1], inner[1].lerp(mid, 0.6) + Vector((0, 0, 0.002)), mid, inner[-1].lerp(mid, 0.6) + Vector((0, 0, 0.002)), inner[-1]]
    tube_obj("Acc_Glasses_Bridge", bridge, 0.0018, gold, sides=4)


def push_off_glasses(p, margin):
    for a, b in GLASSES["temples"]:
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        closest = a + ab * t
        d = p - closest
        if d.length < margin:
            away = d.normalized() if d.length > 1e-5 else Vector((math.copysign(1, p.x), 0, 0))
            p = closest + away * margin
    return p

def keep_out(p, head_bvh, margin):
    # head / skull
    loc, nrm, _, dist = head_bvh.find_nearest(p)
    if loc is not None:
        inside = (p - loc).dot(nrm) < 0
        if inside or dist < margin:
            p = loc + nrm * margin
    rel = p - HEAD_C
    # keep the face clear: nothing in front of the eyes, nose or mouth
    if rel.y < -0.03 and abs(rel.x) < 0.088 and -0.12 < rel.z < 0.075:
        p.x = math.copysign(0.088, rel.x if abs(rel.x) > 1e-4 else 1)
    # neck cylinder
    r_xy = math.hypot(p.x, p.y - 0.012)
    if 1.36 < p.z < 1.56 and r_xy < 0.11:
        s = 0.11 / max(r_xy, 1e-4)
        p.x *= s
        p.y = 0.012 + (p.y - 0.012) * s
    # shoulders / hood: locks rest on them instead of passing through
    if p.z < 1.47 and abs(p.x) < 0.3:
        if p.y < 0.06:
            p.z = 1.47
        else:
            p.y = max(p.y, 0.15)
            p.z = max(p.z, 1.35)
    # glasses temples: locks pass over or behind them, never through
    return push_off_glasses(p, margin + 0.004)


# Lock chains for the spring physics: the locks are grouped in LOCK_CLUSTERS bundles around the head,
# each driven by a chain of bones Lock{c}_1..3 (+ an end joint Lock{c}_4). LOCK_CHAINS[c] = joints;
# LOCK_VERTS[i] = (cluster, t along the lock) for vertex i of the Locks mesh.
LOCK_CLUSTERS = 14
LOCK_CHAINS = []
LOCK_VERTS = []
LOCK_VERTS_FAR = []  # same for Locks_Far, the light version shown from far away


def cluster_locks(feats, k, rng):
    """k-means on lock features (root direction, hanging direction: pairs of unit vectors). Locks of a
    bundle start and hang alike, so turning the bundle's bones moves them all the same way."""
    cents = [feats[i] for i in rng.sample(range(len(feats)), k)]
    dist = lambda f, c: (f[0] - c[0]).length_squared + (f[1] - c[1]).length_squared
    lab = [0] * len(feats)
    for _ in range(30):
        lab = [min(range(k), key=lambda c: dist(f, cents[c])) for f in feats]
        for c in range(k):
            mem = [f for f, l in zip(feats, lab) if l == c]
            if mem:
                cents[c] = ((sum((f[0] for f in mem), Vector()) / len(mem)).normalized(),
                            (sum((f[1] for f in mem), Vector()) / len(mem)).normalized())
    return lab


def build_locks(head_bvh, seed=7, count=64):
    rng = random.Random(seed)
    bm = bmesh.new()
    lay_t = bm.verts.layers.float.new("_LOCKT")
    lay_ph = bm.verts.layers.float.new("_LOCKPHASE")
    roots = lock_roots(count, rng)
    stats = {"locks": len(roots)}
    steps = 10
    paths = []
    for i, (root, theta) in enumerate(roots):
        rel = root - HEAD_C
        front = theta < 0.9
        back = theta > 2.1
        if front:
            length = rng.uniform(0.14, 0.2)
        elif back:
            length = rng.uniform(0.26, 0.36)
        else:
            length = rng.uniform(0.2, 0.29)
        fused = rng.random() < 0.1
        r0 = rng.uniform(0.0085, 0.0125) * (1.4 if fused else 1.0)
        flatten = 1.45 if fused else rng.uniform(0.85, 1.15)
        step = length / steps
        nrm = rel.normalized()
        horiz = Vector((rel.x, rel.y, 0))
        horiz = horiz.normalized() if horiz.length > 1e-4 else Vector((rng.uniform(-1, 1), 0.3, 0)).normalized()
        d = (horiz * 0.9 + nrm * 0.6).normalized()
        p = root - nrm * 0.012  # bury the root in the scalp
        pts = [p.copy()]
        nseed = Vector((rng.uniform(0, 100), rng.uniform(0, 100), rng.uniform(0, 100)))
        side = math.copysign(1, rel.x) if abs(rel.x) > 0.01 else rng.choice((-1, 1))
        # some locks cross over their neighbours: a sideways drift around the head
        cross = Vector((-rel.y, rel.x, 0)).normalized() * rng.choice((-1, 1)) * (0.5 if (not front and rng.random() < 0.3) else 0.0)
        for st in range(steps):
            t = (st + 1) / steps
            grav = 0.6 + 1.9 * t  # gravity takes over toward the tip
            wob = noise.noise_vector(p * 9 + nseed) * 0.5
            push = Vector((side * 0.55, 0.15, 0)) if front else Vector((0, 0, 0))
            d = (d + Vector((0, 0, -grav)) * 0.45 + wob * 0.33 + push * 0.4 + cross * 0.25 * (1 - t)).normalized()
            if d.z > 0.1:  # never climb: volume yes, arches no
                d.z = 0.1
                d.normalize()
            q = keep_out(p + d * step, head_bvh, (0.02 if st < 3 else 0.011) + r0)
            d = (q - p).normalized() if (q - p).length > 1e-5 else d
            p = q
            pts.append(p.copy())
        phase = rng.uniform(0, math.tau)
        bumps = rng.uniform(2.0, 3.5)
        tipcut = rng.uniform(0.3, 0.45)  # how fine the end gets

        def radius(t, r0=r0, phase=phase, bumps=bumps, tipcut=tipcut):
            taper = 1 - 0.42 * t ** 1.2 - tipcut * max(0.0, (t - 0.8) / 0.2) ** 2
            bulge = 1 + 0.12 * math.sin(t * math.pi * bumps + phase)
            return r0 * taper * bulge

        first = len(bm.verts)
        rings, tip = tube(bm, pts, radius, sides=5, twist=rng.uniform(-2.5, 2.5), flatten=flatten)
        lphase = rng.random()
        for k, rv in enumerate(rings):
            for v in rv:
                v[lay_t] = k / (len(rings) - 1)
                v[lay_ph] = lphase
        if tip is not None:
            tip[lay_t] = 1.0
            tip[lay_ph] = lphase
        paths.append((pts, first, len(bm.verts), radius, flatten))
    # bundles and their bone chains (mean of the bundle's locks at 0, 1/3, 2/3 and the tip)
    lab = cluster_locks([((pts[0] - HEAD_C).normalized(), (pts[-1] - pts[0]).normalized()) for pts, *_ in paths],
                        LOCK_CLUSTERS, rng)
    LOCK_CHAINS.clear()
    for c in range(LOCK_CLUSTERS):
        mem = [pts for (pts, *_), l in zip(paths, lab) if l == c]
        joints = [sum((pts[round(f * steps)] for pts in mem), Vector()) / len(mem) for f in (0.0, 1 / 3, 2 / 3, 1.0)]
        LOCK_CHAINS.append(joints)
    bm.verts.ensure_lookup_table()
    LOCK_VERTS.clear()
    LOCK_VERTS.extend([None] * len(bm.verts))
    for (pts, a0, a1, *_), l in zip(paths, lab):
        for vi in range(a0, a1):
            LOCK_VERTS[vi] = (l, bm.verts[vi][lay_t])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj_from_bmesh("Locks", bm, mat("locks", LOCKS))
    stats["bundles"] = LOCK_CLUSTERS
    # far LOD: the same locks with half the rings and four sides, on the same bones
    far = bmesh.new()
    LOCK_VERTS_FAR.clear()
    for (pts, _, _, radius, flatten), l in zip(paths, lab):
        sub = pts[::2]
        rings, tip = tube(far, sub, lambda t, radius=radius: radius(t) * 1.12, sides=4, flatten=flatten)
        for k, rv in enumerate(rings):
            LOCK_VERTS_FAR.extend((l, k / (len(rings) - 1)) for _ in rv)
        if tip is not None:
            LOCK_VERTS_FAR.append((l, 1.0))
    bmesh.ops.recalc_face_normals(far, faces=far.faces)
    obj_from_bmesh("Locks_Far", far, mat("locks_far", LOCKS_FAR))
    return stats


# ---------------------------------------------------------------------------- outfits

def torso_nodes(hem, waist, chest, upper, neck, sleeve_r, cuff_z=0.995, zs=(0.86, 0.98, 1.20, 1.37, 1.455)):
    L = [
        ((0, 0, zs[0]), hem),
        ((0, 0, zs[1]), waist),
        ((0, 0, zs[2]), chest),
        ((0, 0, zs[3]), upper),
        ((0, 0.01, zs[4]), neck),
        ((SHOULDER.x, 0, SHOULDER.z), (sleeve_r[0], sleeve_r[0] * 0.95)),
        ((ELBOW.x, 0, ELBOW.z), (sleeve_r[1], sleeve_r[1])),
        ((WRIST.x, 0, cuff_z), (sleeve_r[2], sleeve_r[2])),
    ]
    R = [((-p[0], p[1], p[2]), r) for p, r in L[5:]]
    nodes = L + R
    edges = [(0, 1), (1, 2), (2, 3), (3, 4), (3, 5), (5, 6), (6, 7), (3, 8), (8, 9), (9, 10)]
    return nodes, edges


def legs(name, material, pelvis, hip, knee, ankle, ankle_z=0.13):
    """Pants: two separate leg chains + a pelvis volume (avoids skin-branch artefacts)."""
    leg = [((0.098, 0.0, 0.95), hip), ((0.102, 0, 0.82), hip), ((0.11, -0.005, 0.48), knee), ((0.115, 0, ankle_z), ankle)]
    e = [(0, 1), (1, 2), (2, 3)]
    a = skin_chain(f"{name}_L", leg, e, material)
    b = skin_chain(f"{name}_R", mirror_nodes(leg), e, material)
    ellipsoid(f"{name}_Pelvis", Vector((0, 0.005, 0.915)), (pelvis[0], pelvis[1], 0.07), material, segs=(14, 8))
    return a, b


def bvh_of(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(ob, dg)


def bake(ob):
    """Apply modifiers into a plain mesh (needed before cutting faces)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    name = ob.name
    mats = list(ob.data.materials)
    bpy.data.objects.remove(ob)
    new = link(bpy.data.objects.new(name, me))
    for m in mats:
        if m.name not in [x.name for x in new.data.materials]:
            new.data.materials.append(m)
    return new


def open_front(ob, half_width_fn, zmin, zmax, thickness=0.008):
    ob = bake(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    kill = [f for f in bm.faces
            if (c := f.calc_center_median()).y < -0.04 and zmin < c.z < zmax and abs(c.x) < half_width_fn(c.z)]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.to_mesh(ob.data)
    bm.free()
    sol = ob.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = thickness
    sol.offset = 1
    return ob


def on_front(bvh, x, z, lift=0.004):
    p, n = surface(bvh, (x, -1, z), (0, 1, 0))
    return p + n * lift, n


def on_side(bvh, side, y, z, lift=0.004):
    p, n = surface(bvh, (side * 1.0, y, z), (-side, 0, 0))
    return p + n * lift, n


def shoe(prefix, side, upper, sole, accent, high=True, chunky=False, sole_stripe=None):
    x = 0.115 * side
    sole_h = 0.06 if chunky else 0.042
    rbox(f"{prefix}_Sole_{side}", (x, -0.04, sole_h / 2), (0.118 if chunky else 0.108, 0.265, sole_h), mat(sole[0], sole[1]), bevel=0.014)
    top = 0.175 if high else 0.115
    skin_chain(f"{prefix}_Upper_{side}", [
        ((x, 0.02, top), (0.054, 0.058)),
        ((x, 0.035, sole_h + 0.045), (0.054, 0.05)),
        ((x, -0.06, sole_h + 0.04), (0.054, 0.045)),
        ((x, -0.135, sole_h + 0.022), (0.047, 0.03)),
    ], [(0, 1), (1, 2), (2, 3)], mat(upper[0], upper[1]), subdiv=2)
    rbox(f"{prefix}_Panel_{side}", (x + side * 0.052, -0.02, sole_h + 0.035), (0.012, 0.12, 0.045), mat(accent[0], accent[1]),
         rot=Matrix.Rotation(-0.12 * side, 4, "Z").to_quaternion(), bevel=0.006)
    rbox(f"{prefix}_Toe_{side}", (x, -0.155, sole_h + 0.012), (0.085, 0.04, 0.03), mat(sole[0], sole[1]), bevel=0.012)
    ring(f"{prefix}_Collar_{side}", (x, 0.012, top - 0.004), 0.058, 0.011, mat(accent[0], accent[1]), segs=20)
    rbox(f"{prefix}_Heel_{side}", (x, 0.085, sole_h + 0.04), (0.07, 0.018, 0.07), mat(accent[0], accent[1]), bevel=0.008)
    if sole_stripe:
        rbox(f"{prefix}_SoleStripe_{side}", (x, -0.035, sole_h * 0.55), ((0.118 if chunky else 0.108) + 0.004, 0.24, 0.008), mat(sole_stripe[0], sole_stripe[1]), bevel=0)


def chain_necklace(z=1.452, major=0.092):
    ring("Acc_Chain", (0, -0.012, z), major, 0.0032, mat("metal", METAL), rot=Matrix.Rotation(-0.42, 4, "X").to_quaternion(), segs=32, sides=5)


def finger_ring():
    j = FINGERS["R"]["Ring"]["joints"]
    c = j[0].lerp(j[1], 0.55)
    ring("Acc_Ring", tuple(c), 0.0098, 0.0026, mat("metal", METAL), rot=Vector((0, 0, 1)).rotation_difference(j[1] - j[0]), segs=14, sides=5)


def outfit_v1():
    red = mat("top_red", RED)
    red_dark = mat("top_red_dark", "#C9282E")
    nodes, edges = torso_nodes((0.205, 0.148), (0.218, 0.152), (0.228, 0.152), (0.19, 0.13), (0.088, 0.078), (0.088, 0.078, 0.066))
    nodes.append(((0, 0.095, 1.445), (0.125, 0.07)))  # hood bunched behind the neck
    edges.append((3, len(nodes) - 1))
    top = skin_chain("Top_Hoodie", nodes, edges, red)
    tb = bvh_of(top)
    ring("Top_Hem", (0, 0, 0.875), 0.2, 0.024, red_dark, segs=24).scale = (1.03, 0.72, 1.0)
    for s in (1, -1):
        ring(f"Top_Cuff_{s}", (WRIST.x * s, 0, 1.0), 0.06, 0.012, red_dark,
             rot=Vector((0, 0, 1)).rotation_difference(Vector((WRIST.x * s - ELBOW.x * s, 0, 1.0 - ELBOW.z))), segs=20)
    pp, pn = on_front(tb, 0, 1.02, lift=0.003)
    rbox("Top_Pocket", pp, (0.23, 0.008, 0.115), red_dark, rot=look_rot(pn), bevel=0.003)
    for s in (1, -1):
        a, _ = on_front(tb, 0.035 * s, 1.40, 0.008)
        b, _ = on_front(tb, 0.04 * s, 1.27, 0.008)
        tube_obj(f"Top_Cord_{s}", [a, (a + b) / 2, b], 0.0045, mat("cream", CREAM))
    # cargo
    ink = mat("bottom_ink", INK)
    ink2 = mat("bottom_ink_soft", "#24242B")
    legL, legR = legs("Bottom_Cargo", ink, (0.165, 0.118), (0.1, 0.105), (0.088, 0.09), (0.076, 0.078))
    for s in (1, -1):
        lb = bvh_of(legL if s > 0 else legR)
        p, n = on_side(lb, s, 0.0, 0.62, 0.012)
        rbox(f"Bottom_Pocket_{s}", p, (0.025, 0.11, 0.12), ink2, rot=look_rot(n), bevel=0.01)
        # hanging straps with a buckle
        sp, sn = on_front(lb, 0.145 * s, 0.83, 0.006)
        rbox(f"Bottom_Strap_{s}", sp + Vector((0, 0, -0.1)), (0.016, 0.006, 0.22), ink2, rot=look_rot(sn), bevel=0.002)
        rbox(f"Bottom_Buckle_{s}", sp + Vector((0, -0.006, -0.02)), (0.026, 0.008, 0.02), mat("metal", METAL), rot=look_rot(sn), bevel=0.002)
    for s in (1, -1):
        shoe("Shoes", s, ("shoe_white", "#F4F1EA"), ("cream", CREAM), ("top_red", RED), high=True)
    # crossbody bag: strap from the left shoulder to the right hip
    pts = []
    for t in (0.0, 0.25, 0.5, 0.75, 1.0):
        x = 0.13 - 0.3 * t
        z = 1.44 - 0.42 * t
        p, n = on_front(tb, x, z, 0.012)
        pts.append(p)
    tube_obj("Acc_BagStrap", pts, 0.009, ink, sides=4, flatten=0.4)
    bp, bn = on_front(tb, -0.16, 0.99, 0.04)
    rbox("Acc_Bag", bp, (0.17, 0.06, 0.12), ink, rot=look_rot(bn), bevel=0.018)
    rbox("Acc_BagZip", bp + bn * 0.032 + Vector((0, 0, 0.035)), (0.13, 0.006, 0.008), red, rot=look_rot(bn), bevel=0)
    chain_necklace(z=1.462, major=0.096)


def loft(name, sections, material, smooth=True):
    """Closed solid through cross-section rings (same point count), capped at both ends."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in sec] for sec in sections]
    n = len(rings[0])
    for i in range(len(rings) - 1):
        for j in range(n):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]))
    for ring_v, flip in ((rings[0], True), (rings[-1], False)):
        c = bm.verts.new(sum((v.co for v in ring_v), Vector()) / n)
        for j in range(n):
            tri = (ring_v[j], ring_v[(j + 1) % n], c)
            bm.faces.new(tuple(reversed(tri)) if flip else tri)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bmesh(name, bm, material, smooth)


def arc(name, center, axis, start, radius, a0, a1, r, material, n=7):
    """Fold or seam line: part of a circle of `radius` around `axis` through `center`, from the
    direction `start` (perpendicular to the axis) turned by a0..a1."""
    axis = Vector(axis).normalized()
    start = (Vector(start) - axis * Vector(start).dot(axis)).normalized()
    pts = [Vector(center) + (Quaternion(axis, a0 + (a1 - a0) * k / (n - 1)) @ start) * radius for k in range(n)]
    return tube_obj(name, pts, lambda t: r * (0.35 + 0.65 * math.sin(math.pi * t)), material, sides=4)


def sneaker(side, upper_m, sole_m, accent_m, lace_m):
    """Low sneaker: flat sole with toe spring and a rounded outline, domed upper, tongue, laces."""
    x0 = 0.115 * side
    stations = [0.1 - 0.29 * k / 13 for k in range(14)]  # heel (+y) -> toe (-y)

    def half_width(y):
        t = (0.1 - y) / 0.29  # 0 heel .. 1 toe
        w = 0.041 + 0.012 * math.sin(math.pi * min(1.0, t * 1.15)) - (0.022 * ((t - 0.86) / 0.14) ** 2 if t > 0.86 else 0)
        e = 1 - max(0.0, (0.14 - t) / 0.14) ** 2 * 0.35  # rounded heel
        return w * e

    def spring(y):
        return 0.016 * max(0.0, (-0.11 - y) / 0.08) ** 2  # toe lifts off the ground

    sole = []
    for y in stations:
        w, z0 = half_width(y), spring(y)
        sec = []
        for k in range(10):
            a = k / 10 * math.tau
            c, s_ = math.cos(a), math.sin(a)
            sec.append(Vector((x0 + w * math.copysign(abs(c) ** 0.45, c), y, z0 + 0.016 + 0.016 * math.copysign(abs(s_) ** 0.6, s_))))
        sole.append(sec)
    loft(f"Shoes_Sole_{side}", sole, sole_m)
    up = []
    for y in stations[:-1]:
        t = (0.1 - y) / 0.29
        w, z0 = half_width(y) * 0.94, spring(y) + 0.03
        h = 0.085 - 0.06 * max(0.0, (t - 0.35) / 0.65) ** 1.2  # collar height at the heel, low over the toes
        sec = []
        for k in range(9):
            a = math.pi * k / 8  # half dome from the outer to the inner side
            sec.append(Vector((x0 + w * math.cos(a), y, z0 + h * math.sin(a) ** 0.8)))
        sec.append(Vector((x0 - w, y, z0)))  # flat bottom inside the sole
        sec.append(Vector((x0 + w, y, z0)))
        up.append(sec)
    loft(f"Shoes_Upper_{side}", up, upper_m)
    # side panel (accent), heel tab, tongue and four laces over the instep
    pts = [Vector((x0 + side * (half_width(y) * 0.95 + 0.002), y, spring(y) + 0.045 + 0.012 * math.sin((0.1 - y) / 0.2 * math.pi)))
           for y in (0.05, 0.0, -0.05, -0.1)]
    tube_obj(f"Shoes_Panel_{side}", pts, 0.006, accent_m, sides=5, flatten=0.5)
    rbox(f"Shoes_Heel_{side}", (x0, 0.098, 0.09), (0.03, 0.01, 0.05), accent_m, bevel=0.004)
    rbox(f"Shoes_Tongue_{side}", (x0, -0.03, 0.118), (0.036, 0.05, 0.01), upper_m,
         rot=Matrix.Rotation(-0.55, 4, "X").to_quaternion(), bevel=0.004)
    for k in range(4):
        y = -0.045 - 0.022 * k
        z = 0.112 - 0.016 * k
        rbox(f"Shoes_Lace_{side}_{k}", (x0, y, z), (0.04, 0.005, 0.004), lace_m,
             rot=Matrix.Rotation(-0.55, 4, "X").to_quaternion(), bevel=0)


def outfit_v2():
    black = mat("top_ink", INK)
    fold = mat("top_ink_fold", "#30303A")
    cream = mat("cream", CREAM)
    yellow = mat("yellow", YELLOW)
    zs = (0.95, 1.02, 1.2, 1.36, 1.455)
    # graphic tee underneath, a little longer than the bomber
    tnodes, _ = torso_nodes((0.178, 0.12), (0.184, 0.122), (0.19, 0.124), (0.165, 0.105), (0.07, 0.066), (0.07, 0.066, 0.06),
                            cuff_z=1.13, zs=(0.9,) + zs[1:])
    tnodes[4] = ((0, 0.0, 1.425), (0.08, 0.07))
    tee = skin_chain("Top_Tee", tnodes[:5], [(0, 1), (1, 2), (2, 3), (3, 4)], cream, subdiv=1)
    teb = bvh_of(tee)
    gp, gn = on_front(teb, 0, 1.2, 0.003)
    ellipsoid("Top_TeeGraphic_Circle", gp + Vector((0.012, 0, 0.012)), (0.038, 0.003, 0.038), mat("top_red", RED), look_rot(gn), segs=(20, 8))
    for k, dz in enumerate((0.03, 0.0, -0.03)):
        rbox(f"Top_TeeGraphic_Bar_{k}", gp + gn * 0.002 + Vector((-0.004, 0, dz - 0.004)), (0.07 - 0.015 * k, 0.003, 0.011),
             mat("top_ink_line", INK), rot=look_rot(gn), bevel=0)
    # bomber at the waist, sloped shoulders, tapered sleeves, open front with a cloth thickness
    nodes, edges = torso_nodes((0.198, 0.144), (0.203, 0.147), (0.215, 0.151), (0.176, 0.126), (0.088, 0.079), (0.072, 0.065, 0.056), zs=zs)
    jacket = skin_chain("Top_Bomber", nodes, edges, black)
    jacket = open_front(jacket, lambda z: 0.035 + 0.045 * max(0.0, min(1.0, (z - 0.98) / 0.3)), 0.93, 1.43)
    jb = bvh_of(jacket)
    ring("Top_Collar", (0, 0.004, 1.44), 0.086, 0.016, cream, rot=Matrix.Rotation(-0.25, 4, "X").to_quaternion(), segs=22)
    ring("Top_CollarStripe", (0, 0.004, 1.434), 0.094, 0.0045, yellow, rot=Matrix.Rotation(-0.25, 4, "X").to_quaternion(), segs=22)
    hem = ring("Top_Hem", (0, 0, 0.955), 0.198, 0.017, cream, segs=26)
    hem.scale = (1.05, 0.76, 1.0)
    st = ring("Top_HemStripe", (0, 0, 0.955), 0.213, 0.0045, yellow, segs=26)
    st.scale = (1.05, 0.76, 1.0)
    for s in (1, -1):
        fore = Vector((WRIST.x * s - ELBOW.x * s, 0, WRIST.z - ELBOW.z))
        upper = Vector((ELBOW.x * s - SHOULDER.x * s, 0, ELBOW.z - SHOULDER.z))
        axis = Vector((0, 0, 1)).rotation_difference(fore)
        ring(f"Top_Cuff_{s}", (WRIST.x * s * 0.99, 0, 1.0), 0.052, 0.012, cream, rot=axis, segs=18)
        ring(f"Top_CuffStripe_{s}", (WRIST.x * s * 0.975, 0, 1.012), 0.056, 0.0035, yellow, rot=axis, segs=18)
        # inner-elbow folds and the cloth bunching above the cuff
        elbow = Vector((ELBOW.x * s, 0, ELBOW.z))
        inner = Vector((-s, -0.6, 0.3))
        for k, (off, a0, a1) in enumerate(((-0.035, -0.9, 0.7), (0.0, -1.1, 1.0), (0.032, -0.8, 0.6))):
            c = elbow + (upper if off < 0 else fore).normalized() * abs(off)
            arc(f"Top_Fold_Elbow_{s}_{k}", c, upper.lerp(fore, 0.5), inner, 0.068, a0, a1, 0.0022, fold)
        for k, f in enumerate((0.72, 0.82)):
            c = elbow + fore * f
            arc(f"Top_Fold_Cuff_{s}_{k}", c, fore, Vector((0, -1, 0.2)), 0.06, -1.3 + 0.4 * k, 1.1, 0.0018, fold)
        # shoulder seam (collar to the top of the shoulder) and side seam
        sh = [surface(jb, (x * s, 0.0, 2.0), (0, 0, -1))[0] + Vector((0, 0, 0.002)) for x in (0.1, 0.14, 0.18, 0.22)]
        tube_obj(f"Top_Seam_Shoulder_{s}", sh, 0.0016, fold, sides=4)
        side_pts = [on_side(jb, s, 0.02, z, 0.002)[0] for z in (0.99, 1.08, 1.17, 1.26)]
        tube_obj(f"Top_Seam_Side_{s}", side_pts, 0.0016, fold, sides=4)
    # tapered jogger: knee folds, cloth stacked over the cuff
    jog = mat("bottom_jogger", "#3A3A44")
    jog_fold = mat("bottom_jogger_fold", "#2E2E37")
    legL, legR = legs("Bottom_Jogger", jog, (0.15, 0.106), (0.093, 0.096), (0.074, 0.076), (0.054, 0.056), ankle_z=0.17)
    for s, leg in ((1, legL), (-1, legR)):
        sfx = "L" if s > 0 else "R"
        lb = bvh_of(leg)
        knee = Vector((0.11 * s, -0.005, 0.48))
        # two short diagonal folds over the knee, one behind it: cloth, not stripes
        for k, (dz, tilt, a0, a1) in enumerate(((0.03, 0.35, -0.7, 0.35), (-0.025, -0.25, -0.2, 0.75))):
            arc(f"Bottom_Fold_Knee_{k}_{sfx}", knee + Vector((0, 0, dz)), (tilt * s, 0.15, 1), (0.25 * s, -1, 0), 0.077, a0, a1, 0.0017, jog_fold, n=6)
        arc(f"Bottom_Fold_Back_0_{sfx}", knee + Vector((0, 0, -0.005)), (0.2 * s, 0, 1), (0, 1, 0.1), 0.075, -0.7, 0.6, 0.0017, jog_fold, n=6)
        seam = [on_side(lb, s, 0.0, z, 0.002)[0] for z in (0.85, 0.68, 0.5, 0.34, 0.22)]
        tube_obj(f"Bottom_Seam_{sfx}", seam, 0.0016, jog_fold, sides=4)
        cuff = ring(f"Bottom_Cuff_{s}", (0.115 * s, 0, 0.16), 0.052, 0.013, mat("bottom_jogger_dark", "#2A2A32"), segs=20)
        for k, (z, R, tilt) in enumerate(((0.195, 0.058, 0.08), (0.228, 0.061, -0.06))):
            ring(f"Bottom_CuffStack_{s}_{k}", (0.115 * s, 0.002, z), R, 0.008, jog, segs=20,
                 rot=Matrix.Rotation(tilt * s, 4, "Y").to_quaternion() @ Matrix.Rotation(tilt, 4, "X").to_quaternion())
        sneaker(s, cream, mat("shoe_sole", "#EDE6D8"), black, mat("shoe_lace", "#F7F2E8"))
        # yellow stripe around the sole
    chain_necklace(z=1.47, major=0.075)
    finger_ring()


def outfit_v3():
    hood_black = mat("top_ink", INK)
    cyan = mat("top_cyan", CYAN)
    cyan_dark = mat("top_cyan_dark", "#3E97A1")
    ink = mat("bottom_ink", INK)
    # black hoodie underneath (hood + hem visible)
    hnodes, hedges = torso_nodes((0.2, 0.142), (0.205, 0.146), (0.21, 0.145), (0.18, 0.125), (0.085, 0.075), (0.08, 0.075, 0.06))
    hnodes.append(((0, 0.1, 1.445), (0.128, 0.072)))
    hedges.append((3, len(hnodes) - 1))
    skin_chain("Top_Hoodie", hnodes, hedges, hood_black, subdiv=1)
    # technical jacket, slightly open
    nodes, edges = torso_nodes((0.222, 0.158), (0.228, 0.16), (0.238, 0.162), (0.2, 0.138), (0.095, 0.085), (0.09, 0.083, 0.07), cuff_z=1.0)
    nodes[0] = ((0, 0, 0.92), nodes[0][1])
    jacket = skin_chain("Top_TechJacket", nodes, edges, cyan)
    jb = bvh_of(jacket)
    zip_pts = [on_front(jb, 0.0, z, 0.003)[0] for z in (1.43, 1.3, 1.15, 1.0, 0.93)]
    tube_obj("Top_Zip", zip_pts, 0.005, ink, sides=4)
    for dz in (0.0, 0.022):
        ring(f"Top_StandCollar_{dz}", (0, 0.006, 1.445 + dz), 0.096, 0.02, cyan_dark, segs=22)
    hem = ring("Top_HoodieHem", (0, 0, 0.885), 0.205, 0.02, hood_black, segs=24)
    hem.scale = (1.07, 0.76, 1.0)
    for s in (1, -1):
        axis = Vector((0, 0, 1)).rotation_difference(Vector((ELBOW.x * s - SHOULDER.x * s, 0, ELBOW.z - SHOULDER.z)))
        ring(f"Top_SleeveBand_{s}", ((SHOULDER.x + ELBOW.x) / 2 * s, 0, (SHOULDER.z + ELBOW.z) / 2), 0.088, 0.01, ink, rot=axis, segs=20)
        axis2 = Vector((0, 0, 1)).rotation_difference(Vector((WRIST.x * s - ELBOW.x * s, 0, WRIST.z - ELBOW.z)))
        ring(f"Top_Cuff_{s}", (WRIST.x * s, 0, 1.0), 0.066, 0.014, ink, rot=axis2, segs=20)
    # tapered technical pants with a cyan piping
    legL, legR = legs("Bottom_Tech", ink, (0.162, 0.116), (0.096, 0.1), (0.075, 0.078), (0.06, 0.062), ankle_z=0.14)
    for s in (1, -1):
        lb = bvh_of(legL if s > 0 else legR)
        pts = [on_side(lb, s, 0.0, z, 0.003)[0] for z in (0.86, 0.7, 0.55, 0.4, 0.25, 0.16)]
        tube_obj(f"Bottom_Piping_{s}", pts, 0.0055, cyan, sides=4)
        shoe("Shoes", s, ("shoe_black", "#1C1C22"), ("shoe_white", "#F4F1EA"), ("top_cyan", CYAN), high=False)
    # headphones resting around the neck
    hp = mat("acc_headphones", "#1C1C22")
    ring("Acc_HeadphoneBand", (0, 0.03, 1.47), 0.112, 0.011, hp, rot=Matrix.Rotation(0.25, 4, "X").to_quaternion(), segs=22)
    for s in (1, -1):
        cup = ellipsoid(f"Acc_HeadphoneCup_{s}", Vector((0.1 * s, -0.035, 1.455)), (0.022, 0.04, 0.04), hp, segs=(14, 8))
        cup.rotation_euler = (0, 0, -0.5 * s)
        ellipsoid(f"Acc_HeadphoneAccent_{s}", Vector((0.123 * s, -0.045, 1.455)), (0.004, 0.026, 0.026), cyan, segs=(12, 6))
    finger_ring()


OUTFITS = {"v1": outfit_v1, "v2": outfit_v2, "v3": outfit_v3}

# ---------------------------------------------------------------------------- rig

def bone_table():
    """name -> (head, tail, parent). Armature space = Blender world (Z up, facing -Y)."""
    t = {
        "Hips": ((0, 0, 0.92), (0, 0, 1.02), None),
        "Spine": ((0, 0, 1.02), (0, 0, 1.2), "Hips"),
        "Chest": ((0, 0, 1.2), (0, 0, 1.39), "Spine"),
        "Neck": ((0, 0.01, 1.40), (0, 0.012, 1.53), "Chest"),
        "Head": ((0, 0.012, 1.53), (0, 0.012, 1.76), "Neck"),
    }
    for sfx, sx in (("L", 1), ("R", -1)):
        m = lambda v: (v[0] * sx, v[1], v[2])
        t[f"Shoulder_{sfx}"] = (m((0.03, 0, 1.38)), m((SHOULDER.x, 0, SHOULDER.z)), "Chest")
        t[f"UpperArm_{sfx}"] = (m(tuple(SHOULDER)), m(tuple(ELBOW)), f"Shoulder_{sfx}")
        t[f"LowerArm_{sfx}"] = (m(tuple(ELBOW)), m(tuple(WRIST)), f"UpperArm_{sfx}")
        t[f"Hand_{sfx}"] = (m(tuple(WRIST)), m((0.538, -0.008, 0.865)), f"LowerArm_{sfx}")
        t[f"UpperLeg_{sfx}"] = (m((0.098, 0, 0.92)), m((0.11, -0.005, 0.48)), "Hips")
        t[f"LowerLeg_{sfx}"] = (m((0.11, -0.005, 0.48)), m((0.115, 0, 0.1)), f"UpperLeg_{sfx}")
        t[f"Foot_{sfx}"] = (m((0.115, 0, 0.1)), m((0.115, -0.13, 0.03)), f"LowerLeg_{sfx}")
        for finger, bone in (("Thumb", "Thumb"), ("Index", "Index"), ("Middle", "Fingers")):
            j = FINGERS[sfx][finger]["joints"]
            for k in range(3):
                t[f"{bone}{k + 1}_{sfx}"] = (tuple(j[k]), tuple(j[k + 1]), f"Hand_{sfx}" if k == 0 else f"{bone}{k}_{sfx}")
        a = EYE_ANCHORS[sx]
        # points up: scaling its Y axis squashes the eye onto the upper lash line (blink)
        t[f"Eye_{sfx}"] = (tuple(a), (a.x, a.y, a.z + 0.03), "Head")
    for c, j in enumerate(LOCK_CHAINS):
        for k in range(3):
            t[f"Lock{c}_{k + 1}"] = (tuple(j[k]), tuple(j[k + 1]), "Head" if k == 0 else f"Lock{c}_{k}")
        end = j[3] + (j[3] - j[2]).normalized() * 0.02
        t[f"Lock{c}_4"] = (tuple(j[3]), tuple(end), f"Lock{c}_3")  # end joint: where the chain's tip is
    return t


def build_armature():
    arm_data = bpy.data.armatures.new("GattaRig")
    arm = link(bpy.data.objects.new("GattaRig", arm_data))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    table = bone_table()
    for name, (h, tl, _) in table.items():
        b = arm_data.edit_bones.new(name)
        b.head = h
        b.tail = tl
        b.roll = 0
    for name, (_, _, parent) in table.items():
        if parent:
            arm_data.edit_bones[name].parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def seg_dist(p, a, b):
    a, b = Vector(a), Vector(b)
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length


SIDE_TORSO = ["Hips", "Spine", "Chest", "Neck", "Shoulder_L", "Shoulder_R", "UpperArm_L", "UpperArm_R", "LowerArm_L", "LowerArm_R"]


def weight_rule(name):
    """('rigid', bone) | ('rigid_side', fmt) | ('heat', allowed) | ('dist', allowed)."""
    if name.startswith(("Face_EyeWhite", "Face_Iris", "Face_Pupil", "Face_Shine", "Face_Lash")):
        return ("rigid", "Eye_L" if name.endswith("_1") else "Eye_R")
    if name == "Locks":
        return ("locks", LOCK_VERTS)
    if name == "Locks_Far":
        return ("locks", LOCK_VERTS_FAR)
    if name.startswith(("Head", "Scalp", "Ear_", "Face_")):
        return ("rigid", "Head")
    if name == "Neck":
        return ("dist", ["Chest", "Neck", "Head"])
    if name.startswith("HandPalm_"):
        s = name[-1]
        return ("dist", [f"LowerArm_{s}", f"Hand_{s}"])
    if name.startswith("HandFinger_"):
        _, finger, s = name.split("_")
        return ("finger", finger, s)
    if name.startswith("Acc_Glasses"):
        return ("rigid", "Head")
    if name.startswith("Acc_Ring"):
        return ("rigid", "Fingers1_R")
    if name.startswith("Shoes_"):
        return ("dist_side", ["LowerLeg_{s}", "Foot_{s}", "Foot_{s}"])
    if name.startswith("Bottom_Cuff"):
        return ("rigid_side", "LowerLeg_{s}")
    if name.startswith(("Top_Cuff", "Top_CuffStripe")):
        return ("rigid_side", "LowerArm_{s}")
    if name.startswith(("Top_Collar", "Acc_Chain")):
        return ("dist", ["Chest", "Neck"])
    if name.startswith(("Top_Hem",)):
        return ("dist", ["Hips", "Spine"])
    if name.startswith("Top_TeeGraphic"):
        return ("rigid", "Chest")
    if name.startswith("Top_"):
        return ("garment",)
    if name.endswith("_Pelvis"):
        return ("heat", ["Hips", "UpperLeg_L", "UpperLeg_R"])
    if name.startswith("Bottom_"):
        s = "L" if name.endswith("_L") else "R"
        return ("heat", ["Hips", f"UpperLeg_{s}", f"LowerLeg_{s}"])
    return ("dist", ["Hips", "Spine", "Chest"])


def side_ok(bone, x):
    if bone.endswith("_L"):
        return x > -0.03
    if bone.endswith("_R"):
        return x < 0.03
    return True


def assign_weights(ob, arm):
    table = bone_table()
    rule = weight_rule(ob.name)
    groups = {b: ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b) for b in table}
    me = ob.data
    kind = rule[0]

    def dist_weights(p, bones, power=4.0):
        ws = []
        for b in bones:
            if not side_ok(b, p.x):
                continue
            h, t, _ = table[b]
            ws.append((b, 1.0 / (seg_dist(p, h, t) + 0.01) ** power))
        ws.sort(key=lambda kv: -kv[1])
        ws = ws[:3]
        tot = sum(w for _, w in ws) or 1
        return [(b, w / tot) for b, w in ws]

    if kind == "locks":
        # hat weights along the lock: Head at the root, then the bundle's bones 1, 2, 3 (tip)
        for v in me.vertices:
            c, t = rule[1][v.index]
            x = t * 3
            nodes = ["Head"] + [f"Lock{c}_{k}" for k in (1, 2, 3)]
            for i, bn in enumerate(nodes):
                wt = max(0.0, 1 - abs(x - i))
                if wt > 1e-4:
                    groups[bn].add([v.index], wt, "REPLACE")
        return
    if kind == "finger":
        finger, s = rule[1], rule[2]
        j = FINGERS[s][finger]["joints"]
        bone = FINGER_BONES[finger]
        chain = [f"Hand_{s}"] + [f"{bone}{k}_{s}" for k in (1, 2, 3)]
        for v in me.vertices:
            p = v.co
            k = min(range(3), key=lambda i: seg_dist(p, j[i], j[i + 1]))
            a, b = j[k], j[k + 1]
            t = max(0.0, min(1.0, (p - a).dot(b - a) / (b - a).length_squared))
            ws = {chain[k + 1]: 1.0}
            if t < 0.25:  # blend across the joint at the start of the segment
                f = 0.5 + 2 * t
                ws = {chain[k + 1]: f, chain[k]: 1 - f}
            elif t > 0.75 and k < 2:
                f = 0.5 + 2 * (1 - t)
                ws = {chain[k + 1]: f, chain[k + 2]: 1 - f}
            for bn, wt in ws.items():
                groups[bn].add([v.index], wt, "REPLACE")
        return
    if kind == "heat":
        allowed = set(rule[1])
        for v in me.vertices:
            p = v.co
            ws = [(ob.vertex_groups[g.group].name, g.weight) for g in v.groups]
            ws = [(b, w) for b, w in ws if b in allowed and side_ok(b, p.x) and w > 0.01]
            for g in list(v.groups):
                ob.vertex_groups[g.group].remove([v.index])
            if not ws:
                ws = dist_weights(p, [b for b in allowed])
            tot = sum(w for _, w in ws) or 1
            for b, w in ws:
                groups[b].add([v.index], w / tot, "REPLACE")
        return
    for v in me.vertices:
        p = v.co
        s = "L" if p.x >= 0 else "R"
        if kind == "rigid":
            groups[rule[1]].add([v.index], 1.0, "REPLACE")
        elif kind == "rigid_side":
            groups[rule[1].format(s=s)].add([v.index], 1.0, "REPLACE")
        elif kind == "dist":
            for b, w in dist_weights(p, rule[1]):
                groups[b].add([v.index], w, "REPLACE")
        elif kind == "garment":
            # Heat weights left the sleeve underside on the chest (webbing once the arms drop):
            # past the shoulder only the arm chain may pull, inside it the torso blends in.
            # Inside |x| < 0.17 only the torso pulls, so stacked layers (tee under bomber) move as one.
            ax = abs(p.x)
            bones = ["Hips", "Spine", "Chest"] if ax < SHOULDER.x + 0.03 else []
            if ax > 0.17 and not ob.name.startswith("Top_Tee"):
                bones += [f"Shoulder_{s}", f"UpperArm_{s}", f"LowerArm_{s}"]
            if ax < 0.12 and p.z > 1.36:
                bones += ["Neck"]
            for b, w in dist_weights(p, bones, power=6.0):
                groups[b].add([v.index], w, "REPLACE")
        elif kind == "dist_side":
            for b, w in dist_weights(p, [x.format(s=s) for x in rule[1]], power=6.0):
                groups[b].add([v.index], w, "REPLACE")


# An inner garment copies the weights of the closest vertex of the layer over it, so both
# deform identically and the inner one cannot poke through when the torso twists.
INNER_LAYERS = {"Top_Tee": "Top_Bomber", "Top_Hoodie": "Top_TechJacket"}


def copy_nearest_weights(inner, outer):
    from mathutils.kdtree import KDTree
    kd = KDTree(len(outer.data.vertices))
    for v in outer.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    names = {g.index: g.name for g in outer.vertex_groups}
    for g in list(inner.vertex_groups):
        inner.vertex_groups.remove(g)
    groups = {}
    for v in inner.data.vertices:
        _, idx, _ = kd.find(v.co)
        for g in outer.data.vertices[idx].groups:
            name = names[g.group]
            grp = groups.get(name) or groups.setdefault(name, inner.vertex_groups.new(name=name))
            grp.add([v.index], g.weight, "REPLACE")


def rig_character():
    """Bake modifiers, build the armature, skin everything, join into one skinned mesh."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    baked = [bake(o) if o.modifiers else o for o in meshes]
    for o in baked:  # apply object transforms (scaled hem rings)
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix()
    arm = build_armature()
    heat = [o for o in baked if weight_rule(o.name)[0] == "heat"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in heat:
        o.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    for o in baked:
        if o not in heat:
            o.parent = arm
            mod = o.modifiers.new("Armature", "ARMATURE")
            mod.object = arm
        assign_weights(o, arm)
    by_name = {o.name: o for o in baked}
    for inner, outer in INNER_LAYERS.items():
        if inner in by_name and outer in by_name:
            copy_nearest_weights(by_name[inner], by_name[outer])
    bpy.ops.object.select_all(action="DESELECT")
    for o in baked:
        o.select_set(True)
    body = next(o for o in baked if o.name == "Head")
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = "Gatta"
    body.data.name = "Gatta"
    return arm, body


# ---------------------------------------------------------------------------- animation

FPS = 60  # scene rate: the glTF export samples every clip at this rate
# name -> (duration s, loops). One-shot clips are authored over u = time / duration in [0, 1].
CLIPS = {
    "Idle": (3.0, True), "Walk": (0.76, True), "Run": (0.64, True),
    "BasketballIdle": (2.0, True), "Dribble": (0.6, True), "AimShot": (1.2, True),
    "Shoot": (1.0, False), "Celebrate": (1.6, False),
}
BASKET_CLIPS = ("BasketballIdle", "Dribble", "AimShot", "Shoot", "Celebrate")
# Shoot: the ball leaves the right hand at this clip time (s). A whole frame (12 @ 30 fps), so it is a key.
SHOOT_RELEASE = 0.4
# Dribble: the hand lets the ball go at this fraction of the cycle, the ball meets the floor at DRIBBLE_FLOOR.
DRIBBLE_LET_GO = 0.2
DRIBBLE_FLOOR = 0.55


# ---------------------------------------------------------------------------- basketball clips
# Arms are posed with a two-bone IK on top of the torso pose, so the hands reach exact points
# (ball above the forehead, arm extended at the release) and the ball sockets can be exported.

_TABLE = {}


def _rest(name, i=0):
    if not _TABLE:
        _TABLE.update(bone_table())
    return Vector(_TABLE[name][i])


def _parent(name):
    if not _TABLE:
        _TABLE.update(bone_table())
    return _TABLE[name][2]


def _quat(e):
    if e is None:
        return Quaternion()
    if isinstance(e, Quaternion):
        return e.copy()
    return Euler(e, "YXZ").to_quaternion()


def fk(pose, bone):
    """Posed head position and cumulative rotation (armature axes) of `bone` for a pose dict."""
    chain = []
    b = bone
    while b:
        chain.append(b)
        b = _parent(b)
    chain.reverse()
    q = Quaternion()
    pos = None
    prev = None
    for name in chain:
        head = _rest(name)
        pos = head + pose.get("Hips_loc", Vector()) if pos is None else pos + q @ (head - prev)
        q = q @ _quat(pose.get(name))
        prev = head
    return pos, q


def _frame(fore, palm):
    """Rotation whose X axis is `fore` and Y axis is `palm` made orthogonal to it."""
    x = fore.normalized()
    y = (palm - x * palm.dot(x)).normalized()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed().to_quaternion()


def arm_ik(pose, sfx, wrist, pole, palm, flick=0.0):
    """Places the wrist of arm `sfx` at `wrist` (armature space), elbow towards `pole`, palm facing `palm`.
    The forearm/hand twist comes from the palm direction, so a ball held in the hand keeps a stable
    offset from one pose to the next. flick bends the hand at the wrist (+ towards the palm, - cocked back)."""
    sx = 1 if sfx == "L" else -1
    s_pos, qs = fk(pose, f"Shoulder_{sfx}")
    s0, e0 = _rest(f"UpperArm_{sfx}"), _rest(f"UpperArm_{sfx}", 1)
    w0 = _rest(f"LowerArm_{sfx}", 1)
    shoulder = s_pos + qs @ (s0 - _rest(f"Shoulder_{sfx}"))
    a, b = (e0 - s0).length, (w0 - e0).length
    d = Vector(wrist) - shoulder
    reach = min(d.length, (a + b) * 0.999)
    dn = d.normalized()
    ang = math.acos(max(-1.0, min(1.0, (a * a + reach * reach - b * b) / (2 * a * reach))))
    pv = Vector(pole)
    perp = (pv - dn * pv.dot(dn)).normalized()
    elbow = shoulder + (dn * math.cos(ang) + perp * math.sin(ang)) * a
    wr = shoulder + dn * reach
    qu = (qs @ (e0 - s0)).rotation_difference(elbow - shoulder) @ qs
    fore = (wr - elbow).normalized()
    rest_palm = Vector((-sx, 0, 0))  # the mitt's palm faces the body in the rest pose (thumb forward)
    ql = _frame(fore, Vector(palm)) @ _frame(w0 - e0, rest_palm).inverted()
    pose[f"UpperArm_{sfx}"] = qs.inverted() @ qu
    pose[f"LowerArm_{sfx}"] = qu.inverted() @ ql
    lat = fore.cross(ql @ rest_palm).normalized()
    qh = Quaternion(lat, flick) @ ql
    pose[f"Hand_{sfx}"] = ql.inverted() @ qh


def _ease(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def track(u, keys):
    """Piecewise smoothstep through (u, value) keys; values are floats or 3-tuples."""
    vec = not isinstance(keys[0][1], (int, float))
    conv = (lambda v: Vector(v)) if vec else (lambda v: v)
    if u <= keys[0][0]:
        return conv(keys[0][1])
    for (u0, v0), (u1, v1) in zip(keys, keys[1:]):
        if u <= u1:
            k = _ease((u - u0) / (u1 - u0))
            return conv(v0).lerp(conv(v1), k) if vec else v0 + (v1 - v0) * k
    return conv(keys[-1][1])


# Leg abduction already in the rest pose (rad) beyond this rig's, so `spread` keeps meaning the same
# stance on another base; and the least knee bend of any stance (soft knees, never locked).
REST_SPREAD = 0.0
MIN_CROUCH = 0.0


def stance(r, crouch, spread=0.12, lift=0.0, toe=0.0):
    """Knees bent by `crouch` (rad) with the feet kept flat and planted; lift raises the body (jump/heels)."""
    crouch = max(crouch, MIN_CROUCH)
    for sfx, sx in (("L", 1), ("R", -1)):
        r[f"UpperLeg_{sfx}"] = [-crouch, -(spread - REST_SPREAD) * sx, 0]
        r[f"LowerLeg_{sfx}"] = [crouch * 1.9, 0, 0]
        r[f"Foot_{sfx}"] = [-crouch * 0.9 + toe, 0, 0]
    r["Hips_loc"] = Vector()
    ankle, _ = fk(r, "Foot_L")
    rest = _rest("Foot_L")
    r["Hips_loc"] = Vector((0, rest.y - ankle.y, rest.z - ankle.z + lift))  # ankles back on their rest spot
    return ankle.z - rest.z - lift


def contrapposto(r, tilt, yaw=0.0, twist=0.0):
    """Weight on one leg: the pelvis rolls by `tilt` (legs counter-rolled so the feet stay put), the
    shoulders roll back the other way and the head stays level. yaw turns the pelvis (+ = right side
    forward), twist turns the shoulders further than the pelvis (spine counter-rotation)."""
    r["Hips"] = [0, tilt, yaw]
    for sfx in ("L", "R"):
        x, y, z = r.get(f"UpperLeg_{sfx}", [0, 0, 0])
        r[f"UpperLeg_{sfx}"] = [x, y - tilt, z - yaw]
    cx, cy, cz = r.get("Chest", [0, 0, 0])
    r["Chest"] = [cx, cy - tilt * 1.6, cz + twist]
    hx, hy, hz = r.get("Head", [0, 0, 0])
    r["Head"] = [hx, hy + tilt * 0.5, hz - (yaw + twist) * 0.5]
    # feet back on their spot: the pelvis moves so the ankles' midpoint stays where stance() put it
    if "Hips_loc" in r:
        mid = (fk(r, "Foot_L")[0] + fk(r, "Foot_R")[0]) / 2
        rest = (_rest("Foot_L") + _rest("Foot_R")) / 2
        r["Hips_loc"] = r["Hips_loc"] + Vector((rest.x - mid.x, rest.y - mid.y, 0))


# The ball rests on the right palm: BALL_ALONG along the hand from the wrist, BALL_OUT off the palm.
BALL_ALONG, BALL_OUT = 0.06, 0.145
# Set point: right forearm upright in front of the face, wrist cocked so the palm (and ball) face up; the
# ball sits above the right eye, so the eyes see the rim under it. It is set a little high and to the
# shooting side so that the guide arm rises beside the face: the face stays visible during AimShot.
AIM_WRIST_R = Vector((-0.20, -0.31, 1.676))
SHOOT_EXT = Vector((-0.17, -0.22, 1.93))  # right wrist at the release, arm extended up toward the rim
AIM_FLICK = -1.35
AIM_CROUCH = 0.26
POLE_R_SHOT = (-0.2, -1.0, -0.5)
# A right-handed shooter's stance: pelvis turned so the right side leads, shoulders a bit more.
SHOT_YAW, SHOT_TWIST = 0.1, 0.06
POLE_L_SHOT = (1.0, 0.4, -0.5)  # guide elbow out and a little back, its forearm clear of the face
PALM_R_SHOT = (0, -1, 0)  # palm towards the hoop; the cocked wrist turns it up under the ball
PALM_L_SHOT = (-1, 0, 0)  # guide hand on the side of the ball
# Left wrist relative to the ball centre: the guide hand on the side of the ball, at its height, so the
# guide forearm rises beside the face instead of across it (the face stays visible from the front).
GUIDE = Vector((0.125, 0.03, 0.0))
# Dribble: right wrist at the top of the bounce, palm down on the ball.
DRIB_WRIST = Vector((-0.31, -0.29, 1.05))  # forearm level, elbow down: the palm faces the floor
DRIB_PALM = (0, 0, -1)


def ball_of(pose):
    """Centre of the ball held in the right hand (armature space): the socket the runtime uses too."""
    w, q = fk(pose, "Hand_R")
    hand = (q @ (_rest("Hand_R", 1) - _rest("Hand_R"))).normalized()
    palm = q @ Vector((1, 0, 0))
    palm = (palm - hand * palm.dot(hand)).normalized()
    return w + hand * BALL_ALONG + palm * BALL_OUT


def basket_pose(clip):
    def f(ph):
        u = ph / math.tau
        r = {}
        if clip == "BasketballIdle":
            b = math.sin(ph)
            breath = math.sin(2 * ph)
            dz = stance(r, 0.3 + 0.025 * breath)
            r["Spine"] = [0.11, 0, 0]
            r["Chest"] = [0.06 + 0.015 * breath, 0, 0]
            r["Head"] = [-0.15, 0, 0.06 * math.sin(ph + 0.6)]  # glances around, a beat behind the hips
            contrapposto(r, 0.045 * b, yaw=0.06 + 0.03 * b, twist=-0.02 * b)
            for sfx, sx in (("L", 1), ("R", -1)):
                arm_ik(r, sfx, (0.25 * sx, -0.22, 1.0 - dz + 0.012 * b), (sx, 0.8, -0.4), (-sx, -0.3, 0), flick=0.15)
        elif clip == "Dribble":
            push = math.sin(math.pi * min(u / 0.4, 1.0))  # hand pushes down then comes back up
            dz = stance(r, 0.44 + 0.04 * push)
            r["Spine"] = [0.16, 0, 0]
            r["Chest"] = [0.1 + 0.03 * push, 0, 0.04]
            r["Head"] = [-0.24 - 0.02 * push, 0, 0]
            # the right shoulder follows the hand down (follow-through), the pelvis turns the ball side back
            contrapposto(r, -0.03 * push, yaw=-0.12, twist=-0.04 - 0.05 * push)
            arm_ik(r, "R", DRIB_WRIST + Vector((0, -0.03 * push, -0.15 * push)), (-0.5, 0.5, -1.0), DRIB_PALM, flick=-0.15 + 0.3 * push)
            arm_ik(r, "L", (0.36, -0.33, 1.2 - dz), (1.0, 0.3, -0.6), (0.3, -1, 0))
        elif clip == "AimShot":
            b = math.sin(ph)
            stance(r, AIM_CROUCH + 0.02 * b)
            r["Spine"] = [0.04, 0, 0]
            r["Head"] = [-0.06, 0, 0]
            contrapposto(r, 0.012 * b, yaw=SHOT_YAW, twist=SHOT_TWIST)
            # the hands keep the ball fixed in world space while the knees breathe (set point)
            lift = Vector((0, 0, 0.004 * b))
            arm_ik(r, "R", AIM_WRIST_R + lift, POLE_R_SHOT, PALM_R_SHOT, flick=AIM_FLICK)
            arm_ik(r, "L", ball_of(r) + GUIDE, POLE_L_SHOT, PALM_L_SHOT, flick=-0.1)
        elif clip == "Shoot":
            rel = SHOOT_RELEASE / CLIPS["Shoot"][0]
            crouch = track(u, [(0, AIM_CROUCH), (0.2, 0.48), (rel, 0.0), (0.7, 0.04), (1, 0.14)])
            toe = track(u, [(0, 0), (0.3, 0), (rel, 0.07), (0.65, 0.06), (0.9, 0)])
            stance(r, crouch, lift=toe, toe=toe * 6.5)
            r["Spine"] = [track(u, [(0, 0.04), (0.2, 0.13), (rel, -0.04), (1, 0.03)]), 0, 0]
            # the chest lags the legs on the way up (overlap) and leans through after the release
            r["Chest"] = [track(u, [(0, 0.0), (0.26, 0.08), (rel + 0.06, -0.06), (0.75, 0.03), (1, 0.02)]), 0, 0]
            # eyes stay on the rim; the head lifts a touch after the release, then settles (follow-through)
            r["Head"] = [track(u, [(0, -0.06), (0.2, -0.13), (rel, -0.12), (rel + 0.12, -0.17), (0.8, -0.09), (1, -0.08)]), 0, 0]
            contrapposto(r, 0.0, yaw=track(u, [(0, SHOT_YAW), (rel, SHOT_YAW * 0.4), (1, SHOT_YAW * 0.7)]),
                         twist=track(u, [(0, SHOT_TWIST), (0.25, SHOT_TWIST * 0.6), (rel + 0.05, SHOT_TWIST * 1.8), (1, SHOT_TWIST)]))
            ext = SHOOT_EXT
            wr = track(u, [(0, AIM_WRIST_R), (0.2, AIM_WRIST_R + Vector((0, 0.01, -0.13))), (rel, ext),
                           (0.75, ext + Vector((0, 0, -0.03))), (1, ext + Vector((0, 0.06, -0.2)))])
            flick = track(u, [(0, AIM_FLICK), (0.3, -1.25), (rel, -0.75), (0.52, 0.75), (1, 0.6)])
            arm_ik(r, "R", wr, POLE_R_SHOT, PALM_R_SHOT, flick=flick)
            # guide hand rides the ball until just before the release, then comes off to the side
            on_ball = ball_of(r) + GUIDE
            off = Vector((0.37, -0.3, 1.66))
            k = _ease((u - 0.3) / 0.16)
            wl = on_ball.lerp(off, k) if u < 0.46 else track(u, [(0.46, off), (1, (0.32, -0.24, 1.4))])
            arm_ik(r, "L", wl, POLE_L_SHOT, PALM_L_SHOT, flick=-0.1)
        elif clip == "Celebrate":
            crouch = track(u, [(0, 0.14), (0.12, 0.4), (0.24, 0.0), (0.42, 0.0), (0.52, 0.34), (0.7, 0.14), (1, 0.12)])
            jump = track(u, [(0, 0), (0.16, 0), (0.31, 0.17), (0.44, 0.0)])
            dz = stance(r, crouch, lift=jump)
            r["Chest"] = [track(u, [(0, 0.03), (0.3, -0.14), (0.6, 0.06), (1, 0.03)]), 0, 0]
            r["Head"] = [track(u, [(0, -0.12), (0.3, -0.3), (0.6, -0.02), (1, -0.1)]), 0, 0]
            r["Spine"] = [0.05, 0, track(u, [(0, 0), (0.6, 0.1), (1, 0.04)])]
            contrapposto(r, track(u, [(0, 0), (0.5, 0.0), (0.62, 0.04), (0.88, -0.03), (1, 0.01)]),
                         yaw=track(u, [(0, 0), (0.3, 0.06), (0.62, -0.1), (0.88, 0.05), (1, -0.02)]),
                         twist=track(u, [(0, 0), (0.36, 0.05), (0.68, -0.08), (0.94, 0.04), (1, 0)]))
            up = Vector((-0.31, -0.07, 2.02))
            chest = Vector((-0.3, -0.27, 1.38))
            wr = track(u, [(0, (-0.25, -0.22, 1.0)), (0.18, (-0.36, -0.14, 1.55)), (0.31, up), (0.5, up + Vector((0, 0, -0.06))),
                           (0.62, chest), (0.75, up + Vector((0, 0, -0.04))), (0.88, chest), (1, chest + Vector((0, 0, -0.08)))])
            body = Vector((0, 0, jump - dz))
            arm_ik(r, "R", Vector(wr) + body * 0.6, (-1.0, 0.25, -0.25), (0, -1, 0), flick=0.25)
            wl = track(u, [(0, (0.25, -0.22, 1.0)), (0.3, (0.33, -0.2, 1.22)), (1, (0.3, -0.2, 1.12))])
            arm_ik(r, "L", Vector(wl) + body, (1.0, 0.5, -0.5), (-1, 0, 0), flick=0.2)
        return r
    return f


def basket_sockets(out_path):
    """Exports clip timings and the ball anchors the runtime attaches to Hand_R (glTF axes: x, z, -y)."""
    gl = lambda v: [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]
    aim = ball_of(basket_pose("AimShot")(0.0))
    release = ball_of(basket_pose("Shoot")(SHOOT_RELEASE / CLIPS["Shoot"][0] * math.tau))
    top = ball_of(basket_pose("Dribble")(0.0))
    data = {
        "fps": FPS,
        "clips": {name: {"duration": dur, "loop": loop} for name, (dur, loop) in CLIPS.items()},
        "shootRelease": SHOOT_RELEASE,
        "dribble": {"letGo": DRIBBLE_LET_GO, "floor": DRIBBLE_FLOOR, "ballAtTop": gl(top)},
        "aimBall": gl(aim),
        "releaseBall": gl(release),
        "locomotion": LOCOMOTION,
        "mocap": {clip: info["source"] for clip, (_, info) in MOCAP.items()},
    }
    with open(out_path, "w") as fh:
        json.dump(data, fh, indent=2)
        fh.write("\n")
    print("CLIPS_JSON " + json.dumps(data))


def pose_fn(clip):
    """Returns f(phase) -> {bone: (euler_xyz in armature axes), 'Hips_loc': Vector}.
    Signs (character faces -Y): leg/arm forward = -X rotation, knee bend = +X,
    elbow bend = -X, torso lean forward = +X. Arms are lowered from the A-pose about Y."""
    def base():
        return {
            "UpperArm_L": [0, 0.5, 0], "UpperArm_R": [0, -0.5, 0],
            "LowerArm_L": [-0.18, 0, 0], "LowerArm_R": [-0.18, 0, 0],
        }

    if clip in BASKET_CLIPS:
        return basket_pose(clip)

    if clip == "Idle":
        def f(ph):
            r = base()
            b = math.sin(ph)
            r["Chest"] = [0.02 * b, 0, 0]
            r["Spine"] = [0, 0.012 * math.sin(ph * 0.5 + 1), 0]
            r["Head"] = [-0.02 * b, 0, 0.04 * math.sin(ph * 0.5)]
            r["UpperArm_L"][1] += 0.025 * b
            r["UpperArm_R"][1] -= 0.025 * b
            r["Hips_loc"] = Vector((0.006 * math.sin(ph * 0.5), 0, -0.004 + 0.003 * b))
            for sfx, sx in (("L", 1), ("R", -1)):
                r[f"UpperLeg_{sfx}"] = [0, 0, 0]
                r[f"LowerLeg_{sfx}"] = [0.03, 0, 0]
            return r
        return f

    run = clip == "Run"
    thigh = 0.78 if run else 0.58
    knee_amp = 1.35 if run else 0.75
    arm_amp = 0.75 if run else 0.38
    lean = 0.2 if run else 0.05
    bob = 0.045 if run else 0.025

    def f(ph):
        r = base()
        for sfx, sx, off in (("L", 1, 0.0), ("R", -1, math.pi)):
            q = ph + off
            a = -thigh * math.sin(q)  # negative = forward
            swing = max(0.0, math.cos(q))  # leg travelling forward
            knee = (0.1 if not run else 0.25) + knee_amp * swing ** 1.4
            r[f"UpperLeg_{sfx}"] = [a - (0.15 if run else 0.0) * swing, 0, 0]
            r[f"LowerLeg_{sfx}"] = [knee, 0, 0]
            r[f"Foot_{sfx}"] = [-(a + knee) * 0.55 + 0.25 * max(0.0, -math.cos(q)) * (1 if run else 0.6), 0, 0]
            # opposite arm
            r[f"UpperArm_{sfx}"][0] += arm_amp * math.sin(q)
            r[f"LowerArm_{sfx}"][0] += -(1.1 if run else 0.2) - 0.25 * max(0.0, -math.sin(q))
        r["Hips"] = [0, 0.04 * math.sin(ph), 0.09 * math.sin(ph)]
        r["Spine"] = [lean * 0.5, 0, -0.07 * math.sin(ph)]
        r["Chest"] = [lean * 0.5, 0, -0.06 * math.sin(ph)]
        r["Head"] = [-lean * 0.6, 0, 0.05 * math.sin(ph)]
        r["Hips_loc"] = Vector((0, 0, -bob * 0.6 + bob * math.cos(2 * ph)))
        return r
    return f


HERE = os.path.dirname(os.path.abspath(__file__))
MOCAP = {}  # clip -> (poses, info) once retargeted
LOCOMOTION = {}  # clip -> natural ground speed (m/s) of the in-place loop


def load_mocap(mocap_dir):
    """Retargets the clips listed in mocap_clips.json (CMU ASF/AMC) onto our rig."""
    if HERE not in sys.path:
        sys.path.insert(0, HERE)
    import mocap
    import retarget
    with open(os.path.join(HERE, "mocap_clips.json")) as fh:
        specs = json.load(fh)["clips"]
    missing = [s for s in specs.values() if not os.path.exists(os.path.join(mocap_dir, s["trial"] + ".amc"))]
    if missing:
        print("MOCAP_MISSING " + json.dumps([s["trial"] for s in missing]) + " -> procedural clips kept")
        return
    rig = retarget.Rig({n: (tuple(h), tuple(t), p) for n, (h, t, p) in bone_table().items()})
    for clip, spec in specs.items():
        sk = mocap.parse_asf(os.path.join(mocap_dir, spec["subject"] + ".asf"))
        raw = mocap.parse_amc(os.path.join(mocap_dir, spec["trial"] + ".amc"))
        frames = [mocap.to_blender(mocap.fk(sk, f)) for f in raw]
        spread = math.radians(spec.get("armSpread", 0.0))
        feet = spec.get("footSpread", 0.0)
        if spec["mode"] == "cycle":
            poses, info = retarget.build_cycle(sk, frames, rig, spec.get("fps", FPS), spec.get("cycle"), spread, feet)
        else:
            a, b = spec["range"]
            poses, info = retarget.build_still(sk, frames, rig, a, b, spec.get("fps", FPS), spread, feet)
        info["source"] = spec["trial"]
        info["fps"] = spec.get("fps", FPS)
        MOCAP[clip] = (poses, info)
        CLIPS[clip] = (info["duration"], CLIPS[clip][1] if clip in CLIPS else spec.get("loop", True))
        if spec["mode"] == "cycle":
            LOCOMOTION[clip] = {"speed": round(info["speed"], 3), "passing": info["passing"]}
        print("MOCAP_CLIP " + clip + " " + json.dumps({k: (round(v, 3) if isinstance(v, float) else v) for k, v in info.items()}))


def mocap_pose(clip, i):
    poses, _ = MOCAP[clip]
    p = poses[i]
    rot = {b: Matrix([list(r) for r in m]).to_quaternion() for b, m in p["rot"].items()}
    rot["Hips_loc"] = Vector(tuple(p["Hips_loc"]))
    return rot


# Finger curls per joint (rad): (index), (middle/ring/little), (thumb). Hands are never flat mittens.
HAND_STYLES = {
    "relaxed": ((0.28, 0.32, 0.2), (0.4, 0.45, 0.28), (0.12, 0.18, 0.12)),
    "loose": ((0.65, 0.85, 0.5), (0.8, 0.95, 0.55), (0.3, 0.4, 0.3)),
    "ball": ((0.14, 0.16, 0.1), (0.2, 0.22, 0.14), (0.0, 0.08, 0.05)),
    "flick": ((0.32, 0.12, 0.06), (0.45, 0.2, 0.1), (0.1, 0.12, 0.08)),
    "fist": ((1.35, 1.5, 0.9), (1.45, 1.55, 0.95), (0.45, 0.65, 0.55)),
}


def _ramp(x):
    return max(0.0, min(1.0, x))


def hand_style(clip, u, side):
    """(shape a, shape b, blend) of a hand for a clip at normalized time u."""
    if clip == "Run":
        return "loose", "loose", 0.0
    if clip in ("BasketballIdle", "AimShot"):
        return "ball", "ball", 0.0
    if clip == "Dribble":
        return ("ball", "ball", 0.0) if side == "R" else ("relaxed", "relaxed", 0.0)
    if clip == "Shoot":
        rel = SHOOT_RELEASE / CLIPS["Shoot"][0]
        if side == "R":
            return "ball", "flick", _ramp((u - rel + 0.04) / 0.1)
        return "ball", "relaxed", _ramp((u - 0.3) / 0.2)
    if clip == "Celebrate" and side == "R":
        return "relaxed", "fist", _ramp((u - 0.1) / 0.12) * (1 - _ramp((u - 0.85) / 0.15))
    return "relaxed", "relaxed", 0.0


def finger_pose(clip, u):
    out = {}
    for s in ("L", "R"):
        a, b, k = hand_style(clip, u, s)
        A, B = HAND_STYLES[a], HAND_STYLES[b]
        for row, finger, bone in ((0, "Index", "Index"), (1, "Middle", "Fingers"), (2, "Thumb", "Thumb")):
            axis = FINGERS[s][finger]["curl"]
            for j in range(3):
                out[f"{bone}{j + 1}_{s}"] = Quaternion(axis, A[row][j] + (B[row][j] - A[row][j]) * k)
    return out


def make_actions(arm):
    from mathutils import Euler
    scene = bpy.context.scene
    scene.render.fps = FPS  # glTF times = frame / scene fps
    scene.render.fps_base = 1.0
    pb = arm.pose.bones
    rest = {b.name: b.matrix_local.to_quaternion() for b in arm.data.bones}
    rest3 = {b.name: b.matrix_local.to_3x3() for b in arm.data.bones}
    for b in pb:
        b.rotation_mode = "QUATERNION"
    arm.animation_data_create()
    actions = []
    for clip, (dur, _loop) in CLIPS.items():
        act = bpy.data.actions.new(clip)
        arm.animation_data.action = act
        f = pose_fn(clip)
        frames = round(dur * FPS)
        # procedural clips: a key every 1/30 s (basketball) or 1/15 s (old gaits); mocap: one key per sample
        step = FPS // MOCAP[clip][1]["fps"] if clip in MOCAP else (2 if clip in BASKET_CLIPS else 4)
        prev = {}
        for fr in list(range(0, frames, step)) + [frames]:
            ph = (fr / frames) * math.tau
            pose = mocap_pose(clip, fr // step) if clip in MOCAP else f(ph)
            pose = {**pose, **finger_pose(clip, fr / frames)}
            for b in pb:
                # YXZ eulers: lower the arm from the A-pose first (Y), then swing it in the sagittal plane (X).
                # IK-posed bones come as quaternions already (armature axes).
                q = _quat(pose.get(b.name))
                rr = rest[b.name]
                lq = rr.inverted() @ q @ rr
                if b.name in prev and prev[b.name].dot(lq) < 0:
                    lq.negate()  # keep the sign continuous so keys interpolate the short way
                prev[b.name] = lq
                b.rotation_quaternion = lq
                b.keyframe_insert("rotation_quaternion", frame=fr)
            hl = pose.get("Hips_loc", Vector((0, 0, 0)))
            pb["Hips"].location = rest3["Hips"].inverted() @ hl
            pb["Hips"].keyframe_insert("location", frame=fr)
        act.use_fake_user = True
        actions.append(act)
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, 0, act)
        arm.animation_data.action = None
    for b in pb:
        b.rotation_quaternion = (1, 0, 0, 0)
        b.location = (0, 0, 0)
    return actions


# ---------------------------------------------------------------------------- build / export

def tri_counts():
    dg = bpy.context.evaluated_depsgraph_get()
    counts = {}
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        me = ob.evaluated_get(dg).to_mesh()
        counts[ob.name] = sum(len(p.vertices) - 2 for p in me.polygons)
        ob.evaluated_get(dg).to_mesh_clear()
    return counts


def build_variant(key, out_dir, save_blend=False, rig=False, clips_json=None, mocap_dir=None):
    reset_scene()
    head_bvh = build_head()
    build_face(head_bvh)
    build_glasses(head_bvh)
    build_neck_hands()
    build_scalp()
    lock_stats = build_locks(head_bvh)
    OUTFITS[key]()
    counts = tri_counts()
    if rig:
        arm, body = rig_character()
        if mocap_dir:
            load_mocap(mocap_dir)
        make_actions(arm)
        if clips_json:
            basket_sockets(clips_json)
    # near view: everything but the far LOD meshes (only one of Locks / Locks_Far is drawn at a time)
    total = sum(v for k, v in counts.items() if not k.endswith("_Far"))
    locks = counts.get("Locks", 0)
    far_locks = counts.get("Locks_Far", 0)
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f"gatta-{key}{'-rigged' if rig else ''}.glb")
    opts = dict(filepath=path, export_format="GLB", export_apply=True, export_yup=True)
    if rig:
        opts.update(export_attributes=True, export_skins=True, export_animations=True,
                    export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_def_bones=False)
    bpy.ops.export_scene.gltf(**opts)
    if save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, f"gatta-{key}.blend"))
    report = {"variant": key, "glb": path, "bytes": os.path.getsize(path), "triangles": total, "far_lock_triangles": far_locks,
              "lock_triangles": locks, "objects": len(counts), **lock_stats,
              "top": sorted(counts.items(), key=lambda kv: -kv[1])[:10]}
    print("AVATAR_REPORT " + json.dumps(report))
    return report


def main():
    args = parse_args()
    keys = ["v1", "v2", "v3"] if args.variant == "all" else [args.variant]
    reports = [build_variant(k, args.out_dir, args.save_blend, args.rig, args.clips_json, args.mocap) for k in keys]
    bad = [r for r in reports if r["triangles"] > 30000 or r["lock_triangles"] > 9000 or r["bytes"] > 4 * 1024 * 1024]
    if bad:
        print("AVATAR_BUDGET_FAIL " + json.dumps(bad))
        sys.exit(1)


if __name__ == "__main__":
    main()
