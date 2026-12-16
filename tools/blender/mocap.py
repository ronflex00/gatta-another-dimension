"""CMU ASF/AMC motion capture: parser and forward kinematics (numpy only, no bpy).

Used by build_avatar.py (inside Blender) and by tools/blender/test_mocap.py (plain python3).
Output space is Blender's: metres, Z up, the subject's left = +X, facing -Y once the heading is normalised.

ASF conventions (CMU / Acclaim):
  * every bone has an `axis` (Euler XYZ, degrees) giving its local frame C, a rest `direction` (world)
    and a `length`; the rest pose has every global rotation = identity.
  * AMC gives per frame the dof rotations (rx, ry, rz in degrees) in the bone's local frame.
  * global rotation  G = G_parent . C . R(dofs) . C^-1 ; bone end = parent end + length * G . direction.
  * lengths are in ASF units: length 0.45 means 1 unit = 1/0.45 inch.
"""
import math
import numpy as np

INCH = 0.0254


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def euler_xyz(rx, ry, rz):
    """Acclaim 'XYZ' order: rotate about X first, then Y, then Z (fixed axes) -> Rz.Ry.Rx."""
    return rot_z(rz) @ rot_y(ry) @ rot_x(rx)


# ASF (Y up, subject faces +Z, left = +X)  ->  Blender (Z up, faces -Y, left = +X)
P = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], dtype=float)


class Bone:
    def __init__(self, name):
        self.name = name
        self.direction = np.zeros(3)
        self.length = 0.0
        self.axis = np.zeros(3)
        self.dof = []
        self.parent = None
        self.children = []

    def setup(self):
        ax = np.radians(self.axis)
        self.C = euler_xyz(*ax)
        self.Cinv = self.C.T


class Skeleton:
    def __init__(self):
        self.bones = {}
        self.order = []  # parents before children
        self.scale = INCH / 0.45
        self.root_order = ["TX", "TY", "TZ", "RX", "RY", "RZ"]


def _tokens(path):
    with open(path, "r", errors="replace") as fh:
        for raw in fh:
            line = raw.split("#", 1)[0].strip()
            if line:
                yield line


def parse_asf(path):
    sk = Skeleton()
    root = Bone("root")
    root.setup()
    sk.bones["root"] = root
    lines = list(_tokens(path))
    i = 0
    section = None
    cur = None
    while i < len(lines):
        line = lines[i]
        i += 1
        if line.startswith(":"):
            parts = line.split()
            section = parts[0][1:]
            continue
        parts = line.split()
        if section == "units" and parts[0] == "length":
            sk.scale = INCH / float(parts[1])
        elif section == "root":
            if parts[0] == "order":
                sk.root_order = [p.upper() for p in parts[1:]]
            elif parts[0] == "orientation":
                root.axis = np.array([float(v) for v in parts[1:4]])
                root.setup()
        elif section == "bonedata":
            if parts[0] == "begin":
                cur = None
            elif parts[0] == "name":
                cur = Bone(parts[1])
                sk.bones[cur.name] = cur
            elif parts[0] == "direction" and cur:
                cur.direction = np.array([float(v) for v in parts[1:4]])
            elif parts[0] == "length" and cur:
                cur.length = float(parts[1])
            elif parts[0] == "axis" and cur:
                cur.axis = np.array([float(v) for v in parts[1:4]])
            elif parts[0] == "dof" and cur:
                cur.dof = [p.lower() for p in parts[1:]]
            elif parts[0] == "end" and cur:
                cur.setup()
                cur = None
        elif section == "hierarchy":
            if parts[0] in ("begin", "end"):
                continue
            parent = sk.bones[parts[0]]
            for c in parts[1:]:
                child = sk.bones[c]
                child.parent = parent
                parent.children.append(child)
    stack = [root]
    while stack:
        b = stack.pop(0)
        sk.order.append(b.name)
        stack.extend(b.children)
    return sk


