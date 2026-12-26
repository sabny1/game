"""What stands on the pavement of Kayutangan: lamps, benches, plants, carts, the gate.

    blender -b --factory-startup -P scripts/blender/kayutangan.py [-- preview]

Shapes follow photographs the owner of the project sent; nothing is copied from a
file. Everything looks towards -Y. "headlight" and "taillight" glow after dark.
"""
import math
import os
import random
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import ball, export, join, new_object, preview, rounded_box  # noqa: E402

random.seed(4)
for name, colour, rough, metal in (
    ("green", (0.006, 0.095, 0.06), 0.35, 0.1), ("gold", (0.62, 0.33, 0.06), 0.32, 0.75), ("slat", (0.17, 0.062, 0.03), 0.5, 0),
    ("iron", (0.012, 0.012, 0.013), 0.45, 0.4), ("stone", (0.3, 0.285, 0.26), 0.85, 0), ("concrete", (0.42, 0.41, 0.385), 0.9, 0),
    ("leaf-a", (0.055, 0.15, 0.022), 0.55, 0), ("leaf-b", (0.12, 0.22, 0.03), 0.55, 0), ("leaf-c", (0.42, 0.36, 0.04), 0.55, 0), ("leaf-d", (0.025, 0.085, 0.02), 0.6, 0),
    ("cart-blue", (0.015, 0.07, 0.24), 0.35, 0.1), ("steel", (0.5, 0.51, 0.52), 0.3, 0.8), ("clear", (0.2, 0.25, 0.27), 0.1, 0), ("red", (0.45, 0.015, 0.012), 0.35, 0),
    ("yellow", (0.75, 0.33, 0.01), 0.35, 0), ("snack", (0.45, 0.2, 0.05), 0.7, 0), ("cream", (0.68, 0.62, 0.5), 0.8, 0), ("board", (0.055, 0.022, 0.012), 0.6, 0),
    ("clay", (0.34, 0.095, 0.065), 0.8, 0), ("bark", (0.035, 0.02, 0.014), 0.7, 0), ("tarp", (0.02, 0.09, 0.05), 0.7, 0), ("rock", (0.2, 0.15, 0.105), 0.95, 0), ("white", (0.75, 0.74, 0.7), 0.6, 0), ("soil", (0.05, 0.03, 0.018), 1, 0),
):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
bpy.data.materials["headlight"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 0.62, 0.24, 1)


def spin(profile, material, x=0, y=0, sides=12, turn=0.0, angle=40):
    """Rings of (radius, height) around an upright axis, from the bottom up."""
    verts, faces = [], []
    for r, z in profile:
        for k in range(sides):
            a = 2 * math.pi * k / sides + turn
            verts.append((x + r * math.cos(a), y + r * math.sin(a), z))
    for i in range(len(profile) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(sides))[::-1])
    faces.append(tuple((len(profile) - 1) * sides + k for k in range(sides)))
    return new_object("spin", verts, faces, material, angle=angle)


def bar(points, w, d, material, taper=1.0):
    """A square bar bent through points in the XZ plane at y = points[i][1]."""
    verts, faces = [], []
    n = len(points)
    for i, (x, y, z) in enumerate(points):
        p, q = points[max(0, i - 1)], points[min(n - 1, i + 1)]
        tx, tz = q[0] - p[0], q[2] - p[2]
        size = math.hypot(tx, tz) or 1
        nx, nz = -tz / size, tx / size
        s = w / 2 * (1 + (taper - 1) * i / (n - 1))
        verts += [(x + nx * s, y - d / 2, z + nz * s), (x - nx * s, y - d / 2, z - nz * s), (x - nx * s, y + d / 2, z - nz * s), (x + nx * s, y + d / 2, z + nz * s)]
    for i in range(n - 1):
        for k in range(4):
            a, b = i * 4 + k, i * 4 + (k + 1) % 4
            faces.append((a, a + 4, b + 4, b))
    faces += [(0, 1, 2, 3), tuple((n - 1) * 4 + k for k in (3, 2, 1, 0))]
    o = new_object("bar", verts, faces, material, angle=50)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    return o


def spiral(x, z, start, size, turns, material="gold", w=0.022, y=0.0, flip=1):
    """A scroll that begins at (x, z), heading `start`, and rolls up."""
    points, a, steps = [], start, int(9 * turns) + 3
    for i in range(steps):
        points.append((x, y, z))
        r = size * (1 - i / steps * 0.86)
        step = 2 * math.pi * turns / steps
        x += math.cos(a) * r * step
        z += math.sin(a) * r * step
        a += flip * step
    return bar(points, w, 0.02, material, 0.6)


