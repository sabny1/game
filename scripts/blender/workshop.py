"""The workshop of the missions, on Jalan Kawi: a family garage of the seventies with a
stepped front, two roller shutters and a roof of corrugated sheet. Design of our own.

In the game's directions: x to the right as seen from the street, y up, z towards the
street, metres from the middle of the front wall. Pieces of the file: "shell", "door-a",
"door-b", "inside", and what is shown only sometimes: "before", "after", "race",
"restore" and "daily". Also writes the plan that people walk by.

    blender -b --factory-startup -P scripts/blender/workshop.py [-- preview [names]]
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rooms  # noqa: E402
from rooms import blob, bpy, door, export, join, new_object, parts, plan, plant, preview, rounded_box, scene, slab, solid, spin, wall  # noqa: E402
from shapes import ball, lathe  # noqa: E402

r = random.Random(4)
random.seed(4)
W, D = 5.5, 9.0  # half the width, and the depth
EAVES, RIDGE, TOP, HEAD = 3.85, 4.95, 4.6, 3.1
BAYS = ((-4.95, -1.65), (-1.1, 2.2))

MORE = {
    "shop-out": ((0.75, 0.64, 0.42), 0.9), "shop-in": ((0.6, 0.56, 0.46), 0.9), "shop-side": ((0.52, 0.49, 0.42), 0.95), "lintel": ((0.5, 0.48, 0.43), 0.9),
    "roster": ((0.6, 0.56, 0.48), 0.9), "zinc": ((0.42, 0.42, 0.4), 0.55, 0.6), "zinc-old": ((0.3, 0.29, 0.27), 0.7, 0.4), "zinc-rust": ((0.25, 0.12, 0.06), 0.85, 0.2),
    "zinc-pale": ((0.62, 0.66, 0.58), 0.4), "shutter": ((0.3, 0.37, 0.4), 0.55, 0.3), "oil-floor": ((0.2, 0.19, 0.17), 0.45), "oil-yard": ((0.32, 0.31, 0.28), 0.9),
    "girder": ((0.1, 0.05, 0.035), 0.7, 0.3), "lift": ((0.015, 0.09, 0.3), 0.35, 0.2), "chest": ((0.42, 0.018, 0.014), 0.25, 0.1), "cast": ((0.12, 0.12, 0.12), 0.6, 0.6),
    "alloy": ((0.45, 0.45, 0.44), 0.4, 0.85), "tyre": ((0.02, 0.02, 0.02), 0.92), "bench": ((0.22, 0.12, 0.06), 0.7), "greased": ((0.035, 0.03, 0.025), 0.4, 0.3),
    "card": ((0.42, 0.28, 0.15), 0.95), "tarp": ((0.02, 0.12, 0.36), 0.5), "tank": ((0.7, 0.24, 0.05), 0.6), "plastic-red": ((0.5, 0.03, 0.03), 0.45), "plastic-green": ((0.03, 0.25, 0.12), 0.45),
    "armour": ((0.42, 0.43, 0.42), 0.5, 0.2), "peg": ((0.44, 0.55, 0.5), 0.8), "shadow": ((0.66, 0.22, 0.03), 0.8), "hose": ((0.72, 0.27, 0.04), 0.55), "tank-grey": ((0.3, 0.3, 0.27), 0.55, 0.5),
    "wrinkle": ((0.33, 0.02, 0.015), 0.55), "leads": ((0.05, 0.09, 0.28), 0.5), "stone-wheel": ((0.3, 0.33, 0.3), 0.95), "rag": ((0.4, 0.2, 0.14), 1), "tube": ((0.9, 0.95, 1.0), 0.5, 0, 1), "neon-race": ((1.0, 0.08, 0.05), 0.5, 0, 1), "neon-restore": ((1.0, 0.5, 0.1), 0.5, 0, 1), "neon-daily": ((0.1, 0.9, 0.75), 0.5, 0, 1),
    "cover": ((0.26, 0.25, 0.23), 0.95), "drain": ((0.004, 0.004, 0.004), 1), "pvc": ((0.5, 0.51, 0.5), 0.5), "door-old": ((0.16, 0.2, 0.17), 0.6), "whitewall": ((0.72, 0.7, 0.64), 0.7), "rusty": ((0.2, 0.08, 0.035), 0.9, 0.2),
}
for name, (colour, rough, *rest) in MORE.items():
    metal, glow = (list(rest) + [0, 0])[:2]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
    if glow:
        b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = (*colour, 1), 4



def pipe(points, radius, material, sides=8):
    """Like the one for rooms, with no more rings than the bends need."""
    import numpy as np
    p = np.array([(x, -z, y) for x, y, z in points], float)
    if len(p) > 2:
        # Round the corners a little; long runs keep the points they have.
        fine = 1 if len(p) > 16 or radius < 0.0035 else 3
        q = [p[0]]
        for i in range(len(p) - 1):
            a, b, c, d = p[max(0, i - 1)], p[i], p[i + 1], p[min(len(p) - 1, i + 2)]
            m0, m1 = (c - a) / 2, (d - b) / 2
            for k in range(1, fine + 1):
                t = k / fine
                q.append((2 * t**3 - 3 * t**2 + 1) * b + (t**3 - 2 * t**2 + t) * m0 + (3 * t**2 - 2 * t**3) * c + (t**3 - t**2) * m1)
        p = np.array(q)
    along = np.gradient(p, axis=0)
    along /= np.linalg.norm(along, axis=1)[:, None] + 1e-9
    side = np.cross(along[0], (0, 0, 1) if abs(along[0][2]) < 0.9 else (0, 1, 0))
    sides = max(4, min(sides, 5 if radius < 0.006 else 6 if radius < 0.011 else 8 if radius < 0.03 else 12))
    verts, faces = [], []
    for at, way in zip(p, along):
        side = side - way * np.dot(side, way)
        side /= np.linalg.norm(side)
        up = np.cross(side, way)
        verts += [tuple(at + (side * math.cos(2 * math.pi * k / sides) + up * math.sin(2 * math.pi * k / sides)) * radius) for k in range(sides)]
    n = len(p)
    faces = [(i * sides + k, i * sides + k + sides, i * sides + (k + 1) % sides + sides, i * sides + (k + 1) % sides) for i in range(n - 1) for k in range(sides)]
    if radius > 0.004:
        faces += [tuple(range(sides)), tuple((n - 1) * sides + k for k in range(sides))[::-1]]
    parts.append(new_object("pipe", verts, faces, material, angle=70))


def box(w, h, d, x, y, z, material, bevel=0.006, turn=0.0, tilt=0.0, segments=1):
    """Small things get plain edges; whatever is big enough to catch the light keeps its bevel."""
    if min(w, h, d) < 0.013 or max(w, h, d) < 0.03:
        v = [(a * w / 2, b * d / 2, c * h / 2) for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        o = new_object("box", v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], material, smooth=False)
        o.location, o.rotation_euler = (x, -z, y + h / 2), (-tilt, 0, turn)
        parts.append(o)
    else:
        parts.append(rounded_box((w, d, h), (x, -z, y + h / 2), material, bevel, (-tilt, 0, turn), segments))


pieces = {}
greens = []  # the town's own bushes, which the game draws with real leaves


def potted(x, y, z, size, thing, leaves=1.0, paint="clay", when="after"):
    """The pot of our other houses, with one of the bushes that grow all over town."""
    spin([(0.13 * size, 0), (0.17 * size, 0.24 * size), (0.187 * size, 0.243 * size), (0.187 * size, 0.29 * size), (0.165 * size, 0.29 * size), (0.158 * size, 0.25 * size)], x, y, z, paint, 28)
    spin([(0.16 * size, 0.25 * size), (0.0, 0.262 * size)], x, y, z, "soil", 18)
    greens.append({"thing": thing, "x": x, "y": round(y + 0.25 * size, 3), "z": z, "size": leaves, "when": when})


def cut(name):
    """Everything made since the last cut is one piece of the file."""
    pieces[name] = list(parts)
    parts.clear()


def beam(x0, y0, x1, y1, z, wide, deep, material, bevel=0.004):
    """A bar in the plane of the front, at any slant."""
    long = math.hypot(x1 - x0, y1 - y0)
    parts.append(rounded_box((long, deep, wide), ((x0 + x1) / 2, -z, (y0 + y1) / 2), material, bevel, (0, -math.atan2(y1 - y0, x1 - x0), 0), 1))


def turned(profile, x, y, z, material, axis="X", segments=28):
    """Spun round a level axis; `profile` is (radius, along). "X" runs along x, "Z" along z."""
    if axis == "Z":
        profile = [(a, -b) for a, b in profile]
    parts.append(lathe(profile, (x, -z, y), material, "X" if axis == "X" else "Y", segments))


def sheets(start, across, down, wide, long, rows=1, tones=("zinc",), pitch=0.076, high=0.011, lap=0.06):
    """Corrugated sheet laid side by side. `across` and `down` are directions, `start` a corner."""
    normal = (across[1] * down[2] - across[2] * down[1], across[2] * down[0] - across[0] * down[2], across[0] * down[1] - across[1] * down[0])
    flip = -1 if normal[1] < 0 else 1
    count = max(1, round(wide / 0.76))
    for row in range(rows):
        for k in range(count):
            step = wide / count
            waves = max(2, round(step / pitch))
            n = waves * 6
            lift, slip, skew = r.uniform(0, 0.012) + 0.012 * (k % 2) + 0.014 * (rows - row), r.uniform(-0.03, 0.03), r.uniform(-0.012, 0.012)
            verts, faces = [], []
            a0, a1 = k * step - 0.03, (k + 1) * step + 0.03
            d0, d1 = long / rows * row - (lap if row else 0), long / rows * (row + 1) + (slip if row == rows - 1 else 0)
            for j in range(4):
                d = d0 + (d1 - d0) * j / 3
                for i in range(n + 1):
                    a = a0 + (a1 - a0) * i / n
                    h = (math.sin(2 * math.pi * i / 6) * high + lift + math.sin(j / 3 * math.pi) * skew) * flip
                    p = [start[q] + across[q] * a + down[q] * d + normal[q] * h for q in range(3)]
                    verts.append((p[0], -p[2], p[1]))
            for j in range(3):
                for i in range(n):
                    q = j * (n + 1) + i
                    faces.append((q, q + 1, q + n + 2, q + n + 1))
            parts.append(new_object("sheet", verts, faces, r.choice(tones), angle=60))
            for j in (0.06, 0.94):
                for i in range(1, waves, 3):
                    a, d = a0 + (a1 - a0) * (i + 0.25) / waves, d0 + (d1 - d0) * j
                    p = [start[q] + across[q] * a + down[q] * d + normal[q] * (high + lift + 0.004) * flip for q in range(3)]
                    parts.append(rounded_box((0.02, 0.02, 0.012), (p[0], -p[2], p[1]), "zinc-rust", 0.004, (0, 0, 0), 1))


# ---- The front ----
top = dict(thick=0.2)
openings = [(*BAYS[0], 0, HEAD), (*BAYS[1], 0, HEAD), (2.8, 3.8, 1.0, 2.25), (4.3, 5.12, 0, 2.12)]
wall(-W, -0.1, W, -0.1, "shop-out", "shop-in", openings, top=3.56, **top)
plan["walls"].append([4.2, -0.1, 5.2, -0.1])
groups = ((-4.94, 11), (-1.09, 11), (2.86, 7))
wall(-W, -0.1, W, -0.1, "shop-out", "shop-in", [(x, x + n * 0.3, 3.66, 3.98) for x, n in groups], bottom=3.56, top=TOP, **top)
del plan["walls"][-1]
for x0, x1, y0, y1 in ((-4.0, 4.0, TOP, 5.0), (-2.4, 2.4, 5.0, 5.36)):
    slab(x0, y0, -0.2, x1, y1, -0.1, "shop-in")
    slab(x0, y0, -0.1, x1, y1, 0, "shop-out")
# Copings throw the rain off each step.
for x0, x1, y in ((-W - 0.05, -3.95, TOP), (3.95, W + 0.05, TOP), (-4.06, -2.36, 5.0), (2.36, 4.06, 5.0), (-2.47, 2.47, 5.36)):
    box(x1 - x0, 0.075, 0.33, (x0 + x1) / 2, y, -0.1, "lintel", 0.014)
# Piers, a string course and a plinth give the wall its depth.
for x, w in ((-5.28, 0.44), (-1.375, 0.46), (2.45, 0.42), (5.36, 0.28)):
    box(w, 3.5, 0.07, x, 0, 0.03, "shop-out", 0.012)
    box(w + 0.05, 0.16, 0.1, x, 3.4, 0.045, "shop-out", 0.012)
box(2 * W + 0.06, 0.07, 0.09, 0, 4.06, 0.03, "shop-out", 0.012)
box(1.55, 0.045, 0.16, 3.3, 0.95, 0.05, "lintel", 0.01)
# Hollow blocks let the heat out: a square with a cross in it.
for x0, n in groups:
    slab(x0, 3.66, -0.21, x0 + n * 0.3, 3.98, -0.195, "drain")
    for k in range(n):
        x = x0 + k * 0.3
        for a, b, c, d in ((x, 3.66, x + 0.035, 3.98), (x + 0.265, 3.66, x + 0.3, 3.98), (x, 3.66, x + 0.3, 3.69), (x, 3.95, x + 0.3, 3.98)):
            slab(a, b, -0.12, c, d, -0.012, "roster")
        beam(x + 0.03, 3.69, x + 0.27, 3.95, -0.066, 0.034, 0.1, "roster")
        beam(x + 0.03, 3.95, x + 0.27, 3.69, -0.067, 0.034, 0.1, "roster")
# A thin concrete canopy, its edge turned down against drips.
box(7.0, 0.1, 1.0, 2.12, 3.42, 0.48, "lintel", 0.012)
box(7.0, 0.05, 0.06, 2.12, 3.38, 0.94, "lintel", 0.01)

# ---- Shutters: slats that hook into each other, in rails, with the roll above ----
def shutter(x0, x1):
    profile = [(0.0, 0.0), (0.014, 0.013), (0.045, 0.02), (0.076, 0.013), (0.09, 0.0), (0.094, -0.004)]
    n, z = 34, -0.12
    verts, faces = [], []
    for k in range(n):
        for y, d in profile:
            for x in (x0 + 0.03, x1 - 0.03):
                verts.append((x, -(z + d), 0.12 + k * 0.094 + y))
    for i in range(len(verts) // 2 - 1):
        faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    parts.append(new_object("slats", verts, faces, "shutter", angle=25))
    m = (x0 + x1) / 2
    box(x1 - x0 - 0.06, 0.12, 0.05, m, 0.01, z, "shutter", 0.01)
    box(x1 - x0 - 0.06, 0.02, 0.055, m, 0.0, z, "black", 0.004)
    for x in (m - 0.55, m + 0.55):
        pipe([(x - 0.08, 0.3, z + 0.02), (x - 0.08, 0.3, z + 0.055), (x + 0.08, 0.3, z + 0.055), (x + 0.08, 0.3, z + 0.02)], 0.008, "steel", 7)
    box(0.12, 0.16, 0.012, m, 0.72, z + 0.02, "steel", 0.004)
    turned([(0.001, 0.0), (0.02, 0.0), (0.02, 0.022), (0.001, 0.022)], m, 0.8, z + 0.026, "brass", "Z", 14)


cut("front")
for name, bay in zip(("door-a", "door-b"), BAYS):
    shutter(*bay)
    cut(name)
for x0, x1 in BAYS:
    for x in (x0 + 0.03, x1 - 0.03):
        box(0.06, HEAD, 0.075, x, 0, -0.12, "iron", 0.006)
    turned([(0.001, x0), (0.2, x0), (0.2, x1), (0.001, x1)], 0, HEAD + 0.24, -0.46, "shutter", "X", 24)
    box(0.02, 0.5, 0.5, x0, HEAD, -0.46, "iron", 0.004)
    box(0.02, 0.5, 0.5, x1, HEAD, -0.46, "iron", 0.004)
    pipe([(x1 - 0.14, HEAD + 0.1, -0.26), (x1 - 0.14, 1.1, -0.26)], 0.005, "steel", 6)
    slab(x0, 0.021, -0.2, x1, 0.032, 0.02, "steel")

# ---- Louvred window, timber door, and what hangs on the front ----
from rooms import frame  # noqa: E402

frame(2.8, 3.8, 1.0, 2.25, -0.08, bars=1, paint="door-old", glass=False)
for k in range(9):
    for x in (3.05, 3.55):
        box(0.43, 0.13, 0.006, x, 1.08 + k * 0.122, -0.08, "clear", 0.002, 0, 0.7)
for k in range(7):
    pipe([(2.9 + k * 0.135, 1.05, 0.0), (2.9 + k * 0.135, 2.2, 0.0)], 0.006, "iron", 6)
for y in (1.2, 1.62, 2.05):
    pipe([(2.86, y, 0.004), (3.76, y, 0.004)], 0.006, "iron", 6)
frame(4.3, 5.12, 0, 2.12, -0.08, paint="door-old", glass=False)
door(4.37, -0.06, 0, 0.68, 2.0, "door-old", 0.02)
box(0.9, 0.09, 0.42, 4.71, 0, 0.2, "lintel", 0.014)
# Rain pipe, meter, conduit and the cable from the street.
for x in (5.46,):
    pipe([(x, 3.95, 0.05), (x, 3.7, 0.1), (x, 0.3, 0.1), (x, 0.1, 0.22)], 0.045, "pvc", 12)
    for y in (0.7, 1.9, 3.1):
        box(0.13, 0.03, 0.13, x, y, 0.06, "zinc-rust", 0.004)
box(0.02, 0.36, 0.26, W + 0.02, 1.5, -0.9, "black", 0.01)
box(0.1, 0.3, 0.2, W + 0.06, 1.53, -0.9, "pvc", 0.02)
turned([(0.001, 0), (0.07, 0), (0.07, 0.03), (0.001, 0.03)], W + 0.11, 1.7, -0.9, "clear", "X", 18)
pipe([(W + 0.05, 1.83, -0.9), (W + 0.05, 3.75, -0.9), (W + 0.05, 4.3, -0.5)], 0.013, "black", 6)
pipe([(W + 0.05, 4.3, -0.5), (W + 0.6, 4.2, 3.0), (W + 1.2, 4.6, 7.0)], 0.009, "black", 5)
for x, y in ((-1.37, 2.75), (2.45, 2.75)):
    # Bulkhead lamps on the piers.
    box(0.13, 0.2, 0.05, x, y, 0.09, "iron", 0.02)
    blob(x, y + 0.1, 0.13, 0.045, 0.075, 0.04, "tube")
    pipe([(x, y + 0.2, 0.08), (x, 3.42, 0.08)], 0.008, "pvc", 6)

# ---- Sides, back and roof ----
wall(-W + 0.075, -D, -W + 0.075, -0.2, "shop-in", "shop-side", thick=0.15, top=EAVES)
wall(W - 0.075, -D, W - 0.075, -0.2, "shop-side", "shop-in", thick=0.15, top=EAVES)
wall(-W, -D + 0.075, W, -D + 0.075, "shop-in", "shop-side", thick=0.15, top=EAVES)
for z, m, order in ((-D, "shop-side", -1), (-D + 0.15, "shop-in", 1)):
    corners = [(-W, -z, EAVES), (W, -z, EAVES), (0, -z, RIDGE - 0.02)]
    parts.append(new_object("gable", corners[::order], [(0, 1, 2)], m, smooth=False))
fall = math.hypot(W + 0.15, (RIDGE - EAVES) * (W + 0.15) / W)
sx, sy = (W + 0.15) / fall, -(RIDGE - EAVES) * (W + 0.15) / W / fall
OLD = ("zinc", "zinc", "zinc-old", "zinc-old", "zinc-rust")
for side in (-1, 1):
    sheets((0, RIDGE, -0.22 if side > 0 else -D - 0.22), (0, 0, -1 if side > 0 else 1), (side * sx, sy, 0), D, fall, 3, OLD)
    # A gutter under the edge.
    pipe([(side * (W + 0.17), EAVES - 0.08, -0.25), (side * (W + 0.17), EAVES - 0.13, -D - 0.2)], 0.065, "zinc-old", 10)
box(0.36, 0.03, D, 0, RIDGE + 0.03, -D / 2 - 0.2, "zinc-rust", 0.01)
for z in (-0.6, -2.6, -4.6, -6.6, -8.5):
    y = lambda x: RIDGE - 0.1 - abs(x) * (RIDGE - EAVES) / W  # noqa: E731
    beam(-W + 0.1, EAVES - 0.1, W - 0.1, EAVES - 0.1, z, 0.06, 0.05, "girder")
    for s in (-1, 1):
        beam(s * (W - 0.1), y(W), 0, y(0), z, 0.06, 0.05, "girder")
        for a, b in ((0, 1.8), (1.8, 1.8), (1.8, 3.6), (3.6, 3.6)):
            beam(s * a, EAVES - 0.1, s * b, y(b), z + 0.03, 0.035, 0.03, "girder")
    beam(0, EAVES - 0.1, 0, y(0), z, 0.045, 0.04, "girder")
for s in (-1, 1):
    for x in (0.35, 1.7, 3.1, 4.5):
        box(0.05, 0.07, D - 0.3, s * x, RIDGE - 0.095 - x * (RIDGE - EAVES) / W, -D / 2 - 0.05, "girder", 0.004)

# ---- The awning over the left bay ----
sheets((-5.45, 3.34, 0.03), (1, 0, 0), (0, -0.13, 0.9915), 3.95, 3.5, 2, ("zinc-rust", "zinc-old", "zinc"))
for z, y in ((0.12, 3.29), (1.8, 3.07), (3.4, 2.86)):
    box(3.95, 0.05, 0.04, -3.47, y - 0.06, z, "girder", 0.004)
for x in (-5.35, -1.62):
    pipe([(x, 0.03, 3.38), (x, 2.83, 3.38)], 0.024, "girder", 10)
    box(0.16, 0.012, 0.16, x, 0.03, 3.38, "girder", 0.003)
    pipe([(x, 2.3, 3.38), (x, 2.93, 2.7)], 0.012, "girder", 7)
    solid(x - 0.05, 3.33, x + 0.05, 3.43)

# ---- The yard, the covered drain before it, and the tank on its tower ----
slab(-W - 0.35, -0.05, -0.2, W + 0.35, 0.03, 4.5, "oil-yard")
slab(-W - 0.35, -0.05, 4.98, W + 0.35, 0.03, 5.35, "oil-yard")
slab(-W - 0.35, -0.02, 4.5, W + 0.35, 0.002, 4.98, "drain")
for k in range(20):
    x = -W - 0.05 + k * 0.58
    if k in (6, 7, 12, 13):
        for j in range(9):
            box(0.026, 0.03, 0.46, x - 0.24 + j * 0.06, 0.0, 4.74, "rusty", 0.004)
        for z in (4.54, 4.94):
            box(0.55, 0.03, 0.03, x, 0.0, z, "rusty", 0.004)
    else:
        box(0.555, 0.05, 0.47, x + r.uniform(-0.01, 0.01), -0.012 + r.uniform(0, 0.006), 4.74, "cover", 0.012, r.uniform(-0.012, 0.012))
slab(-W, 0.0, -D, W, 0.022, -0.1, "oil-floor")
TX, TZ = 6.35, -6.3
for a in (-0.55, 0.55):
    for b in (-0.55, 0.55):
        pipe([(TX + a * 1.12, 0, TZ + b * 1.12), (TX + a, 4.1, TZ + b)], 0.028, "girder", 8)
    for y0, y1 in ((0.3, 1.9), (2.1, 3.8)):
        pipe([(TX + a, y0, TZ - 0.6), (TX + a, y1, TZ + 0.6)], 0.012, "girder", 6)
        pipe([(TX - 0.6, y0, TZ + a), (TX + 0.6, y1, TZ + a)], 0.012, "girder", 6)
    for y in (2.0, 4.08):
        box(1.2, 0.05, 0.05, TX, y, TZ + a, "girder", 0.004)
        box(0.05, 0.05, 1.2, TX + a, y, TZ, "girder", 0.004)
box(1.3, 0.04, 1.3, TX, 4.12, TZ, "bench", 0.006)
ribs = [(0.5, 0.0)]
for k in range(5):
    y = 0.1 + k * 0.2
    ribs += [(0.52, y), (0.545, y + 0.03), (0.545, y + 0.09), (0.52, y + 0.12)]
spin([*ribs, (0.5, 1.12), (0.36, 1.25), (0.2, 1.3), (0.2, 1.36), (0.0, 1.37)], TX, 4.16, TZ, "tank", 36)
pipe([(TX - 0.3, 4.2, TZ + 0.4), (TX - 0.62, 4.0, TZ + 0.62), (TX - 0.62, 0.3, TZ + 0.68), (W + 0.02, 0.28, TZ + 0.68)], 0.02, "pvc", 8)
solid(TX - 0.65, TZ - 0.65, TX + 0.65, TZ + 0.65)
# A fence of old sheets closes the plot on the left.
sheets((-8.9, 2.05, -0.12), (1, 0, 0), (0, -1, 0.0), 3.4, 2.0, 1, ("zinc-rust", "zinc-old", "zinc-rust", "zinc"))
for x in (-8.85, -7.2, -5.65):
    box(0.07, 2.15, 0.07, x, 0, -0.2, "bench", 0.006)
for y in (0.4, 1.6):
    box(3.3, 0.06, 0.04, -7.25, y, -0.17, "bench", 0.004)
plan["walls"].append([-8.9, -0.12, -W, -0.12])


# ---- Tyres, drums and other things of the trade ----
def tyre(x, y, z, axis="X", size=0.31, wide=0.2, rim=None, wall_="tyre"):
    """Lying ("Y") or standing. Grooves run round the tread."""
    w = wide / 2
    tread = []
    for a, b in ((-0.62, -0.36), (-0.28, -0.04), (0.04, 0.28), (0.36, 0.62)):
        tread += [(size * 0.965, w * a - 0.002), (size, w * a), (size, w * b), (size * 0.965, w * b + 0.002)]
    shape = [(size * 0.6, -w * 0.7), (size * 0.63, -w * 0.86), (size * 0.78, -w), (size * 0.9, -w * 0.96), (size * 0.97, -w * 0.8), *tread, (size * 0.97, w * 0.8), (size * 0.9, w * 0.96), (size * 0.78, w), (size * 0.63, w * 0.86), (size * 0.6, w * 0.7), (size * 0.57, 0), (size * 0.6, -w * 0.7)]
    if axis == "Y":
        spin([(a, b) for a, b in shape], x, y + w, z, wall_, 36)
        parts.append(parts.pop())
    else:
        turned(shape, x, y, z, wall_, axis, 36)
        if rim:
            turned([(size * 0.61, -w * 0.72), (size * 0.56, -w * 0.6), (size * 0.53, w * 0.1), (size * 0.53, w * 0.5), (size * 0.6, w * 0.74), (size * 0.63, w * 0.8)], x, y, z, rim, axis, 32)
            for k in range(5):
                a = 2 * math.pi * k / 5
                dx, dy = math.cos(a) * size * 0.32, math.sin(a) * size * 0.32
                size_ = (0.05, size * 0.5, 0.035)
                if axis == "X":
                    parts.append(rounded_box((0.035, 0.045, size * 0.5), (x + w * 0.35, -(z + dx), y + dy), rim, 0.01, (math.pi / 2 - a, 0, 0), 1))
                else:
                    parts.append(rounded_box((0.045, 0.035, size * 0.5), (x + dx, -(z + w * 0.35), y + dy), rim, 0.01, (0, math.pi / 2 - a, 0), 1))
            turned([(0.001, w * 0.2), (0.05, w * 0.2), (0.045, w * 0.62), (0.001, w * 0.64)], x, y, z, rim, axis, 18)


def drum(x, z, paint, y=0.03, lid=True):
    spin([(0.285, 0), (0.29, 0.01), (0.285, 0.02), (0.285, 0.28), (0.297, 0.295), (0.285, 0.31), (0.285, 0.57), (0.297, 0.585), (0.285, 0.6), (0.285, 0.86), (0.292, 0.87), (0.292, 0.885), (0.275, 0.885), (0.27, 0.865 if lid else 0.2)], x, y, z, paint, 32)
    solid(x - 0.27, z - 0.27, x + 0.27, z + 0.27)


def stool(x, z, paint, y=0.022, turn=0.3):
    """The plastic stool of every stall in Java."""
    box(0.3, 0.025, 0.3, x, y + 0.42, z, paint, 0.012, turn)
    c, s = math.cos(turn), math.sin(turn)
    for a in (-1, 1):
        for b in (-1, 1):
            u, v = a * 0.125, b * 0.125
            px, pz = x + c * u + s * v, z - s * u + c * v
            pipe([(px + (px - x) * 0.22, y, pz + (pz - z) * 0.22), (px, y + 0.43, pz)], 0.017, paint, 7)
    for h in (0.16,):
        box(0.29, 0.03, 0.012, x + s * 0.14, y + h, z + c * 0.14, paint, 0.004, turn)
        box(0.29, 0.03, 0.012, x - s * 0.14, y + h, z - c * 0.14, paint, 0.004, turn)
    solid(x - 0.16, z - 0.16, x + 0.16, z + 0.16)


drum(-5.12, 0.62, "blue")
drum(-5.1, 1.24, "rusty", lid=False)
for k in range(3):
    tyre(2.5, 0.03 + k * 0.2, 0.62, "Y", 0.3 + 0.01 * (k % 2))
solid(2.2, 0.32, 2.8, 0.92)
potted(2.5, 0.63, 0.62, 0.8, "tuft", 0.62, "tyre", "always")
# A bench of one plank where customers wait.
box(1.25, 0.045, 0.28, 3.35, 0.44, 0.42, "bench", 0.01)
for x in (2.9, 3.8):
    box(0.05, 0.42, 0.24, x, 0.03, 0.42, "girder", 0.006)
solid(2.72, 0.28, 3.98, 0.56)
cut("shell")

# ---- Inside. Every piece follows photographs of real ones; docs/workshop.md lists them ----
def plate(points, thick, x, y, z, turn, material, bevel=0.0):
    """A flat piece cut from sheet: `points` are (along, up), the thickness is across. Turn 0 runs along x."""
    c, s = math.cos(turn), math.sin(turn)
    n, verts = len(points), []
    for side in (-0.5, 0.5):
        for u, v in points:
            w = side * thick
            verts.append((x + c * u + s * w, -(z - s * u + c * w), y + v))
    area = sum(points[i][0] * points[(i + 1) % n][1] - points[(i + 1) % n][0] * points[i][1] for i in range(n))
    front, back = tuple(range(n, 2 * n)), tuple(range(n))[::-1]
    sides = [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    faces = [front, back, *sides]
    if area < 0:
        faces = [f[::-1] for f in faces]
    parts.append(new_object("plate", verts, faces, material, angle=32))


def ring(x, y, z, big, thin, material, axis="Z", sag=0.0, steps=34):
    """A hoop on a hook: hoses, belts and inner tubes hang longer than they are wide."""
    points = []
    for k in range(steps + 1):
        a = 2 * math.pi * k / steps
        u, v = math.sin(a) * big * (1 - sag * 0.6), -big + math.cos(a) * big * (1 + sag) - sag * big
        points.append((x + u, y + v, z) if axis == "Z" else (x, y + v, z + u))
    pipe(points, thin, material, 8)


def bolt(x, y, z, size=0.012, axis="Y"):
    if axis == "Y":
        spin([(size, 0), (size, size * 0.8), (size * 0.5, size * 0.9), (size * 0.5, size * 1.5)], x, y, z, "steel", 6)
    else:
        turned([(0.001, 0), (size, 0), (size, size * 0.8), (0.001, size * 0.85)], x, y, z, "steel", axis, 6)


def lift(x0, x1, z, up=0.3):
    """Two posts bent from plate, open towards the car; motor and oil tank high on one of them."""
    H = 2.95
    for x, s in ((x0, 1), (x1, -1)):
        # The post in section: a C with lips, around a black slot.
        for u0, u1, v0, v1 in ((-0.1, -0.088, -0.135, 0.135), (-0.088, 0.1, -0.135, -0.122), (-0.088, 0.1, 0.122, 0.135), (0.088, 0.1, -0.122, -0.066), (0.088, 0.1, 0.066, 0.122)):
            box(u1 - u0, H, v1 - v0, x + s * (u0 + u1) / 2, 0.03, z + (v0 + v1) / 2, "lift", 0.004)
        box(0.008, H - 0.05, 0.25, x - s * 0.07, 0.03, z, "greased", 0.001)
        pipe([(x - s * 0.02, 0.06, z - 0.05), (x - s * 0.02, H - 0.1, z - 0.05)], 0.024, "steel", 10)
        pipe([(x + s * 0.02, 0.06, z + 0.06), (x + s * 0.02, H - 0.05, z + 0.06)], 0.007, "greased", 6)
        # Foot: plate, webs and anchor bolts, with the concrete chipped round it.
        box(0.42, 0.018, 0.46, x - s * 0.02, 0.022, z, "lift", 0.003)
        for v in (-0.15, 0.15):
            plate([(0, 0), (0.16, 0), (0.02, 0.2), (0, 0.2)], 0.012, x - s * 0.09, 0.04, z + v * 0.86, 0 if s < 0 else math.pi, "lift")
            plate([(0.0, 0.0), (0.1, 0.0), (0.0, 0.16)], 0.012, x - s * 0.02, 0.04, z + v * 0.9, -math.pi / 2 if v > 0 else math.pi / 2, "lift")
        for u in (-0.17, 0.13):
            for v in (-0.19, 0.19):
                bolt(x + s * u, 0.04, z + v, 0.015)
        # Carriage with its rubber guard, and two arms that slide out of each other.
        box(0.09, 0.78, 0.13, x + s * 0.135, up, z, "greased", 0.006)
        box(0.1, 0.17, 0.34, x + s * 0.2, up + 0.02, z, "lift", 0.008)
        box(0.018, 0.34, 0.16, x + s * 0.19, up + 0.36, z, "tyre", 0.006)
        for b, bend, reach in ((-1, 0.98, 0.62), (1, 0.62, 0.86)):
            px, pz = x + s * 0.21, z + b * 0.125
            dx, dz = s * math.cos(bend), b * math.sin(bend)
            turn = math.atan2(-dz, dx)
            spin([(0.052, 0), (0.052, 0.2), (0.03, 0.2), (0.03, 0.225)], px, up, pz, "steel", 16)
            at = lambda d: (px + dx * d, pz + dz * d)  # noqa: E731
            m, n = at(reach / 2), at(reach + 0.1)
            box(reach, 0.095, 0.115, m[0], up + 0.045, m[1], "armour", 0.006, turn)
            box(0.34, 0.07, 0.085, n[0], up + 0.057, n[1], "steel", 0.005, turn)
            e = at(reach + 0.27)
            spin([(0.05, 0), (0.05, 0.075), (0.03, 0.08), (0.03, 0.12), (0.066, 0.125), (0.07, 0.135), (0.07, 0.155), (0.055, 0.16), (0, 0.155)], e[0], up + 0.045, e[1], "tyre", 20)
            for d in (0.12, reach - 0.08):
                q = at(d)
                bolt(q[0], up + 0.14, q[1], 0.012)
            box(0.012, 0.13, 0.2, px + dx * 0.16, up - 0.035, pz + dz * 0.16, "armour", 0.003, turn)
        solid(x - 0.2, z - 0.24, x + 0.24, z + 0.24)
    box(x1 - x0 + 0.1, 0.1, 0.13, (x0 + x1) / 2, H - 0.02, z, "lift", 0.005)
    pipe([(x0 + 0.1, H - 0.11, z), (x1 - 0.1, H - 0.11, z)], 0.017, "tyre", 8)
    # Motor on top, tank below it, and the box with buttons at the height of a hand.
    mx, mz = x1 + 0.0, z + 0.235
    box(0.18, 0.62, 0.014, mx, 1.86, z + 0.142, "lift", 0.003)
    spin([(0.001, 0), (0.07, 0), (0.078, 0.012), (0.078, 0.21), (0.06, 0.235), (0.02, 0.24), (0, 0.24)], mx, 2.24, mz, "cast", 24)
    for k in range(18):
        a = 2 * math.pi * k / 18
        box(0.005, 0.18, 0.018, mx + math.sin(a) * 0.084, 2.256, mz + math.cos(a) * 0.084, "cast", 0.001, a)
    box(0.09, 0.07, 0.05, mx, 2.33, mz + 0.1, "black", 0.008)
    box(0.13, 0.1, 0.13, mx, 2.14, mz, "alloy", 0.01)
    box(0.19, 0.3, 0.17, mx, 1.83, mz, "black", 0.022)
    spin([(0.022, 0), (0.022, 0.025), (0.014, 0.03)], mx + 0.05, 2.13, mz + 0.06, "red", 12)
    pipe([(mx + 0.06, 2.18, mz + 0.05), (mx + 0.16, 2.16, mz + 0.07), (mx + 0.25, 2.2, mz + 0.09)], 0.009, "steel", 7)
    blob(mx + 0.26, 2.2, mz + 0.092, 0.018, 0.018, 0.018, "tyre")
    box(0.15, 0.22, 0.075, mx, 1.3, z + 0.175, "pvc", 0.008)
    box(0.11, 0.05, 0.003, mx, 1.455, z + 0.2135, "yellow", 0.001)
    for u, v, m, big in ((-0.032, 1.41, "gas", 0.013), (0.03, 1.41, "black", 0.013), (0, 1.35, "red", 0.021)):
        turned([(0.001, 0), (big, 0), (big * 1.05, 0.014), (0.001, 0.02)], mx + u, v, z + 0.212, m, "Z", 14)
    pipe([(mx, 1.52, z + 0.18), (mx - 0.03, 1.7, z + 0.17), (mx - 0.05, 2.0, z + 0.165), (mx - 0.03, 2.36, z + 0.24)], 0.009, "black", 6)
    pipe([(mx + 0.05, 2.18, mz - 0.05), (mx + 0.13, 2.5, z + 0.17), (mx + 0.06, 2.9, z + 0.05), (mx - 0.1, H + 0.09, z), (x0 + 0.1, H + 0.09, z), (x0 - 0.02, 2.8, z + 0.07)], 0.0085, "tyre", 7)


lift(-4.72, -1.9, -4.2)


# ---- The board: pale green, with the shadow of each tool painted in orange ----
def spanner(x, y, long, z=-8.768):
    """Ring at the top, open jaw below, thin in the middle."""
    t, big = 0.0075 + long * 0.017, 0.011 + long * 0.05
    for grow, m, depth, zz in ((0.007, "shadow", 0.002, -8.7785), (0, "steel", 0.007, z)):
        w, b = t + grow, big + grow
        # The outline once round: jaw, shank, ring.
        points = [(-w * 0.8, -long * 0.34), (-b * 1.05, -long * 0.41), (-b * 1.0, -long * 0.5 - b * 0.35), (-b * 0.42, -long * 0.5 - b * 0.2), (-b * 0.4, -long * 0.45), (b * 0.4, -long * 0.43), (b * 0.5, -long * 0.5), (b * 1.02, -long * 0.49), (b * 1.05, -long * 0.39), (w * 0.8, -long * 0.33), (w * 0.7, long * 0.36)]
        points += [(math.sin(a) * b, long * 0.42 - math.cos(a) * b) for a in [0.45 + k * (2 * math.pi - 0.9) / 14 for k in range(15)]]
        points += [(-w * 0.7, long * 0.36)]
        plate(points, depth, x, y, zz, 0, m)
    turned([(0.001, 0), (big * 0.55, 0), (0.001, 0.0012)], x, y + long * 0.42, z + 0.0036, "greased", "Z", 12)
    pipe([(x, y + long * 0.42 + big * 0.3, -8.78), (x, y + long * 0.42 + big * 0.3, -8.755)], 0.0025, "steel", 5)


BX0, BX1, BZ = -4.75, -1.25, -8.45
box(3.6, 1.24, 0.018, -3.0, 1.2, -8.79, "peg", 0.003)
for x, y, w, h in ((-3.0, 1.18, 3.66, 0.035), (-3.0, 2.43, 3.66, 0.035), (-4.81, 1.2, 0.035, 1.24), (-1.19, 1.2, 0.035, 1.24)):
    box(w, h, 0.035, x, y, -8.785, "bench", 0.004)
for k in range(15):
    spanner(-4.66 + k * 0.088, 2.16 + 0.09 * (k / 15), 0.36 - k * 0.0165)
for k in range(9):
    # Screwdrivers through a rail.
    x, long = -4.62 + k * 0.095, 0.26 - (k * 3 % 4) * 0.035
    m = ("red", "yellow", "black", "blue", "plastic-green")[k % 5]
    turned([(0.001, 0), (0.001, 0.001)], x, 1.7, -8.75, "steel", "Z", 4)
    spin([(0.006, 0), (0.014, 0.008), (0.016, 0.05), (0.013, 0.075), (0.015, 0.09), (0.008, 0.1), (0, 0.101)], x, 1.68, -8.75, m, 10)
    pipe([(x, 1.68, -8.75), (x, 1.68 - long * 0.55, -8.75)], 0.0036, "steel", 6)
box(0.94, 0.012, 0.045, -4.24, 1.672, -8.76, "girder", 0.002)
for k, long in enumerate((0.34, 0.31, 0.27)):
    # Hammers: ball pein, claw and mallet.
    x = -3.18 + k * 0.17
    for grow, m, z in ((0.006, "shadow", -8.7785), (0, "bench", -8.765)):
        plate([(-0.01 - grow, -long), (0.01 + grow, -long), (0.013 + grow, -long * 0.6), (0.008 + grow, 0), (-0.008 - grow, 0), (-0.013 - grow, -long * 0.6)], 0.002 if grow else 0.022, x, 2.36, z, 0, m)
    if k == 2:
        turned([(0.001, -0.055), (0.03, -0.055), (0.032, 0), (0.03, 0.055), (0.001, 0.055)], x, 2.355, -8.76, "tyre", "X", 18)
    else:
        turned([(0.001, -0.06), (0.018, -0.058), (0.018, -0.035), (0.011, -0.025), (0.014, 0.015), (0.01, 0.03), (0.017 if k == 0 else 0.006, 0.045), (0.001, 0.063)], x, 2.355, -8.76, "cast", "X", 16)
for k, m in enumerate(("red", "blue", "yellow", "black")):
    # Pliers hang open a little.
    x = -3.2 + k * 0.125
    plate([(-0.012, 0), (-0.014, 0.035), (-0.004, 0.07), (0.004, 0.07), (0.014, 0.035), (0.012, 0)], 0.01, x, 1.86, -8.768, 0, "cast")
    turned([(0.001, 0), (0.007, 0), (0.001, 0.003)], x, 1.868, -8.762, "steel", "Z", 10)
    for s in (-1, 1):
        pipe([(x + s * 0.006, 1.862, -8.768), (x + s * 0.024, 1.82, -8.766), (x + s * 0.027, 1.77, -8.766), (x + s * 0.018, 1.715, -8.768)], 0.0068, m, 8)
for k, big in enumerate((0.07, 0.055, 0.045)):
    # Pullers: a screw, a bar and two hooked legs.
    x, y = -2.55 + k * 0.17, 2.3
    pipe([(x, y + 0.07, -8.755), (x, y - big * 2.2, -8.755)], 0.0085, "steel", 8)
    turned([(0.001, 0), (0.014, 0), (0.014, 0.02), (0.001, 0.02)], x, y + 0.075, -8.765, "cast", "Z", 6)
    box(big * 2, 0.022, 0.018, x, y - 0.01, -8.757, "cast", 0.003)
    for s in (-1, 1):
        plate([(s * (big - 0.009), 0), (s * (big + 0.007), 0), (s * (big + 0.012), -big * 2), (s * (big + 0.002), -big * 2.7), (s * (big - 0.024), -big * 2.75), (s * (big - 0.02), -big * 2.5), (s * (big - 0.005), -big * 2.4)], 0.011, x, y, -8.757, 0, "cast")
for k in range(10):
    # Sockets on two strips, the biggest first.
    for row in range(2):
        size = 0.021 - k * 0.0011
        turned([(size * 0.55, 0.045), (size * 0.6, 0.03), (0.001, 0.028), (0.001, 0), (size, 0), (size, 0.045), (size * 0.55, 0.045)], -2.62 + k * 0.05, 1.93 - row * 0.075, -8.775, "steel", "Z", 12)
pipe([(-2.02, 2.32, -8.765), (-2.02, 2.06, -8.765)], 0.0085, "steel", 8)
turned([(0.001, 0), (0.021, 0), (0.019, 0.02), (0.001, 0.021)], -2.02, 2.325, -8.775, "steel", "Z", 16)
pipe([(-1.94, 2.02, -8.77), (-1.94, 2.13, -8.77), (-1.84, 2.2, -8.77), (-1.62, 2.2, -8.77), (-1.56, 2.12, -8.77), (-1.56, 2.02, -8.77)], 0.0065, "steel", 7)
plate([(0, 0), (0.38, 0), (0.38, 0.013), (0, 0.013)], 0.001, -1.94, 2.02, -8.77, 0, "steel")
plate([(-0.04, -0.06), (0.03, -0.07), (0.05, 0.03), (0.02, 0.06), (-0.03, 0.05)], 0.02, -1.95, 2.09, -8.77, 0, "red")
for k, (x, y, big, thin, m) in enumerate(((-1.42, 2.36, 0.15, 0.008, "tyre"), (-1.4, 2.36, 0.19, 0.007, "tyre"), (-1.45, 2.36, 0.11, 0.009, "tyre"), (-2.32, 1.72, 0.1, 0.009, "hose"), (-2.33, 1.725, 0.11, 0.009, "hose"), (-2.31, 1.72, 0.105, 0.009, "hose"))):
    ring(x, y, -8.765 + (k % 3) * 0.013, big, thin, m, sag=0.35 if m == "tyre" else 0.1)
for k in range(7):
    # Gaskets and clutch discs nobody throws away.
    x, y, big = -1.98 + (k % 4) * 0.15, 1.52 - (k // 4) * 0.14 + 0.02 * (k % 2), 0.055 - 0.006 * (k % 3)
    turned([(big * 0.5, 0.004), (big * 0.5, 0), (big, 0), (big, 0.006), (big * 0.5, 0.006)], x, y, -8.775, ("rusty", "cast", "steel", "copper")[k % 4], "Z", 22)

# ---- The bench ----
for k in range(4):
    box(BX1 - BX0 + r.uniform(-0.03, 0.03), 0.055, 0.155, (BX0 + BX1) / 2 + r.uniform(-0.01, 0.01), 0.86 + r.uniform(0, 0.004), BZ - 0.24 + k * 0.16, "bench", 0.009)
box(BX1 - BX0 - 0.2, 0.1, 0.03, (BX0 + BX1) / 2, 0.76, BZ + 0.24, "bench", 0.005)
for x in (BX0 + 0.1, (BX0 + BX1) / 2, BX1 - 0.1):
    for z in (BZ - 0.24, BZ + 0.22):
        # Angle iron.
        box(0.05, 0.84, 0.006, x, 0.022, z - 0.022, "girder", 0.001)
        box(0.006, 0.84, 0.05, x - 0.022, 0.022, z, "girder", 0.001)
    pipe([(x, 0.3, BZ - 0.22), (x, 0.8, BZ + 0.2)], 0.008, "girder", 6)
for k in range(3):
    box(BX1 - BX0 - 0.1, 0.022, 0.17, (BX0 + BX1) / 2, 0.24, BZ - 0.18 + k * 0.18, "bench", 0.004)
solid(BX0, BZ - 0.35, BX1, BZ + 0.35)
y = 0.917


def bottle(x, y, z, h, m, cap="black", wide=0.095, deep=0.055, turn=0.0):
    """A litre of oil: flat shoulders, a grip and a cap to one side."""
    c, s = math.cos(turn), math.sin(turn)
    w = wide / 2
    plate([(-w, 0), (w, 0), (w, h * 0.62), (w * 0.72, h * 0.84), (w * 0.62, h * 0.9), (w * 0.02, h * 0.9), (-w * 0.55, h * 0.8), (-w * 0.98, h * 0.62)], deep, x, y, z, turn, m)
    spin([(0.013, 0), (0.013, 0.012), (0.016, 0.012), (0.016, 0.034), (0, 0.034)], x + c * w * 0.32, y + h * 0.89, z - s * w * 0.32, cap, 12)
    plate([(-w * 0.8, h * 0.14), (w * 0.8, h * 0.14), (w * 0.8, h * 0.54), (-w * 0.8, h * 0.54)], deep + 0.002, x, y, z, turn, "paper")


def tin(x, y, z, big, h, m, open_=False):
    spin([(big, 0), (big * 1.03, 0.004), (big, 0.008), (big, h * 0.34), (big * 1.02, h * 0.36), (big, h * 0.38), (big, h * 0.64), (big * 1.02, h * 0.66), (big, h * 0.68), (big, h - 0.008), (big * 1.04, h - 0.004), (big * 1.04, h), (big * 0.92, h), (big * 0.92, h * (0.4 if open_ else 0.985)), (0, h * (0.4 if open_ else 0.985))], x, y, z, m, 22)


def crate(x, y, z, w, h, d, m, turn=0.0):
    """A plastic crate with a rim, ribs and something in it."""
    c, s = math.cos(turn), math.sin(turn)
    at = lambda u, v: (x + c * u + s * v, z - s * u + c * v)  # noqa: E731
    for u, v, a, b in ((0, d / 2, w, 0.008), (0, -d / 2, w, 0.008), (w / 2, 0, 0.008, d), (-w / 2, 0, 0.008, d)):
        p = at(u, v)
        box(a, h, b, p[0], y, p[1], m, 0.002, turn)
        box(a + 0.024, 0.02, b + 0.02, p[0], y + h - 0.02, p[1], m, 0.005, turn)
    for k in range(5):
        p = at((k - 2) * w * 0.21, d / 2 + 0.006)
        box(0.012, h * 0.85, 0.01, p[0], y, p[1], m, 0.002, turn)
    box(w - 0.01, 0.01, d - 0.01, x, y, z, m, 0.002, turn)
    for k in range(9):
        p = at(r.uniform(-0.38, 0.38) * w, r.uniform(-0.34, 0.34) * d)
        what = k % 3
        if what == 0:
            box(r.uniform(0.05, 0.12), 0.05, 0.05, p[0], y + h * 0.62, p[1], r.choice(("cast", "rusty", "alloy")), 0.012, r.uniform(0, 3), r.uniform(-0.5, 0.5))
        elif what == 1:
            spin([(0.02, 0), (0.045, 0.01), (0.045, 0.05), (0.02, 0.06)], p[0], y + h * 0.66, p[1], r.choice(("cast", "steel")), 14)
        else:
            pipe([(p[0] - 0.05, y + h * 0.7, p[1]), (p[0] + 0.02, y + h * 0.95, p[1] + 0.02), (p[0] + 0.07, y + h * 0.72, p[1] - 0.03)], 0.011, r.choice(("tyre", "rusty")), 7)


# A vice that has held a thousand things.
VX, VZ = -4.4, -8.25
spin([(0.085, 0), (0.085, 0.014), (0.05, 0.022), (0.05, 0.05)], VX, y, VZ, "lift", 22)
plate([(-0.05, 0.04), (0.05, 0.04), (0.055, 0.1), (0.035, 0.155), (0.03, 0.2), (-0.03, 0.2), (-0.035, 0.155), (-0.05, 0.1)], 0.1, VX, y, VZ - 0.045, math.pi / 2, "lift")
box(0.055, 0.055, 0.24, VX, y + 0.07, VZ + 0.05, "greased", 0.006)
plate([(-0.028, 0.055), (0.03, 0.055), (0.03, 0.2), (0.0, 0.2), (-0.02, 0.15)], 0.105, VX, y, VZ + 0.075, math.pi / 2, "lift")
for z in (VZ + 0.008, VZ + 0.034):
    box(0.125, 0.032, 0.012, VX, y + 0.168, z, "steel", 0.002)
pipe([(VX, y + 0.098, VZ + 0.15), (VX, y + 0.098, VZ + 0.235)], 0.014, "steel", 10)
pipe([(VX - 0.1, y + 0.07, VZ + 0.222), (VX + 0.11, y + 0.125, VZ + 0.222)], 0.0065, "steel", 7)
for d, a in ((-0.1, 0.07), (0.11, 0.125)):
    blob(VX + d, y + a, VZ + 0.222, 0.011, 0.011, 0.011, "steel")
# A bench grinder with guards and rests.
GX, GZ = -1.62, -8.47
box(0.17, 0.03, 0.13, GX, y, GZ, "cast", 0.01)
box(0.09, 0.07, 0.08, GX, y + 0.025, GZ, "cast", 0.012)
turned([(0.001, -0.1), (0.05, -0.098), (0.066, -0.075), (0.066, 0.075), (0.05, 0.098), (0.001, 0.1)], GX, y + 0.145, GZ, "gate", "X", 26)
for s in (-1, 1):
    turned([(0.001, s * 0.125), (0.074, s * 0.125), (0.076, s * 0.128), (0.076, s * 0.146), (0.074, s * 0.149), (0.001, s * 0.149)], GX, y + 0.145, GZ, "stone-wheel", "X", 30)
    turned([(0.001, s * 0.15), (0.03, s * 0.15), (0.026, s * 0.158), (0.001, s * 0.166)], GX, y + 0.145, GZ, "steel", "X", 16)
    guard = [(math.cos(a) * 0.086, math.sin(a) * 0.086) for a in [0.75 + k * 0.32 for k in range(13)]]
    pipe([(GX + s * 0.137, y + 0.145 + v, GZ + u) for u, v in guard], 0.019, "gate", 6)
    box(0.045, 0.006, 0.05, GX + s * 0.137, y + 0.12, GZ + 0.1, "steel", 0.002)
    pipe([(GX + s * 0.137, y + 0.118, GZ + 0.1), (GX + s * 0.09, y + 0.04, GZ + 0.05)], 0.006, "steel", 6)
for k in range(8):
    bottle(-4.02 + k * 0.105 + r.uniform(-0.01, 0.01), y, -8.66 + r.uniform(0, 0.03), 0.23 + 0.02 * (k % 2), ("blue", "yellow", "white", "red", "black", "plastic-green")[k * 5 % 6], ("black", "yellow", "red")[k % 3], turn=r.uniform(-0.3, 0.3))
for x, z, big, h, m, o in ((-3.08, -8.6, 0.055, 0.12, "tin", True), (-2.95, -8.65, 0.05, 0.15, "blue", False), (-2.84, -8.58, 0.05, 0.13, "red", True), (-3.78, -8.42, 0.075, 0.09, "tin", True), (-2.68, -8.64, 0.09, 0.19, "white", False)):
    tin(x, y, z, big, h, m, o)
for k in range(4):
    pipe([(-3.08 + 0.02 * math.cos(k * 2), y + 0.05, -8.6 + 0.02 * math.sin(k * 2)), (-3.08 + 0.05 * math.cos(k * 2), y + 0.2 + k * 0.012, -8.6 + 0.045 * math.sin(k * 2))], 0.0045, ("bench", "steel", "yellow", "black")[k], 6)
# A carburettor taken apart on a tray, a battery, an old radio, a flask and glasses.
box(0.42, 0.012, 0.28, -3.35, y, -8.3, "steel", 0.004, 0.08)
box(0.1, 0.07, 0.08, -3.42, y + 0.012, -8.32, "alloy", 0.012, 0.3)
spin([(0.034, 0), (0.034, 0.045), (0.041, 0.05), (0.041, 0.062), (0.03, 0.062), (0.028, 0.02)], -3.42, y + 0.08, -8.32, "alloy", 18)
spin([(0.03, 0), (0.038, 0.008), (0.036, 0.045), (0.02, 0.05)], -3.27, y + 0.012, -8.27, "brass", 16)
for k in range(9):
    bolt(-3.36 + r.uniform(-0.05, 0.2), y + 0.012, -8.3 + r.uniform(-0.1, 0.1), 0.006)
box(0.24, 0.17, 0.17, -2.38, y, -8.52, "black", 0.01)
box(0.245, 0.02, 0.175, -2.38, y + 0.165, -8.52, "tin", 0.006)
for s, m in ((-1, "red"), (1, "steel")):
    spin([(0.013, 0), (0.011, 0.022), (0, 0.023)], -2.38 + s * 0.08, y + 0.185, -8.47, m, 12)
box(0.29, 0.17, 0.09, -2.02, y, -8.58, "door-old", 0.012, 0.12)
turned([(0.001, 0), (0.058, 0), (0.05, 0.006), (0.001, 0.004)], -2.075, y + 0.085, -8.533, "black", "Z", 22)
box(0.1, 0.028, 0.004, -1.94, y + 0.115, -8.545, "cream", 0.001, 0.12)
pipe([(-2.12, y + 0.17, -8.57), (-2.25, y + 0.5, -8.6)], 0.002, "steel", 5)
spin([(0.055, 0), (0.06, 0.006), (0.06, 0.2), (0.05, 0.235), (0.045, 0.24), (0.047, 0.3), (0.036, 0.315), (0, 0.316)], -2.75, y, -8.38, "chest", 22)
spin([(0.0605, 0.05), (0.0612, 0.052), (0.0612, 0.15), (0.0605, 0.152)], -2.75, y, -8.38, "white", 22)
pipe([(-2.69, y + 0.2, -8.38), (-2.645, y + 0.18, -8.38), (-2.645, y + 0.08, -8.38), (-2.69, y + 0.06, -8.38)], 0.007, "chest", 7)
for x, z in ((-2.58, -8.28), (-2.49, -8.36)):
    spin([(0.0, 0.004), (0.026, 0.0), (0.033, 0.095), (0.031, 0.095), (0.024, 0.012)], x, y, z, "clear", 16)
    spin([(0.0, 0.01), (0.0245, 0.01), (0.029, 0.062), (0, 0.062)], x, y, z, "coffee", 16)
for x, z, t in ((-3.95, -8.27, 0.3), (-2.05, -8.3, 1.2)):
    # Rags, crumpled as cotton crumples.
    verts, faces, n = [], [], 13
    for i in range(n):
        for j in range(n):
            u, v = (i / (n - 1) - 0.5), (j / (n - 1) - 0.5)
            hump = max(0, 1 - 2.1 * math.hypot(u, v))
            h = 0.006 + hump * (0.035 + 0.022 * math.sin(u * 19 + t) * math.cos(v * 16 - t)) + 0.006 * math.sin(u * 31 + v * 23)
            c, s = math.cos(t), math.sin(t)
            verts.append((x + (c * u - s * v) * 0.27, -(z + (s * u + c * v) * 0.21), y + max(0.002, h)))
    for i in range(n - 1):
        for j in range(n - 1):
            a = i * n + j
            faces.append((a, a + 1, a + n + 1, a + n))
    o = new_object("rag", verts, faces, "rag", angle=80)
    if o.data.polygons[0].normal.z < 0:
        o.data.flip_normals()
    parts.append(o)
for k, (w, h, m) in enumerate(((0.44, 0.24, "plastic-red"), (0.4, 0.22, "blue"), (0.46, 0.26, "plastic-green"), (0.42, 0.23, "tin"))):
    crate(-4.35 + k * 0.62, 0.265, BZ - 0.02 + 0.03 * (k % 2), w, h, 0.34, m, r.uniform(-0.08, 0.08))
box(0.36, 0.24, 0.32, -1.76, 0.265, BZ, "card", 0.004, 0.1)
box(0.3, 0.2, 0.3, -1.76, 0.505, BZ, "card", 0.004, -0.12)


# ---- Drawers on castors ----
def chest(x, z, w, heights, y0=0.15, out=-1):
    deep, high = 0.44, sum(heights) + 0.06
    box(w, high, deep, x, y0, z, "chest", 0.012)
    at = y0 + 0.03
    for k, h in enumerate(heights):
        pull = 0.16 if k == out else 0.0
        box(w - 0.05, h - 0.01, 0.02 + pull, x, at, z + deep / 2 + pull / 2, "chest", 0.004)
        # A lip that fingers fit behind, bent from the same sheet.
        box(w - 0.06, 0.016, 0.016, x, at + h - 0.028, z + deep / 2 + pull + 0.016, "steel", 0.005)
        box(w - 0.07, 0.006, 0.004, x, at + h - 0.034, z + deep / 2 + pull + 0.012, "black", 0.001)
        if pull:
            box(w - 0.09, 0.004, pull - 0.03, x, at + h - 0.03, z + deep / 2 + pull / 2, "greased", 0.001)
            for j in range(7):
                pipe([(x - w * 0.36 + j * w * 0.11, at + h - 0.018, z + deep / 2 + 0.02), (x - w * 0.36 + j * w * 0.11, at + h - 0.018, z + deep / 2 + pull - 0.03)], 0.005, "steel", 6)
        at += h
    turned([(0.001, 0), (0.009, 0), (0.009, 0.006), (0.001, 0.007)], x + w / 2 - 0.03, y0 + high - 0.03, z + deep / 2, "steel", "Z", 12)
    box(w - 0.03, 0.006, deep - 0.03, x, y0 + high, z, "tyre", 0.002)
    for a in (-1, 1):
        for b in (-1, 1):
            cx, cz = x + a * (w / 2 - 0.07), z + b * (deep / 2 - 0.07)
            turned([(0.001, -0.016), (0.03, -0.016), (0.052, -0.014), (0.055, 0), (0.052, 0.014), (0.03, 0.016), (0.001, 0.016)], cx, 0.077, cz + 0.02, "tyre", "X", 18)
            for s in (-1, 1):
                plate([(-0.03, 0.09), (0.035, 0.09), (0.03, 0.045), (0.012, 0.0), (0.0, 0.0)], 0.003, cx + s * 0.021, 0.055, cz, -math.pi / 2, "steel")
            box(0.07, 0.006, 0.07, cx, y0 - 0.006, cz, "steel", 0.002)
    solid(x - w / 2, z - 0.25, x + w / 2, z + 0.25)
    return y0 + high


top_a = chest(-0.68, -8.54, 0.7, (0.2, 0.15, 0.11, 0.11, 0.09, 0.09), out=4)
pipe([(-1.03, 0.82, -8.68), (-1.09, 0.82, -8.68), (-1.09, 0.82, -8.4), (-1.03, 0.82, -8.4)], 0.011, "steel", 8)
top_b = chest(0.14, -8.54, 0.62, (0.22, 0.2, 0.17, 0.12, 0.12, 0.1, 0.1, 0.1))
# The folding tool box every mechanic carries.
c0 = top_a + 0.006
box(0.4, 0.12, 0.2, -0.72, c0, -8.52, "lift", 0.008)
for s in (-1, 1):
    box(0.4, 0.055, 0.094, -0.72, c0 + 0.12, -8.52 + s * 0.05, "lift", 0.006)
    box(0.41, 0.006, 0.1, -0.72, c0 + 0.172, -8.52 + s * 0.05, "lift", 0.002)
    for a in (-1, 1):
        plate([(-0.008, 0), (0.008, 0), (0.008, 0.13), (-0.008, 0.13)], 0.003, -0.72 + a * 0.203, c0 + 0.05, -8.52 + s * 0.06, math.pi / 2, "steel")
pipe([(-0.88, c0 + 0.17, -8.5), (-0.88, c0 + 0.24, -8.5), (-0.56, c0 + 0.24, -8.5), (-0.56, c0 + 0.17, -8.5)], 0.007, "steel", 8)
tin(-0.42, c0, -8.45, 0.045, 0.11, "yellow", True)
tin(0.0, top_b + 0.006, -8.6, 0.06, 0.17, "tin")
tin(0.14, top_b + 0.006, -8.56, 0.05, 0.13, "blue")
box(0.2, 0.1, 0.14, 0.3, top_b + 0.006, -8.55, "card", 0.004, 0.2)


# ---- A four-cylinder engine on its stand, pulleys towards the door ----
def engine(x, y, z):
    """y is the middle of the crank; the front of the engine looks along +z."""
    A = lambda dx, dy, dz: (x + dx, y + dy, z + dz)  # noqa: E731
    # Block, wider at the crankcase, with ribs, core plugs and a machined edge.
    for lo, hi, w, m in ((-0.06, 0.06, 0.29, "cast"), (0.06, 0.25, 0.225, "cast"), (0.25, 0.262, 0.245, "steel")):
        box(w, hi - lo, 0.46, x, y + lo, z, m, 0.012 if m == "cast" else 0.002)
    for k in range(5):
        for s in (-1, 1):
            box(0.014, 0.27, 0.014, x + s * 0.12, y - 0.04, z - 0.2 + k * 0.1, "cast", 0.004)
    for k in range(4):
        turned([(0.001, 0), (0.019, 0), (0.019, 0.004), (0.014, 0.001), (0.001, 0.001)], x + 0.1125, y + 0.15, z - 0.15 + k * 0.1, "brass", "X", 16)
    # Sump, deep at the back.
    box(0.27, 0.012, 0.47, x, y - 0.072, z, "steel", 0.002)
    plate([(-0.225, 0), (0.225, 0), (0.225, -0.06), (0.02, -0.075), (-0.03, -0.17), (-0.21, -0.17)], 0.235, x, y - 0.072, z, -math.pi / 2, "black")
    bolt(x + 0.05, y - 0.2, z - 0.24, 0.01, "Z")
    for k in range(8):
        for s in (-1, 1):
            bolt(x + s * 0.126, y - 0.09, z - 0.21 + k * 0.06, 0.006)
    # Head and cam cover.
    box(0.235, 0.105, 0.465, x, y + 0.262, z, "alloy", 0.008)
    plate([(-0.105, 0), (0.105, 0), (0.105, 0.03), (0.085, 0.062), (0.03, 0.078), (-0.03, 0.078), (-0.085, 0.062), (-0.105, 0.03)], 0.45, x, y + 0.367, z, 0, "wrinkle")
    box(0.225, 0.01, 0.46, x, y + 0.365, z, "tyre", 0.002)
    for k in range(5):
        for s in (-1, 1):
            bolt(x + s * 0.094, y + 0.4, z - 0.2 + k * 0.1, 0.008)
    for k in range(6):
        box(0.05, 0.004, 0.4, x - 0.0, y + 0.4455, z, "wrinkle", 0.001) if k == 0 else None
    spin([(0.03, 0), (0.03, 0.012), (0.036, 0.014), (0.036, 0.03), (0.028, 0.034), (0, 0.034)], x + 0.0, y + 0.445, z + 0.15, "black", 20)
    # Leads to the plugs, combed over the cover.
    for k in range(4):
        pz = z - 0.165 + k * 0.105
        spin([(0.012, 0), (0.012, 0.035), (0.009, 0.05)], x + 0.055, y + 0.435, pz, "tyre", 10)
        pipe([A(0.055, 0.485, pz - z), A(0.05, 0.525, pz - z - 0.01), A(-0.03, 0.51, pz - z - 0.05), A(-0.1, 0.46, -0.2), A(-0.15, 0.36, -0.27)], 0.0045, "leads", 7)
    turned([(0.001, -0.245), (0.035, -0.245), (0.04, -0.26), (0.04, -0.3), (0.03, -0.33), (0.001, -0.335)], x - 0.05, y + 0.31, z, "black", "Z", 18)
    # Exhaust side: a cast manifold hugging the head, its four branches meeting low down.
    for k in range(4):
        pz = z - 0.165 + k * 0.11
        box(0.014, 0.07, 0.07, x + 0.124, y + 0.28, pz, "rusty", 0.004)
        turned_at = [(x + 0.13, y + 0.315, pz), (x + 0.175, y + 0.31, pz), (x + 0.2, y + 0.26, pz + (z - pz) * 0.35), (x + 0.2, y + 0.16, pz + (z - pz) * 0.8), (x + 0.195, y + 0.09, z)]
        pipe(turned_at, 0.0225, "rusty", 12)
        for v in (-1, 1):
            bolt(x + 0.131, y + 0.315 + v * 0.026, pz + 0.024, 0.0065, "X")
    spin([(0.046, 0), (0.046, 0.012), (0.034, 0.014), (0.036, 0.06)], x + 0.195, y + 0.035, z, "rusty", 18)
    # Inlet side: a plenum with runners, a throttle and the filter below.
    for k in range(4):
        pz = z - 0.165 + k * 0.11
        pipe([(x - 0.115, y + 0.31, pz), (x - 0.16, y + 0.325, pz), (x - 0.205, y + 0.31, pz)], 0.021, "alloy", 12)
        spin([(0.008, 0), (0.008, 0.045), (0.011, 0.045), (0.011, 0.065)], x - 0.14, y + 0.34, pz, "plastic-green", 10)
    pipe([(x - 0.155, y + 0.412, z - 0.2), (x - 0.155, y + 0.412, z + 0.19)], 0.009, "steel", 8)
    turned([(0.001, -0.225), (0.03, -0.222), (0.042, -0.2), (0.042, 0.19), (0.036, 0.215), (0.036, 0.245), (0.001, 0.246)], x - 0.235, y + 0.3, z, "alloy", "Z", 24)
    turned([(0.045, 0.244), (0.045, 0.252), (0.034, 0.252), (0.03, 0.29), (0.026, 0.29), (0.026, 0.25)], x - 0.235, y + 0.3, z, "steel", "Z", 24)
    turned([(0.001, 0), (0.036, 0), (0.038, 0.01), (0.038, 0.075), (0.03, 0.085), (0.001, 0.088)][::-1], x - 0.215, y + 0.02, z - 0.08, "white", "X", 22)
    pipe([(x - 0.12, y + 0.12, z + 0.06), (x - 0.17, y + 0.13, z + 0.06), (x - 0.2, y + 0.24, z + 0.02)], 0.012, "tyre", 8)
    # Front: cover, crank, pump and alternator pulleys, and one belt round them.
    plate([(-0.13, -0.06), (0.13, -0.06), (0.12, 0.08), (0.1, 0.3), (0.06, 0.37), (-0.06, 0.37), (-0.1, 0.3), (-0.12, 0.08)], 0.022, x, y, z + 0.243, 0, "alloy")
    for dx, dy in ((-0.105, -0.03), (0.105, -0.03), (-0.1, 0.12), (0.1, 0.12), (-0.075, 0.31), (0.075, 0.31)):
        bolt(x + dx, y + dy, z + 0.254, 0.008, "Z")
    pulleys = ((0.0, 0.0, 0.074, "cast"), (0.145, 0.165, 0.033, "steel"), (0.0, 0.215, 0.06, "cast"), (-0.125, 0.11, 0.036, "steel"))
    for dx, dy, big, m in pulleys:
        turned([(0.001, 0.262), (big * 0.82, 0.262), (big * 1.04, 0.268), (big * 0.92, 0.274), (big, 0.276), (big * 0.93, 0.28), (big, 0.284), (big * 0.93, 0.288), (big * 1.04, 0.296), (big * 0.86, 0.298), (big * 0.8, 0.284), (big * 0.36, 0.282), (big * 0.3, 0.3), (0.001, 0.302)], x + dx, y + dy, z, m, "Z", 30)
    belt = []
    for cx, cy, big, a0, a1 in ((0.0, 0.0, 0.074, -2.72, -0.52), (0.145, 0.165, 0.033, -0.52, 1.05), (0.0, 0.215, 0.06, 1.05, 2.42), (-0.125, 0.11, 0.036, 2.42, 3.56)):
        belt += [(x + cx + math.cos(a0 + (a1 - a0) * k / 6) * (big + 0.003), y + cy + math.sin(a0 + (a1 - a0) * k / 6) * (big + 0.003)) for k in range(7)]
    verts, faces, n = [], [], len(belt)
    for bx, by in belt:
        verts += [(bx, -(z + 0.27), by), (bx, -(z + 0.293), by)]
    for k in range(n):
        a, b = 2 * k, 2 * ((k + 1) % n)
        faces += [(a, a + 1, b + 1, b), (a, b, b + 1, a + 1)]
    parts.append(new_object("belt", verts, faces, "tyre", smooth=False))
    # Alternator, with slots.
    turned([(0.001, 0.13), (0.05, 0.135), (0.062, 0.15), (0.062, 0.235), (0.05, 0.255), (0.02, 0.262)], x + 0.145, y + 0.165, z, "alloy", "Z", 26)
    for k in range(14):
        a = 2 * math.pi * k / 14
        parts.append(rounded_box((0.006, 0.05, 0.012), (x + 0.145 + math.cos(a) * 0.0615, -(z + 0.19), y + 0.165 + math.sin(a) * 0.0615), "black", 0.001, (0, -a + math.pi / 2, 0), 1))
    # A hose neck where the radiator was.
    pipe([(x - 0.03, y + 0.33, z + 0.23), (x - 0.03, y + 0.37, z + 0.29), (x - 0.05, y + 0.43, z + 0.33)], 0.021, "alloy", 12)
    pipe([(x - 0.05, y + 0.42, z + 0.325), (x - 0.06, y + 0.47, z + 0.35), (x - 0.12, y + 0.5, z + 0.36)], 0.025, "tyre", 12)
    # Flywheel and its teeth at the back.
    turned([(0.001, -0.24), (0.148, -0.24), (0.152, -0.25), (0.152, -0.262), (0.138, -0.266), (0.001, -0.268)], x, y + 0.03, z, "steel", "Z", 48)


EX, EY, EZ = 1.35, 0.95, -7.25
engine(EX, EY, EZ)
# The stand: a T on castors, a post, a head that turns and four adjustable fingers.
box(0.075, 0.075, 0.86, EX, 0.1, EZ - 0.14, "chest", 0.006)
box(0.78, 0.075, 0.075, EX, 0.1, EZ - 0.55, "chest", 0.006)
box(0.42, 0.06, 0.06, EX, 0.1, EZ + 0.27, "chest", 0.006)
box(0.075, 0.86, 0.075, EX, 0.17, EZ - 0.52, "chest", 0.006)
plate([(0, 0), (0.24, 0), (0, 0.32)], 0.012, EX, 0.17, EZ - 0.49, -math.pi / 2, "chest")
turned([(0.001, -0.62), (0.05, -0.62), (0.05, -0.42), (0.001, -0.42)], EX, EY + 0.03, EZ, "chest", "Z", 24)
turned([(0.001, -0.42), (0.11, -0.42), (0.11, -0.405), (0.001, -0.405)], EX, EY + 0.03, EZ, "steel", "Z", 28)
for a in (0.7, 2.4, 3.9, 5.5):
    u, v = math.cos(a), math.sin(a)
    pipe([(EX + u * 0.07, EY + 0.03 + v * 0.07, EZ - 0.4), (EX + u * 0.13, EY + 0.03 + v * 0.13, EZ - 0.385), (EX + u * 0.13, EY + 0.03 + v * 0.13, EZ - 0.25)], 0.014, "steel", 9)
pipe([(EX - 0.02, EY + 0.03, EZ - 0.6), (EX + 0.24, EY + 0.13, EZ - 0.6)], 0.01, "steel", 8)
for dx, dz in ((-0.36, -0.55), (0.36, -0.55), (-0.18, 0.27), (0.18, 0.27)):
    turned([(0.001, -0.014), (0.03, -0.014), (0.046, -0.012), (0.048, 0), (0.046, 0.012), (0.03, 0.014), (0.001, 0.014)], EX + dx, 0.07, EZ + dz, "tyre", "X", 18)
    for s in (-1, 1):
        plate([(-0.028, 0.045), (0.028, 0.045), (0.01, -0.01), (-0.01, -0.01)], 0.003, EX + dx + s * 0.019, 0.07, EZ + dz, math.pi / 2, "steel")
box(0.5, 0.05, 0.42, EX, 0.022, EZ + 0.05, "greased", 0.018, 0.06)
solid(EX - 0.4, EZ - 0.62, EX + 0.4, EZ + 0.36)

# ---- The compressor, as big and as worn as those along the road ----
CX_, CY_, CZ_ = -4.93, 0.43, -6.55
turned([(0.001, -0.66), (0.08, -0.655), (0.17, -0.62), (0.215, -0.56), (0.225, -0.5), (0.225, 0.5), (0.215, 0.56), (0.17, 0.62), (0.08, 0.655), (0.001, 0.66)], CX_, CY_, CZ_, "tank-grey", "Z", 36)
for z in (-0.5, 0.5):
    turned([(0.2255, z - 0.006), (0.229, z - 0.003), (0.229, z + 0.003), (0.2255, z + 0.006)], CX_, CY_, CZ_, "tank-grey", "Z", 36)
for s in (-1, 1):
    turned([(0.001, -0.022), (0.04, -0.022), (0.085, -0.026), (0.1, -0.018), (0.102, 0), (0.1, 0.018), (0.085, 0.026), (0.04, 0.022), (0.001, 0.022)], CX_ + s * 0.21, 0.125, CZ_ + 0.42, "tyre", "X", 24)
    plate([(-0.03, 0), (0.03, 0), (0.06, 0.16), (-0.06, 0.16)], 0.008, CX_ + s * 0.16, 0.12, CZ_ + 0.42, math.pi / 2, "girder")
    plate([(-0.05, 0.0), (0.05, 0.0), (0.05, 0.2), (-0.05, 0.2)], 0.008, CX_ + s * 0.13, 0.03, CZ_ - 0.42, math.pi / 2, "girder")
box(0.36, 0.012, 0.09, CX_, 0.024, CZ_ - 0.42, "girder", 0.002)
box(0.3, 0.016, 0.92, CX_, CY_ + 0.23, CZ_, "girder", 0.003)
for z in (-0.4, 0.4):
    box(0.26, 0.06, 0.02, CX_, CY_ + 0.18, CZ_ + z, "girder", 0.002)
# Pump: crankcase, two finned cylinders and the copper pipe back to the tank.
PZ_ = CZ_ - 0.26
box(0.19, 0.15, 0.24, CX_, CY_ + 0.245, PZ_, "cast", 0.03)
for s in (-1, 1):
    zz = PZ_ + s * 0.068
    spin([(0.036, 0), (0.036, 0.19)], CX_, CY_ + 0.39, zz, "cast", 18)
    for k in range(9):
        spin([(0.034, 0), (0.06, 0.0), (0.06, 0.006), (0.034, 0.006)], CX_, CY_ + 0.4 + k * 0.0155, zz, "cast", 20)
    box(0.13, 0.05, 0.115, CX_, CY_ + 0.545, zz, "alloy", 0.012)
    for k in range(5):
        box(0.004, 0.022, 0.1, CX_ - 0.05 + k * 0.025, CY_ + 0.593, zz, "alloy", 0.001)
pipe([(CX_ - 0.06, CY_ + 0.57, PZ_ + 0.07), (CX_ - 0.13, CY_ + 0.57, PZ_ + 0.09), (CX_ - 0.17, CY_ + 0.45, PZ_ + 0.12), (CX_ - 0.17, CY_ + 0.28, PZ_ + 0.2), (CX_ - 0.12, CY_ + 0.18, PZ_ + 0.24)], 0.0095, "copper", 9)
spin([(0.03, 0), (0.045, 0.01), (0.045, 0.055), (0.03, 0.065), (0, 0.065)], CX_ + 0.03, CY_ + 0.6, PZ_ - 0.07, "black", 18)
# Motor with fins, wheel and belts behind a guard of wire.
MZ_ = CZ_ + 0.26
turned([(0.001, -0.09), (0.05, -0.09), (0.083, -0.07), (0.083, 0.08), (0.075, 0.1), (0.03, 0.115), (0.001, 0.115)], CX_ - 0.02, CY_ + 0.34, MZ_, "gate", "X", 26)
for k in range(20):
    a = 2 * math.pi * k / 20
    parts.append(rounded_box((0.13, 0.006, 0.016), (CX_ - 0.02, -(MZ_ + math.cos(a) * 0.088), CY_ + 0.34 + math.sin(a) * 0.088), "gate", 0.001, (a + math.pi / 2, 0, 0), 1))
box(0.12, 0.03, 0.17, CX_ - 0.02, CY_ + 0.246, MZ_, "gate", 0.004)
BX_ = CX_ + 0.135
for (dy, dz, big, spokes) in ((0.36, PZ_, 0.15, 5), (0.34, MZ_, 0.052, 0)):
    turned([(big * 0.86, -0.016), (big, -0.018), (big * 0.95, -0.008), (big, 0), (big * 0.95, 0.008), (big, 0.018), (big * 0.86, 0.016), (big * 0.84, 0)][::-1] + [(big * 0.86, -0.016)], BX_, CY_ + dy, dz, "cast", "X", 36)
    turned([(0.001, -0.02), (0.026, -0.02), (0.026, 0.024), (0.001, 0.024)], BX_, CY_ + dy, dz, "cast", "X", 14)
    for k in range(spokes):
        a = 2 * math.pi * k / spokes
        parts.append(rounded_box((0.012, big * 0.85, 0.024), (BX_, -(dz + math.cos(a) * big * 0.45), CY_ + dy + math.sin(a) * big * 0.45), "cast", 0.003, (-a, 0, 0), 1))
for d in (-0.009, 0.009):
    pipe([(BX_ + d, CY_ + 0.36 + 0.152, PZ_), (BX_ + d, CY_ + 0.34 + 0.054, MZ_)], 0.0055, "tyre", 6)
    pipe([(BX_ + d, CY_ + 0.36 - 0.152, PZ_), (BX_ + d, CY_ + 0.34 - 0.054, MZ_)], 0.0055, "tyre", 6)
oval = lambda grow, x: [(x, CY_ + 0.355 + math.sin(a) * (0.17 + grow) * (1 if math.cos(a) < 0 else 0.62 + 0.38 * abs(math.sin(a))), (PZ_ + MZ_) / 2 + math.cos(a) * (0.43 + grow)) for a in [2 * math.pi * k / 40 for k in range(41)]]  # noqa: E731
for x in (BX_ - 0.03, BX_ + 0.05):
    pipe(oval(0, x), 0.006, "yellow", 6)
for g in (-0.045, -0.09, -0.13):
    pipe(oval(g, BX_ + 0.051), 0.002, "yellow", 4)
for k in range(26):
    zz = PZ_ - 0.15 + k * 0.031
    t = max(-1, min(1, (zz - (PZ_ + MZ_) / 2) / 0.43))
    h = 0.17 * math.sqrt(1 - t * t) * (1 if t < 0 else 0.62 + 0.38 * math.sqrt(1 - t * t))
    pipe([(BX_ + 0.052, CY_ + 0.355 - h, zz), (BX_ + 0.052, CY_ + 0.355 + h, zz)], 0.0017, "yellow", 4)
# Gauge, switch, and a hose that ends up on its hook.
turned([(0.001, 0), (0.032, 0), (0.034, 0.014), (0.029, 0.018), (0.001, 0.016)], CX_ + 0.03, CY_ + 0.32, CZ_ + 0.5, "white", "Z", 20)
box(0.08, 0.1, 0.07, CX_ - 0.06, CY_ + 0.25, CZ_ + 0.47, "black", 0.008)
pipe([(CX_ + 0.03, CY_ + 0.2, CZ_ + 0.5), (CX_ + 0.03, CY_ + 0.3, CZ_ + 0.5)], 0.008, "brass", 8)
solid(CX_ - 0.3, CZ_ - 0.68, CX_ + 0.3, CZ_ + 0.68)
hook = (-5.32, 2.05, -5.55)
pipe([(CX_ + 0.03, CY_ + 0.25, CZ_ + 0.52), (CX_ + 0.1, 0.35, CZ_ + 0.75), (-5.1, 0.05, -5.7), (-5.2, 0.05, -5.35), (-5.28, 0.7, -5.4), (hook[0], hook[1], hook[2] + 0.02)], 0.0095, "hose", 8)
for k in range(8):
    ring(hook[0] + 0.012 * (k % 4), hook[1], hook[2] + 0.012 * (k // 2), 0.24 + 0.022 * (k * 3 % 5), 0.0095, "hose", "X", 0.7 + 0.06 * (k % 3), 30)
pipe([(-5.35, 2.06, -5.55), (-5.25, 2.04, -5.55), (-5.24, 2.09, -5.55)], 0.01, "steel", 7)
box(0.05, 0.15, 0.025, -5.24, 0.9, -5.33, "steel", 0.008, 0, 0.2)

# ---- Gas for welding, on its trolley ----
for k, (m, big, h) in enumerate((("lift", 0.105, 1.28), ("chest", 0.12, 1.06))):
    z = -7.62 - k * 0.27
    spin([(big * 0.92, 0), (big, 0.03), (big, h * 0.84), (big * 0.9, h * 0.91), (big * 0.6, h * 0.965), (0.036, h * 0.985), (0.036, h + 0.02), (0.022, h + 0.02), (0.022, h + 0.06), (0.03, h + 0.062), (0.03, h + 0.08), (0, h + 0.08)], -5.17, 0.05, z, m, 28)
    pipe([(-5.17, h + 0.09, z), (-5.08, h + 0.095, z), (-5.03, h + 0.07, z)], 0.011, "brass", 9)
    for a, d in ((-5.03, 0.03), (-5.03, -0.04)):
        turned([(0.001, 0), (0.03, 0), (0.031, 0.015), (0.001, 0.018)], a + 0.02, h + 0.1, z + d, "white", "X", 18)
for z in (-7.45, -7.62, -7.89, -8.06):
    pipe([(-5.32, 0.05, z), (-5.32, 1.15, z)], 0.013, "girder", 8)
for y_ in (0.35, 0.85):
    pipe([(-5.32, y_, -8.06), (-5.03, y_, -8.04), (-5.03, y_, -7.46), (-5.32, y_, -7.45)], 0.007, "steel", 6)
box(0.32, 0.02, 0.64, -5.17, 0.03, -7.755, "girder", 0.003)
for k in range(4):
    ring(-5.0 + 0.012 * k, 1.05, -7.72 - 0.02 * k, 0.17 + 0.012 * k, 0.007, "red" if k % 2 else "tyre", "X", 0.5)
solid(-5.34, -8.1, -4.98, -7.42)


# ---- The trolley jack: two cheeks of steel plate, rollers in front, castors behind ----
def jack(x, z, turn, raised=0.0):
    c, s = math.cos(turn), math.sin(turn)
    at = lambda u, v: (x + c * u + s * v, z - s * u + c * v)  # noqa: E731
    for side in (-1, 1):
        p = at(0, side * 0.095)
        plate([(-0.3, 0.05), (-0.24, 0.035), (0.29, 0.032), (0.33, 0.05), (0.33, 0.085), (0.28, 0.1), (0.05, 0.115), (-0.12, 0.165), (-0.2, 0.172), (-0.28, 0.14), (-0.31, 0.09)], 0.007, p[0], 0.022, p[1], turn, "chest")
        p = at(0, side * 0.102)
        plate([(-0.24, 0.04), (0.3, 0.037), (0.3, 0.048), (-0.24, 0.052)], 0.012, p[0], 0.022, p[1], turn, "chest")
        for u, v in ((-0.21, 0.13), (0.3, 0.068), (-0.05, 0.1)):
            q = at(u, side * 0.099)
            parts.append(ball((q[0], -q[1], 0.022 + v), (0.014, 0.014, 0.014), "steel"))
        # Rollers of cast iron, and castors that swivel.
        for u, big, wide, off in ((0.3, 0.04, 0.034, 0.122), (-0.27, 0.027, 0.02, 0.115)):
            q = at(u, side * off)
            o = lathe([(0.001, -wide / 2), (big * 0.92, -wide / 2), (big, -wide / 2 + 0.004), (big, wide / 2 - 0.004), (big * 0.92, wide / 2), (big * 0.5, wide / 2), (big * 0.45, wide / 2 - 0.005), (0.001, wide / 2 - 0.005)], (0, 0, 0), "steel" if big > 0.03 else "cast", "Y", 22)
            o.location, o.rotation_euler = (q[0], -q[1], 0.022 + big), (0, 0, turn)
            parts.append(o)
        q = at(-0.27, side * 0.115)
        box(0.05, 0.02, 0.045, q[0], 0.074, q[1], "chest", 0.006, turn)
    p = at(-0.02, 0)
    box(0.44, 0.012, 0.18, p[0], 0.09, p[1], "chest", 0.003, turn)
    for u in (0.3, -0.21):
        a, b = at(u, -0.1), at(u, 0.1)
        pipe([(a[0], 0.09 if u > 0 else 0.15, a[1]), (b[0], 0.09 if u > 0 else 0.15, b[1])], 0.013, "steel", 10)
    # The arm, its saddle with a rubber cup, and the ram that lifts it.
    rise = raised
    for side in (-1, 1):
        p = at(0, side * 0.052)
        plate([(-0.17, 0.1), (-0.1, 0.085), (0.22, 0.07 + rise), (0.27, 0.085 + rise), (0.265, 0.125 + rise), (0.2, 0.135 + rise), (-0.1, 0.155), (-0.17, 0.14)], 0.008, p[0], 0.022, p[1], turn, "chest")
    p = at(0.05, 0)
    box(0.26, 0.007, 0.1, p[0], 0.15 + rise * 0.55, p[1], "chest", 0.002, turn)
    box(0.12, 0.002, 0.075, p[0], 0.157 + rise * 0.55, p[1], "paper", 0.0005, turn)
    p = at(0.235, 0)
    spin([(0.03, 0), (0.03, 0.03), (0.05, 0.036), (0.054, 0.05), (0.05, 0.056), (0.043, 0.05), (0, 0.047)], p[0], 0.135 + rise, p[1], "tyre", 24)
    for k in range(6):
        a = k * math.pi / 3
        box(0.012, 0.012, 0.016, p[0] + math.cos(a) * 0.045, 0.186 + rise, p[1] + math.sin(a) * 0.045, "tyre", 0.002, -a)
    a, b = at(-0.2, 0), at(-0.02, 0)
    pipe([(a[0], 0.13, a[1]), (b[0], 0.13, b[1])], 0.03, "cast", 14)
    # Handle socket, and the handle in two lengths with a rubber grip.
    a, b, d, e, f = at(-0.25, 0), at(-0.33, 0), at(-0.5, 0.0), at(-0.72, 0), at(-0.86, 0)
    pipe([(a[0], 0.15, a[1]), (b[0], 0.26, b[1])], 0.023, "chest", 12)
    pipe([(b[0], 0.25, b[1]), (d[0], 0.55, d[1]), (e[0], 0.95, e[1])], 0.0145, "steel", 10)
    pipe([(e[0], 0.93, e[1]), (f[0], 1.2, f[1])], 0.0195, "tyre", 12)
    a, b = at(-0.265, -0.05), at(-0.265, 0.05)
    pipe([(a[0], 0.18, a[1]), (b[0], 0.18, b[1])], 0.009, "steel", 8)
    pipe([(at(-0.02, -0.095)[0], 0.15, at(-0.02, -0.095)[1]), (at(-0.0, -0.095)[0], 0.25, at(-0.0, -0.095)[1]), (at(-0.0, 0.095)[0], 0.25, at(-0.0, 0.095)[1]), (at(-0.02, 0.095)[0], 0.15, at(-0.02, 0.095)[1])], 0.008, "tyre", 8)


jack(0.35, -3.4, 0.62)


def stand(x, z, turn, high, paint):
    """Four legs pressed from sheet, a tube, and a toothed bar with a saddle."""
    for k in range(4):
        a = turn + math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        for bend in (-0.42, 0.42):
            # Each leg is folded along the middle, wide at the foot.
            foot, head = (x + c * 0.145, z + s * 0.145), (x + c * 0.03, z + s * 0.03)
            u, w = math.cos(a + math.pi / 2) * bend, math.sin(a + math.pi / 2) * bend
            verts = [(foot[0], -foot[1], 0.024), (foot[0] + u * 0.13 - c * 0.02, -(foot[1] + w * 0.13 - s * 0.02), 0.024), (head[0] + u * 0.05, -(head[1] + w * 0.05), 0.265), (head[0], -head[1], 0.27)]
            parts.append(new_object("leg", verts, [(0, 1, 2, 3), (3, 2, 1, 0)], paint, smooth=False))
        f = (x + c * 0.145, z + s * 0.145)
        box(0.05, 0.005, 0.05, f[0], 0.022, f[1], paint, 0.001, -a)
    spin([(0.026, 0.2), (0.026, 0.29), (0.021, 0.29)], x, 0, z, paint, 18)
    box(0.026, high - 0.12, 0.02, x, 0.14, z, "steel", 0.002, turn)
    for k in range(7):
        c, s = math.cos(turn), math.sin(turn)
        box(0.006, 0.01, 0.018, x + c * 0.015, 0.31 + k * 0.02, z - s * 0.015, "steel", 0.001, turn) if 0.31 + k * 0.02 < high else None
    plate([(-0.055, 0.02), (-0.045, 0.0), (0.045, 0.0), (0.055, 0.02), (0.05, 0.042), (0.022, 0.018), (-0.022, 0.018), (-0.05, 0.042)], 0.045, x, high, z, turn, "steel")
    pipe([(x + math.cos(turn) * 0.03, 0.27, z - math.sin(turn) * 0.03), (x + math.cos(turn) * 0.09, 0.25, z - math.sin(turn) * 0.09), (x + math.cos(turn) * 0.11, 0.21, z - math.sin(turn) * 0.11)], 0.006, "steel", 7)


for x, z, t, h in ((-0.62, -5.45, 0.2, 0.42), (-0.28, -5.62, 0.9, 0.36), (1.62, -4.9, 0.5, 0.4), (1.86, -5.15, 1.2, 0.35)):
    stand(x, z, t, h, "chest" if x < 0 else "gate")

# ---- On the walls: a fan, inner tubes on nails, belts, a fire extinguisher, wires ----
FX, FY, FZ = -5.12, 2.75, -2.2
box(0.02, 0.18, 0.12, -5.34, FY - 0.2, FZ, "iron", 0.004)
pipe([(-5.33, FY - 0.12, FZ), (-5.27, FY - 0.12, FZ), (-5.25, FY, FZ)], 0.016, "iron", 9)
turned([(0.001, 0), (0.045, 0.008), (0.062, 0.04), (0.062, 0.11), (0.045, 0.14), (0.001, 0.15)], FX - 0.18, FY, FZ, "gate", "X", 22)
for depth, big in ((0.0, 0.14), (0.02, 0.2), (0.055, 0.225), (0.09, 0.2), (0.105, 0.14), (0.11, 0.08)):
    points = [(FX - 0.03 + depth, FY + math.sin(a) * big, FZ + math.cos(a) * big) for a in [2 * math.pi * k / 36 for k in range(37)]]
    pipe(points, 0.0045 if big > 0.22 else 0.0022, "steel", 5)
for k in range(28):
    a, twist = 2 * math.pi * k / 28, 0.35
    pipe([(FX + 0.082, FY + math.sin(a) * 0.045, FZ + math.cos(a) * 0.045), (FX + 0.06, FY + math.sin(a + twist * 0.6) * 0.2, FZ + math.cos(a + twist * 0.6) * 0.2), (FX + 0.025, FY + math.sin(a + twist) * 0.225, FZ + math.cos(a + twist) * 0.225), (FX - 0.01, FY + math.sin(a + twist) * 0.2, FZ + math.cos(a + twist) * 0.2)], 0.0014, "steel", 4)
turned([(0.001, 0.05), (0.045, 0.05), (0.045, 0.056), (0.001, 0.058)], FX + 0.028, FY, FZ, "blue", "X", 22)
for k in range(3):
    # Blades that widen and twist.
    a0, verts = 2 * math.pi * k / 3, []
    for i in range(6):
        d = 0.03 + i * 0.032
        for j in range(5):
            w = (j / 4 - 0.5) * (0.35 + 0.75 * math.sin(math.pi * min(1, i / 5 * 0.8 + 0.15)))
            a = a0 + w + i * 0.07
            verts.append((FX + 0.02 + w * 0.045, -(FZ + math.cos(a) * d), FY + math.sin(a) * d))
    faces = [(i * 5 + j, i * 5 + j + 1, i * 5 + j + 6, i * 5 + j + 5) for i in range(5) for j in range(4)]
    parts.append(new_object("blade", verts, faces + [f[::-1] for f in faces], "blue", smooth=False))
pipe([(-5.33, FY - 0.2, FZ + 0.03), (-5.33, 1.9, FZ + 0.03)], 0.005, "black", 5)
for k, (x, y_, z, big, thin) in enumerate(((0.92, 2.98, -8.76, 0.3, 0.042), (1.0, 2.96, -8.68, 0.28, 0.04), (1.72, 3.02, -8.77, 0.26, 0.036), (2.4, 2.95, -8.76, 0.31, 0.045), (2.46, 2.93, -8.67, 0.27, 0.04))):
    ring(x, y_, z, big, thin, "tyre", sag=0.24 + 0.05 * (k % 2), steps=40)
    pipe([(x, y_ - 0.02, -8.84), (x, y_ - 0.02, z + 0.06), (x, y_ + 0.03, z + 0.07)], 0.008, "steel", 6)
for k in range(9):
    ring(3.0 + k * 0.062, 2.55, -8.77 + 0.01 * (k % 2), 0.17 + 0.05 * (k * 5 % 4), 0.0065, "tyre", sag=0.9)
pipe([(2.92, 2.55, -8.8), (3.58, 2.55, -8.8)], 0.01, "steel", 7)
# Exhaust pipes and a silencer in the corner, a radiator and a car door against the wall.
for k, (x, lean) in enumerate(((3.1, 0.1), (3.24, 0.02), (3.36, -0.07))):
    pipe([(x, 0.03, -8.45), (x + lean, 0.9, -8.62), (x + lean * 1.8, 1.65 + 0.12 * k, -8.78)], 0.024, ("rusty", "steel", "rusty")[k], 12)
parts.append(rounded_box((0.17, 0.12, 0.46), (3.13, 8.5, 0.48), "rusty", 0.05, (0.13, 0.1, 0), 4))
RX, RZ = 3.95, -8.62
box(0.62, 0.42, 0.03, RX, 0.1, RZ, "black", 0.002, 0, 0.14)
for k in range(31):
    box(0.003, 0.4, 0.036, RX - 0.3 + k * 0.02, 0.11, RZ + 0.001, "alloy", 0.0005, 0, 0.14)
for y_, dz in ((0.06, 0.03), (0.51, -0.033)):
    box(0.66, 0.05, 0.05, RX, y_, RZ + dz, "tyre", 0.014, 0, 0.14)
pipe([(RX + 0.22, 0.55, RZ - 0.02), (RX + 0.24, 0.58, RZ + 0.06), (RX + 0.24, 0.58, RZ + 0.1)], 0.02, "tyre", 10)
solid(2.95, -8.85, 4.35, -8.4)
spin([(0.06, 0), (0.07, 0.01), (0.07, 0.36), (0.055, 0.41), (0.024, 0.43), (0.024, 0.46), (0.03, 0.46), (0.03, 0.49), (0, 0.49)], 2.29, 0.75, -2.95, "chest", 24)
spin([(0.0712, 0.12), (0.0716, 0.122), (0.0716, 0.26), (0.0712, 0.262)], 2.29, 0.75, -2.95, "white", 24)
plate([(-0.02, 0), (0.1, 0.03), (0.1, 0.045), (-0.02, 0.02)], 0.02, 2.29, 1.23, -2.95, math.pi / 2, "black")
plate([(-0.02, 0.03), (0.1, 0.07), (0.1, 0.082), (-0.02, 0.05)], 0.02, 2.29, 1.23, -2.95, math.pi / 2, "red")
pipe([(2.27, 1.22, -2.92), (2.2, 1.17, -2.87), (2.2, 0.95, -2.87), (2.21, 0.82, -2.88)], 0.011, "tyre", 9)
box(0.02, 0.05, 0.16, 2.36, 1.02, -2.95, "steel", 0.002)
box(0.04, 0.34, 0.27, 2.35, 1.45, -0.85, "pvc", 0.008)
box(0.012, 0.3, 0.23, 2.327, 1.47, -0.85, "door-old", 0.004)
for y_, z in ((1.25, -2.0), (1.25, -5.4)):
    x = 2.36 if z > -3 else -5.34
    box(0.02, 0.12, 0.08, x, y_, z, "white", 0.005)
pipe([(2.35, 1.8, -0.85), (2.35, 2.72, -0.85), (2.35, 2.74, -3.4), (2.35, 3.72, -3.4)], 0.011, "pvc", 6)
pipe([(-5.34, 1.37, -5.4), (-5.34, 3.7, -5.4)], 0.009, "pvc", 6)

# ---- Racks: tyres on two rails along the right wall, then shelves ----
for z in (-3.75, -5.0, -6.25):
    for x in (4.72, 5.28):
        box(0.045, 2.1, 0.006, x, 0.022, z - 0.02, "girder", 0.001)
        box(0.006, 2.1, 0.045, x - 0.02, 0.022, z, "girder", 0.001)
    for y_ in (0.3, 1.15, 2.05):
        box(0.56, 0.04, 0.035, 5.0, y_, z, "girder", 0.003)
    pipe([(4.72, 0.35, z), (5.28, 1.12, z)], 0.008, "girder", 6)
for y_ in (0.32, 1.17):
    for x in (4.84, 5.16):
        pipe([(x, y_ + 0.02, -3.72), (x, y_ + 0.02, -6.28)], 0.016, "girder", 7)
for row, y_ in enumerate((0.62, 1.47)):
    for k in range(10):
        if (row, k) not in ((1, 6), (1, 9), (0, 9)):
            tyre(5.0, y_ + 0.005, -3.92 - k * 0.235, "Z", 0.3 + 0.012 * ((k * 3 + row) % 3), 0.19, "alloy" if (k + row) % 4 == 0 else None)
solid(4.68, -6.32, 5.32, -3.7)
for z in (-6.7, -8.6):
    for x in (4.95, 5.3):
        box(0.04, 2.1, 0.04, x, 0.022, z, "tin", 0.003)
for y_ in (0.35, 0.95, 1.5, 2.05):
    box(0.4, 0.004, 1.95, 5.12, y_ + 0.021, -7.65, "tin", 0.001)
    for x in (4.92, 5.32):
        box(0.004, 0.03, 1.95, x, y_, -7.65, "tin", 0.001)
crate(5.12, 0.976, -6.95, 0.34, 0.2, 0.42, "blue", 0.05)
crate(5.12, 0.376, -7.95, 0.34, 0.24, 0.44, "plastic-red", -0.06)
solid(4.92, -8.65, 5.32, -6.65)
drum(0.75, -8.55, "blue", 0.022)
drum(2.1, -8.5, "chest", 0.022, lid=False)
# A hand pump stands in one, a funnel and a jerrycan beside.
pipe([(2.1, 0.5, -8.5), (2.1, 1.25, -8.5)], 0.018, "steel", 9)
pipe([(2.1, 1.2, -8.5), (2.2, 1.24, -8.42), (2.24, 1.1, -8.38)], 0.013, "steel", 8)
pipe([(2.1, 1.25, -8.5), (2.1, 1.34, -8.5), (1.92, 1.37, -8.44)], 0.009, "red", 8)
plate([(-0.13, 0), (0.13, 0), (0.14, 0.05), (0.14, 0.28), (0.07, 0.36), (0.04, 0.36), (0.04, 0.33), (-0.08, 0.33), (-0.08, 0.36), (-0.12, 0.36), (-0.14, 0.3), (-0.14, 0.05)], 0.16, 2.62, 0.022, -8.5, 0.3, "plastic-green")
pipe([(2.53, 0.375, -8.53), (2.62, 0.4, -8.5), (2.68, 0.375, -8.48)], 0.013, "plastic-green", 8)

# ---- The small office behind the window ----
wall(2.42, -3.2, 2.42, -0.2, "shop-in", "shop-in", [(-2.6, -1.5, 1.0, 2.1)], thick=0.1, top=2.62)
wall(2.42, -3.2, W - 0.1, -3.2, "shop-in", "shop-in", [(4.35, 5.15, 0, 2.05)], thick=0.1, top=2.62)
frame(-2.6, -1.5, 1.0, 2.1, 2.42, along="z", bars=1, paint="door-old")
frame(4.35, 5.15, 0, 2.05, -3.2, paint="door-old", glass=False)
slab(2.4, 2.62, -3.25, W - 0.1, 2.66, -0.2, "ply")
box(1.2, 0.04, 0.55, 3.3, 0.74, -0.75, "bench", 0.008)
for x in (2.78, 3.82):
    box(0.04, 0.72, 0.5, x, 0.022, -0.75, "bench", 0.005)
solid(2.7, -1.03, 3.9, -0.47)
box(0.3, 0.05, 0.22, 3.55, 0.78, -0.75, "white", 0.01)
box(0.24, 0.03, 0.3, 3.0, 0.78, -0.75, "paper", 0.004, 0.2)
spin([(0.06, 0), (0.06, 0.012), (0.012, 0.02), (0.012, 0.3), (0.09, 0.32), (0.04, 0.4), (0, 0.41)], 2.85, 0.78, -0.6, "gate", 18)
spin([(0.03, 0), (0.04, 0.03), (0.02, 0.06)], 2.85, 1.05, -0.6, "tube", 12)
stool(3.3, -1.45, "plastic-red")

# ---- Tubes under reflectors, on chains from the trusses ----
LAMPS = ((-3.3, -2.0), (-3.3, -6.4), (0.55, -2.0), (0.55, -6.4), (3.7, -5.6))
for x, z in LAMPS:
    tilt = r.uniform(-0.02, 0.02)
    plate([(-0.115, 0), (-0.05, 0.055), (0.05, 0.055), (0.115, 0), (0.108, 0), (0.046, 0.048), (-0.046, 0.048), (-0.108, 0)], 1.26, x, 2.98, z, math.pi / 2, "white")
    box(1.2, 0.035, 0.07, x, 3.033, z, "tin", 0.006)
    for d in (-0.035, 0.035):
        turned([(0.001, -0.585), (0.013, -0.585), (0.013, 0.585), (0.001, 0.585)], x, 2.995, z + d, "tube", "X", 10)
        for s in (-1, 1):
            box(0.028, 0.045, 0.03, x + s * 0.6, 2.975, z + d, "white", 0.004)
    for s in (-1, 1):
        for k in range(13):
            parts.append(rounded_box((0.004, 0.013, 0.03), (x + s * 0.45, -z, 3.09 + k * 0.05), "steel", 0.002, (0, 0, (k % 2) * math.pi / 2), 1))
    pipe([(x + 0.3, 3.06, z), (x + 0.36, 3.3, z + 0.03), (x + 0.3, 3.74, z)], 0.005, "black", 5)
# Two stools, a broom, a drip tray, and a lead lamp left on the floor.
stool(-0.1, -7.5, "plastic-green", turn=0.8)
stool(-3.1, -7.45, "plastic-red", turn=0.2)
pipe([(4.42, 0.32, -8.5), (4.5, 1.6, -8.8)], 0.012, "bench", 8)
for k in range(26):
    pipe([(4.41 + r.uniform(-0.05, 0.05), 0.33, -8.49 + r.uniform(-0.02, 0.02)), (4.4 + (k - 13) * 0.013, 0.025, -8.46 + r.uniform(-0.04, 0.04))], 0.004, "rattan", 4)
spin([(0.0, 0.004), (0.2, 0.0), (0.24, 0.07), (0.232, 0.07), (0.195, 0.012), (0, 0.012)], -3.3, 0.022, -4.6, "black", 30)
spin([(0, 0.0), (0.205, 0.0), (0, 0.001)], -3.3, 0.05, -4.6, "drain", 30)
cut("inside")

# ---- Before: nobody has worked here for a while ----
CX, CZ, LONG, WIDE = 0.55, -4.1, 4.3, 1.72
verts, faces, NU, NV = [], [], 76, 46


def car(u, v):
    """Height of a car under a sheet: bonnet, cabin, boot."""
    t = u / LONG + 0.5
    cabin = max(0, min(1, (t - 0.2) / 0.14)) * max(0, min(1, (0.8 - t) / 0.12))
    cabin = cabin * cabin * (3 - 2 * cabin)
    high = 0.86 + 0.44 * cabin * (1 - 0.35 * abs(v / (WIDE / 2)) ** 3) + 0.03 * math.sin(t * math.pi)
    return high


for i in range(NU + 1):
    for j in range(NV + 1):
        u, v = (i / NU - 0.5) * (LONG + 1.7), (j / NV - 0.5) * (WIDE + 1.75)
        iu, iv = max(-LONG / 2, min(LONG / 2, u)), max(-WIDE / 2, min(WIDE / 2, v))
        over = math.hypot(u - iu, v - iv)
        edge = car(iu, iv)
        round_ = u * 6.1 + v * 7.3
        fold = math.sin((u if abs(v - iv) > abs(u - iu) else v) * 13.0 + math.sin(round_ * 0.6) * 1.4)
        hang = max(0.0, over - 0.06)
        y = max(0.035 + 0.012 * (fold + 1), edge - hang * 1.02 - 0.05 * min(1, over / 0.1))
        out = 0.05 + 0.06 * fold * min(1, hang * 2.2) + (0.22 * max(0, hang - edge + 0.1))
        if over > 1e-6:
            k = min(over, 0.05 + out) / over
            u, v = iu + (u - iu) * k, iv + (v - iv) * k
        else:
            y += 0.007 * math.sin(round_ * 1.9) + 0.006 * math.sin(u * 17 - v * 9)
        verts.append((CX + v, -(CZ + u), y))
for i in range(NU):
    for j in range(NV):
        a = i * (NV + 1) + j
        faces.append((a, a + 1, a + NV + 2, a + NV + 1))
parts.append(new_object("tarp", verts, faces, "tarp", angle=70))


def carton(x, y, z, w, h, d, turn, open_=False):
    box(w, h, d, x, y, z, "card", 0.006, turn)
    c, s = math.cos(turn), math.sin(turn)
    if open_:
        for side in (-1, 1):
            box(w, 0.006, d * 0.45, x + s * side * d * 0.68, y + h + 0.03, z + c * side * d * 0.68, "card", 0.002, turn, 0.35 * side)
    else:
        box(0.055, 0.003, d + 0.004, x, y + h, z, "ply", 0.001, turn)


for x, y, z, w, h, d, t, o in ((-4.55, 0.022, -2.0, 0.6, 0.42, 0.45, 0.2, False), (-4.5, 0.442, -2.05, 0.5, 0.36, 0.4, -0.15, False), (-4.62, 0.022, -1.35, 0.46, 0.34, 0.4, 0.5, True), (-2.4, 0.022, -6.7, 0.55, 0.4, 0.5, 0.35, False), (-2.3, 0.422, -6.7, 0.42, 0.3, 0.36, 0.05, True), (-3.05, 0.022, -6.85, 0.42, 0.36, 0.42, -0.4, False)):
    carton(x, y, z, w, h, d, t, o)
# An old lamp that came down on one side.
beam(-2.2, 2.3, -1.3, 3.2, -3.4, 0.045, 0.1, "white")
cut("before")

# ---- After: stocked, tidy, with room for guests ----
for y in (0.375, 0.975, 1.525):
    for k in range(13):
        z = -6.78 - k * 0.145
        m = ("blue", "yellow", "gas", "red", "white", "black")[(k // 2 + int(y * 3)) % 6]
        if y < 0.5:
            box(0.24, 0.3 + 0.03 * (k % 2), 0.125, 5.12, y, z, "card" if k % 3 else m, 0.008)
        else:
            box(0.1, 0.2, 0.1, 5.12, y, z, m, 0.02)
            spin([(0.02, 0), (0.02, 0.03)], 5.12, y + 0.2, z, "black", 10)
for x, z, m, t in ((3.05, -5.6, "plastic-red", 0.4), (3.75, -5.75, "plastic-red", -0.2)):
    # Plastic chairs with a back.
    c, s = math.cos(t), math.sin(t)
    at = lambda u, v: (x + c * u + s * v, z - s * u + c * v)  # noqa: E731
    box(0.44, 0.03, 0.42, x, 0.43, z, m, 0.014, t)
    for u in (-0.19, 0.19):
        for v in (-0.18, 0.18):
            a, b = at(u, v), at(u * 1.2, v * 1.2)
            pipe([(b[0], 0.022, b[1]), (a[0], 0.44, a[1])], 0.018, m, 7)
        a, b, d = at(u, -0.19), at(u * 0.95, -0.27), at(u * 1.15, 0.12)
        pipe([(a[0], 0.44, a[1]), (b[0], 0.86, b[1])], 0.018, m, 7)
        pipe([(b[0], 0.68, b[1]), (d[0], 0.66, d[1]), (at(u * 1.1, 0.17)[0], 0.44, at(u * 1.1, 0.17)[1])], 0.014, m, 7)
    for k in range(5):
        p = at(-0.13 + k * 0.065, -0.262)
        box(0.045, 0.36, 0.012, p[0], 0.5, p[1], m, 0.005, t, -0.16)
    p = at(0, -0.275)
    box(0.42, 0.06, 0.02, p[0], 0.84, p[1], m, 0.01, t)
potted(4.07, 0.03, 0.46, 1.35, "croton", 1.05)
potted(-1.38, 0.03, 0.4, 1.1, "croton", 0.8)
potted(-1.05, 0.03, 0.62, 0.8, "tuft", 0.6, "charcoal")
plant(2.75, 0.022, -3.6, 0.9, 18, 0.34, "charcoal", 0.19)
solid(3.85, 0.3, 4.2, 0.7)
# A string of bulbs under the awning.
line = [(-5.35 + k * 0.42, 2.72 - 0.16 * math.sin(math.pi * k / 9), 3.36) for k in range(10)]
pipe(line, 0.005, "black", 4)
for px, py, pz in line[1:-1]:
    spin([(0.0, -0.085), (0.024, -0.07), (0.027, -0.045), (0.014, -0.02), (0.014, 0)], px, py, pz, "bulb", 12)
cut("after")


# ---- Three ways for it to go on: neon over the door, and what stands under the awning ----
def neon(lines, name, x=-3.3, y=4.33, size=1.0, z=0.1):
    for points in lines:
        pipe([(x + a * size, y + b * size, z) for a, b in points], 0.011, name, 7)
        for a, b in (points[0], points[-1]):
            box(0.018, 0.018, 0.09, x + a * size, y + b * size - 0.009, z - 0.05, "black", 0.004)


arc = lambda cx, cy, rad, a0, a1, n=14: [(cx + rad * math.cos(a0 + (a1 - a0) * k / n), cy + rad * math.sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]  # noqa: E731
X_ = 3.3
# Race: a rev counter with its needle past the red.
neon([arc(0, 0, 0.24, -0.6, math.pi + 0.6, 20), [(0, 0), (0.09, 0.08), (0.17, 0.13)], *[[(math.cos(t) * 0.17, math.sin(t) * 0.17), (math.cos(t) * 0.205, math.sin(t) * 0.205)] for t in (0.1, 0.9, 1.57, 2.3, 3.05)]], "neon-race", 4.75, 4.27)
for k in range(4):
    tyre(-2.2, 0.03 + k * 0.245, 1.1, "Y", 0.32, 0.24)
solid(-2.52, 0.78, -1.88, 1.42)
box(1.7, 0.02, 0.32, -3.4, 0.98, 0.9, "alloy", 0.008, 0, 0.12)
for x in (-4.24, -2.56):
    box(0.014, 0.26, 0.36, x, 0.86, 0.9, "black", 0.005)
for x in (-3.9, -2.9):
    box(0.03, 0.95, 0.06, x, 0.03, 0.9, "iron", 0.005)
solid(-4.25, 0.7, -2.55, 1.1)
cut("race")
# Restore: an old headlamp and its rays.
neon([arc(0, 0, 0.16, 0, 2 * math.pi, 24), arc(0, 0, 0.09, 0.6, 2.4, 8), *[[(math.cos(t) * 0.2, math.sin(t) * 0.2), (math.cos(t) * 0.28, math.sin(t) * 0.28)] for t in (-0.5, 0, 0.5, math.pi - 0.5, math.pi, math.pi + 0.5)]], "neon-restore", 4.75, 4.33)
for k, x in enumerate((-4.35, -3.75)):
    tyre(x, 0.36, 0.42, "Z", 0.33, 0.15, None, "tyre")
    turned([(0.3, 0.078), (0.21, 0.082), (0.205, 0.07)], x, 0.36, 0.42, "whitewall", "Z", 36)
    turned([(0.2, 0.05), (0.19, 0.06), (0.14, 0.03), (0.09, 0.075), (0.05, 0.095), (0.001, 0.1)], x, 0.36, 0.42, "steel", "Z", 28)
turned([(0.001, 0), (0.09, 0.02), (0.13, 0.09), (0.14, 0.15), (0.128, 0.155), (0.001, 0.175)], -2.6, 0.95, 0.62, "steel", "Z", 28)
box(0.5, 0.82, 0.4, -2.6, 0.03, 0.62, "bench", 0.012)
solid(-4.7, 0.25, -3.4, 0.6)
solid(-2.85, 0.42, -2.35, 0.82)
cut("restore")
# Daily: a wheel that rolls along, and small tyres for the bikes of the neighbourhood.
neon([arc(0, 0, 0.17, 0, 2 * math.pi, 24), arc(0, 0, 0.05, 0, 2 * math.pi, 10), *[[(math.cos(t) * 0.05, math.sin(t) * 0.05), (math.cos(t) * 0.17, math.sin(t) * 0.17)] for t in (0.3, 1.56, 2.8, 4.1, 5.35)], [(-0.45, -0.18), (-0.22, -0.18)], [(-0.4, -0.08), (-0.24, -0.08)], [(-0.36, 0.02), (-0.24, 0.02)]], "neon-daily", 4.85, 4.33)
for k in range(5):
    tyre(-4.35 + k * 0.13, 0.31, 0.42, "X", 0.28, 0.09)
box(0.8, 0.03, 0.3, -2.9, 0.84, 0.45, "bench", 0.008)
for x in (-3.24, -2.56):
    box(0.03, 0.82, 0.26, x, 0.03, 0.45, "girder", 0.005)
for k, m in enumerate(("red", "yellow", "white")):
    x = -3.12 + k * 0.25
    blob(x, 1.0, 0.45, 0.11, 0.115, 0.13, m)
    blob(x, 0.985, 0.5, 0.1, 0.06, 0.1, "black")
solid(-4.5, 0.2, -3.7, 0.7)
solid(-3.3, 0.3, -2.5, 0.6)
cut("daily")

pieces["shell"] = pieces.pop("front") + pieces["shell"]
ORDER = ["shell", "door-a", "door-b", "inside", "before", "after", "race", "restore", "daily"]
objects = {name: join(name, pieces[name]) for name in ORDER}
if "preview" in sys.argv:
    wanted = sys.argv[sys.argv.index("preview") + 1 :]
    objects["door-a"].location.z = 2.6
    objects["door-b"].location.z = 0.0 if "shut" in wanted else 2.7
    for name in ("before", "restore", "daily"):
        objects[name].hide_render = True
    for x, z in LAMPS:
        lamp = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
        lamp.data.energy, lamp.data.size = 60, 1.2
        lamp.location = (x, -z, 2.92)
        scene.collection.objects.link(lamp)
    views = {"front": ((1.5, 13, 1.7), (0, 0, 2.3)), "side": ((9.5, 9.5, 2.2), (0, -1, 2.2)), "in": ((1.6, 1.4, 1.65), (-1.8, -8, 1.2)), "lift": ((0.2, -1.2, 1.6), (-4.6, -6, 1.1)), "jack": ((1.7, -2.0, 1.0), (0.2, -3.6, 0.15)), "bench": ((-2.2, -6.2, 1.6), (-3.0, -8.8, 1.45)), "engine": ((2.5, -5.7, 1.35), (1.2, -7.4, 0.95)), "air": ((-3.4, -5.4, 1.3), (-5.0, -6.6, 0.7)), "eye": ((-4.5, 6.5, 1.65), (0.5, 0, 2.2))}
    for name, (eye, target) in views.items():
        if name in wanted or not [w for w in wanted if w in views]:
            preview(f"assets/build/workshop/{name}.png", (eye[0], -eye[1], eye[2]), (target[0], -target[1], target[2]), 24, (960, 600))
else:
    for name, o in objects.items():
        o.data.calc_loop_triangles()
    export(list(objects.values()), os.path.abspath("assets/build/workshop/workshop.glb"))
    with open("src/workshop/plan.json", "w") as f:
        json.dump({"walls": plan["walls"], "boxes": plan["boxes"], "bays": BAYS, "head": HEAD, "greens": greens}, f, separators=(",", ":"))
    print("plan", len(plan["walls"]), "walls", len(plan["boxes"]), "boxes")
