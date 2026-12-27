"""A small petrol station and a charging point as they stand along the roads of Malang, with
names and colours of our own.

    blender -b --factory-startup -P scripts/blender/station.py [-- preview]

All of it is our own work. The front looks to -Y, the ground is at z 0, and the kerb lies
8.5 m in front of the middle, 6 m at the charging point. The names of the materials say how src/game/Stations.tsx wears
them out: stains, rust, tiles and the marks on the floor are painted there. Whatever is in
"-floor" is the ground. src/game/stations.ts knows where the solid parts stand.
"""
import json
import math
import os
import random
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import export, join as joined, new_object, preview, rounded_box, tube  # noqa: E402

for name, colour, rough, metal in (
    ("concrete", (0.3, 0.29, 0.27), 0.92, 0), ("kerb", (0.36, 0.35, 0.32), 0.92, 0), ("dark", (0.004, 0.004, 0.004), 1, 0), ("wall", (0.56, 0.52, 0.44), 0.9, 0), ("tile", (0.52, 0.5, 0.45), 0.24, 0),
    ("teal", (0.01, 0.105, 0.098), 0.42, 0), ("amber-panel", (0.6, 0.2, 0.012), 0.42, 0), ("panel", (0.6, 0.59, 0.555), 0.45, 0), ("ceiling", (0.5, 0.495, 0.475), 0.6, 0), ("alu", (0.36, 0.365, 0.37), 0.42, 0.85),
    ("galvanised", (0.33, 0.335, 0.33), 0.55, 0.6), ("hose", (0.012, 0.012, 0.013), 0.5, 0), ("screen", (0.012, 0.016, 0.015), 0.1, 0), ("window", (0.035, 0.043, 0.045), 0.05, 0), ("mart-floor", (0.5, 0.49, 0.46), 0.2, 0), ("mart-wall", (0.62, 0.61, 0.58), 0.7, 0), ("mart-ceiling", (0.6, 0.6, 0.58), 0.85, 0), ("tube", (0.95, 0.97, 1.0), 0.3, 0), ("pane", (0.02, 0.026, 0.027), 0.04, 0), ("solar", (0.007, 0.012, 0.035), 0.08, 0.3),
    ("grid", (0.3, 0.32, 0.34), 0.4, 0.7), ("tank-red", (0.38, 0.016, 0.011), 0.36, 0), ("yellow", (0.52, 0.31, 0.012), 0.6, 0), ("black", (0.018, 0.018, 0.019), 0.6, 0), ("graphite", (0.032, 0.034, 0.036), 0.5, 0.3), ("roof-core", (0.032, 0.034, 0.036), 0.5, 0),
    ("clay", (0.3, 0.115, 0.055), 0.9, 0), ("earth", (0.045, 0.03, 0.02), 1, 0), ("blue-plastic", (0.015, 0.09, 0.32), 0.4, 0), ("red-plastic", (0.42, 0.02, 0.018), 0.4, 0), ("green-plastic", (0.02, 0.2, 0.07), 0.4, 0),
    ("oil-amber", (0.42, 0.19, 0.02), 0.3, 0), ("oil-white", (0.55, 0.54, 0.5), 0.35, 0), ("timber", (0.17, 0.085, 0.04), 0.7, 0), ("tyre", (0.02, 0.02, 0.02), 0.92, 0),
):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
rng = random.Random(7)
near = lambda size: (rng.random() - 0.5) * 2 * size
G = 0.17  # The top of the slab.
BACK = 11  # How far the petrol station reaches behind its middle.


def join(name, parts):
    """In one piece, with every flat side shaded flat although its edges are round."""
    o = joined(name, parts)
    flat = o.modifiers.new("flat", "WEIGHTED_NORMAL")
    flat.weight = 100
    bpy.ops.object.modifier_apply(modifier="flat")
    return o


def box(x0, x1, y0, y1, z0, z1, material, bevel=0.008, turn=0.0):
    size = (x1 - x0, y1 - y0, z1 - z0)
    return rounded_box(size, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), material, bevel, (0, 0, turn), 1 if min(size) < 0.05 else 2)


def pipe(points, r, material, sides=8):
    return tube(points, [r] * len(points), material, sides=sides, cap=True)


def rod(a, b, r, material, sides=8):
    return pipe([a, tuple((p + q) / 2 for p, q in zip(a, b)), b], r, material, sides)


def drum(x, y, z, r, h, material, sides=18):
    profile = [(r * 0.97, 0), (r, 0.01), (r, h * 0.33), (r * 1.03, h * 0.35), (r, h * 0.37), (r, h * 0.66), (r * 1.03, h * 0.68), (r, h * 0.7), (r, h - 0.012), (r * 0.97, h)]
    v = [(x + p * math.cos(2 * math.pi * k / sides), y + p * math.sin(2 * math.pi * k / sides), z + q) for p, q in profile for k in range(sides)]
    f = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(len(profile) - 1) for k in range(sides)]
    f += [tuple(range(sides))[::-1], tuple((len(profile) - 1) * sides + k for k in range(sides))]
    return new_object("drum", v, f, material, angle=40)


def hoop(x, y, wide=0.62, high=0.62, along="x"):
    """A bent pipe before whatever must not be hit."""
    at = (lambda u, z: (x + u, y, z)) if along == "x" else (lambda u, z: (x, y + u, z))
    w, h = wide / 2, G + 0.12 + high
    parts = [pipe([at(-w, G), at(-w, h - 0.14), at(-w + 0.05, h - 0.03), at(-w + 0.15, h), at(w - 0.15, h), at(w - 0.05, h - 0.03), at(w, h - 0.14), at(w, G)], 0.032, "yellow", 10)]
    for u in (-w, w):
        px, py, _ = at(u, 0)
        parts.append(box(px - 0.07, px + 0.07, py - 0.07, py + 0.07, G, G + 0.13, "galvanised", 0.004))
    return parts


def roof(x0, x1, y0, y1, z, high):
    """Steel under aluminium panels: seams, a gutter on top, strips for a ceiling, lamps let into it."""
    parts = [box(x0 + 0.05, x1 - 0.05, y0 + 0.05, y1 - 0.05, z + 0.02, z + high - 0.05, "roof-core", 0.004)]
    # The band in panels with a gap between them, not one plank.
    def skirt(a0, a1, place):
        n = max(3, round((a1 - a0) / 1.22))
        for k in range(n):
            p, q = a0 + (a1 - a0) * k / n + 0.006, a0 + (a1 - a0) * (k + 1) / n - 0.006
            parts.append(place(p, q, z - 0.02, z + high * 0.2, "panel"))
            parts.append(place(p, q, z + high * 0.21, z + high * 0.83, "teal"))
            parts.append(place(p, q, z + high * 0.85, z + high, "panel"))
        parts.append(place(a0, a1, z + high * 0.195, z + high * 0.255, "amber-panel", 0.012))
    d = 0.05
    skirt(x0, x1, lambda p, q, a, b, m, out=0.0: box(p, q, y0 - out, y0 + d, a, b, m, 0.005))
    skirt(x0, x1, lambda p, q, a, b, m, out=0.0: box(p, q, y1 - d, y1 + out, a, b, m, 0.005))
    skirt(y0, y1, lambda p, q, a, b, m, out=0.0: box(x0 - out, x0 + d, p, q, a, b, m, 0.005))
    skirt(y0, y1, lambda p, q, a, b, m, out=0.0: box(x1 - d, x1 + out, p, q, a, b, m, 0.005))
    n = round((y1 - y0 - 0.2) / 0.2)
    for k in range(n):
        y = y0 + 0.1 + (y1 - y0 - 0.2) * (k + 0.5) / n
        parts.append(box(x0 + 0.06, x1 - 0.06, y - 0.088, y + 0.088, z - 0.004 - 0.003 * rng.random(), z + 0.02, "ceiling", 0.003))
    return parts


