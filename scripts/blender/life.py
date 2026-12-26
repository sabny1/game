"""Small things for street life: what people hold, animals, road works and the Sunday market.

    blender -b --factory-startup -P scripts/blender/life.py [-- preview]

All of it is our own work. "paint" takes the colour of each copy. +Y is forward: what
somebody holds points away from them, while stalls and signs show their front to -Y.
"""
import math
import os
import random
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import ball, export, fuse, join, new_object, preview, rounded_box, tube  # noqa: E402

for name, colour, rough, metal in (
    ("bamboo", (0.42, 0.27, 0.11), 0.6, 0), ("straw", (0.2, 0.125, 0.055), 0.95, 0), ("spruce", (0.5, 0.24, 0.07), 0.3, 0), ("rosewood", (0.05, 0.018, 0.01), 0.4, 0), ("iron", (0.03, 0.03, 0.032), 0.5, 0.6),
    ("orange", (0.72, 0.13, 0.015), 0.5, 0), ("white", (0.74, 0.73, 0.7), 0.6, 0), ("red", (0.5, 0.02, 0.015), 0.5, 0), ("soil", (0.075, 0.048, 0.03), 0.98, 0), ("tar", (0.022, 0.022, 0.023), 0.95, 0), ("gravel", (0.15, 0.145, 0.135), 0.95, 0),
    ("cloth", (0.5, 0.47, 0.4), 0.95, 0), ("basket", (0.33, 0.2, 0.085), 0.85, 0), ("mango", (0.75, 0.33, 0.03), 0.45, 0), ("apple", (0.42, 0.035, 0.02), 0.35, 0), ("lime", (0.13, 0.3, 0.03), 0.45, 0), ("banana", (0.76, 0.52, 0.06), 0.5, 0), ("greens", (0.035, 0.16, 0.02), 0.75, 0),
    ("carrot", (0.7, 0.2, 0.03), 0.6, 0), ("tea", (0.2, 0.05, 0.008), 0.1, 0), ("milk", (0.78, 0.74, 0.64), 0.2, 0), ("syrup", (0.55, 0.03, 0.06), 0.1, 0), ("glassy", (0.45, 0.52, 0.52), 0.08, 0), ("tin", (0.5, 0.5, 0.51), 0.3, 0.9), ("fried", (0.36, 0.16, 0.035), 0.7, 0), ("paper", (0.62, 0.55, 0.42), 0.9, 0),
    ("navy", (0.03, 0.05, 0.12), 0.9, 0), ("sage", (0.2, 0.26, 0.17), 0.9, 0), ("brick", (0.33, 0.09, 0.055), 0.9, 0), ("sand", (0.52, 0.41, 0.27), 0.9, 0), ("ink", (0.018, 0.018, 0.02), 0.9, 0),
    ("bill", (0.1, 0.075, 0.065), 0.5, 0), ("pink", (0.42, 0.13, 0.1), 0.6, 0), ("neck", (0.07, 0.12, 0.115), 0.3, 0.3), ("wing-bar", (0.05, 0.052, 0.06), 0.7, 0), ("screen", (0.18, 0.24, 0.3), 0.1, 0), ("paint", (0.2, 0.2, 0.2), 0.62, 0),
):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
rng = random.Random(5)
wobble = lambda size: (rng.random() - 0.5) * 2 * size


