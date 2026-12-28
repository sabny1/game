"""What is behind the front doors of the houses that are for sale: a small one, a family house and
one of two floors. Each stands on ground of its own outside the town, in a walled garden.

Directions as in home.py: x to the right as seen from the street, y up, z towards the street.
Also writes the floor plans that the game uses for walking.

    blender -b --factory-startup -P scripts/blender/interiors.py -- small|family|tall [preview [names]]
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import armchair, bed, block, chair, cushion, fence, floor_lamp, local, lounge, low_table, pane, picture, rug  # noqa: E402
from rooms import UP, blob, box, bpy, cloth, door, export, frame, join, parts, pipe, plan, plant, preview, rounded_box, scene, slab, solid, spin, wall  # noqa: E402
from shapes import new_object  # noqa: E402

KIND = sys.argv[sys.argv.index("--") + 1]
random.seed({"small": 3, "family": 5, "tall": 8}[KIND])
W, D = {"small": (4.6, 4.2), "family": (6.2, 5.2), "tall": (7.0, 5.6)}[KIND]  # half the house
LID = 3.0
UP2, LID2 = 3.3, 6.1
YARD = 2.6
IN, OUT = "wall-in", "wall-out"
beds, seats, hung = [], [], []
floor = 0


# ---- Building blocks ----
def outer(x0, z0, x1, z1, windows, base=0.0, lid=LID, way=None):
    """An outer wall. Windows are (from, to, sill, head) above the floor, and nobody walks through them."""
    before = len(plan["walls"])
    along = "x" if z0 == z1 else "z"
    high = UP2 if base else UP
    back = (z0 if along == "x" else x0) < 0
    wall(x0, z0, x1, z1, IN if back else OUT, OUT if back else IN, [(a, b, high + s, high + h) for a, b, s, h in windows] + ([(*way, 0.0, UP + 2.2)] if way else []), 0.2, base, lid + 0.02)
    del plan["walls"][before:]
    block(x0, z0, x1, z1)
    for a, b, s, h in windows:
        frame(a, b, high + s, high + h, z0 if along == "x" else x0, along, max(0, round((b - a) / 1.1) - 1), (), "teak-dark", True, 0.06)


def inner(x0, z0, x1, z1, doors=(), base=0.0, lid=LID, a="wall-in", b="wall-in"):
    """A wall between rooms. Doorways are (from, to)."""
    before = len(plan["walls"])
    high = UP2 if base else UP
    wall(x0, z0, x1, z1, a, b, [(p, q, high - 0.02 if base else 0.0, high + 2.1) for p, q in doors], 0.12, base, lid + 0.02)
    del plan["walls"][before:]
    along = z0 == z1
    left, end = (x0, x1) if along else (z0, z1)
    for p, q in sorted(doors) + [(end, end)]:
        if p - left > 0.01:
            block(*((left, z0, p, z0) if along else (x0, left, x0, p)))
        left = q
    for p, q in doors:
        frame(p, q, high, high + 2.1, z0 if along else x0, "x" if along else "z", glass=False, paint="teak", wide=0.06)


def skirting(x0, z0, x1, z1, y=UP):
    for a, b, c, d in ((x0, z0, x1, z0 + 0.02), (x0, z1 - 0.02, x1, z1), (x0, z0, x0 + 0.02, z1), (x1 - 0.02, z0, x1, z1)):
        slab(a, y, b, c, y + 0.09, d, "teak-dark")


def lamp(x, z, y=None):
    """A shade of rattan under the ceiling."""
    y = LID if y is None else y
    pipe([(x, y, z), (x, y - 0.42, z)], 0.006, "black", 5)
    spin([(0.2, 0), (0.19, 0.1), (0.08, 0.2), (0.02, 0.22)], x, y - 0.62, z, "rattan", 26)
    spin([(0.06, 0), (0.065, 0.05), (0.02, 0.09)], x, y - 0.6, z, "bulb", 14)


def flat_lamp(x, z, y):
    spin([(0.17, 0), (0.18, 0.02), (0.18, 0.05)], x, y - 0.05, z, "bulb", 24)


def curtains(a, b, y0, y1, c, along="x", m="linen"):
    side = 0.2 if c < 0 else -0.2
    for p, q in ((a - 0.35, a + 0.12), (b - 0.12, b + 0.35)):
        cloth(p, q, y0, y1, c + side, m, 5, along=along)
    ends = [(a - 0.45, y1 + 0.02, c + side), (b + 0.45, y1 + 0.02, c + side)]
    pipe(ends if along == "x" else [(z, y, x) for x, y, z in ends], 0.012, "brass", 8)


def television(x, z, base=UP, wide=1.5):
    """On a low cabinet against the wall at smaller x."""
    box(0.4, 0.42, wide + 0.5, x + 0.24, base, z, "teak", 0.01)
    for k in (-1, 0, 1):
        box(0.012, 0.32, (wide + 0.4) / 3 - 0.02, x + 0.445, base + 0.05, z + k * (wide + 0.4) / 3, "teak-dark", 0.004)
    solid(x, z - wide / 2 - 0.25, x + 0.46, z + wide / 2 + 0.25)
    box(0.05, wide * 0.58, wide, x + 0.13, base + 0.6, z, "black", 0.01)
    hung.append([round(x + 0.158, 3), round(base + 0.6 + wide * 0.29, 3), z, wide - 0.05, round(wide * 0.58 - 0.05, 3), round(math.pi / 2, 4), "screen", 1])
    spin([(0.05, 0), (0.09, 0.08), (0.06, 0.2), (0.07, 0.23)], x + 0.24, base + 0.42, z + wide / 2 + 0.1, "clay", 22)


def painting(x, y, z, w, h, turn, name):
    """Hung by the game, in a frame of teak. Turn 0 looks towards the street."""
    c, s = math.cos(turn), math.sin(turn)
    box(w + 0.07, h + 0.07, 0.03, x + s * 0.015, y - h / 2 - 0.035, z + c * 0.015, "teak-dark", 0.004, turn)
    hung.append([round(x + s * 0.034, 3), y, round(z + c * 0.034, 3), w, h, round(turn, 4), name, 0])


def sofa(x, z, turn, sections, fabric, base=UP, corner=0):
    lounge(x, z, turn, sections, fabric, base, corner)
    at = local(x, z, turn)
    for k in range(sections):
        px, pz = at((k - (sections - 1) / 2) * 0.86, 0.12)
        seats.append([round(px, 2), round(pz, 2), round(turn, 3), floor])
    for u, m in ((-1, "batik"), (1, "moss")):
        px, pz = at(u * (sections * 0.43 - 0.3), -0.1)
        cushion(0.42, 0.4, 0.14, px, base + 0.5, pz, m, turn - u * 0.2, 0.3)


def sleep(x, z, turn, wide, cover, base=UP, head="moss"):
    bed(x, z, turn, wide, cover, base, head)
    beds.append([x, z, floor])


def wardrobe(x0, z0, x1, z1, front, base=UP, high=2.2):
    """`front` is the side its doors are on."""
    slab(x0, base, z0, x1, base + high, z1, "teak")
    solid(x0, z0, x1, z1)
    along = front in ("+z", "-z")
    a, b = (x0, x1) if along else (z0, z1)
    n = max(2, round((b - a) / 0.55))
    c = {"+z": z1, "-z": z0, "+x": x1, "-x": x0}[front] + (0.008 if front[0] == "+" else -0.008)
    for k in range(n):
        m, wide = a + (k + 0.5) * (b - a) / n, (b - a) / n - 0.02
        box(*((wide, high - 0.1, 0.016, m, base + 0.05, c) if along else (0.016, high - 0.1, wide, c, base + 0.05, m)), "teak-dark", 0.004)
        k2 = m + (wide * 0.38 if k % 2 == 0 else -wide * 0.38)
        s = 0.02 if front[0] == "+" else -0.02
        box(*((0.02, 0.18, 0.02, k2, base + 1.0, c + s) if along else (0.02, 0.18, 0.02, c + s, base + 1.0, k2)), "brass", 0.005)


def kitchen(x0, x1, z, hob, sink, fridge, base=UP):
    """Along the back wall at `z`: cupboards below and above, a hob, a sink, and a fridge at one end."""
    top = base + 0.86
    box(x1 - x0, 0.82, 0.58, (x0 + x1) / 2, base + 0.04, z + 0.3, "moss", 0.004)
    box(x1 - x0 + 0.03, 0.04, 0.63, (x0 + x1) / 2, top, z + 0.32, "marble", 0.006)
    solid(x0, z, x1, z + 0.62)
    n = round((x1 - x0) / 0.55)
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        box((x1 - x0) / n - 0.02, 0.74, 0.014, x, base + 0.08, z + 0.595, "olive", 0.004)
        box(0.14, 0.014, 0.02, x, base + 0.74, z + 0.61, "brass", 0.004)
    slab(x0, top + 0.04, z + 0.1, x1, top + 0.56, z + 0.112, "tile-wall")
    box(0.6, 0.008, 0.46, hob, top + 0.04, z + 0.32, "black", 0.003)
    for dx, dz in ((-0.14, -0.1), (0.14, -0.1), (-0.14, 0.11), (0.14, 0.11)):
        spin([(0.075, 0), (0.078, 0.006)], hob + dx, top + 0.048, z + 0.32 + dz, "iron", 20)
    spin([(0.1, 0), (0.12, 0.02), (0.12, 0.12), (0.03, 0.14), (0.02, 0.165)], hob - 0.14, top + 0.054, z + 0.42, "steel", 24)
    box(0.7, 0.1, 0.44, hob, base + 1.62, z + 0.34, "steel", 0.01)
    box(0.24, LID - 1.84 if base == UP else 0.8, 0.24, hob, base + 1.72, z + 0.24, "steel", 0.006)
    box(0.52, 0.012, 0.38, sink, top + 0.035, z + 0.33, "steel", 0.03)
    pipe([(sink, top, z + 0.14), (sink, top + 0.3, z + 0.14), (sink, top + 0.33, z + 0.22), (sink, top + 0.26, z + 0.3)], 0.013, "steel", 10)
    box(0.72, 1.82, 0.68, fridge, base + 0.02, z + 0.44, "steel", 0.02)
    box(0.71, 0.01, 0.02, fridge, base + 1.2, z + 0.785, "black", 0.002)
    for y in (0.72, 1.32):
        box(0.02, 0.34, 0.03, fridge - 0.28, base + y, z + 0.8, "black", 0.006)
    solid(fridge - 0.36, z, fridge + 0.36, z + 0.8)
    for k in range(4):
        spin([(0.05, 0), (0.052, 0.13), (0.045, 0.15)], x0 + 0.2 + k * 0.14, top + 0.04, z + 0.24, ["white", "clay", "teak", "white"][k], 18)
    # Gallon of water on its stand, as in every kitchen here.
    gx = fridge + (0.6 if fridge < (x0 + x1) / 2 - 0.5 else -0.6)
    return gx


def table(x, z, w, d, ends=1, base=UP, m="batik"):
    box(w, 0.045, d, x, base + 0.7, z, "teak", 0.014)
    for u in (-1, 1):
        for v in (-1, 1):
            box(0.06, 0.7, 0.06, x + u * (w / 2 - 0.09), base, z + v * (d / 2 - 0.09), "teak", 0.006)
    solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2)
    n = max(1, int(w / 0.72))
    for k in range(n):
        u = x + (k - (n - 1) / 2) * 0.74
        for turn, v in ((math.pi, d / 2 + 0.2), (0, -d / 2 - 0.2)):
            chair(u, z + v, turn, "linen", base)
            seats.append([round(u, 2), round(z + v, 2), round(turn, 3), floor, 0.47])
    box(w * 0.8, 0.006, 0.34, x, base + 0.746, z, m, 0.002)
    spin([(0.12, 0), (0.22, 0.06), (0.21, 0.065), (0.11, 0.014)], x, base + 0.75, z, "white", 28)
    for k, (dx, dz) in enumerate(((0, 0.07), (0.08, -0.02), (-0.08, -0.03))):
        blob(x + dx, base + 0.83, z + dz, 0.05, 0.047, 0.05, "fruit" if k % 2 else "banana")


def bathroom(x0, z0, x1, z1, base=UP, right=True):
    """Toilet and basin along the wall at z0, the shower in the corner at z1. `right`: that corner is at x1."""
    slab(x0, base, z0, x1, base + 0.006, z1, "tile")
    for a, b, c, d in ((x0, z0, x1, z0 + 0.012), (x0, z1 - 0.012, x1, z1), ((x1 - 0.012, z0, x1, z1) if right else (x0, z0, x0 + 0.012, z1))):
        slab(a, base, b, c, base + 1.5, d, "tile-wall")
    s, wx = (1, x1) if right else (-1, x0)
    tx, bx = wx - s * 0.55, wx - s * 1.5
    spin([(0.13, 0), (0.12, 0.2), (0.19, 0.36), (0.2, 0.4), (0.17, 0.41), (0.13, 0.36), (0.02, 0.3)], tx, base, z0 + 0.46, "white", 30, 0.92)
    box(0.4, 0.36, 0.18, tx, base + 0.4, z0 + 0.12, "white", 0.03)
    solid(tx - 0.22, z0, tx + 0.22, z0 + 0.7)
    box(0.8, 0.5, 0.44, bx, base + 0.32, z0 + 0.25, "teak", 0.01)
    box(0.84, 0.04, 0.48, bx, base + 0.82, z0 + 0.26, "marble", 0.008)
    spin([(0.09, 0), (0.18, 0.09), (0.17, 0.1), (0.07, 0.02)], bx, base + 0.86, z0 + 0.27, "white", 26)
    pipe([(bx, base + 0.86, z0 + 0.06), (bx, base + 1.1, z0 + 0.06), (bx, base + 1.11, z0 + 0.18)], 0.012, "steel", 8)
    box(0.7, 0.9, 0.02, bx, base + 1.12, z0 + 0.03, "teak-dark", 0.006)
    box(0.62, 0.82, 0.012, bx, base + 1.16, z0 + 0.044, "steel", 0.002)
    solid(bx - 0.42, z0, bx + 0.42, z0 + 0.5)
    # Shower behind glass.
    sx = wx - s * 0.98
    slab(sx - 0.006, base, z1 - 1.0, sx + 0.006, base + 2.0, z1, "pane")
    block(sx, z1 - 1.0, sx, z1)
    pipe([(wx - s * 0.05, base + 0.9, z1 - 0.5), (wx - s * 0.05, base + 2.12, z1 - 0.5), (wx - s * 0.42, base + 2.14, z1 - 0.5)], 0.012, "steel", 8)
    spin([(0.12, 0), (0.12, 0.014)], wx - s * 0.42, base + 2.11, z1 - 0.5, "steel", 22)


def shelf(x, z, long, base=UP, along="z", rows=5):
    """Books and pots, open on both sides."""
    a = (z if along == "z" else x) - long / 2
    put = (lambda w, h, d, u, y, m, b=0.004: box(d, h, w, x, y, u, m, b)) if along == "z" else (lambda w, h, d, u, y, m, b=0.004: box(w, h, d, u, y, z, m, b))
    for u in (a, a + long):
        put(0.035, rows * 0.4 + 0.06, 0.3, u, base, "teak-dark")
    for k in range(rows + 1):
        put(long, 0.03, 0.3, a + long / 2, base + 0.04 + k * 0.4, "teak-dark")
    for k in range(rows):
        u, end, y = a + 0.05, a + long - 0.06, base + 0.07 + k * 0.4
        while u < end:
            if random.random() < 0.08:
                spin([(0.04, 0), (0.08, 0.06), (0.07, 0.15), (0.035, 0.2), (0.045, 0.22)], *((x, y, u + 0.1) if along == "z" else (u + 0.1, y, z)), random.choice(["white", "clay", "charcoal"]), 18)
                u += 0.24
                continue
            t = random.uniform(0.02, 0.045)
            put(t, random.uniform(0.2, 0.3), random.uniform(0.15, 0.2), u + t / 2, y, random.choice(["paper", "cream", "charcoal", "blue", "red", "white", "olive", "teak", "linen"]), 0.003)
            u += t + 0.002 + (0.2 if random.random() < 0.05 else 0)
    solid(*((x - 0.16, a, x + 0.16, a + long) if along == "z" else (a, z - 0.16, a + long, z + 0.16)))


def desk(x, z, turn, base=UP, wide=1.3):
    at = local(x, z, turn)
    box(wide, 0.04, 0.6, x, base + 0.71, z, "teak", 0.008, turn)
    for u in (-wide / 2 + 0.05, wide / 2 - 0.05):
        px, pz = at(u, 0)
        box(0.05, 0.71, 0.54, px, base, pz, "black", 0.006, turn)
    px, pz = at(0, -0.16)
    box(0.74, 0.42, 0.03, px, base + 0.86, pz, "black", 0.008, turn)
    box(0.05, 0.14, 0.05, px, base + 0.74, pz, "black", 0.005, turn)
    px, pz = at(0, 0.12)
    box(0.42, 0.02, 0.14, px, base + 0.75, pz, "charcoal", 0.005, turn)
    a, c = at(-wide / 2, -0.3), at(wide / 2, 0.3)
    solid(a[0], a[1], c[0], c[1])
    px, pz = at(0, 0.62)
    chair(px, pz, turn + math.pi, "charcoal", base)
    seats.append([round(px, 2), round(pz, 2), round(turn + math.pi, 3), floor, 0.47])


def front_door(a, b):
    """Shut: the game opens it. Teak planks with a brass handle, and the mat before it."""
    frame(a, b, UP, UP + 2.2, D, glass=False, paint="teak-dark", wide=0.07)
    for k in range(6):
        w = (b - a - 0.14) / 6
        box(w - 0.006, 2.1, 0.05, a + 0.07 + (k + 0.5) * w, UP + 0.01, D, "teak", 0.006)
    pipe([(b - 0.2, UP + 0.9, D - 0.09), (b - 0.2, UP + 1.3, D - 0.09)], 0.014, "brass", 10)
    rug((a + b) / 2, D - 0.62, 0.95, 0.6, "sack")
    # Slippers, left at the door.
    for k in range(3):
        for s in (-0.055, 0.055):
            box(0.09, 0.03, 0.25, b + 0.35 + k * 0.28 + s, UP, D - 0.35, ("black", "blue", "teak")[k], 0.012)


def shell(ground):
    slab(-W, 0, -D, W, UP, D, ground)
    slab(-W, LID, -D, W, LID + 0.2, D, "ceiling") if KIND != "tall" else None
    skirting(-W + 0.1, -D + 0.1, W - 0.1, D - 0.1)


# ---- Three houses ----
if KIND == "small":
    shell("tile")
    outer(-W, D, W, D, [(-3.7, -1.3, 0.75, 2.2), (2.5, 3.5, 1.3, 2.2)], way=(0.1, 1.1))
    outer(-W, -D, W, -D, [(-2.9, -1.5, 1.05, 2.1), (2.0, 3.8, 0.8, 2.2)])
    outer(-W, -D, -W, D, [(-1.6, -0.2, 0.9, 2.2)])
    outer(W, -D, W, D, [(-2.6, -1.0, 0.9, 2.2)])
    inner(1.5, -D, 1.5, D, [(-0.75, 0.15), (2.1, 2.95)], a="wall-room", b=IN)
    inner(1.5, 0.7, W, 0.7, a=IN, b="wall-room")
    front_door(0.1, 1.1)
    DOOR = (0.6, D)
    # Living room by the window.
    rug(-2.5, 1.9, 2.6, 2.0, "cream")
    television(-W + 0.1, 1.9)
    sofa(-1.35, 1.9, -math.pi / 2, 2, "sofa")
    low_table(-2.75, 1.9, 0.6, 0.9, top="teak")
    curtains(-3.7, -1.3, UP + 0.1, UP + 2.45, D)
    floor_lamp(-4.1, 3.6)
    plant(-0.75, UP, 3.7, 0.9, 13, 0.3, "clay", 0.17)
    solid(-0.97, 3.5, -0.53, 3.92)
    painting(1.44, UP + 1.55, 1.2, 0.8, 1.04, -math.pi / 2, "dusk")
    lamp(-2.4, 1.9)
    # Kitchen along the back, and a table for four.
    gx = kitchen(-3.6, 0.6, -D + 0.1, -0.4, -2.2, -4.1)
    table(-1.6, -1.55, 1.5, 0.8)
    lamp(-1.6, -1.55)
    shelf(1.22, -1.9, 1.5)
    # Bedroom.
    slab(1.56, UP, -D + 0.1, W - 0.1, UP + 0.004, 0.64, "teak-floor")
    rug(3.0, -1.6, 2.4, 1.6, "linen")
    sleep(3.0, -2.75, 0, 1.5, "moss", head="linen")
    wardrobe(2.7, 0.05, 4.45, 0.62, "-z")
    curtains(2.0, 3.8, UP + 0.1, UP + 2.45, -D)
    lamp(3.0, -1.2)
    bathroom(1.56, 0.76, W - 0.1, D - 0.1)
    flat_lamp(3.0, 2.4, LID)
elif KIND == "family":
    shell("terrazzo")
    outer(-W, D, W, D, [(-5.3, -1.7, 0.5, 2.3), (3.0, 5.0, 0.8, 2.2)], way=(0.2, 1.3))
    outer(-W, -D, W, -D, [(-3.6, -1.8, 1.05, 2.1), (3.0, 5.0, 0.8, 2.2)])
    outer(-W, -D, -W, D, [(-2.4, -0.8, 0.9, 2.2)])
    outer(W, -D, W, D, [(-0.1, 0.6, 1.4, 2.2)])
    inner(1.9, -D, 1.9, D, [(-2.1, -1.2), (-0.1, 0.75), (1.9, 2.8)], a="wall-room", b=IN)
    inner(1.9, -0.85, W, -0.85, a=IN, b="wall-room")
    inner(1.9, 1.45, W, 1.45, a="wall-room", b=IN)
    front_door(0.2, 1.3)
    DOOR = (0.75, D)
    rug(-3.5, 2.6, 3.6, 2.8, "cream")
    television(-W + 0.1, 2.6, wide=1.75)
    sofa(-1.75, 2.6, -math.pi / 2, 3, "linen")
    armchair(-3.9, 0.75, 0.1, "sofa")
    seats.append([-3.9, 0.8, 0.1, 0])
    low_table(-3.45, 2.6, 0.75, 1.25)
    box(0.3, 0.03, 0.22, -3.45, UP + 0.34, 2.4, "charcoal", 0.004, 0.2)
    box(0.26, 0.025, 0.19, -3.45, UP + 0.37, 2.4, "red", 0.004, 0.05)
    curtains(-5.3, -1.7, UP + 0.1, UP + 2.55, D)
    floor_lamp(-5.7, 4.4)
    plant(-5.5, UP, 0.7, 1.3, 15, 0.4, "charcoal", 0.22)
    solid(-5.8, 0.4, -5.2, 1.0)
    painting(1.84, UP + 1.55, 3.9, 1.5, 0.94, -math.pi / 2, "volcano")
    lamp(-3.5, 2.6)
    lamp(0.7, 3.4)
    # A low shelf keeps the kitchen apart.
    shelf(-0.55, -0.35, 1.9, along="x", rows=2)
    gx = kitchen(-4.9, 0.6, -D + 0.1, -0.6, -2.7, -5.5)
    table(-2.7, -2.5, 2.1, 0.95)
    lamp(-3.2, -2.5)
    lamp(-2.2, -2.5)
    painting(-W + 0.1, UP + 1.5, -3.3, 0.7, 0.9, math.pi / 2, "dusk")
    # Main bedroom at the back.
    slab(1.96, UP, -D + 0.1, W - 0.1, UP + 0.004, -0.91, "teak-floor")
    rug(4.0, -2.6, 3.0, 1.8, "linen")
    sleep(4.0, -3.75, 0, 1.8, "batik", head="cream")
    wardrobe(3.3, -1.5, 5.7, -0.93, "-z")
    curtains(3.0, 5.0, UP + 0.1, UP + 2.45, -D)
    lamp(4.0, -2.4)
    bathroom(1.96, -0.79, W - 0.1, 1.39)
    flat_lamp(4.0, 0.3, LID)
    # A room for a child, or for work.
    slab(1.96, UP, 1.51, W - 0.1, UP + 0.004, D - 0.1, "teak-floor")
    sleep(5.25, 3.0, 0, 1.0, "blue", head="linen")
    desk(3.1, 4.55, math.pi)
    shelf(3.6, 1.72, 1.3, along="x")
    curtains(3.0, 5.0, UP + 0.1, UP + 2.45, D, m="cream")
    lamp(3.7, 3.2)
else:
    ST = dict(x0=1.9, x1=3.1, z0=2.7, z1=-2.6)
    shell("marble")
    outer(-W, D, W, D, [(-6.2, -1.8, 0.05, 2.5), (4.0, 6.2, 0.5, 2.3)], way=(0.1, 1.3))
    outer(-W, -D, W, -D, [(-5.6, -2.2, 0.05, 2.5), (4.6, 6.0, 1.05, 2.1)])
    outer(-W, -D, -W, D, [(-3.0, -1.4, 0.9, 2.2)])
    outer(W, -D, W, D, [(0.6, 2.6, 0.8, 2.2)])
    inner(3.2, ST["z1"], 3.2, ST["z0"])
    front_door(0.1, 1.3)
    DOOR = (0.7, D)
    # Living room over the whole depth of the house.
    slab(-W + 0.1, UP, 0.2, -W + 0.16, LID, 4.6, "clad")
    rug(-4.0, 2.4, 4.4, 3.4, "cream")
    television(-W + 0.16, 2.4, wide=2.0)
    sofa(-2.0, 2.4, -math.pi / 2, 3, "linen")
    sofa(-4.2, 0.35, 0, 2, "sofa")
    low_table(-4.1, 2.5, 0.8, 1.4)
    curtains(-6.2, -1.8, UP + 0.02, UP + 2.7, D)
    plant(-6.5, UP, 5.0, 1.5, 17, 0.45, "charcoal", 0.24)
    solid(-6.85, 4.7, -6.2, 5.35)
    lamp(-4.0, 2.4)
    shelf(-6.72, -2.2, 2.2, rows=6)
    armchair(-4.6, -3.7, 0.5, "moss")
    armchair(-3.0, -3.7, -0.5, "moss")
    seats += [[-4.6, -3.65, 0.5, 0], [-3.0, -3.65, -0.5, 0]]
    low_table(-3.8, -2.7, 0.7, 0.7, top="teak")
    curtains(-5.6, -2.2, UP + 0.02, UP + 2.7, -D)
    floor_lamp(-2.0, -4.6)
    painting(-1.0, UP + 1.6, -D + 0.1, 1.0, 1.3, 0, "dusk")
    lamp(-3.8, -2.6)
    lamp(0.8, 3.8)
    lamp(0.8, -3.4)
    # Kitchen and dining room on the other side of the stairs.
    gx = kitchen(3.3, 6.0, -D + 0.1, 3.9, 5.3, 6.45)
    table(5.1, 0.9, 1.1, 2.0)
    lamp(5.1, 0.4)
    lamp(5.1, 1.5)
    lamp(5.0, -3.2)
    curtains(4.0, 6.2, UP + 0.1, UP + 2.55, D)
    plant(6.4, UP, 4.9, 1.2, 14, 0.36, "white", 0.2)
    solid(6.1, 4.6, 6.7, 5.2)
    painting(3.26, UP + 1.5, 0.9, 1.5, 0.94, math.pi / 2, "volcano")
    # Stairs: teak on a wall of glass and steel.
    steps, rise = 18, (UP2 - UP) / 18
    run = (ST["z0"] - ST["z1"]) / steps
    cx = (ST["x0"] + ST["x1"]) / 2
    for k in range(steps):
        z = ST["z0"] - (k + 0.5) * run
        box(ST["x1"] - ST["x0"] - 0.04, 0.06, run + 0.05, cx, UP + (k + 1) * rise - 0.06, z, "teak", 0.01)
    long = math.hypot(steps * run, steps * rise)
    parts.append(rounded_box((0.16, long, 0.24), (cx, -(ST["z0"] + ST["z1"]) / 2, (UP + UP2) / 2 - 0.16), "charcoal", 0.01, (math.atan2(steps * rise, steps * run), 0, 0)))
    verts = [(ST["x0"] + 0.02, -z, y) for z, y in ((ST["z0"], UP + 0.12), (ST["z1"], UP2 + 0.05), (ST["z1"], UP2 + 0.95), (ST["z0"], UP + 1.02))]
    parts.append(new_object("glass", verts, [(0, 1, 2, 3)], "pane", smooth=False))
    pipe([(ST["x0"] + 0.02, UP + 1.03, ST["z0"]), (ST["x0"] + 0.02, UP2 + 0.96, ST["z1"])], 0.022, "steel", 10)
    block(ST["x0"], ST["z0"], ST["x0"], ST["z1"])
    block(ST["x0"], ST["z1"], 3.2, ST["z1"])
    # Ceiling and upper floor, open above the stairs.
    for x0, z0, x1, z1 in ((-W, -D, ST["x0"], D), (ST["x1"], -D, W, D), (ST["x0"], -D, ST["x1"], ST["z1"]), (ST["x0"], ST["z0"], ST["x1"], D)):
        slab(x0, LID, z0, x1, UP2 - 0.02, z1, "ceiling")
        slab(x0, UP2 - 0.02, z0, x1, UP2, z1, "teak-floor")
    slab(-W, LID2, -D, W, LID2 + 0.2, D, "ceiling")

    ground, plan["walls"] = plan["walls"], []
    things, plan["boxes"] = plan["boxes"], []
    floor = 1
    B = dict(base=LID, lid=LID2)
    outer(-W, D, W, D, [(-5.2, -4.0, 1.3, 2.2), (-0.8, 1.4, 0.6, 2.2), (4.0, 6.2, 0.8, 2.2)], **B)
    outer(-W, -D, W, -D, [(-5.6, -2.2, 0.5, 2.2), (4.0, 6.0, 0.8, 2.2)], **B)
    outer(-W, -D, -W, D, [], **B)
    outer(W, -D, W, D, [(1.4, 3.4, 0.8, 2.2)], **B)
    inner(-1.0, -D, -1.0, D, [(-3.2, -2.3), (2.6, 3.45)], a=IN, b="wall-room", **B)
    inner(-W, 0.9, -1.0, 0.9, a=IN, b="wall-room", **B)
    inner(3.2, -D, 3.2, D, [(-4.6, -3.7), (3.6, 4.5)], a="wall-room", b=IN, **B)
    inner(3.2, -0.4, W, -0.4, a="wall-room", b="wall-room", **B)
    fence([(ST["x0"], ST["z1"] + 0.02), (ST["x0"], ST["z0"]), (3.14, ST["z0"])], UP2)
    # Main bedroom.
    rug(-4.0, -2.4, 3.8, 2.4, "cream", UP2)
    sleep(-4.0, -3.95, 0, 1.9, "linen", UP2)
    wardrobe(-4.9, 0.26, -2.2, 0.84, "-z", UP2)
    curtains(-5.6, -2.2, UP2 + 0.05, UP2 + 2.5, -D)
    armchair(-6.2, -0.6, 1.2, "moss", UP2)
    seats.append([-6.15, -0.6, 1.2, 1])
    lamp(-4.0, -1.8, LID2)
    painting(-W + 0.1, UP2 + 1.5, -2.8, 1.5, 0.94, math.pi / 2, "volcano")
    bathroom(-W + 0.1, 0.96, -1.06, D - 0.1, UP2, right=False)
    flat_lamp(-4.0, 3.2, LID2)
    # Landing: a bench by the window.
    sofa(0.5, 4.75, math.pi, 2, "moss", UP2)
    curtains(-0.5, 1.1, UP2 + 0.1, UP2 + 2.5, D)
    lamp(0.5, 1.0, LID2)
    lamp(0.8, -4.0, LID2)
    painting(-0.94, UP2 + 1.5, 0.0, 0.8, 1.04, math.pi / 2, "dusk")
    # Children's room and study.
    rug(5.1, -2.6, 2.4, 1.8, "blue", UP2)
    sleep(5.6, -4.15, 0, 1.2, "yellow", UP2, "linen")
    wardrobe(4.2, -1.02, 6.4, -0.46, "-z", UP2)
    curtains(4.0, 6.0, UP2 + 0.1, UP2 + 2.5, -D, m="cream")
    lamp(5.1, -2.6, LID2)
    desk(5.1, 0.05, 0, UP2, 1.6)
    shelf(6.68, 4.3, 1.7, UP2)
    sofa(5.0, 4.75, math.pi, 2, "sofa", UP2)
    curtains(4.0, 6.2, UP2 + 0.1, UP2 + 2.5, D)
    lamp(5.0, 2.4, LID2)

# A gallon of water on a stand beside the fridge.
if KIND != "tall":
    box(0.34, 0.5, 0.34, gx + (0.0 if KIND == "small" else 0.0), UP + 0.9, -D + 0.42, "white", 0.02)
    spin([(0.13, 0), (0.135, 0.26), (0.05, 0.34)], gx, UP + 1.4, -D + 0.42, "clear", 24)

# ---- The garden outside the windows ----
G = 3.2
for x0, z0, x1, z1 in ((-W - G, D, W + G, D + G), (-W - G, -D - G, W + G, -D), (-W - G, -D, -W, D), (W, -D, W + G, D)):
    slab(x0, -0.04, z0, x1, 0.02, z1, "lawn")
for x0, z0, x1, z1 in ((-W - G, D + G - 0.15, W + G, D + G), (-W - G, -D - G, W + G, -D - G + 0.15), (-W - G, -D - G, -W - G + 0.15, D + G), (W + G - 0.15, -D - G, W + G, D + G)):
    slab(x0, 0, z0, x1, YARD, z1, "wall-out")
    slab(x0 - 0.03, YARD, z0 - 0.03, x1 + 0.03, YARD + 0.07, z1 + 0.03, "clad")


def bush(x, z, r, y=0.0):
    for k in range(5):
        a = k * 1.3 + x
        blob(x + math.cos(a) * r * 0.5, y + r * (0.55 + 0.2 * (k % 3)), z + math.sin(a) * r * 0.4, r * 0.62, r * 0.55, r * 0.6, "leafy")


for side in (-1, 1):
    x = -W - 1.5
    while x < W + 2:
        bush(x, side * (D + G - 0.7), random.uniform(0.5, 0.95))
        x += random.uniform(1.0, 1.9)
    z = -D
    while z < D:
        bush(side * (W + G - 0.7), z, random.uniform(0.5, 0.9))
        z += random.uniform(1.1, 2.0)
# Tree tops above the wall, so that the street feels near.
for k in range(16):
    a = 2 * math.pi * k / 16
    bush(math.cos(a) * (W + G + 3.2), math.sin(a) * (D + G + 3.2), random.uniform(1.6, 2.4), random.uniform(0.6, 2.2))

if KIND != "tall":
    ground, things, high_walls, high_boxes = plan["walls"], plan["boxes"], [], []
else:
    high_walls, high_boxes = plan["walls"], plan["boxes"]

name = f"house-{KIND}"
objects = [join(name, parts)]
if "preview" in sys.argv:
    wanted = sys.argv[sys.argv.index("preview") + 1 :]
    for x, y, z in ((-W / 2, 2.9, D / 2), (-W / 2, 2.9, -D / 2), (W / 2 + 0.6, 2.9, D / 2), (W / 2 + 0.6, 2.9, -D / 2)) + (((-W / 2, 6.0, D / 2), (-W / 2, 6.0, -D / 2), (0.5, 6.0, 0), (W / 2 + 0.6, 6.0, D / 2), (W / 2 + 0.6, 6.0, -D / 2)) if KIND == "tall" else ()):
        light = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
        light.data.energy, light.data.size = 70, 1.2
        light.location = (x, -z, y)
        scene.collection.objects.link(light)
    U = UP2 + 1.65
    views = {
        "small": {"in": ((0.6, 3.6, 1.75), (-2.6, -1.0, 0.9)), "back": ((0.9, -2.9, 1.75), (-2.5, 3.0, 0.8)), "bed": ((1.8, 0.2, 1.75), (3.6, -3.5, 0.7)), "bath": ((1.75, 3.7, 1.75), (4.2, 0.9, 0.8))},
        "family": {"in": ((0.8, 4.6, 1.75), (-3.6, -1.0, 0.8)), "back": ((0.9, -3.9, 1.75), (-3.0, 3.0, 0.8)), "bed": ((2.2, -1.2, 1.75), (4.6, -4.6, 0.6)), "bath": ((2.2, 1.1, 1.75), (5.6, -0.4, 0.7)), "child": ((2.2, 1.9, 1.75), (5.0, 4.4, 0.7))},
        "tall": {"in": ((1.0, 4.9, 1.75), (-4.0, -1.0, 0.9)), "stairs": ((-0.6, 5.0, 1.75), (3.0, -1.5, 1.7)), "kitchen": ((3.6, 4.6, 1.75), (5.4, -4.0, 0.9)), "master": ((-1.4, 0.0, U), (-5.0, -4.4, UP2 + 0.6)), "landing": ((0.6, -4.9, U), (0.8, 4.0, UP2 + 0.8)), "study": ((3.6, 4.9, U), (5.6, 0.0, UP2 + 0.8)), "bath": ((-1.4, 5.0, U), (-6.0, 1.2, UP2 + 0.7))},
    }[KIND]
    for view, (eye, target) in views.items():
        if not wanted or view in wanted:
            preview(f"assets/build/interiors/{KIND}-{view}.png", (eye[0], -eye[1], eye[2]), (target[0], -target[1], target[2]), 20, (640, 400))
else:
    export(objects, os.path.abspath(f"assets/build/interiors/{name}.glb"))
    stair = [ST["x0"], ST["z1"], ST["x1"], ST["z0"]] if KIND == "tall" else None
    with open(f"src/game/{name}-plan.json", "w") as f:
        json.dump({"half": [W, D], "door": DOOR, "walls": [ground, high_walls], "boxes": [things, high_boxes], "stair": stair, "up": UP2, "beds": beds, "seats": seats, "hung": hung}, f, separators=(",", ":"))
    print("plan", KIND, len(ground), len(high_walls), "walls", len(things), len(high_boxes), "boxes", len(parts), "parts")
