"""The right hand of the player: palm, four fingers and a thumb that opposes them, so that it can
close round things. src/game/hand.ts bends it, and mirrors it for the left.

    blender -b --factory-startup -P scripts/blender/hand.py [-- preview]

Seen from the wrist, as src/game/body.ts has it at rest: fingers down, thumb to the front (-z),
palm to the body (-x). Everything ends up in src/game/hand.json, a few kilobytes: corners,
their normals and tints, and the two bones that pull at each.
"""
import base64
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import ball, fuse, new_object, preview, tube  # noqa: E402


def unit(v):
    v = np.array(v, float)
    return v / np.linalg.norm(v)


# Where each digit begins, which way it points, how long its three parts are, and how thick.
DIGITS = [
    dict(at=(-0.007, -0.02, -0.024), way=unit((-0.36, -0.72, -0.6)), parts=(0.045, 0.034, 0.027), thick=(0.0135, 0.0108, 0.0098, 0.0082)),
    dict(at=(-0.001, -0.089, -0.031), way=unit((0, -1, -0.07)), parts=(0.043, 0.026, 0.021), thick=(0.0102, 0.0091, 0.0084, 0.0068)),
    dict(at=(0.001, -0.092, -0.0095), way=unit((0, -1, -0.01)), parts=(0.047, 0.029, 0.022), thick=(0.0104, 0.0093, 0.0086, 0.007)),
    dict(at=(0.0, -0.088, 0.011), way=unit((0, -1, 0.05)), parts=(0.044, 0.027, 0.022), thick=(0.0098, 0.0088, 0.0081, 0.0066)),
    dict(at=(-0.003, -0.08, 0.029), way=unit((0, -1, 0.12)), parts=(0.034, 0.021, 0.019), thick=(0.0088, 0.0077, 0.007, 0.0058)),
]
for d in DIGITS:
    d["at"] = np.array(d["at"])
    points = [d["at"]]
    for part in d["parts"]:
        points.append(points[-1] + d["way"] * part)
    d["points"] = points
# The side of the thumb that touches things looks to the palm and across it.
pad = np.array((-0.62, 0.0, 0.78))
thumb = DIGITS[0]["way"]
PAD = [unit(pad - thumb * pad.dot(thumb))] + [np.array((-1.0, 0, 0))] * 4

to = lambda p: (p[0], -p[2], p[1])  # into Blender
back = lambda p: np.array((p[0], p[2], -p[1]))


def limb(points, radii, squash=None):
    return tube([to(p) for p in points], radii, "skin", squash, 20)


def blob(at, size):
    return ball(to(at), (size[0], size[2], size[1]), "skin")


parts = []
for i, d in enumerate(DIGITS):
    a, b, c, e = d["points"]
    r = d["thick"]
    mid = lambda p, q, t=0.5: p + (q - p) * t
    # A little narrower between the joints, and round at the end.
    end = e - d["way"] * r[3]
    parts.append(limb([a, mid(a, b), b, mid(b, c), c, mid(c, e), end], [r[0] * (1 if i else 0.72), (r[0] + r[1]) / 2 * 0.975, r[1], (r[1] + r[2]) / 2 * 0.96, r[2], (r[2] + r[3]) / 2 * 1.02, r[3] * 0.96]))
    parts.append(blob(end, (r[3] * 0.98,) * 3))
    parts.append(blob(mid(c, e, 0.52) + PAD[i] * r[3] * 0.18, (r[3] * 1.02, r[3] * 1.35, r[3] * 1.02)))
wrist = np.array((-0.003, 0.0, 0.006))
for d in DIGITS[1:]:
    top = np.array((-0.003, -0.012, 0.006 + (d["at"][2]) * 0.52))
    parts.append(limb([top + (0, 0.02, 0), top, top * 0.45 + d["at"] * 0.55, d["at"]], [0.0125, 0.0135, 0.0125, d["thick"][0] * 1.04]))
# The flesh between the fingers ends a good way beyond the knuckles.
for one, two in zip(DIGITS[1:], DIGITS[2:]):
    middle = (one["at"] + two["at"]) / 2
    parts.append(limb([middle + (0, 0.05, 0), middle + (0, 0.01, 0), middle - (0.002, 0.007, 0)], [0.0105, 0.0098, 0.0072]))
