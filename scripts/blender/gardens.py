"""Plants, rails and lamps for the Tugu's park, the city hall and Jalan Ijen.

    blender -b --factory-startup -P scripts/blender/gardens.py [-- preview]

After photographs the owner of the project sent. "paint" takes the colour of each copy.
A model called x-low is what x looks like from further away.
"""
import math
import os
import random
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import ball, export, join, new_object, preview, rounded_box  # noqa: E402

for name, colour, rough, metal in (
    ("green", (0.006, 0.095, 0.06), 0.35, 0.1), ("gold", (0.62, 0.33, 0.06), 0.32, 0.75), ("iron", (0.012, 0.012, 0.013), 0.45, 0.3), ("white", (0.72, 0.71, 0.67), 0.7, 0),
    ("cream", (0.62, 0.52, 0.36), 0.8, 0), ("frond", (0.05, 0.12, 0.02), 0.55, 0), ("frond-pale", (0.13, 0.2, 0.04), 0.55, 0), ("bark", (0.11, 0.075, 0.045), 0.95, 0),
    ("water", (0.012, 0.024, 0.02), 0.08, 0), ("pad", (0.1, 0.22, 0.035), 0.55, 0), ("stone", (0.2, 0.19, 0.175), 0.9, 0), ("leaf-green", (0.02, 0.24, 0.05), 0.45, 0), ("red", (0.42, 0.02, 0.015), 0.5, 0), ("silver", (0.55, 0.57, 0.58), 0.4, 0.5),
    ("flag-red", (0.62, 0.012, 0.012), 0.7, 0), ("tile", (0.24, 0.045, 0.033), 0.75, 0), ("dark", (0.045, 0.04, 0.038), 0.7, 0), ("basalt", (0.032, 0.031, 0.031), 0.78, 0), ("basalt-worn", (0.07, 0.067, 0.063), 0.92, 0), ("shade", (0.014, 0.026, 0.006), 0.95, 0), ("soil", (0.035, 0.024, 0.016), 0.98, 0), ("young", (0.3, 0.062, 0.028), 0.5, 0), ("young-pale", (0.42, 0.17, 0.06), 0.5, 0), ("paint", (0.2, 0.2, 0.2), 0.62, 0),
):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
bpy.data.materials["headlight"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 0.62, 0.24, 1)