def parse_amc(path):
    """List of {bone: [values]} per frame."""
    frames = []
    cur = None
    for line in _tokens(path):
        if line.startswith(":"):
            continue
        parts = line.split()
        if len(parts) == 1 and parts[0].isdigit():
            cur = {}
            frames.append(cur)
            continue
        if cur is not None:
            cur[parts[0]] = [float(v) for v in parts[1:]]
    return frames


def fk(sk, frame):
    """World (ASF axes, metres) for one frame: {bone: (G 3x3, end position, start position)}."""
    out = {}
    root = sk.bones["root"]
    vals = frame.get("root", [0.0] * 6)
    dof = dict(zip(sk.root_order, vals))
    pos = np.array([dof.get("TX", 0.0), dof.get("TY", 0.0), dof.get("TZ", 0.0)]) * sk.scale
    rot = euler_xyz(*(math.radians(dof.get(k, 0.0)) for k in ("RX", "RY", "RZ")))
    G = root.C @ rot @ root.Cinv
    out["root"] = (G, pos, pos)
    for name in sk.order[1:]:
        b = sk.bones[name]
        Gp, endp, _ = out[b.parent.name]
        vals = frame.get(name, [])
        d = dict(zip(b.dof, vals))
        R = euler_xyz(*(math.radians(d.get(k, 0.0)) for k in ("rx", "ry", "rz")))
        G = Gp @ b.C @ R @ b.Cinv
        end = endp + b.length * sk.scale * (G @ b.direction)
        out[name] = (G, end, endp)
    return out


def to_blender(motion):
    """Converts an fk() result to Blender axes (Z up)."""
    res = {}
    for k, (G, end, start) in motion.items():
        res[k] = (P @ G @ P.T, P @ end, P @ start)
    return res


def load(asf_path, amc_path, src_fps=120, dst_fps=30, start=0, end=None):
    """Returns (skeleton, list of per-frame Blender-space FK dicts) resampled to dst_fps by frame picking."""
    sk = parse_asf(asf_path)
    frames = parse_amc(amc_path)
    end = len(frames) if end is None else min(end, len(frames))
    step = src_fps / dst_fps
    out = []
    t = float(start)
    while t < end - 1e-6:
        i0 = int(math.floor(t))
        out.append(to_blender(fk(sk, frames[i0])))
        t += step
    return sk, out


def rest_directions(sk):
    """Rest bone directions in Blender axes (unit)."""
    return {n: P @ (b.direction / (np.linalg.norm(b.direction) or 1)) for n, b in sk.bones.items()}


# ---------------------------------------------------------------------------- gait analysis

def foot_point(fr, side):
    """Mid-foot point (between ankle and toes) of side 'l' or 'r'."""
    return 0.5 * (fr[f"{side}foot"][2] + fr[f"{side}toes"][2])


def foot_contacts(frames, side, fps=30, speed_max=0.35, lift_max=0.05):
    """Boolean per frame: the foot is planted (low and nearly still horizontally)."""
    p = np.array([foot_point(f, side) for f in frames])
    v = np.zeros(len(p))
    v[1:-1] = np.linalg.norm(p[2:, :2] - p[:-2, :2], axis=1) * fps / 2
    v[0], v[-1] = v[1], v[-2]
    low = p[:, 2] < p[:, 2].min() + lift_max
    return low & (v < speed_max)


def strikes(contact):
    """Frame indices where a contact phase starts."""
    return [i for i in range(1, len(contact)) if contact[i] and not contact[i - 1]]


def leg_length(sk, side="l"):
    return (sk.bones[f"{side}femur"].length + sk.bones[f"{side}tibia"].length) * sk.scale


def gait_summary(sk, frames, fps=30):
    """Cycles = consecutive left heel strikes. Speed and duration per cycle."""
    cl = foot_contacts(frames, "l", fps)
    s = strikes(cl)
    root = np.array([f["root"][1] for f in frames])
    cycles = []
    for a, b in zip(s, s[1:]):
        d = root[b] - root[a]
        cycles.append({"start": a, "end": b, "dur": (b - a) / fps, "speed": float(np.linalg.norm(d[:2])) * fps / (b - a)})
    return {"leg": leg_length(sk), "cycles": cycles, "contact_ratio_l": float(cl.mean())}
