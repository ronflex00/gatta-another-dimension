"""
Phase 6, avatar base comparison: dresses a professionally modelled human base in our look and rigs it
with OUR runtime contract (bone names, lock chains, eye bones, clip names), so a candidate goes through
the same preview and in-game tooling as the current avatar. Comparison only: nothing here is shipped.

    # MPFB2 (MakeHuman): needs the extension + MakeHuman system assets in a Blender user profile
    BLENDER_USER_RESOURCES=<profile> blender -b -P tools/blender/base_compare.py -- --base mpfb --out-dir DIR
    # Quaternius Universal Base Characters (Standard, CC0): the Superhero_Male glTF
    blender -b --factory-startup -P tools/blender/base_compare.py -- --base quaternius --src <gltf> --out-dir DIR

Steps: load the base mesh in its bind pose -> our skeleton from the base's joints, the base's skin
weights merged onto our bones -> skull top at TARGET_HEIGHT -> quick dressing (varsity, cargo,
sneakers from the body surface; locks, scalp and glasses from build_avatar.py fitted to the new skull;
anime eyes and brows) -> our clips (CMU mocap + basketball) -> GLB with toon_* materials.
"""
import argparse
import json
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import build_avatar as ba  # noqa: E402

TARGET_HEIGHT = 1.80  # top of the skull (m)
SKIN = "#5A3424"  # warm deep brown; shadows tinted by the skin_warm look (toonify.ts)

# ---------------------------------------------------------------------------- scene


def clear_scene():
    """Empties the file without resetting preferences (that would disable the MPFB extension)."""
    for coll in (bpy.data.objects, bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.actions,
                 bpy.data.cameras, bpy.data.lights, bpy.data.images):
        for item in list(coll):
            coll.remove(item)
    ba.MATERIALS.clear()
    ba.GLASSES["temples"] = []


def evaluated_copy(ob, name, posed=False):
    """World-space copy of a mesh with shape keys applied and no mask deformation; the armature
    deformation is kept only when `posed` (a new rest pose baked from the posed rig)."""
    for md in ob.modifiers:
        if md.type == "MASK" or (md.type == "ARMATURE" and not posed):
            md.show_viewport = False
        elif md.type == "ARMATURE":
            md.use_deform_preserve_volume = True  # dual quaternions: the baked shoulder keeps its volume
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(ob.matrix_world)
    new = ba.link(bpy.data.objects.new(name, me))
    for g in ob.vertex_groups:  # group names live on the object: rebuild them in the same order
        if g.name not in new.vertex_groups:
            new.vertex_groups.new(name=g.name)
    return new


# ---------------------------------------------------------------------------- skeleton mapping

def our_bone(src):
    """UE-style humanoid bone (MPFB game_engine rig, Quaternius UBC) -> our bone, or None (use the parent)."""
    s = src.lower()
    side = "L" if s.endswith("_l") else "R" if s.endswith("_r") else None
    fixed = {"pelvis": "Hips", "root": "Hips", "spine_01": "Spine", "spine_02": "Spine", "spine_03": "Chest",
             "neck_01": "Neck", "head": "Head"}
    if s in fixed:
        return fixed[s]
    if side is None:
        return None
    base = s[:-2].replace("_leaf", "")
    limbs = {"clavicle": "Shoulder", "upperarm": "UpperArm", "lowerarm": "LowerArm", "hand": "Hand",
             "thigh": "UpperLeg", "calf": "LowerLeg", "foot": "Foot", "ball": "Foot"}
    if base in limbs:
        return f"{limbs[base]}_{side}"
    for finger, ours in (("thumb", "Thumb"), ("index", "Index"), ("middle", "Fingers"), ("ring", "Fingers"), ("pinky", "Fingers")):
        if base.startswith(finger + "_0"):
            k = min(3, int(base[-1]))
            return f"{ours}{k}_{side}"
    return None


def remap_weights(body, src_arm):
    """Merges the base's skin weights onto our bones (unmapped bones give their weight to the parent)."""
    parents = {b.name: (b.parent.name if b.parent else None) for b in src_arm.data.bones}

    def resolve(name):
        while name is not None:
            o = our_bone(name)
            if o:
                return o
            name = parents.get(name)
        return "Hips"

    gname = {g.index: g.name for g in body.vertex_groups}
    per_vertex = []
    for v in body.data.vertices:
        acc = {}
        for g in v.groups:
            n = gname[g.group]
            if n not in parents or g.weight <= 0:
                continue
            o = resolve(n)
            acc[o] = acc.get(o, 0.0) + g.weight
        tot = sum(acc.values())
        per_vertex.append({k: w / tot for k, w in acc.items()} if tot > 0 else {"Hips": 1.0})
    keep = {g.name for g in body.vertex_groups if g.name not in parents}  # MPFB helper / region groups
    for g in list(body.vertex_groups):
        if g.name not in keep:
            body.vertex_groups.remove(g)
    groups = {}
    for i, ws in enumerate(per_vertex):
        for b, w in ws.items():
            grp = groups.get(b) or groups.setdefault(b, body.vertex_groups.new(name=b))
            grp.add([i], w, "REPLACE")
    return per_vertex


