"""Jalan Ijen with its church, Jalan Semeru with the stadium, Jalan Bromo and Slamet Riyadi.

  node scripts/ring-plan.mjs && blender -b --factory-startup -P scripts/blender/avenue.py [-- preview cathedral]

Outlines come from src/game/avenue.ts. Shapes and colours are read from the owner's
screenshots (docs/photo-notes.md); backs that no picture shows are plain. Names are our own.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from housekit import *  # noqa: E402, F403
from solid import lettering  # noqa: E402

PLAN = json.load(open("assets/build/ring/avenue.json", encoding="utf8"))
xy = lambda p: (p["x"], p["z"])
HOUSES.update({h["name"]: [xy(p) for p in h["points"]] for h in PLAN["houses"]})
WORDS = []


def between(p, q, name="street"):
    h = House.__new__(House)
    h.a, h.b = p, q
    h.long = math.hypot(q[0] - p[0], q[1] - p[1])
    h.c, h.s = (q[0] - p[0]) / h.long, (q[1] - p[1]) / h.long
    h.part, h.body, h.y, h.high, h.wall, h.name = Shape(), Shape(), 0.0, 0.0, WHITE, name
    h.taken, h.plain, h.trade, h.tone, h.busy, h.flat = [], True, None, None, 0, False
    DONE.append(h)
    return h


def standing(at, facing, name):
    """A piece drawn around a spot, looking the way `facing` says."""
    return between(at, (at[0] + math.cos(facing), at[1] - math.sin(facing)), name)


def tiles(colour):
    name = f"roof{colour}"
    if name not in bpy.data.materials:
        copy = bpy.data.materials[paint(colour)].copy()
        copy.name = name
    return name


def words(h, text, size, x, y, z, material):
    f = math.atan2(-h.s, h.c)
    WORDS.append((h, lettering(text, size, tuple(h.world(x, y, z)), 0.0, material, 0.03, f)))


SLATE, CLAY, PINK, BRICKROOF, GREYTILE = tiles("#4a4a4d"), tiles("#8a4a35"), tiles("#b0604c"), tiles("#7a4032"), tiles("#6b6660")
PURE, STONE, BLOCK, RIM = paint("#f1efe9"), paint("#77736b"), paint("#5c5a56"), paint("#cfcabd")
YELLOW, ORANGE, REDBROWN, MAROON = paint("#e8b62c"), paint("#d8602b"), paint("#5a3226"), paint("#38201c")
BLUE, DEEPBLUE, GREEN, RED = paint("#5ba6d6"), paint("#28527f"), paint("#5f9e3c"), paint("#c23a30")
TEAL, PALEGREEN, SAND, BEIGE = paint("#4f8f82"), paint("#c3d6c9"), paint("#cdb98f"), paint("#dcc9a0")
IRON, HEDGE, COPPER = paint("#26282a"), paint("#3f5f2c"), paint("#a86a3c", 0.45, 0.2)


# ---- Tools ----

def gable(s, x0, x1, z0, z1, y, rise, mat, wall, over=0.55, along="z", under=SOFFIT):
    """A roof with two slopes. Its ridge runs away from the street, or along it."""
    t = y + rise
    if along == "z":
        m, k = (x0 + x1) / 2, rise / ((x1 - x0) / 2)
        lo, a, b, c, d = y - over * k, x0 - over, x1 + over, z0 - over, z1 + over
        slopes = [[(a, lo, c), (a, lo, d), (m, t, d), (m, t, c)], [(b, lo, d), (b, lo, c), (m, t, c), (m, t, d)]]
        walls = [[(x0, y, z1), (x1, y, z1), (m, t, z1)], [(x1, y, z0), (x0, y, z0), (m, t, z0)]]
    else:
        m, k = (z0 + z1) / 2, rise / ((z1 - z0) / 2)
        lo, a, b, c, d = y - over * k, x0 - over, x1 + over, z0 - over, z1 + over
        slopes = [[(a, lo, d), (b, lo, d), (b, t, m), (a, t, m)], [(b, lo, c), (a, lo, c), (a, t, m), (b, t, m)]]
        walls = [[(x0, y, z0), (x0, y, z1), (x0, t, m)], [(x1, y, z1), (x1, y, z0), (x1, t, m)]]
    for q in slopes:
        s.quad([(px, py + 0.14, pz) for px, py, pz in q], mat)
        s.quad(q[::-1], under)
        for i in range(4):
            p, r = q[i], q[(i + 1) % 4]
            s.quad([p, r, (r[0], r[1] + 0.14, r[2]), (p[0], p[1] + 0.14, p[2])], under)
    for q in walls:
        s.quad(q, wall)


def barge(s, x0, x1, z, y, rise, colour, over=0.55, wide=0.35, thick=0.12):
    """The painted board that follows a gable."""
    m, k = (x0 + x1) / 2, rise / ((x1 - x0) / 2)
    for a, b in (((x0 - over, y - over * k), (m, y + rise)), ((m, y + rise), (x1 + over, y - over * k))):
        s.quad([(a[0], a[1] - wide, z), (b[0], b[1] - wide, z), (b[0], b[1] + 0.16, z), (a[0], a[1] + 0.16, z)], colour)
        s.quad([(a[0], a[1] - wide, z - thick), (b[0], b[1] - wide, z - thick), (b[0], b[1] - wide, z), (a[0], a[1] - wide, z)], colour)


def arched(s, x, y, w, tall, z, colour, rim=None, wide=0.2, proud=0.06, n=8):
    """A round-topped opening on a wall: half width w, `tall` to its crown."""
    def line(w, tall):
        return [(-w, 0), (w, 0)] + [(w * math.cos(math.pi * k / n), tall - w + w * math.sin(math.pi * k / n)) for k in range(n + 1)]
    if rim:
        s.quad([(x + a, y + b, z + proud) for a, b in line(w + wide, tall + wide)], rim)
        edge = line(w + wide, tall + wide)[1:]
        for (a, b), (c, d) in zip(edge, edge[1:]):
            s.quad([(x + a, y + b, z + proud), (x + a, y + b, z), (x + c, y + d, z), (x + c, y + d, z + proud)], rim)
    s.quad([(x + a, y + b, z + proud + 0.02) for a, b in line(w, tall)], colour)


def disc(s, x, y, z, r, colour, n=18):
    s.quad([(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n), z) for k in range(n)], colour)


def cross(s, x, y, z, high, colour, thick=0.09):
    s.box(x - thick, y, z - thick, x + thick, y + high, z + thick, colour)
    s.box(x - high * 0.3, y + high * 0.58, z - thick, x + high * 0.3, y + high * 0.58 + thick * 2, z + thick, colour)


def pickets(h, x0, x1, y0, y1, colour, step=0.16, z=0.0, spear=False):
    h.part.box(x0, y0 + 0.12, z - 0.02, x1, y0 + 0.17, z + 0.02, colour)
    h.part.box(x0, y1 - 0.16, z - 0.02, x1, y1 - 0.11, z + 0.02, colour)
    n = max(1, int((x1 - x0) / step))
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        h.part.box(x - 0.014, y0, z - 0.014, x + 0.014, y1 + (0.08 if spear and k % 2 else 0), z + 0.014, colour, "td")


def fence(h, x0, x1, z, posts=3.0, foot=0.5, high=1.6, wall=PURE, bars=IRON, gate=None, cap=None, spear=True):
    """Posts, a low wall and iron between them, in front of a house."""
    n = max(1, round((x1 - x0) / posts))
    for k in range(n + 1):
        x = x0 + k * (x1 - x0) / n
        if gate and gate[0] + 0.1 < x < gate[1] - 0.1:
            continue
        h.part.box(x - 0.18, 0, z - 0.18, x + 0.18, high + 0.1, z + 0.18, wall, "d")
        h.part.box(x - 0.24, high + 0.1, z - 0.24, x + 0.24, high + 0.2, z + 0.24, cap or wall)
    for k in range(n):
        a, b = x0 + k * (x1 - x0) / n + 0.18, x0 + (k + 1) * (x1 - x0) / n - 0.18
        if gate and gate[0] < (a + b) / 2 < gate[1]:
            continue
        h.part.box(a, 0, z - 0.1, b, foot, z + 0.1, wall, "d")
        if bars:
            pickets(h, a, b, foot + 0.05, high, bars, z=z, spear=spear)


def garden(h, x0, x1, z0, z1, seed=1):
    r = random.Random(seed)
    for k in range(int((x1 - x0) / 1.5)):
        h.plant(r.choice(("bush", "shrub", "croton", "shrub")), x0 + (k + 0.5) * 1.5 + r.uniform(-0.4, 0.4), 0, r.uniform(z0, z1), r.uniform(0.6, 1.1), plants.MIXED if r.random() < 0.4 else plants.GREEN)


# ---- The church of Jalan Ijen ----

def cathedral():
    h = house("cathedral", PURE, 5.2, side=PURE, roof=None)
    s, w = h.part, h.long
    deep, m, t = 42.0, w / 2, 5.3
    nave0, nave1 = 2.7, w - 2.7

    def tower(x0, x1):
        # Four walls that lean in a little, in three stages.
        for (y0, g0), (y1, g1) in zip(((0, 0.0), (9.4, 0.12), (17.2, 0.26)), ((9.4, 0.12), (17.2, 0.26), (21.6, 0.3))):
            a, b, c, d = (x0 + g0, x1 - g0, -t + g0, -g0), (x0 + g1, x1 - g1, -t + g1, -g1), y0, y1
            s.quad([(a[0], c, a[3]), (a[1], c, a[3]), (b[1], d, b[3]), (b[0], d, b[3])], PURE)
            s.quad([(a[1], c, a[2]), (a[0], c, a[2]), (b[0], d, b[2]), (b[1], d, b[2])], PURE)
            s.quad([(a[0], c, a[2]), (a[0], c, a[3]), (b[0], d, b[3]), (b[0], d, b[2])], PURE)
            s.quad([(a[1], c, a[3]), (a[1], c, a[2]), (b[1], d, b[2]), (b[1], d, b[3])], PURE)
        mx = (x0 + x1) / 2
        s.box(x0 - 0.06, 0, -t, x1 + 0.06, 1.1, 0.06, STONE, "bd")
        # Piers on the corners, and a cornice where the bells hang.
        for x in (x0 + 0.02, x1 - 0.72):
            s.box(x, 0, -0.4, x + 0.7, 16.6, 0.16, PURE, "bd")
        s.box(x0 + 0.05, 16.6, -t + 0.05, x1 - 0.05, 16.9, 0.12, PURE)
        s.box(x0 + 0.02, 21.4, -t + 0.02, x1 - 0.02, 21.75, 0.02, PURE)
        for k in (-1, 0, 1):
            x = mx + k * 0.95
            s.box(x - 0.36, 17.3, -0.3, x + 0.36, 20.9, -0.2, RIM, "b")
            s.quad([(x - 0.25, 17.5, -0.18), (x + 0.25, 17.5, -0.18), (x + 0.25, 20.7, -0.18), (x - 0.25, 20.7, -0.18)], MAROON)
            for j in range(10):
                s.box(x - 0.25, 17.55 + j * 0.32, -0.18, x + 0.25, 17.62 + j * 0.32, -0.12, REDBROWN, "b")
            for side in (-1, 1):
                q = -t / 2 + k * 0.95
                edge = x0 + 0.24 if side < 0 else x1 - 0.24
                quad = [(edge, 17.5, q - 0.25), (edge, 17.5, q + 0.25), (edge, 20.7, q + 0.25), (edge, 20.7, q - 0.25)]
                s.quad(quad if side < 0 else quad[::-1], MAROON)
            q = -t / 2 + k * 0.95
        # A thin cross on the wall, and narrow lights below it.
        s.box(mx - 0.07, 11.6, -0.22, mx + 0.07, 14.0, -0.06, STONE, "b")
        s.box(mx - 0.5, 13.0, -0.22, mx + 0.5, 13.14, -0.06, STONE, "b")
        for y in (4.2, 7.6):
            arched(s, mx, y, 0.26, 1.7, -0.06, "glass", PURE, 0.12, 0.04)
        # The helm: four steep sides of slate with a small cross.
        a, b, c, d, y, top = x0 - 0.2, x1 + 0.2, -t - 0.2, 0.25, 21.75, (mx, 27.2, -t / 2)
        s.quad([(a, y, d), (b, y, d), top], SLATE), s.quad([(b, y, c), (a, y, c), top], SLATE)
        s.quad([(a, y, c), (a, y, d), top], SLATE), s.quad([(b, y, d), (b, y, c), top], SLATE)
        s.quad([(a, y, c), (b, y, c), (b, y, d), (a, y, d)], PURE)
        cross(s, mx, 27.0, -t / 2, 1.5, IRON, 0.05)

    tower(-0.6, 4.9)
    tower(w - 4.9, w + 0.6)
    # Between the towers a gable with a rose of glass.
    x0, x1, z = 4.7, w - 4.7, -0.9
    top = 19.4
    s.quad([(x0, 0, z), (x1, 0, z), (x1, 14.6, z), (m, top, z), (x0, 14.6, z)], PURE)
    s.quad([(x1, 0, z - 0.7), (x0, 0, z - 0.7), (x0, 14.6, z - 0.7), (m, top, z - 0.7), (x1, 14.6, z - 0.7)], PURE)
    for a, b in (((x0, 14.6), (m, top)), ((m, top), (x1, 14.6))):
        s.quad([(a[0], a[1], z + 0.16), (b[0], b[1], z + 0.16), (b[0], b[1], z - 0.8), (a[0], a[1], z - 0.8)], RIM)
        s.quad([(a[0], a[1] - 0.4, z + 0.16), (b[0], b[1] - 0.4, z + 0.16), (b[0], b[1], z + 0.16), (a[0], a[1], z + 0.16)], RIM)
    disc(s, m, 12.4, z + 0.05, 1.55, RIM, 24), disc(s, m, 12.4, z + 0.08, 1.25, "glass", 24)
    for k in range(6):
        a = math.pi / 6 + k * math.pi / 3
        s.box(m + 0.62 * math.cos(a) - 0.04, 12.4 + 0.62 * math.sin(a) - 0.5, z + 0.08, m + 0.62 * math.cos(a) + 0.04, 12.4 + 0.62 * math.sin(a) + 0.5, z + 0.13, STONE, "b")
        a = math.pi / 2 + k * math.pi / 3
        disc(s, m + 2.55 * math.cos(a), 12.4 + 2.55 * math.sin(a), z + 0.05, 0.62, RIM, 14)
        disc(s, m + 2.55 * math.cos(a), 12.4 + 2.55 * math.sin(a), z + 0.08, 0.42, "glass", 14)
    cross(s, m, 16.3, z + 0.12, 1.9, STONE, 0.08)
    cross(s, m, top, z - 0.3, 1.5, IRON, 0.05)
    # A row of small arches, then the porch with three round doorways.
    for k in range(7):
        x = m + (k - 3) * 1.24
        arched(s, x, 6.9, 0.36, 1.75, z, "glass", PURE, 0.16, 0.12)
    s.box(x0, 6.45, z, x1, 6.65, z + 0.2, RIM, "b")
    p0, p1, out = 3.6, w - 3.6, 2.4
    s.box(p0, 0, z, p1, 5.5, out, PURE, "bdt")
    s.quad([(p0 - 0.15, 5.5, out + 0.15), (p1 + 0.15, 5.5, out + 0.15), (p1 + 0.15, 6.3, z), (p0 - 0.15, 6.3, z)], SLATE)
    s.box(p0 - 0.15, 5.3, z, p1 + 0.15, 5.5, out + 0.15, RIM, "b")
    s.box(p0 - 0.05, 0, z, p1 + 0.05, 0.9, out + 0.05, STONE, "bd")
    span = (p1 - p0) / 3
    for k in range(3):
        x = p0 + (k + 0.5) * span
        arched(s, x, 0.2, 1.35, 4.2, out + 0.02, REDBROWN, RIM, 0.34, 0.12, 12)
        s.box(x - 0.03, 0.2, out + 0.16, x + 0.03, 4.3, out + 0.2, MAROON, "b")
        for y in (1.2, 2.4):
            s.box(x - 1.25, y, out + 0.16, x + 1.25, y + 0.08, out + 0.19, MAROON, "b")
    for k in range(3):
        s.box(p0 - 0.4 - k * 0.3, 0, out, p1 + 0.4 + k * 0.3, 0.45 - k * 0.15, out + 0.7 + k * 0.4, STONE, "bd")
    # Round chapels beside the towers.
    for x in (-2.6, w + 2.6):
        s.spin([(3.1, 0), (3.1, 1.1)], STONE, x, -3.4, 20), s.spin([(3.0, 1.1), (3.0, 5.4), (3.25, 5.4), (3.25, 5.7)], PURE, x, -3.4, 20)
        s.spin([(3.55, 5.6), (0.0, 9.6)], SLATE, x, -3.4, 20)
        cross(s, x, 9.5, -3.4, 0.9, IRON, 0.035)
        for k in range(5):
            a = (k - 2) * 0.62
            c = (x + 3.02 * math.sin(a), -3.4 + 3.02 * math.cos(a))
            for d in (-0.32, 0.32):
                u = (math.cos(a), -math.sin(a))
                q = [(c[0] + u[0] * (d + e), y, c[1] + u[1] * (d + e)) for e, y in ((-0.2, 2.6), (0.2, 2.6), (0.2, 3.9), (0, 4.2), (-0.2, 3.9))]
                s.quad(q, "glass")
    # The long body: low aisles, a high nave with lights in threes, buttresses.
    back = -deep
    s.box(0.3, 0, back + 6, w - 0.3, 5.2, -t, PURE, "dt")
    s.box(nave0 + 0.4, 5.2, back, nave1 - 0.4, 10.6, -t + 0.6, PURE, "d")
    for a, b, flip in ((0.0, nave0 + 0.4, 1), (w, nave1 - 0.4, -1)):
        s.quad([(a - 0.3 * flip, 5.1, back + 5.7), (a - 0.3 * flip, 5.1, -t), (b, 6.6, -t), (b, 6.6, back + 5.7)][::flip], SLATE)
    gable(s, nave0 + 0.4, nave1 - 0.4, back, -1.6, 10.6, 7.0, SLATE, PURE, 0.5)
    for k in range(6):
        z = -t - 2.6 - k * 5.2
        for x, side in ((0.3, -1), (w - 0.3, 1)):
            s.box(min(x, x + side * 0.5), 0, z - 2.75, max(x, x + side * 0.5), 5.6, z - 2.25, PURE, "d")
            for d in (-0.75, 0, 0.75):
                q = [(x + side * 0.02, y, z + e) for e, y in ((d - 0.25, 2.2), (d + 0.25, 2.2), (d + 0.25, 3.8), (d, 4.1), (d - 0.25, 3.8))]
                s.quad(q if side < 0 else q[::-1], "glass")
        for x, side in ((nave0 + 0.4, -1), (nave1 - 0.4, 1)):
            for d in (-0.8, 0, 0.8):
                q = [(x + side * 0.02, y, z + e) for e, y in ((d - 0.27, 7.2), (d + 0.27, 7.2), (d + 0.27, 9.2), (d, 9.6), (d - 0.27, 9.2))]
                s.quad(q if side < 0 else q[::-1], "glass")
    # A row of clipped cones along the lawn.
    for k in range(9):
        h.plant("bush", w + 7.2, 0, -8 - k * 3.4, 1.1)
    return h


# ---- The office that leans back ----

def leaning_office():
    """After J65 to J68 and J74: a tapering stone front that steps ahead of a wider brown body."""
    h = house("leaning-office", GREY, 1.0, side=GREY, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w = h.part, h.long
    r = random.Random(8)
    STONES = [paint(c) for c in ("#a9a8a4", "#9d9c99", "#b2b1ac", "#959592")]
    JOINT, TAUPE, DUSK = paint("#6f6e6c"), paint("#5b4d45"), paint("#463b35")
    BLUES = [paint(c, 0.12, 0.35) for c in ("#17304f", "#1f4672", "#2a5f8f", "#122540")]
    SLABS, BRICK, CREAM = [paint(c) for c in ("#5f5048", "#6b5b52", "#55473f")], paint("#6a3d2e"), paint("#e4ddcc")
    T, LEAN, TAPER, FOOT = 19.6, 3.6, 3.1, 2.6
    left = lambda y: FOOT + TAPER * y / T
    at = lambda u, y, o=0.0: (left(y) + u * (w - 2 * left(y)), y, -LEAN * y / T + o)
    face = lambda u0, u1, y0, y1, o, mat: s.quad([at(u0, y0, o), at(u1, y0, o), at(u1, y1, o), at(u0, y1, o)], mat)

    def reveal(u0, u1, y1, near, far, mat):
        """The two cheeks and the head of an opening."""
        s.quad([at(u0, 0, far), at(u0, 0, near), at(u0, y1, near), at(u0, y1, far)][::-1], mat)
        s.quad([at(u1, 0, near), at(u1, 0, far), at(u1, y1, far), at(u1, y1, near)][::-1], mat)
        s.quad([at(u0, y1, near), at(u1, y1, near), at(u1, y1, far), at(u0, y1, far)][::-1], mat)

    def slabs(u0, u1, y0, y1, o, tones, high=0.78, wide=1.7):
        """Courses of stone with open joints."""
        face(u0, u1, y0, y1, o, JOINT)
        rows = max(1, round((y1 - y0) / high))
        for j in range(rows):
            a, b = y0 + j * (y1 - y0) / rows, y0 + (j + 1) * (y1 - y0) / rows - 0.05
            long = (u1 - u0) * (w - 2 * left(a))
            n = max(1, round(long / wide))
            cuts = [0.0] + [(k + (0.5 if j % 2 else 0)) / n for k in range(0 if j % 2 else 1, n)] + [1.0]
            for c, d in zip(cuts, cuts[1:]):
                gap = 0.03 / long
                face(u0 + (u1 - u0) * (c + gap * (c > 0)), u0 + (u1 - u0) * (d - gap * (d < 1)), a, b, o + 0.035, r.choice(tones))

    def facets(u0, u1, y0, y1, o, across, up):
        """Panes cut corner to corner, every half in its own blue."""
        for i in range(across):
            for j in range(up):
                a, b = u0 + (u1 - u0) * i / across, u0 + (u1 - u0) * (i + 1) / across
                c, d = y0 + (y1 - y0) * j / up, y0 + (y1 - y0) * (j + 1) / up
                p, q, m, n = at(a, c, o), at(b, c, o), at(b, d, o), at(a, d, o)
                one, two = r.sample(BLUES, 2)
                for tri, mat in (((p, q, m), one), ((p, m, n), two)) if (i + j) % 2 else (((p, q, n), one), ((q, m, n), two)):
                    s.quad(list(tri), mat)
        for i in range(across + 1):
            u = u0 + (u1 - u0) * i / across
            face(u - 0.0015, u + 0.0015, y0, y1, o + 0.03, IRON)
        for j in range(up + 1):
            y = y0 + (y1 - y0) * j / up
            face(u0, u1, y - 0.03, y + 0.03, o + 0.03, IRON)

    # The stone front, open in the middle.
    A0, A1, AY, B0, B1, BY = 0.2, 0.8, 16.9, 0.325, 0.675, 13.7
    slabs(0, A0, 0, AY, 0, STONES), slabs(A1, 1, 0, AY, 0, STONES), slabs(0, 1, AY, T, 0, STONES)
    reveal(A0, A1, AY, 0.03, -0.75, STONES[3])
    facets(A0, B0, 0, BY, -0.7, 2, 9), facets(B1, A1, 0, BY, -0.7, 2, 9), facets(A0, A1, BY, AY, -0.7, 9, 2)
    # A second frame stands out of the glass, and holds glass, a name and dark stone.
    C0, C1, CY = 0.375, 0.625, 12.5
    slabs(B0, C0, 0, CY, 0.25, STONES, wide=1.2), slabs(C1, B1, 0, CY, 0.25, STONES, wide=1.2), slabs(B0, B1, CY, BY, 0.25, STONES)
    for u, flip in ((B0, 1), (B1, -1)):
        q = [at(u, 0, -0.75), at(u, 0, 0.28), at(u, BY, 0.28), at(u, BY, -0.75)]
        s.quad(q[::flip], STONES[3])
    s.quad([at(B0, BY, 0.28), at(B1, BY, 0.28), at(B1, BY, -0.75), at(B0, BY, -0.75)], STONES[0])
    reveal(C0, C1, CY, 0.28, -1.1, STONES[3])
    facets(C0, C1, 8.6, CY, -0.9, 5, 3)
    slabs(C0, C1, 3.9, 8.6, -0.8, SLABS, 0.6, 1.4)
    face(C0, C1, 0, 3.9, -1.0, "glass-shop")
    for k in range(5):
        u = C0 + (C1 - C0) * k / 4
        face(u - 0.004, u + 0.004, 0, 3.9, -0.95, IRON)
    # A blade of brown stone with a sloping top, beside the way in.
    for u0, u1, y0, y1, tone in ((C0 + 0.01, C1 - 0.045, 9.0, 9.9, SLABS[0]), (C1 - 0.045, C1 - 0.01, 9.9, 10.2, TAUPE)):
        s.quad([at(u0, 3.9, 0.1), at(u1, 3.9, 0.1), at(u1, y1, 0.1), at(u0, y0, 0.1)], tone)
    for y in (4.6, 5.3, 6.0, 6.7, 7.4, 8.1, 8.8):
        face(C0 + 0.01, C1 - 0.045, y, y + 0.05, 0.12, DUSK)
    s.quad([at(C1 - 0.01, 0, 0.1), at(C1 - 0.01, 0, -0.9), at(C1 - 0.01, 10.2, -0.9), at(C1 - 0.01, 10.2, 0.1)], TAUPE)
    s.quad([at(C1 - 0.045, 0, 0.1), at(C1 - 0.01, 0, 0.1), at(C1 - 0.01, 3.9, 0.1), at(C1 - 0.045, 3.9, 0.1)], TAUPE)
    # Spread wings in pale metal over the name.
    for side in (-1, 1):
        for k in range(4):
            a = 0.5 + side * (0.012 + k * 0.013)
            q = [at(a, 14.9 - k * 0.06, -0.6), at(a + side * 0.011, 15.0 - k * 0.02, -0.6), at(a + side * 0.021, 16.0 - k * 0.12, -0.6), at(a + side * 0.008, 15.9 - k * 0.1, -0.6)]
            s.quad(q if side > 0 else q[::-1], CREAM)
    s.quad([at(0.488, 15.0, -0.58), at(0.5, 14.3, -0.58), at(0.512, 15.0, -0.58), at(0.5, 15.9, -0.58)], CREAM)
    words(h, "WIDYA GRAHA", 0.44, w / 2, 11.2, -LEAN * 11.4 / T - 0.72, PURE)

    # Its cheeks run back to the brown body; the top is closed.
    def flank(side, points, mat):
        """Points for the left side; the right side is its mirror."""
        s.quad(points if side < 0 else [(w - x, y, z) for x, y, z in points][::-1], mat)
    for side in (-1, 1):
        rows = 25
        for j in range(rows):
            y0, y1 = j * T / rows, (j + 1) * T / rows - 0.05
            near = lambda y: -LEAN * y / T + 0.03
            flank(side, [(left(y0), y0, -7.5), (left(y0), y0, near(y0)), (left(y1), y1, near(y1)), (left(y1), y1, -7.5)], STONES[j % 3])
            flank(side, [(left(y1) + 0.03, y1, -7.5), (left(y1) + 0.03, y1, near(y1)), (left(y1) + 0.03, y1 + 0.05, near(y1)), (left(y1) + 0.03, y1 + 0.05, -7.5)], JOINT)
    s.quad([at(0, T, 0.03), at(1, T, 0.03), (w - left(T), T, -7.5), (left(T), T, -7.5)], STONES[1])
    s.quad([(w - left(0), 0, -7.5), (left(0), 0, -7.5), (left(T), T, -7.5), (w - left(T), T, -7.5)], TAUPE)

    # The brown body: slanting blades front and back, a roof between them, and floors
    # that step out one over the other inside that frame.
    H, IN, DEEP = 18.0, 2.1, 1.25
    edge = lambda y: IN * y / H
    f0 = lambda y: -2.7 - 3.0 * y / H
    b0 = lambda y: -23.0 + 1.9 * y / H
    for side in (-1, 1):
        inner = w * 0.34
        flank(side, [(edge(0), 0, f0(0)), (inner, 0, f0(0)), (inner, H, f0(H)), (edge(H), H, f0(H))], TAUPE)
        for z0, z1 in ((lambda y: f0(y) - 0.9, f0), (b0, lambda y: b0(y) + 0.9)):
            flank(side, [(edge(0), 0, z0(0)), (edge(0), 0, z1(0)), (edge(H), H, z1(H)), (edge(H), H, z0(H))], TAUPE)
        for z, turn in ((lambda y: f0(y) - 0.9, -1), (lambda y: b0(y) + 0.9, 1)):
            flank(side, [(edge(0), 0, z(0)), (edge(0) + DEEP + 1.6, 0, z(0)), (edge(H) + DEEP + 1.6, H, z(H)), (edge(H), H, z(H))][::turn], DUSK)
        # The recessed wall, then the head of the frame.
        wall = lambda y: edge(y) + DEEP
        flank(side, [(wall(0), 0, b0(0)), (wall(0), 0, f0(0)), (wall(H), H, f0(H)), (wall(H), H, b0(H))], OFF)
        flank(side, [(edge(16.9), 16.9, b0(16.9)), (edge(16.9), 16.9, f0(16.9)), (edge(H), H, f0(H)), (edge(H), H, b0(H))], TAUPE)
        flank(side, [(edge(16.9), 16.9, f0(16.9)), (edge(16.9), 16.9, b0(16.9)), (wall(16.9), 16.9, b0(16.9)), (wall(16.9), 16.9, f0(16.9))], DUSK)

        def block(x0, x1, y0, y1, z0, z1, mat, skip="d"):
            a, b = (x0, x1) if side < 0 else (w - x1, w - x0)
            s.box(a, y0, z0, b, y1, z1, mat, skip)
        for k in range(4):
            y = 3.5 + k * 3.45
            z1, z0 = f0(y + 2) - 0.95, b0(y + 2) + 0.95
            x = wall(y)
            # A pale parapet hangs forward; the glass lies back in its shade.
            block(x - 0.95, x + 0.5, y, y + 1.15, z0, z1, OFF, "")
            block(x - 1.0, x + 0.5, y + 1.15, y + 1.27, z0, z1, PURE if k < 3 else TAUPE, "")
            g0, g1 = z0 + 0.6, z1 - (1.6 if k % 2 else 3.4)
            flank(side, [(x + 0.02 - 0.1, y + 1.3, g0), (x - 0.08, y + 1.3, g1), (x + 0.12, y + 2.95, g1), (x + 0.12, y + 2.95, g0)], "glass")
            n = 14 if k == 3 else 7
            for j in range(n + 1):
                z = g0 + (g1 - g0) * j / n
                block(x - (0.5 if k == 3 else 0.2), x + 0.15, y + 1.27, y + 3.0, z - 0.045, z + 0.045, TAUPE if k == 3 else IRON, "td")
            block(x - 0.35, x + 0.2, y + 2.95, y + 3.45, z0, z1, OFF if k < 3 else TAUPE, "")
        # Below: dark openings between piers, and a cooler or two.
        for j in range(4):
            z = -21.0 + j * 4.2
            flank(side, [(DEEP - 0.03, 0.05, z), (DEEP - 0.03, 0.05, z + 3.2), (DEEP + 0.28, 2.8, z + 3.2), (DEEP + 0.28, 2.8, z)], IRON if j % 2 else "glass")
        for k, z in ((1, -8.6), (2, -19.0)):
            x = wall(4.8 + k * 3.45)
            block(x - 0.5, x, 4.9 + k * 3.45, 5.5 + k * 3.45, z, z + 0.85, PURE, "")
    s.quad([(edge(H), H, f0(H)), (w - edge(H), H, f0(H)), (w - edge(H), H, b0(H)), (edge(H), H, b0(H))], DARK)
    s.quad([(w - edge(0), 0, b0(0)), (edge(0), 0, b0(0)), (edge(H), H, b0(H)), (w - edge(H), H, b0(H))], TAUPE)

    # The pavilion at the way in: brick piers, a pale beam, a roof that flares at its foot.
    x0, x1, z0, z1 = w * 0.3, w * 0.3 + 6.6, 1.6, 7.6
    for x in (x0, x1):
        for z in (z0, z1):
            s.box(x - 0.45, 0, z - 0.45, x + 0.45, 2.5, z + 0.45, BRICK, "d"), s.box(x - 0.52, 2.5, z - 0.52, x + 0.52, 2.75, z + 0.52, CREAM)
            s.box(x - 0.3, 2.75, z - 0.3, x + 0.3, 3.3, z + 0.3, CREAM, "d")
    s.box(x0 - 0.5, 3.3, z0 - 0.5, x1 + 0.5, 3.75, z1 + 0.5, CREAM)
    s.box(x0 - 1.2, 3.7, z0 - 1.2, x1 + 1.2, 3.86, z1 + 1.2, CREAM)
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    rings = [(4.5, 4.2, 3.86), (2.6, 2.4, 4.75), (0.28, 0.24, 7.0)]
    for (a, b, y), (c, d, t) in zip(rings, rings[1:]):
        lo, hi = [(mx - a, y, mz + b), (mx + a, y, mz + b), (mx + a, y, mz - b), (mx - a, y, mz - b)], [(mx - c, t, mz + d), (mx + c, t, mz + d), (mx + c, t, mz - d), (mx - c, t, mz - d)]
        for k in range(4):
            s.quad([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]], GREYTILE)
    s.box(mx - 0.32, 6.95, mz - 0.28, mx + 0.32, 7.15, mz + 0.28, CREAM), s.spin([(0.14, 7.1), (0.2, 7.35), (0.0, 7.8)], CREAM, mx, mz, 8)
    # A guard's lodge on the right, and the fence with its light posts.
    s.box(w + 1.6, 0, -16, w + 5.0, 2.7, -11, CREAM, "d"), s.hip(w + 1.6, -16, w + 5.0, -11, 2.8, 1.5, GREYTILE, 0.7)
    s.quad([(w + 2.2, 1.0, -10.97), (w + 4.4, 1.0, -10.97), (w + 4.4, 2.1, -10.97), (w + 2.2, 2.1, -10.97)], "glass")
    fence(h, -2.5, w + 3.5, 11.0, 5.0, 0.25, 1.75, paint("#bdb7ad"), IRON, (w * 0.38, w * 0.62), None)
    garden(h, 1.0, w * 0.27, 0.9, 2.2, 3), garden(h, w * 0.68, w - 1, 0.9, 2.2, 6)


# ---- The city library: steep gables ----

def library():
    h = house("library", PURE, 11.2, side=PURE, roof=None)
    s, w, d = h.part, h.long, 24.0
    s.quad([(0, 11.2, 0), (w, 11.2, 0), (w, 11.2, -d), (0, 11.2, -d)], GREYTILE)
    g0, g1 = w * 0.62, w * 0.62 + 11.5
    h.windows(3.7, 9, 1.5, 1.9, 0.95, PURE, IRON, 1, (0.72,), x0=0, x1=g0, y=0)
    h.windows(3.7, 9, 1.5, 1.9, 0.95, PURE, IRON, 1, (0.72,), x0=0, x1=g0, y=3.7)
    h.windows(3.8, 9, 1.5, 1.9, 0.95, PURE, IRON, 1, (0.72,), x0=0, x1=g0, y=7.4)
    h.windows(11.2, 2, 1.5, 1.9, 0.95, PURE, IRON, 1, (0.72,), x0=g1, x1=w, y=0)
    for y in (3.6, 7.3):
        s.box(0, y - 0.1, 0, g0, y + 0.12, 0.5, PURE, "b")
    # Balconies on the left half.
    for y in (3.7, 7.4):
        s.box(1.0, y - 0.1, 0, w * 0.3, y + 1.0, 1.3, PURE, "b")
    # The tall gable steps forward: three floors of dark glass under a pointed wall.
    s.box(g0, 0, -d, g1, 11.2, 2.4, PURE, "td")
    for k in range(3):
        for j in range(4):
            x = g0 + 1.4 + j * 2.35
            s.quad([(x, 1.0 + k * 3.6, 2.43), (x + 1.9, 1.0 + k * 3.6, 2.43), (x + 1.9, 3.5 + k * 3.6, 2.43), (x, 3.5 + k * 3.6, 2.43)], "glass")
            s.box(x + 0.92, 1.0 + k * 3.6, 2.43, x + 0.98, 3.5 + k * 3.6, 2.5, IRON, "b")
        s.box(g0 + 0.9, 3.7 + k * 3.6, 2.4, g1 - 0.9, 3.95 + k * 3.6, 2.9, PURE, "b")
    m = (g0 + g1) / 2
    for x, y, r in ((m, 14.0, 0.5), (m - 1.7, 12.6, 0.42), (m + 1.7, 12.6, 0.42)):
        # A dark spear on the gable.
        s.quad([(x - r, y, 2.43), (x, y - 1.3, 2.43), (x + r, y, 2.43), (x, y + 2.4, 2.43)], IRON)
    gable(s, g0, g1, -d, 2.4, 11.2, 9.6, BRICKROOF, PURE, 0.9), barge(s, g0, g1, 3.32, 11.2, 9.6, PURE, 0.9, 0.5)
    gable(s, 0.4, 11.4, -d, -2.0, 11.2, 7.8, BRICKROOF, PURE, 0.9), barge(s, 0.4, 11.4, -1.08, 11.2, 7.8, PURE, 0.9, 0.5)
    gable(s, 0, w, -d + 3, -4.0, 11.2, 7.2, BRICKROOF, PURE, 0.9, "x")
    for x in (m - 0.4, m + 0.4):
        s.box(x - 0.05, 20.2, 2.9, x + 0.05, 21.6, 3.0, PURE)
    # Its fence: rough stone posts, black iron between.
    fence(h, -4, w + 3, 8.6, 3.4, 0.35, 1.7, paint("#8b7f6e"), IRON, (w * 0.36, w * 0.52), paint("#5e564a"))
    garden(h, -3, w * 0.34, 4.0, 7.4, 4), garden(h, w * 0.55, w + 2, 5.0, 7.4, 5)


def cream_villa():
    h = house("cream-villa", BEIGE, 7.2, side=BEIGE, roof=None)
    s, w, d = h.part, h.long, 22.0
    TRIM = paint("#efe2c2")
    h.windows(3.6, 5, 2.0, 2.0, 0.8, BEIGE, WOOD, 2, (0.75,), y=0, x0=w * 0.42).windows(3.6, 5, 2.0, 1.9, 0.9, BEIGE, WOOD, 2, (0.75,), y=3.6, x0=w * 0.42)
    # A wing in front with a shallow arch over the balcony, and its gable with a half-round light.
    x0, x1, z = 0.8, w * 0.42, 3.2
    s.box(x0, 0, -4, x1, 7.2, z - 1.4, BEIGE, "td")
    for x in (x0, x1 - 0.7):
        s.box(x, 0, z - 1.4, x + 0.7, 7.2, z, TRIM, "d")
    m, half = (x0 + x1) / 2, (x1 - x0) / 2 - 0.7
    for y0, y1 in ((0, 3.3), (3.5, 7.2)):
        n = 10
        for k in range(n):
            a, b = -half + 2 * half * k / n, -half + 2 * half * (k + 1) / n
            c, e = (y1 - 1.3 + 0.95 * math.sqrt(max(0, 1 - (v / half) ** 2)) for v in (a, b))
            s.quad([(m + a, c, z), (m + b, e, z), (m + b, y1, z), (m + a, y1, z)], TRIM)
            s.quad([(m + a, c, z - 1.4), (m + b, e, z - 1.4), (m + b, e, z), (m + a, c, z)][::-1], TRIM)
        s.quad([(m - half, y0 + 0.1, z - 1.38), (m + half, y0 + 0.1, z - 1.38), (m + half, y1 - 0.8, z - 1.38), (m - half, y1 - 0.8, z - 1.38)], "glass")
        for k in range(6):
            x = m - half + 2 * half * k / 5
            s.box(x - 0.05, y0 + 0.1, z - 1.38, x + 0.05, y1 - 0.8, z - 1.3, WOOD, "b")
    s.box(x0 - 0.2, 3.3, z - 1.5, x1 + 0.2, 3.6, z + 0.5, TRIM)
    for k in range(int((x1 - x0) / 0.35)):
        s.box(x0 + 0.1 + k * 0.35, 3.6, z + 0.25, x0 + 0.24 + k * 0.35, 4.4, z + 0.38, TRIM, "d")
    s.box(x0 - 0.1, 4.4, z + 0.2, x1 + 0.1, 4.55, z + 0.45, TRIM)
    gable(s, x0, x1, -9, z, 7.2, 3.4, CLAY, BEIGE, 0.9), barge(s, x0, x1, z + 0.92, 7.2, 3.4, TRIM, 0.9, 0.4)
    arched(s, m, 7.7, 1.5, 1.55, z, "glass", TRIM, 0.22)
    s.hip(0, -d, w, 0, 7.2, 4.2, CLAY, 0.9)
    s.box(-1, 0, 7.4, w * 0.44, 1.5, 7.7, BEIGE, "d"), s.box(w * 0.62, 0, 7.4, w + 1, 1.5, 7.7, BEIGE, "d")
    for x in (-1, w * 0.2, w * 0.44, w * 0.62, w * 0.82, w + 0.7):
        s.box(x - 0.1, 0, 7.3, x + 0.45, 1.9, 7.8, TRIM, "d")
    garden(h, 0, w * 0.42, 4.4, 6.8, 7), garden(h, w * 0.64, w, 4.0, 6.8, 8)
    for x0, x1 in ((0, w * 0.18), (w * 0.24, w * 0.42), (w * 0.66, w * 0.8)):
        for y in (0.45, 0.95):
            s.box(x0, y, 7.7, x1, y + 0.12, 7.76, TRIM, "b")


def green_gifts():
    h = house("green-gifts", OFF, 8.4)
    w = h.long
    LIME = paint("#2f8a52")
    h.shopfront(3.7, 4, IRON, OFF)
    h.box(0, 3.55, 0, w, 3.8, 1.6, LIME, "b")
    h.curtain(3.9, 7, 2, "glass-teal", STEEL, x0=0, x1=w * 0.55, y=3.8)
    h.blank(3.9, LIME, w * 0.55, w, 3.8)
    words(h, "OLEH OLEH", 0.62, w * 0.775, 6.4, 0.06, PURE), words(h, "MALANG", 0.8, w * 0.775, 5.3, 0.06, PURE)
    h.y = 7.7
    h.blank(0.9, DARK).parapet()
    for x in (0.4, w * 0.55, w - 0.8):
        h.box(x, 0, 1.2, x + 0.4, 3.6, 1.6, OFF, "d")


def blue_roof_bank():
    h = house("blue-roof-bank", PURE, 4.6, side=PURE, roof=None)
    s, w, d = h.part, h.long, 18.0
    h.shopfront(3.6, 4, DEEPBLUE, PURE, head=0.6)
    h.box(-0.1, 3.3, 0, w + 0.1, 4.1, 0.55, DEEPBLUE, "b")
    h.blank(1.0, PURE)
    s.hip(0, -d, w, 0, 4.6, 2.6, PINK, 1.0, ridge=4.0)
    gable(s, 3.4, w - 3.4, -d + 3.4, -3.4, 6.9, 3.0, PINK, PURE, 0.8, "x")
    s.box(3.4, 5.6, -d + 3.4, w - 3.4, 6.9, -3.4, PURE, "td")
    words(h, "BANK KOTA", 0.52, w * 0.68, 3.48, 0.6, PURE)


def red_warung():
    h = house("red-warung", RED, 4.6, side=PURE, roof=None)
    s, w, d = h.part, h.long, 18.0
    h.open(3.2, 5, PURE, back="#7a2f22", width=0.4)
    h.blank(1.4, RED)
    s.box(0, 3.1, 0, w, 4.5, 1.7, MAROON, "bt"), s.quad([(0, 4.5, 1.7), (w, 4.5, 1.7), (w, 5.0, 0), (0, 5.0, 0)], RED)
    for k in range(11):
        s.box(k * w / 11, 3.0, 1.72, (k + 0.5) * w / 11, 3.4, 1.76, PURE, "b")
    words(h, "WARUNG SANTAI", 0.62, w * 0.5, 3.75, 1.78, PURE)
    for x0, x1 in ((0, w * 0.5), (w * 0.5, w)):
        s.hip(x0 + 0.4, -d, x1 - 0.4, -1.0, 4.6, 3.2, CLAY, 0.8)
    for k in range(6):
        s.box(0.2 + k * (w - 0.8) / 5, 0, 1.3, 0.55 + k * (w - 0.8) / 5, 1.2, 1.65, RED if k % 2 else PURE, "d")


def balcony_hall():
    h = house("balcony-hall", PURE, 7.4, side=PURE, roof=None)
    s, w, d = h.part, h.long, 12.0
    h.folding(3.7, 4, "#7a2f22", PURE)
    h.windows(3.7, 4, 2.6, 2.5, 0.1, PURE, WOOD, 3, (0.7,))
    s.box(0, 3.55, 0, w, 3.8, 2.4, PURE, "b")
    for k in range(5):
        x = 0.2 + k * (w - 0.7) / 4
        s.box(x, 0, 2.0, x + 0.3, 3.6, 2.3, PURE, "d"), s.box(x, 3.8, 2.0, x + 0.3, 7.4, 2.3, PURE, "d")
    pickets(h, 0.2, w - 0.2, 3.8, 4.8, IRON, 0.2, 2.2)
    s.box(0, 4.8, 2.1, w, 4.88, 2.3, WOOD)
    gable(s, 0, w, -d, 2.3, 7.4, 2.7, CLAY, PURE, 0.8), barge(s, 0, w, 3.12, 7.4, 2.7, PURE, 0.8, 0.45)


def curved_white():
    h = house("curved-white", GREY, 12.6, side=paint("#9a918a"))
    s, w = h.part, h.long
    TAUPE = paint("#8b7d73")
    # Behind: an office of grey glass that leans out, in taupe frames.
    h.blank(4.4, TAUPE)
    for k in range(4):
        a, b = 0.4 + k * (w - 0.8) / 4, 0.4 + (k + 1) * (w - 0.8) / 4 - 0.3
        s.quad([(a, 4.4, 0.05), (b, 4.4, 0.05), (b, 12.2, 1.4), (a, 12.2, 1.4)], "glass-teal")
        for j in range(1, 6):
            y = 4.4 + j * 1.3
            s.quad([(a, y, 0.09 + (y - 4.4) * 0.173), (b, y, 0.09 + (y - 4.4) * 0.173), (b, y + 0.1, 0.11 + (y - 4.4) * 0.173), (a, y + 0.1, 0.11 + (y - 4.4) * 0.173)], TAUPE)
        for x in (a - 0.3, b):
            s.quad([(x, 4.4, 0.35), (x + 0.3, 4.4, 0.35), (x + 0.3, 12.6, 1.8), (x, 12.6, 1.8)], TAUPE)
            for e, flip in ((x, -1), (x + 0.3, 1)):
                q = [(e, 4.4, 0.35), (e, 4.4, -0.2), (e, 12.6, -0.2), (e, 12.6, 1.8)]
                s.quad(q[::flip], TAUPE)
    s.box(0, 12.3, -1, w, 12.7, 1.9, TAUPE)
    h.y = 12.6
    # In front: a low white hall with rounded openings.
    x0, x1, z = 3.0, w - 1.0, 4.4
    top, n = 5.0, 8
    s.box(x0, 4.0, 0, x1, top, z, PURE, "b")
    for a, b in ((x0 + 0.9, x0 + 5.0), (x0 + 6.0, x0 + 14.0), (x0 + 15.0, x1 - 0.9)):
        r = 1.0
        for side, e in ((1, a), (-1, b)):
            for k in range(n):
                t0, t1 = math.pi / 2 * k / n, math.pi / 2 * (k + 1) / n
                p = lambda t: (e + side * (r - r * math.cos(t)), 4.0 - r + r * math.sin(t))
                (px, py), (qx, qy) = p(t0), p(t1)
                q = [(px, py, z), (qx, qy, z), (qx, 4.0, z), (px, 4.0, z)]
                s.quad(q if side > 0 else q[::-1], PURE)
        s.quad([(a, 0.1, 0.8), (b, 0.1, 0.8), (b, 4.0, 0.8), (a, 4.0, 0.8)], "glass-shop")
    for a, b in ((x0, x0 + 0.9), (x0 + 5.0, x0 + 6.0), (x0 + 14.0, x0 + 15.0), (x1 - 0.9, x1)):
        s.box(a, 0, 0.6, b, 4.0, z, PURE, "bd")
    disc(s, x0 + 3.0, 4.55, z + 0.03, 0.42, IRON, 20), disc(s, x0 + 3.0, 4.55, z + 0.05, 0.32, YELLOW, 20)


# ---- Along Semeru, Bromo and Slamet Riyadi, from the photographs ----

def plane(s, p, q):
    """Draws on an upright wall that stands on the line from p to q (x, z), left to right."""
    long = math.hypot(q[0] - p[0], q[1] - p[1])
    ux, uz = (q[0] - p[0]) / long, (q[1] - p[1]) / long

    def put(a, b, y0, y1, o, mat, lean=0.0):
        """`lean` is how far the top stands out beyond the foot."""
        pt = lambda d, y, e: (p[0] + ux * d - uz * e, y, p[1] + uz * d + ux * e)
        s.quad([pt(a, y0, o), pt(b, y0, o), pt(b, y1, o + lean), pt(a, y1, o + lean)], mat)
    put.long = long
    return put


def sash(put, a, b, y0, y1, frame, pane="glass", bars=1, rail=0.65, trim=0.09):
    put(a - trim, b + trim, y0 - trim, y1 + trim, 0.05, frame), put(a, b, y0, y1, 0.07, pane)
    for k in range(1, bars + 1):
        x = a + (b - a) * k / (bars + 1)
        put(x - 0.025, x + 0.025, y0, y1, 0.1, frame)
    if rail:
        y = y0 + (y1 - y0) * rail
        put(a, b, y - 0.025, y + 0.025, 0.1, frame)


def glass_cafe():
    """J271, J272: a hall of glass whose front leans out, black fins, a pale roof that climbs."""
    h = house("glass-cafe", OFF, 1.0, side=OFF, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w, d, out = h.part, h.long, 15.0, 1.5
    PALE, LEAF, FIN = paint("#d9d3c0"), paint("#4f6b6b", 0.06, 0.3), paint("#20252b")
    top = lambda x: 7.4 + 1.5 * x / w
    s.box(0, 0, -d, w, 0.75, 0.1, STONE, "d")
    n = 7
    for k in range(n):
        a, b = k * w / n, (k + 1) * w / n
        t0, t1 = top(a), top(b)
        s.quad([(a, 0.75, 0), (b, 0.75, 0), (b, t1, out), (a, t0, out)], "glass" if k in (1, 4) else LEAF)
        for r in (0.36, 0.7):
            p0, p1 = 0.75 + (t0 - 0.75) * r, 0.75 + (t1 - 0.75) * r
            s.quad([(a, p0, out * r + 0.04), (b, p1, out * r + 0.04), (b, p1 + 0.07, out * r + 0.05), (a, p0 + 0.07, out * r + 0.05)], FIN)
    for k in range(n + 1):
        a = min(w - 0.34, k * w / n)
        t = top(a)
        s.quad([(a, 0.75, 0.12), (a + 0.34, 0.75, 0.12), (a + 0.34, t, out + 0.12), (a, t, out + 0.12)], FIN)
        for x, turn in ((a, 1), (a + 0.34, -1)):
            s.quad([(x, 0.75, -0.3), (x, 0.75, 0.12), (x, t, out + 0.12), (x, t, out - 0.3)][::turn], FIN)
    for x, turn in ((0, 1), (w, -1)):
        s.quad([(x, 0.75, -d), (x, 0.75, 0), (x, top(x), out), (x, top(x), -d)][::turn], PALE)
        for k in range(3):
            z = -d + 1.5 + k * 4.4
            e = x - 0.03 * turn
            s.quad([(e, 1.1, z), (e, 1.1, z + 3.4), (e, 5.8, z + 3.4), (e, 5.8, z)][::turn], "glass")
    s.quad([(w, 0, -d), (0, 0, -d), (0, top(0), -d), (w, top(w), -d)], PALE)
    # The roof is a thick wedge that hangs over on every side.
    a, b, z0, z1 = -0.7, w + 0.9, -d - 0.4, out + 1.3
    y0, y1 = top(0) + 0.02, top(w) + 0.05
    s.quad([(a, y0, z0), (b, y1, z0), (b, y1, z1), (a, y0, z1)], PALE)
    s.quad([(a, y0 + 0.35, z1), (b, y1 + 0.95, z1), (b, y1 + 0.95, z0), (a, y0 + 0.35, z0)], paint("#a9a493"))
    s.quad([(a, y0, z1), (b, y1, z1), (b, y1 + 0.95, z1), (a, y0 + 0.35, z1)], PALE)
    s.quad([(b, y1, z1), (b, y1, z0), (b, y1 + 0.95, z0), (b, y1 + 0.95, z1)], PALE), s.quad([(a, y0, z0), (a, y0, z1), (a, y0 + 0.35, z1), (a, y0 + 0.35, z0)], PALE)
    h.hedge(0.5, w - 0.5, 0, 1.0, 0.7)


def white_school():
    """J309 to J312: two long wings with sashes in threes, and a bay with canted sides under its own roof."""
    h = house("white-school", PURE, 8.2, side=PURE, roof=None)
    s, w, d = h.part, h.long, 13.0
    ROOF, WEAR = tiles("#857668"), paint("#b9b9b4")
    a, b = w * 0.3, w * 0.3 + 13.5
    for x0, x1, n in ((0, a, 6), (b, w, 10)):
        h.windows(4.1, n, 2.35, 1.95, 1.05, PURE, PURE, 2, (0.62,), y=0, x0=x0, x1=x1)
        h.windows(4.1, n, 2.35, 2.0, 0.85, PURE, PURE, 2, (0.62,), y=4.1, x0=x0, x1=x1)
    h.blank(8.2, PURE, a, b, 0)
    s.box(0, 3.95, 0, w, 4.15, 0.16, PURE, "b"), s.box(0, 0, 0, w, 0.7, 0.07, WEAR, "bd")
    s.hip(0, -d, w, 0, 8.2, 4.4, ROOF, 1.3)
    # The bay: a flat front and two slanting sides, floor to eaves.
    out, cut = 4.6, 3.1
    foot = [(a, 0), (a + cut, out), (b - cut, out), (b, 0)]
    for p, q in zip(foot, foot[1:]):
        put = plane(s, p, q)
        put(0, put.long, 0, 9.3, 0, PURE)
        put(0, put.long, 3.95, 4.15, 0.08, PURE)
        n = 3 if put.long > 6 else 2
        step = put.long / n
        for k in range(n):
            c = (k + 0.5) * step
            # Shutters stand half open; over them a band of louvres.
            for j in (-0.5, 0.5):
                sash(put, c + j * 0.86 - 0.34, c + j * 0.86 + 0.34, 4.75, 6.95, PURE, IRON, 1, 0.7)
            put(c - 0.92, c + 0.92, 7.5, 8.3, 0.04, WEAR)
            for j in range(5):
                put(c - 0.88, c + 0.88, 7.54 + j * 0.155, 7.61 + j * 0.155, 0.08, PURE, 0.05)
            sash(put, c - 0.85, c + 0.85, 1.0, 3.0, PURE, "glass", 2, 0.65)
    # Its roof: wide eaves on all sides that meet in one ridge going back.
    over, y, top = 1.2, 9.3, 12.9
    rim = [(a - over, -1.5), (a - over * 0.75, 0.6), (a + cut - over * 0.45, out + over), (b - cut + over * 0.45, out + over), (b + over * 0.75, 0.6), (b + over, -1.5)]
    m = (a + b) / 2
    peak = (m, top, 0.6)
    for p, q in zip(rim, rim[1:]):
        s.quad([(p[0], y, p[1]), (q[0], y, q[1]), peak], ROOF)
        s.quad([(q[0], y, q[1]), (p[0], y, p[1]), (m + (p[0] - m) * 0.8, y, p[1] * 0.75), (m + (q[0] - m) * 0.8, y, q[1] * 0.75)], PURE)
        s.quad([(p[0], y - 0.2, p[1]), (q[0], y - 0.2, q[1]), (q[0], y + 0.02, q[1]), (p[0], y + 0.02, p[1])], PURE)
    for x, turn in ((a - over, 1), (b + over, -1)):
        s.quad([(x, y, -8), (x, y, -1.5), peak, (m, top, -8)][::turn], ROOF)
    # The low wing in front of the left half: a blind parapet over sashes and an arcade.
    x0, x1, z = 0.6, a + cut + 0.2, out + 0.6
    s.box(x0, 0, 0.05, x1, 4.9, z, PURE, "bdf")
    put = plane(s, (x0, z), (x1, z))
    put(0, put.long, 0, 3.4, 0, PURE), put(0, put.long, 3.4, 4.9, 0.12, WEAR), put(0, put.long, 0, 0.7, 0.06, WEAR)
    s.box(x0, 3.35, z, x1, 3.45, z + 0.3, PURE, "b"), s.box(x0 - 0.1, 4.88, 0, x1 + 0.1, 5.0, z + 0.2, PURE, "b")
    n = 5
    for k in range(n):
        c = (k + 0.5) * (put.long - 3.4) / n
        for j in (-1, 0, 1):
            sash(put, c + j * 0.82 - 0.31, c + j * 0.82 + 0.31, 1.0, 2.85, PURE, "glass", 0, 0.66)
    put(put.long - 3.0, put.long - 0.6, 0.1, 3.0, 0.03, IRON)
    for x in (put.long - 3.3, put.long - 1.95, put.long - 0.55):
        s.box(x0 + x, 0, z, x0 + x + 0.38, 3.35, z + 0.38, PURE, "d")
    fence(h, 0, w, 9.6, 4.6, 0.3, 1.9, PURE, IRON, (w * 0.44, w * 0.54), None)


def layered_roof():
    """J360: a low white house, a wide grey roof with a small gabled one riding on it."""
    h = house("layered-roof", PURE, 3.8, side=PURE, roof=None)
    s, w, d = h.part, h.long, 24.0
    ROOF, TRIM = tiles("#77706a"), paint("#8d8880")
    h.windows(3.8, 5, 2.2, 1.6, 1.1, PURE, WOOD, 2, (0.7,), y=0)
    for k in (1, 3):
        side_of(h, k).windows(3.8, 5, 1.9, 1.6, 1.1, PURE, WOOD, 2, (0.7,), y=0)
    # Two pitches: shallow over the eaves, then steeper.
    rings = [(-1.6, 3.8), (1.4, 5.0), (5.4, 7.9)]
    for (g, y), (e, t) in zip(rings, rings[1:]):
        lo = [(g, y, -g), (w - g, y, -g), (w - g, y, -d + g), (g, y, -d + g)]
        hi = [(e, t, -e), (w - e, t, -e), (w - e, t, -d + e), (e, t, -d + e)]
        for k in range(4):
            s.quad([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]], ROOF)
    s.quad([(-1.6, 3.8, -d - 1.6), (w + 1.6, 3.8, -d - 1.6), (w + 1.6, 3.8, 1.6), (-1.6, 3.8, 1.6)], PURE)
    s.box(-1.65, 3.6, 1.55, w + 1.65, 3.86, 1.68, TRIM), s.box(-1.68, 3.6, -d - 1.6, -1.55, 3.86, 1.6, TRIM), s.box(w + 1.55, 3.6, -d - 1.6, w + 1.68, 3.86, 1.6, TRIM)
    s.box(5.0, 7.0, -d + 5.4, w - 5.0, 8.3, -5.0, PURE, "td")
    gable(s, 5.0, w - 5.0, -d + 5.4, -5.0, 8.3, 2.9, ROOF, PURE, 0.9), barge(s, 5.0, w - 5.0, -4.08, 8.3, 2.9, PURE, 0.9, 0.3)
    for j in range(6):
        s.box(w / 2 - 1.5 + j * 0.2, 8.7 + j * 0.22, -5.0, w / 2 + 1.5 - j * 0.2, 8.8 + j * 0.22, -4.92, TRIM, "b")
    # The porch at one end, under a lean roof on white posts, with a wall of pierced blocks.
    a, b = w * 0.64, w + 0.4
    for x in (a, b - 0.3):
        s.box(x, 0, 3.6, x + 0.3, 3.1, 3.9, PURE, "d")
    s.quad([(a - 0.5, 3.1, 4.4), (b + 0.4, 3.1, 4.4), (b + 0.4, 3.75, 1.4), (a - 0.5, 3.75, 1.4)], ROOF)
    s.box(a - 0.5, 2.95, 4.3, b + 0.4, 3.12, 4.45, PURE), s.box(a, 0, 3.65, b, 1.0, 3.85, PURE, "d")
    for k in range(5):
        x = a + 0.7 + k * (b - a - 1.2) / 5
        s.quad([(x, 0.5, 3.88), (x + 0.3, 0.2, 3.88), (x + 0.6, 0.5, 3.88), (x + 0.3, 0.8, 3.88)], IRON)
    # Clipped hedge in a white trough along the pavement.
    s.box(-1, 0, 6.0, w * 0.6, 0.55, 6.9, PURE, "d")
    for k in range(int(w * 0.6 / 1.3)):
        h.plant("shrub", -0.3 + k * 1.3, 0.5, 6.45, 0.8)


def garden_hotel():
    """K179, K182: white, one floor, brown roofs at several heights, a round lawn behind hedges."""
    h = house("garden-hotel", PURE, 3.9, side=PURE, roof=None)
    s, w, d = h.part, h.long, 17.0
    ROOF = tiles("#7a5a4a")
    a, b = w * 0.3, w * 0.72
    h.windows(3.9, 3, 1.3, 2.0, 0.8, PURE, WOOD, 1, (0.7,), y=0, x1=a), h.windows(3.9, 3, 1.5, 2.6, 0.1, PURE, WOOD, 1, (0.75,), y=0, x0=a, x1=b), h.windows(3.9, 2, 1.3, 2.0, 0.8, PURE, WOOD, 1, (0.7,), y=0, x0=b)
    s.hip(0, -d, a + 0.5, -1.5, 3.9, 3.0, ROOF, 1.2), s.hip(b - 0.5, -d, w, -0.8, 3.9, 3.0, ROOF, 1.2)
    # The hall in the middle stands higher, under a steep pyramid with a kick at the eaves.
    s.box(a, 3.9, -12, b, 5.0, 0.6, PURE, "d")
    rings = [(-1.5, 5.0), (0.6, 6.0), ((b - a) / 2 - 0.4, 10.0)]
    mz = (-12 + 0.6) / 2
    for (g, y), (e, t) in zip(rings, rings[1:]):
        box = lambda g, y: [(a + g, y, 0.6 - g * 12.6 / (b - a)), (b - g, y, 0.6 - g * 12.6 / (b - a)), (b - g, y, -12 + g * 12.6 / (b - a)), (a + g, y, -12 + g * 12.6 / (b - a))]
        lo, hi = box(g, y), box(e, t)
        for k in range(4):
            s.quad([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]], ROOF)
    s.quad([(a - 1.5, 5.0, -13.7), (b + 1.5, 5.0, -13.7), (b + 1.5, 5.0, 2.3), (a - 1.5, 5.0, 2.3)], PURE)
    # A flat porch on pairs of columns.
    for x in (a - 0.2, a + 0.5, b - 0.5, b + 0.2):
        s.spin([(0.2, 0), (0.17, 2.9), (0.26, 3.05)], PURE, x, 5.6, 10)
    s.box(a - 0.9, 3.05, 0, b + 0.9, 3.5, 6.2, PURE), s.box(a - 1.0, 3.5, 0, b + 1.0, 3.62, 6.35, PURE)
    # The gatehouse, square, by the drive.
    x = w - 1.0
    s.box(x, 0, 6.4, x + 3.6, 2.9, 10.0, PURE, "d"), s.hip(x, 6.4, x + 3.6, 10.0, 3.0, 1.7, ROOF, 0.9)
    for q in ([(x + 0.8, 1.0, 10.03), (x + 2.8, 1.0, 10.03), (x + 2.8, 2.2, 10.03), (x + 0.8, 2.2, 10.03)], [(x - 0.03, 1.0, 7.4), (x - 0.03, 1.0, 9.0), (x - 0.03, 2.2, 9.0), (x - 0.03, 2.2, 7.4)]):
        s.quad(q, "glass")
    # White walls with hedges on both sides of the drive.
    for x0, x1 in ((-2, w * 0.44), (w * 0.68, w + 3)):
        s.box(x0, 0, 10.6, x1, 0.6, 10.9, PURE, "d"), s.box(x0, 0.6, 10.55, x1, 0.7, 10.95, PURE)
        for k in range(int((x1 - x0) / 1.2)):
            h.plant("shrub", x0 + 0.6 + k * 1.2, 0.0, 9.9, 1.15)
    for x in (w * 0.44, w * 0.68):
        s.box(x - 0.35, 0, 10.3, x + 0.35, 1.5, 11.0, PURE, "d"), s.spin([(0.42, 1.5), (0.42, 1.6), (0.0, 2.0)], ROOF, x, 10.65, 4, math.pi / 4)


def gable_shop():
    """K169, K173: cream, a tall tiled roof, a clipped gable whose foot kicks out, a long flat canopy."""
    CREAMY, ROOF = paint("#e9ddc0"), tiles("#9a5038")
    h = house("gable-shop", CREAMY, 4.6, side=CREAMY, roof=None)
    s, w, d = h.part, h.long, 18.0
    m = w * 0.27
    h.shopfront(4.6, 2, PURE, CREAMY, 0, w * 0.5, 0, 1.4)
    h.blank(4.6, CREAMY, w * 0.5, w, 0)
    # A field of glass bricks.
    x0, x1 = w * 0.57, w * 0.88
    s.box(x0 - 0.15, 0.85, 0, x1 + 0.15, 3.15, 0.1, PURE, "b")
    n = 12
    for k in range(n):
        for j in range(8):
            a = x0 + (x1 - x0) * k / n
            s.quad([(a + 0.03, 0.95 + j * 0.265, 0.13), (a + (x1 - x0) / n - 0.03, 0.95 + j * 0.265, 0.13), (a + (x1 - x0) / n - 0.03, 1.17 + j * 0.265, 0.13), (a + 0.03, 1.17 + j * 0.265, 0.13)], paint("#c5cdcb") if (k + j) % 3 else paint("#d3dad7"))
    s.box(-0.2, 3.3, 0, w * 0.93, 3.95, 1.6, CREAMY, "b"), s.box(-0.3, 3.95, 0, w * 0.93 + 0.1, 4.08, 1.72, PURE, "b")
    s.box(w * 0.5, 3.45, 1.6, w * 0.82, 3.8, 1.66, IRON, "b")
    words(h, "OPTIK BROMO", 0.44, m, 3.42, 1.64, DEEPBLUE)
    for k in range(3):
        s.box(w * 0.12 - k * 0.3, 0, 0, w * 0.42 + k * 0.3, 0.45 - k * 0.15, 1.7 + k * 0.35, PURE, "bd")
    s.hip(0, -d, w, 0, 4.6, 6.6, ROOF, 0.9)
    # The gable: the slope starts flat, steepens, and is cut off at the top.
    half, z, y = w * 0.27, 0.5, 4.1
    line = [(-half - 0.4, y), (-half * 0.62, y + 1.0), (-half * 0.2, y + 3.6), (half * 0.2, y + 3.6), (half * 0.62, y + 1.0), (half + 0.4, y)]
    s.quad([(m + x, t, z) for x, t in line[::-1]][::-1], CREAMY)
    for (px, py), (qx, qy) in zip(line, line[1:]):
        flat = abs(py - qy) < 0.01
        if flat:
            s.quad([(m + px - 0.2, py - 0.1, z + 0.5), (m + qx + 0.2, qy - 0.1, z + 0.5), (m, y + 4.7, z - 1.0)], ROOF)
            s.quad([(m + px - 0.2, py - 0.1, z + 0.5), (m, y + 4.7, z - 1.0), (m, y + 4.7, -7), (m + px - 0.2, py - 0.1, -7)][::1], ROOF)
            s.quad([(m, y + 4.7, z - 1.0), (m + qx + 0.2, qy - 0.1, z + 0.5), (m + qx + 0.2, qy - 0.1, -7), (m, y + 4.7, -7)], ROOF)
            continue
        up = [(m + px, py + 0.12, z + 0.5), (m + qx, qy + 0.12, z + 0.5), (m + qx, qy + 0.12, -7), (m + px, py + 0.12, -7)]
        s.quad(up, ROOF)
        s.quad([(m + px, py - 0.28, z + 0.52), (m + qx, qy - 0.28, z + 0.52), (m + qx, qy + 0.14, z + 0.52), (m + px, py + 0.14, z + 0.52)], PURE)
        s.quad([(m + px, py - 0.02, z), (m + px, py - 0.02, z + 0.5), (m + qx, qy - 0.02, z + 0.5), (m + qx, qy - 0.02, z)][::-1], PURE)
    fence(h, w * 0.8, w + 5, 7.4, 3.4, 0.35, 1.6, paint("#6b4a3a"), paint("#6b4a3a"), None, None, False)


def brick_church():
    """K154 to K158: a chapel like a folded sheet, a red stone blade with a cross, wings with roofs that rise outward."""
    h = house("brick-church", PURE, 7.4, side=PURE)
    s, w = h.part, h.long
    RUST, HOOD, SLAT = [paint(c) for c in ("#8d3f35", "#7e372f", "#994a3e")], paint("#5b4a45"), tiles("#4c4744")
    a0, a1 = 3.6, 13.4
    m = (a0 + a1) / 2

    def wing(x0, x1, n, lift):
        """Glass over glass, black fins, and a hood that climbs away from the chapel."""
        h.windows(3.3, n, (x1 - x0) / n - 0.5, 2.5, 0.35, PURE, PURE, 1, (0.72,), x0=x0, x1=x1, y=0)
        s.box(x0, 3.1, 0, x1, 3.95, 1.3, PURE, "b")
        h.windows(3.4, n, (x1 - x0) / n - 0.35, 2.7, 0.45, PURE, IRON, 1, (0.3,), x0=x0, x1=x1, y=3.9)
        lo, hi = (7.3 + lift[0], 7.3 + lift[1])
        s.quad([(x0, lo, 1.2), (x1, hi, 1.2), (x1, hi + 1.35, 1.9), (x0, lo + 1.35, 1.9)], HOOD)
        s.quad([(x1, hi, 1.2), (x0, lo, 1.2), (x0, lo, -0.4), (x1, hi, -0.4)], PURE)
        s.quad([(x0, lo + 1.35, 1.9), (x1, hi + 1.35, 1.9), (x1, hi + 1.35, -20.6), (x0, lo + 1.35, -20.6)], DARK)
        s.quad([(x0, 7.2, 0), (x1, 7.2, 0), (x1, hi, 0), (x0, lo, 0)], PURE)
        for k in range(n + 1):
            x = x0 + k * (x1 - x0 - 0.16) / n
            s.box(x, 3.95, 0, x + 0.16, 7.3 + lift[0] + (lift[1] - lift[0]) * k / n, 1.1, IRON, "b")
    wing(a1, w, 5, (0.0, 0.9)), wing(0, a0, 2, (0.9, 0.0))
    # The hood turns the corner at the free end.
    s.quad([(w, 8.2, 1.2), (w, 8.2, -20.6), (w + 0.7, 9.55, -20.6), (w + 0.7, 9.55, 1.9)], HOOD), s.quad([(w, 9.55, 1.9), (w + 0.7, 9.55, 1.9), (w + 0.7, 9.55, -20.6), (w, 9.55, -20.6)], DARK)
    s.quad([(w, 8.2, 1.2), (w + 0.7, 9.55, 1.9), (w, 9.55, 1.9)], HOOD)
    f = side_of(h, 1)
    f.windows(3.3, 6, 2.6, 2.4, 0.4, PURE, PURE, 1, (0.72,)).windows(4.1, 6, 2.8, 2.7, 0.55, PURE, IRON, 1, (0.3,))
    # The chapel: two steep slopes nearly down to the ground.
    foot, top, z = 2.2, 13.6, 2.4
    for side in (-1, 1):
        e = m + side * (a1 - a0) / 2 * 1.12
        q = [(e, foot, z), (e, foot, -20.6), (m, top, -20.6), (m, top, z + 1.1)]
        s.quad(q[::-1] if side < 0 else q, SLAT)
        q = [(e, foot - 0.15, z), (e, foot - 0.15, -20.6), (m, top - 0.2, -20.6), (m, top - 0.2, z + 1.1)]
        s.quad(q if side < 0 else q[::-1], PURE)
        # White edge of the fold, then a wall that lies back in its shade.
        q = [(e, foot - 0.45, z + 0.02), (m, top - 0.65, z + 1.12), (m, top + 0.05, z + 1.12), (e, foot + 0.15, z + 0.02)]
        s.quad(q if side < 0 else q[::-1], PURE)
        q = [(m, 0, 1.0), (e - side * 0.1, 0, 1.0), (e - side * 0.1, foot, 1.0), (m, top - 0.4, 1.0)]
        s.quad(q[::-1] if side < 0 else q, PURE)
        c = m + side * 3.3
        s.quad([(c - 0.6, 0.6, 1.04), (c + 0.6, 0.6, 1.04), (c + 0.6, 4.2 - side * 1.0, 1.04), (c - 0.6, 4.2 + side * 1.0, 1.04)], "glass")
        # Tall white cheeks beside the blade.
        q = [(m + side * 1.7, 0, 1.0), (m + side * 1.7, 0, 3.3), (m + side * 1.7, 10.4, 3.9), (m + side * 1.7, 11.4, 1.0)]
        s.quad(q if side < 0 else q[::-1], PURE)
        a, b = sorted((m + side * 1.7, m + side * 2.15))
        s.quad([(a, 0, 3.3), (b, 0, 3.3), (b, 10.0, 3.9), (a, 10.0, 3.9)], PURE)
        q = [(m + side * 2.15, 0, 1.0), (m + side * 2.15, 0, 3.3), (m + side * 2.15, 10.0, 3.9), (m + side * 2.15, 10.0, 1.0)]
        s.quad(q if side < 0 else q[::-1], PURE)
    r = random.Random(3)
    lean = lambda y: 3.25 + 0.6 * y / 10.4
    rows = 26
    for j in range(rows):
        y0, y1 = 2.9 + j * 0.42, 2.9 + (j + 1) * 0.42 - 0.03
        x = -1.7
        while x < 1.69:
            e = min(1.7, x + r.uniform(0.5, 1.1))
            roof = lambda v: 14.2 - abs(v) * 1.9
            if y1 < min(roof(x), roof(e)):
                s.quad([(m + x, y0, lean(y0)), (m + e - 0.02, y0, lean(y0)), (m + e - 0.02, y1, lean(y1)), (m + x, y1, lean(y1))], r.choice(RUST))
            x = e
    s.quad([(m - 1.7, 2.9, 3.2), (m + 1.7, 2.9, 3.2), (m + 1.7, 11.0, lean(11) - 0.05), (m, 14.2, lean(14.2) - 0.05), (m - 1.7, 11.0, lean(11) - 0.05)], RUST[1])
    s.quad([(m + 1.7, 2.9, 1.0), (m - 1.7, 2.9, 1.0), (m - 1.7, 11.0, 1.0), (m, 14.2, 1.0), (m + 1.7, 11.0, 1.0)], RUST[1])
    for side in (-1, 1):
        q = [(m, 14.2, lean(14.2)), (m + side * 1.7, 11.0, lean(11)), (m + side * 1.7, 11.0, 1.0), (m, 14.2, 1.0)]
        s.quad(q[::-1] if side < 0 else q, PURE)
    s.box(m - 0.13, 8.0, 3.7, m + 0.13, 12.0, 4.2, PURE), s.box(m - 1.1, 10.4, 3.8, m + 1.1, 10.66, 4.18, PURE)
    s.quad([(m - 1.6, 0.05, 1.1), (m + 1.6, 0.05, 1.1), (m + 1.6, 2.9, 1.1), (m - 1.6, 2.9, 1.1)], "glass-shop"), s.box(m - 1.7, 2.75, 1.0, m + 1.7, 2.95, 3.3, PURE)
    fence(h, 0, w * 0.55, 6.2, 3.0, 0.5, 1.6, paint("#b58a3c"), IRON, (m - 2.4, m + 2.2), None)
    h.hedge(a1 + 0.8, w - 0.8, 0, 2.6, 1.3)
    for x, z, size in ((m - 3.6, 3.8, 1.7), (m + 3.4, 4.2, 2.0), (a1 + 0.4, 4.4, 1.6)):
        h.plant("bush", x, 0, z, size)


def yellow_bank():
    """K112, K116: white walls banded in yellow, a deep arched porch on orange columns, a ribbed booth."""
    GOLD, PALE = paint("#eca928"), paint("#ecd27a")
    h = house("yellow-bank", PURE, 4.6, side=PURE, roof=None)
    s, w, d = h.part, h.long, 22.0
    ROOF, FOOTING = tiles("#6d5a50"), paint("#2c5f8f")
    m = w * 0.55
    h.windows(4.0, 1, 3.0, 2.2, 0.8, PURE, GOLD, 2, (0.75,), y=0, x1=m - 3.4), h.windows(4.0, 1, 2.0, 2.2, 0.8, PURE, GOLD, 1, (0.75,), y=0, x0=m + 3.4)
    h.blank(4.0, PURE, m - 3.4, m + 3.4, 0)
    h.y = 4.0
    h.blank(0.6, PURE)
    for y0, y1, o in ((3.2, 3.42, 0.16), (4.3, 4.75, 0.3)):
        s.box(-0.1, y0, 0, w + 0.1, y1, o, GOLD, "b")
    s.box(-0.02, 0, 0, w + 0.02, 0.5, 0.06, GOLD, "bd")
    s.hip(0.8, -d, w - 0.8, -1.2, 4.7, 3.6, ROOF, 0.6)
    # The porch: a barrel vault between two blocks, round columns of orange with blue feet.
    z, r, n, base = 3.6, 2.0, 14, 3.1
    for k in range(n):
        t0, t1 = math.pi * k / n, math.pi * (k + 1) / n
        p = lambda t, e=r: (m + e * math.cos(t), base + e * 0.92 * math.sin(t))
        a, b = p(t1), p(t0)
        s.quad([(a[0], a[1], z), (b[0], b[1], z), (b[0], 6.1, z), (a[0], 6.1, z)], PALE)
        s.quad([(b[0], b[1], 0), (a[0], a[1], 0), (a[0], a[1], z), (b[0], b[1], z)][::-1], PURE)
        c, e = p(t1, r + 0.22), p(t0, r + 0.22)
        s.quad([(a[0], a[1], z + 0.05), (b[0], b[1], z + 0.05), (e[0], e[1], z + 0.05), (c[0], c[1], z + 0.05)], GOLD)
    for x0, x1 in ((m - 3.4, m - r), (m + r, m + 3.4)):
        s.box(x0, base, 0, x1, 6.1, z, PALE, "t")
        c = (x0 + x1) / 2
        s.spin([(0.42, 0.45), (0.42, 1.1)], FOOTING, c, z - 0.6, 14), s.spin([(0.36, 1.1), (0.36, base - 0.15), (0.5, base)], ORANGE, c, z - 0.6, 14)
        s.spin([(0.36, 0.45), (0.36, base)], ORANGE, c, 0.6, 14)
    s.box(m - 3.6, 6.1, 0, m + 3.6, 6.4, z + 0.25, GOLD), s.box(m - 3.4, 6.4, 0, m + 3.4, 6.55, z + 0.05, PALE)
    s.box(m - 3.4, 4.6, -1.2, m + 3.4, 6.1, 0, PALE, "f")
    for k in range(3):
        s.box(m - 3.4 - k * 0.3, 0, 0, m + 3.4 + k * 0.3, 0.45 - k * 0.15, z + k * 0.35, GREY, "bd")
    s.quad([(m - 1.7, 0.45, 0.06), (m + 1.7, 0.45, 0.06), (m + 1.7, 3.0, 0.06), (m - 1.7, 3.0, 0.06)], "glass-shop")
    for x in (m - 1.7, m - 0.04, m + 1.62):
        s.box(x, 0.45, 0.06, x + 0.08, 3.0, 0.14, IRON, "b")
    words(h, "BANK MEKAR", 0.36, m, 5.42, z + 0.06, DEEPBLUE)
    # The booth: narrow boards of pale yellow, gold edges, one shuttered window.
    x0, x1, z0, z1 = -3.2, 0.2, 4.4, 8.0
    s.box(x0, 0, z0, x1, 3.1, z1, PALE, "d")
    for j in range(24):
        y = 0.1 + j * 0.122
        s.box(x0 - 0.02, y, z0, x1 + 0.02, y + 0.05, z1 + 0.03, GOLD if j % 6 == 5 else paint("#d9bc62"), "btd")
    s.box(x0 - 0.12, 3.05, z0 - 0.1, x1 + 0.12, 3.6, z1 + 0.12, GOLD)
    s.box(x1 - 0.02, 0, z1 - 0.3, x1 + 0.35, 3.1, z1 + 0.06, GOLD, "d")
    a, b = x0 + 1.05, x0 + 2.3
    s.box(a - 0.1, 0.9, z1, b + 0.1, 2.55, z1 + 0.08, GREY, "b"), s.quad([(a, 1.0, z1 + 0.1), (b, 1.0, z1 + 0.1), (b, 2.45, z1 + 0.1), (a, 2.45, z1 + 0.1)], PURE)
    for y in (1.45, 1.95):
        s.box(a, y, z1 + 0.1, b, y + 0.06, z1 + 0.13, GREY, "b")
    s.box(a - 0.4, 2.62, z1, b + 0.4, 2.74, z1 + 0.42, GOLD)


def brick_market():
    """J249: red brick, low and long, a slate panel, a black canopy, goods behind the glass."""
    BRICKS = [paint(c) for c in ("#7a4a39", "#6d4132", "#845342", "#653c2f")]
    h = house("brick-market", BRICKS[0], 4.3, side=BRICKS[1], roof="flat")
    s, w = h.part, h.long
    r = random.Random(21)
    a = w * 0.4
    h.blank(4.3, BRICKS[0], 0, a, 0)

    def bricks(put, x0, x1, y0, y1, o):
        for j in range(int((y1 - y0) / 0.2)):
            x = x0 - (0.3 if j % 2 else 0)
            while x < x1:
                e = x + r.uniform(0.5, 1.0)
                if r.random() < 0.55:
                    put(max(x, x0), min(e - 0.03, x1), y0 + j * 0.2, y0 + j * 0.2 + 0.17, o, r.choice(BRICKS))
                x = e
    # The corner block stands forward.
    s.box(0, 0, 0, a, 4.9, 1.6, BRICKS[0], "bd")
    put = plane(s, (0, 1.6), (a, 1.6))
    bricks(put, 0, a, 0.1, 4.8, 0.02)
    side = plane(s, (0, -9), (0, 1.6))
    bricks(side, 0, side.long, 0.1, 4.2, 0.03)
    s.box(0.9, 0.6, 1.6, a - 1.4, 3.7, 1.72, STONE, "b")
    words(h, "PASAR", 0.62, a / 2 - 0.2, 1.75, 1.76, RED), words(h, "SEGAR", 0.62, a / 2 - 0.2, 0.95, 1.76, RED)
    disc(s, a / 2 - 0.2, 3.0, 1.76, 0.36, GREEN, 9)
    h.shopfront(3.4, 4, IRON, BRICKS[0], a, w, 0, 0.8)
    h.blank(0.9, IRON, a, w, 3.4)
    s.box(a, 3.3, 0, w + 0.3, 3.6, 2.4, IRON, "b")
    for k in range(4):
        s.box(a + 0.3 + k * (w - a - 0.5) / 3, 0, 2.1, a + 0.42 + k * (w - a - 0.5) / 3, 3.3, 2.22, IRON, "d")
    words(h, "PASAR SEGAR", 0.72, a + (w - a) * 0.5, 3.75, 2.2, RED)
    for k in range(3):
        s.box(a + 3 - k * 0.3, 0, 0, a + 6.4 + k * 0.3, 0.45 - k * 0.15, 1.2 + k * 0.35, STONE, "bd")
    # Brick planter with a bare stump, coolers in a row on the roof.
    s.box(a + 0.3, 0, 2.6, a + 1.7, 0.7, 4.0, STONE, "d"), h.plant("croton", a + 1.0, 0.7, 3.3, 0.9, plants.MIXED)
    for k in range(6):
        h.box(a + 0.6 + k * 1.3, 4.4, -2.2, a + 1.6 + k * 1.3, 5.2, -1.7, PURE)
    for x in (0.8, a - 0.7):
        h.plant("bush", x, 0, 2.4, 1.3)


def timber_house():
    """J248: three floors of deep balconies, brown rails, boarded ceilings, a wide roof."""
    CREAMY, OAK, BOARD = paint("#d9c6a0"), paint("#6b442c"), paint("#a86f3f")
    h = house("timber-house", CREAMY, 10.8, side=CREAMY, roof=None)
    s, w, d = h.part, h.long, 14.0
    for y, n in ((0, 4), (3.6, 5), (7.2, 5)):
        h.windows(3.6, n, 2.3, 2.5, 0.15, CREAMY, OAK, 3, (0.75,), y=y)
    for y, out in ((3.6, 2.6), (7.2, 2.6), (10.8, 3.1)):
        s.box(-0.3, y - 0.2, 0, w + 0.3, y + 0.12, out, CREAMY, "b"), s.quad([(w + 0.2, y - 0.22, 0), (-0.2, y - 0.22, 0), (-0.2, y - 0.22, out - 0.1), (w + 0.2, y - 0.22, out - 0.1)][::-1], BOARD)
        for k in range(12):
            z = 0.1 + k * (out - 0.3) / 12
            s.box(0, y - 0.27, z, w, y - 0.22, z + 0.04, OAK, "td")
        if y < 10:
            n = int(w / 0.22)
            for k in range(n):
                x = k * w / n
                s.box(x, y + 0.12, out - 0.14, x + 0.07, y + 1.05, out - 0.07, OAK, "td")
            s.box(-0.1, y + 1.05, out - 0.2, w + 0.1, y + 1.15, out - 0.02, OAK), s.box(-0.1, y + 0.2, out - 0.16, w + 0.1, y + 0.27, out - 0.04, OAK)
    for x in (0, w * 0.34, w * 0.67, w - 0.3):
        s.box(x, 0, 2.1, x + 0.3, 10.6, 2.4, CREAMY, "td")
    # Broad cornices in cream and brown, step on step, then the roof.
    for k, tone in enumerate((CREAMY, OAK, CREAMY)):
        s.box(-0.4 - k * 0.15, 10.9 + k * 0.3, -d, w + 0.4 + k * 0.15, 11.2 + k * 0.3, 3.2 + k * 0.18, tone, "d")
    s.hip(0, -d, w, 3.0, 11.8, 3.0, CLAY, 0.9)
    # A dark pergola over the parking, a sign on a pole, a tiny kiosk.
    for x in (0.5, w * 0.5, w - 0.7):
        s.box(x, 0, 8.0, x + 0.16, 3.0, 8.16, IRON, "d")
    for k in range(18):
        s.box(0.2, 3.0, 2.7 + k * 0.32, w - 0.2, 3.12, 2.8 + k * 0.32, OAK)
    for x in (0.4, w - 0.6):
        s.box(x, 2.85, 2.5, x + 0.14, 3.0, 8.4, IRON)
    s.box(w + 0.4, 0, 8.4, w + 1.3, 1.6, 8.8, STONE, "d"), s.box(w + 0.45, 1.6, 8.45, w + 1.25, 7.4, 8.75, RED), s.box(w + 0.62, 1.9, 8.75, w + 1.08, 7.1, 8.79, PURE, "b")
    x = w - 3.2
    s.box(x, 0, 9.0, x + 1.7, 1.9, 10.7, OAK, "d")
    for y, e in ((1.9, 0.7), (2.45, 0.3)):
        s.hip(x, 9.0, x + 1.7, 10.7, y, 0.6 if e > 0.5 else 0.8, CLAY, e)


def lane_gates():
    """The two gates on the alleys of Jalan Bromo: K143 with a bird over it, K130 with a high grey roof."""
    for g in PLAN["gates"]:
        h = standing((g["x"], g["z"]), g["facing"], "gates")
        s, half = h.part, g["width"] / 2
        if g["kind"] == "bird":
            SHAKE, POST, ROSE = tiles("#6b5a48"), paint("#4a3a2f"), paint("#c98a80")
            for x in (-half, half):
                s.box(x - 0.32, 0, -0.32, x + 0.32, 1.1, 0.32, STONE, "d"), s.box(x - 0.22, 1.1, -0.22, x + 0.22, 3.5, 0.22, POST, "d")
            s.box(-half - 0.5, 3.4, -0.2, half + 0.5, 3.65, 0.2, POST)
            # A shingle roof that dips in the middle and turns up at both ends.
            n, e = 14, half + 1.5
            y = lambda x: 4.75 + 0.75 * (abs(x) / e) ** 2.4
            for k in range(n):
                a, b = -e + 2 * e * k / n, -e + 2 * e * (k + 1) / n
                for side in (1, -1):
                    q = [(a, y(a) - 1.2, 1.25 * side), (b, y(b) - 1.2, 1.25 * side), (b, y(b), 0), (a, y(a), 0)]
                    s.quad(q if side > 0 else q[::-1], SHAKE), s.quad([(px, py - 0.12, pz) for px, py, pz in (q[::-1] if side > 0 else q)], POST)
                    q = [(a, y(a) - 1.34, 1.25 * side), (b, y(b) - 1.34, 1.25 * side), (b, y(b) - 1.18, 1.25 * side), (a, y(a) - 1.18, 1.25 * side)]
                    s.quad(q if side > 0 else q[::-1], POST)
                s.box(a, y((a + b) / 2) - 0.06, -0.12, b, y((a + b) / 2) + 0.12, 0.12, ROSE if abs(a + b) > e * 1.1 else SHAKE)
            # A bird with spread wings, carved, our own shape.
            for z, turn in ((0.3, 1), (0.22, -1)):
                for side in (-1, 1):
                    for k in range(5):
                        a, b = 0.15 + k * 0.2, 0.36 + k * 0.2
                        q = [(side * a, 4.72 + k * 0.07, z), (side * b, 4.79 + k * 0.09, z), (side * (b + 0.16 + k * 0.05), 5.95 - k * 0.12, z), (side * (a + 0.08 + k * 0.05), 5.75 - k * 0.1, z)]
                        q = q if side > 0 else q[::-1]
                        s.quad(q[::turn], POST if k % 2 else SHAKE)
                q = [(-0.24, 4.6, z + 0.02 * turn), (0.24, 4.6, z + 0.02 * turn), (0.2, 5.8, z + 0.02 * turn), (0, 6.2, z + 0.02 * turn), (-0.2, 5.8, z + 0.02 * turn)]
                s.quad(q[::turn], paint("#8a5a34"))
            h.box(-1.9, 2.95, 0.16, 1.9, 3.42, 0.24, POST), words(h, "KAMPUNG BROMO", 0.27, 0, 3.07, 0.26, PURE)
        else:
            SLAB, PAINT = tiles("#8f959b"), paint("#b9b7ae")
            for x in (-half, half):
                s.box(x - 0.38, 0, -0.38, x + 0.38, 3.3, 0.38, PAINT, "d"), s.box(x - 0.42, 0, -0.42, x + 0.42, 0.5, 0.42, STONE, "d")
            s.box(-half - 0.4, 3.0, -0.25, half + 0.4, 3.6, 0.25, paint("#6b6a66"))
            words(h, "GANG BROMO", 0.34, 0, 3.14, 0.28, paint("#d9a93c"))
            rings = [(half + 1.5, 1.7, 3.55), (half + 0.4, 0.95, 4.3), (half * 0.45, 0.08, 6.3)]
            s.quad([(-rings[0][0], 3.55, -1.7), (rings[0][0], 3.55, -1.7), (rings[0][0], 3.55, 1.7), (-rings[0][0], 3.55, 1.7)], paint("#5a5a5a"))
            for (a, b, y), (c, d, t) in zip(rings, rings[1:]):
                lo, hi = [(-a, y, b), (a, y, b), (a, y, -b), (-a, y, -b)], [(-c, t, d), (c, t, d), (c, t, -d), (-c, t, -d)]
                for k in range(4):
                    s.quad([lo[k], lo[(k + 1) % 4], hi[(k + 1) % 4], hi[k]], SLAB)


# ---- The stadium ----

def stadium():
    """J313 to J332: an oval. Towards the round garden (east) it is open, green terraces on red ribs over a
    gallery. At both tips a blue wall with a band of pierced blocks, a red canopy, orange doors, stairs."""
    p = PLAN["stadium"]
    h = between((0, 0), (1, 0), "stadium")
    s = h.part
    N, cu, su = 96, math.cos(p["turn"]), math.sin(p["turn"])
    bend = lambda v: math.copysign(abs(v) ** (2 / p["power"]), v)
    MID, HALF = 73, 16
    OPEN = range(MID - HALF, MID + HALF)

    def at(k, far, y):
        a = 2 * math.pi * k / N
        u, w = bend(math.cos(a)) * (p["long"] - (1 - far) * p["wide"]), bend(math.sin(a)) * p["wide"] * far
        return (p["x"] + u * cu - w * su, y, p["z"] + u * su + w * cu)

    def band(f0, y0, f1, y1, mat, ks=None, flip=False):
        """A strip round the oval from one line to the next, seen from outside or above."""
        g = lambda v, k: v(k) if callable(v) else v
        for k in ks or range(N):
            q = [at(k + 1, f0, g(y0, k + 1)), at(k, f0, g(y0, k)), at(k, f1, g(y1, k)), at(k + 1, f1, g(y1, k + 1))]
            s.quad(q[::-1] if flip else q, mat(k) if callable(mat) else mat)
    SKY = [paint(c) for c in ("#8cc0e0", "#86bbdd", "#94c6e3", "#81b7da")]
    COAT = [paint(c) for c in ("#3d8bcc", "#3986c8", "#418fd0", "#3682c4")]
    DEEP, UNDER, UNDER2, RIB, RIB2, RUST = paint("#1f5fa8"), paint("#6fae2f"), paint("#5d9a28"), paint("#c93f35"), paint("#a63229"), paint("#e07a38")
    TRACK, TURF = paint("#a5552f"), paint("#4f8a35")
    to = lambda u, w, y: (p["x"] + u * cu - w * su, y, p["z"] + u * su + w * cu)
    s.quad([at(k, 0.68, 0.2) for k in range(N - 1, -1, -1)], TURF)
    for i in range(0, 9, 2):
        x0, x1 = -46 + i * 10.2, -46 + (i + 1) * 10.2
        s.quad([to(x0, 27, 0.24), to(x1, 27, 0.24), to(x1, -27, 0.24), to(x0, -27, 0.24)], paint("#5d9a40"))
    for a, b, c, d in ((-50, -30, 50, -29.8), (-50, 29.8, 50, 30), (-50, -30, -49.8, 30), (49.8, -30, 50, 30), (-0.1, -30, 0.1, 30), (-50, -16, -36, -15.8), (-50, 15.8, -36, 16), (-36.2, -16, -36, 16), (36, -16, 50, -15.8), (36, 15.8, 50, 16), (36, -16, 36.2, 16)):
        s.quad([to(a, d, 0.27), to(c, d, 0.27), to(c, b, 0.27), to(a, b, 0.27)], WHITE)
    band(0.79, 0.2, 0.66, 0.2, TRACK)
    for j in range(1, 5):
        band(0.66 + j * 0.026 + 0.002, 0.23, 0.66 + j * 0.026, 0.23, WHITE)
    band(0.8, 1.6, 0.8, 0.0, WHITE, flip=True)
    for j in range(10):
        f0, f1, y = 0.8 + j * 0.024, 0.8 + (j + 1) * 0.024, 1.6 + j * 0.78
        tone = [PALEGREEN, TEAL][j // 2 % 2]
        band(f1, y, f0, y, lambda k, tone=tone: STONE if k % 12 == 0 else tone)
        band(f1, y, f1, y + 0.78, RIM, flip=True)

    # The open side. The parapet climbs a little towards its middle.
    crown = lambda k: 11.0 + 1.3 * max(0, math.cos((k - MID) / HALF * math.pi / 2))
    band(1.075, 8.9, 1.09, crown, lambda k: SKY[(k * 5) % 4], OPEN)
    band(1.06, 8.9, 1.075, crown, SKY[1], OPEN, True), band(1.09, crown, 1.075, crown, PURE, OPEN)
    band(1.04, 9.4, 1.06, 9.4, RIM, OPEN)
    band(1.08, 8.55, 1.08, 8.95, RIB, OPEN), band(1.06, 8.55, 1.08, 8.55, RIB2, OPEN)
    # Two slabs of green slope down to the back wall.
    band(1.0, 6.2, 1.07, 8.7, lambda k: UNDER if k % 2 else UNDER2, OPEN), band(0.945, 5.3, 1.0, 6.2, UNDER2, OPEN)
    band(0.95, 3.7, 0.945, 5.3, lambda k: DEEP if k % 4 else IRON, OPEN), band(0.955, 0, 0.95, 3.4, DEEP, OPEN)
    # The gallery: a red edge, a slab, orange rails on short posts.
    band(1.05, 3.25, 1.05, 3.75, RIB, OPEN), band(1.05, 3.75, 0.95, 3.75, STONE, OPEN), band(0.95, 3.25, 1.05, 3.25, RIB2, OPEN)
    for y in (4.05, 4.4, 4.75):
        band(1.046, y, 1.046, y + 0.07, RUST, OPEN), band(1.044, y, 1.044, y + 0.07, RUST, OPEN, True)

    def beam(k, a, b, half, deep, mat):
        """A flat bar from a to b, each (far, height), broad towards us, with cheeks."""
        o = [at(k + 0.12, 1, 0)[i] - at(k - 0.12, 1, 0)[i] for i in (0, 2)]
        n = math.hypot(*o)
        t, r = (o[0] / n * half, o[1] / n * half), (-o[1] / n * -1, o[0] / n * -1)
        x, _, z = at(k, 1, 0)
        out = (r[0], r[1]) if (r[0] * (x - p["x"]) + r[1] * (z - p["z"])) > 0 else (-r[0], -r[1])
        f = lambda e, side, back: (at(k, e[0], 0)[0] + t[0] * side - out[0] * back, e[1], at(k, e[0], 0)[2] + t[1] * side - out[1] * back)
        s.quad([f(a, 1, 0), f(a, -1, 0), f(b, -1, 0), f(b, 1, 0)], mat)
        s.quad([f(a, 1, deep), f(a, 1, 0), f(b, 1, 0), f(b, 1, deep)], RIB2), s.quad([f(a, -1, 0), f(a, -1, deep), f(b, -1, deep), f(b, -1, 0)], RIB2)
        s.quad([f(a, -1, deep), f(a, 1, deep), f(b, 1, deep), f(b, -1, deep)], RIB2)

    for k in range(OPEN[0], OPEN[-1] + 2):
        x, y, z = at(k, 1.045, 3.75)
        s.box(x - 0.035, 3.75, z - 0.035, x + 0.035, 4.85, z + 0.035, RUST, "td")
        if (k - MID) % 2:
            continue
        # A rib: a post that leans out below, a long arm under the slope, a strut that forks from it.
        beam(k, (0.985, 0.0), (1.035, 3.3), 0.3, 0.5, RIB)
        beam(k, (0.975, 3.75), (1.082, 8.7), 0.3, 0.55, RIB)
        beam(k, (1.04, 3.75), (1.055, 7.4), 0.16, 0.3, RIB)
    # Ground floor on this side: orange double doors, and shut windows between.
    for k in range(OPEN[0] + 1, OPEN[-1], 2):
        a, b = at(k + 0.62 if k % 4 else k + 0.5, 0.957, 0), at(k - 0.05, 0.957, 0)
        put = plane(s, (a[0], a[2]), (b[0], b[2]))
        door = k % 4 == 1
        y0, y1 = (0.05, 2.5) if door else (1.1, 2.3)
        put(0, put.long, y0, y1, 0.06, RUST)
        for j in range(4 if not door else 2):
            w = put.long / (4 if not door else 2)
            put(j * w + 0.08, (j + 1) * w - 0.08, y0 + 0.1, y1 - 0.1, 0.09, IRON if not door else ORANGE)

    # The closed side: one tall blue wall with patches, a pale rim.
    SHUT = [k % N for k in range(MID + HALF, MID - HALF + N)]
    lip = lambda k: 11.0 if 14 < k % N < 34 else 10.0
    band(1.0, 0, 1.0, 3.6, lambda k: COAT[(k * 7) % 4], SHUT), band(1.0, 3.6, 1.0, 7.0, lambda k: COAT[(k * 5 + 1) % 4], SHUT), band(1.0, 7.0, 1.0, 9.9, lambda k: SKY[(k * 3) % 4], SHUT)
    band(1.004, 9.7, 1.004, 9.95, PURE, SHUT), band(1.004, 9.95, 0.985, 9.95, PURE, SHUT), band(0.985, 8.6, 0.985, 9.95, SKY[0], SHUT, True)
    band(1.003, 0, 1.003, 0.6, DEEP, SHUT)
    for k, turn in ((MID - HALF, 1), (MID + HALF, -1)):
        # Where one side turns into the other stands a full wall.
        q = [at(k, 0.93, 0), at(k, 1.05, 0), at(k, 1.09, 11.0), at(k, 0.93, 9.8)]
        s.quad(q[::turn], COAT[1]), s.quad(q[::-turn], COAT[2])

    def base(k0, k1, stair):
        """Pierced blocks, a canopy on red brackets, orange windows and gates; then a stair along the wall."""
        a, b = at(k1, 1.0, 0), at(k0, 1.0, 0)
        c = between((a[0], a[2]), (b[0], b[2]), "stadium")
        put, w, o = plane(c.part, (0, 0), (c.long, 0)), c.long, 1.5
        c.box(0, 0, -2, w, 6.4, o, COAT[1], "bd").box(-0.1, 6.4, -2, w + 0.1, 6.6, o + 0.1, PURE, "b")
        x0, x1 = 0.4, w - 0.4
        put(x0, x1, 4.35, 5.7, o + 0.03, DEEP)
        nx = int((x1 - x0) / 0.34)
        for i in range(nx):
            for j in range(4):
                x, y = x0 + i * (x1 - x0) / nx, 4.38 + j * 0.33
                put(x + 0.05, x + 0.27, y + 0.05, y + 0.27, o + 0.06, SKY[1])
        c.box(-0.2, 3.7, o, w + 0.2, 3.9, o + 1.8, STONE, "b").box(-0.2, 3.55, o + 1.72, w + 0.2, 3.92, o + 1.82, RIB)
        n = max(3, round(w / 3.4))
        for i in range(n + 1):
            x = min(w - 0.34, i * w / n)
            c.box(x, 0, o, x + 0.34, 3.7, o + 0.2, RIB, "bd")
            for e, turn in ((x + 0.05, 1), (x + 0.29, -1)):
                tri = [(e, 2.7, o + 0.2), (e, 3.7, o + 1.6), (e, 3.7, o + 0.2)]
                c.part.quad(tri[::turn], RIB)
            c.part.quad([(x + 0.05, 2.7, o + 0.2), (x + 0.29, 2.7, o + 0.2), (x + 0.29, 3.7, o + 1.6), (x + 0.05, 3.7, o + 1.6)], RIB2)
            if i == n:
                break
            a0, a1 = x + 0.6, (i + 1) * w / n - 0.25
            if i % 3 == 1:
                put(a0, a1, 0.05, 2.9, o + 0.05, RUST)
                for j in range(4):
                    e = (a1 - a0) / 4
                    put(a0 + j * e + 0.06, a0 + (j + 1) * e - 0.06, 0.15, 2.8, o + 0.08, ORANGE), disc(c.part, a0 + (j + 0.5) * e, 1.75, o + 0.1, 0.16, DEEP, 8)
            else:
                put(a0, a1, 1.1, 2.6, o + 0.05, RUST)
                for j in range(3):
                    e = (a1 - a0) / 3
                    put(a0 + j * e + 0.07, a0 + (j + 1) * e - 0.07, 1.2, 2.5, o + 0.08, IRON)
        if stair:
            # Up along the wall to a door high in it: solid flanks in blue under a red string.
            steps, run, rise = 24, 0.42, 0.29
            x, z0, z1 = (w + 0.6, 0.4, 3.0)
            for i in range(steps):
                y = (i + 1) * rise
                a, b = (x + i * run, x + (i + 1) * run)
                c.box(a, 0, z0, b, y, z1, STONE, "dfb")
                c.part.quad([(a, 0, z1), (b, 0, z1), (b, max(0, y - 0.9), z1), (a, max(0, y - 0.9 - rise), z1)], COAT[2])
                c.part.quad([(a, max(0, y - 0.9 - rise), z1), (b, max(0, y - 0.9), z1), (b, y, z1), (a, y, z1)], RIB)
                for r in (0.45, 0.75, 1.05):
                    c.part.quad([(a, y - rise + r, z1 - 0.02), (b, y + r, z1 - 0.02), (b, y + r + 0.07, z1 - 0.02), (a, y - rise + r + 0.07, z1 - 0.02)], RUST), c.part.quad([(b, y + r, z1 - 0.06), (a, y - rise + r, z1 - 0.06), (a, y - rise + r + 0.07, z1 - 0.06), (b, y + r + 0.07, z1 - 0.06)], RUST)
                if i % 4 == 0:
                    c.box(a, y, z1 - 0.08, a + 0.07, y + 1.12, z1 - 0.01, RUST, "td")
            e, y = x + steps * run, steps * rise
            c.box(e, 0, -3, e + 3.2, y, z1, COAT[2], "bd").box(e, y - 0.6, z1, e + 3.2, y, z1 + 0.04, RIB, "b")
            for r in (0.45, 0.75, 1.05):
                c.box(e, y + r, z1 - 0.06, e + 3.2, y + r + 0.07, z1, RUST)
    # At the tip by Semeru and at the one by Tangkuban Perahu.
    base(50, 55, True), base(90, 94.5, True)
    # Grandstand roof: white, bowed, on the side away from the round garden.
    ks = range(N // 4 - 12, N // 4 + 12)
    rise = lambda k: 15.2 + 3.0 * math.cos((k - N / 4) / 12 * math.pi / 2)
    for k in ks:
        q = [at(k + 1, 1.14, rise(k + 1) - 2.2), at(k, 1.14, rise(k) - 2.2), at(k, 0.96, rise(k)), at(k + 1, 0.96, rise(k + 1))]
        e = [q[3], q[2], at(k, 0.8, rise(k) - 1.0), at(k + 1, 0.8, rise(k + 1) - 1.0)]
        for part in (q, e):
            s.quad(part, WHITE), s.quad([(x, y - 0.25, z) for x, y, z in part][::-1], paint("#c4ccd2"))
    for k in range(ks[0], ks[-1] + 2, 3):
        for far in (1.12, 0.97):
            x, _, z = at(k, far, 0)
            s.box(x - 0.18, 4 if far < 1 else 0, z - 0.18, x + 0.18, rise(k) - (2.1 if far > 1 else 0.3), z + 0.18, RIB, "td")
    # The red box of the scoreboard stands on the rim, its face to the pitch.
    a, b = at(MID + 5, 1.0, 0), at(MID + 1.6, 1.0, 0)
    f = between((a[0], a[2]), (b[0], b[2]), "stadium")
    f.box(0, 11.6, -1.0, f.long, 16.0, 0.0, RIB).box(0.4, 12.1, -1.08, f.long - 0.4, 15.6, -1.0, BLACK)
    for j in range(1, 6):
        f.box(j * f.long / 6, 11.6, 0, j * f.long / 6 + 0.08, 16.0, 0.05, RIB2, "b")
    for x in (0.5, f.long / 2, f.long - 0.8):
        f.box(x, 8.5, -0.7, x + 0.3, 11.7, -0.3, STEEL)
    # Lattice masts, broad at the foot, floodlights in rows.
    for k in (11, 37, 56, 91):
        x, _, z = at(k, 1.2, 0)
        a = math.atan2(p["x"] - x, p["z"] - z)
        m = standing((x, z), a, "stadium")
        half = lambda y: 1.25 - 0.75 * y / 32
        levels = [32 * (i / 13) ** 0.92 for i in range(14)]
        for y0, y1 in zip(levels, levels[1:]):
            c0 = [(-half(y0), y0, half(y0)), (half(y0), y0, half(y0)), (half(y0), y0, -half(y0)), (-half(y0), y0, -half(y0))]
            c1 = [(-half(y1), y1, half(y1)), (half(y1), y1, half(y1)), (half(y1), y1, -half(y1)), (-half(y1), y1, -half(y1))]
            for i in range(4):
                worn.pipe(m.part, [c0[i], c1[i]], 0.09, STEEL, 4), worn.pipe(m.part, [c0[i], c1[(i + 1) % 4]], 0.05, STEEL, 3), worn.pipe(m.part, [c1[i], c1[(i + 1) % 4]], 0.05, STEEL, 3)
        m.box(-2.8, 31.5, -0.2, 2.8, 36.2, 0.1, STEEL)
        for i in range(5):
            for j in range(4):
                m.box(-2.5 + i * 1.03, 31.9 + j * 1.05, 0.1, -1.75 + i * 1.03, 32.65 + j * 1.05, 0.3, "bulb", "b")


def main_stand():
    """The long side by the car park: the same blue wall, blocks, canopy and gates; no photograph shows its middle."""
    h = house("main-stand", BLUE, 9.0, side=BLUE)
    s, w = h.part, h.long
    COAT, DEEP, SKYISH, RUST, REDS = [paint(c) for c in ("#3d8bcc", "#3a88c9", "#418fd0")], paint("#1f5fa8"), paint("#8fc3e2"), paint("#e07a38"), paint("#c93f35")
    put = plane(s, (0, 0), (w, 0))
    n = 20
    for k in range(n):
        a, b = k * w / n, (k + 1) * w / n
        put(a, b, 0, 4.0, 0, COAT[k % 3]), put(a, b, 4.0, 9.0, 0, COAT[(k * 2 + 1) % 3])
        put(a + 0.3, b - 0.3, 4.5, 6.0, 0.03, DEEP)
        for i in range(10):
            for j in range(4):
                x, y = a + 0.36 + i * (b - a - 0.7) / 10, 4.55 + j * 0.36
                put(x + 0.04, x + 0.27, y, y + 0.27, 0.06, SKYISH)
        s.box(a, 0, 0, a + 0.34, 3.7, 0.25, REDS, "bd")
        for e, turn in ((a + 0.05, 1), (a + 0.29, -1)):
            s.quad([(e, 2.7, 0.25), (e, 3.7, 1.7), (e, 3.7, 0.25)][::turn], REDS)
        if k % 4 == 2:
            put(a + 0.6, b - 0.25, 0.05, 2.9, 0.05, RUST)
            for i in range(4):
                e = (b - a - 0.85) / 4
                put(a + 0.66 + i * e, a + 0.54 + (i + 1) * e, 0.15, 2.8, 0.08, ORANGE)
        else:
            put(a + 0.6, b - 0.25, 1.1, 2.6, 0.05, RUST)
            for i in range(3):
                e = (b - a - 0.85) / 3
                put(a + 0.67 + i * e, a + 0.53 + (i + 1) * e, 1.2, 2.5, 0.08, IRON)
    s.box(-0.2, 3.7, 0, w + 0.2, 3.9, 2.0, STONE, "b"), s.box(-0.2, 3.5, 1.92, w + 0.2, 3.95, 2.05, REDS), s.box(-0.1, 8.7, 0, w + 0.1, 9.1, 0.2, PURE, "b")
    h.taken.append((0, 0, w, 9))


def monument():
    """J318 to J321: bronze figures on a pale stone table, over a white terrace with railings."""
    g = PLAN["monument"]
    h = standing((g["x"], g["z"]), g["facing"], "monument")
    s = h.part
    MARBLE, BRONZE, SHADE = paint("#d8cdb6"), paint("#5b4632", 0.45, 0.5), paint("#46362a", 0.45, 0.5)
    s.spin([(5.4, 0), (5.2, 0.7), (4.4, 0.7), (4.4, 1.2), (3.4, 1.2), (3.4, 1.35), (0, 1.35)], PURE, 0, 0, 8, math.pi / 8)
    for k in range(8):
        a = 2 * math.pi * k / 8
        c, t = (4.94 * math.sin(a), 4.94 * math.cos(a)), (math.cos(a), -math.sin(a))
        s.quad([(c[0] - t[0] * 0.9, 0.18, c[1] - t[1] * 0.9), (c[0] + t[0] * 0.9, 0.18, c[1] + t[1] * 0.9), (c[0] * 0.985 + t[0] * 0.9, 0.6, c[1] * 0.985 + t[1] * 0.9), (c[0] * 0.985 - t[0] * 0.9, 0.6, c[1] * 0.985 - t[1] * 0.9)], IRON)
        b = a + math.pi / 8
        x, z = 4.0 * math.sin(b), 4.0 * math.cos(b)
        s.box(x - 0.17, 1.2, z - 0.17, x + 0.17, 2.3, z + 0.17, PURE, "d")
        x1, z1 = 4.0 * math.sin(b + math.pi / 4), 4.0 * math.cos(b + math.pi / 4)
        if k % 2:
            worn.pipe(s, [(x, 1.95, z), (x1, 1.95, z1)], 0.09, PURE, 6), worn.pipe(s, [(x, 1.6, z), (x1, 1.6, z1)], 0.06, PURE, 6)
    for x in (-1.35, 0.65):
        s.box(x, 1.35, -0.9, x + 0.7, 4.3, 0.9, MARBLE, "d")
    s.box(-0.65, 1.35, -0.5, 0.65, 4.3, 0.5, STONE, "d"), s.box(-2.0, 4.3, -1.6, 2.0, 4.6, 1.6, MARBLE), s.box(-2.3, 4.6, -1.9, 2.3, 4.95, 1.9, PURE)
    s.spin([(1.5, 4.95), (1.2, 5.4), (0.5, 5.7), (0, 5.75)], SHADE, 0, 0, 9)
    # Three people of no one's likeness: long coats, one arm raised.
    for x, z, size, arm in ((-0.75, 0.15, 1.0, 0), (0.1, -0.1, 1.16, 1), (0.85, 0.2, 0.96, 0)):
        y = 5.25
        s.spin([(0.36 * size, y), (0.3 * size, y + 0.9 * size), (0.24 * size, y + 1.2 * size), (0.34 * size, y + 1.75 * size), (0.12 * size, y + 1.95 * size), (0.1 * size, y + 2.02 * size)], BRONZE, x, z, 9)
        s.spin([(0.05, y + 2.0 * size), (0.15 * size, y + 2.1 * size), (0.16 * size, y + 2.25 * size), (0.09 * size, y + 2.38 * size), (0, y + 2.4 * size)], BRONZE, x, z, 9)
        for side in (-1, 1):
            up = arm and side > 0
            line = [(x + side * 0.3 * size, y + 1.68 * size, z), (x + side * 0.46 * size, y + (2.05 if up else 1.3) * size, z + 0.08), (x + side * (0.5 if up else 0.32) * size, y + (2.6 if up else 1.02) * size, z + 0.24)]
            worn.pipe(s, line, 0.085 * size, BRONZE, 6)


def billboards():
    """Boards on posts along the stadium, with our own words on them."""
    for k, g in enumerate(PLAN["boards"]):
        h = standing((g["x"], g["z"]), g["facing"], "boards")
        w, high, foot = (3.0, 6.4, 1.9) if k % 3 != 1 else (4.4, 4.6, 2.6)
        tone = (paint("#2458b0"), OFF, paint("#c9463c"), paint("#2f7f8c"))[k % 4]
        for x in (-w * 0.32, w * 0.32):
            h.box(x - 0.09, 0, -0.35, x + 0.09, foot + high, -0.17, STEEL, "d")
        h.box(-w / 2, foot, -0.15, w / 2, foot + high, 0.0, STEEL).box(-w / 2 + 0.1, foot + 0.1, 0.0, w / 2 - 0.1, foot + high - 0.1, 0.04, tone, "b")
        ink = DEEPBLUE if tone == OFF else PURE
        for j, (text, size) in enumerate((("SELAMAT", 0.44), ("DATANG", 0.5), ("DI MALANG", 0.36)) if k % 2 == 0 else (("RUANG", 0.6), ("IKLAN", 0.6))):
            words(h, text, size, 0, foot + high * 0.72 - j * 0.85, 0.06, ink)


# ---- Things along the streets ----

def lotus():
    g = PLAN["lotus"]
    h = standing((g["x"], g["z"]), g["facing"], "lotus")
    s = h.part
    MARBLE = paint("#d9d2c0")
    for k in range(6):
        r = 5.0 - k * 0.42
        s.box(-r, k * 0.19, -r, r, (k + 1) * 0.19, r, MARBLE if k % 2 else RIM, "d")
    for x in (-1.45, 0.65):
        for z in (-1.45, 0.65):
            s.box(x, 1.1, z, x + 0.8, 7.4, z + 0.8, MARBLE, "d")
    s.box(-1.6, 7.4, -1.6, 1.6, 8.1, 1.6, MARBLE)
    s.spin([(1.2, 8.1), (1.5, 8.6), (0.7, 9.0), (0.0, 9.1)], COPPER, 0, 0, 12)
    for ring, (n, r, high, lean) in enumerate(((8, 0.85, 1.9, 0.75), (8, 1.35, 1.5, 1.25))):
        for k in range(n):
            a = 2 * math.pi * (k + 0.5 * ring) / n
            o, t = (math.sin(a), math.cos(a)), (math.cos(a), -math.sin(a))
            base, mid, tip = 8.4, 8.4 + high * 0.55, 8.4 + high
            pt = lambda e, d, y: (o[0] * d + t[0] * e, y, o[1] * d + t[1] * e)
            q = [pt(-0.35, r * 0.8, base), pt(0.35, r * 0.8, base), pt(0.62, r + lean * 0.4, mid), pt(0, r + lean * 0.75, tip), pt(-0.62, r + lean * 0.4, mid)]
            s.quad(q, COPPER), s.quad(q[::-1], paint("#8a5230", 0.5, 0.2))
    # Tall lamps in gold and green on both sides of the stair.
    for x in (-6.2, 6.2):
        s.spin([(0.22, 0), (0.22, 0.8), (0.09, 1.0), (0.08, 5.2)], TEAL, x, 5.6, 8)
        s.spin([(0.1, 5.2), (0.5, 5.5), (0.42, 6.2), (0.6, 6.3), (0.05, 7.4)], paint("#c79a3e", 0.4), x, 5.6, 8)
        s.box(x - 0.18, 5.6, 5.42, x + 0.18, 6.1, 5.78, "bulb")


def college_gate():
    g = PLAN["gate"]
    h = standing((g["x"], g["z"]), g["facing"], "gate")
    s, half = h.part, g["width"] / 2
    for x in (-half, half):
        s.box(x - 1.3, 0, -1.0, x + 1.3, 0.9, 1.0, STONE, "d"), s.box(x - 1.1, 0.9, -0.85, x + 1.1, 5.4, 0.85, PALEGREEN)
        s.box(x - 1.35, 5.4, -1.1, x + 1.35, 5.75, 1.1, TEAL), s.box(x - 0.7, 5.75, -0.6, x + 0.7, 6.5, 0.6, STONE)
        for z, e in ((0.86, 1), (-0.86, -1)):
            a, b = sorted((z, z + 0.06 * e))
            s.box(x - 0.75, 1.5, a, x + 0.75, 4.8, b, TEAL)
            a, b = sorted((z + 0.06 * e, z + 0.1 * e))
            s.box(x - 0.6, 1.65, a, x + 0.6, 4.65, b, PALEGREEN)
    s.box(-4.0, 0, -0.35, 4.0, 1.7, 0.35, TEAL, "d"), s.box(-4.2, 0, -0.6, 4.2, 0.35, 0.8, paint("#3f86b8"), "d")
    words(h, "KAMPUS SEHAT", 0.62, 0, 1.95, 0.0, GREEN)
    for k in range(9):
        h.plant("shrub", -3.8 + k * 0.95, 0.3, 0.55, 0.5, plants.MIXED)


def street():
    # The divider of Semeru: blocks in black and white.
    for line in PLAN["dividers"]:
        points = [xy(p) for p in line]
        for p, q in zip(points, points[1:]):
            h = between(p, q, "divider")
            n = max(1, round(h.long / 1.0))
            for k in range(n):
                a, b = k * h.long / n, (k + 1) * h.long / n
                h.part.box(a, 0, -0.24, b, 0.3, 0.24, BLACK if k % 2 else PURE, "d" if k in (0, n - 1) else "dlr")
    # The blue wall by the sports fields: steps in its height, paintings, green and yellow blots.
    points = [xy(p) for p in PLAN["wall"]]
    r = random.Random(12)
    tones = [paint(c) for c in ("#e9e7df", "#f0c33b", "#2c5fa3", "#d9552f", "#3c9a62", "#8d4ea8")]
    for p, q in zip(points, points[1:]):
        h = between(p, q, "wall")
        x = 0.0
        k = 0
        while x < h.long - 0.05:
            wide = min(h.long - x, 3.4)
            high = (1.0, 1.35, 1.0, 0.75)[k % 4]
            h.box(x, 0, -0.12, x + wide, high, 0.12, BLUE if k % 5 else paint("#4a93c4"), "d").box(x, high, -0.16, x + wide, high + 0.07, 0.16, WHITE)
            for z, e in ((0.13, 1), (-0.13, -1)):
                for _ in range(4):
                    cx, cy, rr = x + r.uniform(0.3, wide - 0.3), r.uniform(0.25, high - 0.2), r.uniform(0.08, 0.24)
                    n = r.choice((3, 4, 6, 9))
                    spin = r.uniform(0, 6)
                    pts = [(cx + rr * 1.7 * math.cos(spin + 2 * math.pi * i / n), min(high, max(0.05, cy + rr * math.sin(spin + 2 * math.pi * i / n))), z) for i in range(n)]
                    h.part.quad(pts[::e], r.choice(tones))
            x += wide
            k += 1
    for b in PLAN["balls"]:
        h = standing(xy(b), b["facing"], "balls")
        h.part.box(-0.2, 0, -0.2, 0.2, 0.22, 0.2, STONE, "d")
        h.part.spin([(0.0, 0.2), (0.24, 0.27), (0.34, 0.5), (0.24, 0.75), (0.0, 0.84)], BLOCK, 0, 0, 8)


MAKE = {"cathedral": cathedral, "leaning-office": leaning_office, "library": library, "glass-cafe": glass_cafe, "cream-villa": cream_villa, "green-gifts": green_gifts, "white-school": white_school,
        "layered-roof": layered_roof, "blue-roof-bank": blue_roof_bank, "garden-hotel": garden_hotel, "red-warung": red_warung, "gable-shop": gable_shop, "brick-church": brick_church, "balcony-hall": balcony_hall,
        "curved-white": curved_white, "yellow-bank": yellow_bank, "stadium": stadium, "main-stand": main_stand, "brick-market": brick_market, "timber-house": timber_house, "gates": lane_gates, "monument": monument, "boards": billboards, "lotus": lotus, "gate": college_gate, "street": street}
exec(compile(open("scripts/blender/riyadi.py", encoding="utf8").read(), "riyadi.py", "exec"))
exec(compile(open("scripts/blender/ijen.py", encoding="utf8").read(), "ijen.py", "exec"))
preview = sys.argv[sys.argv.index("preview") + 1:] if "preview" in sys.argv else None
for name, make in MAKE.items():
    if not preview or name in preview:
        make()

PIECES = {}
for h in DONE:
    if not getattr(h, "plain", False) and h.name in ("glass-cafe", "green-gifts", "old-complex", "drum-corner", "brick-market"):
        worn.dress(h, paint, h.busy)
        if h.flat and not hasattr(h, "turned_from"):
            worn.roof_things(h, paint)
    # What stands together is drawn together, and left out together from afar.
    mx, mz = (h.a[0] + h.b[0]) / 2, (h.a[1] + h.b[1]) / 2
    key = h.name if h.name in ("stadium", "cathedral", "library", "leaning-office") else f"avenue-{int((mx + 2000) // 110)}-{int(mz // 110)}"
    if h.a == (0, 0):
        key = "stadium"
    if h.name == "site":
        key = "avenue-site"
    if h.name in ("old-complex", "drum-corner"):
        key = "avenue-old"
    s = PIECES.setdefault(key, Shape())
    h.settle(s)
    if h.body.verts:
        base = len(s.verts)
        s.verts += h.body.verts
        s.faces += [tuple(i + base for i in f) for f in h.body.faces]
        s.materials += h.body.materials
        h.body = Shape()
    h.key = key
built = {name: s.object(name) for name, s in PIECES.items()}
for h, text in WORDS:
    built[h.key] = shapes.join(h.key, [built[h.key], text])

SHOTS = {"stadium": (("east", (-258, 852), 2.2, (-232, 925), 6), ("corner", (-200, 880), 2.2, (-238, 925), 6), ("semeru", (-318, 893), 2.2, (-318, 945), 4), ("above", (-330, 850), 70, (-232, 975), 0))}
if preview and "stadium" in preview:
    for tag, eye, up, to, high in SHOTS["stadium"]:
        shapes.preview(f"assets/build/ring/avenue-stadium-{tag}.png", (eye[0], -eye[1], up), (to[0], -to[1], high), 22, (960, 540))
    preview.remove("stadium")
if preview:
    for h in DONE:
        if h.name not in preview or (h.name not in ("gates", "site") and not hasattr(h, "points")) or hasattr(h, "turned_from"):
            continue
        out = 9 if h.name == "gates" else max(13, h.long * 0.85)
        eye, target = h.world(h.long * (1.15 if h.name in ("brick-church", "gable-shop") else -0.15), 0, out), h.world(h.long * 0.5, 0, -4)
        tall = {"cathedral": 11, "leaning-office": 8, "library": 7}.get(h.name, 3.4)
        if h.name == "leaning-office":
            # The corner of Jalan Guntur, as in J68.
            side = h.world(h.long + 17, 0, 24)
            shapes.preview("assets/build/ring/avenue-leaning-side.png", (side[0], -side[2], 2.2), (target[0], -target[2], 8), 22, (960, 540))
        shapes.preview(f"assets/build/ring/avenue-{h.name}{int(h.a[0]) if h.name in ('gates', 'site') else ''}.png", (eye[0], -eye[2], 2.2), (target[0], -target[2], tall), 22, (960, 540))
else:
    plants.write("assets/build/ring/plants-avenue.json")
    shapes.export(list(built.values()), os.path.abspath("assets/build/ring/avenue.glb"))
