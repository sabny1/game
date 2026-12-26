"""Building blocks for rooms and furniture, shared by home.py and cafe.py.

Everything here is in the game's directions: x to the right as seen from the
street, y up, z towards the street. `plan` collects walls and boxes to walk around.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import ball, bpy, export, join, new_object, preview, rounded_box, scene, tube  # noqa: E402, F401

UP = 0.12  # floor of the rooms
TOP = 2.95

# name: colour, roughness, metalness, glow. The game replaces some with scanned surfaces.
PAINTS = {
    "wall-in": ((0.72, 0.69, 0.6), 0.9), "wall-out": ((0.74, 0.72, 0.66), 0.95), "wall-room": ((0.42, 0.55, 0.52), 0.9),
    "ceiling": ((0.8, 0.79, 0.75), 0.95), "tile": ((0.7, 0.66, 0.58), 0.25), "tile-wall": ((0.75, 0.77, 0.76), 0.2),
    "cement": ((0.3, 0.29, 0.27), 0.9), "teak": ((0.3, 0.13, 0.05), 0.4), "teak-dark": ((0.13, 0.055, 0.025), 0.35),
    "ply": ((0.5, 0.36, 0.21), 0.6), "sofa": ((0.13, 0.2, 0.17), 0.95), "cream": ((0.68, 0.62, 0.5), 0.95),
    "batik": ((0.3, 0.12, 0.06), 0.95), "curtain": ((0.55, 0.42, 0.27), 0.95), "rug": ((0.35, 0.07, 0.05), 1),
    "steel": ((0.5, 0.51, 0.52), 0.3, 1), "iron": ((0.035, 0.037, 0.04), 0.5, 0.5), "gate": ((0.05, 0.13, 0.1), 0.45, 0.3),
    "white": ((0.76, 0.76, 0.74), 0.35), "black": ((0.012, 0.012, 0.013), 0.3), "blue": ((0.03, 0.13, 0.36), 0.4),
    "red": ((0.45, 0.03, 0.025), 0.35), "yellow": ((0.62, 0.4, 0.05), 0.5), "gas": ((0.09, 0.36, 0.1), 0.45),
    "clear": ((0.55, 0.66, 0.66), 0.05), "water": ((0.3, 0.5, 0.62), 0.08), "pane": ((0.5, 0.6, 0.62), 0.04),
    "leafy": ((0.045, 0.13, 0.025), 0.55), "soil": ((0.05, 0.035, 0.025), 1), "clay": ((0.36, 0.13, 0.065), 0.85),
    "paper": ((0.7, 0.67, 0.58), 0.9), "rubber-black": ((0.018, 0.018, 0.018), 0.9), "brass": ((0.5, 0.33, 0.1), 0.35, 1),
    "bulb": ((1.0, 0.86, 0.62), 0.5, 0, 1), "biscuit": ((0.5, 0.29, 0.1), 0.8), "fruit": ((0.62, 0.22, 0.02), 0.5),
    "banana": ((0.68, 0.5, 0.06), 0.6), "grout": ((0.4, 0.38, 0.34), 0.95), "stone": ((0.09, 0.09, 0.095), 0.25),
    "roof": ((0.36, 0.13, 0.07), 0.85), "board": ((0.4, 0.24, 0.12), 0.6), "brick": ((0.36, 0.13, 0.075), 0.9),
    "polished": ((0.36, 0.35, 0.33), 0.25), "terrazzo": ((0.62, 0.6, 0.55), 0.25), "deck": ((0.26, 0.15, 0.08), 0.6),
    "paving": ((0.3, 0.29, 0.28), 0.95), "gravel": ((0.42, 0.4, 0.36), 1), "line": ((0.75, 0.74, 0.7), 0.7),
    "rattan": ((0.5, 0.31, 0.14), 0.7), "canvas": ((0.72, 0.66, 0.54), 0.9), "machine": ((0.62, 0.62, 0.62), 0.22, 1),
    "copper": ((0.6, 0.25, 0.12), 0.25, 1), "tin": ((0.42, 0.44, 0.45), 0.5, 0.6), "olive": ((0.11, 0.13, 0.07), 0.9),
    "sack": ((0.38, 0.27, 0.15), 1), "coffee": ((0.05, 0.022, 0.012), 0.5), "cake": ((0.5, 0.26, 0.09), 0.7),
    "gallery": ((0.2, 0.06, 0.045), 0.9), "gallery-dark": ((0.05, 0.045, 0.05), 0.9), "carving": ((0.2, 0.19, 0.175), 0.95), "bronze": ((0.24, 0.16, 0.07), 0.45, 0.8),
    "gold": ((0.72, 0.42, 0.08), 0.32, 0.9), "lacquer": ((0.68, 0.1, 0.018), 0.38), "gong": ((0.1, 0.1, 0.085), 0.5, 0.5), "facade": ((0.6, 0.6, 0.6), 0.85),
    "facade-lit": ((0.55, 0.6, 0.62), 0.85), "facade-sand": ((0.52, 0.42, 0.31), 0.9), "arch-lit": ((0.85, 0.34, 0.06), 0.5, 0, 1), "stall": ((0.05, 0.1, 0.42), 0.8),
    "stall-lit": ((0.6, 0.16, 0.5), 0.8), "cloth-red": ((0.5, 0.03, 0.03), 0.9), "cloth-gold": ((0.62, 0.4, 0.08), 0.8), "cloth-green": ((0.04, 0.22, 0.1), 0.9), "cloth-blue": ((0.03, 0.08, 0.3), 0.9),
    "face-green": ((0.06, 0.3, 0.13), 0.35), "face-white": ((0.75, 0.71, 0.62), 0.35), "face-yellow": ((0.7, 0.43, 0.04), 0.35), "face-red": ((0.52, 0.035, 0.02), 0.35), "face-brown": ((0.32, 0.15, 0.07), 0.4),
    "clad": ((0.3, 0.28, 0.25), 0.9), "charcoal": ((0.075, 0.075, 0.08), 0.8), "marble": ((0.78, 0.76, 0.73), 0.15), "pool": ((0.05, 0.32, 0.4), 0.3), "swim": ((0.05, 0.3, 0.36), 0.03),
    "lawn": ((0.07, 0.15, 0.03), 1), "linen": ((0.62, 0.6, 0.56), 0.95), "moss": ((0.13, 0.17, 0.12), 0.95), "pebble": ((0.35, 0.33, 0.3), 1),
    "teak-floor": ((0.2, 0.09, 0.04), 0.35), "skin": ((0.55, 0.32, 0.18), 0.6), "velvet": ((0.09, 0.012, 0.02), 1),
}
for name, (colour, rough, *rest) in PAINTS.items():
    metal, glow = (list(rest) + [0, 0])[:2]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = (*colour, 1)
        b.inputs["Emission Strength"].default_value = 3

parts = []
plan = {"walls": [], "boxes": []}


def solid(x0, z0, x1, z1):
    plan["boxes"].append([round(v, 2) for v in (min(x0, x1), min(z0, z1), max(x0, x1), max(z0, z1))])


def box(w, h, d, x, y, z, material, bevel=0.006, turn=0.0, tilt=0.0, segments=2):
    """`y` is the underside. `turn` goes about y, `tilt` leans it back about x."""
    parts.append(rounded_box((w, d, h), (x, -z, y + h / 2), material, bevel, (-tilt, 0, turn), segments))


def slab(x0, y0, z0, x1, y1, z1, material):
    """A plain block without rounded edges, for walls and floors."""
    v = [(x, -z, y) for y in (y0, y1) for x, z in ((x0, z1), (x1, z1), (x1, z0), (x0, z0))]
    f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    parts.append(new_object("slab", v, f, material, smooth=False))


def spin(profile, x, y, z, material, sides=20, stretch=1.0, turn=0.0):
    """A turned shape from (radius, height) points, listed from the bottom up."""
    verts, faces, n = [], [], len(profile)
    for i in range(sides):
        a = 2 * math.pi * i / sides
        for r, h in profile:
            u, v = r * math.cos(a) * stretch, r * math.sin(a)
            verts.append((x + u * math.cos(turn) - v * math.sin(turn), -z + u * math.sin(turn) + v * math.cos(turn), y + h))
    for i in range(sides):
        for j in range(n - 1):
            a, b = i * n + j, (i + 1) % sides * n + j
            faces.append((a, b, b + 1, a + 1))
    faces.append(tuple(i * n for i in range(sides))[::-1])
    faces.append(tuple(i * n + n - 1 for i in range(sides)))
    parts.append(new_object("spin", verts, faces, material, angle=42))


def pipe(points, radius, material, sides=8):
    parts.append(tube([(x, -z, y) for x, y, z in points], [radius] * len(points), material, sides=sides))


def blob(x, y, z, a, b, c, material, turn=(0, 0, 0)):
    parts.append(ball((x, -z, y), (a, c, b), material, turn))


def cloth(x0, x1, y0, y1, z, material, folds=9, deep=0.035, along="x", at=0.0):
    """A hanging curtain, gathered more at the top."""
    steps, verts, faces = folds * 6, [], []
    for i in range(steps + 1):
        t = i / steps
        for j in range(7):
            s = j / 6
            wave = math.sin(t * folds * 2 * math.pi + math.sin(t * 9) * 0.8) * deep * (0.55 + 0.45 * s)
            u, v = x0 + (x1 - x0) * t, z + wave
            px, pz = (u, v) if along == "x" else (v, u)
            verts.append((px, -pz, y1 + (y0 - y1) * s))
    for i in range(steps):
        for j in range(6):
            a = i * 7 + j
            faces.append((a, a + 1, a + 8, a + 7))
    parts.append(new_object("cloth", verts, faces, material, angle=80))


def wall(x0, z0, x1, z1, inside, outside, openings=(), thick=0.12, bottom=0.0, top=TOP):
    """A wall along x or z with holes (from, to, sill, head). `inside` is the paint on
    the side of larger x or z, `outside` on the other. Holes reaching the floor can be walked through."""
    lengthwise = abs(x1 - x0) > abs(z1 - z0)
    a0, a1 = (x0, x1) if lengthwise else (z0, z1)
    c = z0 if lengthwise else x0

    def piece(a, b, y0, y1):
        if b - a < 0.005 or y1 - y0 < 0.005:
            return
        for lo, hi, paint in ((c - thick / 2, c, outside), (c, c + thick / 2, inside)):
            slab(*((a, y0, lo, b, y1, hi) if lengthwise else (lo, y0, a, hi, y1, b)), paint)

    left = a0
    for a, b, sill, head in sorted(openings):
        piece(left, a, bottom, top)
        piece(a, b, bottom, sill)
        piece(a, b, head, top)
        left = b
    piece(left, a1, bottom, top)
    left = a0
    for a, b in sorted([o[:2] for o in openings if o[2] < 0.3]) + [(a1, a1)]:
        if a - left > 0.01:
            plan["walls"].append([round(v, 3) for v in ((left, c, a, c) if lengthwise else (c, left, c, a))])
        left = b


def frame(a, b, y0, y1, c, along="x", bars=0, rails=(), paint="teak", glass=True, wide=0.07):
    """Timber around an opening, with glass between the bars."""
    def bar(p, q, r, s):
        if along == "x":
            box(q - p, s - r, 0.16, (p + q) / 2, r, c, paint, 0.008)
        else:
            box(0.16, s - r, q - p, c, r, (p + q) / 2, paint, 0.008)

    bar(a, a + wide, y0, y1 - wide)
    bar(b - wide, b, y0, y1 - wide)
    bar(a, b, y1 - wide, y1)
    if y0 > 0.3:
        bar(a, b, y0, y0 + wide)
    for k in range(bars):
        m = a + (b - a) * (k + 1) / (bars + 1)
        bar(m - 0.025, m + 0.025, y0, y1)
    for h in rails:
        bar(a, b, h - 0.025, h + 0.025)
    if glass:
        slab(*((a, y0, c - 0.003, b, y1, c + 0.003) if along == "x" else (c - 0.003, y0, a, c + 0.003, y1, b)), "pane")


def door(x, z, turn, wide=0.9, high=2.05, paint="teak", UP=UP):
    """A panelled leaf hanging at (x, z). Turn 0 points it along +x. Nobody walks through it."""
    c, s = math.cos(turn), math.sin(turn)
    plan["walls"].append([round(v, 3) for v in (x, z, x + c * wide, z - s * wide)])
    at = lambda u, v: (x + c * u + s * v, z - s * u + c * v)  # noqa: E731
    def leaf(w, h, d, u, y, v, m, bevel=0.006):
        px, pz = at(u, v)
        box(w, h, d, px, y, pz, m, bevel, turn)
    leaf(wide, high, 0.04, wide / 2, UP + 0.01, 0, paint)
    for y0, h in ((0.18, 0.62), (0.98, 0.9)):
        for u in (wide * 0.29, wide * 0.71):
            for v in (-0.021, 0.021):
                leaf(wide * 0.32, h, 0.014, u, UP + y0, v, paint, 0.006)
    for v in (-0.045, 0.045):
        leaf(0.13, 0.02, 0.02, wide - 0.1, UP + 1.0, v, "brass", 0.008)
        leaf(0.045, 0.2, 0.012, wide - 0.06, UP + 0.9, v * 0.55, "brass", 0.004)


def plant(x, y, z, high, leaves, spread, pot="clay", size=0.13):
    spin([(0.13, 0), (0.17, 0.24), (0.185, 0.24), (0.185, 0.29), (0.165, 0.29), (0.16, 0.25)], x, y, z, pot, 22)
    spin([(0.16, 0.24), (0.158, 0.262)], x, y, z, "soil", 18)
    for k in range(leaves):
        a = k * 2.4 + random.random() * 0.5
        t = (k + 1) / leaves
        reach, rise = spread * (0.55 + 0.45 * random.random()) * (1.15 - t * 0.6), 0.3 + high * (0.35 + 0.65 * t)
        ex, ez = x + math.cos(a) * reach, z + math.sin(a) * reach
        pipe([(x, y + 0.24, z), (x + (ex - x) * 0.45, y + rise * 0.8, z + (ez - z) * 0.45), (ex, y + rise, ez)], 0.006, "leafy", 5)
        # A pointed leaf, folded along the middle and hanging at the tip.
        length, wide = size * random.uniform(1.5, 2.2), size * random.uniform(0.5, 0.75)
        verts, faces = [], []
        for i in range(8):
            s = i / 7
            half = wide * math.sin(math.pi * min(1, s * 0.93 + 0.07)) ** 0.75
            u, drop = s * length, -0.55 * s * s * length + 0.12 * s * length
            for side in (-1, 0, 1):
                px = ex + math.cos(a) * u - math.sin(a) * half * side
                pz = ez + math.sin(a) * u + math.cos(a) * half * side
                verts.append((px, -pz, y + rise + drop + abs(side) * half * 0.28))
        for i in range(7):
            for j in range(2):
                n = i * 3 + j
                faces.append((n, n + 1, n + 4, n + 3))
        parts.append(new_object("leaf", verts, faces, "leafy", angle=80))
