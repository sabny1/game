"""The player's house on Jalan Besar Ijen: two floors, a garage for the coupe and the
motorbike, and a pool behind it.

Written in the game's directions: x to the right as seen from the street, y up,
z towards the street, metres from the middle of the plot. Also writes the floor
plans that the game uses for walking, one for each floor.

    blender -b --factory-startup -P scripts/blender/home.py [-- preview [names]]
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import UP, ball, blob, box, bpy, cloth, door, export, frame, join, parts, pipe, plan, plant, preview, rounded_box, scene, slab, solid, spin, wall  # noqa: E402

random.seed(11)
PX, PZ = 13.0, 17.0  # half the plot
LID = 3.10  # ceiling downstairs
UP2 = 3.42  # floor upstairs
LID2 = 6.30
ROOF = 6.72
YARD = 0.03
STAIR = dict(x0=3.62, x1=4.94, z0=4.4, z1=-0.6)  # climbs from z0 to z1


def block(x0, z0, x1, z1):
    """Something thin that stops people, such as closed glass."""
    plan["walls"].append([round(v, 3) for v in (x0, z0, x1, z1)])


def pane(a, b, y0, y1, c, along="x", bars=0, rails=(), shut=True):
    """Glass from floor to ceiling in thin black metal."""
    frame(a, b, y0, y1, c, along, bars, rails, "black", True, 0.045)
    if shut:
        block(*((a, c, b, c) if along == "x" else (c, a, c, b)))


def fence(points, y, high=1.0):
    """A glass balustrade with a slim steel rail."""
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        block(x0, z0, x1, z1)
        long = math.hypot(x1 - x0, z1 - z0)
        turn = math.atan2(-(z1 - z0), x1 - x0)
        box(long, high - 0.06, 0.014, (x0 + x1) / 2, y + 0.03, (z0 + z1) / 2, "pane", 0.002, turn)
        box(long, 0.03, 0.045, (x0 + x1) / 2, y + high - 0.03, (z0 + z1) / 2, "steel", 0.006, turn)
        for k in range(max(2, round(long / 1.5)) + 1):
            t = k / max(2, round(long / 1.5))
            box(0.04, 0.12, 0.05, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, "steel", 0.006, turn)


def cushion(w, h, d, x, y, z, m, turn=0.0, tilt=0.0):
    box(w, h, d, x, y, z, m, min(w, h, d) * 0.4, turn, tilt, 4)


def local(x, z, turn):
    c, s = math.cos(turn), math.sin(turn)
    return lambda u, v: (x + c * u + s * v, z - s * u + c * v)


def footprint(x, z, turn, w, d):
    c, s = abs(math.cos(turn)), abs(math.sin(turn))
    a, b = (w * c + d * s) / 2, (w * s + d * c) / 2
    solid(x - a, z - b, x + a, z + b)


# ---- Shell, ground floor ----
W, BACK, FRONT, GF = 12.0, -6.0, 5.5, 7.5
slab(-W, 0, BACK, 5, UP, FRONT, "marble")
slab(5, 0, BACK, W, UP, 0.5, "marble")
slab(5, 0, 0.5, W, YARD, GF + 0.1, "cement")
OUT, IN = "wall-out", "wall-in"
T = dict(thick=0.2, top=LID + 0.02)
wall(-W, FRONT, 5, FRONT, OUT, IN, [(-11, -4.4, 0.05, 2.75), (0.9, 2.7, 0, 2.75)], **T)
plan["walls"] = plan["walls"][:0]
block(-W, FRONT, 0.9, FRONT)
block(2.7, FRONT, 5, FRONT)
wall(-W, BACK, W, BACK, IN, OUT, [(-11.4, -2.6, 0.05, 2.85), (-1.6, 4.4, 0.05, 2.85), (6.2, 10.8, 1.05, 2.3)], **T)
# Behind: two glass fronts that stand open to the terrace.
plan["walls"] = plan["walls"][:2]
block(-W, BACK, -8.4, BACK)
block(-5.4, BACK, 0.2, BACK)
block(2.4, BACK, W, BACK)
wall(-W, BACK, -W, FRONT, IN, OUT, [(-4.6, -1.4, 1.6, 2.7)], **T)
wall(5, 0.5, 5, GF, "wall-in", "wall-in", [], **T)
wall(5, BACK, 5, 0.5, "wall-in", "wall-in", [(-5.1, -1.1, 0, 2.75)], **T)
wall(5, 0.5, W, 0.5, "wall-in", "wall-in", [(9.6, 10.55, 0, 2.2)], **T)
wall(W, BACK, W, GF, OUT, IN, [(-4.4, -2.0, 1.15, 2.3)], **T)
wall(5, GF, W, GF, "charcoal", "wall-in", [(5.5, 11.5, 0, 2.62)], **T)

pane(-11, -4.4, 0.05, 2.75, FRONT, bars=3, shut=False)
pane(-11.4, -8.4, 0.05, 2.85, BACK, bars=1, shut=False)
pane(-5.4, -2.6, 0.05, 2.85, BACK, bars=1, shut=False)
frame(-8.4, -5.4, 0.05, 2.85, BACK, glass=False, paint="black", wide=0.045)
pane(-1.6, 0.2, 0.05, 2.85, BACK, bars=0, shut=False)
pane(2.4, 4.4, 0.05, 2.85, BACK, bars=0, shut=False)
frame(0.2, 2.4, 0.05, 2.85, BACK, glass=False, paint="black", wide=0.045)
# The open leaves, pushed behind the fixed ones.
for a, b in ((-8.5, -11.3), (2.45, 4.35)):
    pane(min(a, b) + 0.1, max(a, b), 0.08, 2.8, BACK + 0.13, bars=0, shut=False)
frame(-4.6, -1.4, 1.6, 2.7, -W, along="z", bars=1, paint="black")
frame(6.2, 10.8, 1.05, 2.3, BACK, bars=2, paint="black")
frame(-4.4, -2.0, 1.15, 2.3, W, along="z", bars=1, paint="black")
frame(9.6, 10.55, 0, 2.2, 0.5, glass=False)
frame(5.5, 11.5, 0, 2.62, GF, glass=False, paint="black", wide=0.08)
frame(0.9, 2.7, 0, 2.75, FRONT, glass=False, paint="teak-dark", wide=0.08)
door(9.64, 0.6, math.radians(-88), 0.88)
# A tall front door of teak planks, wide open against the wall, and a glass strip beside it.
turn = math.radians(97)
at = local(0.98, FRONT - 0.06, turn)
block(0.98, FRONT - 0.06, *at(1.45, 0))
for k in range(9):
    box(0.158, 2.6, 0.05, *(lambda p: (p[0], 0.13, p[1]))(at(0.085 + k * 0.16, 0)), "teak", 0.006, turn)
px, pz = at(1.3, 0.05)
pipe([(px, 0.8, pz), (px, 2.0, pz)], 0.016, "brass", 10)
pane(2.32, 2.64, 0.05, 2.68, FRONT, shut=False)
block(2.3, FRONT, 2.7, FRONT)

# Ceiling with a recess of warm light along its edge, above the living room and hall.
slab(-W, LID, BACK, STAIR["x0"], UP2 - 0.02, FRONT, "ceiling")
slab(STAIR["x0"], LID, BACK, 5, UP2 - 0.02, STAIR["z1"], "ceiling")
slab(STAIR["x0"], LID, STAIR["z0"], 5, UP2 - 0.02, FRONT, "ceiling")
slab(5, LID, BACK, W, UP2 - 0.02, GF, "ceiling")
for x0, z0, x1, z1 in ((-11.6, -5.6, -2.2, -5.5), (-11.6, 5.0, -2.2, 5.1), (-11.6, -5.6, -11.5, 5.1), (-2.3, -5.6, -2.2, 5.1), (-1.4, -5.6, 4.6, -5.5), (5.5, -5.5, 11.6, -5.4)):
    slab(x0, LID - 0.035, z0, x1, LID - 0.012, z1, "bulb")
# Downlights.
for x in (-10, -7, -4, 0.2, 2.6):
    for z in (-4.2, -1, 2.2):
        if x > 2 and z > -1.5:
            continue
        spin([(0.055, 0), (0.06, 0.012)], x, LID - 0.013, z, "bulb", 14)

# ---- Stairs ----
steps, rise = 19, (UP2 - UP) / 19
run = (STAIR["z0"] - STAIR["z1"]) / steps
for k in range(steps):
    z = STAIR["z0"] - (k + 0.5) * run
    box(STAIR["x1"] - STAIR["x0"] - 0.06, 0.06, run + 0.05, (STAIR["x0"] + STAIR["x1"]) / 2, UP + (k + 1) * rise - 0.06, z, "teak", 0.01)
    slab(STAIR["x1"] - 0.02, UP + (k + 1) * rise - 0.1, z - 0.12, STAIR["x1"] + 0.0, UP + (k + 1) * rise - 0.085, z + 0.12, "bulb")
# One steel beam carries them; glass keeps people on them.
long = math.hypot(steps * run, steps * rise)
beam = rounded_box((0.16, long, 0.24), ((STAIR["x0"] + STAIR["x1"]) / 2, -(STAIR["z0"] + STAIR["z1"]) / 2, (UP + UP2) / 2 - 0.16), "charcoal", 0.01, (math.atan2(steps * rise, steps * run), 0, 0))
parts.append(beam)
verts = [(STAIR["x0"] + 0.02, -z, y) for z, y in ((STAIR["z0"], UP + 0.12), (STAIR["z1"], UP2 + 0.05), (STAIR["z1"], UP2 + 0.95), (STAIR["z0"], UP + 1.02))]
from shapes import new_object  # noqa: E402

parts.append(new_object("glass", verts, [(0, 1, 2, 3)], "pane", smooth=False))
pipe([(STAIR["x0"] + 0.02, UP + 1.03, STAIR["z0"]), (STAIR["x0"] + 0.02, UP2 + 0.96, STAIR["z1"])], 0.022, "steel", 10)
block(STAIR["x0"], STAIR["z0"], STAIR["x0"], STAIR["z1"])
block(STAIR["x0"], STAIR["z1"], 5, STAIR["z1"])

# ---- Living room ----
split = [len(parts)]


def lounge(x, z, turn, sections, fabric="linen", base=UP, corner=0):
    """A low sofa of `sections` seats. Turn 0 faces +z. `corner` adds a chaise at one end."""
    at = local(x, z, turn)
    wide = 0.86
    whole = sections * wide

    def put(w, h, d, u, y, v, m, bevel=0.03, tilt=0.0):
        px, pz = at(u, v)
        box(w, h, d, px, base + y, pz, m, bevel, turn, tilt, 3)

    put(whole + 0.36, 0.16, 0.98, 0, 0.1, 0, "moss" if fabric == "sofa" else fabric, 0.04)
    for u in (-whole / 2 + 0.1, whole / 2 - 0.1):
        for v in (-0.36, 0.36):
            put(0.05, 0.1, 0.05, u, 0, v, "black", 0.006)
    put(whole + 0.36, 0.52, 0.2, 0, 0.22, -0.4, fabric, 0.07)
    for s in (-1, 1):
        if s != corner:
            put(0.2, 0.38, 0.98, s * (whole / 2 + 0.09), 0.2, 0, fabric, 0.07)
    for k in range(sections):
        u = (k - (sections - 1) / 2) * wide
        px, pz = at(u, 0.09)
        cushion(wide - 0.012, 0.2, 0.8, px, base + 0.25, pz, fabric, turn)
        px, pz = at(u, -0.24)
        cushion(wide - 0.04, 0.42, 0.2, px, base + 0.42, pz, fabric, turn, 0.2)
    footprint(x, z, turn, whole + 0.4, 1.0)
    if corner:
        u = corner * (whole / 2 - wide / 2)
        put(wide + 0.02, 0.16, 0.9, u, 0.1, 0.9, fabric, 0.04)
        px, pz = at(u, 0.92)
        cushion(wide - 0.012, 0.2, 0.9, px, base + 0.25, pz, fabric, turn)
        footprint(px, pz, turn, wide, 0.9)


def armchair(x, z, turn, m="moss", base=UP):
    at = local(x, z, turn)
    px, pz = at(0, 0)
    spin([(0.03, 0), (0.24, 0.012), (0.24, 0.02), (0.03, 0.035), (0.028, 0.26)], px, base, pz, "black", 26)
    box(0.72, 0.16, 0.7, px, base + 0.26, pz, m, 0.07, turn, 0, 4)
    cushion(0.58, 0.14, 0.58, *(lambda p: (p[0], base + 0.36, p[1]))(at(0, 0.05)), m, turn)
    for k in range(9):
        a = math.pi * (0.02 + 0.96 * k / 8)
        px, pz = at(math.cos(a) * 0.35, -math.sin(a) * 0.32 + 0.02)
        high = 0.3 + 0.2 * math.sin(a) ** 0.7
        box(0.17, high, 0.12, px, base + 0.36, pz, m, 0.055, turn - a + math.pi / 2, 0, 4)
    footprint(x, z, turn, 0.8, 0.8)


def low_table(x, z, w, d, high=0.34, base=UP, top="marble"):
    box(w, 0.035, d, x, base + high - 0.035, z, top, 0.012)
    for u in (-1, 1):
        box(0.03, high - 0.035, d * 0.78, x + u * w * 0.4, base, z, "black", 0.006)
    solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2)


def rug(x, z, w, d, m, base=UP):
    box(w, 0.014, d, x, base, z, m, 0.005)


def floor_lamp(x, z, base=UP):
    spin([(0.15, 0), (0.15, 0.02), (0.012, 0.03)], x, base, z, "black", 24)
    pipe([(x, base, z), (x, base + 1.5, z), (x + 0.1, base + 1.72, z), (x + 0.42, base + 1.74, z)], 0.011, "black", 8)
    spin([(0.15, 0), (0.13, 0.1), (0.04, 0.17), (0.012, 0.19)], x + 0.44, base + 1.52, z, "black", 24)
    spin([(0.05, 0), (0.06, 0.05), (0.03, 0.09)], x + 0.44, base + 1.53, z, "bulb", 14)


def picture(x, y, z, w, h, along, paint, edge="black"):
    """A canvas on the wall. `along` is the axis it runs along."""
    a, b = (w, 0.03) if along == "x" else (0.03, w)
    box(a, h, b, x, y, z, edge, 0.004)
    s = 1 if (z < 0 if along == "x" else x < 0) else -1
    if along == "x":
        box(w - 0.05, h - 0.05, 0.012, x, y + 0.025, z + s * 0.014, paint, 0.002)
    else:
        box(0.012, h - 0.05, w - 0.05, x + s * 0.014, y + 0.025, z, paint, 0.002)


rug(-7.3, -0.6, 5.4, 4.2, "cream")
lounge(-7.3, 1.35, math.pi, 4, "linen", corner=-1)
armchair(-9.6, -2.3, 0.6)
armchair(-5.0, -2.5, -0.5)
low_table(-7.6, -0.6, 1.5, 0.8)
low_table(-6.5, -1.0, 0.7, 0.7, 0.42, top="teak")
box(0.3, 0.03, 0.22, -7.9, UP + 0.34, -0.55, "charcoal", 0.004, 0.2)
box(0.26, 0.025, 0.19, -7.9, UP + 0.37, -0.55, "cream", 0.004, 0.05)
spin([(0.05, 0), (0.09, 0.06), (0.075, 0.16), (0.035, 0.22), (0.04, 0.25)], -7.25, UP + 0.34, -0.75, "white", 26)
for k in range(5):
    a = k * 1.3
    pipe([(-7.25, UP + 0.55, -0.75), (-7.25 + math.cos(a) * 0.08, UP + 0.8, -0.75 + math.sin(a) * 0.08), (-7.25 + math.cos(a) * 0.2, UP + 0.95, -0.75 + math.sin(a) * 0.2)], 0.004, "leafy", 5)
    blob(-7.25 + math.cos(a) * 0.2, UP + 0.96, -0.75 + math.sin(a) * 0.2, 0.05, 0.04, 0.05, "leafy")
for x, m, t in ((-8.7, "batik", 0.2), (-6.1, "moss", -0.15)):
    cushion(0.46, 0.42, 0.14, x, UP + 0.5, 1.42, m, math.pi + t, 0.3)
floor_lamp(-10.6, 2.0)
# The wall on the left: stone cladding, a long low cabinet and a big television.
slab(-W + 0.1, UP, -1.0, -W + 0.16, LID, 3.4, "clad")
box(0.42, 0.36, 3.6, -11.6, UP + 0.12, 1.2, "teak-dark", 0.012)
for z in (0.0, 1.2, 2.4):
    box(0.012, 0.3, 1.14, -11.385, UP + 0.15, z, "teak", 0.004)
solid(-W, -0.65, -11.36, 3.05)
box(0.05, 0.98, 1.72, -11.78, UP + 0.85, 1.2, "black", 0.01)
box(0.1, 0.09, 1.1, -11.62, UP + 0.485, 1.2, "black", 0.02)
plant(-11.35, UP, 4.7, 1.5, 17, 0.45, "charcoal", 0.24)
solid(-11.7, 4.35, -11.0, 5.05)
# Bookshelf as a screen between living room and hall.
for z in (1.0, 2.0, 3.0, 4.0, 5.0):
    box(0.34, 2.6, 0.035, -2.0, UP, z, "teak-dark", 0.004)
for k, y in enumerate((0.04, 0.55, 1.06, 1.57, 2.08, 2.56)):
    box(0.34, 0.035, 4.03, -2.0, UP + y, 3.0, "teak-dark", 0.004)
solid(-2.2, 0.98, -1.8, 5.02)
for y in (0.075, 0.585, 1.095, 1.605, 2.115):
    for bay in range(4):
        z, end = 1.06 + bay, 1.9 + bay
        kind = random.random()
        if kind < 0.22:
            spin([(0.05, 0), (0.1, 0.07), (0.085, 0.17), (0.04, 0.23), (0.05, 0.26)], -2.0, UP + y, z + 0.42, random.choice(["white", "charcoal", "clay", "brass"]), 22)
            continue
        if kind < 0.32:
            plant(-2.0, UP + y - 0.05, z + 0.45, 0.02, 7, 0.1, "white", 0.06)
            continue
        while z < end - random.random() * 0.35:
            thick = random.uniform(0.018, 0.042)
            box(random.uniform(0.15, 0.2), random.uniform(0.2, 0.3), thick, -2.0, UP + y, z + thick / 2, random.choice(["paper", "cream", "charcoal", "blue", "red", "white", "olive", "teak", "linen"]), 0.003)
            z += thick + 0.002
# Curtains beside the big windows.
for x0, x1 in ((-11.6, -10.9), (-4.5, -3.8)):
    cloth(x0, x1, UP + 0.02, LID - 0.04, FRONT - 0.3, "linen", 8)
for x0, x1 in ((-11.8, -11.3), (-2.7, -2.2)):
    cloth(x0, x1, UP + 0.02, LID - 0.04, BACK + 0.34, "linen", 7)

# ---- Hall ----
box(1.3, 0.05, 0.36, 0.0, UP + 0.78, 5.1, "teak", 0.01)
for x in (-0.55, 0.55):
    box(0.04, 0.78, 0.3, x, UP, 5.1, "black", 0.005)
solid(-0.68, 4.9, 0.68, 5.3)
spin([(0.42, 0), (0.44, 0.012), (0.44, 0.03), (0.42, 0.035)], 0, 0, 0, "brass", 48)
mirror = parts.pop()
mirror.rotation_euler, mirror.location = (math.pi / 2, 0, 0), (0.0, -5.38, UP + 1.55)
parts.append(mirror)
spin([(0.055, 0), (0.09, 0.08), (0.06, 0.2), (0.075, 0.24)], -0.4, UP + 0.83, 5.1, "clay", 24)
for k, m in enumerate(("black", "white", "olive")):
    box(0.1, 0.1, 0.27, 0.05 + k * 0.17, UP + 0.02, 5.1, m, 0.04, 0.06 * k, 0, 3)
rug(1.8, 4.3, 1.5, 1.0, "charcoal")

# ---- Dining ----
DX, DZ = 1.2, -3.4
box(2.7, 0.05, 1.05, DX, UP + 0.7, DZ, "teak", 0.016)
for u in (-0.95, 0.95):
    box(0.07, 0.7, 0.8, DX + u, UP, DZ, "black", 0.01)
solid(DX - 1.35, DZ - 0.52, DX + 1.35, DZ + 0.52)


def chair(x, z, turn, m="linen", base=UP, high=0.46):
    at = local(x, z, turn)

    def put(w, h, d, u, y, v, paint, bevel=0.01, tilt=0.0):
        px, pz = at(u, v)
        box(w, h, d, px, base + y, pz, paint, bevel, turn, tilt)

    for u in (-0.2, 0.2):
        for v in (-0.19, 0.19):
            put(0.03, high - 0.04, 0.03, u, 0, v, "black", 0.004)
    put(0.48, 0.07, 0.48, 0, high - 0.05, 0, m, 0.03)
    put(0.46, 0.34, 0.06, 0, high + 0.08, -0.22, m, 0.028, 0.16)
    for u in (-0.2, 0.2):
        put(0.025, 0.2, 0.025, u, high - 0.02, -0.21, "black", 0.004, 0.1)
    footprint(x, z, turn, 0.46, 0.46)


for k in range(3):
    x = DX - 0.85 + k * 0.85
    chair(x, DZ + 0.78, math.pi + random.uniform(-0.1, 0.1))
    chair(x, DZ - 0.78, random.uniform(-0.1, 0.1))
spin([(0.13, 0), (0.24, 0.06), (0.23, 0.065), (0.12, 0.014)], DX, UP + 0.75, DZ, "charcoal", 30)
for k, (dx, dz) in enumerate(((0, 0.07), (0.09, -0.02), (-0.08, -0.03), (0.01, -0.09))):
    blob(DX + dx, UP + 0.83, DZ + dz, 0.05, 0.047, 0.05, "fruit" if k % 2 else "banana")
for u in (-0.8, 0, 0.8):
    pipe([(DX + u, LID, DZ), (DX + u, UP + 1.78, DZ)], 0.005, "black", 5)
    spin([(0.15, 0), (0.14, 0.08), (0.05, 0.18), (0.02, 0.2)], DX + u, UP + 1.6, DZ, "rattan", 26)
    spin([(0.05, 0), (0.055, 0.04), (0.02, 0.08)], DX + u, UP + 1.61, DZ, "bulb", 14)

# ---- Kitchen ----
KY = UP + 0.86
box(0.62, 0.84, 5.7, 11.62, UP + 0.02, -2.9, "charcoal", 0.004)
box(0.66, 0.04, 5.76, 11.6, KY, -2.9, "marble", 0.006)
box(4.9, 0.84, 0.62, 8.8, UP + 0.02, -5.6, "charcoal", 0.004)
box(5.0, 0.04, 0.66, 8.8, KY, -5.58, "marble", 0.006)
solid(6.3, BACK, W, -5.24)
solid(11.26, BACK, W, 0.02)
for k in range(8):
    box(0.012, 0.8, 0.008, 6.6 + k * 0.6, UP + 0.04, -5.285, "black", 0.001)
for k in range(9):
    box(0.008, 0.8, 0.012, 11.305, UP + 0.04, -5.3 + k * 0.6, "black", 0.001)
# Island with stools, hob and hood.
box(2.6, 0.84, 0.95, 8.4, UP + 0.02, -2.7, "teak", 0.006)
box(2.86, 0.045, 1.1, 8.4, KY, -2.7, "marble", 0.008)
solid(6.97, -3.25, 9.83, -2.15)
box(0.6, 0.008, 0.5, 11.6, KY + 0.04, -3.2, "black", 0.003)
for dx, dz in ((-0.13, -0.11), (0.13, -0.11), (-0.13, 0.12), (0.13, 0.12)):
    spin([(0.075, 0), (0.078, 0.004)], 11.6 + dx, KY + 0.048, -3.2 + dz, "iron", 24)
box(0.5, 0.08, 0.8, 11.65, UP + 1.65, -3.2, "steel", 0.01)
box(0.28, 1.2, 0.3, 11.76, UP + 1.73, -3.2, "steel", 0.006)
spin([(0.1, 0), (0.12, 0.02), (0.12, 0.12), (0.03, 0.14), (0.02, 0.165)], 11.5, KY + 0.05, -3.08, "steel", 26)
box(0.5, 0.012, 0.4, 8.2, KY + 0.035, -5.56, "iron", 0.04)
pipe([(8.2, KY, -5.82), (8.2, KY + 0.36, -5.82), (8.2, KY + 0.4, -5.72), (8.2, KY + 0.34, -5.6)], 0.014, "black", 10)
for x in (7.6, 8.4, 9.2):
    spin([(0.2, 0), (0.2, 0.015), (0.025, 0.03), (0.02, 0.62)], x, UP, -1.75, "black", 24)
    spin([(0.17, 0), (0.18, 0.03), (0.17, 0.07)], x, UP + 0.62, -1.75, "teak", 26)
    solid(x - 0.18, -1.93, x + 0.18, -1.57)
for x in (7.7, 9.1):
    pipe([(x, LID, -2.7), (x, UP + 1.95, -2.7)], 0.005, "black", 5)
    spin([(0.11, 0), (0.11, 0.2), (0.02, 0.22)], x, UP + 1.75, -2.7, "black", 24)
    spin([(0.08, 0.002), (0.08, 0.01)], x, UP + 1.75, -2.7, "bulb", 18)
# Tall fridge and oven wall against the garage.
for x0, m in ((5.62, "steel"), (6.42, "steel"), (7.24, "charcoal"), (8.04, "charcoal"), (8.84, "charcoal")):
    box(0.78, 2.3, 0.66, x0 + 0.01, UP + 0.02, 0.06, m, 0.008)
    box(0.02, 0.9, 0.03, x0 + 0.3, UP + 0.9, -0.3, "black", 0.004)
box(0.6, 0.46, 0.02, 7.25, UP + 1.0, -0.29, "black", 0.006)
box(0.6, 0.34, 0.02, 7.25, UP + 1.52, -0.29, "black", 0.006)
solid(5.2, -0.3, 9.24, 0.4)
for k in range(4):
    box(0.24 - k * 0.02, 0.035, 0.3 - k * 0.03, 8.9, KY + 0.045 + k * 0.035, -2.75, ["paper", "olive", "red", "cream"][k], 0.004, k * 0.2)
spin([(0.09, 0), (0.17, 0.09), (0.16, 0.09), (0.08, 0.012)], 7.9, KY + 0.045, -2.7, "white", 28)
for dx, dz in ((0.03, 0.03), (-0.05, 0.0), (0.02, -0.06)):
    blob(7.9 + dx, KY + 0.12, -2.7 + dz, 0.045, 0.04, 0.045, "gas")
# Espresso machine and jars.
box(0.36, 0.34, 0.34, 11.56, KY + 0.04, -4.6, "machine", 0.03)
box(0.3, 0.02, 0.2, 11.4, KY + 0.06, -4.6, "black", 0.004)
for k in range(4):
    spin([(0.05, 0), (0.052, 0.13), (0.045, 0.15)], 11.7, KY + 0.04, -1.1 + k * 0.14, ["white", "charcoal", "teak", "white"][k], 18)
# Shelves above the sink.
for y in (1.55,):
    box(1.2, 0.04, 0.26, 11.2, UP + 2.45, -5.8, "teak", 0.006)

# ---- Garage ----
box(3.0, 0.03, 0.42, 7.2, YARD + 0.86, 0.86, "ply", 0.006)
box(2.96, 0.84, 0.38, 7.2, YARD, 0.84, "charcoal", 0.006)
for k in range(5):
    box(0.56, 0.24, 0.01, 6.0 + k * 0.6, YARD + 0.56, 1.036, "red" if k in (1, 2) else "charcoal", 0.006)
    box(0.2, 0.02, 0.02, 6.0 + k * 0.6, YARD + 0.72, 1.05, "steel", 0.005)
solid(5.7, 0.55, 8.72, 1.08)
box(2.9, 1.0, 0.02, 7.2, YARD + 1.1, 0.62, "ply", 0.004)
for k in range(12):
    h = 0.18 + (k * 7 % 5) * 0.05
    box(0.022, h, 0.014, 6.0 + k * 0.21, YARD + 1.9 - h, 0.645, "steel", 0.004)
    box(0.034, 0.1, 0.022, 6.0 + k * 0.21, YARD + 1.86, 0.65, "red" if k % 3 else "black", 0.006)
box(0.36, 0.16, 0.2, 6.4, YARD + 0.89, 0.86, "red", 0.02)
for k, m in enumerate(("yellow", "white", "blue")):
    spin([(0.045, 0), (0.045, 0.2), (0.018, 0.24), (0.018, 0.26)], 7.9 + k * 0.13, YARD + 0.89, 0.86, m, 16)


def tyre(x, y, z, r=0.33, wide=0.24, flat=True):
    bpy.ops.mesh.primitive_torus_add(location=(x, -z, y), rotation=(0, 0, 0) if flat else (0, math.pi / 2, 0), major_radius=r - wide * 0.36, minor_radius=wide * 0.42, major_segments=40, minor_segments=14)
    bpy.context.object.data.materials.append(bpy.data.materials["rubber-black"])
    parts.append(bpy.context.object)


for k in range(4):
    tyre(11.45, YARD + 0.12 + k * 0.215, 1.05)
solid(11.1, 0.7, 11.85, 1.42)


def helmet(x, y, z, m, turn):
    blob(x, y + 0.13, z, 0.125, 0.13, 0.15, m, (0, 0, turn))
    parts.append(ball((x + math.sin(turn) * 0.045, -(z + math.cos(turn) * 0.045), y + 0.12), (0.115, 0.125, 0.075), "black", (0, 0, turn)))


box(0.28, 0.03, 1.4, 5.25, YARD + 1.62, 3.6, "teak", 0.006)
helmet(5.27, YARD + 1.65, 3.1, "black", 1.6)
helmet(5.27, YARD + 1.65, 3.55, "white", 1.4)
helmet(5.27, YARD + 1.65, 4.0, "red", 1.75)
for x in (6.4, 8.5, 10.6):
    slab(x - 0.06, LID - 0.05, 1.4, x + 0.06, LID - 0.02, 6.9, "bulb")
# Thin lines of paint for two bays: the car on the right, the motorbike on the left.
for x in (7.35,):
    slab(x - 0.04, YARD, 1.4, x + 0.04, YARD + 0.004, 7.0, "line")
box(6.0, 0.24, 0.3, 8.5, 2.62, GF + 0.0, "black", 0.02)

ground, plan["walls"] = plan["walls"], []
furniture, plan["boxes"] = plan["boxes"], []

# ---- Shell, upper floor ----
split.append(len(parts))
U = dict(thick=0.2, bottom=LID + 0.01, top=LID2)
for x0, z0, x1, z1, m in ((-W, BACK, -2, 0.8, "teak-floor"), (-W, 0.8, -2, FRONT, "marble"), (-2, BACK, STAIR["x0"], FRONT, "teak-floor"), (STAIR["x0"], BACK, 5, STAIR["z1"], "teak-floor"), (STAIR["x0"], STAIR["z0"], 5, FRONT, "teak-floor"), (5, BACK, W, GF, "teak-floor")):
    slab(x0, UP2 - 0.02, z0, x1, UP2, z1, m)
Y = lambda h: UP2 + h  # noqa: E731


def upper(x0, z0, x1, z1, inside, outside, openings=(), solid_=True):
    """Openings here name heights above the upper floor; only those marked open can be walked through."""
    before = len(plan["walls"])
    wall(x0, z0, x1, z1, inside, outside, [(a, b, Y(s), Y(h)) for a, b, s, h, *_ in openings], **U)
    del plan["walls"][before:]
    lengthwise = abs(x1 - x0) > abs(z1 - z0)
    left, end = (x0, x1) if lengthwise else (z0, z1)
    for a, b in sorted([o[:2] for o in openings if len(o) > 4]) + [(end, end)]:
        if a - left > 0.01:
            block(*((left, z0, a, z0) if lengthwise else (x0, left, x0, a)))
        left = b


upper(-W, FRONT, 5, FRONT, OUT, IN, [(-10.6, -8.0, 1.2, 2.3), (-1.2, 2.8, 0.05, 2.5)])
upper(-W, BACK, 5, BACK, IN, OUT, [(-11.2, -3.0, 0.02, 2.5), (-1.2, 4.2, 0.02, 2.5)])
del plan["walls"][-1]
block(-W, BACK, -8.4, BACK)
block(-5.8, BACK, 0.6, BACK)
block(2.4, BACK, 5, BACK)
upper(-W, BACK, -W, FRONT, IN, OUT, [(-3.4, -1.2, 0.9, 2.2)])
upper(-2, BACK, -2, FRONT, IN, IN, [(-3.2, -2.25, -0.02, 2.15, 1)])
upper(-W, 0.8, -2, 0.8, "wall-room", IN, [(-4.4, -3.45, -0.02, 2.15, 1)])
upper(5, BACK, 5, GF, IN, IN, [(-3.4, -2.45, -0.02, 2.15, 1), (-1.6, -0.65, -0.02, 2.15, 1)])
upper(5, -2.0, W, -2.0, IN, IN)
upper(W, BACK, W, GF, "charcoal", IN, [(-4.8, -3.2, 0.9, 2.2), (1.2, 3.4, 0.9, 2.2)])
upper(5, BACK, W, BACK, IN, "charcoal", [(6.0, 11.0, 0.5, 2.4)])
upper(5, GF, W, GF, "charcoal", IN, [(5.8, 11.2, 0.05, 2.45)])
pane(-10.6, -8.0, Y(1.2), Y(2.3), FRONT, bars=1, shut=False)
pane(-1.2, 2.8, Y(0.05), Y(2.5), FRONT, bars=2, shut=False)
pane(-11.2, -8.4, Y(0.02), Y(2.5), BACK, bars=0, shut=False)
pane(-5.8, -3.0, Y(0.02), Y(2.5), BACK, bars=0, shut=False)
frame(-8.4, -5.8, Y(0.02), Y(2.5), BACK, glass=False, paint="black", wide=0.045)
pane(-1.2, 0.6, Y(0.02), Y(2.5), BACK, shut=False)
pane(2.4, 4.2, Y(0.02), Y(2.5), BACK, shut=False)
frame(0.6, 2.4, Y(0.02), Y(2.5), BACK, glass=False, paint="black", wide=0.045)
frame(-3.4, -1.2, Y(0.9), Y(2.2), -W, along="z", bars=1, paint="black")
frame(-4.8, -3.2, Y(0.9), Y(2.2), W, along="z", paint="black")
frame(1.2, 3.4, Y(0.9), Y(2.2), W, along="z", bars=1, paint="black")
pane(6.0, 11.0, Y(0.5), Y(2.4), BACK, bars=2, shut=False)
pane(5.8, 11.2, Y(0.05), Y(2.45), GF, bars=3, shut=False)
for a, b, x in ((-3.2, -2.25, -2), (-3.4, -2.45, 5), (-1.6, -0.65, 5)):
    frame(a, b, Y(0), Y(2.15), x, along="z", glass=False)
frame(-4.4, -3.45, Y(0), Y(2.15), 0.8, glass=False)
door(-2.1, -3.2, math.radians(178), 0.86, UP=UP2)
door(5.1, -3.38, math.radians(3), 0.86, UP=UP2)
door(5.1, -0.68, math.radians(2), 0.86, UP=UP2)
door(-4.38, 0.9, math.radians(-88), 0.86, UP=UP2)
slab(-W, LID2, BACK, 5, LID2 + 0.05, FRONT, "ceiling")
slab(5, LID2, BACK, W, LID2 + 0.05, GF, "ceiling")
for x0, z0, x1, z1 in ((-11.6, -5.6, -2.4, -5.5), (-11.6, 0.3, -2.4, 0.4), (-1.6, -5.6, 4.6, -5.5), (5.4, -5.6, 11.6, -5.5), (5.4, 6.9, 11.6, 7.0)):
    slab(x0, LID2 - 0.035, z0, x1, LID2 - 0.012, z1, "bulb")
for x, z in ((-10, 3), (-7, 3), (-4, 3), (0.8, -3.5), (0.8, 0), (0.8, 3.4), (7, 2.5), (10, 2.5), (7, 5.4), (10, 5.4), (7, -3.6), (10, -3.6)):
    spin([(0.055, 0), (0.06, 0.012)], x, LID2 - 0.013, z, "bulb", 14)
fence([(STAIR["x0"], STAIR["z1"] + 0.02), (STAIR["x0"], STAIR["z0"]), (4.95, STAIR["z0"])], UP2)

# Balcony over the terrace, along the back.
slab(-W, UP2 - 0.32, -8.4, 5, UP2 - 0.03, BACK, "wall-out")
slab(-W + 0.05, UP2 - 0.03, -8.35, 4.95, UP2 - 0.005, BACK - 0.1, "deck")
fence([(-W + 0.06, BACK - 0.1), (-W + 0.06, -8.3), (4.94, -8.3), (4.94, BACK - 0.1)], UP2)
for x in (-9.6, -9.0, 3.4):
    pass
low_table(-9.6, -7.5, 0.5, 0.5, 0.45, UP2, "teak")
armchair(-10.5, -7.3, 0.35 + math.pi, "linen", UP2)
armchair(-8.7, -7.3, -0.35 + math.pi, "linen", UP2)

# ---- Main bedroom ----
split.append(len(parts))


def bed(x, z, turn, wide, cover, base=UP2, head="moss"):
    at = local(x, z, turn)

    def put(w, h, d, u, y, v, m, bevel=0.02, tilt=0.0, soft=2):
        px, pz = at(u, v)
        box(w, h, d, px, base + y, pz, m, bevel, turn, tilt, soft)

    put(wide + 0.2, 0.16, 2.2, 0, 0.12, 0, "teak-dark", 0.012)
    put(wide - 0.2, 0.12, 1.9, 0, 0, 0, "black", 0.004)
    put(wide + 0.9, 1.05, 0.1, 0, 0.05, -1.14, "teak", 0.012)
    for k in range(4):
        put(wide / 4 - 0.02, 0.62, 0.1, (k - 1.5) * wide / 4, 0.42, -1.07, head, 0.045, 0, 4)
    put(wide, 0.26, 2.04, 0, 0.28, 0, "white", 0.09, 0, 4)
    put(wide + 0.1, 0.1, 1.42, 0, 0.47, 0.34, cover, 0.045, 0, 4)
    for u in (-1, 1):
        put(0.05, 0.3, 1.4, u * (wide / 2 + 0.03), 0.22, 0.34, cover, 0.02)
        put(wide * 0.44, 0.18, 0.46, u * wide * 0.24, 0.5, -0.7, "white", 0.08, 0.4, 4)
        put(wide * 0.36, 0.16, 0.4, u * wide * 0.22, 0.52, -0.46, head, 0.07, 0.5, 4)
        # Night tables with a lamp each.
        put(0.46, 0.34, 0.4, u * (wide / 2 + 0.38), 0.14, -0.88, "teak", 0.01)
        px, pz = at(u * (wide / 2 + 0.38), -0.9)
        spin([(0.07, 0), (0.07, 0.012), (0.012, 0.02), (0.012, 0.22)], px, base + 0.48, pz, "brass", 18)
        spin([(0.11, 0.2), (0.08, 0.38), (0.076, 0.38), (0.104, 0.2)], px, base + 0.48, pz, "bulb", 24)
    put(wide + 0.1, 0.03, 0.55, 0, 0.565, 0.72, "batik", 0.012)
    footprint(x, z, turn, wide + 1.2, 2.3)


rug(-7.2, -2.2, 3.6, 2.6, "cream", UP2)
bed(-7.2, -1.55, math.pi, 1.9, "linen")
lounge(-3.3, -4.9, -math.pi / 2, 1, "moss", UP2)
floor_lamp(-11.3, -4.9, UP2)
box(0.4, 0.5, 2.2, -11.65, UP2 + 0.06, -2.4, "teak", 0.01)
solid(-W, -3.55, -11.42, -1.25)
plant(-11.4, UP2, -0.1, 0.9, 13, 0.3, "white", 0.17)
solid(-11.65, -0.35, -11.15, 0.2)
for x0, x1 in ((-11.7, -11.2), (-3.0, -2.5)):
    cloth(x0, x1, UP2 + 0.02, LID2 - 0.04, BACK + 0.3, "linen", 7)
picture(-7.2, UP2 + 1.35, 0.68, 1.7, 0.9, "x", "clad", "brass")

# ---- Bathroom and dressing room ----
slab(-W + 0.1, UP2, 0.9, -W + 0.13, LID2, FRONT - 0.1, "clad")
spin([(0.28, 0), (0.36, 0.04), (0.42, 0.3), (0.44, 0.56), (0.42, 0.57), (0.36, 0.5), (0.3, 0.16), (0.02, 0.12)], -10.6, UP2, 4.4, "white", 44, 2.0)
spin([(0.35, 0.44), (0.01, 0.445)], -10.6, UP2, 4.4, "swim", 36, 2.0)
solid(-11.5, 3.95, -9.7, 4.85)
pipe([(-9.45, UP2, 4.4), (-9.45, UP2 + 0.85, 4.4), (-9.55, UP2 + 0.95, 4.4), (-9.8, UP2 + 0.92, 4.4)], 0.018, "black", 10)
box(2.2, 0.5, 0.5, -7.2, UP2 + 0.34, 5.12, "teak", 0.01)
box(2.3, 0.04, 0.54, -7.2, UP2 + 0.84, 5.12, "marble", 0.008)
box(2.1, 1.05, 0.02, -7.2, UP2 + 1.12, 5.37, "steel", 0.004)
box(2.16, 0.02, 0.03, -7.2, UP2 + 2.19, 5.34, "bulb", 0.004)
for x in (-7.75, -6.65):
    spin([(0.1, 0), (0.2, 0.1), (0.19, 0.11), (0.08, 0.02)], x, UP2 + 0.88, 5.08, "white", 28)
    pipe([(x, UP2 + 0.88, 5.32), (x, UP2 + 1.12, 5.32), (x, UP2 + 1.14, 5.18)], 0.012, "black", 8)
solid(-8.35, 4.82, -6.05, 5.4)
slab(-8.9, UP2, 0.95, -8.88, UP2 + 2.1, 2.4, "pane")
block(-8.89, 0.9, -8.89, 2.4)
pipe([(-11.8, UP2 + 2.2, 1.6), (-11.2, UP2 + 2.2, 1.6)], 0.012, "black", 8)
spin([(0.13, 0), (0.13, 0.015)], -11.2, UP2 + 2.17, 1.6, "black", 24)
# Open wardrobe with clothes on rails.
for z in (0.95, 2.4, 3.9, 5.36):
    box(0.62, 2.35, 0.04, -2.45, UP2, z, "teak-dark", 0.004)
for y in (0.04, 1.95, 2.33):
    box(0.62, 0.04, 4.4, -2.45, UP2 + y, 3.15, "teak-dark", 0.004)
solid(-2.8, 0.93, -2.1, 5.4)
for z0 in (1.05, 2.5, 4.0):
    pipe([(-2.45, UP2 + 1.8, z0 - 0.05), (-2.45, UP2 + 1.8, z0 + 1.3)], 0.012, "brass", 8)
    for k in range(13):
        z = z0 + 0.04 + k * 0.096
        m = random.choice(["linen", "charcoal", "moss", "white", "black", "olive", "batik", "blue", "canvas"])
        box(0.44, random.uniform(0.62, 1.05), 0.05, -2.45, 0, z, m, 0.02)
        o = parts[-1]
        o.location.z = UP2 + 1.76 - o.dimensions.z / 2
    for k in range(3):
        box(0.28, 0.1, 0.1, -2.5, UP2 + 0.09, z0 + 0.2 + k * 0.36, random.choice(["white", "black", "red", "canvas"]), 0.04, 0, 0, 3)
        box(0.28, 0.1, 0.1, -2.5, UP2 + 0.09, z0 + 0.31 + k * 0.36, parts[-1].data.materials[0].name, 0.04, 0, 0, 3)

# ---- Upper hall: a place to sit and read ----
rug(0.8, 2.6, 2.6, 3.0, "charcoal", UP2)
lounge(0.8, 0.75, 0, 2, "moss", UP2)
low_table(0.8, 2.3, 0.9, 0.6, 0.34, UP2)
armchair(-0.9, 3.1, math.pi / 2 + 0.3, "linen", UP2)
picture(-1.88, UP2 + 1.1, -4.6, 1.2, 1.2, "z", "batik")
plant(4.4, UP2, 5.0, 1.1, 14, 0.32, "charcoal", 0.2)
solid(4.1, 4.75, 4.75, 5.35)
for x0, x1 in ((-1.7, -1.25), (2.85, 3.3)):
    cloth(x0, x1, UP2 + 0.02, LID2 - 0.04, FRONT - 0.3, "linen", 6)

# ---- Studio: desk with screens, speakers and records ----
box(2.6, 0.04, 0.8, 8.5, UP2 + 0.72, -5.45, "teak", 0.01)
for x in (7.35, 9.65):
    box(0.06, 0.72, 0.7, x, UP2, -5.45, "black", 0.006)
solid(7.2, BACK, 9.8, -5.04)
for x, turn in ((8.0, 0.18), (8.95, -0.18)):
    box(0.86, 0.38, 0.03, x, UP2 + 0.92, -5.6, "black", 0.008, turn)
    box(0.82, 0.34, 0.006, *local(x, -5.6, turn)(0, 0.018)[:1], UP2 + 0.94, local(x, -5.6, turn)(0, 0.018)[1], "screen" if "screen" in bpy.data.materials else "blue", 0.002, turn)
    box(0.05, 0.2, 0.05, x, UP2 + 0.76, -5.63, "black", 0.006)
box(0.42, 0.02, 0.14, 8.45, UP2 + 0.765, -5.22, "charcoal", 0.006)
for x in (7.42, 9.58):
    box(0.2, 0.34, 0.24, x, UP2 + 0.76, -5.55, "black", 0.012)
    for y, r in ((0.12, 0.075), (0.26, 0.035)):
        spin([(r, 0), (r * 0.9, 0.006), (0.02, 0.012)], 0, 0, 0, "charcoal", 22)
        o = parts[-1]
        o.rotation_euler, o.location = (math.pi / 2, 0, 0), (x, 5.43, UP2 + 0.76 + y)
chair(8.5, -4.55, math.pi, "charcoal", UP2, 0.5)
rug(8.5, -3.8, 2.4, 1.5, "moss", UP2)
box(0.42, 0.78, 2.0, 11.6, UP2, -3.6, "teak", 0.01)
for k in range(26):
    box(0.32, 0.32, 0.012, 11.58, UP2 + 0.42, -4.5 + k * 0.034, random.choice(["red", "blue", "cream", "black", "olive", "yellow", "white"]), 0.001)
box(0.4, 0.09, 0.44, 11.58, UP2 + 0.78, -3.1, "black", 0.012)
spin([(0.15, 0), (0.15, 0.008), (0.05, 0.01)], 11.56, UP2 + 0.87, -3.12, "charcoal", 34)
solid(11.36, -4.65, W, -2.55)
lounge(9.2, -2.65, math.pi, 2, "moss", UP2)

# ---- Guest room above the garage ----
rug(8.8, 3.2, 3.2, 2.6, "linen", UP2)
bed(8.8, 2.9, math.pi, 1.6, "moss", head="linen")
box(1.6, 2.25, 0.6, 6.0, UP2, 7.1 - 0.02, "teak", 0.01)
del parts[-1]
box(0.6, 2.3, 2.0, 11.6, UP2, -0.85, "teak", 0.01)
for z in (-1.35, -0.35):
    box(0.02, 2.2, 0.96, 11.295, UP2 + 0.04, z, "teak-dark", 0.004)
solid(11.28, -1.9, W, 0.2)
for x0, x1 in ((5.35, 5.85), (11.2, 11.75)):
    cloth(x0, x1, UP2 + 0.02, LID2 - 0.04, GF - 0.3, "linen", 6)
picture(5.12, UP2 + 1.2, 3.4, 1.4, 0.9, "z", "olive", "teak")
armchair(6.2, 6.3, 2.4, "linen", UP2)

high_walls, plan["walls"] = plan["walls"], ground
high_boxes, plan["boxes"] = plan["boxes"], furniture

# ---- Roof ----
split.append(len(parts))
for x0, z0, x1, z1 in ((-W - 0.9, BACK - 1.6, 5, FRONT + 1.3), (5, BACK - 0.9, W + 0.7, GF + 1.1)):
    slab(x0, LID2 + 0.05, z0, x1, ROOF, z1, "wall-out")
    slab(x0 + 0.03, LID2 + 0.02, z0 + 0.03, x1 - 0.03, LID2 + 0.05, z1 - 0.03, "teak")
    slab(x0 + 0.25, ROOF, z0 + 0.25, x1 - 0.25, ROOF + 0.02, z1 - 0.25, "gravel")
slab(1.2, ROOF, -3.4, 4.2, ROOF + 1.1, -1.0, "charcoal")
for x in (-9, -7.4, -5.8, -4.2):
    o = box(1.45, 0.04, 1.0, x, ROOF + 0.35, -1.4, "black", 0.004, 0, 0.26)
spin([(0.5, 0), (0.52, 0.9), (0.5, 1.0), (0.1, 1.1)], 8.6, ROOF, -2.4, "steel", 26)

# ---- Front: stone, slats and canopy ----
slab(-3.9, 0, FRONT + 0.1, 0.62, LID2, FRONT + 0.36, "clad")
for k in range(34):
    x = 5.25 + k * 0.2
    if 5.8 < x < 11.25:
        continue
    box(0.05, 2.75, 0.08, x, UP2 + 0.0, GF + 0.16, "teak", 0.004)
for k in range(44):
    x = 5.12 + k * 0.157
    box(0.05, 0.62, 0.08, x, 2.66, GF + 0.16, "teak", 0.004)
box(7.0, 0.06, 0.16, 8.5, 3.28, GF + 0.16, "black", 0.004)
slab(0.62, 2.85, FRONT + 0.1, 5, 3.02, FRONT + 2.6, "wall-out")
slab(0.66, 2.82, FRONT + 0.14, 4.96, 2.85, FRONT + 2.56, "teak")
slab(1.7, 2.8, FRONT + 1.2, 2.6, 2.822, FRONT + 1.3, "bulb")
for k in range(9):
    box(0.06, 2.85, 0.1, 4.84 - 0.0, 0.06, FRONT + 0.4 + k * 0.24, "teak", 0.004)
block(4.84, FRONT, 4.84, FRONT + 2.4)
# Lights that shine up the stone wall.
for x in (-3.2, -1.6, 0.1):
    spin([(0.05, 0), (0.05, 0.1), (0.04, 0.1), (0.035, 0.06)], x, 0.05, FRONT + 0.6, "black", 14)
    spin([(0.036, 0.07), (0.036, 0.08)], x, 0.05, FRONT + 0.6, "bulb", 12)

# ---- Front garden ----
slab(-PX, 0, GF + 0.1, 0.4, 0.02, PZ, "lawn")
slab(-PX, 0, FRONT + 0.1, 0.4, 0.02, GF + 0.1, "lawn")
slab(3.2, 0, FRONT + 0.1, 5.0, 0.02, PZ, "lawn")
slab(0.4, 0, FRONT + 0.1, 3.2, 0.035, PZ, "pebble")
for k in range(11):
    box(1.7, 0.07, 0.82, 1.8, 0.0, 6.6 + k * 0.98, "paving", 0.012)
slab(0.62, 0, FRONT + 0.1, 3.2, UP - 0.03, FRONT + 1.5, "marble")
slab(5.0, 0, GF, 12.2, YARD, PZ + 0.05, "paving")
slab(12.2, 0, BACK, PX, 0.025, PZ, "pebble")
slab(5.0, -0.1, PZ, 12.2, YARD, PZ + 3.12, "paving")
slab(0.9, -0.1, PZ, 2.7, YARD, PZ + 3.12, "paving")
# Joints across the drive.
for k in range(5):
    slab(5.0, YARD, 9.2 + k * 1.9, 12.2, YARD + 0.003, 9.25 + k * 1.9, "pebble")
# A long pond with water lilies under the living room window.
slab(-11.6, 0, 7.0, -4.2, 0.34, 7.18, "charcoal")
slab(-11.6, 0, 8.9, -4.2, 0.34, 9.08, "charcoal")
slab(-11.6, 0, 7.0, -11.42, 0.34, 9.08, "charcoal")
slab(-4.38, 0, 7.0, -4.2, 0.34, 9.08, "charcoal")
slab(-11.42, 0.2, 7.18, -4.38, 0.24, 8.9, "swim")
solid(-11.6, 7.0, -4.2, 9.08)
for k in range(15):
    x, z = random.uniform(-11, -4.8), random.uniform(7.4, 8.7)
    spin([(random.uniform(0.1, 0.19), 0), (0.01, 0.004)], x, 0.243, z, "leafy", 16)
# Pots with big plants by the door, bushes along the walls.
for x, z, h, n, s, m in ((3.6, FRONT + 0.7, 1.2, 15, 0.34, "charcoal"), (-4.6, FRONT + 0.75, 0.9, 13, 0.3, "white"), (12.6, 8.2, 0.7, 10, 0.26, "charcoal")):
    plant(x, 0.03, z, h, n, s, m, 0.2)
    solid(x - 0.25, z - 0.25, x + 0.25, z + 0.25)


def bollard(x, z):
    box(0.1, 0.55, 0.1, x, 0.02, z, "black", 0.008)
    box(0.102, 0.05, 0.102, x, 0.47, z, "bulb", 0.004)


for z in (7.4, 10.4, 13.4, 16.0):
    bollard(0.25, z)
    bollard(3.4, z)
for x, z in ((-12.2, 12), (-8, 11), (-4, 14.6)):
    bollard(x, z)

# ---- Behind: terrace, pool and pavilion ----
slab(-PX, 0, -9.4, PX, 0.1, BACK - 0.1, "deck")
slab(-PX, 0, -PZ, -10.6, 0.1, -9.4, "deck")
slab(4.6, 0, -PZ, PX, 0.1, -9.4, "deck")
slab(-10.6, 0, -PZ, 4.6, 0.1, -15.4, "deck")
slab(-10.6, 0.02, -9.7, 4.6, 0.12, -9.4, "marble")
slab(-10.6, 0.02, -15.4, 4.6, 0.12, -15.1, "marble")
slab(-10.6, 0.02, -15.1, -10.3, 0.12, -9.7, "marble")
slab(4.3, 0.02, -15.1, 4.6, 0.12, -9.7, "marble")
# The basin, seen through the water: the game keeps the ground out of it.
slab(-10.3, -1.45, -15.1, 4.3, -1.4, -9.7, "pool")
for x0, z0, x1, z1 in ((-10.34, -15.1, -10.3, -9.7), (4.3, -15.1, 4.34, -9.7), (-10.3, -15.14, 4.3, -15.1), (-10.3, -9.7, 4.3, -9.66)):
    slab(x0, -1.45, z0, x1, 0.03, z1, "pool")
for k in range(4):
    slab(2.6 + k * 0.42, -1.4, -15.1, 4.3, -1.15 + k * 0.32, -13.6, "pool")
slab(-10.3, 0.0, -15.1, 4.3, 0.01, -9.7, "swim")
for x in (-8.6, -5.4, -2.2, 1.0):
    spin([(0.13, 0), (0.12, 0.02)], 0, 0, 0, "bulb", 22)
    o = parts[-1]
    o.rotation_euler, o.location = (math.pi / 2, 0, 0), (x, 9.73, -0.6)
for z in (-14.6, -14.1):
    pipe([(4.5, 0.1, z), (4.5, 0.85, z), (4.2, 0.95, z), (3.9, 0.6, z), (3.85, -0.5, z)], 0.02, "steel", 10)
for a, b in (((-10.3, -9.7), (4.3, -9.7)), ((4.3, -9.7), (4.3, -15.1)), ((4.3, -15.1), (-10.3, -15.1)), ((-10.3, -15.1), (-10.3, -9.7))):
    block(*a, *b)


def lounger(x, z, turn):
    at = local(x, z, turn)

    def put(w, h, d, u, y, v, m, bevel=0.01, tilt=0.0):
        px, pz = at(u, v)
        box(w, h, d, px, 0.1 + y, pz, m, bevel, turn, tilt)

    put(0.72, 0.06, 1.95, 0, 0.24, 0, "teak", 0.012)
    for u in (-0.3, 0.3):
        for v in (-0.85, 0.85):
            put(0.06, 0.24, 0.06, u, 0, v, "teak", 0.006)
    put(0.66, 0.09, 1.25, 0, 0.3, 0.32, "linen", 0.04)
    put(0.66, 0.66, 0.09, 0, 0.36, -0.52, "linen", 0.04, 0.85)
    put(0.5, 0.1, 0.24, 0, 0.72, -0.78, "moss", 0.045, 0.6)
    footprint(x, z, turn, 0.76, 2.0)


for x in (-8.8, -7.4, -4.4, -3.0):
    lounger(x, -8.05, math.pi)
for x in (-8.1, -3.7):
    spin([(0.2, 0), (0.2, 0.02), (0.02, 0.03), (0.02, 0.36), (0.24, 0.38), (0.24, 0.4)], x, 0.1, -7.6, "teak", 24)
# Pavilion with a daybed at the end of the pool.
for x in (6.2, 11.6):
    for z in (-15.8, -11.2):
        box(0.16, 2.6, 0.16, x, 0.1, z, "teak", 0.01)
        solid(x - 0.1, z - 0.1, x + 0.1, z + 0.1)
slab(5.6, 2.7, -16.4, 12.2, 2.86, -10.6, "charcoal")
for k in range(16):
    box(6.3, 0.08, 0.05, 8.9, 2.6, -16.1 + k * 0.35, "teak", 0.004)
box(2.6, 0.3, 1.9, 8.9, 0.1, -14.6, "teak", 0.012)
cushion(2.5, 0.2, 1.8, 8.9, 0.38, -14.6, "linen")
for x, m in ((8.0, "batik"), (8.7, "moss"), (9.4, "linen"), (10.0, "batik")):
    cushion(0.5, 0.44, 0.16, x, 0.56, -15.3, m, 0, 0.3)
solid(7.55, -15.6, 10.25, -13.6)
for x in (6.32, 11.48):
    cloth(-15.6, -14.9, 0.12, 2.6, x, "linen", 6, along="z")
low_table(8.9, -12.6, 1.2, 0.7, 0.36, 0.1, "teak")
pipe([(8.9, 2.6, -13.4), (8.9, 2.2, -13.4)], 0.006, "black", 5)
spin([(0.2, 0), (0.24, 0.12), (0.12, 0.26), (0.02, 0.3)], 8.9, 1.9, -13.4, "rattan", 28)
spin([(0.06, 0), (0.07, 0.06), (0.02, 0.1)], 8.9, 1.96, -13.4, "bulb", 14)
# Barbecue corner by the kitchen.
box(2.4, 0.86, 0.66, 11.4, 0.1, -7.0, "clad", 0.01)
box(2.5, 0.05, 0.72, 11.4, 0.96, -7.0, "marble", 0.008)
box(0.8, 0.2, 0.5, 11.4, 1.0, -7.0, "steel", 0.03)
solid(10.15, -7.36, 12.65, -6.6)
for k in range(10):
    x = -12.3 + k * 1.95
    if x < 5:
        plant(x, 0.08, -16.4, 0.8 + (k % 3) * 0.35, 12, 0.34, "charcoal", 0.2)
        solid(x - 0.22, -16.62, x + 0.22, -16.18)

# ---- Walls round the plot, with a gate for people and a sliding one for cars ----
for x0, z0, x1, z1, h in ((-PX, -PZ, PX, -PZ + 0.18, 2.5), (-PX, -PZ, -PX + 0.18, PZ, 2.5), (PX - 0.18, -PZ, PX, PZ, 2.5), (-PX, PZ - 0.22, 0.75, PZ, 1.5), (2.85, PZ - 0.22, 5.1, PZ, 2.4), (12.1, PZ - 0.22, PX, PZ, 2.4)):
    slab(x0, 0, z0, x1, h, z1, "wall-out" if h < 2.45 else "charcoal" if z0 > 0 and x0 > 0 else "wall-out")
    slab(x0 - 0.03, h, z0 - 0.03, x1 + 0.03, h + 0.07, z1 + 0.03, "clad")
slab(2.85, 0, PZ, 5.1, 2.4, PZ + 0.06, "clad")
for a, b in (((-PX, -PZ), (PX, -PZ)), ((-PX, -PZ), (-PX, PZ)), ((PX, -PZ), (PX, PZ)), ((-PX, PZ - 0.1), (0.75, PZ - 0.1)), ((2.85, PZ - 0.1), (5.1, PZ - 0.1)), ((12.1, PZ - 0.1), (PX, PZ - 0.1))):
    block(*a, *b)
for k in range(70):
    x = -PX + 0.12 + k * 0.196
    box(0.04, 0.72, 0.05, x, 1.57, PZ - 0.11, "black", 0.003)
box(13.7, 0.05, 0.06, -6.12, 2.28, PZ - 0.11, "black", 0.004)
# The sliding gate stands open behind the wall on the left.
box(7.0, 0.06, 0.08, 1.6, 0.05, PZ - 0.42, "black", 0.006)
del parts[-1]
slab(5.0, YARD, PZ - 0.3, 12.1, YARD + 0.012, PZ - 0.24, "steel")
box(2.1, 0.12, 0.3, 1.8, 2.42, PZ - 0.1, "black", 0.01)
for x in (0.7, 2.9):
    box(0.12, 2.42, 0.2, x, 0, PZ - 0.1, "black", 0.01)
# House number 27 in brass, a letter box and lamps on the pillars.
for x in (4.0,):
    for bars in (((-0.25, 0.36, 0.18, 0.03), (-0.175, 0.2, 0.03, 0.18), (-0.25, 0.18, 0.18, 0.03), (-0.325, 0.02, 0.03, 0.18), (-0.25, 0.0, 0.18, 0.03)), ((0.12, 0.36, 0.2, 0.03), (0.17, 0.0, 0.03, 0.38))):
        for dx, dy, w, h in bars:
            box(w, h, 0.02, x + dx, 1.35 + dy, PZ + 0.075, "brass", 0.003)
box(0.3, 0.36, 0.06, 4.7, 1.1, PZ + 0.08, "black", 0.01)
for x in (3.2, 5.0, 12.4):
    box(0.1, 0.32, 0.1, x, 1.75, PZ + 0.1, "bulb", 0.006)

a, b, c, d = split
inside = parts[a:b] + parts[c:d]
house = parts[:a] + parts[b:c] + parts[d:]


everything = join("house", house)
objects = [everything, join("inside", inside)]

if "preview" in sys.argv:
    wanted = sys.argv[sys.argv.index("preview") + 1 :]
    for x, y, z, power in ((-7, 3.0, -0.5, 160), (1.2, 3.0, -3, 90), (1, 3.0, 2.5, 90), (8.5, 3.0, -3, 110), (8.5, 3.0, 4, 130), (-7, 6.2, -3, 120), (-6, 6.2, 3, 90), (1, 6.2, 1, 90), (8.5, 6.2, -4, 90), (8.5, 6.2, 4, 90)):
        lamp = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
        lamp.data.energy, lamp.data.size = power, 1.4
        lamp.location = (x, -z, y - 0.05)
        scene.collection.objects.link(lamp)
    # Eye and target in the game's directions: x, z, height.
    views = {
        "front": ((-7, 33, 4.2), (0, 3, 3.0)), "drive": ((14, 27, 1.7), (3, 4, 2.6)), "pool": ((3, -16.4, 4.2), (-6, -5, 1.6)), "pool-low": ((-11.5, -16.4, 1.7), (3, -6, 2.6)),
        "living": ((-2.7, 4.6, 1.75), (-9, -3, 0.8)), "hall": ((-1.2, -2.0, 1.75), (4, 5, 1.6)), "dining": ((-2.6, -1.0, 1.75), (4, -5, 1.0)), "kitchen": ((5.4, -1.2, 1.75), (10.5, -5, 0.9)),
        "garage": ((8.5, 13.5, 1.75), (8.5, 2, 1.2)), "master": ((-2.6, -5.4, 5.1), (-9, -0.6, 4.1)), "bath": ((-3.4, 1.3, 5.1), (-10.4, 4.9, 4.2)), "upstairs": ((3.0, -5.2, 5.1), (0.4, 4.6, 4.2)),
        "studio": ((5.6, -2.5, 5.1), (9.6, -5.8, 4.2)), "guest": ((5.5, 6.9, 5.1), (9.8, 1, 4.1)), "balcony": ((4.4, -7.0, 5.1), (-8, -12, 1.5)), "above": ((-22, 26, 20), (0, -2, 0)),
    }
    for name, (eye, target) in views.items():
        if wanted and name not in wanted:
            continue
        preview(f"assets/build/home/{name}.png", (eye[0], -eye[1], eye[2]), (target[0], -target[1], target[2]), 20, (960, 600))
else:
    export(objects, os.path.abspath("assets/build/home/home.glb"))
    with open("src/game/home-plan.json", "w") as f:
        json.dump({"walls": plan["walls"], "boxes": plan["boxes"], "upWalls": high_walls, "upBoxes": high_boxes, "stair": [STAIR["x0"], STAIR["z1"], STAIR["x1"], STAIR["z0"]], "up": UP2}, f, separators=(",", ":"))
    print("plan", len(plan["walls"]), len(high_walls), "walls", len(plan["boxes"]), len(high_boxes), "boxes")