def src_joints(arm, posed=False):
    """Source bone -> (head, tail) in world space (rest pose, or the current pose when `posed`)."""
    if posed:
        return {b.name.lower(): (arm.matrix_world @ b.head, arm.matrix_world @ b.tail) for b in arm.pose.bones}
    return {b.name.lower(): (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm.data.bones}


def joint_table(S, top_z):
    """Our body bones (head, tail, parent) from the source joints S (lower-case names)."""
    hip = (S["thigh_l"][0] + S["thigh_r"][0]) / 2
    hip.x = 0.0
    spine = S["spine_01"][0]
    if spine.z - hip.z < 0.04:
        spine = hip + Vector((0, 0, 0.08))
    head = S["head"][0]
    t = {
        "Hips": (hip, spine, None),
        "Spine": (spine, S["spine_03"][0], "Hips"),
        "Chest": (S["spine_03"][0], S["neck_01"][0], "Spine"),
        "Neck": (S["neck_01"][0], head, "Chest"),
        "Head": (head, Vector((head.x, head.y, top_z)), "Neck"),
    }
    for sfx in ("L", "R"):
        s = sfx.lower()
        t[f"Shoulder_{sfx}"] = (S[f"clavicle_{s}"][0], S[f"upperarm_{s}"][0], "Chest")
        t[f"UpperArm_{sfx}"] = (S[f"upperarm_{s}"][0], S[f"lowerarm_{s}"][0], f"Shoulder_{sfx}")
        t[f"LowerArm_{sfx}"] = (S[f"lowerarm_{s}"][0], S[f"hand_{s}"][0], f"UpperArm_{sfx}")
        t[f"Hand_{sfx}"] = (S[f"hand_{s}"][0], S[f"middle_01_{s}"][0], f"LowerArm_{sfx}")
        t[f"UpperLeg_{sfx}"] = (S[f"thigh_{s}"][0], S[f"calf_{s}"][0], "Hips")
        t[f"LowerLeg_{sfx}"] = (S[f"calf_{s}"][0], S[f"foot_{s}"][0], f"UpperLeg_{sfx}")
        t[f"Foot_{sfx}"] = (S[f"foot_{s}"][0], S[f"ball_{s}"][0], f"LowerLeg_{sfx}")
        for src, ours in (("thumb", "Thumb"), ("index", "Index"), ("middle", "Fingers")):
            j = [S[f"{src}_0{k}_{s}"][0] for k in (1, 2, 3)] + [S[f"{src}_03_{s}"][1]]
            for k in range(3):
                t[f"{ours}{k + 1}_{sfx}"] = (j[k], j[k + 1], f"Hand_{sfx}" if k == 0 else f"{ours}{k}_{sfx}")
    return {k: (Vector(h), Vector(tl), p) for k, (h, tl, p) in t.items()}


def finger_frames(S):
    """ba.FINGERS (joints + curl axis per finger) from the source hand: finger_pose() curls about these."""
    ba.FINGERS.clear()
    for sfx, side in (("L", 1), ("R", -1)):
        s = sfx.lower()
        wrist = S[f"hand_{s}"][0]
        u = (S[f"middle_01_{s}"][0] - wrist).normalized()
        v = S[f"index_01_{s}"][0] - S[f"pinky_01_{s}"][0]
        v = (v - u * v.dot(u)).normalized()  # across the palm, toward the thumb
        w = (u.cross(v) * side).normalized()  # palm normal
        ba.FINGERS[sfx] = {"frame": (wrist, u, v, w)}
        for name, src in (("Index", "index"), ("Middle", "middle"), ("Ring", "ring"), ("Little", "pinky"), ("Thumb", "thumb")):
            joints = [S[f"{src}_0{k}_{s}"][0] for k in (1, 2, 3)] + [S[f"{src}_03_{s}"][1]]
            d = (joints[1] - joints[0]).normalized()
            curl = d.cross(w).normalized()
            if (Quaternion(curl, 0.1) @ d).dot(w) < 0:
                curl.negate()
            ba.FINGERS[sfx][name] = {"joints": joints, "curl": curl}


# ---------------------------------------------------------------------------- bases

def lower_arms(rig, degrees):
    """Poses the MPFB rig with the arms lowered from its A-pose (rotation about the shoulder, in the
    plane of the arm and the vertical): baked as the new rest pose, the idle arms barely rotate, so the
    linear-blend skinning keeps a round shoulder instead of a square ledge."""
    bpy.context.view_layer.update()
    for side in ("l", "r"):
        pb = rig.pose.bones[f"upperarm_{side}"]
        head = pb.head.copy()
        d = (pb.tail - pb.head).normalized()
        axis = d.cross(Vector((0, 0, -1))).normalized()
        R = Matrix.Rotation(math.radians(degrees), 4, axis)
        pb.matrix = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ pb.matrix
        bpy.context.view_layer.update()


def load_mpfb(arm_down=0.0):
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    macros = TargetService.get_default_macro_info_dict()
    # young adult man (25 y), athletic and slim, idealised proportions; African ethnicity macro
    macros.update(gender=1.0, age=0.5, muscle=0.68, weight=0.42, proportions=1.0, height=0.5)
    macros["race"] = {"african": 1.0, "asian": 0.0, "caucasian": 0.0}
    human = HumanService.create_human(macro_detail_dict=macros)
    rig = HumanService.add_builtin_rig(human, "game_engine")
    if arm_down:
        lower_arms(rig, arm_down)
    body = evaluated_copy(human, "Body", posed=bool(arm_down))
    S = src_joints(rig, posed=bool(arm_down))
    # keep the body and the eyeball helpers, drop every other helper (teeth, tongue, tights, skirt...)
    names = {g.index: g.name for g in body.vertex_groups}
    eye_of = {}
    for v in body.data.vertices:
        gs = {names[g.group] for g in v.groups if g.weight > 0.5}
        if "helper-l-eye" in gs:
            eye_of[v.index] = 1
        elif "helper-r-eye" in gs:
            eye_of[v.index] = -1
    eyes = {side: split_off(body, [i for i, s in eye_of.items() if s == side], f"EyeSrc_{side}") for side in (1, -1)}
    delete_verts(body, {v.index for v in body.data.vertices if not any(names.get(g.group) == "body" and g.weight > 0.5 for g in v.groups)})
    weights = remap_weights(body, rig)
    for ob in (human, rig):
        bpy.data.objects.remove(ob)
    lips = body.vertex_groups.get("lips")
    lip_verts = {v.index for v in body.data.vertices if lips and any(g.group == lips.index and g.weight > 0.5 for g in v.groups)}
    return body, eyes, S, weights, lip_verts


def load_quaternius(src):
    bpy.ops.import_scene.gltf(filepath=src)
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    meshes = {o.name: o for o in bpy.context.scene.objects if o.type == "MESH"}
    body = evaluated_copy(meshes["SuperHero_Male"], "Body")
    eyes_all = evaluated_copy(meshes["Eyes"], "EyesSrc")
    for ob in (body, eyes_all):  # glTF splits vertices along UV seams: weld them, or seams read as edges
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(ob.data)
        bm.free()
    S = src_joints(arm)
    weights = remap_weights(body, arm)
    eyes = {}
    for side in (1, -1):
        idx = [v.index for v in eyes_all.data.vertices if v.co.x * side > 0]
        eyes[side] = split_off(eyes_all, idx, f"EyeSrc_{side}")
    for ob in list(bpy.context.scene.objects):
        if ob.name not in ("Body", "EyeSrc_1", "EyeSrc_-1"):
            bpy.data.objects.remove(ob)
    return body, eyes, S, weights, set()


def split_off(ob, vert_ids, name):
    """New object made of the faces of `ob` whose vertices are all in vert_ids (vertices stay in ob)."""
    keep = set(vert_ids)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index not in keep], context="VERTS")
    strip_deform(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return ba.link(bpy.data.objects.new(name, me))


def strip_deform(bm):
    """Drops copied skin weights: they index the source object's groups, not the new object's."""
    for layer in list(bm.verts.layers.deform.values()):
        bm.verts.layers.deform.remove(layer)


def delete_verts(ob, ids):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index in ids], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