def petal(x, z, a, long, wide, material="gold", y=0.0):
    """A flat pointed leaf."""
    c, s = math.cos(a), math.sin(a)
    at = lambda u, v, d: (x + c * u - s * v, y + d, z + s * u + c * v)
    outline = [(0, 0), (long * 0.35, wide), (long * 0.7, wide * 0.72), (long, 0), (long * 0.7, -wide * 0.72), (long * 0.35, -wide)]
    verts = [at(u, v, -0.008) for u, v in outline] + [at(u, v, 0.008) for u, v in outline]
    return new_object("petal", verts, [tuple(range(6)), tuple(range(6, 12))[::-1]], material, smooth=False)


def lantern(x, z, s=1.0):
    parts = [
        spin([(0.03, z), (0.07 * s, z + 0.03), (0.05 * s, z + 0.07), (0.1 * s, z + 0.1)], "gold", x, 0, 6),
        spin([(0.095 * s, z + 0.1), (0.175 * s, z + 0.44 * s)], "headlight", x, 0, 6, angle=10),
        spin([(0.215 * s, z + 0.44 * s), (0.21 * s, z + 0.47 * s), (0.13 * s, z + 0.55 * s), (0.1 * s, z + 0.56 * s), (0.085 * s, z + 0.62 * s), (0.03 * s, z + 0.68 * s)], "gold", x, 0, 6, angle=20),
        spin([(0.012, z + 0.67 * s), (0.032 * s, z + 0.72 * s), (0.012, z + 0.76 * s), (0.003, z + 0.98 * s)], "gold", x, 0, 6),
    ]
    for k in range(6):
        a = 2 * math.pi * k / 6
        p = lambda r, h, t: (x + r * math.cos(a + t), r * math.sin(a + t), h)
        lo, hi, t0, t1 = 0.102 * s, 0.186 * s, 0.09, 0.055
        parts.append(new_object("edge", [p(lo, z + 0.1, -t0), p(lo, z + 0.1, t0), p(hi, z + 0.45 * s, t1), p(hi, z + 0.45 * s, -t1)], [(0, 1, 2, 3)], "gold", smooth=False))
    return parts


def lamp():
    parts = [
        # A gold lotus at the foot, a vase at hip height, rings all the way up.
        spin([(0.24, 0), (0.24, 0.05), (0.17, 0.08), (0.2, 0.16), (0.2, 0.24), (0.13, 0.36), (0.1, 0.42)], "gold", sides=14),
        spin([(0.085, 0.42), (0.08, 0.95)], "green"),
        spin([(0.09, 0.93), (0.115, 0.97), (0.085, 1.02), (0.1, 1.08), (0.128, 1.17), (0.12, 1.25), (0.08, 1.34), (0.1, 1.38), (0.07, 1.42)], "gold", sides=14),
        spin([(0.066, 1.42), (0.055, 3.5)], "green"),
    ]
    for z in (2.05, 2.72, 3.12):
        parts.append(spin([(0.06, z - 0.05), (0.083, z - 0.02), (0.083, z + 0.02), (0.06, z + 0.05)], "gold"))
    parts.append(spin([(0.055, 3.48), (0.095, 3.53), (0.07, 3.6), (0.05, 3.66)], "gold"))
    parts += lantern(0, 3.64, 1.12)
    for s in (-1, 1):
        # The green arm swings down and up again; gold leaves fill the bow.
        arm = [(s * 0.05, 0, 2.92), (s * 0.18, 0, 2.98), (s * 0.34, 0, 2.86), (s * 0.52, 0, 2.7), (s * 0.7, 0, 2.7), (s * 0.84, 0, 2.82), (s * 0.9, 0, 3.0), (s * 0.9, 0, 3.12)]
        parts.append(bar(arm, 0.055, 0.045, "green"))
        parts += [petal(s * 0.5, 2.76, a if s > 0 else math.pi - a, long, 0.065) for a, long in ((0.55, 0.26), (1.05, 0.34), (1.57, 0.4), (2.1, 0.34), (2.6, 0.26))]
        parts += [
            spiral(s * 0.2, 3.0, 1.4 if s > 0 else 1.74, 0.105, 1.35, flip=-s),
            spiral(s * 0.76, 2.8, 2.0 if s > 0 else 1.14, 0.09, 1.3, flip=s),
            spiral(s * 0.42, 2.76, 2.7 if s > 0 else 0.44, 0.08, 1.2, flip=-s),
            spiral(s * 0.12, 2.86, -1.2 if s > 0 else -1.94, 0.1, 1.2, flip=s),
            spiral(s * 0.5, 2.68, -0.3 if s > 0 else -2.84, 0.05, 1.1, flip=-s),
        ]
        parts.append(spin([(0.05, 3.08), (0.07, 3.12), (0.04, 3.17)], "gold", s * 0.9, 0, 8))
        parts += lantern(s * 0.9, 3.15, 0.92)
    return parts


