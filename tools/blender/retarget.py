"""Retargets CMU mocap (mocap.py) onto the GattaRig skeleton. numpy only: testable outside Blender.

Method (per frame):
  1. Heading: the whole take is turned about Z so that the travel direction (or the pelvis facing,
     for idles) is -Y, our rig's forward.
  2. Rotations by direction matching: our bone o mapped to mocap bone m gets the global rotation
     D_o = D_m(t) . A_o, where D_m is the mocap global rotation (the ASF rest pose has every
     global rotation = identity) and A_o turns our rest bone onto the mocap rest direction.
  3. Translation: positions are scaled by k = our leg length / mocap leg length about the ground,
     the hips follow the mocap hip joints, and the in-place clip removes a constant velocity.
  4. Legs: two-bone IK puts our ankles exactly on the scaled mocap ankles (knee towards the FK knee),
     so the planted feet stay planted in the moving frame: zero slip once the runtime moves the
     character at `speed` x playback rate.
  5. Loops: a gait cycle between two left heel strikes, with the seam error spread over the cycle.
Output poses use build_avatar.py's convention: per bone the rotation relative to its parent,
expressed in armature axes (3x3), and 'Hips_loc' (translation of the Hips head, armature axes).
"""
import math
import os
import numpy as np

import mocap