# ---------------------------------------------------------------------------- fitting

def normalise(objs, S):
    """Feet on the ground, skull top at TARGET_HEIGHT (uniform scale about the origin)."""
    body = objs[0]
    zs = [v.co.z for v in body.data.vertices]
    lo, hi = min(zs), max(zs)
    k = TARGET_HEIGHT / (hi - lo)
    m = Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation((0, 0, -lo))
    for ob in objs:
        ob.data.transform(m)
    for n, (h, t) in S.items():
        S[n] = (m @ h, m @ t)
    return k


def head_landmarks(points, eye_z, top):
    """Skull half width and depth range in the band between the eye line and the top (above the ears)."""
    band = [p for p in points if eye_z + 0.3 * (top - eye_z) <= p.z <= eye_z + 0.55 * (top - eye_z)]
    return max(abs(p.x) for p in band), min(p.y for p in band), max(p.y for p in band)


def canonical_transform(head_pts, eye_z):
    """Affine map from the new skull onto build_avatar's head space (eye line, skull top, width, depth),
    so the lock / scalp / glasses code, written for that head, fits the new one."""
    ours = [ORIG_HEAD_SHAPE(d) for d in ba.fibonacci_sphere(5000)]
    top_c = max(p.z for p in ours)
    eye_c = ba.EYE_Z
    w_c, y0_c, y1_c = head_landmarks(ours, eye_c, top_c)
    top_n = max(p.z for p in head_pts)
    w_n, y0_n, y1_n = head_landmarks(head_pts, eye_z, top_n)
    sx, sy, sz = w_c / w_n, (y1_c - y0_c) / (y1_n - y0_n), (top_c - eye_c) / (top_n - eye_z)
    c_new = Vector((0, (y0_n + y1_n) / 2, eye_z))
    c_can = Vector((0, (y0_c + y1_c) / 2, eye_c))
    M = Matrix.Translation(c_can) @ Matrix.Diagonal((sx, sy, sz, 1)) @ Matrix.Translation(-c_new)
    return M, w_n, {"sx": round(sx, 3), "sy": round(sy, 3), "sz": round(sz, 3)}


ORIG_HEAD_SHAPE = ba.head_shape
ORIG_KEEP_OUT = ba.keep_out
CANON = {}


