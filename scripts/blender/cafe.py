"""Kedai Mampir: a coffee shop under a high tiled roof, with a terrace on the
street, a garden behind and a parking yard beside it.

Same directions as home.py. The origin is KEDAI in src/game/layout.ts and the kerb
is at z 6.9. Writes the model and the floor plan used for walking and riding.

    blender -b --factory-startup -P scripts/blender/cafe.py [-- preview [view]]
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import UP, blob, box, bpy, export, frame, join, new_object, parts, pipe, plan, plant, preview, scene, slab, solid, spin, wall  # noqa: E402

random.seed(11)
L, R, F, B, K = -11.5, 3.5, -0.5, -14.0, -19.0  # left, right, front, wall behind the bar, back
MID, EAVES, PITCH = -4.0, 3.5, 0.55
YARD = 0.02


def under(x):
    """Height of the underside of the roof."""
    return EAVES + (R - MID - abs(x - MID)) * PITCH


def gable(x0, x1, z, thick, material, low=EAVES):
    """The part of a wall between the eaves and the slopes."""
    xs = sorted({x0, x1, *([MID] if x0 < MID < x1 else [])})
    top = [(x, under(x)) for x in xs]
    ring = [(x0, low), (x1, low), *[p for p in reversed(top) if p[1] > low + 0.001]]
    n = len(ring)
    v = [(x, -z - s * thick / 2, y) for s in (1, -1) for x, y in ring]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = new_object("gable", v, f, material, smooth=False)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    parts.append(o)


def beam(a, b, wide, high, material):
    """A straight timber between two points in a plane of constant z, or along z."""
    (x0, y0, z0), (x1, y1, z1) = a, b
    if abs(z1 - z0) > 0.01:
        box(wide, high, abs(z1 - z0), x0, y0 - high / 2, (z0 + z1) / 2, material, 0.006)
        return
    from shapes import rounded_box
    length, angle = math.hypot(x1 - x0, y1 - y0), math.atan2(y1 - y0, x1 - x0)
    parts.append(rounded_box((length, wide, high), ((x0 + x1) / 2, -z0, (y0 + y1) / 2), material, 0.008, (0, -angle, 0)))


# ---- Shell ----
slab(L, 0, K, R, UP, F, "polished")
slab(L, 0, F, R, UP, 3.15, "deck")
for x in range(1, 3):
    box(0.02, 0.012, F - B - 0.2, L + 5 * x, UP - 0.008, (F + B) / 2, "iron", 0.001)

FRONT = [(-9.1, -5.6), (-5.6, -2.4), (-2.4, 1.1)]
wall(L, F, R, F, "wall-out", "wall-in", [(-9.1, -5.6, 0.75, 3.1), (-5.6, -2.4, 0, 3.1), (-2.4, 1.1, 0.75, 3.1)], 0.24, top=EAVES)
wall(L, K, R, K, "wall-in", "wall-out", [(-10.4, -8.8, 0, 2.5)], 0.2, top=EAVES)
wall(L, K, L, F, "brick", "wall-out", (), 0.24, top=EAVES)
wall(R, K, R, F, "wall-out", "wall-in", [(-12.4, -7.4, 0.95, 2.95), (-5.2, -3.7, 0, 2.6), (-3.1, -1.2, 0.95, 2.95)], 0.24, top=EAVES)
wall(-7, B, R, B, "tile-wall", "wall-in", (), 0.16, top=EAVES)
wall(-7, K, -7, B, "wall-in", "wall-in", [(-17.6, -16.7, 0, 2.2)], 0.14, top=EAVES)
plan["walls"].append([-7, -17.6, -7, -16.7])
box(0.05, 2.2, 0.9, -7.0, UP, -17.15, "teak-dark", 0.006)
box(0.012, 0.16, 0.3, -7.08, UP + 1.55, -17.15, "paper", 0.003)
gable(L, R, K, 0.2, "wall-out")
gable(-7, R, B, 0.16, "wall-in")
# The front gable is glass behind thin battens, so the roof glows after dark.
gable(L + 0.1, R - 0.1, F, 0.03, "pane")
for k in range(75):
    x = L + 0.2 + k * 0.2
    if x < R - 0.1:
        box(0.045, under(x) - EAVES - 0.02, 0.07, x, EAVES, F + 0.1, "teak", 0.004)
beam((L, EAVES, F), (MID, under(MID), F), 0.3, 0.26, "iron")
beam((MID, under(MID), F), (R, EAVES, F), 0.3, 0.26, "iron")
box(15.1, 0.34, 0.34, MID, 3.1, F, "iron", 0.006)

# Steel windows, divided into small panes.
for a, b in ((-9.1, -5.6), (-2.4, 1.1)):
    frame(a, b, 0.75, 3.1, F, bars=5, rails=(1.35, 1.95, 2.55), paint="iron", wide=0.05)
frame(-5.6, -2.4, 0, 3.1, F, rails=(2.55,), paint="iron", glass=False, wide=0.05)
slab(-5.6, 2.57, F - 0.004, -2.4, 3.05, F + 0.004, "pane")
frame(-12.4, -7.4, 0.95, 2.95, R, along="z", bars=7, rails=(1.6, 2.3), paint="iron", wide=0.05)
frame(-3.1, -1.2, 0.95, 2.95, R, along="z", bars=2, rails=(1.6, 2.3), paint="iron", wide=0.05)
frame(-5.2, -3.7, 0, 2.6, R, along="z", paint="iron", glass=False, wide=0.05)
frame(-10.4, -8.8, 0, 2.5, K, paint="iron", glass=False, wide=0.05)


def glass_leaf(x, z, turn, wide):
    """A steel door leaf that stands open."""
    c, s = math.cos(turn), math.sin(turn)
    plan["walls"].append([round(v, 3) for v in (x, z, x + c * wide, z - s * wide)])
    def put(w, h, d, u, y, m):
        box(w, h, d, x + c * u, y, z - s * u, m, 0.004, turn)
    for u in (0.02, wide - 0.02):
        put(0.045, 2.4, 0.045, u, UP, "iron")
    for y in (UP, 0.75, 1.5, 2.44):
        put(wide, 0.05, 0.04, wide / 2, y, "iron")
    put(wide - 0.05, 2.3, 0.008, wide / 2, UP + 0.05, "pane")
    put(0.03, 0.4, 0.09, wide - 0.09, 1.0, "brass")


for x, side in ((-5.55, 1), (-2.45, -1)):
    glass_leaf(x, F + 0.1, math.radians(-90 - side * 6), 0.78)
glass_leaf(R + 0.1, -5.15, math.radians(6), 0.74)
glass_leaf(R + 0.1, -3.75, math.radians(-6), 0.74)

# Breeze blocks beside the shop front, as on houses of the sixties.
for x0 in (L + 0.28, 1.42):
    for i in range(6):
        for j in range(9):
            x, y = x0 + 0.15 + i * 0.3, 0.5 + j * 0.3
            for w, h, dx, dy in ((0.3, 0.035, 0, -0.13), (0.3, 0.035, 0, 0.135), (0.035, 0.3, -0.133, 0), (0.035, 0.3, 0.133, 0)):
                box(w, h, 0.07, x + dx, y + dy - h / 2 + 0.15, F + 0.155, "white", 0.004, segments=1)
            spin_ring = [(0.075 * math.cos(k * math.tau / 10), 0.075 * math.sin(k * math.tau / 10)) for k in range(11)]
            pipe([(x + u, y + 0.15 + v, F + 0.155) for u, v in spin_ring], 0.017, "white", 5)

# Roof: boards below, tiles above, and two strips of glass tiles.
for side in (-1, 1):
    x1, x2 = MID, MID + side * 8.1
    y1, y2 = under(MID), under(MID) - 8.1 * PITCH
    for lift, material, thick in ((0.02, "board", 0.03), (0.1, "roof", 0.06)):
        for z0, z1 in ((K - 0.5, -11.2), (-11.2, -10.6), (-10.6, -4.6), (-4.6, -4.0), (-4.0, F + 0.9)):
            sky = z1 - z0 < 0.7
            for t0, t1 in ((0, 0.25), (0.25, 0.7), (0.7, 1)) if sky else ((0, 1),):
                a, b = x1 + (x2 - x1) * t0, x1 + (x2 - x1) * t1
                p, q = y1 + (y2 - y1) * t0 + lift, y1 + (y2 - y1) * t1 + lift
                m = "pane" if sky and t0 == 0.25 else material
                v = [(x, -z, y + d) for d in (0, thick) for x, y, z in ((a, p, z1), (b, q, z1), (b, q, z0), (a, p, z0))]
                f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
                parts.append(new_object("slope", v, f if side > 0 else [g[::-1] for g in f], m, smooth=False))
    pipe([(x2 + side * 0.06, y2 + 0.02, K - 0.4), (x2 + side * 0.06, y2 + 0.02, F + 0.8)], 0.07, "iron", 10)
    foot = R + 0.2 if side > 0 else L - 0.2
    pipe([(x2 + side * 0.06, y2, F + 0.3), (foot, y2 - 0.32, F + 0.3)], 0.045, "iron", 8)
    pipe([(foot, y2 - 0.3, F + 0.3), (foot, 0.1, F + 0.3)], 0.045, "iron", 8)
box(0.34, 0.14, F - K + 1.4, MID, under(MID) + 0.12, (F + K) / 2 + 0.2, "roof", 0.05)

# Timber trusses.
for z in (-3.4, -7.0, -10.6):
    beam((L + 0.1, EAVES + 0.1, z), (R - 0.1, EAVES + 0.1, z), 0.14, 0.22, "teak")
    beam((L + 0.1, EAVES + 0.02, z), (MID, under(MID) - 0.12, z), 0.12, 0.2, "teak")
    beam((MID, under(MID) - 0.12, z), (R - 0.1, EAVES + 0.02, z), 0.12, 0.2, "teak")
    beam((MID, EAVES + 0.1, z), (MID, under(MID) - 0.1, z), 0.14, 0.14, "teak")
    for s in (-1, 1):
        beam((MID, EAVES + 0.3, z), (MID + s * 3.4, under(MID + s * 3.4) - 0.2, z), 0.1, 0.14, "teak")
        beam((MID + s * 3.4, EAVES + 0.1, z), (MID + s * 3.4, under(MID + s * 3.4) - 0.2, z), 0.1, 0.1, "teak")
        box(0.02, 0.3, 0.18, MID + s * 7.2, EAVES - 0.02, z, "iron", 0.004)
for s in (-1, 1):
    for d in (1.7, 3.5, 5.3, 7.0):
        x = MID + s * d
        beam((x, under(x) - 0.04, B + 0.1), (x, under(x) - 0.04, F - 0.05), 0.09, 0.12, "teak-dark")

# Board for the name, over the entrance.
box(7.2, 1.0, 0.12, MID, 3.62, F + 0.32, "iron", 0.012)
for x in (-6.6, -4.9, -3.1, -1.4):
    pipe([(x, 4.66, F + 0.3), (x, 4.86, F + 0.55), (x, 4.8, F + 0.78)], 0.012, "iron", 6)
    spin([(0.09, 0), (0.05, 0.08), (0.02, 0.1)], x, 4.7, F + 0.8, "iron", 16)
    spin([(0.06, -0.004), (0.05, 0.02)], x, 4.7, F + 0.8, "bulb", 12)

# ---- Terrace ----
for x in (L + 0.15, -5.95, -2.05, R - 0.15):
    box(0.09, 2.9, 0.09, x, UP, 2.95, "iron", 0.006)
    beam((x, 3.02, F + 0.1), (x, 3.02, 3.05), 0.07, 0.12, "iron")
beam((L, 3.02, 2.95), (R, 3.02, 2.95), 0.07, 0.12, "iron")
for k in range(22):
    z = F + 0.35 + k * 0.125
    box(15, 0.03, 0.05, MID, 3.08, z, "teak", 0.004, segments=1)


def chair(x, z, turn, seat="olive", wood="teak"):
    """A bentwood café chair. Turn 0 looks towards +z."""
    c, s = math.cos(turn), math.sin(turn)
    at = lambda u, v: (x + c * u + s * v, z - s * u + c * v)  # noqa: E731
    def leg(u0, v0, y0, u1, v1, y1, r=0.014):
        (a, b), (p, q) = at(u0, v0), at(u1, v1)
        pipe([(a, y0, b), ((a + p) / 2, (y0 + y1) / 2, (b + q) / 2), (p, y1, q)], r, wood, 7)
    for u in (-0.17, 0.17):
        leg(u * 1.15, 0.19, UP, u, 0.16, UP + 0.45)
        leg(u * 1.15, -0.22, UP, u, -0.17, UP + 0.45)
    ring = [at(0.17 * math.cos(math.pi * k / 10), -0.18) + (UP + 0.45 + 0.4 * math.sin(math.pi * k / 10) ** 0.55,) for k in range(11)]
    pipe([(px, y, pz) for px, pz, y in ring], 0.014, wood, 7)
    px, pz = at(0, -0.175)
    box(0.2, 0.2, 0.015, px, UP + 0.57, pz, wood, 0.006, turn)
    px, pz = at(0, 0)
    spin([(0.2, 0), (0.21, 0.02), (0.2, 0.045), (0.12, 0.055)], px, UP + 0.445, pz, seat, 20)
    r = 0.2
    plan["boxes"].append([round(x - r, 2), round(z - r, 2), round(x + r, 2), round(z + r, 2)])


def glassware(x, y, z, kind):
    if kind == "iced":
        spin([(0.028, 0), (0.036, 0.12), (0.033, 0.12), (0.027, 0.01)], x, y, z, "clear", 14)
        spin([(0.026, 0.006), (0.031, 0.075)], x, y, z, "coffee", 12)
        spin([(0.031, 0.076), (0.032, 0.1)], x, y, z, "cream", 12)
        pipe([(x, y + 0.02, z), (x + 0.02, y + 0.17, z + 0.01)], 0.003, "black", 5)
    elif kind == "cup":
        spin([(0.06, 0), (0.072, 0.01), (0.07, 0.013), (0.03, 0.006)], x, y, z, "white", 18)
        spin([(0.024, 0.01), (0.038, 0.035), (0.042, 0.065), (0.038, 0.065), (0.03, 0.03)], x, y, z, "white", 16)
        spin([(0.034, 0.05), (0.037, 0.056)], x, y, z, "coffee", 14)
    else:
        spin([(0.085, 0), (0.1, 0.012), (0.095, 0.015), (0.03, 0.008)], x, y, z, "white", 20)
        box(0.09, 0.045, 0.06, x, y + 0.012, z, "cake", 0.012, 0.4)


def table(x, z, size=0.7, round_top=True, top="teak", dressed=True):
    if round_top:
        spin([(size / 2 - 0.01, 0), (size / 2, 0.008), (size / 2, 0.026), (size / 2 - 0.01, 0.032)], x, UP + 0.72, z, top, 30)
    else:
        box(size, 0.034, size, x, UP + 0.72, z, top, 0.01)
    spin([(0.21, 0), (0.2, 0.015), (0.04, 0.035), (0.025, 0.06), (0.025, 0.72)], x, UP, z, "iron", 18)
    if dressed:
        y = UP + 0.754
        a = random.random() * 6
        glassware(x + math.cos(a) * size * 0.27, y, z + math.sin(a) * size * 0.27, random.choice(("iced", "cup")))
        glassware(x - math.cos(a) * size * 0.27, y, z - math.sin(a) * size * 0.27, random.choice(("iced", "cup", "plate")))
        spin([(0.03, 0), (0.035, 0.05), (0.02, 0.08)], x, y, z, "clay", 12)
        blob(x, y + 0.12, z, 0.045, 0.05, 0.045, "leafy")
    solid(x - size / 2 + 0.06, z - size / 2 + 0.06, x + size / 2 - 0.06, z + size / 2 - 0.06)


for x in (-10.2, -7.6):
    table(x, 1.45, 0.72)
    chair(x - 0.62, 1.45, math.pi / 2 - 0.1)
    chair(x + 0.62, 1.4, -math.pi / 2 + 0.2)
for x in (-0.6, 1.9):
    table(x, 1.45, 0.72)
    chair(x - 0.62, 1.5, math.pi / 2 + 0.15)
    chair(x + 0.62, 1.45, -math.pi / 2)


def trough(x, z, length, turn=False):
    """A long planter full of leaves."""
    w, d = (0.36, length) if turn else (length, 0.36)
    box(w, 0.42, d, x, UP - 0.1, z, "polished", 0.015)
    box(w - 0.08, 0.02, d - 0.08, x, UP + 0.31, z, "soil", 0.004)
    solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2)


trough(-8.8, 2.9, 4.9)
trough(0.7, 2.9, 4.9)

# ---- Bar ----
BAR = -10.6
box(8.5, 1.02, 0.66, -2.75, UP, BAR - 0.38, "teak-dark", 0.008)
for k in range(106):
    box(0.05, 0.94, 0.03, -6.96 + k * 0.08, UP + 0.06, BAR - 0.04, "teak", 0.012, segments=1)
box(8.6, 0.07, 0.86, -2.75, UP + 1.02, BAR - 0.36, "terrazzo", 0.012)
box(8.5, 0.07, 0.05, -2.75, UP, BAR - 0.02, "iron", 0.004)
pipe([(-6.9, UP + 0.17, BAR + 0.14), (1.4, UP + 0.17, BAR + 0.14)], 0.02, "brass", 10)
solid(-7.0, BAR - 0.8, 1.5, BAR + 0.08)
box(1.9, 0.9, 0.05, 2.5, UP, BAR - 0.4, "teak", 0.01)
solid(1.5, BAR - 0.45, R, BAR - 0.35)
TOPS = UP + 1.09
# Glass case with what goes with the coffee.
box(1.3, 0.05, 0.55, -5.9, TOPS, BAR - 0.36, "iron", 0.006)
for y in (0.24, 0.48):
    box(1.26, 0.012, 0.5, -5.9, TOPS + y, BAR - 0.36, "clear", 0.002)
for x in (-6.54, -5.26):
    for z in (-0.62, -0.1):
        box(0.02, 0.5, 0.02, x, TOPS + 0.03, BAR + z, "iron", 0.002)
box(1.3, 0.48, 0.008, -5.9, TOPS + 0.04, BAR - 0.095, "pane", 0.001)
for x in (-6.55, -5.25):
    box(0.008, 0.48, 0.52, x, TOPS + 0.04, BAR - 0.36, "pane", 0.001)
for y in (0.055, 0.255):
    for k in range(5):
        x = -6.36 + k * 0.23
        for z in (-0.5, -0.27):
            if (k + (y > 0.1)) % 2:
                spin([(0.05, 0), (0.06, 0.03), (0.045, 0.06), (0.015, 0.07)], x, TOPS + y, BAR + z, "cake", 14)
            else:
                box(0.12, 0.055, 0.08, x, TOPS + y, BAR + z, random.choice(("coffee", "biscuit", "cream")), 0.014, 0.3)
# Till, card reader, tip jar and cups to go.
box(0.3, 0.02, 0.2, -3.95, TOPS, BAR - 0.5, "iron", 0.006)
box(0.32, 0.22, 0.02, -3.95, TOPS + 0.04, BAR - 0.45, "black", 0.008, 0, -0.35)
box(0.08, 0.03, 0.15, -3.55, TOPS, BAR - 0.2, "black", 0.01, 0.2)
spin([(0.05, 0), (0.055, 0.14), (0.05, 0.14), (0.045, 0.01)], -4.55, TOPS, BAR - 0.18, "clear", 18)
spin([(0.044, 0.012), (0.046, 0.05)], -4.55, TOPS, BAR - 0.18, "brass", 14)
for k, x in enumerate((-4.95, -4.84, -4.73)):
    for j in range(5 + k):
        spin([(0.03, 0), (0.042, 0.1), (0.044, 0.105)], x, TOPS + j * 0.02, BAR - 0.62, "cream", 14)


def espresso(x, y, z):
    """Two groups, as wide as a suitcase, back turned to the guests."""
    for u in (-0.38, 0.38):
        for v in (-0.2, 0.2):
            spin([(0.028, 0), (0.022, 0.09)], x + u, y, z + v, "machine", 12)
    box(0.92, 0.1, 0.56, x, y + 0.08, z, "machine", 0.02)
    box(0.92, 0.3, 0.34, x, y + 0.2, z + 0.1, "machine", 0.05, segments=4)
    box(0.9, 0.12, 0.54, x, y + 0.42, z, "machine", 0.04, segments=4)
    box(0.7, 0.05, 0.012, x, y + 0.33, z + 0.275, "copper", 0.004)
    box(0.84, 0.012, 0.22, x, y + 0.185, z - 0.16, "iron", 0.003)
    for u in (-0.22, 0.22):
        spin([(0.035, 0), (0.042, 0.02), (0.042, 0.09)], x + u, y + 0.34, z - 0.17, "machine", 18)
        pipe([(x + u, y + 0.35, z - 0.2), (x + u, y + 0.34, z - 0.34)], 0.014, "black", 8)
        glassware(x + u, y + 0.2, z - 0.17, "cup")
    for u in (-0.42, 0.42):
        pipe([(x + u, y + 0.45, z - 0.24), (x + u, y + 0.38, z - 0.31), (x + u * 0.97, y + 0.2, z - 0.33)], 0.007, "machine", 7)
    for k in range(8):
        glassware(x - 0.34 + (k % 4) * 0.23, y + 0.54, z - 0.1 + (k // 4) * 0.2, "cup")
    pipe([(x - 0.44, y + 0.6, z - 0.22), (x + 0.44, y + 0.6, z - 0.22)], 0.007, "machine", 7)
    pipe([(x - 0.44, y + 0.6, z + 0.24), (x + 0.44, y + 0.6, z + 0.24)], 0.007, "machine", 7)


def grinder(x, y, z):
    box(0.17, 0.05, 0.3, x, y, z, "black", 0.012)
    box(0.13, 0.3, 0.16, x, y + 0.05, z + 0.04, "black", 0.03, segments=3)
    spin([(0.03, 0), (0.085, 0.14), (0.09, 0.22), (0.02, 0.225)], x, y + 0.35, z + 0.03, "clear", 20)
    spin([(0.028, 0.01), (0.078, 0.13), (0.07, 0.14)], x, y + 0.35, z + 0.03, "coffee", 18)


espresso(-1.2, TOPS, BAR - 0.42)
grinder(-0.5, TOPS, BAR - 0.42)
grinder(-0.24, TOPS, BAR - 0.42)
# Filter coffee, near the place where orders are handed over.
box(0.62, 0.02, 0.16, 0.35, TOPS, BAR - 0.5, "teak", 0.004)
box(0.62, 0.02, 0.16, 0.35, TOPS + 0.24, BAR - 0.5, "teak", 0.004)
for x in (0.06, 0.64):
    box(0.02, 0.24, 0.14, x, TOPS + 0.01, BAR - 0.5, "teak", 0.004)
for x in (0.2, 0.5):
    spin([(0.02, 0), (0.065, 0.09), (0.062, 0.09), (0.018, 0.005)], x, TOPS + 0.255, BAR - 0.5, "white", 20)
    spin([(0.05, 0), (0.06, 0.04), (0.035, 0.11), (0.04, 0.13)], x, TOPS + 0.022, BAR - 0.5, "clear", 18)
    spin([(0.048, 0.004), (0.056, 0.035)], x, TOPS + 0.022, BAR - 0.5, "coffee", 16)

# Work top and shelves behind the bar.
box(8.6, 0.82, 0.6, -2.65, UP, B + 0.4, "teak-dark", 0.008)
box(8.7, 0.05, 0.66, -2.65, UP + 0.82, B + 0.42, "terrazzo", 0.01)
for k in range(9):
    box(0.9, 0.66, 0.02, -6.42 + k * 0.945, UP + 0.1, B + 0.71, "teak", 0.006)
    box(0.16, 0.015, 0.02, -6.42 + k * 0.945, UP + 0.66, B + 0.725, "brass", 0.004)
solid(-7, B, 1.75, B + 0.74)
for y in (1.45, 1.85):
    for x0, x1 in ((-6.8, -5.35), (0.2, 1.7)):
        box(x1 - x0, 0.035, 0.26, (x0 + x1) / 2, UP + y, B + 0.22, "teak", 0.006)
        x = x0 + 0.12
        while x < x1 - 0.1:
            kind = random.random()
            if kind < 0.4:
                spin([(0.045, 0), (0.05, 0.16), (0.04, 0.18)], x, UP + y + 0.035, B + 0.2, "clear", 14)
                spin([(0.042, 0.005), (0.045, 0.13)], x, UP + y + 0.035, B + 0.2, "coffee", 12)
                spin([(0.044, 0.18), (0.044, 0.2), (0.01, 0.205)], x, UP + y + 0.035, B + 0.2, "teak", 12)
            elif kind < 0.75:
                box(0.1, 0.22, 0.07, x, UP + y + 0.035, B + 0.2, random.choice(("paper", "coffee", "olive", "clay")), 0.012)
            else:
                glassware(x, UP + y + 0.035, B + 0.2, "cup")
            x += random.uniform(0.13, 0.17)
grinder(-6.3, UP + 0.87, B + 0.42)
spin([(0.09, 0), (0.1, 0.12), (0.07, 0.17), (0.02, 0.19)], -5.5, UP + 0.87, B + 0.42, "machine", 20)
pipe([(-5.42, UP + 0.93, B + 0.42), (-5.3, UP + 0.98, B + 0.42), (-5.27, UP + 1.08, B + 0.42)], 0.008, "machine", 7)
box(0.55, 0.16, 0.42, 0.9, UP + 0.72, B + 0.42, "machine", 0.02)
pipe([(0.9, UP + 0.87, B + 0.2), (0.9, UP + 1.2, B + 0.2), (0.9, UP + 1.24, B + 0.32), (0.9, UP + 1.14, B + 0.36)], 0.012, "machine", 8)
# Frame for the menu, which the game paints.
box(5.3, 1.35, 0.05, -2.6, 2.08, B + 0.11, "iron", 0.008)

# Coffee roaster in the corner, the pride of the house.
RX, RZ = 2.45, -8.75
box(0.75, 0.6, 1.0, RX, UP, RZ, "iron", 0.02)
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.36, depth=0.8, location=(RX, -RZ, UP + 0.98), rotation=(math.pi / 2, 0, 0))
bpy.ops.object.shade_smooth_by_angle(angle=0.6)
bpy.context.object.data.materials.append(bpy.data.materials["olive"])
parts.append(bpy.context.object)
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.38, depth=0.06, location=(RX, -RZ - 0.42, UP + 0.98), rotation=(math.pi / 2, 0, 0))
bpy.context.object.data.materials.append(bpy.data.materials["copper"])
parts.append(bpy.context.object)
box(0.14, 0.16, 0.05, RX, UP + 0.86, RZ + 0.47, "brass", 0.01)
spin([(0.05, 0), (0.06, 0.1), (0.24, 0.36), (0.25, 0.4), (0.22, 0.4)], RX, UP + 1.3, RZ - 0.1, "copper", 24)
spin([(0.42, 0), (0.44, 0.03), (0.44, 0.14), (0.41, 0.14), (0.4, 0.05)], RX, UP + 0.5, RZ + 0.95, "machine", 32)
spin([(0.395, 0.06), (0.39, 0.09), (0.02, 0.1)], RX, UP + 0.5, RZ + 0.95, "coffee", 28)
spin([(0.05, 0), (0.05, 0.5)], RX, UP, RZ + 0.95, "iron", 14)
pipe([(RX, UP + 1.3, RZ - 0.42), (RX, 3.0, RZ - 0.5), (RX, 4.6, RZ - 0.5)], 0.075, "machine", 14)
solid(RX - 0.46, RZ - 0.52, RX + 0.46, RZ + 1.4)
for x, z, m in ((3.05, -6.75, 0.2), (2.55, -6.6, -0.3)):
    box(0.46, 0.42, 0.34, x, UP, z, "sack", 0.12, m, segments=4)
    blob(x, UP + 0.44, z, 0.1, 0.07, 0.08, "sack")
solid(2.3, -6.95, 3.35, -6.4)

# ---- Seats inside ----
# A long bench under the brick wall.
box(0.5, 0.36, 7.4, L + 0.4, UP, -5.2, "teak", 0.01)
box(0.52, 0.1, 7.4, L + 0.42, UP + 0.36, -5.2, "olive", 0.035, segments=4)
box(0.1, 0.46, 7.4, L + 0.2, UP + 0.5, -5.2, "olive", 0.035, 0, 0, 4)
solid(L, -8.95, L + 0.68, -1.45)
for k, z in enumerate((-2.2, -4.2, -6.2, -8.2)):
    table(L + 1.12, z, 0.66, False)
    chair(L + 1.78, z + 0.05, -math.pi / 2 + (k % 2) * 0.2)
# One big table to share.
box(0.95, 0.06, 3.3, -7.55, UP + 0.72, -5.0, "teak", 0.012)
for z in (-6.3, -3.7):
    for x in (-7.93, -7.17):
        beam((x, UP, z), (x + 0.12 * (1 if x < -7.55 else -1), UP + 0.72, z), 0.05, 0.05, "iron")
    box(0.8, 0.05, 0.05, -7.55, UP + 0.66, z, "iron", 0.004)
solid(-8.02, -6.65, -7.08, -3.35)
for z in (-5.9, -5.0, -4.1):
    chair(-8.35, z, math.pi / 2, "coffee")
    chair(-6.75, z + 0.1, -math.pi / 2, "coffee")
for x, z, kind in ((-7.75, -5.8, "iced"), (-7.3, -4.9, "cup"), (-7.8, -4.2, "iced"), (-7.32, -5.6, "plate")):
    glassware(x, UP + 0.78, z, kind)
box(0.34, 0.016, 0.24, -7.78, UP + 0.78, -5.05, "steel", 0.005, math.pi / 2)
box(0.34, 0.23, 0.01, -7.62, UP + 0.79, -5.05, "steel", 0.005, math.pi / 2, 0.3)
box(0.2, 0.012, 0.14, -7.35, UP + 0.78, -4.45, "paper", 0.003, 0.3)
# Armchairs by the window.
box(2.4, 0.012, 2.0, 1.7, UP, -2.2, "rug", 0.004)


def armchair(x, z, turn):
    c, s = math.cos(turn), math.sin(turn)
    at = lambda u, y, v: (x + c * u + s * v, UP + y, z - s * u + c * v)  # noqa: E731
    for k in range(17):
        a = math.pi * (k / 16) + math.pi
        u, v = 0.36 * math.cos(a), 0.05 + 0.36 * math.sin(a)
        high = 0.62 + 0.24 * math.sin(math.pi * k / 16)
        pipe([at(u * 0.8, 0.28, v * 0.8), at(u, 0.45, v), at(u * 1.08, high, v * 1.12)], 0.008, "rattan", 6)
    pipe([at(0.39 * math.cos(math.pi * (k / 16) + math.pi), 0.62 + 0.24 * math.sin(math.pi * k / 16), 0.05 + 0.405 * math.sin(math.pi * (k / 16) + math.pi)) for k in range(17)], 0.02, "rattan", 8)
    for u in (-0.26, 0.26):
        for v in (-0.2, 0.28):
            pipe([at(u * 1.1, 0, v * 1.1), at(u, 0.3, v)], 0.016, "rattan", 7)
    p = at(0, 0.27, 0.03)
    spin([(0.32, 0), (0.33, 0.03), (0.33, 0.06)], p[0], p[1], p[2], "rattan", 24)
    spin([(0.29, 0), (0.31, 0.04), (0.27, 0.1), (0.1, 0.115)], p[0], p[1] + 0.06, p[2], "canvas", 24)
    solid(x - 0.34, z - 0.34, x + 0.34, z + 0.34)


armchair(0.85, -2.7, 0.9)
armchair(2.7, -1.75, -1.9)
spin([(0.28, 0), (0.3, 0.02), (0.3, 0.05), (0.28, 0.055)], 1.75, UP + 0.4, -2.1, "teak", 28)
for k in range(3):
    a = k * math.tau / 3
    pipe([(1.75 + 0.24 * math.cos(a), UP, -2.1 + 0.24 * math.sin(a)), (1.75 + 0.14 * math.cos(a), UP + 0.4, -2.1 + 0.14 * math.sin(a))], 0.014, "teak", 7)
glassware(1.68, UP + 0.455, -2.0, "cup")
glassware(1.86, UP + 0.455, -2.2, "iced")
solid(1.52, -2.33, 1.98, -1.87)
table(0.2, -7.0, 0.72)
chair(-0.4, -7.0, math.pi / 2)
chair(0.8, -7.05, -math.pi / 2 + 0.2)
plant(-10.9, UP, -9.7, 1.5, 17, 0.45, "clay", 0.24)
solid(-11.2, -10.0, -10.6, -9.4)
plant(3.0, UP, -5.9, 1.2, 14, 0.36, "white", 0.2)
plant(-11.0, UP, -0.95, 1.2, 13, 0.3, "white", 0.19)
solid(-11.3, -1.25, -10.7, -0.65)

# Corridor to the garden: shelf with beans to take home.
box(0.32, 1.9, 2.2, L + 0.3, UP, -12.4, "teak-dark", 0.008)
for y in (0.25, 0.75, 1.25):
    box(0.3, 0.44, 2.1, L + 0.33, UP + y, -12.4, "ply", 0.003)
    for k in range(9):
        box(0.07, 0.24, 0.13, L + 0.5, UP + y + 0.012, -13.3 + k * 0.225, random.choice(("paper", "olive", "clay", "coffee")), 0.012)
solid(L, -13.55, L + 0.6, -11.25)

# Lamps over bar and tables; the game shares these places (rooms in Cafe.tsx).
LAMPS = [(-6.1, 2.35, -10.9), (0.9, 2.35, -10.9), (-10.4, 2.1, -3.2), (-10.4, 2.1, -7.2), (-7.55, 2.1, -5.0), (0.2, 2.1, -7.0), (1.75, 2.1, -2.1), (-4.0, 2.7, -4.6), (-9.2, 2.5, -16.4)]
for x, y, z in LAMPS:
    top = min(EAVES + 0.02 if -11 < z < -10 else under(x) - 0.1, under(x) - 0.1)
    pipe([(x, y + 0.24, z), (x, top, z)], 0.004, "black", 5)
    spin([(0.2, 0), (0.19, 0.03), (0.1, 0.14), (0.035, 0.18), (0.03, 0.25)], x, y, z, "rattan" if z > -9 else "iron", 26)
    spin([(0.015, -0.02), (0.05, 0.02), (0.045, 0.07), (0.02, 0.1)], x, y, z, "bulb", 16)

# ---- Garden behind ----
slab(-12.6, 0, -33, 4.0, YARD, K, "gravel")
for k in range(6):
    box(1.0, 0.03, 0.62, -9.6 + math.sin(k * 0.9) * 0.35, YARD, -19.7 - k * 1.0, "polished", 0.02)
for x0, z0, x1, z1 in ((-12.6, -33, -12.6, K), (-12.6, -33, 4.0, -33), (4.0, -33, 4.0, K)):
    long = abs(x1 - x0) > 1
    w, d = (abs(x1 - x0), 0.15) if long else (0.15, abs(z1 - z0))
    box(w, 1.7, d, (x0 + x1) / 2, 0, (z0 + z1) / 2, "wall-out", 0.008)
    box(w + 0.1, 0.06, d + 0.1, (x0 + x1) / 2, 1.7, (z0 + z1) / 2, "clay", 0.012)
    plan["walls"].append([x0, z0, x1, z1])


def umbrella(x, z, material):
    pipe([(x, YARD, z), (x, 2.75, z)], 0.024, "teak", 9)
    verts = [(x, -z, 2.75)]
    for k in range(8):
        a = k * math.tau / 8
        verts.append((x + 1.45 * math.cos(a), -z + 1.45 * math.sin(a), 2.22))
    parts.append(new_object("cloth", verts, [(0, k + 1, (k + 1) % 8 + 1) for k in range(8)], material, smooth=False))
    for k in range(8):
        a = k * math.tau / 8
        pipe([(x, 2.72, z), (x + 1.44 * math.cos(a), 2.2, z - 1.44 * math.sin(a))], 0.008, "teak", 5)
    spin([(0.26, 0), (0.24, 0.07), (0.05, 0.1)], x, YARD, z, "polished", 18)


old, spots = UP, [(-6.2, -21.9, "canvas"), (-1.6, -22.3, "clay"), (-10.0, -28.3, "clay"), (-5.0, -28.6, "canvas"), (0.6, -28.0, "canvas")]
for x, z, m in spots:
    umbrella(x, z, m)
    spin([(0.42, 0), (0.43, 0.01), (0.43, 0.035), (0.42, 0.04)], x, 0.74, z, "teak", 30)
    glassware(x + 0.22, 0.78, z + 0.1, "iced")
    glassware(x - 0.2, 0.78, z - 0.12, "cup")
    solid(x - 0.36, z - 0.36, x + 0.36, z + 0.36)
    for k in range(3):
        a = k * math.tau / 3 + x
        px, pz = x + 0.85 * math.cos(a), z + 0.85 * math.sin(a)
        box(0.42, 0.05, 0.42, px, 0.45, pz, "teak", 0.012, -a)
        for u in (-0.16, 0.16):
            for v in (-0.16, 0.16):
                box(0.035, 0.43, 0.035, px + u, YARD, pz + v, "iron", 0.003)
        solid(px - 0.2, pz - 0.2, px + 0.2, pz + 0.2)
for x, z in ((-12.0, -20.0), (-12.0, -26.5), (-12.0, -32.4), (3.4, -20.0), (3.4, -26.5), (3.4, -32.4)):
    pipe([(x, 0, z), (x, 3.3, z)], 0.03, "iron", 8)
for a, b in (((-12.0, -20.0), (3.4, -26.5)), ((-12.0, -26.5), (3.4, -20.0)), ((-12.0, -26.5), (3.4, -32.4)), ((-12.0, -32.4), (3.4, -26.5))):
    line = []
    for k in range(25):
        t = k / 24
        p = (a[0] + (b[0] - a[0]) * t, 3.28 - math.sin(math.pi * t) * 0.55, a[1] + (b[1] - a[1]) * t)
        line.append(p)
        if k % 2:
            spin([(0.012, 0), (0.028, 0.02), (0.022, 0.05), (0.008, 0.06)], p[0], p[1] - 0.065, p[2], "bulb", 8)
    pipe(line[::3], 0.005, "black", 4)
for x, z, n, turn in ((-11.9, -23.2, 4.4, True), (-4.2, -32.4, 9.0, False), (3.3, -23.2, 4.4, True)):
    trough(x, z, n, turn)

# ---- Parking yard ----
slab(4.3, 0, -22, 18.5, YARD, 6.75, "paving")
for x0, z0, x1, z1 in ((18.5, -22, 18.5, 2.6), (4.0, -22, 18.5, -22)):
    long = abs(x1 - x0) > 1
    w, d = (abs(x1 - x0), 0.16) if long else (0.16, abs(z1 - z0))
    box(w, 2.1, d, (x0 + x1) / 2, 0, (z0 + z1) / 2, "wall-out", 0.008)
    box(w + 0.1, 0.07, d + 0.1, (x0 + x1) / 2, 2.1, (z0 + z1) / 2, "clay", 0.012)
    plan["walls"].append([x0, z0, x1, z1])
# Bays for cars along the shop, for scooters under a roof on the other side.
for k in range(5):
    slab(4.75, YARD, -20.2 + k * 2.5 - 0.05, 9.5, YARD + 0.006, -20.2 + k * 2.5 + 0.05, "line")
    if k < 4:
        box(0.14, 0.11, 1.7, 5.1, YARD, -18.95 + k * 2.5, "polished", 0.03)
for k in range(24):
    slab(16.1, YARD, -20.0 + k * 0.9 - 0.03, 18.2, YARD + 0.006, -20.0 + k * 0.9 + 0.03, "line")
slab(16.04, YARD, -20.03, 16.1, YARD + 0.006, 0.73, "line")
for z in (-20.2, -15.0, -9.8, -4.6, 0.8):
    box(0.09, 2.7, 0.09, 18.25, 0, z, "iron", 0.006)
    beam((18.25, 2.7, z), (15.7, 2.98, z), 0.07, 0.1, "iron")
    plan["boxes"].append([18.2, round(z - 0.05, 2), 18.3, round(z + 0.05, 2)])
ridges = 150
verts, faces = [], []
for i in range(ridges + 1):
    z = -20.6 + 21.8 * i / ridges
    lift = 0.03 if i % 2 else 0.0
    verts += [(18.42, -z, 2.76 + lift), (15.5, -z, 3.08 + lift)]
faces = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(ridges)]
sheet = new_object("sheet", verts, faces, "tin", smooth=False)
parts.append(sheet)
for z in (-17.5, -12.4, -7.2, -1.9):
    box(0.07, 0.05, 1.2, 17.0, 2.78, z, "white", 0.01)
    box(0.04, 0.02, 1.15, 17.0, 2.765, z, "bulb", 0.006)
# The attendant's post, and a sign you can see from the street.
box(1.3, 2.3, 1.3, 17.6, YARD, 3.6, "gate", 0.012)
box(1.0, 0.9, 0.03, 17.6, 1.1, 4.26, "pane", 0.004)
box(0.03, 0.9, 1.0, 16.94, 1.1, 3.6, "pane", 0.004)
box(1.7, 0.08, 1.7, 17.6, 2.33, 3.6, "iron", 0.012)
solid(16.95, 2.95, 18.25, 4.25)
pipe([(5.0, 0, 5.6), (5.0, 3.5, 5.6)], 0.045, "iron", 10)
box(0.9, 0.9, 0.08, 5.0, 2.7, 5.6, "blue", 0.02)
solid(4.92, 5.52, 5.08, 5.68)
trough(4.65, 0.9, 3.4, True)

# Shell and contents apart: from far away nobody sees the cups.
shell, inside = [], []
for o in parts:
    names = {m.name for m in o.data.materials}
    big = max(o.dimensions) > 2.0 or names & {"roof", "board", "wall-out", "paving", "line"}
    (shell if big else inside).append(o)
objects = [join("shell", shell), join("things", inside)]

if "preview" in sys.argv:
    for x, y, z in LAMPS:
        lamp = bpy.data.objects.new("l", bpy.data.lights.new("l", "POINT"))
        lamp.data.energy, lamp.data.shadow_soft_size, lamp.data.color = 60, 0.15, (1, 0.78, 0.52)
        lamp.location = (x, -z, y - 0.15)
        scene.collection.objects.link(lamp)
    # eye and target as x, height, z
    views = {"street": ((3, 2.2, 17), (0, 2.6, 0)), "hall": ((-4, 1.75, -0.2), (-4.4, 1.7, -11)), "bar": ((-3.4, 1.7, -7.6), (-2.6, 1.6, -12)), "seats": ((-1.5, 1.8, -9.4), (-9.5, 1.2, -2.5)), "garden": ((-9.6, 1.7, -19.3), (-3, 1.2, -28)), "parking": ((12.5, 1.8, 8.5), (12, 1.2, -10))}
    wanted = [a for a in sys.argv if a in views] or list(views)
    flip = lambda p: (p[0], -p[2], p[1])  # noqa: E731
    for name in wanted:
        preview(f"assets/build/cafe/{name}.png", flip(views[name][0]), flip(views[name][1]), 20, (960, 600))
else:
    export(objects, os.path.abspath("assets/build/cafe/cafe.glb"))
    with open("src/game/cafe-plan.json", "w") as f:
        json.dump(plan, f, separators=(",", ":"))
    print("plan", len(plan["walls"]), "walls", len(plan["boxes"]), "boxes")