def bench():
    parts = []
    for i in range(4):
        parts.append(rounded_box((1.16, 0.092, 0.032), (0, -0.2 + i * 0.108, 0.44 - (i == 3) * 0.008), "slat", 0.008, segments=1))
    for i, (y, z) in enumerate(((0.225, 0.56), (0.255, 0.68), (0.285, 0.8))):
        parts.append(rounded_box((1.16, 0.028, 0.088), (0, y, z), "slat", 0.008, (-0.24, 0, 0), 1))
    for s in (-1, 1):
        # Cast sides: legs, a back and an arm that ends in a scroll. Built in XZ, then turned.
        side = [
            bar([(-0.27, 0, 0), (-0.2, 0, 0.1), (-0.17, 0, 0.26), (-0.21, 0, 0.41)], 0.042, 0.045, "iron"),
            bar([(0.3, 0, 0), (0.24, 0, 0.12), (0.2, 0, 0.28), (0.18, 0, 0.42), (0.23, 0, 0.62), (0.3, 0, 0.86)], 0.042, 0.045, "iron"),
            bar([(-0.24, 0, 0.415), (0.19, 0, 0.405)], 0.035, 0.045, "iron"),
            bar([(-0.21, 0, 0.41), (-0.25, 0, 0.52), (-0.24, 0, 0.62), (-0.14, 0, 0.665), (0.05, 0, 0.655), (0.24, 0, 0.67)], 0.04, 0.05, "iron"),
            spiral(-0.19, 0.42, 1.2, 0.07, 1.2, "iron", 0.025, flip=-1),
            spiral(-0.17, 0.26, 0.3, 0.07, 1.1, "iron", 0.022, flip=1),
        ]
        o = join("side", side)
        o.rotation_euler, o.location = (0, 0, math.pi / 2), (s * 0.55, 0, 0)
        parts.append(o)
    parts.append(rounded_box((1.08, 0.03, 0.03), (0, 0, 0.16), "iron", 0.005, segments=1))
    return parts


def plants(seed, tones):
    """A metre of bedding: leaves on short stems, taller in the middle."""
    r = random.Random(seed)
    verts, faces, materials = [], [], []
    for stem in range(13):
        x, y, tall = r.uniform(-0.48, 0.48), r.uniform(-0.2, 0.2), r.uniform(0.24, 0.58)
        tone = r.choice(tones)
        for k in range(8):
            a, z = k * 2.4 + stem, 0.12 + tall * (k + 1) / 8
            long, wide, rise = r.uniform(0.13, 0.22), r.uniform(0.035, 0.06), r.uniform(-0.02, 0.1)
            c, s = math.cos(a), math.sin(a)
            at = len(verts)
            verts += [(x, y, z), (x + c * long * 0.5 - s * wide, y + s * long * 0.5 + c * wide, z + rise), (x + c * long, y + s * long, z + rise * 0.4), (x + c * long * 0.5 + s * wide, y + s * long * 0.5 - c * wide, z + rise)]
            faces.append((at, at + 3, at + 2, at + 1))
            materials.append(tone if k < 6 else tones[-1])
    return [new_object("leaves", verts, faces, materials, smooth=False)]