def build_scalp_fine():
    """build_avatar.build_scalp at 3x the resolution: a smooth hairline on the fitted skull."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=60, radius=1.0)
    for v in bm.verts:
        v.co = ba.HEAD_C + (ba.head_shape(v.co) - ba.HEAD_C) * 1.035
    kill = [v for v in bm.verts if (v.co - ba.HEAD_C).z < ba.hairline(math.atan2(abs((v.co - ba.HEAD_C).x), -(v.co - ba.HEAD_C).y)) - 0.004]
    bmesh.ops.delete(bm, geom=kill, context="VERTS")
    ba.obj_from_bmesh("Scalp", bm, ba.mat("scalp", ba.SCALP))


def fitted_head_shape(v):
    """build_avatar.head_shape on the fitted skull: ray from outside toward the head centre."""
    d = Vector(v).normalized()
    hit = CANON["skull"].ray_cast(ba.HEAD_C + d * 0.35, -d, 0.35)
    if hit[0] is not None and (hit[0] - ba.HEAD_C).normalized().dot(d) > 0.8:
        return hit[0]
    return CANON["skull"].find_nearest(ba.HEAD_C + d * 0.1)[0]


def fitted_keep_out(p, head_bvh, margin):
    """build_avatar.keep_out with the real neck and jacket instead of the fixed neck / shoulder shapes.
    Pushes act near the surface only: the scanned meshes are open (neck hole, garment edges), and a far
    point's nearest hit on such a rim would teleport the lock instead of nudging it."""
    loc, nrm, _, dist = head_bvh.find_nearest(p, 0.08)
    if loc is not None and ((p - loc).dot(nrm) < 0 or dist < margin):
        p = loc + nrm * margin
    rel = p - ba.HEAD_C
    if rel.y < -0.03 and abs(rel.x) < 0.088 and -0.12 < rel.z < 0.075:
        p.x = math.copysign(0.088, rel.x if abs(rel.x) > 1e-4 else 1)
    loc, nrm, _, dist = CANON["body"].find_nearest(p, 0.05)
    if loc is not None and ((p - loc).dot(nrm) < 0 or dist < margin):
        p = loc + nrm * margin
    return ba.push_off_glasses(p, margin + 0.004)


def bvh_from(objs, M=Matrix(), face_ok=None):
    verts, polys = [], []
    for ob in objs:
        base = len(verts)
        verts += [M @ v.co for v in ob.data.vertices]
        polys += [[base + i for i in p.vertices] for p in ob.data.polygons if face_ok is None or face_ok(ob, p)]
    return BVHTree.FromPolygons(verts, polys)


# ---------------------------------------------------------------------------- dressing

def dominant(ws):
    return max(ws, key=ws.get)


def seg_t(p, a, b):
    ab = b - a
    return max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))


def edge_bands(bm, region_of):
    """Distance (m, along the surface) from each vertex to the nearest opening edge, and that opening's
    region (collar, hem, cuff...): rib bands and stripes then follow the edge instead of the mesh rows."""
    import heapq
    dist, region, heap = {}, {}, []
    for v in bm.verts:
        if v.is_boundary:
            r = region_of(v.co)
            if r:
                dist[v.index], region[v.index] = 0.0, r
                heapq.heappush(heap, (0.0, v.index))
    bm.verts.ensure_lookup_table()
    while heap:
        d, i = heapq.heappop(heap)
        if d > dist.get(i, 1e9) or d > 0.12:
            continue
        v = bm.verts[i]
        for e in v.link_edges:
            o = e.other_vert(v)
            nd = d + e.calc_length()
            if nd < dist.get(o.index, 1e9):
                dist[o.index], region[o.index] = nd, region[i]
                heapq.heappush(heap, (nd, o.index))
    return dist, region


def shell(body, name, mask, offset_fn, mat_fn, smooth=4, region_of=None, bands=None):
    """Garment surface: the body faces inside `mask`, pushed out along the normals, relaxed. It keeps the
    body's skin weights (same vertices; subdivided ones get interpolated weights), so it moves with it.
    mat_fn(centre, source vertex ids) -> (role, colour) for the main panels; with region_of, the faces
    close to an opening are subdivided and bands(distance to the opening, region) -> (role, colour) | None
    paints the rib bands and stripes along the edge."""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    normals = {v.index: v.normal.copy() for v in bm.verts}
    src_index = bm.verts.layers.int.new("_src")
    for v in bm.verts:
        v[src_index] = v.index
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(v.index in mask for v in f.verts)], context="FACES_ONLY")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    for v in bm.verts:
        i = v[src_index]
        v.co = v.co + normals[i] * offset_fn(i, v.co, normals[i])
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    mats = {}

    def slot(role_color):
        m = ba.mat(*role_color)
        if m.name not in mats:
            mats[m.name] = (len(mats), m)
        return mats[m.name][0]

    for f in bm.faces:
        f.material_index = slot(mat_fn(f.calc_center_median(), [v[src_index] for v in f.verts]))
        f.smooth = True
    if region_of:
        bm.verts.index_update()
        dist, _ = edge_bands(bm, region_of)
        near = [e for e in bm.edges if all(dist.get(v.index, 1e9) < 0.075 for v in e.verts)]
        bmesh.ops.subdivide_edges(bm, edges=near, cuts=2, use_grid_fill=True)
        bm.verts.index_update()
        dist, region = edge_bands(bm, region_of)
        for f in bm.faces:
            ds = [dist.get(v.index, 1e9) for v in f.verts]
            k = min(range(len(ds)), key=lambda j: ds[j])
            band = bands(sum(ds) / len(ds), region.get(f.verts[k].index))
            if band:
                f.material_index = slot(band)
    bm.verts.layers.int.remove(src_index)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = ba.link(bpy.data.objects.new(name, me))
    for _, (_, m) in sorted(mats.items(), key=lambda kv: kv[1][0]):
        ob.data.materials.append(m)
    for g in body.vertex_groups:  # the copied weights index the body's groups: same names, same order
        ob.vertex_groups.new(name=g.name)
    for g in list(ob.vertex_groups):
        if g.name not in BONES:
            ob.vertex_groups.remove(g)
    return ob