def spin(profile, material, x=0, y=0, sides=16, angle=40):
    verts, faces = [], []
    for r, z in profile:
        for k in range(sides):
            a = 2 * math.pi * k / sides
            verts.append((x + r * math.cos(a), y + r * math.sin(a), z))
    for i in range(len(profile) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces += [tuple(range(sides))[::-1], tuple((len(profile) - 1) * sides + k for k in range(sides))]
    return new_object("spin", verts, faces, material, angle=angle)


def bead(at, size, material, rotate=(0, 0, 0)):
    """A ball with few faces, for what lies about by the dozen."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=9, ring_count=6, location=at, rotation=rotate, scale=size)
    o = bpy.context.object
    o.data.materials.append(bpy.data.materials[material])
    bpy.ops.object.shade_smooth()
    return o


def rod(a, b, r, material, sides=8):
    return tube([a, tuple((p + q) / 2 for p, q in zip(a, b)), b], [r, r, r], material, sides=sides)


# ---- In somebody's hands. The upper hand is at the origin and the tool hangs down from it. ----

def broom():
    parts = [tube([(0, 0, 0.12), (0.004, 0, -0.45), (0, 0, -1.02)], [0.012, 0.013, 0.014], "bamboo", sides=8), spin([(0.024, -1.09), (0.03, -1.05), (0.026, -0.98), (0.016, -0.95)], "rosewood", sides=10)]
    for k in range(34):
        a, r = k * 2.4, 0.026 * math.sqrt((k + 0.5) / 34)
        x, y = math.cos(a) * r, math.sin(a) * r
        parts.append(tube([(x, y, -1.02), (x * 2.1, y * 1.6, -1.2), (x * 4.4 + wobble(0.012), y * 2.6 + wobble(0.01), -1.42 + wobble(0.02))], [0.0035, 0.0032, 0.0018], "straw", sides=4))
    return parts


def shovel():
    parts = [tube([(0, 0, 0.02), (0, 0.004, -0.4), (0, 0, -0.86)], [0.016, 0.016, 0.018], "bamboo", sides=8), rod((-0.055, 0, 0.05), (0.055, 0, 0.05), 0.013, "rosewood"), tube([(0, 0, -0.78), (0, 0, -0.9), (0, 0.012, -0.98)], [0.022, 0.023, 0.018], "iron", sides=10)]
    rows = [(-0.94, 0.05, 0.02), (-0.97, 0.115, 0.024), (-1.08, 0.12, 0.03), (-1.18, 0.1, 0.024), (-1.25, 0.05, 0.012), (-1.27, 0.008, 0.008)]
    verts, faces = [], []
    n = 7
    for z, w, c in rows:
        for back in (0, 1):
            for k in range(n):
                u = k / (n - 1) * 2 - 1
                verts.append((u * w, 0.012 - c * (1 - u * u) + back * 0.005, z))
    for i in range(len(rows) - 1):
        for back in (0, 1):
            for k in range(n - 1):
                a = i * 2 * n + back * n + k
                q = (a, a + 1, a + 1 + 2 * n, a + 2 * n)
                faces.append(q if back else q[::-1])
    parts.append(new_object("blade", verts, faces, "iron", angle=60))
    return parts


def guitar():
    """Lies before the body: the neck to the left hand, -X, the top forward."""
    outline = []
    for k in range(44):
        t = k / 44 * 2 * math.pi
        x = math.cos(t)
        half = 0.128 + 0.035 * x - 0.034 * math.exp(-((x + 0.12) / 0.26) ** 2)
        outline.append((0.215 * x, math.sin(t) ** 1 * half))
    def shell(y0, y1, scale, material):
        n = len(outline)
        verts = [(x * scale, y, z * scale) for y in (y0, y1) for x, z in outline]
        return new_object("shell", verts, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, k + n, (k + 1) % n + n, (k + 1) % n) for k in range(n)], material, angle=40)
    parts = [shell(-0.045, 0.041, 1, "rosewood"), shell(0.038, 0.047, 0.985, "spruce")]
    hole = spin([(0.05, 0), (0.05, 0.0015)], "ink", sides=24)
    ring = spin([(0.06, 0), (0.06, 0.001)], "rosewood", sides=24)
    for o in (ring, hole):
        o.rotation_euler, o.location = (-math.pi / 2, 0, 0), (-0.045, 0.047, 0)
    parts += [ring, hole, rounded_box((0.03, 0.012, 0.13), (0.1, 0.05, 0), "rosewood", 0.004), rounded_box((0.42, 0.022, 0.052), (-0.39, 0.036, 0), "rosewood", 0.008), rounded_box((0.44, 0.008, 0.05), (-0.31, 0.05, 0), "ink", 0.003), rounded_box((0.15, 0.018, 0.07), (-0.66, 0.026, 0), "rosewood", 0.008)]
    for z in (-0.045, 0.045):
        for x in (-0.62, -0.66, -0.7):
            parts.append(ball((x, 0.026, z), (0.012, 0.006, 0.01), "tin"))
    for k in range(6):
        parts.append(rod((0.1, 0.0585, -0.021 + k * 0.0084), (-0.6, 0.0565, -0.017 + k * 0.0068), 0.0009, "tin", 4))
    # The strap over the shoulder.
    parts.append(tube([(0.2, -0.04, 0.02), (0.18, -0.17, 0.2), (0.02, -0.2, 0.32), (-0.12, -0.12, 0.33), (-0.2, 0.0, 0.16), (-0.24, 0.02, 0.03)], [0.02] * 6, "ink", squash=[0.12] * 6, sides=8))
    return parts


def umbrella():
    parts = [tube([(0, 0, -0.1), (0, 0, 0.3), (0, 0, 0.84)], [0.007, 0.007, 0.006], "tin", sides=6), tube([(0, 0, 0.05), (0, 0, -0.08), (0.0, 0.03, -0.12), (0, 0.06, -0.09)], [0.014, 0.014, 0.014, 0.012], "rosewood", sides=8)]
    n, rings = 8, 6
    verts, faces = [(0, 0, 0.83)], []
    for i in range(1, rings + 1):
        t = i / rings
        for k in range(n * 4):
            a = k / (n * 4) * 2 * math.pi
            pinch = abs(math.sin(a * n / 2))
            r = 0.55 * t * (1 - 0.045 * pinch * t)
            verts.append((r * math.cos(a), r * math.sin(a), 0.83 - 0.24 * t ** 2.1 + 0.03 * pinch * t * t))
    m = n * 4
    faces += [(0, 1 + k, 1 + (k + 1) % m) for k in range(m)]
    for i in range(rings - 1):
        faces += [(1 + i * m + k, 1 + (i + 1) * m + k, 1 + (i + 1) * m + (k + 1) % m, 1 + i * m + (k + 1) % m) for k in range(m)]
    parts.append(new_object("canopy", verts, faces, "paint", angle=50))
    for k in range(n):
        a = k / n * 2 * math.pi
        parts.append(tube([(0, 0, 0.81), (0.28 * math.cos(a), 0.28 * math.sin(a), 0.755), (0.54 * math.cos(a), 0.54 * math.sin(a), 0.585)], [0.003, 0.003, 0.002], "tin", sides=4))
    return parts


def phone():
    return [rounded_box((0.074, 0.009, 0.152), (0, 0, 0), "ink", 0.006, segments=3), rounded_box((0.068, 0.002, 0.142), (0, -0.0045, 0), "screen", 0.001)]


def bowl():
    return [spin([(0.03, -0.03), (0.034, -0.026), (0.06, 0.0), (0.075, 0.032), (0.071, 0.032), (0.05, 0.01), (0.01, 0.006)], "white", sides=20), ball((0, 0, 0.012), (0.062, 0.062, 0.014), "fried"), ball((0.02, 0.01, 0.024), (0.018, 0.018, 0.014), "greens"), rod((0.02, 0.03, 0.015), (0.07, 0.1, 0.08), 0.003, "tin", 6)]


# ---- Animals ----

def cat(step):
    """Four moments of a walk. Diagonal legs go together."""
    s = math.sin(step * math.pi / 2)
    c = math.cos(step * math.pi / 2)
    soft = []
    soft.append(tube([(0, -0.17, 0.225), (0, -0.09, 0.235), (0, 0.04, 0.222), (0, 0.15, 0.235)], [0.052, 0.062, 0.058, 0.05], "paint", squash=[1.12] * 4))
    soft.append(tube([(0, 0.13, 0.24), (0, 0.2, 0.275), (0, 0.24, 0.3)], [0.045, 0.036, 0.034], "paint"))
    soft += [ball((0, 0.262, 0.312), (0.043, 0.047, 0.039), "paint"), ball((0, 0.302, 0.298), (0.02, 0.018, 0.016), "paint")]
    for x, y, phase in ((-0.034, 0.13, s), (0.034, 0.13, -s), (-0.036, -0.15, -s), (0.036, -0.15, s)):
        front = y > 0
        lift = 0.028 * max(0, c if phase == s else -c)
        foot = y + phase * 0.075
        knee = (y + phase * 0.03 + (-0.018 if front else 0.028), 0.115 + lift)
        soft.append(tube([(x * 0.8, y, 0.215), (x, knee[0], knee[1]), (x, foot - (0 if front else 0.018), 0.05 + lift), (x, foot, 0.016 + lift)], [0.034 if front else 0.044, 0.021, 0.0155, 0.015], "paint"))
        soft.append(ball((x, foot + 0.014, 0.013 + lift), (0.016, 0.024, 0.012), "paint"))
    soft.append(tube([(0, -0.18, 0.24), (0.01 * s, -0.27, 0.25), (0.03 * s, -0.35, 0.31), (0.045 * s, -0.385, 0.4)], [0.019, 0.016, 0.0145, 0.011], "paint"))
    parts = [fuse(soft, "paint", 0.0075, 2600, smooth=4)]
    for x in (-1, 1):
        ear = new_object("ear", [(x * 0.012, 0.25, 0.34), (x * 0.041, 0.246, 0.327), (x * 0.026, 0.266, 0.336), (x * 0.031, 0.243, 0.378)], [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], "paint", angle=80)
        parts += [ear, ball((x * 0.0185, 0.2985, 0.32), (0.0085, 0.006, 0.0085), "mango"), ball((x * 0.0185, 0.3035, 0.32), (0.003, 0.003, 0.007), "ink")]
    parts.append(ball((0, 0.319, 0.302), (0.0055, 0.004, 0.004), "pink"))
    return parts


def bird(pose):
    """0 stands, 1 and 2 beat their wings."""
    lift = 0 if pose == 0 else 0.03
    soft = [tube([(0, -0.1, 0.085 + lift), (0, -0.03, 0.092 + lift), (0, 0.045, 0.112 + lift), (0, 0.08, 0.135 + lift)], [0.018, 0.043, 0.042, 0.026], "paint"), tube([(0, 0.075, 0.13 + lift), (0, 0.095, 0.165 + lift), (0, 0.1, 0.185 + lift)], [0.025, 0.018, 0.019], "neck"), ball((0, 0.104, 0.193 + lift), (0.018, 0.021, 0.0175), "neck")]
    tail = new_object("tail", [(-0.016, -0.09, 0.09 + lift), (0.016, -0.09, 0.09 + lift), (0.03, -0.185, 0.066 + lift), (-0.03, -0.185, 0.066 + lift), (-0.016, -0.09, 0.08 + lift), (0.016, -0.09, 0.08 + lift), (0.03, -0.185, 0.061 + lift), (-0.03, -0.185, 0.061 + lift)], [(0, 1, 2, 3), (7, 6, 5, 4), (2, 6, 7, 3), (1, 5, 6, 2), (0, 3, 7, 4)], "wing-bar", angle=50)
    parts = soft + [tail, tube([(0, 0.12, 0.192 + lift), (0, 0.142, 0.187 + lift)] if False else [(0, 0.12, 0.192 + lift), (0, 0.132, 0.19 + lift), (0, 0.143, 0.186 + lift)], [0.006, 0.0045, 0.002], "bill", sides=6)]
    for x in (-1, 1):
        parts.append(ball((x * 0.0155, 0.11, 0.197 + lift), (0.003, 0.004, 0.004), "apple"))
        if pose == 0:
            parts += [ball((x * 0.036, -0.025, 0.098), (0.013, 0.085, 0.034), "paint", (0.12, 0, 0)), ball((x * 0.037, -0.07, 0.092), (0.012, 0.04, 0.02), "wing-bar", (0.16, 0, 0))]
            parts += [rod((x * 0.015, 0.01, 0.065), (x * 0.016, 0.018, 0.004), 0.0035, "pink", 5), rod((x * 0.016, 0.0, 0.004), (x * 0.018, 0.042, 0.004), 0.003, "pink", 5)]
        else:
            up = 0.75 if pose == 1 else -0.45
            rows = [(0.03, 0.055, -0.045, 0.1), (0.13, 0.075, -0.05, 0.1), (0.23, 0.05, -0.075, 0.1), (0.31, -0.02, -0.075, 0.1)]
            verts = []
            for d, lead, trail, z in rows:
                bend = d * math.sin(up) + (0.35 * d * d if pose == 1 else 0.2 * d * d)
                for y, dz in ((lead, 0.006), ((lead + trail) / 2, 0.012), (trail, 0.0), ((lead + trail) / 2, -0.002)):
                    verts.append((x * d * math.cos(up), y, z + lift + bend + dz * (1 - d * 2.4)))
            faces = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(3) for k in range(4)] + [(12, 13, 14, 15)]
            faces = faces if x < 0 else [f[::-1] for f in faces]
            parts.append(new_object("wing", verts, faces, ["wing-bar" if i // 4 == 2 else "paint" for i in range(12)] + ["wing-bar"], angle=50))
    return parts


def football():
    parts = [ball((0, 0, 0.11), (0.11, 0.11, 0.11), "white")]
    p = (1 + 5 ** 0.5) / 2
    for v in ((0, 1, p), (0, -1, p), (0, 1, -p), (0, -1, -p), (1, p, 0), (-1, p, 0), (1, -p, 0), (-1, -p, 0), (p, 0, 1), (-p, 0, 1), (p, 0, -1), (-p, 0, -1)):
        n = math.sqrt(sum(a * a for a in v))
        at = [a / n for a in v]
        patch = spin([(0.036, -0.004), (0.031, 0.0025)], "ink", sides=5)
        from mathutils import Vector
        patch.rotation_mode = "QUATERNION"
        patch.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(at))
        patch.location = (at[0] * 0.108, at[1] * 0.108, 0.11 + at[2] * 0.108)
        parts.append(patch)
    return parts


# ---- Road works ----

def cone():
    w = lambda z: 0.13 - 0.105 * (z - 0.04) / 0.66
    parts = [rounded_box((0.38, 0.38, 0.045), (0, 0, 0.0225), "ink", 0.018, segments=3)]
    last = 0.04
    for z, material in ((0.22, "orange"), (0.34, "white"), (0.44, "orange"), (0.54, "white"), (0.7, "orange")):
        parts.append(spin([(w(last), last), (w(z), z)], material, sides=24, angle=60))
        last = z
    parts.append(spin([(w(0.7), 0.7), (w(0.7) * 0.9, 0.712), (0.01, 0.713)], "orange", sides=16))
    return parts


def barricade():
    """Two boards on folding legs, 1.5 m wide."""
    parts = []
    for x in (-0.62, 0.62):
        for s in (-1, 1):
            parts.append(tube([(x, s * 0.27, 0.01), (x, s * 0.14, 0.5), (x, s * 0.012, 1.04)], [0.017] * 3, "tin", sides=8))
        parts.append(rod((x, -0.17, 0.36), (x, 0.17, 0.36), 0.01, "tin"))
    for z, y in ((0.86, -0.062), (0.55, -0.145)):
        for s in (1, -1):
            tilt = -math.atan2(0.13, 0.52) * -s
            parts.append(rounded_box((1.5, 0.022, 0.2), (0, y * s, z), "white", 0.008, (tilt, 0, 0)))
            for k in range(5):
                a = -0.66 + k * 0.3
                d = 0.0122
                skew = [(a, -0.098), (a + 0.13, -0.098), (a + 0.2, 0.098), (a + 0.07, 0.098)]
                # Slanted stripes, a hair in front of the board.
                stripe = new_object("stripe", [(u if s > 0 else -u, -d * s, v) for u, v in skew], [(0, 1, 2, 3)], "red", smooth=False)
                stripe.rotation_euler, stripe.location = (tilt, 0, 0), (0, y * s, z)
                parts.append(stripe)
    parts += [spin([(0.045, 1.03), (0.045, 1.06), (0.03, 1.062)], "ink", 0.62, 0, 14), ball((0.62, 0, 1.11), (0.05, 0.035, 0.055), "amber"), spin([(0.045, 1.03), (0.045, 1.06), (0.03, 1.062)], "ink", -0.62, 0, 14), ball((-0.62, 0, 1.11), (0.05, 0.035, 0.055), "amber")]
    return parts


def heap(radius, height, material, stones=0, seed=1, top=1.0):
    r = random.Random(seed)
    n, rings = 26, 8
    wave = [r.random() * 6 for _ in range(4)]
    verts, faces = [(0, 0, height)], []
    for i in range(1, rings + 1):
        t = i / rings
        for k in range(n):
            a = k / n * 2 * math.pi
            edge = 1 + 0.12 * math.sin(a * 2 + wave[0]) + 0.08 * math.sin(a * 3 + wave[1])
            rough = (r.random() - 0.5) * 0.07 * (1 - t * 0.6)
            verts.append((radius * t * edge * math.cos(a), radius * t * edge * math.sin(a), max(-0.01, height * (0.5 + 0.5 * math.cos(math.pi * t ** (0.9 * top))) + rough * (t < 1))))
    faces += [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
    for i in range(rings - 1):
        faces += [(1 + i * n + k, 1 + (i + 1) * n + k, 1 + (i + 1) * n + (k + 1) % n, 1 + i * n + (k + 1) % n) for k in range(n)]
    parts = [new_object("heap", verts, faces, material, angle=70)]
    for _ in range(stones):
        a, d = r.random() * 6.3, radius * (0.35 + r.random() * 0.85)
        s = 0.02 + r.random() * 0.045
        parts.append(bead((math.cos(a) * d, math.sin(a) * d, height * max(0, 0.5 + 0.5 * math.cos(math.pi * min(1, d / radius))) + s * 0.4), (s, s * 0.8, s * 0.6), "gravel", (r.random(), r.random(), r.random() * 6)))
    return parts


def dug():
    """A cut in the asphalt with crumbled edges: fresh soil lies in it."""
    r = random.Random(8)
    edge = []
    for k in range(40):
        a = k / 40 * 2 * math.pi
        c, s = math.cos(a), math.sin(a)
        size = 1 / max(abs(c) / 0.75, abs(s) / 1.35)
        edge.append((c * size * (1 + (r.random() - 0.5) * 0.09), s * size * (1 + (r.random() - 0.5) * 0.06)))
    n = len(edge)
    rows = [(1.1, 0.004, "tar"), (1.04, 0.026, "tar"), (0.97, 0.022, "tar"), (0.9, 0.006, "soil")]
    verts = [(x * f, y * f, z + (r.random() * 0.006 if i in (1, 2) else 0)) for i, (f, z, _) in enumerate(rows) for x, y in edge] + [(0, 0, 0.012)]
    faces, looks = [], []
    for i in range(len(rows) - 1):
        for k in range(n):
            faces.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
            looks.append(rows[i][2])
    for k in range(n):
        faces.append((3 * n + k, 3 * n + (k + 1) % n, 4 * n))
        looks.append("soil")
    parts = [new_object("cut", verts, faces, looks, angle=60)]
    for _ in range(46):
        x, y, s = (r.random() - 0.5) * 1.25, (r.random() - 0.5) * 2.3, 0.012 + r.random() * 0.034
        parts.append(bead((x, y, 0.012 + s * 0.3), (s, s * 0.8, s * 0.6), r.choice(["soil", "gravel", "tar"]), (r.random(), r.random(), 0)))
    return parts


def toolbox():
    return [rounded_box((0.4, 0.2, 0.18), (0, 0, 0.09), "red", 0.02, segments=3), rounded_box((0.41, 0.21, 0.035), (0, 0, 0.185), "ink", 0.012), tube([(-0.09, 0, 0.2), (-0.08, 0, 0.245), (0.08, 0, 0.245), (0.09, 0, 0.2)], [0.009] * 4, "tin"), rod((0.3, 0.05, 0.015), (0.42, -0.12, 0.015), 0.009, "tin"), rod((0.26, -0.12, 0.012), (0.36, -0.2, 0.012), 0.012, "iron")]


def amp():
    """A small loudspeaker of a street musician, and a tin for coins."""
    parts = [rounded_box((0.3, 0.22, 0.42), (0, 0, 0.22), "ink", 0.025, segments=3), rounded_box((0.25, 0.01, 0.3), (0, -0.11, 0.18), "iron", 0.01), tube([(-0.06, 0, 0.43), (-0.05, 0, 0.47), (0.05, 0, 0.47), (0.06, 0, 0.43)], [0.01] * 4, "iron")]
    for k in range(4):
        parts.append(bead((-0.09 + k * 0.06, -0.112, 0.375), (0.011, 0.007, 0.011), "tin"))
    parts.append(spin([(0.055, 0), (0.06, 0.003), (0.06, 0.13), (0.056, 0.13), (0.052, 0.02)], "red", 0.05, -0.55, 20))
    return parts


# ---- The market ----

def stall():
    """A canopy on four posts with a table under it. The front is -Y."""
    w, d, eaves, peak = 1.32, 1.05, 2.12, 2.68
    parts = []
    for x in (-w, w):
        for y in (-d, d):
            parts += [tube([(x, y, 0), (x, y, 1), (x, y, eaves)], [0.019] * 3, "tin", sides=8), spin([(0.05, 0), (0.05, 0.012)], "tin", x, y, 12)]
    n = 10
    rim = []
    for (x0, y0), (x1, y1) in (((-w, -d), (w, -d)), ((w, -d), (w, d)), ((w, d), (-w, d)), ((-w, d), (-w, -d))):
        rim += [(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, k / n) for k in range(n)]
    m = len(rim)
    verts, faces = [(0, 0, peak)], []
    grow = 1.06
    # The cloth sags a little between ridge and eaves.
    for t in (0.33, 0.66, 1.0):
        for x, y, u in rim:
            sag = 0.055 * math.sin(math.pi * t) + 0.05 * math.sin(math.pi * u) * t
            verts.append((x * t * grow, y * t * grow, peak + (eaves - peak) * t - sag))
    for drop, flare in ((0.12, 1.066), (0.25, 1.07)):
        for k, (x, y, u) in enumerate(rim):
            scallop = 0.045 * abs(math.sin(math.pi * u * 5)) if drop > 0.2 else 0
            verts.append((x * flare, y * flare, eaves - drop - 0.05 * math.sin(math.pi * u) - scallop + wobble(0.004)))
    faces += [(0, 1 + k, 1 + (k + 1) % m) for k in range(m)]
    looks = ["paint"] * m
    for i in range(4):
        for k in range(m):
            faces.append((1 + i * m + k, 1 + (i + 1) * m + k, 1 + (i + 1) * m + (k + 1) % m, 1 + i * m + (k + 1) % m))
            looks.append("white" if i > 1 and (k // 2) % 2 else "paint")
    parts.append(new_object("cloth", verts, faces, looks, angle=40))
    # A table with a cloth that hangs in folds.
    top, a, b = 0.76, 1.08, 0.38
    edge = []
    for (x0, y0), (x1, y1) in (((-a, -b), (a, -b)), ((a, -b), (a, b)), ((a, b), (-a, b)), ((-a, b), (-a, -b))):
        c = 64 if abs(x1 - x0) > 1 else 24
        edge += [(x0 + (x1 - x0) * k / c, y0 + (y1 - y0) * k / c) for k in range(c)]
    c = len(edge)
    verts = [(x * 0.985, y * 0.96 - 0.25, top) for x, y in edge] + [(x, y - 0.25, top - 0.012) for x, y in edge]
    for z, f in ((0.45, 0.5), (0.06, 1.0)):
        for k, (x, y) in enumerate(edge):
            fold = f * (0.017 * math.sin(k * 0.98) + 0.009 * math.sin(k * 0.41 + 1))
            verts.append((x * (1 + fold * 0.7) + (fold if abs(x) > a - 0.01 else 0), y - 0.25 + (fold if abs(y) > b - 0.01 else 0) * (1 if y > 0 else -1), z))
    faces = [tuple(range(c))] + [(i * c + k, (i + 1) * c + k, (i + 1) * c + (k + 1) % c, i * c + (k + 1) % c) for i in range(3) for k in range(c)]
    parts.append(new_object("tablecloth", verts, faces, "cloth", angle=50))
    return parts


T, Y = 0.765, -0.25


def basket(x, y, r, fill, size, count, squash=1.0):
    parts = [spin([(r * 0.78, T), (r * 0.84, T + 0.03), (r, T + 0.1), (r * 1.04, T + 0.108), (r * 0.96, T + 0.1), (r * 0.8, T + 0.05)], "basket", x, y, 18)]
    for k in range(count):
        a, d = k * 2.4, r * 0.84 * math.sqrt((k + 0.5) / count)
        parts.append(bead((x + math.cos(a) * d, y + math.sin(a) * d, T + 0.1 + size * 0.5 + (r - d) * 0.42 + wobble(0.006)), (size, size * 0.95, size * squash), fill, (wobble(0.5), wobble(0.5), 0)))
    return parts


def fruit():
    parts = basket(-0.82, Y - 0.1, 0.19, "mango", 0.045, 16, 0.85) + basket(-0.42, Y - 0.12, 0.18, "apple", 0.04, 18) + basket(-0.02, Y - 0.1, 0.18, "lime", 0.034, 22) + basket(-0.6, Y + 0.18, 0.16, "carrot", 0.036, 12)
    for hand in range(3):
        for k in range(7):
            a = (k - 3) * 0.17
            x, y = 0.4 + hand * 0.17, Y - 0.1 + hand * 0.05
            parts.append(tube([(x + a * 0.12, y, T + 0.15), (x + a * 0.42, y - 0.075, T + 0.11), (x + a * 0.52, y - 0.13, T + 0.035)], [0.01, 0.017, 0.008], "banana", sides=7))
        parts.append(bead((0.4 + hand * 0.17, Y - 0.09 + hand * 0.05, T + 0.15), (0.03, 0.02, 0.014), "lime"))
    for k in range(9):
        x, y = 0.28 + (k % 5) * 0.16, Y + 0.12 + (k // 5) * 0.12
        for j in range(6):
            a = j * 1.05 + k
            parts.append(bead((x + math.cos(a) * 0.035, y + math.sin(a) * 0.035, T + 0.055 + (j % 2) * 0.018), (0.036, 0.024, 0.05), "greens", (wobble(0.5), wobble(0.5), a)))
    parts += [rounded_box((0.26, 0.2, 0.035), (0.92, Y + 0.14, T + 0.02), "tin", 0.01), spin([(0.1, T + 0.07), (0.115, T + 0.085)], "tin", 0.92, Y + 0.14, 20), rod((0.92, Y + 0.14, T + 0.03), (0.92, Y + 0.14, T + 0.08), 0.012, "tin")]
    return parts


def clothes():
    parts = [rod((-1.05, 0.32, 1.72), (1.05, 0.32, 1.72), 0.014, "tin"), rod((-1.05, 0.32, 0), (-1.05, 0.32, 1.72), 0.014, "tin"), rod((1.05, 0.32, 0), (1.05, 0.32, 1.72), 0.014, "tin")]
    tones = ["navy", "sage", "brick", "sand", "ink", "white"]
    for k in range(13):
        x, tone = -0.94 + k * 0.156, tones[(k * 5) % 6]
        # Shirts on hangers, seen from the side.
        half = [(0.0, 1.62), (0.035, 1.6), (0.21, 1.53), (0.31, 1.38), (0.25, 1.33), (0.195, 1.42), (0.2, 1.0), (0.0, 0.985)]
        outline = half + [(-u, z) for u, z in half[-2:0:-1]]
        n = len(outline)
        lean = wobble(0.03)
        verts = [(x + s * 0.016 * (1.4 - abs(u) * 2) + lean * (1.62 - z), 0.32 + u * 0.92, z) for s in (-1, 1) for u, z in outline]
        parts.append(new_object("shirt", verts, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], tone, angle=50))
        parts.append(tube([(x, 0.32, 1.61), (x, 0.32, 1.67), (x, 0.32, 1.73)], [0.004] * 3, "tin", sides=5))
    for k in range(12):
        x, y = -0.9 + (k % 6) * 0.36, Y - 0.17 + (k // 6) * 0.32
        for j in range(2 + (k * 7) % 4):
            parts.append(rounded_box((0.27, 0.24, 0.034), (x + wobble(0.012), y + wobble(0.01), T + 0.018 + j * 0.034), tones[(k + j * 2) % 6], 0.014, (0, 0, wobble(0.06)), 3))
    return parts


def drinks():
    parts = []
    for k, tone in enumerate(("tea", "milk", "syrup")):
        x = -0.78 + k * 0.42
        parts += [spin([(0.13, T), (0.14, T + 0.015), (0.14, T + 0.05), (0.125, T + 0.06)], "ink", x, Y, 22), spin([(0.122, T + 0.06), (0.128, T + 0.08), (0.128, T + 0.33), (0.122, T + 0.34)], tone, x, Y, 26), spin([(0.13, T + 0.34), (0.133, T + 0.36), (0.125, T + 0.4), (0.03, T + 0.41)], "white", x, Y, 24), rod((x, Y - 0.12, T + 0.09), (x, Y - 0.18, T + 0.085), 0.012, "tin"), bead((x, Y - 0.18, T + 0.105), (0.01, 0.01, 0.018), "red")]
    for k in range(14):
        x, y = 0.42 + (k % 5) * 0.09, Y - 0.2 + (k // 5) * 0.1
        parts += [spin([(0.026, T), (0.036, T + 0.1), (0.0365, T + 0.104), (0.03, T + 0.1)], "glassy", x, y, 12), spin([(0.024, T + 0.006), (0.032, T + 0.08)], ("tea", "milk", "syrup")[k % 3], x, y, 12)]
    parts += [rounded_box((0.52, 0.36, 0.4), (0.78, 0.42, 0.2), "blue-paint", 0.03, segments=3), rounded_box((0.54, 0.38, 0.06), (0.78, 0.42, 0.43), "white", 0.02, segments=3)]
    for k in range(6):
        parts.append(spin([(0.03, T), (0.033, T + 0.02), (0.033, T + 0.15), (0.013, T + 0.19), (0.013, T + 0.22)], ("tea", "lime", "syrup")[k % 3], 0.44 + k * 0.1, Y + 0.24, 12))
    return parts


def kitchen():
    parts = [rounded_box((0.62, 0.42, 0.09), (-0.6, Y, T + 0.045), "tin", 0.015)]
    wok = spin([(0.05, T + 0.12), (0.15, T + 0.15), (0.225, T + 0.23), (0.235, T + 0.235), (0.215, T + 0.226), (0.14, T + 0.165), (0.03, T + 0.145)], "iron", -0.6, Y, 26)
    parts += [wok, ball((-0.6, Y, T + 0.183), (0.175, 0.175, 0.012), "mango")]
    for k in range(13):
        a, d = k * 2.4, 0.15 * math.sqrt((k + 0.5) / 13)
        parts.append(bead((-0.6 + math.cos(a) * d, Y + math.sin(a) * d, T + 0.198), (0.032, 0.024, 0.017), "fried", (0, 0, a)))
    # Trays of fritters, skewers and paper cones.
    for i, x in enumerate((-0.02, 0.38)):
        parts.append(rounded_box((0.36, 0.46, 0.03), (x, Y, T + 0.015), "tin", 0.01))
        for k in range(24):
            parts.append(bead((x - 0.13 + (k % 4) * 0.087 + wobble(0.01), Y - 0.18 + (k // 4) * 0.073 + wobble(0.01), T + 0.048 + (k % 3) * 0.007), (0.037, 0.028, 0.021) if i else (0.03, 0.03, 0.028), "fried" if i else "paper", (0, 0, wobble(1.5))))
    for k in range(9):
        x = 0.7 + k * 0.045
        parts.append(rod((x, Y - 0.2, T + 0.03), (x + 0.01, Y + 0.16, T + 0.05), 0.0028, "bamboo", 5))
        for j in range(3):
            parts.append(bead((x + 0.002, Y - 0.15 + j * 0.055, T + 0.034 + j * 0.003), (0.019, 0.026, 0.017), "fried"))
    parts += [spin([(0.045, T), (0.05, T + 0.01), (0.05, T + 0.17), (0.02, T + 0.2), (0.02, T + 0.23)], "red", 0.72, Y + 0.26, 14), spin([(0.045, T), (0.05, T + 0.01), (0.05, T + 0.17), (0.02, T + 0.2), (0.02, T + 0.23)], "ink", 0.86, Y + 0.26, 14), spin([(0.15, 0), (0.16, 0.03), (0.16, 0.36), (0.1, 0.45), (0.05, 0.46), (0.05, 0.52)], "lime", -0.75, 0.45, 20)]
    return parts


THINGS = {
    "broom": broom, "shovel": shovel, "guitar": guitar, "umbrella": umbrella, "phone": phone, "bowl": bowl,
    **{f"cat-{k}": (lambda k=k: cat(k)) for k in range(4)}, **{f"bird-{k}": (lambda k=k: bird(k)) for k in range(3)}, "football": football,
    "cone": cone, "barricade": barricade, "heap": lambda: heap(0.95, 0.62, "soil", 22), "dug": dug, "toolbox": toolbox, "amp": amp,
    "market": stall, "goods-0": fruit, "goods-1": clothes, "goods-2": drinks, "goods-3": kitchen,
}
built = {name: join(name, make()) for name, make in THINGS.items()}
export(list(built.values()), "assets/build/life/life.glb")
if "preview" in sys.argv:
    tone = lambda c: None
    far = 60
    for o in built.values():
        o.location = (0, far, 0)
    spots = {"market": (-2.2, 2.4), "goods-0": (-2.2, 2.4), "goods-1": (1.1, 2.4), "goods-2": (4.4, 2.4), "goods-3": (7.7, 2.4), "cone": (-1.0, -0.6), "barricade": (0.2, -0.7), "heap": (2.1, -0.6), "dug": (3.9, -0.6), "toolbox": (5.2, -0.9), "amp": (6.0, -0.5), "football": (5.4, -1.8), "cat-0": (0.2, -2.2), "cat-1": (0.75, -2.2), "cat-2": (1.3, -2.2), "cat-3": (1.85, -2.2), "bird-0": (2.5, -2.3), "bird-1": (3.0, -2.3), "bird-2": (3.7, -2.3)}
    for name, (x, y) in spots.items():
        built[name].location = (x, y, 0)
    for name in ("cat-0", "cat-1", "cat-2", "cat-3", "bird-0"):
        built[name].rotation_euler = (0, 0, -math.pi / 2)
    for k in range(3):
        copy = built["market"].copy()
        copy.location = (1.1 + k * 3.3, 2.4, 0)
        bpy.context.scene.collection.objects.link(copy)
    for name, x, z in (("broom", 7.3, 1.45), ("shovel", 7.8, 1.3), ("guitar", 8.5, 0.9), ("umbrella", 9.4, 0.5), ("phone", 6.6, 0.25), ("bowl", 6.9, 0.2)):
        built[name].location = (x, -1.2, z)
    built["guitar"].rotation_euler = (0, 0, math.pi)
    preview("assets/build/life/preview.png", (3.0, -10.5, 3.4), (3.0, 0.6, 0.85), 30, (2000, 1000))
