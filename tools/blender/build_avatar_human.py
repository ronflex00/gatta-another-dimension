"""
Shipped avatar (phase 6): Gatta built on the MPFB2 / MakeHuman base chosen by Gatta on the comparison
board (tools/blender/base_compare.py), finished and stylised for our cel-shaded world.

    # 1. once, with the MPFB2 extension and the MakeHuman system assets installed in a Blender profile:
    #    exports the base (body, eyes, skin weights on our bones, joints) to ~/.cache/gatta-avatar/
    BLENDER_USER_RESOURCES=<profile> blender -b -P tools/blender/build_avatar_human.py -- --make-base
    # 2. the avatar (plain Blender, no extension needed once the base is cached)
    blender -b --factory-startup -P tools/blender/build_avatar_human.py -- --out-dir DIR \
        [--style 1|2|3] [--clips-json src/game/avatar/avatarClips.json] [--mocap DIR] [--save-blend]

Over the comparison build: face stylised toward anime (bigger eyes, crisp iris, marked brows, face normals
smoothed toward a simple volume so the toon ramp draws 2-3 clean shadow shapes), skin-coloured eye backs
for the blink, rounded varsity shoulders, rib collar / cuffs / hem lofted from straight cuts (clean
stripes, fabric thickness), cargo hem with a lip and stacked folds, drawn fold lines (elbows, knees, cargo,
sides), front placket with snaps, hidden faces removed (body under the clothes and the scalp), garments
decimated to stay under 30k triangles, basketball poses scaled to the new body.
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

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import base_compare as bc  # noqa: E402
import build_avatar as ba  # noqa: E402
import retarget  # noqa: E402
import numpy as np  # noqa: E402

retarget.TOE_OUT_MAX = math.radians(7)  # Gatta stands with his feet nearly parallel
# feet under our hips (the performers walk on a narrow track), knees over the toes, a relaxed idle stance
retarget.TRACK = {"gain": 0.4, "min_half": 0.095}
retarget.KNEE_OVER_TOES = True
retarget.LEVEL_FEET = True
retarget.IDLE_STANCE = {"half": 0.12, "stagger": 0.05, "toe": math.radians(7), "shift": 0.02, "reach": 0.99,
                         "behind": 0.04, "lean": math.radians(3)}

CACHE_DIR = os.path.expanduser("~/.cache/gatta-avatar")
BASE_BLEND = os.path.join(CACHE_DIR, "mpfb-base.blend")
BASE_JSON = os.path.join(CACHE_DIR, "mpfb-base.json")
HEAD_SCALE = 1.08
LOCK_COUNT = 60
# The face in front of the ears (m from the front of the eyeballs, half width): kept at full resolution.
FACE_FRONT = {"depth": 0.075, "half_width": 0.105}
SHOULDER_ROUND = {"radius": 0.16, "push": 0.042, "smooth": 14}
ARM_DOWN = 26  # degrees: MPFB's A-pose arms lowered toward a relaxed stance before the base is cached
BUDGET = {"triangles": 30000, "bytes": 4 * 1024 * 1024}

# Face stylisation levels (see the close-ups in docs/screenshots/phase-6/avatar-final/)
STYLES = {
    1: dict(eye=1.0, iris=0.56, normals=0.35, brow=0.0058, lash=0.0017, nose=1.0),
    2: dict(eye=1.13, iris=0.6, normals=0.65, brow=0.0068, lash=0.002, nose=1.0),
    3: dict(eye=1.25, iris=0.64, normals=0.85, brow=0.0076, lash=0.0023, nose=0.9),
}
DEFAULT_STYLE = 2

SKIN = bc.SKIN
LIPS = "#47271D"
WOOL_FOLD = "#3A3A47"
# Top and bottom in one value range (2026-12-18): off-white sleeves instead of paper white, a dark olive
# cargo light enough for its tones and folds to read at dusk (sleeve / cargo luminance ~5 instead of 18).
SLEEVE = "#D3C4AE"
RIB = "#DDD0BC"
SLEEVE_FOLD = "#B3A28B"
CARGO = "#575A46"
CARGO_FOLD = "#3C3F31"
CARGO_LIP = "#4B4E3D"
CARGO_POCKET = "#4D503F"
SNAP = "#C9C3B9"  # one step off METAL: the glasses frame and the snaps stay separate materials
SHOE_STRIPE = "#EE3E43"
# Streetwear sneaker for a 1.80 m young man: about 28.5 cm long (EU 44-45), a chunky 3.4 cm sole.
SNEAKER = {"length": 0.29, "sole": 0.034, "pad": 0.012, "toe_h": 0.074}  # one step off the chest patch so the two materials stay separate


# ---------------------------------------------------------------------------- base cache

def make_base():
    """MPFB2 human -> cached .blend (body + eyes with our bone weights) and .json (joints, lip vertices)."""
    bc.clear_scene()
    body, eyes, S, _, lip_verts = bc.load_mpfb(arm_down=ARM_DOWN)
    os.makedirs(CACHE_DIR, exist_ok=True)
    blocks = {body, *eyes.values()}
    bpy.data.libraries.write(BASE_BLEND, blocks, fake_user=True)
    with open(BASE_JSON, "w") as fh:
        json.dump({"joints": {k: [list(h), list(t)] for k, (h, t) in S.items()}, "lips": sorted(lip_verts)}, fh)
    print(f"BASE_CACHE {BASE_BLEND} {BASE_JSON}")


def load_base():
    if not (os.path.exists(BASE_BLEND) and os.path.exists(BASE_JSON)):
        sys.exit("No cached MPFB base: run this script once with --make-base (see docs/character-pipeline.md).")
    with bpy.data.libraries.load(BASE_BLEND) as (src, dst):
        dst.objects = [n for n in src.objects if n in ("Body", "EyeSrc_1", "EyeSrc_-1")]
    for ob in dst.objects:
        ba.link(ob)
    with open(BASE_JSON) as fh:
        data = json.load(fh)
    S = {k: (Vector(h), Vector(t)) for k, (h, t) in data["joints"].items()}
    body = bpy.data.objects["Body"]
    eyes = {1: bpy.data.objects["EyeSrc_1"], -1: bpy.data.objects["EyeSrc_-1"]}
    return body, eyes, S, set(data["lips"])


def bone_weights(body, bones):
    """Per vertex {bone: weight} from the body's vertex groups (only our bones)."""
    names = {g.index: g.name for g in body.vertex_groups}
    out = []
    for v in body.data.vertices:
        ws = {names[g.group]: g.weight for g in v.groups if names[g.group] in bones and g.weight > 0}
        tot = sum(ws.values())
        out.append({k: w / tot for k, w in ws.items()} if tot > 0 else {"Hips": 1.0})
    return out


# ---------------------------------------------------------------------------- face

def eye_info(eyes):
    info = {}
    for side, eye in eyes.items():
        pts = [v.co for v in eye.data.vertices]
        c = sum(pts, Vector()) / len(pts)
        info[side] = (c, max((p - c).length for p in pts))
    return info


def scale_head(body, eyes, weights, table, k):
    """Anime proportion: the head a little bigger than the scan's, scaled about the base of the skull,
    blended through the neck by the Head weight. The Head bone's tail follows the new skull top."""
    if k == 1.0:
        return
    pivot = table["Head"][0]
    for v in body.data.vertices:
        f = weights[v.index].get("Head", 0.0)
        if f > 0:
            v.co = pivot + (v.co - pivot) * (1 + (k - 1) * f)
    for eye in eyes.values():
        for v in eye.data.vertices:
            v.co = pivot + (v.co - pivot) * k
    h, t, parent = table["Head"]
    table["Head"] = (h, Vector((t.x, t.y, max(v.co.z for v in body.data.vertices))), parent)