def sneaker_from_foot(s, side, pts, ankle, upper_m, sole_m, accent_m, length=None, sole=0.024, pad=0.009, toe_h=0.055):
    """Low-top sneaker lofted around the real foot: its outline and height per station, plus a margin.
    Realistic size (foot + ~1.5 cm, or `length` m with 3/4 of the extra at the toe), toes hidden, toe
    spring, padded collar under the ankle bone; `sole` thickness and side `pad` in metres."""
    cx = sum(p.x for p in pts) / len(pts)
    y_heel, y_toe = max(p.y for p in pts) + 0.012, min(p.y for p in pts) - 0.016
    if length is not None:
        # never shorter than the foot plus 6 mm at the heel and 6 mm at the toe
        foot_heel, foot_toe = max(p.y for p in pts), min(p.y for p in pts)
        extra = max(length, foot_heel - foot_toe + 0.012) - (y_heel - y_toe)
        y_heel, y_toe = max(y_heel + extra * 0.25, foot_heel + 0.006), y_toe - extra * 0.75
        y_toe = min(y_toe, foot_toe - 0.006)
    L = y_heel - y_toe
    n = 16
    ys = [y_heel - L * k / (n - 1) for k in range(n)]

    def slice_at(y):
        sl = [p for p in pts if abs(p.y - y) < L / (n - 1)]
        if not sl:
            return None
        return max(abs(p.x - cx) for p in sl), max(p.z for p in sl)

    raw = [slice_at(y) for y in ys]
    for k in range(n):  # stations past the toes: taper from the last real slice
        if raw[k] is None:
            prev = next(r for r in reversed(raw[:k]) if r is not None)
            raw[k] = (prev[0] * 0.8, prev[1] * 0.9)
    widths = [w + pad for w, _ in raw]
    widths[0] *= 0.82  # rounded heel
    widths[-1] *= 0.55  # rounded toe
    sole_top = sole
    spring = lambda k: 0.012 * max(0.0, (k - (n - 4)) / 3) ** 2
    collar = ankle.z + 0.012
    up = []
    for k, y in enumerate(ys):
        t = k / (n - 1)
        h = max(raw[k][1] + 0.012, toe_h) if t > 0.35 else collar - 0.01 * t
        top = min(h, collar) - sole_top
        z0 = sole_top + spring(k)
        w = widths[k] * 0.97
        sec = []
        for j in range(11):
            a = math.pi * j / 10
            sec.append(Vector((cx + w * math.cos(a), y, z0 + max(0.012, top) * math.sin(a) ** 0.7)))
        sec.append(Vector((cx - w, y, z0)))
        sec.append(Vector((cx + w, y, z0)))
        up.append(sec)
    ba.loft(f"Shoes_Upper_{s}", up, upper_m)
    sole = []
    for k, y in enumerate(ys):
        w, z0 = widths[k] + 0.004, spring(k)
        sec = []
        for j in range(12):
            a = j / 12 * math.tau
            c, sn = math.cos(a), math.sin(a)
            sec.append(Vector((cx + w * math.copysign(abs(c) ** 0.45, c), y, z0 + sole_top / 2 + sole_top / 2 * math.copysign(abs(sn) ** 0.6, sn))))
        sole.append(sec)
    ba.loft(f"Shoes_Sole_{s}", sole, sole_m)
    # side panel and heel tab (accent), like the current sneakers
    panel = [Vector((cx + side * (widths[k] * 0.97 + 0.0015), ys[k], sole_top + 0.022 + 0.01 * math.sin(k / (n - 1) * math.pi)))
             for k in (2, 5, 8, 11)]
    ba.tube_obj(f"Shoes_Panel_{s}", panel, 0.0055, accent_m, sides=5, flatten=0.5)
    ba.rbox(f"Shoes_Heel_{s}", (cx, y_heel + 0.002, sole_top + 0.03), (0.028, 0.008, 0.045), accent_m, bevel=0.003)
    return cx, ys, widths, sole_top