def lamp(x, y, z):
    return [box(x - 0.3, x + 0.3, y - 0.3, y + 0.3, z - 0.03, z, "alu", 0.008), box(x - 0.25, x + 0.25, y - 0.25, y + 0.25, z - 0.036, z - 0.02, "headlight", 0.004)]


def chair(x, y, colour, turn):
    """The stacking chair of every guard in Java."""
    parts = [box(-0.22, 0.22, -0.21, 0.21, 0.42, 0.45, colour, 0.012)]
    for a, b in ((-0.2, -0.19), (0.2, -0.19), (-0.2, 0.19), (0.2, 0.19)):
        parts.append(rod((a * 1.12, b * 1.12, 0), (a, b, 0.43), 0.017, colour, 6))
    for k in range(5):
        u = -0.18 + k * 0.09
        parts.append(rod((u, 0.2, 0.44), (u * 1.05, 0.28, 0.84), 0.016, colour, 6))
    parts.append(box(-0.23, 0.23, 0.265, 0.3, 0.8, 0.88, colour, 0.014))
    o = join("chair", parts)
    o.location, o.rotation_euler = (x, y, G), (0, 0, turn)
    return o


def floor(name, w, d, back):
    """One plain surface: joints, cracks, oil and paint come with the shader. It slopes down to the road over the pavement."""
    f = -(d - 1.7)
    v = [(-w, f, G), (w, f, G), (w, back, G), (-w, back, G), (-w - 0.3, -d - 0.12, 0.006), (w + 0.3, -d - 0.12, 0.006), (-w, f, 0), (w, f, 0), (w, back, 0), (-w, back, 0)]
    return join(name, [new_object("floor", v, [(0, 1, 2, 3), (4, 5, 1, 0), (6, 4, 0), (5, 7, 1), (7, 8, 2, 1), (8, 9, 3, 2), (9, 6, 0, 3)], "concrete", smooth=False)])


def walls(w, d, front):
    """Plastered brick round three sides, with pillars and a coping that has caught the rain."""
    parts = []
    for x0, x1, y0, y1 in ((-w, w, d - 0.16, d), (-w, -w + 0.15, -front, d), (w - 0.15, w, -front, d)):
        long_x = x1 - x0 > y1 - y0
        parts += [box(x0, x1, y0, y1, 0, 2.25, "wall", 0.01), box(x0 - 0.03, x1 + 0.03, y0 - 0.03, y1 + 0.03, 2.25, 2.33, "kerb", 0.012)]
        n = round((x1 - x0 if long_x else y1 - y0) / 3)
        for k in range(n + 1):
            u = k / n
            x, y = (x0 + 0.14 + (x1 - x0 - 0.28) * u, (y0 + y1) / 2) if long_x else ((x0 + x1) / 2, y0 + 0.14 + (y1 - y0 - 0.28) * u)
            parts += [box(x - 0.14, x + 0.14, y - 0.14, y + 0.14, 0, 2.38, "wall", 0.01), box(x - 0.17, x + 0.17, y - 0.17, y + 0.17, 2.38, 2.44, "kerb", 0.012)]
    return parts


def post(x, y, top):
    """A steel column boxed in with panels, tiled up to the hip."""
    h = 0.22
    parts = [box(x - h, x + h, y - h, y + h, G, top, "panel", 0.02), box(x - h - 0.012, x + h + 0.012, y - h - 0.012, y + h + 0.012, G + 0.13, 1.42, "tile", 0.008), box(x - h - 0.018, x + h + 0.018, y - h - 0.018, y + h + 0.018, 1.42, 1.45, "alu", 0.004), box(x - h - 0.06, x + h + 0.06, y - h - 0.06, y + h + 0.06, top - 0.05, top, "alu", 0.008)]
    for z in (2.65, 3.9):
        parts.append(box(x - h - 0.003, x + h + 0.003, y - h - 0.003, y + h + 0.003, z, z + 0.008, "dark", 0.001))
    parts += [rod((x + 0.1, y + h + 0.05, G + 0.1), (x + 0.1, y + h + 0.05, top), 0.04, "oil-white", 10), rod((x - 0.12, y + h + 0.02, G + 0.1), (x - 0.12, y + h + 0.02, top), 0.012, "alu", 6), box(x - 0.2, x - 0.04, y + h, y + h + 0.09, 1.55, 1.8, "oil-white", 0.01)]
    for z in (0.9, 2.1, 3.3, 4.5):
        parts.append(box(x + 0.052, x + 0.148, y + h, y + h + 0.1, z, z + 0.03, "alu", 0.003))
    return parts


holders = {"petrol": [], "battery": []}
# What cannot be walked through, in the game's own directions. Over a "low" thing the camera can look.
solids = {"petrol": [], "battery": []}
shelves, doors = [], []


def solid(kind, x0, x1, y0, y1, low=False):
    solids[kind].append([round(c, 2) for c in (x0, -y1, x1, -y0)] + [1 if low else 0])


def shelf(x0, y0, x1, y1, z, high, deep, face, zone):
    """Goods stand on this line from one end to the other, `deep` metres back from it. `face` is the angle they look at in the game."""
    shelves.append({"from": [round(x0, 3), round(z, 3), round(-y0, 3)], "to": [round(x1, 3), round(z, 3), round(-y1, 3)], "high": high, "deep": deep, "face": round(face, 4), "zone": zone})


def hang(kind, x, y, z, side, mast, colour):
    """Where a nozzle or plug rests and where its hose begins, in the game's own directions. `side` is which way is out."""
    r = lambda v: [round(c, 3) for c in (v[0], v[2], -v[1])]
    holders[kind].append({"at": r((x, y, z)), "side": side, "from": r(mast), "colour": colour})