# The two cushions of the palm, and the web of the thumb.
parts.append(blob((-0.0095, -0.04, -0.021), (0.0125, 0.03, 0.0165)))
parts.append(blob((-0.0075, -0.05, 0.024), (0.0115, 0.034, 0.012)))
parts.append(limb([(-0.004, -0.03, -0.02), (-0.007, -0.052, -0.034), (-0.004, -0.07, -0.031)], [0.011, 0.009, 0.0085]))
# The wrist, which slips into the arm.
parts.append(tube([to(p) for p in ((-0.003, 0.034, 0.008), (-0.003, 0.016, 0.0075), (-0.003, -0.004, 0.006), (-0.003, -0.03, 0.002))], [0.0265, 0.0262, 0.0265, 0.021], "skin", [0.72, 0.7, 0.62, 0.42], 28))
hand = fuse(parts, "skin", 0.00115, 5200, 9)


# ---- What each corner is tied to ----
def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def near(p, a, b):
    """How far p is from a stretch, and how far along it."""
    t = np.clip((p - a).dot(b - a) / (b - a).dot(b - a), 0, 1)
    return np.linalg.norm(p - a - (b - a) * t), t


def bones(p):
    """Two bones and the share of the second. 0 is the palm, then three to a digit."""
    best = None
    for i, d in enumerate(DIGITS):
        far = min(near(p, d["points"][k], d["points"][k + 1])[0] - (d["thick"][k] + d["thick"][k + 1]) / 2 for k in range(3))
        if best is None or far < best[0]:
            best = (far, i)
    i = best[1]
    d = DIGITS[i]
    along = (p - d["at"]).dot(d["way"])
    first = 1 + i * 3
    ends = np.cumsum(d["parts"])
    soft = 0.0062 if i else 0.0085
    if along > ends[0] - soft:
        k = 1 if along > ends[1] - soft else 0
        return first + k, first + k + 1, float(step(ends[k] - soft, ends[k] + soft, along))
    if i == 0:
        # The cushion goes along with the thumb, less and less towards the palm.
        far, t = near(p, d["points"][0], d["points"][1])
        return 0, first, float(step(0.03, 0.011, far) * step(-0.012, 0.022, along))
    return 0, first, float(step(-0.011, 0.008, along))


mesh = hand.data
mesh.calc_loop_triangles()
spots = np.array([back(v.co) for v in mesh.vertices])
normals = np.array([back(v.normal) for v in mesh.vertices])
tie = [bones(p) for p in spots]

# ---- Tints, as shares of the colour of the skin ----
tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
rng = np.random.default_rng(3)
tints = []
for p, n in zip(spots, normals):
    tint = np.array((1.0, 1.0, 1.0))
    inner = step(0.15, 0.75, -n[0]) * step(0.012, -0.012, p[1])
    tint *= 1 + inner * np.array((0.2, 0.13, 0.12))
    for i, d in enumerate(DIGITS):
        for k in (0, 1, 2):
            far = np.linalg.norm(p - d["points"][k] + PAD[i] * d["thick"][k] * 0.8)
            # Knuckles are darker and redder.
            if k or i:
                tint *= 1 - step(0.011, 0.002, far) * np.array((0.13, 0.2, 0.22)) * (1 if k else 0.6)
            if k:
                crease = abs((p - d["points"][k]).dot(d["way"]))
                on = np.linalg.norm(p - d["points"][k] - PAD[i] * d["thick"][k]) < d["thick"][k] * 1.2
                if on:
                    tint *= 1 - 0.2 * step(0.0022, 0.0004, crease)
        tip = np.linalg.norm(p - d["points"][3])
        tint *= 1 + step(0.016, 0.004, tip) * np.array((0.08, -0.02, -0.03))
    # Darker wherever little light gets in.
    base = Vector(to(p)) + Vector(to(n)) * 0.0012
    hits = 0
    for _ in range(26):
        v = rng.normal(size=3)
        v /= np.linalg.norm(v)
        if v.dot(n) < 0:
            v = -v
        hits += tree.ray_cast(base, Vector(to(v)), 0.02)[0] is not None
    tint *= 1 - 0.55 * hits / 26
    tints.append(tint)