def dress(body, weights, J):
    """Varsity jacket and cargo pants grown from the body surface, sneakers lofted around the feet;
    returns the garment objects and the body vertices they hide (deleted from the body afterwards)."""
    V = [v.co.copy() for v in body.data.vertices]
    hip_z = J["UpperLeg_L"][0].z
    hem_z = hip_z + 0.03
    waist_z = hip_z + 0.11
    neck_z = J["Neck"][0].z + 0.012
    chest_mid = J["Chest"][0].lerp(J["Chest"][1], 0.5).z
    ankle = {s: J[f"Foot_{s}"][0] for s in ("L", "R")}
    arm_bones = ("Shoulder", "UpperArm", "LowerArm")
    leg_bones = ("UpperLeg", "LowerLeg")

    def side_of(i):
        return "L" if V[i].x >= 0 else "R"

    def forearm_t(i):
        s = side_of(i)
        return seg_t(V[i], J[f"LowerArm_{s}"][0], J[f"Hand_{s}"][0])

    def cuff_cut(i):
        s = side_of(i)
        a, b = J[f"LowerArm_{s}"][0], J[f"Hand_{s}"][0]
        return 1 - 0.035 / (b - a).length  # sleeve ends 3.5 cm above the wrist

    jacket, cargo, shoes = set(), set(), set()
    for i, ws in enumerate(weights):
        top = dominant(ws)
        z = V[i].z
        s = side_of(i)
        if top in ("Hips", "Spine", "Chest") or top.startswith(arm_bones) or top == "Neck":
            if z >= hem_z and not (top == "Neck" and z > neck_z) and not (top.startswith("LowerArm") and forearm_t(i) > cuff_cut(i)):
                jacket.add(i)
        if top == "Hips" or top.startswith(leg_bones):
            if z <= waist_z and z >= ankle[s].z + 0.03:
                cargo.add(i)
        if top.startswith("Foot") or (top.startswith("LowerLeg") and z < ankle[s].z + 0.03):
            shoes.add(i)

    def is_sleeve(i):
        """Past the plane of the shoulder joint (normal = upper arm): a straight raglan-free seam."""
        top = dominant(weights[i])
        if not top.startswith(arm_bones):
            return False
        s = side_of(i)
        a, b = J[f"UpperArm_{s}"][0], J[f"UpperArm_{s}"][1]
        return (V[i] - a).dot((b - a).normalized()) > -0.012

    def jacket_offset(i, p, n):
        if is_sleeve(i):
            t = forearm_t(i) if dominant(weights[i]).startswith("LowerArm") else 0.0
            return 0.019 - 0.009 * max(0.0, (t - 0.72) / 0.28)  # sleeve gathers into the cuff
        if p.z < hem_z + 0.05:
            return 0.019 + 0.008 * (p.z - hem_z) / 0.05  # ribbed hem, over the cargo waistband
        if p.z > neck_z - 0.03 and abs(p.x) < 0.1:
            return 0.01  # knit collar close to the neck
        return 0.024

    def opening(p):
        if p.z < hem_z + 0.04:
            return "hem"
        return "collar" if p.z > chest_mid else "cuff"

    RIB, STRIPE = ("rib_cream", ba.CREAM), ("yellow", ba.YELLOW)
    RIB_W = {"hem": 0.055, "cuff": 0.05, "collar": 0.03}
    STRIPES = {"hem": (0.016, 0.027), "cuff": (0.014, 0.024), "collar": (0.011, 0.018)}

    def jacket_bands(d, reg):
        if reg and d < RIB_W[reg]:
            a, b = STRIPES[reg]
            return STRIPE if a < d < b else RIB
        return None

    def jacket_mat(c, ids):
        if sum(is_sleeve(i) for i in ids) * 2 > len(ids):
            return ("top_sleeve", ba.CREAM)  # leather sleeves
        return ("varsity_wool", ba.INK)  # wool body: matte

    def cargo_offset(i, p, n):
        top = dominant(weights[i])
        s = side_of(i)
        sign = 1 if s == "L" else -1
        inner = n.x * sign < -0.35
        if top.startswith("LowerLeg"):
            near = (p.z - ankle[s].z - 0.03) / 0.08  # 0 at the cuff
            base = 0.046 if near > 1 else 0.016 + 0.03 * max(0.0, near)
            return base * (0.6 if inner else 1.0)
        if p.z > hem_z + 0.03:
            return 0.006  # waistband, under the jacket
        if p.z > hem_z - 0.015:
            return 0.015  # just under the ribbed hem: no gap showing the inside of the jacket
        if top.startswith("UpperLeg"):
            return 0.014 if inner else 0.04
        return 0.012 if p.z < hip_z - 0.03 else 0.02  # crotch and seat

    garments = [
        shell(body, "Top_Varsity", jacket, jacket_offset, jacket_mat, region_of=opening, bands=jacket_bands),
        shell(body, "Bottom_Cargo", cargo, cargo_offset, lambda c, ids: ("bottom_cargo", "#3E4036"), smooth=6),
    ]
    upper_m, sole_m, accent_m = ba.mat("shoe_upper", ba.CREAM), ba.mat("shoe_sole", "#EDE6D8"), ba.mat("shoe_accent", ba.INK)
    shoe_fit = {}
    for s, sign in (("L", 1), ("R", -1)):
        feet = [V[i] for i in shoes if side_of(i) == s]
        shoe_fit[s] = sneaker_from_foot(s, sign, feet, ankle[s], upper_m, sole_m, accent_m)
    garments += details(J, garments[0], garments[1], shoe_fit, ankle)
    # body vertices hidden by a garment: the masks without their two outer rings of vertices
    hidden = erode(body, jacket | cargo, 2) | shoes
    return garments, hidden


def erode(ob, ids, rings):
    adj = {}
    for e in ob.data.edges:
        a, b = e.vertices
        adj.setdefault(a, set()).add(b)
        adj.setdefault(b, set()).add(a)
    cur = set(ids)
    for _ in range(rings):
        cur = {i for i in cur if adj.get(i, set()) <= cur}
    return cur


def details(J, jacket, cargo, shoe_fit, ankle):
    """Cargo pockets and flaps, a chest patch, laces: small parts that sell the outfit."""
    out = []
    jb, cb = (BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()) for o in (jacket, cargo))
    red = ba.mat("top_red", "#EF3E43")  # one step off RED: the GLB optimizer would merge it with the lens glint
    pocket = ba.mat("bottom_cargo_pocket", "#383A31")
    c = J["Chest"][0].lerp(J["Chest"][1], 0.55) + Vector((0.075, 0, 0))  # chest patch, character's left
    hit = jb.ray_cast(Vector((c.x, -1, c.z)), Vector((0, 1, 0)))
    if hit[0] is not None:
        out.append(ba.ellipsoid("Top_TeeGraphic_Patch", hit[0] + hit[1] * 0.002, (0.034, 0.003, 0.038), red, ba.look_rot(hit[1]), segs=(20, 8)))
    for s, sign in (("L", 1), ("R", -1)):
        a, b = J[f"UpperLeg_{s}"][0], J[f"UpperLeg_{s}"][1]
        mid = a.lerp(b, 0.55)
        hit = cb.ray_cast(mid + Vector((sign * 0.5, 0, 0)), Vector((-sign, 0, 0)))
        if hit[0] is not None:
            p, n = hit[0], hit[1]
            axis = (a - b).normalized()
            rot = Vector((0, 0, 1)).rotation_difference(axis)
            out.append(ba.rbox(f"Bottom_Pocket_{s}", p + n * 0.006, (0.014, 0.16, 0.17), pocket, rot=rot, bevel=0.006))
            out.append(ba.rbox(f"Bottom_PocketFlap_{s}", p + n * 0.014 + axis * 0.07, (0.01, 0.165, 0.045), pocket, rot=rot, bevel=0.004))
        cx, ys, widths, sole_top = shoe_fit[s]
        k0 = len(ys) // 2
        for k in range(3):
            y = ys[k0 + k - 2]
            z = ankle[s].z - 0.012 - 0.012 * k
            out.append(ba.rbox(f"Shoes_Lace_{s}_{k}", (cx, y, z), (widths[k0] * 0.75, 0.006, 0.004), ba.mat("shoe_lace", "#F7F2E8"),
                               rot=Quaternion((1, 0, 0), -0.5), bevel=0))
    return out