def enlarge_eyes(body, eyes, scale):
    """Bigger eyes, anime-style: the eyeball and the lids around it scale about the eye centre, with a
    smooth falloff so the brow, cheek and nose keep their shape."""
    if scale == 1.0:
        return
    for side, (c, r) in eye_info(eyes).items():
        R = 2.6 * r
        for v in body.data.vertices:
            d = (v.co - c).length
            if d < R:
                f = (1 - (d / R) ** 2) ** 2
                v.co = c + (v.co - c) * (1 + (scale - 1) * f)
        for v in eyes[side].data.vertices:
            v.co = c + (v.co - c) * scale


def soften_nose(body, weights, amount):
    """Pulls the tip of the nose slightly back toward the face (style 3 only)."""
    if amount >= 1.0:
        return
    head = [v for i, v in enumerate(body.data.vertices) if weights[i].get("Head", 0) > 0.9]
    front = min(v.co.y for v in head)
    for v in head:
        depth = v.co.y - front
        if depth < 0.02 and abs(v.co.x) < 0.025:
            k = (1 - depth / 0.02) * (1 - abs(v.co.x) / 0.025)
            v.co.y += (1 - amount) * 0.02 * k


def smoothed_head_normals(body):
    """Reference for the anime face shading, taken on the full-resolution head before it is decimated:
    each vertex with its normal on a heavily smoothed copy of the head, its own normal and its Head
    weight. The toon ramp then draws a few large, clean shadow shapes instead of every small relief."""
    from mathutils.kdtree import KDTree
    head = body.vertex_groups.get("Head")
    wh = [0.0] * len(body.data.vertices)
    for v in body.data.vertices:
        for g in v.groups:
            if head and g.group == head.index:
                wh[v.index] = g.weight
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    movable = [v for v in bm.verts if wh[v.index] > 0.05 and not v.is_boundary]
    for _ in range(30):
        bmesh.ops.smooth_vert(bm, verts=movable, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    ref = [(v.co.copy(), bm.verts[v.index].normal.copy(), v.normal.copy(), wh[v.index]) for v in body.data.vertices]
    bm.free()
    kd = KDTree(len(ref))
    for i, (co, _, _, _) in enumerate(ref):
        kd.insert(co, i)
    kd.balance()
    return kd, ref


def face_normals(body, reference, blend, face_front):
    """Custom normals on the head from the full-resolution reference: the face blends its own normals
    toward the smoothed ones by `blend` (the stylisation level), the rest of the head (cheeks behind the
    face, ears, under the locks) takes the smoothed ones, so the decimated parts never shade in facets.
    Fades out through the neck with the Head weight."""
    kd, ref = reference
    normals = []
    for v in body.data.vertices:
        _, i, _ = kd.find(v.co)
        _, smooth, own, wh = ref[i]
        k = (blend + (1 - blend) * (1 - face_front(v))) * min(1.0, wh * 1.2)
        normals.append((own * (1 - k) + smooth * k).normalized())
    body.data.normals_split_custom_set_from_vertices(normals)


def face(body, eyes, M, Minv, style):
    """Anime eyes on the real eyeballs (big crisp iris, pupil, two highlights, upper lash line), a
    skin-coloured eye back revealed by the blink, brows fitted to the brow ridge."""
    white = ba.mat("face_white", "#F1E9DE")
    iris = ba.mat("face_iris", "#3A2414")
    iris_ring = ba.mat("face_iris_ring", "#1E120A")
    pupil = ba.mat("face_pupil", "#0B0807")
    shine = ba.mat("face_shine", "#FFFFFF")
    dark = ba.mat("face_line", "#120C09")
    lid = ba.mat("face_lid", "#4E2C1F")
    info = eye_info(eyes)
    for side, eye in eyes.items():
        c, r = info[side]
        eye.name = eye.data.name = f"Face_EyeWhite_{side}"
        eye.data.materials.clear()
        eye.data.materials.append(white)
        n = Vector((0, -1, 0))
        rot = ba.look_rot(n)
        ip = c + n * (r * 0.93)
        ri = r * style["iris"]
        ba.ellipsoid(f"Face_IrisRing_{side}", ip - n * 0.0003, (ri * 1.06, ri * 0.3, ri * 1.13), iris_ring, rot, segs=(14, 5))
        ba.ellipsoid(f"Face_Iris_{side}", ip, (ri, ri * 0.32, ri * 1.08), iris, rot, segs=(14, 6))
        ba.ellipsoid(f"Face_Pupil_{side}", ip + n * (ri * 0.22), (ri * 0.44, ri * 0.14, ri * 0.5), pupil, rot, segs=(10, 5))
        ba.ellipsoid(f"Face_Shine_{side}", ip + n * (ri * 0.36) + Vector((0.3 * ri * side, 0, 0.42 * ri)), (ri * 0.27, ri * 0.08, ri * 0.27), shine, rot, segs=(7, 4))
        ba.ellipsoid(f"Face_Shine2_{side}", ip + n * (ri * 0.36) + Vector((-0.32 * ri * side, 0, -0.4 * ri)), (ri * 0.13, ri * 0.05, ri * 0.13), shine, rot, segs=(6, 4))
        # eye back (Head bone): hidden inside the eyeball, shows as a closed lid when the blink squashes it
        ba.ellipsoid(f"Face_EyeBack_{side}", c + Vector((0, 0.0015, 0)), (r * 0.97, r * 0.97, r * 0.97), lid, segs=(10, 6))
        ba.EYE_ANCHORS[side] = c + Vector((0, -r, r * 0.45))
    bm = bmesh.new()
    bm.from_mesh(body.data)
    for side, (c, r) in info.items():
        rim = [e for e in bm.edges if e.is_boundary and all((v.co - c).length < r * 1.9 for v in e.verts)]
        upper = sorted({v.co.copy().freeze() for e in rim for v in e.verts if v.co.z > c.z + r * 0.05}, key=lambda p: p.x * side)
        if len(upper) >= 3:
            pts = [Vector(p) + Vector((0, -0.0012, 0.0006)) for p in upper]
            w = style["lash"]
            # thicker toward the outer corner, with a small flick: the anime upper lash
            ba.tube_obj(f"Face_LashLine_{side}", pts, lambda t: w * (0.55 + 0.6 * t ** 1.3) * (1 - 0.35 * max(0.0, t - 0.92) / 0.08), dark, sides=5, flatten=0.6)
    bm.free()
    for side, (c, r) in info.items():
        ex = (M @ c).x
        xs = [ex - 0.027 * side, ex - 0.011 * side, ex + 0.009 * side, ex + 0.027 * side]
        zs = [ba.EYE_Z + dz for dz in (0.025, 0.033, 0.035, 0.0285)]
        try:
            pts = ba.surface_curve(bc.CANON["head"], list(zip(xs, zs)), 0.0034)
        except RuntimeError:
            continue
        pts = [Minv @ p for p in pts]
        w = style["brow"]
        ba.tube_obj(f"Face_Brow_{side}", pts, lambda t: w * (1 - 0.5 * t ** 1.4) * (0.8 + 0.2 * min(1, t * 4)), dark, sides=5, flatten=0.5)


# ---------------------------------------------------------------------------- garments

def dominant(ws):
    return max(ws, key=ws.get)


def deform_dominant(bm, ob):
    """bmesh vertex -> dominant bone name, from the deform layer."""
    dl = bm.verts.layers.deform.active
    names = {g.index: g.name for g in ob.vertex_groups}
    out = {}
    for v in bm.verts:
        d = v[dl] if dl else {}
        out[v] = names.get(max(d.keys(), key=lambda k: d[k]), "Hips") if d else "Hips"
    return out


def cut(ob, plane_co, plane_no, face_ok):
    """Straight opening: removes the part of the faces selected by face_ok on the +plane_no side."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    dom = deform_dominant(bm, ob)
    faces = [f for f in bm.faces if face_ok(f, dom)]
    verts = list({v for f in faces for v in f.verts})
    edges = list({e for f in faces for e in f.edges})
    bmesh.ops.bisect_plane(bm, geom=verts + edges + faces, plane_co=plane_co, plane_no=plane_no, clear_outer=True, dist=1e-5)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def boundary_loops(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    adj = {}
    for e in bm.edges:
        if e.is_boundary:
            a, b = e.verts
            adj.setdefault(a, []).append(b)
            adj.setdefault(b, []).append(a)
    seen, loops = set(), []
    for v0 in adj:
        if v0 in seen:
            continue
        loop, prev, cur = [v0], None, v0
        seen.add(v0)
        while True:
            nxt = [w for w in adj[cur] if w is not prev and w not in seen]
            if not nxt:
                break
            prev, cur = cur, nxt[0]
            seen.add(cur)
            loop.append(cur)
        loops.append([v.co.copy() for v in loop])
    bm.free()
    return [lp for lp in loops if len(lp) > 6]


def resample_loop(pts, n, smooth=3):
    """Closed polyline -> n points evenly spaced by arc length, lightly smoothed."""
    seg = [(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))]
    lens = [(b - a).length for a, b in seg]
    total = sum(lens)
    out, acc, k = [], 0.0, 0
    for i in range(n):
        target = total * i / n
        while acc + lens[k] < target:
            acc += lens[k]
            k += 1
        a, b = seg[k]
        out.append(a.lerp(b, (target - acc) / max(lens[k], 1e-9)))
    for _ in range(smooth):
        out = [(out[i - 1] + out[i] * 2 + out[(i + 1) % n]) / 4 for i in range(n)]
    return out


def rib_band(name, ring, axis, w, body_bvh, snug, stripes, rib_m, stripe_m, n, bulge=0.0025, tuck=0.004):
    """Knit band lofted from a garment's straight opening (ring A) to the body (ring B, `snug` off the skin,
    w further along `axis`): rows are parallel to the opening, so the stripes are clean; tucked lips under
    the garment edge and at the opening give the fabric its thickness. stripes = [(from, to)] in metres
    from the opening."""
    A = resample_loop(ring, n)
    rows_d = sorted({0.0, w, w * 0.5, *[w - s for st in stripes for s in st]})
    out_n, B = [], []
    for p in A:
        q = p + axis * w
        loc, nrm, _, _ = body_bvh.find_nearest(q, 0.12)
        if loc is None:
            B.append(q)
            out_n.append((p - q).normalized())
            continue
        B.append(loc + nrm * snug)
        out_n.append(nrm)
    # the opening is as clean as the cut: B on the plane w past A's, relaxed along the ring
    a_mid = sum(A, Vector()) / n
    for i in range(n):
        B[i] -= axis * (B[i] - (a_mid + axis * w)).dot(axis)
    for _ in range(4):
        B = [(B[i - 1] + B[i] * 2 + B[(i + 1) % n]) / 4 for i in range(n)]
        out_n = [(out_n[i - 1] + out_n[i] * 2 + out_n[(i + 1) % n]).normalized() for i in range(n)]
    bm = bmesh.new()
    rows = []
    a_in = [bm.verts.new(A[i] - out_n[i] * tuck - axis * tuck) for i in range(n)]
    rows.append((a_in, None))
    for d in rows_d:
        t = d / w
        rows.append(([bm.verts.new(A[i].lerp(B[i], t) + out_n[i] * bulge * math.sin(math.pi * t)) for i in range(n)], d))
    rows.append(([bm.verts.new(B[i] - out_n[i] * tuck) for i in range(n)], None))
    mats = [rib_m, stripe_m]

    def is_stripe(d0, d1):
        mid = w - (d0 + d1) / 2
        return any(a <= mid <= b for a, b in stripes)

    for k in range(len(rows) - 1):
        r0, d0 = rows[k]
        r1, d1 = rows[k + 1]
        m = 1 if (d0 is not None and d1 is not None and is_stripe(d0, d1)) else 0
        for i in range(n):
            f = bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i]))
            f.material_index = m
            f.smooth = True
    bm.normal_update()
    # outward-facing: the middle row's normals must point away from the body
    mid = rows[len(rows) // 2][0]
    score = sum(v.normal.dot(out_n[i]) for i, v in enumerate(mid))
    if score < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = ba.link(bpy.data.objects.new(name, me))
    for m in mats:
        ob.data.materials.append(m)
    return ob


def decimate(ob, ratio, group=None):
    """Collapse decimation, mirrored in X; with `group`, the collapses go to that group's heavy
    vertices first (weight 0 = keep the detail)."""
    if ratio >= 1.0:
        return
    md = ob.modifiers.new("Decimate", "DECIMATE")
    md.ratio = ratio
    if group:
        md.vertex_group = group
        md.vertex_group_factor = 1.0
    md.use_symmetry = True
    md.symmetry_axis = "X"
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier=md.name)


def round_shoulders(ob, J):
    """Varsity shoulders follow the body: around each shoulder joint the surface is pulled in where it
    faces up-and-out (the corner of the ledge) and relaxed, so the jacket slopes from the collar into the
    sleeve instead of making a square shoulder."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    cap = []
    for v in bm.verts:
        if v.is_boundary:
            continue
        for s, sx in (("L", 1), ("R", -1)):
            a = J[f"UpperArm_{s}"][0]
            d = v.co - a
            if d.length < SHOULDER_ROUND["radius"] and v.co.z > a.z - 0.06:
                corner = Vector((0.75 * sx, 0, 0.66)).normalized()
                k = (1 - d.length / SHOULDER_ROUND["radius"]) * max(0.0, v.normal.dot(corner)) ** 1.5
                v.co -= v.normal * SHOULDER_ROUND["push"] * k
                cap.append(v)
    for _ in range(SHOULDER_ROUND["smooth"]):
        bmesh.ops.smooth_vert(bm, verts=cap, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(ob.data)
    bm.free()


def iso_cut(bm, field, level):
    """Splits the faces of bm along the iso-line field == level (field: BMVert -> float, extended to
    the new vertices), so a material boundary can follow a smooth curve instead of the mesh edges."""
    crossing = [e for e in bm.edges if (field[e.verts[0]] - level) * (field[e.verts[1]] - level) < 0]
    new_verts = set()
    for e in crossing:
        a, b = e.verts
        t = (level - field[a]) / (field[b] - field[a])
        _, v = bmesh.utils.edge_split(e, a, t)
        field[v] = level
        new_verts.add(v)
    for f in list({f for v in new_verts for f in v.link_faces}):
        on = [v for v in f.verts if v in new_verts]
        if len(on) == 2 and not any(e for e in on[0].link_edges if e.other_vert(on[0]) is on[1]):
            try:
                bmesh.utils.face_split(f, on[0], on[1])
            except ValueError:
                pass
    return new_verts


def sleeve_seam(ob, is_arm, smooth=40):
    """Set-in seam between the wool body and the leather sleeves along the arm's skin-weight boundary
    (iso-line of the smoothed arm weight at 0.5), so the seam is a smooth curve around the armhole."""
    mats = [m.name for m in ob.data.materials]
    wool, sleeve = mats.index("toon_varsity_wool"), mats.index("toon_top_sleeve")
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    dl = bm.verts.layers.deform.active
    names = {g.index: g.name for g in ob.vertex_groups}
    field = {}
    for v in bm.verts:
        s = "L" if v.co.x >= 0 else "R"
        field[v] = sum(w for g, w in v[dl].items() if is_arm(names.get(g, ""), s))
    for _ in range(smooth):
        field = {v: 0.5 * field[v] + 0.5 * sum(field[e.other_vert(v)] for e in v.link_edges) / max(1, len(v.link_edges)) for v in bm.verts}
    iso_cut(bm, field, 0.5)
    for f in bm.faces:
        f.material_index = sleeve if sum(field[v] for v in f.verts) / len(f.verts) > 0.5 else wool
    bm.to_mesh(ob.data)
    bm.free()


def stack_folds(ob, J, ankle):
    """Cargo stacking above the hem: the bottom of each leg is subdivided once and rippled (diagonal
    waves around the leg), so the silhouette breaks like heavy cotton gathering on a sneaker."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    near = [e for e in bm.edges if all(v.co.z < ankle["L"].z + 0.16 for v in e.verts)]
    bmesh.ops.subdivide_edges(bm, edges=near, cuts=1, use_grid_fill=True)
    bm.normal_update()
    for v in bm.verts:
        s = "L" if v.co.x >= 0 else "R"
        h = v.co.z - ankle[s].z
        if h < 0.16 and not v.is_boundary:
            axis_pt = J[f"LowerLeg_{s}"][0].lerp(J[f"LowerLeg_{s}"][1], 0.9)
            ang = math.atan2(v.co.y - axis_pt.y, v.co.x - axis_pt.x)
            env = max(0.0, 1 - max(0.0, h - 0.06) / 0.1)
            v.co += v.normal * 0.0045 * env * (0.5 + 0.5 * math.sin(h / 0.045 * math.tau + 2 * ang))
    bm.to_mesh(ob.data)
    bm.free()


def surface_line(name, bvh, pts, width, material, lift=0.0018):
    """Ink line drawn on a garment: each point is the hit of a ray from outside toward the limb axis."""
    out = []
    for origin, direction in pts:
        hit = bvh.ray_cast(origin, direction, 0.6)
        if hit[0] is not None:
            out.append(hit[0] + hit[1] * lift)
    if len(out) < 3:
        return None
    return ba.tube_obj(name, out, lambda t: width * (0.35 + 0.65 * math.sin(math.pi * t)), material, sides=4, flatten=0.35)


def ring_frame(a, b, front):
    u = (b - a).normalized()
    f = (front - u * front.dot(u)).normalized()
    return u, f, u.cross(f)


def limb_arc(a, b, t, front, a0, a1, along, n=7, reach=0.3):
    """Rays aimed at points of the limb axis (a->b at fraction t), from directions between angles a0 and a1
    (radians) around `front`; along(angle) shifts each point along the limb (V and zig-zag shapes)."""
    u, f, s = ring_frame(a, b, front)
    centre = a.lerp(b, t)
    rays = []
    for k in range(n):
        ang = a0 + (a1 - a0) * k / (n - 1)
        d = f * math.cos(ang) + s * math.sin(ang)
        p = centre + u * along(ang)
        rays.append((p + d * reach, -d))
    return rays


def fold_lines(J, jacket, cargo, ankle, hem_z):
    dg = bpy.context.evaluated_depsgraph_get()
    jb, cb = BVHTree.FromObject(jacket, dg), BVHTree.FromObject(cargo, dg)
    sleeve_m, wool_m, cargo_m = ba.mat("top_sleeve_fold", SLEEVE_FOLD), ba.mat("top_wool_fold", WOOL_FOLD), ba.mat("bottom_cargo_fold", CARGO_FOLD)
    lines = []
    fwd, back = Vector((0, -1, 0)), Vector((0, 1, 0))
    for s, sx in (("L", 1), ("R", -1)):
        e0, e1 = J[f"UpperArm_{s}"][0], J[f"LowerArm_{s}"][1]
        el = J[f"LowerArm_{s}"][0]
        t_el = (el - e0).length / (e1 - e0).length
        # elbow crook: two short V-shaped creases
        for k, (dt, a0, a1) in enumerate(((-0.03, -0.9, 0.7), (0.035, -0.6, 0.9))):
            rays = limb_arc(e0, e1, t_el + dt, fwd + Vector((-0.4 * sx, 0, 0)), a0, a1, lambda ang: 0.012 * abs(ang))
            lines.append((f"Top_SleeveFold_{s}_{k}", jb, rays, 0.0016, sleeve_m, jacket))
        # gathers just above the cuff
        for k, (dt, a0, a1) in enumerate(((0.84, -1.2, 0.2), (0.8, 0.4, 1.6))):
            rays = limb_arc(e0, e1, dt, fwd, a0, a1, lambda ang: 0.01 * math.sin(3 * ang))
            lines.append((f"Top_CuffFold_{s}_{k}", jb, rays, 0.0013, sleeve_m, jacket))
        # knee back: two creases
        k0, k1 = J[f"UpperLeg_{s}"][0], J[f"LowerLeg_{s}"][1]
        kn = J[f"LowerLeg_{s}"][0]
        t_kn = (kn - k0).length / (k1 - k0).length
        for k, (dt, a0, a1) in enumerate(((-0.02, -0.8, 0.8), (0.025, -0.6, 0.6))):
            rays = limb_arc(k0, k1, t_kn + dt, back, a0, a1, lambda ang: -0.012 * abs(ang))
            lines.append((f"Bottom_KneeFold_{s}_{k}", cb, rays, 0.0018, cargo_m, cargo))
        # knee front: one soft crease
        rays = limb_arc(k0, k1, t_kn - 0.04, fwd, -0.7, 0.7, lambda ang: -0.01 * abs(ang))
        lines.append((f"Bottom_KneeFront_{s}", cb, rays, 0.0015, cargo_m, cargo))
        # stacked cargo above the sneaker: zig-zag creases
        a, b = J[f"LowerLeg_{s}"][0], J[f"LowerLeg_{s}"][1]
        for k, h in enumerate((0.075, 0.11)):
            t = (a.z - (ankle[s].z + h)) / (a.z - b.z)
            rays = limb_arc(a, b, t, fwd + Vector((0.5 * sx, 0, 0)), -1.6, 1.6, lambda ang, k=k: 0.012 * math.sin(3 * ang + k), n=9)
            lines.append((f"Bottom_StackFold_{s}_{k}", cb, rays, 0.0017, cargo_m, cargo))
        # jacket front: drape from the armpit toward the waist
        top = J[f"UpperArm_{s}"][0]
        for k, dx in enumerate((0.035, 0.065)):
            rays = []
            for j in range(6):
                t = j / 5
                x = sx * (abs(top.x) - dx - 0.05 * t)
                z = top.z - 0.08 - (top.z - 0.08 - (hem_z + 0.12)) * t * (0.75 if k else 1.0)
                rays.append((Vector((x, -0.5, z)), Vector((0, 1, 0))))
            lines.append((f"Top_WoolFold_{s}_{k}", jb, rays, 0.0014, wool_m, jacket))
    made = []
    for name, bvh, rays, width, m, garment in lines:
        ob = surface_line(name, bvh, rays, width, m)
        if ob is not None:
            made.append((ob, garment))
    return made


# Cargo volume: least distance (m) from the leg axis, by position along it (0 hip, 1 knee, 2 ankle).
CARGO_RADIUS = ((0.15, 0.11), (0.6, 0.104), (1.0, 0.093), (1.5, 0.088), (2.0, 0.083))
CARGO_EASE = 0.012  # m of ease over the skin wherever the leg is already thicker than the profile
THIGH_EASE = 0.028  # m of ease at the top of the thigh, fading to CARGO_EASE by the knee: a fuller cargo there
CARGO_DROP = 0.025  # m the hem comes down over the sneaker
INSEAM = 0.01  # m: the two legs stay apart at the crotch


def leg_axis(J, s):
    return [J[f"UpperLeg_{s}"][0], J[f"LowerLeg_{s}"][0], J[f"Foot_{s}"][0]]


def axis_point(pts, p):
    """Nearest point of the hip-knee-ankle polyline to p, and its parameter (0 hip, 1 knee, 2 ankle)."""
    best = None
    for k in range(2):
        a, b = pts[k], pts[k + 1]
        d = b - a
        t = max(0.0, min(1.0, (p - a).dot(d) / d.length_squared))
        c = a + d * t
        dist = (p - c).length
        if best is None or dist < best[0]:
            best = (dist, c, k + t)
    return best[1], best[2]


def profile(u):
    pts = CARGO_RADIUS
    if u <= pts[0][0]:
        return pts[0][1]
    for (u0, r0), (u1, r1) in zip(pts, pts[1:]):
        if u <= u1:
            return r0 + (r1 - r0) * (u - u0) / (u1 - u0)
    return pts[-1][1]


def amplify_cargo(ob, J, ankle):
    """A loose streetwear cargo instead of a second skin: every leg vertex is pushed out from the leg
    axis to at least the CARGO_RADIUS profile (straight, wide leg), the hem comes down over the sneaker,
    the waist under the jacket stays as it was, and the legs never cross the midline."""
    axes = {s: leg_axis(J, s) for s in ("L", "R")}
    knee_z = {s: J[f"LowerLeg_{s}"][0].z for s in ("L", "R")}
    for v in ob.data.vertices:
        s = "L" if v.co.x >= 0 else "R"
        side = 1 if s == "L" else -1
        c, u = axis_point(axes[s], v.co)
        w = max(0.0, min(1.0, (u - 0.05) / 0.25))
        w = w * w * (3 - 2 * w)  # the waist and the seat keep the body's shape
        r = v.co - c
        if r.length < 1e-6 or w == 0:
            continue
        ease = CARGO_EASE + (THIGH_EASE - CARGO_EASE) * max(0.0, min(1.0, (1.0 - u) / 0.7))
        want = max(r.length + ease, profile(u))
        p = c + r.normalized() * (r.length + (want - r.length) * w)
        if side * p.x < INSEAM:
            p.x = side * INSEAM
        # lengthen the lower leg so the hem falls on the sneaker
        if p.z < knee_z[s]:
            top, bot = knee_z[s], ankle[s].z + 0.03
            f = (top - (bot - CARGO_DROP)) / (top - bot)
            p.z = top - (top - p.z) * f
        v.co = p


def smooth_leg_weights(ob, J):
    """The cargo bends at the knee over a wide, even band: weights from the position along the leg instead
    of the skin's own (thin, uneven at the knee), so the loose cloth neither pinches nor twists there."""
    groups = {g.name: g for g in ob.vertex_groups}
    axes = {s: leg_axis(J, s) for s in ("L", "R")}
    for v in ob.data.vertices:
        s = "L" if v.co.x >= 0 else "R"
        up, lo = groups.get(f"UpperLeg_{s}"), groups.get(f"LowerLeg_{s}")
        if up is None or lo is None:
            continue
        have = {ob.vertex_groups[g.group].name: g.weight for g in v.groups}
        leg = have.get(f"UpperLeg_{s}", 0.0) + have.get(f"LowerLeg_{s}", 0.0)
        if leg < 1e-4:
            continue
        _, u = axis_point(axes[s], v.co)
        t = max(0.0, min(1.0, (u - 0.82) / 0.36))
        t = t * t * (3 - 2 * t)
        up.add([v.index], leg * (1 - t), "REPLACE")
        lo.add([v.index], leg * t, "REPLACE")


def dress(body, weights, J, style):
    """Varsity jacket and cargo pants grown from the body surface with straight openings and knit ribs,
    sneakers lofted around the feet. Returns (garments, (object, weight source) pairs, hidden body ids)."""
    V = [v.co.copy() for v in body.data.vertices]
    hip_z = J["UpperLeg_L"][0].z
    hem_z = hip_z + 0.03
    waist_z = hip_z + 0.11
    neck_z = J["Neck"][0].z + 0.012
    chest_mid = J["Chest"][0].lerp(J["Chest"][1], 0.5).z
    ankle = {s: J[f"Foot_{s}"][0] for s in ("L", "R")}
    arm_bones = ("Shoulder", "UpperArm", "LowerArm")
    leg_bones = ("UpperLeg", "LowerLeg")
    side_of = lambda i: "L" if V[i].x >= 0 else "R"

    def forearm_t(p, s):
        return bc.seg_t(p, J[f"LowerArm_{s}"][0], J[f"Hand_{s}"][0])

    def cuff_t(s):
        a, b = J[f"LowerArm_{s}"][0], J[f"Hand_{s}"][0]
        return 1 - 0.035 / (b - a).length  # sleeve opening 3.5 cm above the wrist

    jacket, cargo, shoes = set(), set(), set()
    for i, ws in enumerate(weights):
        top = dominant(ws)
        z = V[i].z
        s = side_of(i)
        if top in ("Hips", "Spine", "Chest") or top.startswith(arm_bones) or top == "Neck":
            if z >= hem_z and not (top == "Neck" and z > neck_z) and not (top.startswith("LowerArm") and forearm_t(V[i], s) > cuff_t(s)):
                jacket.add(i)
        if top == "Hips" or top.startswith(leg_bones):
            if z <= waist_z and z >= ankle[s].z + 0.03:
                cargo.add(i)
        if top.startswith("Foot") or (top.startswith("LowerLeg") and z < ankle[s].z + 0.03):
            shoes.add(i)

    def is_sleeve(i):
        top = dominant(weights[i])
        if not top.startswith(arm_bones):
            return False
        s = side_of(i)
        a, b = J[f"UpperArm_{s}"][0], J[f"UpperArm_{s}"][1]
        return (V[i] - a).dot((b - a).normalized()) > -0.012

    def jacket_offset(i, p, n):
        if is_sleeve(i):
            return 0.014
        if p.z < hem_z + 0.07:
            return 0.024 - 0.004 * max(0.0, (hem_z + 0.07 - p.z) / 0.07)  # blouses into the hem rib
        if p.z > neck_z - 0.03 and abs(p.x) < 0.1:
            return 0.012
        return 0.023

    def jacket_mat(c, ids):
        if sum(is_sleeve(i) for i in ids) * 2 > len(ids):
            return ("top_sleeve", SLEEVE)
        return ("varsity_wool", ba.INK)

    def cargo_offset(i, p, n):
        top = dominant(weights[i])
        s = side_of(i)
        inner = n.x * (1 if s == "L" else -1) < -0.35
        if top.startswith("LowerLeg"):
            near = (p.z - ankle[s].z - 0.03) / 0.08
            base = 0.046 if near > 1 else 0.022 + 0.024 * max(0.0, near)
            return base * (0.6 if inner else 1.0)
        if p.z > hem_z + 0.03:
            return 0.006
        if p.z > hem_z - 0.015:
            return 0.015
        if top.startswith("UpperLeg"):
            return 0.014 if inner else 0.046
        return 0.012 if p.z < hip_z - 0.03 else 0.02

    jk = bc.shell(body, "Top_Varsity", jacket, jacket_offset, jacket_mat, smooth=5)
    cg = bc.shell(body, "Bottom_Cargo", cargo, cargo_offset, lambda c, ids: ("bottom_cargo", CARGO), smooth=6)
    amplify_cargo(cg, J, ankle)
    round_shoulders(jk, J)

    # straight openings where the ribs begin
    RIB_W = {"hem": 0.06, "cuff": 0.055, "collar": 0.026}
    torso = ("Hips", "Spine", "Chest")
    cut(jk, Vector((0, 0, hem_z + RIB_W["hem"])), Vector((0, 0, -1)),
        lambda f, dom: all(dom[v] in torso for v in f.verts) and all(v.co.z < hem_z + 0.14 for v in f.verts))
    neck_head, head_head = J["Neck"][0], J["Head"][0]
    collar_no = Vector((0, -0.35, 1)).normalized()
    cut(jk, Vector((0, neck_head.y, neck_z - 0.012)), collar_no,
        lambda f, dom: all(dom[v] in ("Neck", "Chest", "Shoulder_L", "Shoulder_R", "Spine") for v in f.verts)
        and all(v.co.z > chest_mid and abs(v.co.x) < 0.075 for v in f.verts))
    for s in ("L", "R"):
        a, b = J[f"LowerArm_{s}"][0], J[f"Hand_{s}"][0]
        d = (b - a).normalized()
        p = a.lerp(b, cuff_t(s)) - d * RIB_W["cuff"]
        cut(jk, p, d, lambda f, dom, s=s: all(dom[v].startswith(("LowerArm_" + s, "Hand_" + s)) for v in f.verts))
        cut(cg, Vector((0, 0, ankle[s].z + 0.045 - CARGO_DROP)), Vector((0, 0, -1)),
            lambda f, dom, s=s: all(dom[v] in (f"LowerLeg_{s}", f"Foot_{s}") for v in f.verts))

    decimate(jk, 0.5)
    sleeve_seam(jk, lambda bone, s: bone.startswith(("UpperArm_" + s, "LowerArm_" + s, "Hand_" + s)))
    decimate(cg, 0.55)
    stack_folds(cg, J, ankle)

    body_bvh = bc.bvh_from([body])
    rib_m, stripe_m = ba.mat("rib_cream", RIB), ba.mat("yellow", ba.YELLOW)
    extra = []
    for ring in boundary_loops(jk):
        c = sum(ring, Vector()) / len(ring)
        if c.z > chest_mid and abs(c.x) < 0.05:
            ob = rib_band("Top_RibCollar", ring, (head_head - neck_head).normalized(), RIB_W["collar"], body_bvh, 0.006,
                          [(0.009, 0.015)], rib_m, stripe_m, n=40)
        elif abs(c.x) > 0.2:
            s = "L" if c.x > 0 else "R"
            d = (J[f"Hand_{s}"][0] - J[f"LowerArm_{s}"][0]).normalized()
            ob = rib_band(f"Top_RibCuff_{s}", ring, d, RIB_W["cuff"], body_bvh, 0.011, [(0.014, 0.024)], rib_m, stripe_m, n=24)
        elif abs(c.x) < 0.05 and abs(c.z - hem_z - RIB_W["hem"]) < 0.03:
            ob = rib_band("Top_RibHem", ring, Vector((0, 0, -1)), RIB_W["hem"], body_bvh, 0.021, [(0.016, 0.027)], rib_m, stripe_m, n=56)
        else:
            print(f"RIB_SKIPPED loop centre {tuple(round(x, 3) for x in c)} ({len(ring)} vertices)")
            continue
        extra.append((ob, jk))
    lip_m = ba.mat("bottom_cargo_lip", CARGO_LIP)
    for ring in boundary_loops(cg):
        c = sum(ring, Vector()) / len(ring)
        if c.z < 0.3:
            s = "L" if c.x > 0 else "R"
            ob = rib_band(f"Bottom_Lip_{s}", ring, Vector((0, 0, -1)), 0.012, body_bvh, 0.03, [], lip_m, lip_m, n=36, bulge=0.001)
            extra.append((ob, cg))

    upper_m, sole_m, accent_m = ba.mat("shoe_upper", "#F4F1EA"), ba.mat("shoe_sole", "#EDE6D8"), ba.mat("shoe_accent", ba.INK)
    shoe_fit = {}
    for s, sign in (("L", 1), ("R", -1)):
        feet = [V[i] for i in shoes if side_of(i) == s]
        shoe_fit[s] = bc.sneaker_from_foot(s, sign, feet, ankle[s], upper_m, sole_m, accent_m, **SNEAKER)
        if s == "L":  # the sole's bottom line, ankle-relative, for the retarget's floor constraint
            _, ys, _, _ = shoe_fit[s]
            nst = len(ys)
            spring = lambda k: 0.012 * max(0.0, (k - (nst - 4)) / 3) ** 2
            retarget.SOLE_POINTS = [np.array([0.0, y - ankle[s].y, spring(k) - ankle[s].z]) for k, y in enumerate(ys)]
            # the foot lock holds the sole where it really touches: its heel, then the front end of the flat
            # bottom, the pivot of a rigid sneaker at push-off (the toe beyond is sprung up)
            flat = [p for k, p in enumerate(retarget.SOLE_POINTS) if spring(k) == 0.0]
            retarget.HEEL, retarget.BALL = flat[0], flat[-1]
        if os.environ.get("AVATAR_DEBUG"):
            _, ys, widths, _ = shoe_fit[s]
            print("SHOE", s, json.dumps({"length": round(ys[0] - ys[-1], 3), "width": round(2 * max(widths), 3)}))
    extra += details(J, jk, cg, shoe_fit, ankle, neck_z, hem_z)
    extra += fold_lines(J, jk, cg, ankle, hem_z)
    hidden = bc.erode(body, jacket | cargo, 2) | shoes
    return [jk, cg], extra, hidden


def details(J, jacket, cargo, shoe_fit, ankle, neck_z, hem_z):
    """Chest patch, front placket with snaps, cargo pockets and flaps, laces."""
    out = []
    dg = bpy.context.evaluated_depsgraph_get()
    jb, cb = BVHTree.FromObject(jacket, dg), BVHTree.FromObject(cargo, dg)
    red = ba.mat("top_red", "#EF3E43")  # one step off RED: the optimizer would merge it with the lens glint
    pocket = ba.mat("bottom_cargo_pocket", CARGO_POCKET)
    c = J["Chest"][0].lerp(J["Chest"][1], 0.55) + Vector((0.075, 0, 0))
    hit = jb.ray_cast(Vector((c.x, -1, c.z)), Vector((0, 1, 0)))
    if hit[0] is not None:
        out.append((ba.ellipsoid("Top_TeeGraphic_Patch", hit[0] + hit[1] * 0.002, (0.034, 0.003, 0.038), red, ba.look_rot(hit[1]), segs=(20, 8)), jacket))
    # placket: a seam line down the front and five snaps
    zs = [neck_z - 0.04 - (neck_z - 0.04 - (hem_z + 0.08)) * k / 9 for k in range(10)]
    rays = [(Vector((0, -0.6, z)), Vector((0, 1, 0))) for z in zs]
    line = surface_line("Top_Placket", jb, rays, 0.0016, ba.mat("top_wool_fold", WOOL_FOLD), lift=0.0015)
    if line is not None:
        out.append((line, jacket))
    snap = ba.mat("acc_snap", SNAP)
    for k in range(5):
        z = zs[1] + (zs[-2] - zs[1]) * k / 4
        hit = jb.ray_cast(Vector((0.012, -0.6, z)), Vector((0, 1, 0)))
        if hit[0] is not None:
            out.append((ba.ellipsoid(f"Top_Snap_{k}", hit[0] + hit[1] * 0.002, (0.0055, 0.002, 0.0055), snap, ba.look_rot(hit[1]), segs=(10, 4)), jacket))
    for s, sign in (("L", 1), ("R", -1)):
        a, b = J[f"UpperLeg_{s}"][0], J[f"UpperLeg_{s}"][1]
        mid = a.lerp(b, 0.55)
        hit = cb.ray_cast(mid + Vector((sign * 0.5, 0, 0)), Vector((-sign, 0, 0)))
        if hit[0] is not None:
            p, n = hit[0], hit[1]
            axis = (a - b).normalized()
            rot = Vector((0, 0, 1)).rotation_difference(axis)
            out.append((ba.rbox(f"Bottom_Pocket_{s}", p + n * 0.006, (0.014, 0.16, 0.17), pocket, rot=rot, bevel=0.006), cargo))
            out.append((ba.rbox(f"Bottom_PocketFlap_{s}", p + n * 0.014 + axis * 0.07, (0.01, 0.165, 0.045), pocket, rot=rot, bevel=0.004), cargo))
        out += [(o, None) for o in sneaker_details(s, shoe_fit[s])]
    return out


def sneaker_details(s, fit):
    """What makes the lofted shoe read as a sneaker: a tongue and four laces on the instep, an ink line
    along the top of the sole."""
    cx, ys, widths, sole_top = fit
    upper = bpy.data.objects[f"Shoes_Upper_{s}"]
    bvh = BVHTree.FromObject(upper, bpy.context.evaluated_depsgraph_get())
    n = len(ys)
    made = []
    lace_m, tongue_m = ba.mat("shoe_lace", "#F7F2E8"), ba.mat("shoe_tongue", "#E6DCCB")
    # instep: from the collar toward the toe box
    instep = [ys[k] for k in range(int(n * 0.38), int(n * 0.72))]
    tongue = []
    for y in instep:
        hit = bvh.ray_cast(Vector((cx, y, 0.4)), Vector((0, 0, -1)))
        if hit[0] is not None:
            tongue.append((hit[0], hit[1]))
    if len(tongue) >= 3:
        pts = [p + nrm * 0.002 for p, nrm in tongue]
        made.append(ba.tube_obj(f"Shoes_Tongue_{s}", pts, lambda t: 0.017 * (1 - 0.35 * t), tongue_m, sides=6, flatten=0.25))
        for k in range(4):
            p, nrm = tongue[min(len(tongue) - 1, 1 + k * (len(tongue) - 2) // 3)]
            made.append(ba.rbox(f"Shoes_Lace_{s}_{k}", p + nrm * 0.005, (0.03, 0.0055, 0.0035), lace_m, rot=Vector((0, 0, 1)).rotation_difference(nrm), bevel=0))
    ring = [Vector((cx + (widths[k] + 0.0045) * sign, ys[k], sole_top + 0.001)) for sign in (1, -1) for k in (range(n) if sign > 0 else reversed(range(n)))]
    made.append(ba.tube_obj(f"Shoes_SoleLine_{s}", ring + ring[:1], 0.0022, ba.mat("shoe_accent", ba.INK), sides=4, flatten=0.6))
    # side stripes on both sides (the shared loft only puts a short bar on the outer side)
    panel = bpy.data.objects.get(f"Shoes_Panel_{s}")
    if panel is not None:
        bpy.data.objects.remove(panel)
    stripe_m = ba.mat("shoe_stripe", SHOE_STRIPE)
    for sign, tag in ((1, "O"), (-1, "I")):
        pts = []
        for k in range(1, int(n * 0.78)):
            t = (k - 1) / (int(n * 0.78) - 2)
            z = sole_top + 0.012 + 0.028 * math.sin(t * math.pi * 0.85)
            hit = bvh.ray_cast(Vector((cx + sign * 0.2, ys[k], z)), Vector((-sign, 0, 0)), 0.3)
            if hit[0] is not None:
                pts.append(hit[0] + hit[1] * 0.0015)
        if len(pts) >= 3:
            made.append(ba.tube_obj(f"Shoes_Stripe_{s}{tag}", pts, lambda t: 0.0062 * (1 - 0.55 * t), stripe_m, sides=5, flatten=0.3))
    # toe-cap seam: a U across the toe box
    k_cap = int(n * 0.8)
    cap = []
    for j in range(11):
        u = -0.85 + 1.7 * j / 10
        hit = bvh.ray_cast(Vector((cx + u * widths[k_cap], ys[k_cap] - (1 - u * u) * 0.022, 0.4)), Vector((0, 0, -1)))
        if hit[0] is not None:
            cap.append(hit[0] + hit[1] * 0.0012)
    if len(cap) >= 3:
        made.append(ba.tube_obj(f"Shoes_Cap_{s}", cap, 0.0015, ba.mat("shoe_accent", ba.INK), sides=4, flatten=0.5))
    return made


# ---------------------------------------------------------------------------- trimming

def under_scalp(body, M):
    """Body vertices covered by the scalp (the hair cap sits 3.5 % outside the skull)."""
    out = set()
    for v in body.data.vertices:
        rel = M @ v.co - ba.HEAD_C
        theta = math.atan2(abs(rel.x), -rel.y)
        if rel.z > ba.hairline(theta) + 0.012:
            out.add(v.index)
    return out


BODY_TRIANGLES = 8800
HAND_TRIANGLES = 3200  # both hands: enough for five separate fingers


def lighten_body(body, bones, eyes):
    """Brings the visible body (head, neck, hands) under BODY_TRIANGLES in two passes: the hands to
    HAND_TRIANGLES, then the back of the head, the ears and the neck; the face in front of the ears keeps
    all its detail."""
    eye_y = min(c.y for c, _ in eyes.values())
    is_hand = lambda b: b.startswith(("Hand", "Thumb", "Index", "Fingers"))

    def tris(pred=None):
        ws = bone_weights(body, bones)
        return sum(len(p.vertices) - 2 for p in body.data.polygons if pred is None or pred(body.data.vertices[p.vertices[0]], ws))

    def weighted_pass(weight_of, target_cut):
        total = tris()
        if target_cut <= 0:
            return
        ws = bone_weights(body, bones)
        g = body.vertex_groups.new(name="_decimate")
        for v in body.data.vertices:
            g.add([v.index], weight_of(v, dominant(ws[v.index])), "REPLACE")
        decimate(body, (total - target_cut) / total, "_decimate")
        body.vertex_groups.remove(body.vertex_groups["_decimate"])
        if os.environ.get("AVATAR_DEBUG"):
            print("LIGHTEN", total, "->", tris(), "target", total - target_cut)

    hands = tris(lambda v, ws: is_hand(dominant(ws[v.index])))
    weighted_pass(lambda v, b: 1.0 if is_hand(b) else 0.0, hands - HAND_TRIANGLES)
    face_front = lambda v: v.co.y < eye_y + FACE_FRONT["depth"] and abs(v.co.x) < FACE_FRONT["half_width"]
    weighted_pass(lambda v, b: 0.0 if is_hand(b) else 0.12 if (b == "Head" and face_front(v)) else 0.3 if b in ("Neck", "Chest") else 1.0,
                  tris() - BODY_TRIANGLES)


def build_scalp(res=(40, 26)):
    """Hair cap on the fitted skull; its edge is snapped onto the hairline curve (no stair steps)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=res[0], v_segments=res[1], radius=1.0)
    for v in bm.verts:
        v.co = ba.HEAD_C + (ba.head_shape(v.co) - ba.HEAD_C) * 1.035
    line = lambda p: ba.hairline(math.atan2(abs((p - ba.HEAD_C).x), -(p - ba.HEAD_C).y)) - 0.004
    kill = [v for v in bm.verts if (v.co - ba.HEAD_C).z < line(v.co)]
    bmesh.ops.delete(bm, geom=kill, context="VERTS")
    for v in [v for v in bm.verts if v.is_boundary]:
        d = (v.co - ba.HEAD_C).normalized()
        az = math.atan2(d.y, d.x)
        lo, hi = -1.2, 1.2  # elevation (rad): find where the cap's surface meets the hairline
        for _ in range(30):
            mid = (lo + hi) / 2
            q = Vector((math.cos(mid) * math.cos(az), math.cos(mid) * math.sin(az), math.sin(mid)))
            p = ba.HEAD_C + (ba.head_shape(q) - ba.HEAD_C) * 1.035
            if (p - ba.HEAD_C).z < line(p):
                lo = mid
            else:
                hi = mid
        v.co = p
    ba.obj_from_bmesh("Scalp", bm, ba.mat("scalp", ba.SCALP))


AIM_FORWARD = 0.025
STANCE_HALF = 0.165  # basketball stance: ankle centres 33 cm apart (hips 22.6 cm)
MIN_CROUCH = 0.09  # rad


def scale_basket_poses(J):
    """The basketball poses aim the hands at fixed points made for the previous body: scale them to this
    one (shoulder height and width), so the set point stays in front of the forehead."""
    old_sh = ba.SHOULDER
    sh = J["UpperArm_L"][0]
    kz, kx = sh.z / old_sh.z, abs(sh.x) / old_sh.x
    scale = lambda v: Vector((v.x * kx, v.y * kz, v.z * kz))
    # the larger head (HEAD_SCALE) needs the set point a little further in front of the face
    ba.AIM_WRIST_R = scale(ba.AIM_WRIST_R) + Vector((0, -AIM_FORWARD, 0))
    ba.SHOOT_EXT = scale(ba.SHOOT_EXT)
    ba.DRIB_WRIST = scale(ba.DRIB_WRIST)
    # the MPFB rest pose stands with the legs apart: the basketball stances measure from it, so take
    # that abduction out (ankle centres STANCE_HALF from the midline at spread 0.12), and soften the knees
    hip, ankle = J["UpperLeg_L"][0], J["Foot_L"][0]
    rest_abd = math.atan2(abs(ankle.x) - abs(hip.x), hip.z - ankle.z)
    want = math.asin((STANCE_HALF - abs(hip.x)) / (hip.z - ankle.z))
    ba.REST_SPREAD = rest_abd + 0.12 - want
    ba.MIN_CROUCH = MIN_CROUCH
    return {"kz": round(kz, 3), "kx": round(kx, 3)}


# ---------------------------------------------------------------------------- main

def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--make-base", action="store_true")
    ap.add_argument("--out-dir")
    ap.add_argument("--style", type=int, default=DEFAULT_STYLE, choices=sorted(STYLES))
    ap.add_argument("--name", default="gatta-human")
    ap.add_argument("--clips-json", default=None)
    ap.add_argument("--mocap", default=os.path.expanduser("~/.cache/gatta-mocap/cmu"))
    ap.add_argument("--save-blend", action="store_true")
    args = ap.parse_args(argv)
    if args.make_base:
        make_base()
        return
    style = STYLES[args.style]

    bc.clear_scene()
    body, eyes, S, lip_verts = load_base()
    body.data.materials.clear()
    body.data.materials.append(ba.mat("skin_warm", SKIN))
    body.data.materials.append(ba.mat("face_lips", LIPS))
    for p in body.data.polygons:
        p.material_index = 1 if all(i in lip_verts for i in p.vertices) else 0
        p.use_smooth = True
    scale = bc.normalise([body, *eyes.values()], S)
    top_z = max(v.co.z for v in body.data.vertices)
    table = bc.joint_table(S, top_z)
    for sfx in ("L", "R"):  # feet point straight ahead in the rest pose: parallel sneakers
        h, t, parent = table[f"Foot_{sfx}"]
        table[f"Foot_{sfx}"] = (h, Vector((h.x, t.y, t.z)), parent)
    bc.finger_frames(S)
    bc.BONES.update(table)
    weights = bone_weights(body, set(table))
    scale_head(body, eyes, weights, table, HEAD_SCALE)
    enlarge_eyes(body, eyes, style["eye"])
    soften_nose(body, weights, style["nose"])

    head_ids = {i for i, ws in enumerate(weights) if ws.get("Head", 0) > 0.5}
    head_pts = [body.data.vertices[i].co.copy() for i in head_ids]
    eye_z = sum(c.z for c, _ in eye_info(eyes).values()) / 2
    M, skull_w, fit = bc.canonical_transform(head_pts, eye_z)
    Minv = M.inverted()
    neck_up = {i for i, ws in enumerate(weights) if ws.get("Head", 0) + ws.get("Neck", 0) > 0.5}
    skull_face = lambda ob, p: all(i in head_ids for i in p.vertices) and all(abs(ob.data.vertices[i].co.x) <= skull_w + 0.003 for i in p.vertices)
    bc.CANON["head"] = bc.bvh_from([body], M, lambda ob, p: all(i in neck_up for i in p.vertices))
    bc.CANON["skull"] = bc.bvh_from([body], M, skull_face)

    garments, extra, hidden = dress(body, weights, table, style)
    neck_ids = {i for i, ws in enumerate(weights) if dominant(ws) in ("Neck", "Chest")}
    collar = [o for o, _ in extra if o.name == "Top_RibCollar"]
    bc.CANON["body"] = bc.bvh_from([body, garments[0], *collar], M, lambda ob, p: ob is not body or all(i in neck_ids for i in p.vertices))

    ba.head_shape = bc.fitted_head_shape
    ba.keep_out = bc.fitted_keep_out
    made_before = set(bpy.context.scene.objects)
    build_scalp()
    try:
        ba.build_glasses(bc.CANON["head"])
    except RuntimeError as e:
        print("GLASSES_FIT " + str(e))
    lock_stats = ba.build_locks(bc.CANON["head"], count=LOCK_COUNT)
    for ob in set(bpy.context.scene.objects) - made_before:
        ob.data.transform(Minv)
    ba.LOCK_CHAINS[:] = [[Minv @ j for j in chain] for chain in ba.LOCK_CHAINS]
    ba.head_shape = bc.ORIG_HEAD_SHAPE
    ba.keep_out = bc.ORIG_KEEP_OUT
    face(body, eyes, M, Minv, style)
    trimmed = hidden | under_scalp(body, M)
    bc.delete_verts(body, trimmed)
    reference = smoothed_head_normals(body)
    lighten_body(body, set(table), eye_info(eyes))
    eye_y = min(c.y for c, _ in eye_info(eyes).values())
    def frontness(v):  # 1 on the face, 0 behind it, a smooth ramp between (no shading seam)
        ramp = lambda x, a, b: max(0.0, min(1.0, (b - x) / (b - a)))
        return ramp(abs(v.co.x), FACE_FRONT["half_width"] - 0.03, FACE_FRONT["half_width"]) * ramp(v.co.y - eye_y, FACE_FRONT["depth"] - 0.03, FACE_FRONT["depth"])
    face_normals(body, reference, style["normals"], frontness)
    if os.environ.get("AVATAR_DEBUG"):
        bw = bone_weights(body, set(table))
        per = {}
        for p in body.data.polygons:
            b = dominant(bw[p.vertices[0]]).split("_")[0].rstrip("123")
            per[b] = per.get(b, 0) + len(p.vertices) - 2
        print("BODY_REGIONS " + json.dumps(per))

    full = dict(table)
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
    bc.BONES.update(frozen)
    basket = scale_basket_poses(table)

    weight_src = {o.name: src for o, src in extra}
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and o.modifiers]:
        ba.bake(o)  # same name: weight_src stays valid
    smooth_leg_weights(bpy.data.objects["Bottom_Cargo"], table)
    counts = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH"}
    arm = ba.build_armature()
    own = {"Body", "Top_Varsity", "Bottom_Cargo"}
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in meshes:
        o.parent = arm
        md = o.modifiers.new("Armature", "ARMATURE")
        md.object = arm
        src = weight_src.get(o.name)
        if src is not None:
            ba.copy_nearest_weights(o, src)
        elif o.name not in own:
            ba.assign_weights(o, arm)
        for b in frozen:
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
    if os.environ.get("AVATAR_DEBUG") and "Walk" in ba.MOCAP:
        for clip in ("Walk", "Run"):
            rows = [(p["targets"]["hipmid"][0], p["targets"]["ankle_L"][0], p["targets"]["ankle_R"][0]) for p in ba.MOCAP[clip][0]]
            print("TRACK", clip, json.dumps([[round(v, 3) for v in r] for r in rows[::4]]))
    ba.make_actions(arm)
    if args.clips_json:
        ba.basket_sockets(args.clips_json)
    os.makedirs(args.out_dir, exist_ok=True)
    path = os.path.join(args.out_dir, f"{args.name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True, export_attributes=True,
                              export_skins=True, export_animations=True, export_animation_mode="NLA_TRACKS",
                              export_force_sampling=True, export_def_bones=False)
    if args.save_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(args.out_dir, f"{args.name}.blend"))
    total = sum(v for k, v in counts.items() if not k.endswith("_Far"))
    groups = {}
    for k, v in counts.items():
        key = k.split("_")[0] if not k.endswith("_Far") else "Far"
        groups[key] = groups.get(key, 0) + v
    report = {"glb": path, "bytes": os.path.getsize(path), "triangles": total, "lock_triangles": counts.get("Locks"),
              "far_lock_triangles": counts.get("Locks_Far"), "style": args.style, "scale": round(scale, 4), "head_fit": fit,
              "basket_scale": basket, "bones": len(frozen), **lock_stats, "groups": groups,
              "top": sorted(counts.items(), key=lambda kv: -kv[1])[:12],
              "face": {k: v for k, v in counts.items() if k.startswith("Face_") and k.endswith("_1")}}
    print("AVATAR_REPORT " + json.dumps(report))
    if total > BUDGET["triangles"] or os.path.getsize(path) > BUDGET["bytes"]:
        print("AVATAR_BUDGET_FAIL")
        sys.exit(1)


if __name__ == "__main__":
    main()