def spin(profile, material, x=0, y=0, sides=12, turn=0.0, angle=40):
    verts, faces = [], []
    for r, z in profile:
        for k in range(sides):
            a = 2 * math.pi * k / sides + turn
            verts.append((x + r * math.cos(a), y + r * math.sin(a), z))
    for i in range(len(profile) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces += [tuple(range(sides))[::-1], tuple((len(profile) - 1) * sides + k for k in range(sides))]
    return new_object("spin", verts, faces, material, angle=angle)


def square(rings, material, angle=30):
    """Square courses (half width, height) on top of each other, corners a little round."""
    verts, faces = [], []
    n = 12
    for w, z in rings:
        c = w * 0.1
        for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
            for j in range(3):
                a = (a0 + j / 2) * math.pi / 2
                verts.append((sx * (w - c) + math.cos(a) * c, sy * (w - c) + math.sin(a) * c, z))
    for i in range(len(rings) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    faces += [tuple(range(n))[::-1], tuple((len(rings) - 1) * n + k for k in range(n))]
    return new_object("square", verts, faces, material, angle=angle)


def tub():
    """A square black tub with a lip, as on the bridge."""
    return [square([(0.27, 0), (0.28, 0.02), (0.28, 0.07), (0.25, 0.09)], "basalt-worn"), square([(0.24, 0.08), (0.285, 0.44)], "basalt"),
            square([(0.285, 0.43), (0.325, 0.46), (0.33, 0.485), (0.33, 0.54), (0.32, 0.555), (0.285, 0.555), (0.28, 0.5)], "basalt"), square([(0.27, 0.5), (0.27, 0.515)], "soil")]


def urn():
    """A round black pot on a stepped stone foot, as before the army's fence."""
    foot = [square([(0.33, 0), (0.335, 0.015), (0.335, 0.08), (0.325, 0.095)], "basalt-worn"), square([(0.27, 0.09), (0.27, 0.3)], "basalt"), square([(0.28, 0.29), (0.32, 0.32), (0.325, 0.335), (0.325, 0.375), (0.315, 0.39)], "basalt-worn")]
    pot = [(0.19, 0.38), (0.215, 0.395), (0.22, 0.42), (0.19, 0.445), (0.2, 0.47), (0.25, 0.54), (0.295, 0.63), (0.315, 0.72), (0.315, 0.79), (0.3, 0.84), (0.325, 0.855), (0.345, 0.88), (0.35, 0.91), (0.34, 0.935), (0.315, 0.94), (0.295, 0.925), (0.29, 0.88)]
    return foot + [spin(pot, "basalt", sides=32, angle=50), spin([(0.285, 0.88), (0.285, 0.89)], "soil", sides=20)]


def simple(make, share):
    """The same pot with fewer faces, for further away."""
    parts = make()
    for o in parts:
        m = o.modifiers.new("less", "DECIMATE")
        m.ratio = share
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="less")
    return parts


def frond(verts, faces, mats, a, rise, length, base, leaf, count, tones, r, bend=1.5):
    """One feathered frond bowing outward from the crown."""
    c, s = math.cos(a), math.sin(a)
    x, z, spine = 0.05, base, []
    for i in range(7):
        spine.append((x, z))
        slope = rise - (i / 6) ** 1.2 * bend
        x += math.cos(slope) * length / 6
        z += math.sin(slope) * length / 6
    for i in range(count):
        t = 0.08 + 0.9 * i / count
        k = min(5, int(t * 6))
        f = t * 6 - k
        u, v = spine[k][0] + (spine[k + 1][0] - spine[k][0]) * f, spine[k][1] + (spine[k + 1][1] - spine[k][1]) * f
        reach = leaf * (math.sin(math.pi * (0.15 + t * 0.8)) + 0.15)
        for side in (-1, 1):
            at = len(verts)
            place = lambda p, q, w: (c * p - s * w, s * p + c * w, q)
            half = length / count * 0.42
            verts += [place(u - half, v, 0), place(u + half, v, 0), place(u + reach * 0.45, v + reach * 0.1, side * reach)]
            faces.append((at, at + 1, at + 2) if side > 0 else (at + 1, at, at + 2))
            mats.append(r.choice(tones))


def cycad(count, leaflets):
    r = random.Random(9)
    verts, faces, mats = [], [], []
    for k in range(count):
        frond(verts, faces, mats, k * 2.39996, 1.25 - 0.95 * k / count, r.uniform(1.0, 1.3), 0.42, 0.24, leaflets, ("frond", "frond", "frond-pale"), r)
    return [spin([(0.2, 0), (0.24, 0.25), (0.16, 0.46)], "bark", sides=8), new_object("fronds", verts, faces, mats, smooth=False)]


def agave():
    r = random.Random(3)
    verts, faces, mats = [], [], []
    for k in range(26):
        a, e, l = k * 2.39996, 0.45 + 0.85 * k / 26, r.uniform(0.75, 1.0)
        c, s, w = math.cos(a), math.sin(a), 0.055
        at = len(verts)
        p = lambda d, q, h: (c * d - s * q, s * d + c * q, h)
        mid, tip = (math.cos(e) * l * 0.5, math.sin(e) * l * 0.5), (math.cos(e) * l, math.sin(e) * l * 0.94)
        verts += [p(0.03, -w * 0.5, 0.02), p(0.03, w * 0.5, 0.02), p(mid[0], w, mid[1]), p(tip[0], 0, tip[1]), p(mid[0], -w, mid[1]), p(mid[0], 0, mid[1] - 0.03)]
        faces += [(at, at + 5, at + 4), (at, at + 1, at + 2, at + 5), (at + 4, at + 5, at + 3), (at + 5, at + 2, at + 3)]
        mats += ["frond", "frond-pale", "frond", "frond-pale"]
    return [new_object("agave", verts, faces, mats, smooth=False)]


def bowl():
    r = random.Random(6)
    parts = [spin([(0.4, 0), (0.45, 0.06), (0.32, 0.14), (0.42, 0.22), (0.95, 0.46), (1.02, 0.56), (1.04, 0.62), (0.95, 0.62), (0.9, 0.54)], "cream", sides=22), spin([(0.9, 0.5), (0.9, 0.55)], "water", sides=22)]
    for k in range(11):
        a, d, h = k * 2.4, r.uniform(0.15, 0.85), r.uniform(0.62, 0.98)
        x, y, w = math.cos(a) * d, math.sin(a) * d, r.uniform(0.15, 0.26)
        parts += [spin([(w * 0.3, h - 0.03), (w, h + 0.02)], "pad", x, y, 9), spin([(0.012, 0.5), (0.01, h)], "pad", x, y, 4)]
    return parts


def rail():
    """Four metres of bellied black railing between white posts, with the stone it stands on."""
    parts = [rounded_box((3.98, 0.42, 0.22), (0, 0, 0.11), "stone", 0.03, segments=1)]
    parts += [rounded_box((0.26, 0.26, 0.92), (-1.98, 0, 0.62), "white", 0.03), rounded_box((0.34, 0.34, 0.08), (-1.98, 0, 1.08), "white", 0.03), spin([(0.13, 1.1), (0.16, 1.17), (0.1, 1.27), (0.02, 1.3)], "white", -1.98, 0, 10)]
    parts += [rounded_box((3.8, 0.045, 0.05), (0, 0.02, 0.92), "iron", 0.01, segments=1), rounded_box((3.8, 0.035, 0.04), (0, 0, 0.3), "iron", 0.01, segments=1)]
    verts, faces = [], []
    for k in range(26):
        x = -1.75 + k * 3.5 / 25
        line = [(0.0, 0.3), (0.1, 0.42), (0.11, 0.55), (0.03, 0.75), (0.02, 0.92)]
        for i in range(4):
            (y0, z0), (y1, z1) = line[i], line[i + 1]
            at = len(verts)
            verts += [(x - 0.012, -y0, z0), (x + 0.012, -y0, z0), (x + 0.012, -y1, z1), (x - 0.012, -y1, z1)]
            faces.append((at, at + 1, at + 2, at + 3))
    return parts + [new_object("bars", verts, faces, "iron", smooth=False)]


def rail_low():
    return [rounded_box((3.98, 0.42, 0.22), (0, 0, 0.11), "stone", 0.01, segments=1), rounded_box((0.28, 0.28, 1.1), (-1.98, 0, 0.75), "white", 0.01, segments=1), rounded_box((3.8, 0.04, 0.05), (0, 0, 0.92), "iron", 0.005, segments=1)] + [
        rounded_box((0.03, 0.03, 0.6), (-1.6 + k * 0.4, -0.05, 0.6), "iron", 0.005, segments=1) for k in range(9)]


def fence():
    """Two metres of the black wall before the city hall, with a waved top and a red finial."""
    parts = [rounded_box((2.0, 0.26, 0.42), (0, 0, 0.21), "dark", 0.02, segments=1), rounded_box((0.4, 0.4, 1.35), (-1.0, 0, 0.67), "dark", 0.03), rounded_box((0.52, 0.52, 0.1), (-1.0, 0, 1.38), "dark", 0.02), spin([(0.17, 1.43), (0.2, 1.52), (0.1, 1.72), (0.02, 1.86)], "red", -1.0, 0, 8)]
    for k in range(9):
        x = -0.72 + k * 0.18
        h = 1.02 - 0.22 * math.sin(math.pi * (k + 0.5) / 9)
        parts += [spin([(0.03, 0.42), (0.055, 0.55), (0.03, 0.7), (0.035, h)], "dark", x, 0, 6), rounded_box((0.19, 0.18, 0.1), (x, 0, h + 0.04), "dark", 0.01, (0, 0.24 * math.cos(math.pi * (k + 0.5) / 9), 0), 1)]
    return parts


def lantern(x, y, z, s):
    parts = [
        spin([(0.03, z), (0.09 * s, z + 0.04), (0.06 * s, z + 0.08), (0.12 * s, z + 0.12)], "gold", x, y, 8),
        spin([(0.115 * s, z + 0.12), (0.2 * s, z + 0.42 * s), (0.21 * s, z + 0.5 * s)], "headlight", x, y, 8, angle=10),
        spin([(0.25 * s, z + 0.5 * s), (0.24 * s, z + 0.55 * s), (0.14 * s, z + 0.66 * s), (0.1 * s, z + 0.68 * s), (0.09 * s, z + 0.76 * s), (0.03 * s, z + 0.82 * s), (0.04 * s, z + 0.88 * s), (0.004, z + 1.25 * s)], "gold", x, y, 8, angle=20),
    ]
    for k in range(8):
        a = 2 * math.pi * k / 8
        p = lambda r, h, t: (x + r * math.cos(a + t), y + r * math.sin(a + t), h)
        parts.append(new_object("edge", [p(0.122 * s, z + 0.12, -0.08), p(0.122 * s, z + 0.12, 0.08), p(0.218 * s, z + 0.5 * s, 0.05), p(0.218 * s, z + 0.5 * s, -0.05)], [(0, 1, 2, 3)], "gold", smooth=False))
    return parts


def ijen_lamp():
    """One lantern on a black column with a gold foot and a gold sunburst."""
    parts = [rounded_box((0.62, 0.62, 0.16), (0, 0, 0.08), "dark", 0.02), spin([(0.29, 0.16), (0.3, 0.24), (0.22, 0.32), (0.25, 0.4), (0.19, 0.46), (0.17, 0.85), (0.21, 0.92), (0.17, 0.98), (0.145, 1.75), (0.2, 1.82), (0.2, 1.9), (0.13, 1.96)], "gold", sides=16),
             spin([(0.085, 1.95), (0.06, 3.75)], "iron", sides=12), spin([(0.09, 3.72), (0.12, 3.78), (0.07, 3.86), (0.05, 4.35)], "gold", sides=12)]
    verts, faces = [], []
    for k in range(15):
        a = -0.25 + (math.pi + 0.5) * k / 14
        c, s, w = math.cos(a), math.sin(a), 0.035
        for side in (-1, 1):
            at = len(verts)
            p = lambda d, q: (c * d - s * q, side * 0.012, 4.02 + s * d + c * q)
            verts += [p(0.1, -w * 0.6), p(0.1, w * 0.6), p(0.33, w), p(0.42, 0), p(0.33, -w)]
            faces.append(tuple(at + i for i in ((0, 4, 3, 2, 1) if side > 0 else (0, 1, 2, 3, 4))))
    disc = spin([(0.12, -0.03), (0.12, 0.03)], "gold", sides=14)
    disc.rotation_euler, disc.location = (math.pi / 2, 0, 0), (0, 0, 4.02)
    return parts + [new_object("rays", verts, faces, "gold", smooth=False), disc] + lantern(0, 0, 4.3, 1.15)


def globes():
    """The silver post with five white globes before the city hall."""
    parts = [spin([(0.2, 0), (0.2, 0.2), (0.1, 0.3), (0.07, 0.5), (0.05, 3.9)], "silver", sides=10), ball((0, 0, 4.12), (0.23, 0.23, 0.23), "headlight")]
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        c, s = math.cos(a), math.sin(a)
        parts += [rounded_box((0.72, 0.035, 0.05), (c * 0.38, s * 0.38, 3.1), "silver", 0.008, (0, 0, a), 1), rounded_box((0.4, 0.02, 0.16), (c * 0.28, s * 0.28, 3.0), "silver", 0.004, (0, 0.35, a), 1), spin([(0.05, 3.05), (0.06, 3.3)], "silver", c * 0.74, s * 0.74, 8), ball((c * 0.74, s * 0.74, 3.5), (0.22, 0.22, 0.22), "headlight")]
    return parts


def post():
    """A black bollard with gold rings."""
    return [spin([(0.1, 0), (0.1, 0.08), (0.06, 0.12), (0.055, 0.82), (0.075, 0.86), (0.05, 0.95), (0.01, 1.0)], "iron", sides=10), spin([(0.063, 0.6), (0.063, 0.68)], "gold", sides=10)]


def flag():
    parts = [spin([(0.4, 0), (0.4, 0.25), (0.3, 0.25), (0.3, 0.4)], "white", sides=16), spin([(0.06, 0.4), (0.035, 11)], "white", sides=8), ball((0, 0, 11.05), (0.08, 0.08, 0.08), "gold")]
    for half, m in ((0, "white"), (1, "flag-red")):
        verts, faces = [], []
        for i in range(9):
            x = 0.05 + i * 0.27
            y = 0.16 * math.sin(i * 0.95) * i / 8
            for h in (0, 0.72):
                verts.append((x, y, 9.3 + half * 0.72 + h - i * 0.045))
        for i in range(8):
            a = i * 2
            faces += [(a, a + 2, a + 3, a + 1)]
        o = new_object("cloth", verts, faces, m)
        back = new_object("cloth", [(x, y + 0.012, z) for x, y, z in verts], [f[::-1] for f in faces], m)
        parts += [o, back]
    return parts


def hut():
    """The guard's hut with two red roofs."""
    parts = [rounded_box((2.6, 2.6, 0.9), (0, 0, 0.45), "white", 0.02), rounded_box((2.3, 2.3, 1.4), (0, 0, 1.6), "dark", 0.01), rounded_box((2.7, 2.7, 0.15), (0, 0, 2.38), "white", 0.02)]
    for x in (-1.2, 1.2):
        for y in (-1.2, 1.2):
            parts.append(rounded_box((0.25, 0.25, 1.6), (x, y, 1.6), "white", 0.02))
    for half, top, z, h in ((2.1, 1.0, 2.42, 0.7), (1.25, 0.05, 3.25, 0.85)):
        v = [(sx * half, sy * half, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(sx * top, sy * top, z + h) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        parts.append(new_object("roof", v, [(k, (k + 1) % 4, (k + 1) % 4 + 4, k + 4) for k in range(4)] + [(3, 2, 1, 0), (4, 5, 6, 7)], "tile", smooth=False))
    return parts + [rounded_box((1.9, 1.9, 0.3), (0, 0, 3.15), "white", 0.01), ball((0, 0, 4.15), (0.1, 0.1, 0.16), "tile")]


def mast():
    """A lattice radio mast in red and white."""
    verts, faces, mats = [], [], []

    def rod(p, q, w, m):
        at = len(verts)
        verts.extend([(p[0] - w, p[1], p[2]), (p[0] + w, p[1], p[2]), (q[0] + w, q[1], q[2]), (q[0] - w, q[1], q[2]), (p[0], p[1] - w, p[2]), (p[0], p[1] + w, p[2]), (q[0], q[1] + w, q[2]), (q[0], q[1] - w, q[2])])
        for f in ((0, 1, 2, 3), (3, 2, 1, 0), (4, 5, 6, 7), (7, 6, 5, 4)):
            faces.append(tuple(at + i for i in f))
            mats.append(m)
    n, tall = 18, 42
    for k in range(n):
        m = "flag-red" if (k // 3) % 2 == 0 else "white"
        r0, r1, z0, z1 = 1.1 - 0.85 * k / n, 1.1 - 0.85 * (k + 1) / n, tall * k / n, tall * (k + 1) / n
        a = [(math.cos(i * 2.0944) * r0, math.sin(i * 2.0944) * r0, z0) for i in range(3)]
        b = [(math.cos(i * 2.0944) * r1, math.sin(i * 2.0944) * r1, z1) for i in range(3)]
        for i in range(3):
            rod(a[i], b[i], 0.05, m)
            rod(a[i], b[(i + 1) % 3], 0.025, m)
            rod(b[i], b[(i + 1) % 3], 0.025, m)
    return [new_object("mast", verts, faces, mats, smooth=False)]


def idjen():
    """Green letters on a red frame, before a heap of dark rock."""
    parts = [rounded_box((7.6, 0.7, 0.42), (0, 0, 0.21), "white", 0.03), rounded_box((8.6, 1.4, 0.22), (0, 0, 0.11), "stone", 0.03)]
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.extrude = "IDJEN BOULEVARD", 1.06, "CENTER", 0.07
    curve.resolution_u, curve.offset = 3, 0.028
    o = bpy.data.objects.new("text", curve)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler = (0, -0.05, 0.5), (math.pi / 2, 0, 0)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    k = 7.0 / o.dimensions.x
    for v in o.data.vertices:
        v.co.x *= k
        v.co.z = 0.5 + (v.co.z - 0.5) * 1.15
    o.data.materials.append(bpy.data.materials["leaf-green"])
    parts.append(o)
    for s in (-1, 1):
        parts += [rounded_box((0.16, 0.14, 1.35), (s * 3.75, 0, 0.75), "flag-red", 0.03), rounded_box((0.9, 0.12, 0.14), (s * 3.4, 0.12, 1.42), "flag-red", 0.03, (0, s * 0.35, 0))]
    parts.append(rounded_box((7.4, 0.06, 0.1), (0, 0.1, 0.52), "flag-red", 0.01))
    r = random.Random(8)
    for k in range(26):
        a, d = k * 2.4, 1.5 * math.sqrt(k / 26)
        q = r.uniform(0.35, 0.62)
        parts.append(ball((math.cos(a) * d, 2.4 + math.sin(a) * d * 0.7, 1.5 * (1 - k / 26) + 0.15), (q, q * 0.9, q * 0.75), "stone", (r.random(), r.random(), r.random())))
    return parts


THINGS = {"idjen": idjen,
    "cycad": lambda: cycad(20, 11), "cycad-low": lambda: cycad(11, 4), "agave": agave,
    "tub": tub, "tub-low": lambda: simple(tub, 0.35), "urn": urn, "urn-low": lambda: simple(urn, 0.2),
    "bowl": bowl, "rail": rail, "rail-low": rail_low, "fence": fence, "ijen-lamp": ijen_lamp, "globes": globes, "post": post, "flag": flag, "hut": hut, "mast": mast,
}
built = []
for name, make in THINGS.items():
    parts = [p for p in make() if len(p.data.polygons)]
    built.append(join(name, parts))
export(built, "assets/build/gardens/gardens.glb")
if "preview" in sys.argv:
    for name in ("paint",):
        bpy.data.materials[name].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.19, 0.03, 1)
    only = sys.argv[sys.argv.index("preview") + 1:]
    x = -0.7 * len(only)
    for o in built:
        if only and o.name not in only:
            o.location = (0, 0, -50)
            continue
        w = max(o.dimensions.x, 0.8)
        if o.name == "mast":
            o.location = (0, 30, 0)
            continue
        o.location = (x + w / 2, 0 if w < 3.5 else 1.5, 0)
        x += w + 0.35
    preview("assets/build/gardens/preview.png", (0, -0.95 * len(only or built), 1.7), (0, 0, 0.55), 30, (1600, 520))