def face(body, eyes, head_bvh, M, Minv, eye_x_can):
    """Anime eyes on the real eyeballs (big iris, pupil, two highlights), upper lash line along the lid
    opening, brows from build_avatar's curve fitted to the brow ridge."""
    white = ba.mat("face_white", "#F1E9DE")
    iris = ba.mat("face_iris", "#3A2414")
    pupil = ba.mat("face_pupil", "#0B0807")
    shine = ba.mat("face_shine", "#FFFFFF")
    dark = ba.mat("face_line", "#120C09")
    info = {}
    for side, eye in eyes.items():
        pts = [v.co for v in eye.data.vertices]
        c = sum(pts, Vector()) / len(pts)
        r = max((p - c).length for p in pts)
        eye.name = eye.data.name = f"Face_EyeWhite_{side}"
        eye.data.materials.append(white)
        n = Vector((0, -1, 0))
        rot = ba.look_rot(n)
        ip = c + n * (r * 0.93)
        ri = r * 0.56
        ba.ellipsoid(f"Face_Iris_{side}", ip, (ri, ri * 0.32, ri * 1.08), iris, rot, segs=(16, 8))
        ba.ellipsoid(f"Face_Pupil_{side}", ip + n * (ri * 0.22), (ri * 0.44, ri * 0.14, ri * 0.5), pupil, rot, segs=(12, 6))
        ba.ellipsoid(f"Face_Shine_{side}", ip + n * (ri * 0.36) + Vector((0.3 * ri * side, 0, 0.42 * ri)), (ri * 0.26, ri * 0.08, ri * 0.26), shine, rot, segs=(8, 6))
        ba.ellipsoid(f"Face_Shine2_{side}", ip + n * (ri * 0.36) + Vector((-0.32 * ri * side, 0, -0.4 * ri)), (ri * 0.12, ri * 0.05, ri * 0.12), shine, rot, segs=(8, 6))
        ba.EYE_ANCHORS[side] = c + Vector((0, -r, r * 0.45))
        info[side] = (c, r)
    # upper lash line: the boundary of the lid opening above the eye centre
    bm = bmesh.new()
    bm.from_mesh(body.data)
    for side, (c, r) in info.items():
        rim = [e for e in bm.edges if e.is_boundary and all((v.co - c).length < r * 1.9 for v in e.verts)]
        upper = sorted({v.co.copy().freeze() for e in rim for v in e.verts if v.co.z > c.z + r * 0.05}, key=lambda p: p.x * side)
        if len(upper) >= 3:
            pts = [Vector(p) + Vector((0, -0.0012, 0.0006)) for p in upper]
            ba.tube_obj(f"Face_LashLine_{side}", pts, lambda t: 0.0017 * (1 - 0.5 * abs(2 * t - 1) ** 1.5) + 0.0006, dark, sides=5, flatten=0.6)
    bm.free()
    # brows: build_avatar's brow curve, placed over the real eye in the fitted head space
    can_bvh = CANON["head"]
    for side, (c, r) in info.items():
        ex = (M @ c).x
        xs = [ex - 0.027 * side, ex - 0.011 * side, ex + 0.009 * side, ex + 0.027 * side]
        zs = [ba.EYE_Z + dz for dz in (0.024, 0.0315, 0.0335, 0.0275)]
        try:
            pts = ba.surface_curve(can_bvh, list(zip(xs, zs)), 0.0032)
        except RuntimeError:
            continue
        pts = [Minv @ p for p in pts]
        ba.tube_obj(f"Face_Brow_{side}", pts, lambda t: 0.0052 * (1 - 0.55 * t ** 1.4) * (0.8 + 0.2 * min(1, t * 4)), dark, sides=5, flatten=0.5)


# ---------------------------------------------------------------------------- main