data = dict(spots=list(spots), normals=list(normals), tints=tints, tie=tie, index=[tuple(t.vertices) for t in mesh.loop_triangles], shine=[0] * len(spots))

# ---- Nails: small curved plates ----
nails = []
for i, d in enumerate(DIGITS):
    r, (c, e), way, out = d["thick"][3], d["points"][2:4], d["way"], -PAD[i]
    side = np.cross(way, out)
    wide, long = r * 0.76, r * 1.65
    middle = e - way * (r * 1.42)
    rows, cols, first = 7, 7, len(data["spots"])
    grid = []
    for a in range(rows):
        for b in range(cols):
            u, v = a / (rows - 1) * 2 - 1, b / (cols - 1) * 2 - 1
            # Round at both ends, narrower at the root.
            x = v * wide * math.sqrt(max(0, 1 - 0.55 * u**4 - 0.12 * (u < 0) * u * u))
            y = u * long / 2 * math.sqrt(max(0, 1 - 0.35 * v * v))
            spot = middle + side * x + way * y
            # Laid onto the skin from outside.
            hit = tree.ray_cast(Vector(to(spot + out * 0.02)), Vector(to(-out)), 0.04)[0]
            grid.append((back(hit) if hit else spot + out * r * 0.8) + out * (0.00055 * (1 - 0.8 * max(abs(u), abs(v)) ** 6)))
            normal = unit(out + side * v * 0.55 - way * u * -0.12)
            data["normals"].append(normal)
            white = 1.55 if u > 0.86 else 1.0
            data["tints"].append(np.array((1.28, 1.2, 1.2)) * white * (0.8 if max(abs(u) if u < 0 else 0, abs(v)) > 0.95 else 1))
            data["tie"].append((3 + i * 3, 3 + i * 3, 0.0))
            data["shine"].append(1)
    data["spots"] += grid
    for a in range(rows - 1):
        for b in range(cols - 1):
            q = [first + a * cols + b, first + a * cols + b + 1, first + (a + 1) * cols + b + 1, first + (a + 1) * cols + b]
            n = np.cross(grid[a * cols + b + 1] - grid[a * cols + b], grid[(a + 1) * cols + b] - grid[a * cols + b])
            if n.dot(out) < 0:
                q = q[::-1]
            data["index"] += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]

pack = lambda values, kind: base64.b64encode(np.asarray(values).astype(kind).tobytes()).decode()
count = len(data["spots"])
# Thousandths of a metre would show: 1 is a 150th of a millimetre, and a hand has to fit into two bytes.
json.dump(
    dict(
        count=count,
        spots=pack(np.round(np.array(data["spots"]) * 150000), "<i2"),
        normals=pack(np.round(np.array(data["normals"]) * 127), "i1"),
        tints=pack(np.clip(np.round(np.array(data["tints"]) * 100), 0, 255), "u1"),
        bones=pack([[a, b] for a, b, _ in data["tie"]], "u1"),
        shares=pack([round(t * 255) for _, _, t in data["tie"]], "u1"),
        shine=pack(data["shine"], "u1"),
        index=pack(data["index"], "<u2"),
        digits=[dict(at=[round(float(v), 5) for v in d["at"]], way=[round(float(v), 5) for v in d["way"]], pad=[round(float(v), 5) for v in PAD[i]], parts=list(d["parts"]), thick=list(d["thick"])) for i, d in enumerate(DIGITS)],
    ),
    open("src/game/hand.json", "w", encoding="utf8"),
)
print("corners", count, "triangles", len(data["index"]), "bytes", os.path.getsize("src/game/hand.json"), "reach", max(abs(np.array(data["spots"])).ravel()))
if "preview" in sys.argv:
    os.makedirs("assets/build/hand", exist_ok=True)
    first = len(spots)
    new_object("nails", [to(p) for p in data["spots"][first:]], [tuple(v - first for v in t) for t in data["index"] if t[0] >= first], "white")
    preview("assets/build/hand/palm.png", (-0.36, 0.12, -0.02), (0, 0.005, -0.08), 40, (420, 480))
    preview("assets/build/hand/back.png", (0.36, 0.14, -0.02), (0, 0.005, -0.08), 40, (420, 480))