MAP = {
    "Hips": "root", "Spine": "lowerback", "Chest": "thorax", "Neck": "upperneck", "Head": "head",
    "Shoulder_L": "lclavicle", "UpperArm_L": "lhumerus", "LowerArm_L": "lradius", "Hand_L": "lwrist",
    "Shoulder_R": "rclavicle", "UpperArm_R": "rhumerus", "LowerArm_R": "rradius", "Hand_R": "rwrist",
    "UpperLeg_L": "lfemur", "LowerLeg_L": "ltibia", "Foot_L": "lfoot",
    "UpperLeg_R": "rfemur", "LowerLeg_R": "rtibia", "Foot_R": "rfoot",
}


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def axis_angle(axis, ang):
    x, y, z = unit(np.asarray(axis, dtype=float))
    c, s = math.cos(ang), math.sin(ang)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
                     [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def from_to(a, b):
    """Smallest rotation taking direction a onto direction b."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float))
    c = float(np.clip(a.dot(b), -1, 1))
    ax = np.cross(a, b)
    if np.linalg.norm(ax) < 1e-9:
        if c > 0:
            return np.eye(3)
        perp = np.cross(a, [1, 0, 0]) if abs(a[0]) < 0.9 else np.cross(a, [0, 1, 0])
        return axis_angle(perp, math.pi)
    return axis_angle(ax, math.acos(c))


def rot_z(a):
    return axis_angle((0, 0, 1), a)


def rot_x(a):
    """About the character's left (+X): a positive angle tips +Z toward -Y, i.e. leans forward."""
    return axis_angle((1, 0, 0), a)


# ---------------------------------------------------------------- quaternions (w, x, y, z)

def mat_to_quat(m):
    t = m[0, 0] + m[1, 1] + m[2, 2]
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        q = [0.25 * s, (m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s]
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        q = [(m[2, 1] - m[1, 2]) / s, 0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s]
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        q = [(m[0, 2] - m[2, 0]) / s, (m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s]
    else:
        s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        q = [(m[1, 0] - m[0, 1]) / s, (m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s]
    q = np.array(q)
    return q / np.linalg.norm(q)


def quat_to_mat(q):
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def slerp(q0, q1, t):
    d = float(np.dot(q0, q1))
    if d < 0:
        q1, d = -q1, -d
    if d > 0.9995:
        q = q0 + (q1 - q0) * t
        return q / np.linalg.norm(q)
    th = math.acos(d)
    return (math.sin((1 - t) * th) * q0 + math.sin(t * th) * q1) / math.sin(th)


def blend_mat(a, b, t):
    return quat_to_mat(slerp(mat_to_quat(a), mat_to_quat(b), t))


# ---------------------------------------------------------------- our rig

class Rig:
    def __init__(self, table):
        self.table = table
        self.head = {n: np.array(h, float) for n, (h, _, _) in table.items()}
        self.tail = {n: np.array(t, float) for n, (_, t, _) in table.items()}
        self.parent = {n: p for n, (_, _, p) in table.items()}
        self.order = []
        seen = set()

        def visit(n):
            if n in seen:
                return
            if self.parent[n]:
                visit(self.parent[n])
            seen.add(n)
            self.order.append(n)
        for n in table:
            visit(n)
        self.thigh = np.linalg.norm(self.head["LowerLeg_L"] - self.head["UpperLeg_L"])
        self.shin = np.linalg.norm(self.head["Foot_L"] - self.head["LowerLeg_L"])
        self.leg = self.thigh + self.shin
        self.ankle_z = self.head["Foot_L"][2]

    def rest_dir(self, n):
        return unit(self.tail[n] - self.head[n])

    def fk(self, glob, hips_loc):
        """Heads of every bone for global rotation deltas `glob` (missing = parent's)."""
        pos, G = {}, {}
        for n in self.order:
            p = self.parent[n]
            G[n] = glob.get(n, G[p] if p else np.eye(3))
            if p is None:
                pos[n] = self.head[n] + hips_loc
            else:
                pos[n] = pos[p] + G[p] @ (self.head[n] - self.head[p])
        return pos, G

    def locals(self, glob):
        """Per-bone rotation relative to the parent, in armature axes: L = G_parent^-1 . G."""
        out = {}
        G = {}
        for n in self.order:
            p = self.parent[n]
            G[n] = glob.get(n, G[p] if p else np.eye(3))
            out[n] = (G[p].T @ G[n]) if p else G[n]
        return out


def two_bone_ik(hip, knee_fk, target, a, b):
    """Knee position for a thigh of length a and shin b reaching `target`, bent towards knee_fk."""
    d = target - hip
    dist = np.linalg.norm(d)
    reach = min(dist, (a + b) * 0.9995)
    dn = unit(d)
    cos_a = (a * a + reach * reach - b * b) / (2 * a * reach)
    ang = math.acos(float(np.clip(cos_a, -1, 1)))
    pole = knee_fk - hip
    perp = pole - dn * pole.dot(dn)
    if np.linalg.norm(perp) < 1e-6:
        perp = np.array([0.0, -1.0, 0.0])  # knee forward
    perp = unit(perp)
    knee = hip + (dn * math.cos(ang) + perp * math.sin(ang)) * a
    ankle = hip + dn * reach
    return knee, ankle


# ---------------------------------------------------------------- retarget

def prepare(sk, frames, rig, heading=None, arm_spread=0.0):
    """Per frame global rotation deltas for our bones (heading applied), plus mocap landmarks."""
    rest = mocap.rest_directions(sk)
    A = {}
    for o, m in MAP.items():
        if o == "Hips":
            A[o] = np.eye(3)
        elif o.startswith("Foot_"):
            # both rest poses stand on flat feet, but our bone runs ankle -> sneaker toe (28 deg down)
            # and CMU's ankle -> ball (13 deg down): match only the heading, so soles stay flat
            flat = lambda v: np.array([v[0], v[1], 0.0])
            A[o] = from_to(flat(rig.rest_dir(o)), flat(rest[m]))
        else:
            A[o] = from_to(rig.rest_dir(o), rest[m])
    H = np.eye(3) if heading is None else heading
    out = []
    for fr in frames:
        glob = {o: H @ fr[m][0] @ A[o] for o, m in MAP.items()}
        if arm_spread:
            for o, sx in (("UpperArm_L", 1), ("UpperArm_R", -1)):
                fwd = glob["Chest"] @ np.array([0, -1.0, 0])
                glob[o] = axis_angle(fwd, -arm_spread * sx) @ glob[o]
        land = {
            "hipmid": H @ (0.5 * (fr["lfemur"][2] + fr["rfemur"][2])),
            "hip_L": H @ fr["lfemur"][2], "hip_R": H @ fr["rfemur"][2],
            "ankle_L": H @ fr["ltibia"][1], "ankle_R": H @ fr["rtibia"][1],
            "toe_L": H @ fr["ltoes"][2], "toe_R": H @ fr["rtoes"][2],
            "root": H @ fr["root"][1],
        }
        out.append((glob, land))
    return out


# Feet track (None = as captured). Each ankle's sideways offset is taken from the performer's own hip
# joint, scaled by `gain`, and put back under OUR hip joint; an ankle never comes closer than `min_half`
# (m) to the pelvis midline. The performer walks on a narrow track: on wider hips that reads as a
# catwalk with the knees falling in.
TRACK = None
# Knee bent toward where the foot points (knee over the toes, no valgus) instead of the performer's knee.
KNEE_OVER_TOES = False
# remove the performer's foot roll (inversion / eversion about the foot's long axis): a rigid sneaker
# tilted on its edge digs its sole into the floor; heading and pitch are kept
LEVEL_FEET = False
# points along the bottom of the sneaker sole relative to the ankle in the rest pose (armature space,
# floor at z = 0), set by the build: with them no planted or swinging sole point goes under the floor
SOLE_POINTS = None
RAMP_S = 0.1  # s, swing clearance ramp after toe-off (with SOLE_POINTS)
# Idle stance (None = as captured): ankle centres `half` (m) from the midline, the left foot `stagger`
# (m) ahead, toes out by `toe` (rad), the pelvis `shift` (m) over the left leg, knees flexed so that
# the hip-ankle distance stays under `reach` x leg length.
IDLE_STANCE = None


def _track(rig, t, centre):
    """Feet under our hips (TRACK): t holds hipmid, hip_L/R and ankle_L/R (scaled, armature axes).
    `centre`: the pelvis's mean sideways position over the clip; the feet keep their lines while the
    pelvis sways over them, so the minimum distance is measured from it."""
    half = abs(rig.head["UpperLeg_L"][0] - rig.head["Hips"][0])
    mid = t["hipmid"]
    for sfx, side in (("L", 1), ("R", -1)):
        perf = t[f"hip_{sfx}"]
        perf_half = max(abs(perf[0] - mid[0]), 1e-3)
        ours = mid[0] + (perf[0] - mid[0]) * half / perf_half
        x = ours + TRACK["gain"] * (t[f"ankle_{sfx}"][0] - perf[0])
        if side * (x - centre) < TRACK["min_half"]:
            x = centre + side * TRACK["min_half"]
        t[f"ankle_{sfx}"][0] = x


def solve(rig, prepared, k, ground, shift, seam=False, foot_spread=0.0, stance=None):
    """IK pass. shift(i) -> horizontal offset (3,) removed from frame i (in-place clips).
    seam: the take is one loop cycle whose last frame should equal the first one; the error is
    spread linearly over the cycle (rotations and IK targets) before the legs are solved.
    stance: IDLE_STANCE-like dict, feet set on a fixed stance (still clips)."""
    n = len(prepared)

    def scale(p, s):
        return np.array([k * p[0], k * p[1], rig.ankle_z + k * (p[2] - ground)]) - s
    frames = []
    names = ("hipmid", "ankle_L", "ankle_R") + (("hip_L", "hip_R") if TRACK else ())
    scaled = [{name: scale(land[name], shift(i)) for name in names} for i, (_, land) in enumerate(prepared)]
    centre = float(np.mean([t["hipmid"][0] for t in scaled]))
    for i, (glob, land) in enumerate(prepared):
        t = scaled[i]
        if TRACK:
            _track(rig, t, centre)
            del t["hip_L"], t["hip_R"]
        else:
            # our sneakers are wider than the performer's shoes: widen the track so they never cross
            t["ankle_L"][0] += foot_spread
            t["ankle_R"][0] -= foot_spread
        frames.append((dict(glob), t))
    if stance:
        _set_stance(rig, frames, stance)
    if seam and n > 2:
        g0, t0 = frames[0]
        g1, t1 = frames[-1]
        corr = {b: g0[b] @ g1[b].T for b in g0}
        for i, (glob, t) in enumerate(frames):
            w = i / (n - 1)
            for b in glob:
                glob[b] = blend_mat(np.eye(3), corr[b], w) @ glob[b]
            for name in t:
                t[name] = t[name] + w * (t0[name] - t1[name])
    return ik_pass(rig, frames)


# Largest toe-out (rad) kept from the performer's stance; None keeps it as captured. A wider toe-out is
# taken out by turning the leg about the hip-ankle line (knee follows, ankle stays) and the foot about Z.
TOE_OUT_MAX = None
TOE_IN_MAX = 0.05  # rad, with KNEE_OVER_TOES: a pigeon-toed foot would pull the knee inward


def clamp_foot_yaw(rig, glob, sfx):
    """Turns the foot alone about Z so its toe-out is at most TOE_OUT_MAX (toe-in at most TOE_IN_MAX);
    with KNEE_OVER_TOES the knee then follows the foot through the IK pole. Measured against the clip's
    forward (-Y), not the pelvis: the pelvis yaws through each stride, and a clamp that followed it would
    turn a planted (locked) foot about its ankle and slide the ball of the foot sideways."""
    side = 1 if sfx == "L" else -1
    d = glob[f"Foot_{sfx}"] @ rig.rest_dir(f"Foot_{sfx}")
    rel = (math.atan2(d[1], d[0]) + math.pi / 2 + math.pi) % math.tau - math.pi
    out = rel * side
    turn = (TOE_OUT_MAX - out) if out > TOE_OUT_MAX else (-TOE_IN_MAX - out) if out < -TOE_IN_MAX else 0.0
    if turn:
        glob[f"Foot_{sfx}"] = rot_z(turn * side) @ glob[f"Foot_{sfx}"]


def level_foot(rig, glob, sfx):
    """Turns the foot about its own long axis until its side-to-side axis is horizontal (no roll)."""
    g = glob[f"Foot_{sfx}"]
    f = unit(g @ rig.rest_dir(f"Foot_{sfx}"))
    want = np.cross(np.array([0.0, 0.0, 1.0]), f)
    if np.linalg.norm(want) < 1e-6:
        return  # foot pointing straight down: roll is undefined
    want = unit(want)
    lat = g @ np.array([1.0, 0.0, 0.0])
    lat = unit(lat - f * lat.dot(f))
    ang = math.atan2(np.cross(lat, want).dot(f), lat.dot(want))
    glob[f"Foot_{sfx}"] = axis_angle(f, ang) @ g


def limit_toe_out(rig, glob, pos, sfx, ankle):
    side = 1 if sfx == "L" else -1
    yaw_hips = _yaw_of(glob["Hips"])
    d = glob[f"Foot_{sfx}"] @ rig.rest_dir(f"Foot_{sfx}")
    yaw = math.atan2(d[1], d[0])
    rel = (yaw - yaw_hips + math.pi) % math.tau - math.pi
    # +X is the character's left: a left foot turned toward +X (and a right one toward -X) toes out
    out = rel * side
    excess = out - TOE_OUT_MAX
    if excess <= 0:
        return
    turn = -excess * side
    hip = pos[f"UpperLeg_{sfx}"]
    leg = axis_angle(ankle - hip, turn * 0.6)
    glob[f"UpperLeg_{sfx}"] = leg @ glob[f"UpperLeg_{sfx}"]
    glob[f"LowerLeg_{sfx}"] = leg @ glob[f"LowerLeg_{sfx}"]
    glob[f"Foot_{sfx}"] = rot_z(turn) @ glob[f"Foot_{sfx}"]


def _set_stance(rig, frames, st):
    """Fixed feet for a still clip: hip-width apart, one a little ahead, toes slightly out, the pelvis
    over the support leg and lowered until both knees are soft. The upper body keeps the performer's sway."""
    mid = np.mean([t["hipmid"] for _, t in frames], axis=0)
    # the feet go under the hips, a little behind them (forward is -Y): the plumb line of a relaxed
    # stance. The performer's own feet sat ~15 cm behind the hips, so the legs slanted forward and the
    # body leaned back over them (findings.md, posture).
    feet_y = mid[1] + st.get("behind", 0.0)
    lean = rot_x(st.get("lean", 0.0))
    spine = set()
    for n in rig.order:
        if n == "Spine" or rig.parent[n] in spine:
            spine.add(n)
    head = set()
    for n in rig.order:
        if n == "Head" or rig.parent[n] in head:
            head.add(n)
    # the feet stay put while the pelvis sways: their heading follows the clip's mean pelvis heading
    yaw_h = math.atan2(*reversed(np.mean([[math.cos(_yaw_of(g["Hips"])), math.sin(_yaw_of(g["Hips"]))] for g, _ in frames], axis=0)))
    for glob, t in frames:
        for sfx, side, ahead in (("L", 1, 0.5), ("R", -1, -0.5)):
            t[f"ankle_{sfx}"] = np.array([mid[0] + side * st["half"], feet_y - ahead * st["stagger"], rig.ankle_z])
            # +X is the character's left: a left toe turned toward +X is turned out
            want = yaw_h + side * st["toe"]
            glob[f"Foot_{sfx}"] = rot_z(want + math.pi / 2)  # flat on the floor: the rest pose, turned
        # half the performer's pelvis twist too: planted feet under a swivelling pelvis read as duck feet
        dy = (_yaw_of(glob["Hips"]) - yaw_h + math.pi) % math.tau - math.pi
        glob["Hips"] = rot_z(-0.5 * dy) @ glob["Hips"]
        if st.get("lean"):
            # the performer leans back over the hips: tip the spine and everything it carries forward
            # about the base of the spine, the head keeping its own orientation (the gaze stays level)
            _, G = rig.fk(glob, t["hipmid"] - rig.head["Hips"])
            for n in spine:
                glob[n] = G[n] if n in head else lean @ G[n]
        t["feet_set"] = True  # ik_pass keeps these headings (its toe clamp is relative to the clip's forward)
        hm = t["hipmid"].copy()
        hm[0] = mid[0] + st["shift"] + (hm[0] - mid[0]) * 0.5  # weight on the left leg, half the performer's sway
        half = abs(rig.head["UpperLeg_L"][0] - rig.head["Hips"][0])
        drop = 0.0
        for sfx, side in (("L", 1), ("R", -1)):
            hip = hm + np.array([side * half, 0.0, rig.head["UpperLeg_L"][2] - rig.head["Hips"][2]])
            d = t[f"ankle_{sfx}"] - hip
            lim = st["reach"] * rig.leg
            if np.linalg.norm(d) > lim:
                horiz = d[0] ** 2 + d[1] ** 2
                drop = max(drop, -d[2] - math.sqrt(max(lim ** 2 - horiz, 0.0)))
        hm[2] -= drop
        t["hipmid"] = hm


def _knee_pole(rig, glob, hip, ankle, sfx):
    """A point the knee bends toward: in front of the hip-ankle line, along the clip's forward turned by
    the foot's toe-out (at most 0.3 rad). A foot pointing down or back (run swing) gives no toe-out."""
    p = np.array([0.0, -1.0, 0.0])  # the clip's forward (in-place clips face -Y), not the pelvis: it turns ~10 deg in a run
    f = glob[f"Foot_{sfx}"] @ rig.rest_dir(f"Foot_{sfx}")
    f = np.array([f[0], f[1], 0.0])
    ang = 0.0
    if np.linalg.norm(f) > 0.3 and f.dot(p) > 0:
        ang = math.atan2(p[0] * f[1] - p[1] * f[0], p.dot(f))
        side = 1 if sfx == "L" else -1
        ang = side * max(0.0, min(0.3, ang * side))  # toe-out only: the knee never goes in
    return 0.5 * (hip + ankle) + rot_z(ang) @ p * 0.4


def ik_pass(rig, frames):
    """frames: [(glob, targets)] -> poses with the legs solved onto the ankle targets."""
    poses = []
    for glob, t in frames:
        glob = dict(glob)
        hips_loc = t["hipmid"] - rig.head["Hips"]
        pos, G = rig.fk(glob, hips_loc)
        for sfx in ("L", "R"):
            hip = pos[f"UpperLeg_{sfx}"]
            if KNEE_OVER_TOES and TOE_OUT_MAX is not None and not t.get("feet_set"):
                clamp_foot_yaw(rig, glob, sfx)
            if LEVEL_FEET:
                level_foot(rig, glob, sfx)
            pole = _knee_pole(rig, glob, hip, t[f"ankle_{sfx}"], sfx) if KNEE_OVER_TOES else pos[f"LowerLeg_{sfx}"]
            knee, ankle = two_bone_ik(hip, pole, t[f"ankle_{sfx}"], rig.thigh, rig.shin)
            up_rest = rig.head[f"LowerLeg_{sfx}"] - rig.head[f"UpperLeg_{sfx}"]
            lo_rest = rig.head[f"Foot_{sfx}"] - rig.head[f"LowerLeg_{sfx}"]
            # keep each bone's twist: turn the FK global onto the IK direction
            g_up = G[f"UpperLeg_{sfx}"]
            g_up = from_to(g_up @ up_rest, knee - hip) @ g_up
            # the shin first follows the thigh's correction, then turns onto the ankle
            g_lo = from_to(G[f"UpperLeg_{sfx}"] @ up_rest, knee - hip) @ G[f"LowerLeg_{sfx}"]
            g_lo = from_to(g_lo @ lo_rest, ankle - knee) @ g_lo
            glob[f"UpperLeg_{sfx}"] = g_up
            glob[f"LowerLeg_{sfx}"] = g_lo
            if TOE_OUT_MAX is not None and not KNEE_OVER_TOES:
                limit_toe_out(rig, glob, pos, sfx, ankle)
        poses.append({"rot": rig.locals(glob), "Hips_loc": hips_loc, "glob": glob, "targets": t})
    return poses


# Sole points of our sneaker relative to the ankle in the rest pose (Blender axes, -Y forward).
HEEL = np.array([0.0, 0.05, -0.092])
BALL = np.array([0.0, -0.11, -0.088])


def _yaw_of(g):
    f = g @ np.array([0.0, -1.0, 0.0])
    return math.atan2(f[1], f[0])


def plant_feet(rig, poses, step, fps=30, contact_eps=0.012, max_slide=0.6, clearance=0.02, blend=2):
    sole_z = rig.ankle_z + HEEL[2]  # where the rest pose puts the soles: the game's ground
    """Foot locking on a closed in-place loop. In the moving frame (local + step * index, step =
    travel per frame) the sole point that touches the ground (heel, then ball of the foot) must not
    move: each contact phase anchors it where it landed, on the floor, keeps the foot's heading
    (a flat foot does not twist), and moves the ankle target to hold it. A sole point counts as
    touching only if it is low AND slow (< max_slide m/s): a heel skimming the floor at the end of
    the swing is lifted to `clearance` instead. Phases may wrap around the loop seam."""
    n = len(poses) - 1  # last pose == first
    targets = [dict(p["targets"]) for p in poses[:n]]
    globs = [dict(p["glob"]) for p in poses[:n]]
    for sfx in ("L", "R"):
        G = [g[f"Foot_{sfx}"] for g in globs]
        ank = [t[f"ankle_{sfx}"].copy() for t in targets]
        offs = (("heel", HEEL), ("ball", BALL))
        local = {k: np.array([ank[i] + G[i] @ off for i in range(n)]) for k, off in offs}
        world = {k: np.array([local[k][i] + step * i for i in range(n)]) for k, _ in offs}
        floor = min(local["heel"][:, 2].min(), local["ball"][:, 2].min())
        down = {}
        for k, _ in offs:
            v = np.array([np.linalg.norm((world[k][(i + 1) % n] + (step * n if i == n - 1 else 0) - world[k][i - 1]
                                          - (0 if i > 0 else -step * n))[:2]) * fps / 2 for i in range(n)])
            # each sole point's own floor, robust to a few swing frames where it dips lower (a toe-down swing)
            fl = np.percentile(local[k][:, 2], 10) if SOLE_POINTS is not None else floor
            down[k] = (local[k][:, 2] < fl + contact_eps) & (v < max_slide)
        holder = [("heel" if down["heel"][i] else "ball" if down["ball"][i] else None) for i in range(n)]
        # frames since the last contact (around the loop): the swing clearance grows from 0 at toe-off, so
        # the foot leaves the floor without a jump (and a walk keeps its double support); the approach keeps
        # the full clearance, a foot skimming the floor before it lands would read as a slide
        dist = [n] * n
        for j in range(2 * n):
            i = j % n
            dist[i] = 0 if holder[i] else min(dist[i], dist[(i - 1) % n] + 1)
        # only a walk (each foot down more than half the cycle: double support); a run's foot leaves at once
        ramp = max(1, round(fps * RAMP_S)) if sum(1 for h in holder if h) > n / 2 else 0
        if os.environ.get("AVATAR_DEBUG"):
            print("PLANT", sfx, n, "".join("h" if h == "heel" else "b" if h else "." for h in holder))
        start = next((i for i in range(n) if holder[i] is None), None)
        if start is None:
            start = n - 1  # down for the whole loop (an idle): one stance from frame 0
        corr = np.zeros((n, 3))
        w = np.zeros(n)
        cur, anchor, yaw0 = None, None, 0.0
        for j in range(1, n + 1):
            u = start + j
            i = u % n
            h = holder[i]
            if h != cur:
                if h and cur is None:
                    yaw0 = _yaw_of(G[i])  # heading at touch-down, kept for the whole stance
                if h:
                    G[i] = rot_z(yaw0 - _yaw_of(G[i])) @ G[i]
                    if cur and anchor is not None:
                        # heel -> ball in one stance: the ball stays where the heel-locked foot puts it
                        prev = HEEL if cur == "heel" else BALL
                        anchor = anchor - G[i] @ prev + G[i] @ (HEEL if h == "heel" else BALL)
                    else:
                        anchor = local[h][i] + step * u
                    anchor[2] = sole_z
                else:
                    anchor = None
                cur = h
            if anchor is not None:
                G[i] = rot_z(yaw0 - _yaw_of(G[i])) @ G[i]  # idempotent on the switch frame
                off = HEEL if h == "heel" else BALL
                corr[i] = anchor - G[i] @ off - step * u - ank[i]
                w[i] = 1.0
            else:
                # swing: never brush the floor (with the sneaker's real sole when the build gives it)
                if SOLE_POINTS is not None:
                    low = min((ank[i] + G[i] @ q)[2] for q in SOLE_POINTS)
                    floor_z = 0.0
                else:
                    low = min((ank[i] + G[i] @ off)[2] for _, off in offs)
                    floor_z = sole_z
                lift = clearance * min(1.0, max(0, dist[i] - 1) / ramp) if SOLE_POINTS is not None and ramp else clearance
                if low < floor_z + lift:
                    corr[i] = np.array([0.0, 0.0, floor_z + lift - low])
                    w[i] = -1.0  # marks a lift, kept as is by the blending below
        ws = np.where(w != 0, 1.0, 0.0)
        for i in range(n):
            if w[i] == 0:
                near = [d for d in sorted(range(-blend, blend + 1), key=abs) if w[(i + d) % n] > 0]
                if near:
                    ws[i] = 1 - abs(near[0]) / (blend + 1)
                    corr[i] = corr[(i + near[0]) % n]
        for i in range(n):
            targets[i][f"ankle_{sfx}"] = ank[i] + corr[i] * ws[i]
            globs[i][f"Foot_{sfx}"] = G[i]
            if SOLE_POINTS is not None:
                # a rigid sneaker rolling onto its toe: lift it until no sole point is under the floor
                low = min((targets[i][f"ankle_{sfx}"] + G[i] @ q)[2] for q in SOLE_POINTS)
                if low < 0.0:
                    targets[i][f"ankle_{sfx}"] = targets[i][f"ankle_{sfx}"] + np.array([0.0, 0.0, -low])
    frames = [(globs[i], targets[i]) for i in range(n)]
    frames.append(frames[0])
    return frames


def heading_from_travel(prepared, a, b):
    d = prepared[b][1]["root"] - prepared[a][1]["root"]
    yaw = math.atan2(d[1], d[0])
    return rot_z(-math.pi / 2 - yaw)  # travel -> -Y


def heading_from_pelvis(frames):
    """Mean facing of the pelvis (left hip -> right hip lateral axis) turned to -Y."""
    acc = np.zeros(2)
    for fr in frames:
        lat = fr["lfemur"][2] - fr["rfemur"][2]
        fwd = np.cross(lat, [0, 0, 1.0])  # left x up = forward
        acc += unit(fwd[:2])
    yaw = math.atan2(acc[1], acc[0])
    return rot_z(-math.pi / 2 - yaw)


def ground_height(frames):
    """Ankle height of a planted foot in the take (median of the lowest 20% ankle heights)."""
    z = np.sort(np.array([[fr["ltibia"][1][2], fr["rtibia"][1][2]] for fr in frames]).ravel())
    return float(np.median(z[: max(1, len(z) // 5)]))


def resample(frames, a, b, n_out, inclusive=True):
    """Picks n_out(+1) frames uniformly in [a, b] (nearest, source at 120 fps)."""
    idx = [a + (b - a) * i / n_out for i in range(n_out + (1 if inclusive else 0))]
    return [frames[int(round(x))] for x in idx]


# ---------------------------------------------------------------- clip builders

def _strikes_120(frames, side="l"):
    c = mocap.foot_contacts(frames, side, fps=120, speed_max=0.3)
    return mocap.strikes(c)


def pick_cycle(frames):
    """Two consecutive heel strikes of the same foot (left first, else right), nearest the
    middle of the take among the cycles of typical speed."""
    root = np.array([f["root"][1] for f in frames])
    cands = []
    for side in ("l", "r"):
        s = _strikes_120(frames, side)
        for a, b in zip(s, s[1:]):
            if b - a < 40:  # < 0.33 s: a contact flicker, not a cycle
                continue
            sp = np.linalg.norm(root[b, :2] - root[a, :2]) / ((b - a) / 120)
            cands.append((a, b, sp))
        if cands:
            break
    if not cands:
        raise ValueError("no gait cycle found")
    med = float(np.median([c[2] for c in cands]))
    mid = len(frames) / 2
    a, b, _ = min(cands, key=lambda c: abs(c[2] - med) / med * 4 + abs((c[0] + c[1]) / 2 - mid) / len(frames))
    return a, b


def build_cycle(sk, frames, rig, fps=30, cycle=None, arm_spread=0.0, foot_spread=0.0):
    """In-place loop from one gait cycle. Returns (poses, info)."""
    a, b = cycle or pick_cycle(frames)
    n_out = max(2, int(round((b - a) / (120 / fps))))
    picked = resample(frames, a, b, n_out)
    pre = prepare(sk, frames[a:b + 1], rig)  # heading from the cycle's own travel
    H = heading_from_travel(pre, 0, len(pre) - 1)
    prep = prepare(sk, picked, rig, heading=H, arm_spread=arm_spread)
    k = rig.leg / mocap.leg_length(sk)
    ground = ground_height(frames)
    r0 = prep[0][1]["root"]
    r1 = prep[-1][1]["root"]
    travel = np.array([k * (r1[0] - r0[0]), k * (r1[1] - r0[1]), 0.0])
    base = np.array([k * r0[0], k * r0[1], 0.0])
    poses = solve(rig, prep, k, ground, lambda i: base + travel * (i / n_out), seam=True, foot_spread=foot_spread)
    poses = ik_pass(rig, plant_feet(rig, poses, travel / n_out, fps=fps))
    dur = n_out / fps
    poses, strike = start_at_left_strike(poses)
    info = {"source": None, "range120": [int(a), int(b)], "frames": n_out, "duration": dur,
            "speed": float(np.linalg.norm(travel[:2]) / dur), "k": k, "ground": ground,
            "leftStrikeShift": strike, "passing": passing_phases(poses)}
    return poses, info


def _left_contact(poses):
    z = np.array([p["targets"]["ankle_L"][2] for p in poses[:-1]])
    return z < z.min() + 0.02


def start_at_left_strike(poses):
    """Rotates a closed loop (last pose == first) so frame 0 is the left heel strike: every gait
    clip then shares the same phase convention and walk/run blend without scissoring the legs."""
    n = len(poses) - 1
    c = _left_contact(poses)
    strikes = [i for i in range(n) if c[i] and not c[i - 1]]
    s = strikes[0] if strikes else 0
    loop = poses[s:n] + poses[:s]
    return loop + [loop[0]], s


def passing_phases(poses):
    """Cycle fractions where the swing ankle passes the planted one (feet closest along the travel
    axis): the runtime starts a walk from the nearest one."""
    n = len(poses) - 1
    d = np.array([abs(p["targets"]["ankle_L"][1] - p["targets"]["ankle_R"][1]) for p in poses[:-1]])
    mins = [i for i in range(n) if d[i] <= d[i - 1] and d[i] <= d[(i + 1) % n]]
    mins.sort(key=lambda i: d[i])
    return sorted(round(i / n, 3) for i in mins[:2])


def build_still(sk, frames, rig, a, b, fps=30, arm_spread=0.0, foot_spread=0.0):
    """In-place loop (idle) from the take range [a, b] at 120 fps: feet kept where they stand."""
    n_out = max(2, int(round((b - a) / (120 / fps))))
    picked = resample(frames, a, b, n_out)
    H = heading_from_pelvis(picked)
    prep = prepare(sk, picked, rig, heading=H, arm_spread=arm_spread)
    k = rig.leg / mocap.leg_length(sk)
    ground = ground_height(frames[a:b + 1])
    feet = [0.5 * (p[1]["ankle_L"] + p[1]["ankle_R"]) for p in prep]
    c = np.mean(feet, axis=0)
    base = np.array([k * c[0], k * c[1], 0.0])
    poses = solve(rig, prep, k, ground, lambda i: base, seam=True, foot_spread=foot_spread, stance=IDLE_STANCE)
    # feet on the floor and still while they bear weight (a still clip: no travel)
    poses = ik_pass(rig, plant_feet(rig, poses, np.zeros(3), fps=fps, contact_eps=0.02, max_slide=0.3))
    info = {"range120": [int(a), int(b)], "frames": n_out, "duration": n_out / fps, "speed": 0.0, "k": k, "ground": ground}
    return poses, info