BONES = set()


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True, choices=["mpfb", "quaternius"])
    ap.add_argument("--src", default=None)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--mocap", default=os.path.expanduser("~/.cache/gatta-mocap/cmu"))
    ap.add_argument("--save-blend", action="store_true")
    args = ap.parse_args(argv)

    clear_scene()
    body, eyes, S, weights, lip_verts = load_mpfb() if args.base == "mpfb" else load_quaternius(args.src)
    body.data.materials.clear()
    body.data.materials.append(ba.mat("skin_warm", SKIN))
    if lip_verts:
        body.data.materials.append(ba.mat("face_lips", "#3E211B"))
        for p in body.data.polygons:
            p.material_index = 1 if all(i in lip_verts for i in p.vertices) else 0
    for p in body.data.polygons:
        p.use_smooth = True
    scale = normalise([body, *eyes.values()], S)
    top_z = max(v.co.z for v in body.data.vertices)
    table = joint_table(S, top_z)
    finger_frames(S)
    BONES.update(table)

    # fitted head space (see canonical_transform), then the garments, then hair and glasses over them
    head_ids = {i for i, ws in enumerate(weights) if ws.get("Head", 0) > 0.5}
    head_pts = [body.data.vertices[i].co.copy() for i in head_ids]
    eye_z = sum(sum((v.co for v in e.data.vertices), Vector()).z / len(e.data.vertices) for e in eyes.values()) / 2
    M, skull_w, fit = canonical_transform(head_pts, eye_z)
    Minv = M.inverted()
    head_face = lambda ob, p: all(i in head_ids for i in p.vertices)
    neck_up = {i for i, ws in enumerate(weights) if ws.get("Head", 0) + ws.get("Neck", 0) > 0.5}
    skull_face = lambda ob, p: head_face(ob, p) and all(abs(ob.data.vertices[i].co.x) <= skull_w + 0.003 for i in p.vertices)
    CANON["head"] = bvh_from([body], M, lambda ob, p: all(i in neck_up for i in p.vertices))
    CANON["skull"] = bvh_from([body], M, skull_face)

    garments, hidden = dress(body, weights, table)
    neck_ids = {i for i, ws in enumerate(weights) if dominant(ws) in ("Neck", "Chest")}
    CANON["body"] = bvh_from([body, garments[0]], M, lambda ob, p: ob is not body or all(i in neck_ids for i in p.vertices))

    ba.head_shape = fitted_head_shape
    ba.keep_out = fitted_keep_out
    made_before = set(bpy.context.scene.objects)
    build_scalp_fine()
    try:
        ba.build_glasses(CANON["head"])
    except RuntimeError as e:  # a face closer than build_avatar's clearance: report it, keep going
        print("GLASSES_FIT " + str(e))
    lock_stats = ba.build_locks(CANON["head"])
    for ob in set(bpy.context.scene.objects) - made_before:
        ob.data.transform(Minv)
    ba.LOCK_CHAINS[:] = [[Minv @ j for j in chain] for chain in ba.LOCK_CHAINS]
    face(body, eyes, CANON["head"], M, Minv, None)
    delete_hidden = sorted(hidden)
    delete_verts(body, set(delete_hidden))

    # our skeleton: body joints from the base + eye bones + lock chains
    full = {k: (h, t, p) for k, (h, t, p) in table.items()}
    for sfx, side in (("L", 1), ("R", -1)):
        a = ba.EYE_ANCHORS[side]
        full[f"Eye_{sfx}"] = (a, a + Vector((0, 0, 0.03)), "Head")
    for c, j in enumerate(ba.LOCK_CHAINS):
        for k in range(3):
            full[f"Lock{c}_{k + 1}"] = (j[k], j[k + 1], "Head" if k == 0 else f"Lock{c}_{k}")
        full[f"Lock{c}_4"] = (j[3], j[3] + (j[3] - j[2]).normalized() * 0.02, f"Lock{c}_3")
    frozen = {k: (tuple(h), tuple(t), p) for k, (h, t, p) in full.items()}
    ba.bone_table = lambda: dict(frozen)
    ba._TABLE.clear()
    BONES.update(frozen)

    for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and o.modifiers]:
        ba.bake(o)  # bevels of the small boxes: a join keeps only the active object's modifiers
    counts = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH"}
    arm = ba.build_armature()
    own = {"Body", "Top_Varsity", "Bottom_Cargo"}
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:
        o.parent = arm
        md = o.modifiers.new("Armature", "ARMATURE")
        md.object = arm
        if o.name.startswith("Top_TeeGraphic"):
            ba.copy_nearest_weights(o, bpy.data.objects["Top_Varsity"])  # rides on the jacket surface
        elif o.name.startswith("Bottom_Pocket"):
            ba.copy_nearest_weights(o, bpy.data.objects["Bottom_Cargo"])
        elif o.name not in own:
            ba.assign_weights(o, arm)
        for b in frozen:  # every mesh carries every group, so the join keeps one consistent skin
            if b not in o.vertex_groups:
                o.vertex_groups.new(name=b)
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    body.name = body.data.name = "Gatta"
    for g in list(body.vertex_groups):
        if g.name not in frozen:
            body.vertex_groups.remove(g)

    ba.load_mocap(args.mocap)
    ba.make_actions(arm)
    os.makedirs(args.out_dir, exist_ok=True)
    path = os.path.join(args.out_dir, f"base-{args.base}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True, export_attributes=True,
                              export_skins=True, export_animations=True, export_animation_mode="NLA_TRACKS",
                              export_force_sampling=True, export_def_bones=False)
    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(args.out_dir, f"base-{args.base}.blend"))
    total = sum(v for k, v in counts.items() if not k.endswith("_Far"))
    report = {"base": args.base, "glb": path, "bytes": os.path.getsize(path), "triangles": total,
              "body_triangles": counts.get("Body"), "lock_triangles": counts.get("Locks"), "scale": round(scale, 4),
              "head_fit": fit, "bones": len(frozen), **lock_stats,
              "top": sorted(counts.items(), key=lambda kv: -kv[1])[:8]}
    print("BASE_REPORT " + json.dumps(report))


if __name__ == "__main__":
    main()