def pump(x, y):
    """A dispenser for two lanes: base, doors with a gap, a head on two posts, and boots at both ends for the nozzles.
    1.1 m wide, 0.56 deep and 2.35 high, as they are in life."""
    g = G + 0.15
    parts = [box(x - 0.55, x + 0.55, y - 0.28, y + 0.28, g, g + 0.08, "graphite", 0.006), box(x - 0.51, x + 0.51, y - 0.25, y + 0.25, g + 0.08, g + 1.08, "panel", 0.02)]
    for side in (-1, 1):
        f = y + side * 0.25
        face = lambda x0, x1, z0, z1, m, out=0.012, b=0.004: box(x0, x1, min(f, f + side * out), max(f, f + side * out), z0, z1, m, b)
        parts += [face(x - 0.49, x - 0.005, g + 0.11, g + 0.76, "teal"), face(x + 0.005, x + 0.49, g + 0.11, g + 0.76, "teal"), face(x - 0.49, x + 0.49, g + 0.78, g + 0.82, "amber-panel"), face(x - 0.49, x + 0.49, g + 0.84, g + 1.05, "panel")]
        for k in range(9):
            parts.append(face(x + 0.08, x + 0.42, g + 0.17 + k * 0.023, g + 0.178 + k * 0.023, "dark", 0.0135, 0.0005))
        parts += [face(x - 0.07, x - 0.03, g + 0.42, g + 0.49, "alu", 0.022), face(x + 0.03, x + 0.07, g + 0.42, g + 0.49, "alu", 0.022)]
        for k in range(8):
            parts.append(face(x + 0.41 + (k % 2) * 0.036, x + 0.436 + (k % 2) * 0.036, g + 1.5 + (k // 2) * 0.038, g + 1.528 + (k // 2) * 0.038, "oil-white", 0.0, 0.002) if False else box(x + 0.4 + (k % 2) * 0.036, x + 0.426 + (k % 2) * 0.036, min(y + side * 0.24, y + side * 0.256), max(y + side * 0.24, y + side * 0.256), g + 1.5 + (k // 2) * 0.038, g + 1.528 + (k // 2) * 0.038, "oil-white", 0.002))
    parts += [box(x - 0.49, x - 0.38, y - 0.14, y + 0.14, g + 1.08, g + 1.36, "graphite", 0.008), box(x + 0.38, x + 0.49, y - 0.14, y + 0.14, g + 1.08, g + 1.36, "graphite", 0.008), box(x - 0.55, x + 0.55, y - 0.235, y + 0.235, g + 1.34, g + 2.06, "panel", 0.05),
              box(x - 0.5, x + 0.5, y - 0.246, y + 0.246, g + 1.4, g + 1.86, "graphite", 0.012), box(x - 0.45, x + 0.37, y - 0.251, y + 0.251, g + 1.45, g + 1.81, "screen", 0.004), box(x - 0.52, x + 0.52, y - 0.22, y + 0.22, g + 2.06, g + 2.2, "teal", 0.03)]
    for side in (-1, 1):
        s = x + side * 0.51
        span = lambda a, b: (min(s + side * a, s + side * b), max(s + side * a, s + side * b))
        for j, colour in ((-0.12, "green"), (0.12, "red")):
            yy = y + j
            # A boot open at the top: the spout goes down into it, a lip holds the guard.
            parts += [box(*span(-0.01, 0.085), yy - 0.062, yy - 0.05, g + 0.5, g + 0.88, "graphite", 0.003), box(*span(-0.01, 0.085), yy + 0.05, yy + 0.062, g + 0.5, g + 0.88, "graphite", 0.003), box(*span(0.075, 0.087), yy - 0.062, yy + 0.062, g + 0.5, g + 0.8, "graphite", 0.003), box(*span(-0.01, 0.085), yy - 0.062, yy + 0.062, g + 0.48, g + 0.5, "graphite", 0.002), box(*span(-0.005, 0.012), yy - 0.075, yy + 0.075, g + 0.46, g + 1.2, "black", 0.004)]
            hang("petrol", s + side * 0.047, yy, g + 0.98, side, (s + side * 0.07, yy, g + 2.12), colour)
        parts += [box(*span(-0.06, 0.09), y - 0.17, y + 0.17, g + 2.09, g + 2.15, "alu", 0.006)]
    return parts


def nozzle():
    """An automatic nozzle, 0.4 m from hose to tip. The hand closes round the origin; it points along +Y. Its cover takes the colour of the fuel."""
    parts = [tube([(0, -0.1, 0), (0, -0.05, 0.002), (0, 0.02, 0.004), (0, 0.06, 0.004)], [0.0165, 0.018, 0.02, 0.026], "alu", sides=14), tube([(0, 0.04, 0.006), (0, 0.075, 0.008), (0, 0.115, 0.004), (0, 0.13, 0.0)], [0.026, 0.034, 0.03, 0.02], "alu", sides=16),
             tube([(0, 0.035, 0.006), (0, 0.045, 0.007), (0, 0.075, 0.009), (0, 0.105, 0.007), (0, 0.112, 0.005)], [0.0285, 0.034, 0.0385, 0.0365, 0.031], "paint", sides=18),
             tube([(0, 0.125, 0.0), (0, 0.16, -0.004), (0, 0.205, -0.028), (0, 0.25, -0.066), (0, 0.285, -0.1)], [0.0135, 0.012, 0.011, 0.0105, 0.0105], "alu", sides=12), tube([(0, 0.13, -0.001), (0, 0.145, -0.002), (0, 0.16, -0.005)], [0.019, 0.021, 0.017], "black", sides=12),
             # The guard and the lever inside it.
             pipe([(0, -0.092, -0.012), (0, -0.088, -0.05), (0, -0.06, -0.066), (0, 0.02, -0.068), (0, 0.062, -0.055), (0, 0.082, -0.022)], 0.0065, "alu", 8), pipe([(0, -0.07, -0.036), (0, -0.02, -0.04), (0, 0.04, -0.03), (0, 0.062, -0.016)], 0.0055, "steel", 8),
             # A swivel, and the sleeve over the end of the hose.
             ]
    parts += [tube([(0, -0.098, 0), (0, -0.112, -0.001), (0, -0.126, -0.004)], [0.021, 0.023, 0.019], "steel", sides=12), tube([(0, -0.124, -0.004), (0, -0.145, -0.008), (0, -0.17, -0.014)], [0.0185, 0.0175, 0.016], "black", sides=12)]
    return parts


def plug():
    """A plug for fast charging: seven holes above, two below. The hand closes round the origin; it points along +Y."""
    parts = [tube([(0, -0.1, -0.012), (0, -0.04, -0.002), (0, 0.03, 0.0), (0, 0.07, -0.004)], [0.021, 0.023, 0.024, 0.034], "black", sides=14), tube([(0, 0.05, -0.006), (0, 0.09, -0.012), (0, 0.13, -0.016), (0, 0.165, -0.016)], [0.034, 0.047, 0.046, 0.04], "graphite", sides=18, squash=[1.1, 1.25, 1.35, 1.35]),
             tube([(0, 0.16, 0.012), (0, 0.18, 0.012), (0, 0.205, 0.012)], [0.029, 0.0285, 0.0275], "black", sides=20), box(-0.026, 0.026, 0.16, 0.203, -0.058, -0.028, "black", 0.012), box(-0.012, 0.012, 0.0, 0.05, 0.022, 0.031, "paint", 0.003),
             tube([(0, -0.098, -0.012), (0, -0.125, -0.02), (0, -0.17, -0.036)], [0.024, 0.0225, 0.019], "black", sides=12)]
    for k in range(7):
        a = k * 2 * math.pi / 6
        x, z, r = (0, 0.012, 0.005) if k == 6 else (0.017 * math.cos(a), 0.012 + 0.017 * math.sin(a), 0.0042)
        parts.append(rod((x, 0.2, z), (x, 0.2065, z), r, "dark", 8))
    for x in (-0.013, 0.013):
        parts.append(rod((x, 0.198, -0.043), (x, 0.2045, -0.043), 0.007, "dark", 10))
    return parts


def totem(x, y, wide, high, foot):
    """Stands across the pavement, so that whoever drives past can read both sides."""
    w = wide / 2
    return [box(x - 0.3, x + 0.3, y - w - 0.08, y + w + 0.08, 0, G + foot, "tile", 0.015), box(x - 0.1, x + 0.1, y - w, y + w, G + foot, high, "graphite", 0.02), box(x - 0.13, x + 0.13, y - w - 0.05, y - w, G + foot, high + 0.05, "alu", 0.008), box(x - 0.13, x + 0.13, y + w, y + w + 0.05, G + foot, high + 0.05, "alu", 0.008), box(x - 0.13, x + 0.13, y - w - 0.05, y + w + 0.05, high, high + 0.06, "alu", 0.008)]


def bed(x0, x1, y0, y1, high=0.3):
    """A raised bed with a painted kerb."""
    return [box(x0, x1, y0, y1, 0, G + high, "kerb", 0.02), box(x0 + 0.12, x1 - 0.12, y0 + 0.12, y1 - 0.12, G + high - 0.05, G + high + 0.012, "earth", 0.004)]


def door(x, y, wide, colour, high=2.1):
    return [box(x - wide / 2 - 0.05, x + wide / 2 + 0.05, y - 0.03, y + 0.05, G, G + high + 0.05, "alu", 0.004), box(x - wide / 2, x + wide / 2, y - 0.045, y, G + 0.02, G + high, colour, 0.006), box(x + wide / 2 - 0.12, x + wide / 2 - 0.05, y - 0.09, y - 0.04, G + 0.98, G + 1.02, "alu", 0.004), box(x - wide / 2 + 0.1, x + wide / 2 - 0.1, y - 0.05, y - 0.04, G + 0.15, G + 0.42, "alu", 0.002)]


def gondola(x, y0, y1):
    """A free standing shelf, goods on both sides."""
    parts = [box(x - 0.45, x + 0.45, y0, y1, G, G + 0.17, "graphite", 0.006), box(x - 0.02, x + 0.02, y0, y1, G + 0.17, 1.72, "oil-white", 0.003)]
    for z in LEVELS:
        parts.append(box(x - 0.43, x + 0.43, y0 + 0.02, y1 - 0.02, z - 0.022, z, "oil-white", 0.002))
        for side in (-1, 1):
            parts.append(box(*sorted((x + side * 0.43, x + side * 0.445)), y0 + 0.02, y1 - 0.02, z - 0.034, z + 0.012, "amber-panel", 0.002))
            shelf(x + side * 0.38, y0 + 0.08, x + side * 0.38, y1 - 0.08, z, 0.34, 0.3, side * math.pi / 2, "snack")
    for y in (y0, y1 - 0.03):
        parts.append(box(x - 0.45, x + 0.45, y, y + 0.03, G + 0.1, 1.78, "teal", 0.006))
    parts.append(box(x - 0.1, x + 0.1, y0, y1, 1.72, 1.78, "teal", 0.006))
    solid("petrol", x - 0.45, x + 0.45, y0, y1, True)
    return parts


LEVELS = (0.42, 0.79, 1.13, 1.46)


def mart():
    """A small shop to walk into, with cold drinks along its back wall, and beside it the rooms of the staff."""
    x0, xm, x1, y0, y1, top, under = -9.4, 3.6, 8.6, 4.6, 10.8, 3.6, 3.12
    f, g = y0, G + 0.012
    parts = [box(x0, x1, y1 - 0.12, y1, G, top, "wall", 0.004), box(x0, x0 + 0.14, y0, y1, G, top, "wall", 0.006), box(x1 - 0.14, x1, y0, y1, G, top, "wall", 0.006), box(xm - 0.12, xm, y0, y1, G, top, "wall", 0.004),
             box(x0 + 0.1, xm - 0.1, y0 - 0.02, y1 - 0.1, G - 0.04, g, "mart-floor", 0.001), box(x0, x1, y0, y0 + 0.14, 2.62, top, "wall", 0.006), box(xm - 0.12, x1, y0, y0 + 0.14, G, 2.62, "wall", 0.006), box(xm - 0.1, x1, y0 - 0.012, y0, G, 1.25, "tile", 0.004),
             box(x0 + 0.14, xm - 0.12, y0 + 0.14, y1 - 0.12, under, under + 0.04, "mart-ceiling", 0.002), box(0.5, xm - 0.12, y0, y0 + 0.14, G, 2.62, "wall", 0.006), box(0.5, xm - 0.1, y0 - 0.012, y0, G, 0.62, "tile", 0.004), box(x0 + 0.14, x0 + 0.146, y0 + 0.14, y1 - 0.12, g, under, "mart-wall", 0.001), box(xm - 0.126, xm - 0.12, y0 + 0.14, y1 - 0.12, g, under, "mart-wall", 0.001), box(x0 + 0.14, xm - 0.12, y1 - 0.126, y1 - 0.12, g, under, "mart-wall", 0.001),
             box(0.5, xm - 0.12, y0 + 0.14, y0 + 0.146, g, under, "mart-wall", 0.001), box(x0 + 0.14, 0.5, y0 + 0.14, y0 + 0.146, 2.62, under, "mart-wall", 0.001)]
    # The roof stands out over the step, with a band round it for the name.
    parts += [box(x0 - 0.3, x1 + 0.3, y0 - 1.05, y1 + 0.05, top, top + 0.12, "kerb", 0.01), box(x0 - 0.25, x1 + 0.25, y0 - 0.95, y0, top - 0.02, top, "ceiling", 0.003)]
    n = 15
    for k in range(n):
        a, b = x0 - 0.35 + (x1 - x0 + 0.7) * k / n + 0.006, x0 - 0.35 + (x1 - x0 + 0.7) * (k + 1) / n - 0.006
        parts += [box(a, b, y0 - 1.12, y0 - 1.05, top - 0.12, top + 0.6, "teal", 0.005), box(a, b, y0 - 1.125, y0 - 1.05, top + 0.62, top + 0.7, "panel", 0.004)]
    parts.append(box(x0 - 0.36, x1 + 0.36, y0 - 1.13, y0 - 1.1, top - 0.05, top, "amber-panel", 0.002))
    for x in (x0 - 0.35, x1 + 0.28):
        parts += [box(x, x + 0.07, y0 - 1.05, y1 + 0.05, top - 0.12, top + 0.6, "teal", 0.005), box(x, x + 0.07, y0 - 1.05, y1 + 0.05, top + 0.62, top + 0.7, "panel", 0.004)]
    for x in (-7.6, -4.4, -1.2, 2.0, 5.2, 7.6):
        parts.append(box(x - 0.09, x + 0.09, y0 - 0.6, y0 - 0.42, top - 0.035, top - 0.015, "headlight", 0.004))
    # The shop front: a low sill, frames and glass, and two leaves that have slid aside.
    for a, b in ((x0 + 0.1, -3.75), (-2.05, 0.5)):
        parts += [box(a, b, f + 0.02, f + 0.14, G, 0.4, "tile", 0.006), box(a, b, f + 0.03, f + 0.11, 0.4, 0.46, "alu", 0.004)]
    parts += [box(x0 + 0.1, 0.5, f + 0.03, f + 0.11, 2.56, 2.62, "alu", 0.004), box(-3.85, -1.95, f - 0.06, f + 0.03, 2.4, 2.6, "alu", 0.01), box(-3.75, -2.05, f - 0.03, f + 0.14, G, g + 0.004, "alu", 0.002)]
    for x in (x0 + 0.14, -7.5, -5.62, -3.75, -2.05, -0.77, 0.47):
        parts.append(box(x - 0.03, x + 0.03, f + 0.03, f + 0.11, 0.2, 2.6, "alu", 0.004))
    for a, b in ((x0 + 0.17, -7.53), (-7.47, -5.65), (-5.59, -3.78), (-2.02, -0.8), (-0.74, 0.44)):
        parts.append(box(a, b, f + 0.066, f + 0.074, 0.46, 2.56, "pane", 0.0005))
    for a in (-4.62, -2.02):
        parts += [box(a, a + 0.84, f - 0.035, f - 0.005, G + 0.02, G + 0.1, "alu", 0.003), box(a, a + 0.84, f - 0.035, f - 0.005, 2.3, 2.38, "alu", 0.003), box(a, a + 0.05, f - 0.035, f - 0.005, G + 0.02, 2.38, "alu", 0.003), box(a + 0.79, a + 0.84, f - 0.035, f - 0.005, G + 0.02, 2.38, "alu", 0.003), box(a + 0.05, a + 0.79, f - 0.024, f - 0.017, G + 0.1, 2.3, "pane", 0.0005), box(a + 0.05, a + 0.79, f - 0.028, f - 0.014, 1.16, 1.28, "amber-panel", 0.0005)]
    parts.append(box(-3.6, -2.2, f - 0.95, f - 0.12, G, G + 0.014, "tyre", 0.004))
    # Light panels in the ceiling, a cold air unit, a camera.
    for x in (-7.6, -4.6, -1.6, 1.6):
        for y in (6.3, 9.0):
            parts += [box(x - 0.62, x + 0.62, y - 0.17, y + 0.17, under - 0.02, under, "alu", 0.003), box(x - 0.59, x + 0.59, y - 0.14, y + 0.14, under - 0.026, under - 0.01, "tube", 0.002)]
    parts += [box(-0.3, 0.8, y0 + 0.15, y0 + 0.37, 2.72, 3.02, "oil-white", 0.04), box(-0.24, 0.74, y0 + 0.365, y0 + 0.38, 2.74, 2.8, "graphite", 0.004), box(3.3, 3.46, 10.45, 10.6, 2.9, 3.0, "oil-white", 0.02)]
    # Ten cold cabinets side by side. Their doors are pieces of their own, for they open.
    fx0, fx1, fy = -9.2, -1.2, 9.98
    parts += [box(fx0 - 0.04, fx1 + 0.04, fy + 0.02, y1 - 0.13, g, g + 0.2, "graphite", 0.006), box(fx0 - 0.04, fx1 + 0.04, y1 - 0.2, y1 - 0.13, g + 0.2, 2.42, "mart-wall", 0.004), box(fx0 - 0.04, fx1 + 0.04, fy + 0.02, y1 - 0.13, 2.08, 2.42, "teal", 0.01), box(fx0 - 0.04, fx1 + 0.04, fy + 0.012, fy + 0.022, 2.12, 2.17, "amber-panel", 0.002)]
    for k in range(11):
        x = fx0 + 0.8 * k
        parts.append(box(x - 0.02, x + 0.02, fy + 0.04, y1 - 0.18, g + 0.2, 2.08, "mart-wall", 0.003))
        if k < 10:
            parts += [box(x + 0.03, x + 0.05, fy + 0.06, fy + 0.09, 0.45, 2.04, "tube", 0.004)]
            doors.append([round(x + 0.02, 3), round(-fy, 3)])
    for k in range(18):
        parts.append(box(fx0 + 0.1, fx1 - 0.1, fy + 0.012, fy + 0.021, g + 0.03 + k * 0.009, g + 0.034 + k * 0.009, "dark", 0.0005))
    for z in (0.42, 0.76, 1.1, 1.44, 1.75):
        parts += [box(fx0, fx1, fy + 0.1, y1 - 0.2, z - 0.014, z, "alu", 0.002), box(fx0, fx1, fy + 0.092, fy + 0.1, z - 0.024, z + 0.022, "oil-white", 0.002)]
        for k in range(10):
            shelf(fx0 + 0.8 * k + 0.07, fy + 0.15, fx0 + 0.8 * k + 0.73, fy + 0.15, z, 0.3, 0.42, 0, "drink")
    solid("petrol", x0, xm, fy, y1)
    # Bread and noodles along the left wall, three free standing shelves, a wall of the rest.
    parts += [box(-9.25, -8.82, 5.3, 9.5, g, G + 0.17, "graphite", 0.006)]
    for z in (*LEVELS, 1.8):
        parts += [box(-9.24, -8.84, 5.32, 9.48, z - 0.022, z, "timber", 0.002), box(-8.845, -8.83, 5.32, 9.48, z - 0.034, z + 0.012, "amber-panel", 0.002)]
        shelf(-8.89, 5.4, -8.89, 9.4, z, 0.31, 0.28, math.pi / 2, "meal")
    for y in (5.3, 7.38, 9.47):
        parts.append(box(-9.25, -8.83, y, y + 0.03, g, 2.15, "timber", 0.004))
    solid("petrol", -9.4, -8.82, 5.3, 9.5, True)
    parts += gondola(-6.95, 6.0, 8.6) + gondola(-4.75, 6.0, 8.6) + gondola(-1.45, 7.5, 8.95)
    parts.append(box(-0.75, 3.45, 10.28, 10.66, g, G + 0.17, "graphite", 0.006))
    for z in (*LEVELS, 1.8):
        parts += [box(-0.75, 3.45, 10.3, 10.66, z - 0.022, z, "oil-white", 0.002), box(-0.75, 3.45, 10.29, 10.3, z - 0.034, z + 0.012, "amber-panel", 0.002)]
        shelf(-0.65, 10.35, 3.4, 10.35, z, 0.31, 0.26, 0, "snack")
    solid("petrol", -0.8, xm, 10.28, y1, True)
    # A chest full of ice cream against the right wall.
    parts += [box(2.72, 3.45, 7.7, 9.4, g + 0.05, 0.92, "oil-white", 0.03), box(2.7, 3.47, 7.68, 9.42, 0.92, 0.97, "teal", 0.012), box(2.8, 3.37, 7.8, 9.3, 0.96, 0.974, "window", 0.002), box(2.66, 2.72, 8.4, 8.7, 0.8, 0.84, "graphite", 0.008)]
    solid("petrol", 2.68, xm, 7.65, 9.45, True)
    # The till: a counter round a corner, a screen, a drawer, things to be tempted by.
    parts += [box(-0.4, 3.46, 6.1, 6.7, g, 1.02, "panel", 0.01), box(-0.4, -0.05, 4.76, 6.1, g, 1.02, "panel", 0.01), box(-0.46, 3.46, 6.05, 6.76, 1.02, 1.06, "timber", 0.008), box(-0.46, 0.0, 4.76, 6.05, 1.02, 1.06, "timber", 0.008), box(-0.41, 3.46, 6.7, 6.712, 0.3, 0.8, "teal", 0.003), box(-0.412, -0.4, 4.8, 6.7, 0.3, 0.8, "teal", 0.003),
              box(1.75, 2.2, 6.15, 6.55, 1.06, 1.16, "graphite", 0.012), box(1.95, 1.99, 6.32, 6.36, 1.16, 1.32, "graphite", 0.004), box(1.76, 2.18, 6.3, 6.33, 1.28, 1.56, "graphite", 0.01), box(1.78, 2.16, 6.292, 6.302, 1.3, 1.54, "screen", 0.002), box(1.86, 2.08, 6.345, 6.36, 1.34, 1.48, "screen", 0.004), box(1.2, 1.32, 6.45, 6.6, 1.06, 1.1, "graphite", 0.01), box(1.21, 1.31, 6.52, 6.59, 1.1, 1.112, "screen", 0.002)]
    parts += [box(0.1, 0.9, 6.5, 6.74, 1.06, 1.08, "alu", 0.002), box(0.1, 0.9, 6.36, 6.5, 1.06, 1.17, "alu", 0.002)]
    shelf(0.14, 6.66, 0.86, 6.66, 1.08, 0.2, 0.1, math.pi, "till")
    shelf(0.14, 6.43, 0.86, 6.43, 1.17, 0.2, 0.1, math.pi, "till")
    solid("petrol", -0.46, xm, 6.05, 6.76, True)
    solid("petrol", -0.46, 0.0, 4.7, 6.05, True)
    # The walls of the shop. The door stays open.
    solid("petrol", x0, -3.75, y0, y0 + 0.14)
    solid("petrol", -2.05, xm, y0, y0 + 0.14)
    solid("petrol", x0, x0 + 0.14, y0, y1)
    solid("petrol", xm - 0.12, x1, y0, y1)
    # The rooms of the staff: a window with louvres, three doors, a tap with a basin.
    parts += [box(4.0, 5.3, f - 0.02, f + 0.02, 1.25, 2.35, "alu", 0.004), box(4.07, 5.23, f - 0.03, f - 0.005, 1.31, 2.29, "window", 0.002)]
    for k in range(8):
        parts.append(rounded_box((1.14, 0.008, 0.1), (4.65, f - 0.05, 1.38 + k * 0.12), "window", 0.001, (0.6, 0, 0), 1))
    parts += door(5.95, f, 0.82, "teal") + door(6.95, f, 0.7, "blue-plastic", 1.95) + door(7.8, f, 0.7, "blue-plastic", 1.95)
    parts += [rod((8.38, f - 0.04, G), (8.38, f - 0.04, 1.0), 0.013, "oil-white", 7), pipe([(8.38, f - 0.04, 0.98), (8.38, f - 0.12, 1.0), (8.38, f - 0.14, 0.93)], 0.012, "alu", 7), box(8.16, 8.6, f - 0.42, f - 0.02, G, G + 0.16, "tile", 0.01)]
    # Out in front: chairs, oil in a rack, a bin, a broom.
    parts += [chair(4.3, 3.95, "blue-plastic", 0.25), chair(5.1, 3.9, "red-plastic", -0.35), box(0.7, 1.9, 4.12, 4.5, G, G + 0.05, "galvanised", 0.003)]
    for z in (G + 0.05, G + 0.48, G + 0.9):
        parts.append(box(0.7, 1.9, 4.12, 4.5, z - 0.02, z, "galvanised", 0.002))
        for k in range(9):
            x = 0.79 + k * 0.128
            parts += [box(x - 0.05, x + 0.05, 4.16, 4.24, z, z + 0.25, ("oil-amber", "oil-white", "red-plastic")[(k // 3 + int(z * 5)) % 3], 0.012), box(x + 0.005, x + 0.035, 4.185, 4.215, z + 0.25, z + 0.28, "black", 0.003)]
    for x in (0.7, 1.9):
        parts += [box(x - 0.015, x + 0.015, 4.12, 4.15, G, G + 1.3, "galvanised", 0.002), box(x - 0.015, x + 0.015, 4.47, 4.5, G, G + 1.3, "galvanised", 0.002)]
    solid("petrol", 0.68, 1.92, 4.1, 4.6, True)
    parts += [drum(-1.6, 4.25, G, 0.19, 0.7, "green-plastic", 16), rod((6.42, 4.5, G + 0.05), (6.46, 4.57, G + 1.4), 0.012, "timber", 6), box(6.3, 6.58, 4.42, 4.5, G, G + 0.1, "timber", 0.01)]
    # Cooling units, pipes, conduits, a tank for water on the roof.
    for x in (5.0, 7.3):
        parts += [box(x - 0.42, x + 0.42, f - 0.36, f - 0.06, 2.58, 3.16, "oil-white", 0.012), box(x - 0.36, x - 0.32, f - 0.34, f, 2.53, 2.58, "galvanised", 0.003), box(x + 0.32, x + 0.36, f - 0.34, f, 2.53, 2.58, "galvanised", 0.003), pipe([(x + 0.36, f - 0.1, 2.63), (x + 0.5, f - 0.03, 2.5), (x + 0.5, f - 0.03, 1.4), (x + 0.5, f - 0.03, G + 0.15)], 0.014, "oil-white", 6)]
        for k in range(10):
            r = 0.02 + k * 0.021
            parts.append(pipe([(x - 0.1 + r * math.cos(a * math.pi / 5), f - 0.366, 2.87 + r * math.sin(a * math.pi / 5)) for a in range(11)], 0.003, "graphite", 4))
    parts += [drum(6.8, 9.4, top + 0.42, 0.55, 1.25, "amber-panel", 24), rod((3.7, f - 0.02, G), (3.7, f - 0.02, top), 0.035, "oil-white", 8), rod((8.5, f - 0.02, G), (8.5, f - 0.02, top), 0.035, "oil-white", 8)]
    for a, b in ((6.4, 9.0), (7.2, 9.0), (6.4, 9.8), (7.2, 9.8)):
        parts.append(rod((a, b, top), (a, b, top + 0.42), 0.03, "galvanised", 6))
    return parts


def fridge_door():
    """Hangs on its left side, at the origin."""
    w = 0.76
    return [box(0, w, -0.02, 0.02, 0.4, 0.46, "graphite", 0.004), box(0, w, -0.02, 0.02, 2.0, 2.06, "graphite", 0.004), box(0, 0.045, -0.02, 0.02, 0.4, 2.06, "graphite", 0.004), box(w - 0.045, w, -0.02, 0.02, 0.4, 2.06, "graphite", 0.004), box(0.045, w - 0.045, -0.004, 0.004, 0.46, 2.0, "pane", 0.0005), box(w - 0.04, w - 0.015, -0.065, -0.045, 0.95, 1.5, "alu", 0.006), box(w - 0.04, w - 0.015, -0.05, -0.015, 0.98, 1.01, "alu", 0.003), box(w - 0.04, w - 0.015, -0.05, -0.015, 1.44, 1.47, "alu", 0.003)]


def island(x0, x1, y0, y1):
    parts = [box(x0, x1, y0, y1, 0.1, G + 0.15, "kerb", 0.04), box(x0 - 0.012, x1 + 0.012, y0 - 0.012, y1 + 0.012, G - 0.02, G + 0.115, "yellow", 0.03)]
    n = round((x1 - x0) / 0.44)
    for k in range(n):
        x = x0 + (x1 - x0) * (k + 0.5) / n
        parts.append(box(x - 0.1, x + 0.1, y0 - 0.016, y1 + 0.016, G - 0.01, G + 0.11, "black", 0.002))
    return parts


def petrol():
    parts = walls(12, BACK, 5.6)
    for x in (-12, 11.84):
        solid("petrol", x, x + 0.16, -5.6, BACK)
    solid("petrol", -12, 12, BACK - 0.16, BACK)
    solid("petrol", -3.4, 3.4, -6.2, -5.35, True)
    for s in (-1, 1):
        a, b = sorted((s * 1.35, s * 6.35))
        parts += island(a, b, -1.6, -0.4) + post(s * 1.85, -1, 5.25) + post(s * 5.85, -1, 5.25) + pump(s * 3.05, -1) + pump(s * 4.65, -1) + hoop(s * 1.12 + s * 0.05, -1, 0.9, 0.62, "y") + hoop(s * 6.53, -1, 0.9, 0.62, "y")
        x = s * 3.85
        solid("petrol", *sorted((s * 1.08, s * 6.6)), -1.6, -0.4, True)
        for q in (3.05, 4.65):
            solid("petrol", s * q - 0.55, s * q + 0.55, -1.28, -0.72)
        parts += [tube([(x, -1.3, G + 0.17), (x, -1.3, G + 0.2), (x, -1.3, G + 0.62), (x, -1.3, G + 0.7), (x, -1.3, G + 0.74)], [0.078, 0.088, 0.088, 0.05, 0.03], "tank-red", sides=16), box(x - 0.035, x + 0.035, -1.34, -1.24, G + 0.73, G + 0.79, "graphite", 0.006), pipe([(x + 0.03, -1.32, G + 0.76), (x + 0.12, -1.34, G + 0.7), (x + 0.13, -1.34, G + 0.42)], 0.011, "hose", 6),
                  drum(x, -0.75, G + 0.15, 0.16, 0.42, "red-plastic", 14), drum(x + 0.02, -1.0, G + 0.15, 0.11, 0.24, "blue-plastic", 12), rod((x + 0.03, -1.0, G + 0.3), (x + 0.02, -0.9, G + 0.98), 0.011, "alu", 6)]
    parts += roof(-8.2, 8.2, -6.0, 4.2, 5.25, 1.02)
    for x in (-6.4, -2.2, 2.2, 6.4):
        for y in (-4.6, -1.9, 0.6, 3.0):
            parts += lamp(x, y, 5.25)
    # Steel shows above the ceiling at the edge of the roof: a downpipe, a camera at each corner.
    for x in (-7.9, 7.9):
        parts += [box(x - 0.06, x + 0.06, -5.75, -5.62, 5.1, 5.2, "oil-white", 0.012), rod((x, -5.7, 5.12), (x * 0.985, -5.95, 5.02), 0.035, "graphite", 8)]
    parts += mart()
    # Lean-to beside it: the compressor, drums, tyres.
    lean = [box(5.2, 8.0, 6.7, 8.3, 2.5, 2.54, "galvanised", 0.004), rod((7.9, 6.8, G), (7.9, 6.8, 2.5), 0.035, "galvanised", 8)]
    lean += [pipe([(5.6, 7.65, G + 0.42), (5.65, 7.65, G + 0.42), (6.6, 7.65, G + 0.42), (6.65, 7.65, G + 0.42)], 0.2, "tank-red", 16), box(5.85, 6.3, 7.53, 7.79, G + 0.62, G + 0.86, "graphite", 0.02), drum(6.42, 7.65, G + 0.6, 0.1, 0.26, "galvanised", 12)]
    for x in (5.75, 6.5):
        for y in (7.48, 7.82):
            lean.append(rod((x, y, G), (x, y, G + 0.3), 0.02, "tank-red", 6))
    lean += [drum(7.2, 7.85, G, 0.29, 0.88, "blue-plastic"), drum(7.55, 7.3, G, 0.29, 0.88, "tank-red")]
    for k in range(4):
        lean.append(pipe([(6.75 + near(0.03) + 0.24 * math.cos(t * math.pi / 8), 7.1 + near(0.02) + 0.24 * math.sin(t * math.pi / 8), G + 0.09 + k * 0.175) for t in range(17)], 0.088, "tyre", 9))
    lean += [rod((5.35, 6.75, G), (5.35, 6.75, G + 1.7), 0.03, "galvanised", 8), box(5.19, 5.51, 6.58, 6.74, G + 1.2, G + 1.66, "amber-panel", 0.02), box(5.24, 5.46, 6.57, 6.59, G + 1.4, G + 1.6, "screen", 0.006)]
    for k in range(4):
        r = 0.2 + k * 0.012
        lean.append(pipe([(5.35 + r * math.sin(a * math.pi / 5), 6.58 - k * 0.012, G + 0.85 + r * 1.25 * math.cos(a * math.pi / 5)) for a in range(11)], 0.012, "hose", 6))
    lean = join("lean", lean)
    lean.location = (3.5, 2.5, 0)
    parts.append(lean)
    solid("petrol", 8.65, 11.6, 9.3, BACK)
    # Vents of the tanks under the yard, up against the wall behind a low kerb with green.
    parts += bed(-11.8, -9.65, 9.9, 10.8) + bed(-3.4, 3.4, -6.2, -5.35, 0.26)
    for k in range(3):
        x = -11.2 + k * 0.3
        parts += [rod((x, 10.6, G), (x, 10.6, 3.9 + k * 0.12), 0.03, ("green-plastic", "tank-red", "blue-plastic")[k], 8), drum(x, 10.6, 3.86 + k * 0.12, 0.06, 0.1, "galvanised", 10)]
    parts += totem(0, -5.78, 1.55, 6.7, 0.7)
    return parts


def charger(x, y):
    g = G
    parts = [box(x - 0.45, x + 0.45, y - 0.34, y + 0.34, 0.1, g + 0.11, "kerb", 0.015), box(x - 0.34, x + 0.34, y - 0.24, y + 0.24, g + 0.11, g + 0.2, "graphite", 0.006), box(x - 0.36, x + 0.36, y - 0.26, y + 0.26, g + 0.2, g + 2.02, "oil-white", 0.035),
             box(x - 0.3, x + 0.3, y - 0.272, y - 0.24, g + 0.62, g + 1.94, "graphite", 0.012), box(x - 0.23, x + 0.23, y - 0.279, y - 0.26, g + 1.36, g + 1.72, "screen", 0.004), box(x - 0.31, x + 0.31, y - 0.274, y - 0.25, g + 0.57, g + 0.59, "headlight", 0.002),
             box(x - 0.31, x + 0.31, y - 0.268, y - 0.25, g + 0.26, g + 0.5, "oil-white", 0.004), box(x - 0.05, x + 0.05, y - 0.284, y - 0.262, g + 1.18, g + 1.28, "tank-red", 0.02), box(x + 0.1, x + 0.2, y - 0.283, y - 0.262, g + 1.18, g + 1.28, "alu", 0.004)]
    for k in range(12):
        parts.append(box(x - 0.27, x + 0.27, y - 0.2705, y - 0.26, g + 0.28 + k * 0.017, g + 0.287 + k * 0.017, "dark", 0.0005))
        for side in (-1, 1):
            parts.append(box(x + side * 0.3605 - 0.002, x + side * 0.3605 + 0.002, y - 0.17, y + 0.17, g + 1.3 + k * 0.045, g + 1.322 + k * 0.045, "dark", 0.0005))
    for side in (-1, 1):
        s = x + side * 0.36
        span = lambda a, b: (min(s + side * a, s + side * b), max(s + side * a, s + side * b))
        parts += [box(*span(-0.01, 0.1), y - 0.075, y - 0.062, g + 0.62, g + 0.92, "graphite", 0.004), box(*span(-0.01, 0.1), y + 0.062, y + 0.075, g + 0.62, g + 0.92, "graphite", 0.004), box(*span(0.09, 0.103), y - 0.075, y + 0.075, g + 0.62, g + 0.86, "graphite", 0.004), box(*span(-0.01, 0.1), y - 0.075, y + 0.075, g + 0.6, g + 0.62, "graphite", 0.003), box(*span(-0.1, 0.16), y - 0.035, y + 0.035, g + 2.05, g + 2.1, "graphite", 0.008), rod((s - side * 0.05, y, g + 2.0), (s - side * 0.05, y, g + 2.08), 0.02, "alu", 8)]
        hang("battery", s + side * 0.05, y, g + 1.04, side, (s + side * 0.13, y, g + 2.05), "mint")
    return parts


def battery():
    parts = walls(7.6, 6, 3.2)
    for a in ((-7.6, 7.6, 5.84, 6), (-7.6, -7.45, -3.2, 6), (7.45, 7.6, -3.2, 6), (-3.06, -2.14, 2.7, 3.4), (2.14, 3.06, 2.7, 3.4)):
        solid("battery", *a)
    for a in ((5.95, 7.4, 4.9, 5.85), (6.5, 7.2, -3.75, -2.65), (-5.8, -5.5, 4.75, 5.05), (5.5, 5.8, 4.75, 5.05), (-0.15, 0.15, 4.75, 5.05), (-3.0, -0.35, 4.7, 5.3), (-3.2, -2.0, 2.3, 2.5), (2.0, 3.2, 2.3, 2.5)):
        solid("battery", *a, True)
    for x in (-2.6, 2.6):
        parts += charger(x, 3.05) + hoop(x, 2.42, 1.0, 0.5)
    for x in (-3.9, -1.3, 1.3, 3.9):
        for u in (-0.6, 0.6):
            parts.append(box(x + u - 0.3, x + u + 0.3, 1.95, 2.09, G, G + 0.1, "black", 0.02))
            for v in (-0.17, 0.17):
                parts.append(box(x + u + v - 0.05, x + u + v + 0.05, 1.946, 2.094, G + 0.01, G + 0.102, "yellow", 0.004))
    # Panels on trusses of square tube, higher in front.
    slope, mid = 0.13, 1.2
    at = lambda y: 4.0 - (y - mid) * slope
    tilt = -math.atan(slope)
    for x in (-5.65, 0, 5.65):
        parts += [rounded_box((0.1, 7.7, 0.12), (x, mid, at(mid)), "graphite", 0.008, (tilt, 0, 0), 1), rounded_box((0.07, 7.0, 0.07), (x, mid + 0.2, at(mid + 0.2) - 0.42), "graphite", 0.006, (tilt, 0, 0), 1)]
        for k in range(12):
            y = -1.9 + k * 0.58
            parts.append(rod((x, y, at(y) - 0.03), (x, y + (0.29 if k % 2 else -0.29), at(y) - 0.41), 0.016, "graphite", 5))
        parts += [box(x - 0.11, x + 0.11, 4.79, 5.01, 0.1, at(4.9), "graphite", 0.01), box(x - 0.2, x + 0.2, 4.7, 5.1, 0.1, G + 0.14, "kerb", 0.015), pipe([(x, 4.8, 1.9), (x, 4.0, 2.7), (x, 2.9, at(2.9) - 0.44)], 0.045, "graphite", 8), rod((x + 0.15, 4.95, G + 0.1), (x + 0.15, 4.95, at(4.95)), 0.032, "oil-white", 8)]
    for k in range(8):
        y = -2.45 + k * 1.05
        parts.append(rounded_box((12.6, 0.06, 0.08), (0, y, at(y) + 0.1), "galvanised", 0.004, (tilt, 0, 0), 1))
    for i in range(11):
        for j in range(4):
            x, y = -5.7 + i * 1.14, -1.62 + j * 1.86
            parts += [rounded_box((1.12, 1.82, 0.035), (x, y, at(y) + 0.16), "alu", 0.004, (tilt, 0, 0), 1), rounded_box((1.07, 1.77, 0.03), (x, y, at(y) + 0.167), "solar", 0.002, (tilt, 0, 0), 1), rounded_box((1.05, 1.75, 0.01), (x, y, at(y) + 0.138), "oil-white", 0.001, (tilt, 0, 0), 1)]
            for k in range(1, 6):
                parts.append(rounded_box((0.004, 1.76, 0.003), (x - 0.535 + k * 0.1783, y, at(y) + 0.183), "grid", 0.0005, (tilt, 0, 0), 1))
            for k in range(1, 8):
                v = y - 0.885 + k * 0.221
                parts.append(rounded_box((1.06, 0.004, 0.003), (x, v, at(v) + 0.183), "grid", 0.0005, (tilt, 0, 0), 1))
    parts.append(pipe([(-6.3, 5.12, at(5.12) + 0.04), (0, 5.12, at(5.12)), (6.3, 5.12, at(5.12) - 0.04)], 0.06, "oil-white", 8))
    for x in (-2.85, 2.85):
        for y in (0.2, 3.0):
            parts += [box(x - 0.8, x + 0.8, y - 0.06, y + 0.06, at(y) - 0.14, at(y) - 0.07, "alu", 0.004), box(x - 0.77, x + 0.77, y - 0.04, y + 0.04, at(y) - 0.15, at(y) - 0.13, "headlight", 0.003)]
    # The cabinet where the current comes in, a bench, a bin, green along the wall.
    parts += [box(6.0, 7.35, 4.95, 5.8, 0.1, G + 0.12, "kerb", 0.012), box(6.06, 7.29, 5.02, 5.75, G + 0.12, G + 1.75, "galvanised", 0.012), box(6.0, 7.35, 4.96, 5.8, G + 1.75, G + 1.82, "galvanised", 0.01), box(6.671, 6.679, 5.015, 5.025, G + 0.16, G + 1.72, "dark", 0.0005)]
    for side in (6.37, 6.98):
        for k in range(10):
            parts.append(box(side - 0.2, side + 0.2, 5.016, 5.022, G + 0.24 + k * 0.03, G + 0.254 + k * 0.03, "dark", 0.0005))
        parts.append(box(side + 0.17, side + 0.2, 4.99, 5.022, G + 0.9, G + 1.05, "graphite", 0.004))
    for k in range(4):
        parts.append(box(-1.0 - 1.9, -1.0, 4.75 + k * 0.105, 4.835 + k * 0.105, G + 0.43, G + 0.465, "timber", 0.006))
    for k in range(2):
        parts.append(box(-2.9, -1.0, 5.17, 5.2, G + 0.62 + k * 0.13, G + 0.72 + k * 0.13, "timber", 0.006))
    for x in (-2.7, -1.2):
        parts += [pipe([(x, 4.77, G), (x, 4.79, G + 0.4), (x, 5.13, G + 0.42), (x, 5.19, G + 0.9)], 0.02, "graphite", 7), rod((x, 5.12, G), (x, 5.13, G + 0.42), 0.02, "graphite", 7)]
    parts += [drum(-0.6, 5.0, G, 0.2, 0.72, "green-plastic"), *bed(-7.42, -4.1, 5.35, 5.86), *bed(1.0, 5.2, 5.35, 5.86)]
    return parts + totem(6.85, -3.2, 0.9, 4.6, 0.4)


built = [join("petrol", petrol()), floor("petrol-floor", 12, 8.5, BACK), join("battery", battery()), floor("battery-floor", 7.6, 6, 6), join("nozzle", nozzle()), join("plug", plug()), join("fridge-door", fridge_door())]
export(built, "assets/build/station/station.glb")
with open("src/game/station.json", "w", newline="\n") as out:
    lines = lambda rows: "[\n" + ",\n".join("    " + json.dumps(row) for row in rows) + "\n  ]"
    both = lambda pair: "{" + ", ".join(f'"{kind}": {lines(rows)}' for kind, rows in pair.items()) + "}"
    out.write(f'{{\n  "holders": {both(holders)},\n  "solids": {both(solids)},\n  "shelves": {lines(shelves)},\n  "doors": {json.dumps(doors)}\n}}\n')
if "preview" in sys.argv:
    for o in built:
        o.location = (0, 30, 0)
    built[4].location, built[5].location = (0, 0, 0.3), (0.35, 0, 0.3)
    preview("assets/build/station/nozzle.png", (0.75, 0.25, 0.52), (0.17, 0.05, 0.27), 45, (1200, 620))
