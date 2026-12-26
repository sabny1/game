"""The clothes shop on Kayutangan: the ground floor of the old house named dark-front
in row.py, with a glass front, racks along both walls, a mirror, booths and a till.

x runs to the right as seen from the street, z towards it; the origin is the middle
of the front. The clothes themselves hang in the game, by what the contract says.

    blender -b --factory-startup -P scripts/blender/distro.py [-- preview [view]]
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import UP, blob, box, bpy, cloth, export, frame, join, parts, pipe, plan, plant, preview, scene, slab, solid, spin, wall  # noqa: E402

random.seed(23)
W, BACK, F, TOP = 4.35, -12.6, -0.2, 3.42  # half the width, back wall, glass front, ceiling

# ---- Shell ----
slab(-W - 0.1, 0, BACK - 0.1, W + 0.1, UP, 0.0, "polished")
slab(-1.15, 0, 0.0, 1.15, UP * 0.5, 0.42, "polished")
wall(-W, BACK, -W, 0, "brick", "wall-out", (), 0.14, top=TOP)
wall(W, BACK, W, 0, "wall-out", "wall-in", (), 0.14, top=TOP)
wall(-W, BACK, W, BACK, "clad", "wall-out", (), 0.14, top=TOP)
slab(-W, TOP, BACK, W, TOP + 0.1, 0.0, "charcoal")
for x in (-W - 0.1, W + 0.1):
    box(0.24, 3.6, 0.36, x, 0, -0.16, "charcoal", 0.012)
box(2 * W + 0.4, 0.2, 0.36, 0, 3.4, -0.16, "charcoal", 0.012)
frame(-W + 0.02, -1.0, UP, 3.4, F, bars=2, rails=(2.55,), paint="iron", wide=0.06)
frame(1.0, W - 0.02, UP, 3.4, F, bars=2, rails=(2.55,), paint="iron", wide=0.06)
frame(-1.0, 1.0, 0, 3.4, F, rails=(2.55,), paint="iron", glass=False, wide=0.06)
slab(-0.94, 2.58, F - 0.004, 0.94, 3.34, F + 0.004, "pane")
plan["walls"] += [[-W, F, -1.0, F], [1.0, F, W, F]]


def leaf(x, turn):
    """A glass door that stands open, with a long bar to push."""
    wide, z = 0.9, F - 0.05
    c, s = math.cos(turn), math.sin(turn)
    plan["walls"].append([round(v, 3) for v in (x, z, x + c * wide, z - s * wide)])
    def put(w, h, d, u, y, m):
        box(w, h, d, x + c * u, y, z - s * u, m, 0.004, turn)
    for u in (0.02, wide - 0.02):
        put(0.05, 2.4, 0.045, u, UP, "iron")
    for y in (UP, 2.44):
        put(wide, 0.09, 0.04, wide / 2, y, "iron")
    put(wide - 0.05, 2.3, 0.01, wide / 2, UP + 0.05, "pane")
    put(0.03, 0.9, 0.12, wide - 0.1, 0.8, "brass")


leaf(-0.96, math.radians(84))
leaf(0.96, math.radians(96))

# ---- Under the ceiling: beams, an air duct, pipes and lamps on black rails ----
for z in (-3.1, -6.2, -9.3):
    box(2 * W, 0.2, 0.22, 0, TOP - 0.2, z, "charcoal", 0.01)
pipe([(1.35, 3.0, -0.9), (1.35, 3.0, -11.8)], 0.17, "steel", 20)
for k in range(28):
    pipe([(1.35 + 0.176 * math.cos(a), 3.0 + 0.176 * math.sin(a), -1.0 - k * 0.4) for a in (math.tau * i / 16 for i in range(17))], 0.008, "steel", 5)
for z in (-2.4, -5.4, -8.4):
    pipe([(1.35, 2.9, z), (1.35, 2.74, z)], 0.1, "steel", 14)
    spin([(0.1, 0.0), (0.19, -0.05), (0.18, -0.055), (0.09, -0.02)], 1.35, 2.76, z, "steel", 20)
    for dx in (-0.18, 0.18):
        pipe([(1.35 + dx, 3.0, z + 0.3), (1.35 + dx, TOP, z + 0.3)], 0.005, "iron", 5)
for x in (-3.9, 3.95):
    pipe([(x, TOP - 0.06, -0.5), (x, TOP - 0.06, BACK + 0.1)], 0.018, "copper", 8)
# The game shares these places with its own light (Distro.tsx).
LAMPS = []
for x in (-2.75, 2.75):
    box(0.035, 0.03, 9.4, x, 3.02, -5.2, "iron", 0.004)
    for z in (-0.8, -5.2, -9.6):
        pipe([(x, 3.04, z), (x, TOP, z)], 0.006, "iron", 5)
    for z in (-0.95, -2.3, -3.6, -4.9, -6.3, -7.6, -9.0):
        way = 1 if x > 0 else -1
        spin([(0.0, 0), (0.05, 0.002), (0.052, 0.15), (0.03, 0.165)], x + way * 0.05, 2.84, z, "iron", 14)
        spin([(0.0, 0), (0.04, 0.001)], x + way * 0.05, 2.835, z, "bulb", 12)
        pipe([(x, 3.02, z), (x + way * 0.05, 2.98, z)], 0.008, "iron", 5)

# ---- Racks: the game hangs the clothes between z0 and z1 ----
RACKS = [(-1, -4.85, -2.05), (-1, -8.2, -5.4), (1, -4.85, -2.05), (1, -8.2, -5.4)]
for side, z0, z1 in RACKS:
    x = side * (W - 0.5)
    for z in (z0 - 0.12, z1 + 0.12):
        pipe([(x - 0.24, UP + 0.02, z), (x + 0.24, UP + 0.02, z)], 0.016, "iron", 8)
        pipe([(x, UP, z), (x, 1.83, z)], 0.016, "iron", 8)
        blob(x, 1.84, z, 0.02, 0.02, 0.02, "iron")
    pipe([(x, 1.8, z0 - 0.16), (x, 1.8, z1 + 0.16)], 0.014, "iron", 8)
    box(0.5, 0.03, z1 - z0 + 0.2, x, UP + 0.2, (z0 + z1) / 2, "teak", 0.006)
    # Boxes for the ones who want it wrapped.
    z = z0 + 0.1
    while z < z1 - 0.3:
        wide = random.uniform(0.26, 0.36)
        for k in range(random.choice((1, 1, 2))):
            box(0.34, 0.11, wide - 0.03, x, UP + 0.232 + k * 0.112, z + wide / 2, random.choice(("paper", "charcoal", "sack", "paper")), 0.005)
        z += wide + random.choice((0.03, 0.03, 0.25))
    solid(side * W, z0 - 0.2, side * (W - 0.86), z1 + 0.2)
    # The card with name and price, drawn by the game.
    box(0.03, 0.46, 1.5, side * (W - 0.09), 2.12, (z0 + z1) / 2, "iron", 0.008)

# ---- Window displays: a low stage on both sides of the door ----
for side in (-1, 1):
    box(2.5, 0.16, 1.2, side * 2.95, UP, -0.98, "teak", 0.008)
    solid(side * 1.72, -1.6, side * W, F)
# Dress forms; the game dresses them.
FORMS = [(-3.5, -0.95), (-2.35, -1.05), (3.5, -0.95)]
for x, z in FORMS:
    spin([(0.17, 0), (0.17, 0.012), (0.02, 0.03), (0.014, 0.6), (0.014, 0.72)], x, UP + 0.16, z, "iron", 24)
# On the other stage a turntable and crates of records.
box(0.9, 0.5, 0.45, 2.3, UP + 0.16, -1.1, "teak-dark", 0.01)
box(0.44, 0.09, 0.36, 2.2, UP + 0.66, -1.1, "charcoal", 0.012)
spin([(0.15, 0), (0.15, 0.008), (0.05, 0.009)], 2.16, UP + 0.752, -1.1, "black", 32)
spin([(0.045, 0), (0.045, 0.002)], 2.16, UP + 0.762, -1.1, "clay", 20)
pipe([(2.38, UP + 0.79, -1.22), (2.36, UP + 0.79, -1.05), (2.26, UP + 0.775, -1.0)], 0.005, "steel", 6)
for k in range(22):
    box(0.006 if k % 3 else 0.009, 0.31, 0.31, 1.92 + k * 0.034, UP + 0.18, -1.1, random.choice(("paper", "clay", "olive", "blue", "cream", "charcoal")), 0.001, 0, 0)

# ---- The big table ----
box(1.0, 0.06, 2.3, 0, UP + 0.78, -4.6, "teak", 0.012)
box(0.9, 0.05, 2.1, 0, UP + 0.24, -4.6, "teak", 0.01)
for x in (-0.42, 0.42):
    for z in (-5.62, -3.58):
        box(0.06, 0.78, 0.06, x, UP, z, "iron", 0.006)
solid(-0.54, -5.8, 0.54, -3.4)


def folded(x, y, z, pieces, colours, turn=0.0):
    """A pile of shirts, each a soft slab with a fold in front."""
    for k in range(pieces):
        m = colours[k % len(colours)]
        dx, spin_ = random.uniform(-0.008, 0.008), turn + random.uniform(-0.03, 0.03)
        box(0.27, 0.036, 0.34, x + dx, y + k * 0.034, z, m, 0.016, spin_, segments=4)
        box(0.272, 0.012, 0.344, x + dx, y + k * 0.034 + 0.012, z + 0.001, m, 0.005, spin_)


for x, z, n, colours in ((-0.27, -5.35, 5, ("linen",)), (0.22, -5.3, 7, ("charcoal",)), (-0.24, -4.85, 6, ("olive",)), (0.24, -4.8, 4, ("clay",)), (-0.25, -3.95, 6, ("cream",)), (0.25, -3.9, 5, ("moss",))):
    folded(x, UP + 0.842, z, n, colours)
for x, z, n, colours in ((-0.24, -5.2, 5, ("charcoal", "linen")), (0.22, -5.1, 4, ("moss",)), (0.0, -4.4, 6, ("linen",)), (0.1, -3.9, 4, ("olive", "clay"))):
    folded(x, UP + 0.292, z, n, colours)
# Caps in the middle of it.
for x, z, m, turn in ((-0.2, -4.4, "charcoal", 0.4), (0.14, -4.36, "olive", -0.5)):
    spin([(0.105, 0), (0.108, 0.03), (0.098, 0.075), (0.066, 0.108), (0.012, 0.122), (0.012, 0.13), (0.0, 0.132)], x, UP + 0.842, z, m, 24, 0.9)
    box(0.15, 0.007, 0.11, x + math.sin(turn) * 0.12, UP + 0.85, z + math.cos(turn) * 0.12, m, 0.003, turn, -0.12, 3)

# ---- Mirror corner: glass from floor to head height, between two strips of light ----
MIRROR = (-W + 0.08, -9.95, 2.0, 2.3)  # x, middle z, width, height
mx, mz, mw, mh = MIRROR
for z in (mz - mw / 2 - 0.05, mz + mw / 2 + 0.05):
    box(0.1, mh + 0.2, 0.1, mx, UP, z, "iron", 0.006)
    box(0.03, mh, 0.045, mx + 0.06, UP + 0.1, z, "bulb", 0.008)
for y in (UP, UP + mh + 0.1):
    box(0.1, 0.1, mw + 0.2, mx, y, mz, "iron", 0.006)
spin([(1.02, 0), (1.05, 0.012), (1.02, 0.02)], -2.05, UP, mz, "rug", 48)
box(0.42, 0.07, 1.3, -0.62, UP + 0.38, -8.35, "teak", 0.02, math.pi / 2)
for z in (-1.1, -0.14):
    box(0.05, 0.38, 0.36, z, UP, -8.35, "iron", 0.006)
box(0.36, 0.06, 1.1, -0.62, UP + 0.44, -8.35, "olive", 0.025, math.pi / 2, segments=4)
solid(-1.3, -8.58, 0.06, -8.12)

# ---- Booths behind curtains ----
for x in (-W + 0.05, -2.75, -1.1):
    box(0.06, 2.2, 1.0, x, UP, BACK + 0.55, "teak-dark", 0.006)
box(W - 1.04, 0.08, 0.1, (-W - 1.04) / 2, UP + 2.2, BACK + 1.04, "teak-dark", 0.008)
pipe([(-W + 0.05, UP + 2.12, BACK + 1.04), (-1.1, UP + 2.12, BACK + 1.04)], 0.012, "brass", 8)
cloth(-4.2, -3.1, UP + 0.12, UP + 2.1, BACK + 1.04, "curtain", 8, 0.03)
cloth(-2.68, -2.1, UP + 0.12, UP + 2.1, BACK + 1.04, "curtain", 7, 0.045)
solid(-W, BACK, -1.05, BACK + 1.08)

# ---- Till, with shelves behind ----
box(2.3, 0.98, 0.56, 2.55, UP, -10.35, "charcoal", 0.012)
for k in range(38):
    box(0.034, 0.9, 0.02, 1.46 + k * 0.059, UP + 0.05, -10.06, "teak", 0.006, segments=1)
box(2.44, 0.05, 0.66, 2.55, UP + 0.98, -10.35, "teak", 0.01)
solid(1.33, -10.68, W, -10.02)
box(0.32, 0.016, 0.22, 2.9, UP + 1.03, -10.42, "steel", 0.005)
box(0.32, 0.21, 0.01, 2.9, UP + 1.04, -10.3, "steel", 0.005, 0, 0.3)
spin([(0.05, 0), (0.05, 0.09), (0.046, 0.09), (0.044, 0.01)], 2.45, UP + 1.03, -10.25, "clay", 18)
box(0.1, 0.015, 0.17, 2.05, UP + 1.03, -10.25, "black", 0.004, 0.2)
# A tailor's tape, half rolled up.
pipe([(1.75 + (0.035 + 0.0022 * k) * math.cos(k * 0.6), UP + 1.036, -10.3 + (0.035 + 0.0022 * k) * math.sin(k * 0.6)) for k in range(34)], 0.004, "yellow", 5)
pipe([(1.85, UP + 1.036, -10.27), (1.95, UP + 1.036, -10.1), (2.0, UP + 1.03, -10.02), (2.01, UP + 0.72, -10.0)], 0.005, "yellow", 5)
for y in (0.95, 1.45, 1.95):
    box(2.7, 0.035, 0.3, 2.75, UP + y, BACK + 0.24, "teak", 0.006)
    x = 1.5
    while x < 3.9:
        kind = random.random()
        if kind < 0.6:
            folded(x + 0.14, UP + y + 0.035, BACK + 0.25, random.randint(3, 6), (random.choice(("linen", "charcoal", "olive", "clay", "moss", "cream")),))
        elif kind < 0.85:
            box(0.26, 0.2, 0.22, x + 0.14, UP + y + 0.035, BACK + 0.24, "sack", 0.01)
        else:
            spin([(0.05, 0), (0.09, 0.08), (0.075, 0.2), (0.035, 0.24), (0.04, 0.27)], x + 0.12, UP + y + 0.035, BACK + 0.24, "clay", 20)
        x += 0.34
solid(1.3, BACK, W, BACK + 0.42)
# Paper bags waiting at the end of the counter.
for x, m in ((3.75, "sack"), (4.0, "paper")):
    box(0.2, 0.3, 0.1, x, UP + 1.03, -10.35, m, 0.004)
    pipe([(x - 0.05, UP + 1.33, -10.35), (x - 0.04, UP + 1.4, -10.35), (x + 0.04, UP + 1.4, -10.35), (x + 0.05, UP + 1.33, -10.35)], 0.004, "teak", 5)

plant(-3.75, UP, -8.6 - 0.15, 1.1, 13, 0.3, "white", 0.2)
solid(-4.1, -8.95, -3.5, -8.45)
plant(3.85, UP + 0.16, -1.25 - 0.1, 0.8, 11, 0.26, "clay", 0.17)
plant(3.85, UP, -9.0, 1.3, 14, 0.32, "white", 0.21)
solid(3.6, -9.25, 4.15, -8.7)
# Frames for the prints on the brick wall, and a speaker over the till.
box(0.03, 0.9, 0.66, W - 0.09, 1.55, -11.4, "iron", 0.006)
box(0.24, 0.4, 0.24, 1.55, 2.55, BACK + 0.25, "charcoal", 0.02)

shell, inside = [], []
for o in parts:
    names = {m.name for m in o.data.materials}
    (shell if max(o.dimensions) > 2.2 or names & {"wall-out", "pane", "charcoal"} and max(o.dimensions) > 1.4 else inside).append(o)
objects = [join("shell", shell), join("things", inside)]

if "preview" in sys.argv:
    for x, y, z in [(-2.6, 2.7, -3.4), (2.6, 2.7, -3.4), (-2.6, 2.7, -7), (2.6, 2.7, -7), (0, 2.9, -1.4), (-2.8, 2.6, -10), (2.6, 2.7, -10)]:
        lamp = bpy.data.objects.new("l", bpy.data.lights.new("l", "POINT"))
        lamp.data.energy, lamp.data.shadow_soft_size, lamp.data.color = 70, 0.15, (1, 0.8, 0.58)
        lamp.location = (x, -z, y)
        scene.collection.objects.link(lamp)
    views = {"front": ((1.5, 1.7, 7), (0, 1.7, 0)), "in": ((0.0, 1.75, -0.6), (0.2, 1.3, -11)), "till": ((-1.5, 1.7, -7.2), (3, 1.2, -11.5)), "mirror": ((1.2, 1.6, -7.4), (-4, 1.2, -11))}
    flip = lambda p: (p[0], -p[2], p[1])  # noqa: E731
    for name in [a for a in sys.argv if a in views] or list(views):
        preview(f"assets/build/distro/{name}.png", flip(views[name][0]), flip(views[name][1]), 20, (960, 600))
else:
    export(objects, os.path.abspath("assets/build/distro/distro.glb"))
    with open("src/game/distro-plan.json", "w") as f:
        json.dump(plan, f, separators=(",", ":"))
    print("plan", len(plan["walls"]), "walls", len(plan["boxes"]), "boxes")