def stool(x, y, colour, h=0.44):
    parts = [rounded_box((0.27, 0.27, 0.03), (x, y, h), colour, 0.012, segments=1)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(rounded_box((0.055, 0.055, h), (x + sx * 0.115, y + sy * 0.115, h / 2), colour, 0.01, (sy * 0.05, -sx * 0.05, 0), 1))
        parts.append(rounded_box((0.02, 0.24, 0.05), (x + sx * 0.12, y, h * 0.5), colour, 0.004, segments=1))
    return parts


def disc_wheel(x, y, r):
    o = spin([(r, -0.03), (r, 0.03)], "rubber", sides=16)
    hub = spin([(r * 0.72, -0.034), (r * 0.72, 0.034)], "steel", sides=12)
    w = join("w", [o, hub])
    w.rotation_euler, w.location = (0, math.pi / 2, 0), (x, y, r)
    return w


def cart():
    """A snack cart with a lit glass case, as they stand at the mouth of every gang."""
    parts = [
        rounded_box((1.5, 0.72, 0.62), (0, 0, 0.62), "cart-blue", 0.02),
        rounded_box((1.42, 0.02, 0.5), (0, -0.365, 0.62), "iron", 0.01),
        rounded_box((1.62, 0.84, 0.05), (0, 0, 0.955), "steel", 0.012),
        rounded_box((1.56, 0.78, 0.09), (0, 0, 1.98), "cart-blue", 0.02),
        rounded_box((1.5, 0.04, 0.26), (0, -0.38, 2.14), "iron", 0.01),
        rounded_box((1.42, 0.02, 0.19), (0, -0.405, 2.14), "yellow", 0.004),
        rounded_box((1.3, 0.05, 0.03), (0, -0.2, 1.91), "headlight", 0.01),
        # Back wall and two shelves full of food.
        rounded_box((1.48, 0.03, 0.96), (0, 0.33, 1.45), "steel", 0.005),
        rounded_box((1.4, 0.5, 0.02), (0, 0.05, 1.42), "clear", 0.004),
        rounded_box((0.5, 0.4, 0.14), (-0.42, 0, 1.05), "steel", 0.02), rounded_box((0.44, 0.34, 0.05), (-0.42, 0, 1.13), "snack", 0.02),
        rounded_box((0.62, 0.4, 0.09), (0.32, 0, 1.03), "white", 0.02), rounded_box((0.56, 0.34, 0.05), (0.32, 0, 1.09), "red", 0.02),
    ]
    for i in range(6):
        parts.append(spin([(0.055, 1.43), (0.06, 1.6), (0.045, 1.63)], ("snack", "yellow", "red")[i % 3], -0.55 + i * 0.22, 0.05, 8))
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(rounded_box((0.04, 0.04, 0.98), (sx * 0.75, sy * 0.36, 1.46), "steel", 0.005, segments=1))
        parts.append(rounded_box((0.02, 0.02, 0.98), (sx * 0.77, -0.38, 1.46), "headlight", 0.002, segments=1))
        parts.append(disc_wheel(sx * 0.62, -0.1, 0.27))
        parts.append(rounded_box((0.05, 0.05, 0.32), (sx * 0.6, 0.3, 0.16), "iron", 0.005, segments=1))
        parts.append(rounded_box((0.04, 0.5, 0.04), (sx * 0.6, 0.6, 0.86), "slat", 0.01, segments=1))
    # A burner with its pan, a gas bottle, and customers' stools.
    parts += [spin([(0.12, 0), (0.15, 0.05), (0.15, 0.36), (0.06, 0.44), (0.05, 0.5)], "tarp", 1.0, 0.2, 10)]
    return parts


def stall():
    """A table under a tarpaulin with red stools, where people eat."""
    parts = [rounded_box((1.7, 0.62, 0.04), (0, 0, 0.74), "slat", 0.01), rounded_box((1.66, 0.02, 0.5), (0, -0.3, 0.48), "red", 0.005)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(rounded_box((0.045, 0.045, 2.35 - sy * 0.15), (sx * 1.05, sy * 0.95, 1.17 - sy * 0.075), "cart-blue", 0.005, segments=1))
        parts.append(rounded_box((0.045, 0.045, 0.72), (sx * 0.78, 0, 0.36), "iron", 0.005, segments=1))
    parts.append(rounded_box((2.4, 2.25, 0.02), (0, 0, 2.32), "tarp", 0.004, (-0.075, 0, 0), 1))
    parts.append(rounded_box((0.05, 1.0, 0.05), (0, 0, 2.2), "headlight", 0.01, segments=1))
    for i, (x, m) in enumerate(((-0.6, "snack"), (-0.35, "red"), (-0.1, "clear"), (0.2, "yellow"), (0.5, "white"))):
        parts.append(spin([(0.07, 0.76), (0.085, 0.76 + 0.1 + (i % 2) * 0.1), (0.05, 0.9 + (i % 2) * 0.1)], m, x, 0.05, 9))
    for x, y in ((-0.62, -0.62), (0, -0.66), (0.6, -0.6)):
        parts += stool(x, y, "red")
    return parts


def table():
    """A round cafe table with stools of old timber."""
    parts = [spin([(0.36, 0.52), (0.36, 0.57)], "slat", sides=16), spin([(0.05, 0), (0.05, 0.52)], "iron", sides=8), spin([(0.2, 0), (0.18, 0.03)], "iron", sides=12)]
    for a in (0.4, 2.3, 4.4):
        x, y = 0.72 * math.cos(a), 0.72 * math.sin(a)
        parts += [spin([(0.17, 0.36), (0.18, 0.41)], "slat", x, y, 12)]
        for k in range(3):
            b = a + k * 2.1
            parts.append(rounded_box((0.035, 0.035, 0.38), (x + 0.11 * math.cos(b), y + 0.11 * math.sin(b), 0.19), "slat", 0.006, (-0.12 * math.sin(b), 0.12 * math.cos(b), 0), 1))
    parts += [spin([(0.03, 0.57), (0.036, 0.67)], "white", 0.1, 0.08, 8), spin([(0.03, 0.57), (0.036, 0.69)], "snack", -0.12, -0.06, 8)]
    return parts


def counter():
    """Tall stools at a shelf on a shop front. The wall is behind, at +Y."""
    parts = [rounded_box((1.7, 0.34, 0.05), (0, 0.16, 1.06), "slat", 0.01), rounded_box((0.05, 0.28, 0.24), (-0.7, 0.18, 0.92), "iron", 0.005), rounded_box((0.05, 0.28, 0.24), (0.7, 0.18, 0.92), "iron", 0.005)]
    for x in (-0.55, 0.0, 0.55):
        y = -0.28
        parts.append(rounded_box((0.33, 0.3, 0.045), (x, y, 0.75), "slat", 0.012, segments=1))
        for sx in (-1, 1):
            for sy in (-1, 1):
                parts.append(rounded_box((0.04, 0.04, 0.74), (x + sx * 0.14, y + sy * 0.125, 0.37), "slat", 0.006, (sy * 0.045, -sx * 0.045, 0), 1))
            parts += [rounded_box((0.025, 0.26, 0.03), (x + sx * 0.15, y, 0.28), "slat", 0.004, segments=1), rounded_box((0.28, 0.025, 0.03), (x, y + sx * 0.14, 0.38), "slat", 0.004, segments=1)]
    return parts + [spin([(0.03, 1.085), (0.036, 1.18)], "white", 0.2, 0.12, 8), spin([(0.03, 1.085), (0.036, 1.2)], "snack", -0.42, 0.16, 8)]


def chalkboard():
    """A folding menu board."""
    parts = []
    for s in (-1, 1):
        for size, at, m in (((0.62, 0.035, 1.12), (0, s * 0.17, 0.56), "slat"), ((0.52, 0.02, 0.94), (0, s * 0.19, 0.6), "iron")):
            parts.append(rounded_box(size, at, m, 0.006, (s * 0.24, 0, 0), 1))
        for k, w in enumerate((0.34, 0.4, 0.26, 0.36, 0.3)):
            z = 0.92 - k * 0.14
            parts.append(rounded_box((w, 0.006, 0.035 if k else 0.07), (0, s * (0.203 - (z - 0.6) * 0.245), z), "yellow" if k == 0 else "white", 0.001, (s * 0.24, 0, 0), 1))
    return parts


def globe():
    """A round shop lamp on a thin stand."""
    return [spin([(0.2, 0), (0.19, 0.03)], "iron", sides=14), spin([(0.02, 0.03), (0.02, 1.95)], "iron", sides=6), ball((0, 0, 2.18), (0.25, 0.25, 0.25), "headlight")]


def bollard():
    return [spin([(0.2, 0), (0.2, 0.08), (0.12, 0.13), (0.1, 0.16)], "stone"), ball((0, 0, 0.36), (0.22, 0.22, 0.22), "stone")]


def bin_():
    parts = [spin([(0.23, 0.08), (0.25, 0.7)], "green", sides=16), spin([(0.26, 0.7), (0.26, 0.76), (0.2, 0.84), (0.05, 0.88)], "gold", sides=16), spin([(0.17, 0), (0.17, 0.08)], "iron")]
    parts += [spin([(0.253, z), (0.262, z + 0.02), (0.253, z + 0.04)], "gold", sides=16) for z in (0.14, 0.6)]
    return parts


def clock():
    """A town clock on a slim column."""
    parts = [spin([(0.34, 0), (0.34, 0.3), (0.24, 0.36), (0.2, 0.9), (0.13, 1.0), (0.09, 1.1), (0.075, 3.3), (0.13, 3.38), (0.1, 3.46)], "green", sides=14)]
    parts += [spin([(0.1, z - 0.04), (0.13, z), (0.1, z + 0.04)], "gold", sides=14) for z in (1.1, 2.2, 3.3)]
    parts += [rounded_box((0.78, 0.5, 0.78), (0, 0, 3.86), "green", 0.06), spin([(0.46, 4.24), (0.4, 4.32), (0.12, 4.5), (0.04, 4.54), (0.05, 4.62), (0.005, 4.85)], "gold", sides=8)]
    for s in (-1, 1):
        face = spin([(0.32, 0), (0.32, 0.012)], "white", sides=24)
        rim = spin([(0.35, 0), (0.35, 0.008)], "gold", sides=24)
        ticks = [rounded_box((0.02, 0.06 if k % 3 else 0.09, 0.006), (0.265 * math.sin(k * math.pi / 6), 0.265 * math.cos(k * math.pi / 6), 0.014), "iron", 0.001, (0, 0, -k * math.pi / 6), 1) for k in range(12)]
        hands = [rounded_box((0.024, 0.18, 0.006), (0.06, 0.055, 0.017), "iron", 0.001, (0, 0, -0.85), 1), rounded_box((0.018, 0.25, 0.006), (-0.09, 0.07, 0.02), "iron", 0.001, (0, 0, 0.9), 1)]
        o = join("face", [face, rim, *ticks, *hands])
        o.rotation_euler, o.location = (math.pi / 2, 0, 0 if s < 0 else math.pi), (0, s * 0.252, 3.86)
        parts.append(o)
    return parts


def phone():
    parts = [rounded_box((0.92, 0.92, 0.12), (0, 0, 0.06), "red", 0.01), rounded_box((0.96, 0.96, 0.2), (0, 0, 2.3), "red", 0.03), rounded_box((0.8, 0.8, 0.12), (0, 0, 2.45), "red", 0.05), rounded_box((0.66, 0.02, 0.12), (0, -0.485, 2.3), "headlight", 0.004)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(rounded_box((0.11, 0.11, 2.2), (sx * 0.4, sy * 0.4, 1.15), "red", 0.01, segments=1))
    for turn in range(4):
        a = turn * math.pi / 2
        side = [rounded_box((0.7, 0.02, 1.9), (0, 0, 1.2), "clear", 0.002, segments=1)] if turn == 2 else []
        for z in (0.35, 0.72, 1.09, 1.46, 1.83, 2.17):
            side.append(rounded_box((0.7, 0.035, 0.035), (0, 0, z), "red", 0.004, segments=1))
        for x in (-0.15, 0.15):
            side.append(rounded_box((0.028, 0.03, 1.9), (x, 0, 1.2), "red", 0.004, segments=1))
        o = join("pane", side)
        o.rotation_euler, o.location = (0, 0, a), (0.42 * math.sin(a), -0.42 * math.cos(a), 0)
        parts.append(o)
    return parts + [rounded_box((0.26, 0.14, 0.42), (0, 0.26, 1.35), "iron", 0.02), rounded_box((0.06, 0.06, 0.22), (-0.08, 0.17, 1.4), "steel", 0.02)]


def locomotive():
    """The little yellow shunter on its plinth, with a boulder in front of it."""
    base = 0.95
    parts = [
        rounded_box((2.6, 4.6, 0.5), (0, 0, 0.25), "concrete", 0.03), rounded_box((2.2, 4.2, 0.42), (0, 0, 0.72), "stone", 0.03),
        rounded_box((1.75, 3.6, 0.36), (0, 0, base + 0.48), "red", 0.03), rounded_box((1.95, 3.9, 0.08), (0, 0, base + 0.7), "iron", 0.01),
        # Bonnet, nose grille and a band along the side.
        rounded_box((1.28, 1.95, 0.95), (0, -0.85, base + 1.2), "yellow", 0.1), rounded_box((0.86, 0.04, 0.62), (0, -1.84, base + 1.2), "iron", 0.02), rounded_box((1.3, 1.9, 0.1), (0, -0.85, base + 0.98), "iron", 0.01),
        rounded_box((1.62, 1.45, 0.98), (0, 0.95, base + 1.2), "yellow", 0.04), rounded_box((1.8, 1.7, 0.1), (0, 0.95, base + 2.42), "yellow", 0.05), rounded_box((1.66, 1.5, 0.06), (0, 0.95, base + 2.34), "iron", 0.01),
        rounded_box((1.5, 0.03, 0.55), (0, 0.24, base + 1.98), "glass", 0.01), rounded_box((1.5, 0.03, 0.55), (0, 1.66, base + 1.98), "glass", 0.01),
        spin([(0.06, base + 1.6), (0.06, base + 2.05), (0.08, base + 2.08)], "iron", -0.3, -1.1, 8),
        rounded_box((2.0, 0.14, 0.34), (0, -1.95, base + 0.45), "red", 0.03), rounded_box((2.0, 0.14, 0.34), (0, 1.95, base + 0.45), "red", 0.03),
    ]
    for s in (-1, 1):
        parts += [rounded_box((0.03, 1.3, 0.55), (s * 0.79, 0.95, base + 1.98), "glass", 0.01), ball((s * 0.5, -1.86, base + 0.86), (0.1, 0.05, 0.1), "headlight"), rounded_box((0.1, 4.2, 0.12), (s * 0.55, 0, base + 0.04), "iron", 0.01)]
        for y in (0.24, 1.66):
            parts.append(rounded_box((0.09, 0.09, 1.1), (s * 0.77, y, base + 1.9), "yellow", 0.01, segments=1))
        for y in (-1.05, 0, 1.05):
            w = spin([(0.32, -0.05), (0.32, 0.05)], "iron", sides=18)
            hub = spin([(0.12, -0.07), (0.12, 0.07)], "red", sides=10)
            w = join("w", [w, hub])
            w.rotation_euler, w.location = (0, math.pi / 2, 0), (s * 0.62, y, base + 0.4)
            parts.append(w)
        for k in range(4):
            parts.append(rounded_box((0.02, 0.3, 0.05), (s * 0.645, -1.4 + k * 0.4, base + 1.3), "iron", 0.004, segments=1))
    rock = ball((0.7, -2.75, 0.42), (0.95, 0.62, 0.62), "rock", (0.1, 0.12, 0.3))
    r = random.Random(3)
    for v in rock.data.vertices:
        v.co *= 1 + r.uniform(-0.05, 0.05)
        v.co.z = min(v.co.z, 0.62)
    return parts + [rock]


def crest(x, z, s, size):
    """The curled ends of a Javanese ridge."""
    return [spiral(x, z, 0.5 if s > 0 else math.pi - 0.5, size, 0.9, "clay", size * 0.9, flip=s), petal(x, z, 1.1 if s > 0 else math.pi - 1.1, size * 3.2, size * 0.8, "clay")]


def gate():
    """The entrance of the kampung at Gang 4, measured from photographs: posts with carved panels,
    a brown board with its name, one steep roof of red tiles with curled ends, 3.3 m wide inside."""
    parts = []
    for s in (-1, 1):
        x = s * 1.78
        parts += [rounded_box((0.34, 0.36, 0.36), (x, 0, 0.18), "cream", 0.01), rounded_box((0.27, 0.3, 2.5), (x, 0, 1.6), "cream", 0.01)]
        # Carved panels up the front.
        for k in range(4):
            z = 0.72 + k * 0.56
            parts.append(rounded_box((0.19, 0.03, 0.5), (x, -0.155, z), "stone", 0.01, segments=1))
            for dz in (-0.12, 0.12):
                parts += [petal(x, z + dz, a, 0.095, 0.028, "white", -0.175) for a in (0.4, 1.57, 2.74, 3.93, 5.5)]
    parts.append(rounded_box((4.05, 0.5, 0.25), (0, 0, 2.93), "white", 0.02))
    # One hip roof, flared at the eaves: half width, half depth, height.
    shape = [(2.12, 0.78, 3.07), (1.72, 0.58, 3.3), (1.4, 0.42, 3.62), (1.08, 0.26, 4.02), (0.76, 0.1, 4.5)]
    def at(t):
        k = min(len(shape) - 2, int(t))
        return [p + (q - p) * (t - k) for p, q in zip(shape[k], shape[k + 1])]
    courses = 13
    for k in range(courses):
        (a, c, z), (a1, c1, z1) = at(4 * k / courses), at(4 * (k + 1) / courses)
        a, c = a + 0.035, c + 0.035
        verts = [(-a, -c, z), (a, -c, z), (a, c, z), (-a, c, z), (-a1, -c1, z1 + 0.03), (a1, -c1, z1 + 0.03), (a1, c1, z1 + 0.03), (-a1, c1, z1 + 0.03)]
        parts.append(new_object("course", verts, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0)], "clay", smooth=False))
        # The joints between tiles, every other course shifted by half.
        n = round(2 * a / 0.21)
        for j in range(n):
            u = -1 + (2 * j + 1 + (k % 2)) / n
            if abs(u) < 0.98:
                parts.append(new_object("joint", [(u * a - 0.008, -c - 0.004, z + 0.004), (u * a + 0.008, -c - 0.004, z + 0.004), (u * a1 + 0.008, -c1 - 0.004, z1 + 0.034), (u * a1 - 0.008, -c1 - 0.004, z1 + 0.034)], [(0, 1, 2, 3)], "bark", smooth=False))
    # Round tiles down the four hips, and along the top.
    for k in range(16):
        (a, c, z), (a1, c1, z1) = at(k / 4), at((k + 1) / 4)
        for s in (-1, 1):
            for d in (-1, 1):
                parts.append(spin([(0.075, 0), (0.085, 0.09), (0.06, z1 - z + 0.1)], "clay", s * (a + a1) / 2, d * (c + c1) / 2, 8))
                parts[-1].location.z += z - 0.02
    parts.append(rounded_box((1.6, 0.2, 0.16), (0, 0, 4.54), "clay", 0.04))
    for s in (-1, 1):
        parts += crest(s * 2.0, 3.2, s, 0.12) + crest(s * 0.72, 4.6, s, 0.12)
    # The tiered finial in the middle.
    parts.append(spin([(0.2, 4.58), (0.2, 4.7), (0.13, 4.72), (0.15, 4.82), (0.09, 4.85), (0.1, 4.93), (0.05, 4.96), (0.015, 5.12)], "clay", 0, 0, 8))
    # The board, its two frames, and the lane's own board hanging lower between the posts.
    parts += [rounded_box((2.78, 0.12, 0.78), (0, -0.88, 3.23), "bark", 0.015), rounded_box((3.24, 0.06, 0.42), (0, -0.05, 2.4), "bark", 0.01)]
    for x in (-1.0, 1.0):
        parts.append(rounded_box((0.06, 0.8, 0.06), (x, -0.45, 2.92), "bark", 0.01))
    for k in range(20):
        parts.append(spin([(0.07, 0), (0.07, 0.03)], "bark", -1.52 + k * 0.16, -0.065, 8))
        parts[-1].location.z += 2.17
    for x in (-0.36, 0.36):
        for dx, dz, w, h in ((0, 0.24, 0.54, 0.045), (0, -0.24, 0.54, 0.045), (-0.25, 0, 0.045, 0.52), (0.25, 0, 0.045, 0.52)):
            parts.append(rounded_box((w, 0.05, h), (x + dx, -0.88, 3.9 + dz), "bark", 0.005))
    seal = join("seal", [spin([(0.19, 0), (0.19, 0.03)], "gold", sides=20), spin([(0.13, 0), (0.13, 0.045)], "cream", sides=20)])
    seal.rotation_euler, seal.location = (math.pi / 2, 0, 0), (-0.36, -0.87, 3.9)
    parts.append(seal)
    parts += [rounded_box((0.26, 0.04, 0.38), (0.36, -0.87, 3.9), "bark", 0.01), rounded_box((0.12, 0.04, 0.16), (0.36, -0.9, 3.84), "gold", 0.02), rounded_box((0.05, 0.04, 0.07), (0.36, -0.9, 3.96), "gold", 0.01)]
    return parts


def roof(x, w, d, z, h):
    """A tiled hip roof with ribs."""
    a, c, r = w / 2, d / 2, max(0.05, w / 2 - d / 2 * 0.9)
    verts = [(x - a, -c, z), (x + a, -c, z), (x + a, c, z), (x - a, c, z), (x - r, 0, z + h), (x + r, 0, z + h)]
    parts = [new_object("roof", verts, [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (3, 2, 1, 0)], "clay", smooth=False), rounded_box((r * 2 + 0.16, 0.12, 0.12), (x, 0, z + h), "clay", 0.03)]
    n = max(3, round(w / 0.24))
    for k in range(n + 1):
        u = -a + w * k / n
        t = 1 - max(0, abs(u) - r) / max(1e-3, a - r)
        if t < 0.08:
            continue
        for s in (-1, 1):
            p, q = (x + u, s * c, z + 0.015), (x + u, s * c * (1 - t), z + h * t + 0.015)
            v = [(p[0] - 0.035, p[1], p[2]), (p[0] + 0.035, p[1], p[2]), (p[0], p[1], p[2] + 0.05), (q[0] - 0.035, q[1], q[2]), (q[0] + 0.035, q[1], q[2]), (q[0], q[1], q[2] + 0.05)]
            f = [(0, 2, 5, 3), (2, 1, 4, 5), (0, 1, 2)]
            parts.append(new_object("rib", v, f if s < 0 else [g[::-1] for g in f], "clay", smooth=False))
    return join("roofed", parts)


THINGS = {
    "lamp": lamp, "bench": bench, "plants-a": lambda: plants(1, ("leaf-a", "leaf-b", "leaf-b")), "plants-b": lambda: plants(2, ("leaf-d", "leaf-a", "leaf-c")),
    "cart": cart, "stall": stall, "table": table, "counter": counter, "chalkboard": chalkboard, "globe": globe, "bollard": bollard, "bin": bin_, "clock": clock, "phone": phone, "locomotive": locomotive, "gate": gate,
}
built = [join(name, make()) for name, make in THINGS.items()]
export(built, "assets/build/kayutangan/kayutangan.glb")
if "preview" in sys.argv:
    spots = [(-3.4, 0, 0), (-1.7, 0.2, 0.4), (-3.0, 0.5, 0), (-3.95, 0.5, 0), (0.4, 0.6, 0.3), (3.2, 1.2, -0.2), (1.9, -1, 0), (-7.6, 1, 0.3), (-8.4, -1, 0.3), (-8.9, 1, 0), (-0.6, -0.7, 0), (-0.1, -0.5, 0), (5.4, 1, 0.2), (-5.4, 0.6, 0.4), (8.4, 3, 0.7), (0, 6, 0)]
    for o, (x, y, r) in zip(built, spots):
        o.location, o.rotation_euler = (x, y, 0), (0, 0, r)
    preview("assets/build/kayutangan/preview.png", (1.2, -11.5, 2.4), (1.2, 1.5, 2.1), 28, (1800, 900))
