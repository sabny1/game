"""The kampung behind the gates of Kayutangan: ten old houses and their neighbours.

  node scripts/ring-plan.mjs && blender -b --factory-startup -P scripts/blender/kampung.py [-- preview jengki ndut]

Plots come from src/game/kampung-plan.json. The ten old houses follow the photographs on
kajoetanganheritagevillage.com, seen on 26 December 2026; what the photographs do not show,
and every name on a board, is ours. The other houses are drawn by chance from what such a
lane is made of: shutters, lattice, louvres, zinc, tiles, pots and laundry.
In a house's own measure x runs along the front from its left end, y up, z towards the lane.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from housekit import *  # noqa: E402, F403
from housekit import House  # noqa: E402

PLAN = json.load(open("src/game/kampung-plan.json", encoding="utf8"))
LOTS = {lot["name"]: lot for lot in PLAN["lots"]}
R = random.Random(1923)

CONCRETE, SOOT, IRON = paint("#8d8a82"), paint("#5c5952"), paint("#23262a", 0.5, 0.5)
JADE, SKY, TURQUOISE, MOSS = paint("#3f8f7a"), paint("#8fb0b8"), paint("#2f9c93"), paint("#2f6b4f")
CLAY = paint("#a4583a")
ZINC = ("#a3a6a3", "#8d8f8a", "#8a5b45")
TIMBER = ("#5a3a26", "#6d4a30", "#4a3324")


def lot(name, high, wall, roof=None, **more):
    """A house on its plot. The yard lies between its front and the lane."""
    plot = LOTS[name]
    a, b, c, d = [(p["x"], p["z"]) for p in plot["points"]]
    deep = math.dist(a, d)
    t = plot["yard"] / deep
    HOUSES[name] = [(a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t), (b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t), c, d]
    h = House(name, wall, high, roof=None, **more)
    h.yard, h.deep = plot["yard"], deep - plot["yard"]
    DONE.append(h)
    return h


# ---- Roofs, with an underside, an edge and tiles that end somewhere ----


def slope(h, corners, material=RUST, under=WOOD, thick=0.1, tiles=True):
    """One side of a roof: eave from left to right, then up to the ridge."""
    a, b, c, d = corners
    lift = lambda p: (p[0], p[1] + thick, p[2])
    h.part.quad([lift(p) for p in corners], material)
    h.part.quad(corners[::-1], under)
    for p, q in ((a, b), (b, c), (c, d), (d, a)):
        h.part.quad([p, q, lift(q), lift(p)], under if (p, q) != (a, b) else material)
    if tiles:
        long = math.dist(a, b)
        n = max(2, round(long / 0.24))
        out = (a[2] > d[2]) - (a[2] < d[2])
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            p, q = [tuple(a[i] + (b[i] - a[i]) * t for i in range(3)) for t in (t0 + 0.1 / n, t1 - 0.1 / n)]
            m = tuple((p[i] + q[i]) / 2 for i in range(3))
            push = lambda v, y, z=0.02: (v[0] + (0.02 if a[0] == b[0] else 0) * (1 if b[2] < a[2] else -1), v[1] + thick + y, v[2] + z * out)
            h.part.quad([push(p, -0.05), push(q, -0.05), push(q, 0.0), push(m, 0.045), push(p, 0.0)], material)


def ridge(h, p, q, material=RUST, r=0.09):
    """Curved caps, one over the next."""
    long = math.dist(p, q)
    n = max(1, round(long / 0.42))
    for k in range(n):
        a, b = [tuple(p[i] + (q[i] - p[i]) * t for i in range(3)) for t in (k / n, (k + 1.12) / n if k < n - 1 else 1)]
        worn.pipe(h.part, [(a[0], a[1] + 0.02, a[2]), (b[0], b[1], b[2])], r, material, 6)


def roof_side(h, eave, rise, front=0.6, back=0.3, over=0.18, material=RUST, wall=None, middle=0.5):
    """The ridge runs along the lane."""
    w, d = h.long, h.deep
    m = -d * middle
    f, b = eave - rise * front / (d * middle), eave - rise * back / (d * (1 - middle))
    slope(h, [(-over, f, front), (w + over, f, front), (w + over, eave + rise, m), (-over, eave + rise, m)], material)
    slope(h, [(w + over, b, -d - back), (-over, b, -d - back), (-over, eave + rise, m), (w + over, eave + rise, m)], material, tiles=False)
    ridge(h, (-over, eave + rise + 0.1, m), (w + over, eave + rise + 0.1, m), material)
    for x, flip in ((0, 1), (w, -1)):
        h.part.quad([(x, eave, -d), (x, eave, 0), (x, eave + rise, m)][::flip], wall or paint("#a39d90"))


def roof_front(h, eave, rise, front=0.5, over=0.45, material=RUST, wall=None, trim=WOOD, peak=0.5, board=0.2):
    """A gable towards the lane."""
    w, d = h.long, h.deep
    x, top = w * peak, eave + rise
    low = [eave - rise * over / x, eave - rise * over / (w - x)]
    slope(h, [(-over, low[0], -d - 0.2), (-over, low[0], front), (x, top, front), (x, top, -d - 0.2)], material)
    slope(h, [(w + over, low[1], front), (w + over, low[1], -d - 0.2), (x, top, -d - 0.2), (x, top, front)], material)
    ridge(h, (x, top + 0.1, front), (x, top + 0.1, -d - 0.2), material)
    h.part.quad([(0, eave, 0), (w, eave, 0), (x, top, 0)], wall or h.wall)
    h.part.quad([(w, eave, -d), (0, eave, -d), (x, top, -d)], wall or h.wall)
    # Boards along both edges of the gable.
    for (ax, ay), (bx, by) in (((-over, low[0]), (x, top)), ((x, top), (w + over, low[1]))):
        h.part.quad([(ax, ay - board * 0.6, front + 0.03), (bx, by - board * 0.6, front + 0.03), (bx, by + 0.12, front + 0.03), (ax, ay + 0.12, front + 0.03)], trim)
        h.part.quad([(ax, ay + 0.12, front - 0.02), (bx, by + 0.12, front - 0.02), (bx, by - board * 0.6, front - 0.02), (ax, ay - board * 0.6, front - 0.02)], trim)


def roof_hip(h, eave, rise, front=0.6, over=0.4, material=RUST, keep=0.0):
    w, d = h.long, h.deep
    x0, x1, z1, z0 = -over, w + over, front, -d - 0.3
    y = eave - 0.1
    half = min((x1 - x0), (z1 - z0)) / 2 * (1 - keep)
    if x1 - x0 >= z1 - z0:
        p, q = (x0 + half, eave + rise, (z0 + z1) / 2), (x1 - half, eave + rise, (z0 + z1) / 2)
        slope(h, [(x0, y, z1), (x1, y, z1), q, p], material)
        slope(h, [(x1, y, z0), (x0, y, z0), p, q], material, tiles=False)
        slope(h, [(x1, y, z1), (x1, y, z0), q, q], material)
        slope(h, [(x0, y, z0), (x0, y, z1), p, p], material)
    else:
        p, q = ((x0 + x1) / 2, eave + rise, z1 - half), ((x0 + x1) / 2, eave + rise, z0 + half)
        slope(h, [(x0, y, z1), (x1, y, z1), p, p], material)
        slope(h, [(x1, y, z0), (x0, y, z0), q, q], material, tiles=False)
        slope(h, [(x1, y, z1), (x1, y, z0), q, p], material)
        slope(h, [(x0, y, z0), (x0, y, z1), p, q], material)
    up = lambda v: (v[0], v[1] + 0.1, v[2])
    ridge(h, up(p), up(q), material)
    for a, b in (((x0, y, z1), p), ((x1, y, z1), p if x1 - x0 < z1 - z0 else q)):
        ridge(h, up(a), up(b), material, 0.075)
    if math.dist(p, q) < 0.6:
        h.part.spin([(0.1, eave + rise + 0.1), (0.14, eave + rise + 0.24), (0.05, eave + rise + 0.34), (0.09, eave + rise + 0.44), (0, eave + rise + 0.6)], material, (p[0] + q[0]) / 2, (p[2] + q[2]) / 2, 8)
    h.box(0, eave - 0.2, -d, w, eave - 0.1, 0, SOFFIT, "t")


def roof_flat(h, high, out=0.0, colour=None, thick=0.18):
    w, d, c = h.long, h.deep, colour or CONCRETE
    h.box(0, high, -d, w, high + thick, out, c)
    h.high = high + 0.35 + thick


def zinc(h, x0, x1, y, out, drop, tone="#a3a6a3", back=0.0, posts=None, thick=0.03):
    """Corrugated sheet on battens, falling away from the wall."""
    pale, dark = paint(tone), paint(shade(tone, 0.8))
    n = max(4, round((x1 - x0) / 0.15))
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        m, up = (a + b) / 2, 0.035
        for p, q, colour, (e, f) in ((a, m, pale, (0, up)), (m, b, dark, (up, 0))):
            h.part.quad([(p, y - drop + e, out), (q, y - drop + f, out), (q, y + f, back), (p, y + e, back)], colour)
    h.part.quad([(x0, y - thick, back), (x1, y - thick, back), (x1, y - drop - thick, out), (x0, y - drop - thick, out)], paint(shade(tone, 0.62)))
    for t in (0.06, 0.52, 0.94):
        yy, z = y - drop * t - thick, back + (out - back) * t
        h.box(x0, yy - 0.06, z - 0.03, x1, yy, z + 0.03, WOOD, "t")
    if posts:
        for x in (x0 + 0.08, x1 - 0.08) if x1 - x0 < 5 else (x0 + 0.08, (x0 + x1) / 2, x1 - 0.08):
            h.box(x - 0.04, 0, out - 0.12, x + 0.04, y - drop * 0.95 - 0.08, out - 0.04, posts, "td")


# ---- Openings. Each fills a hole that `front` has cut ----


def front(h, high, holes, wall=None, y=0.0, x0=0.0, x1=None, depth=0.16):
    """A storey of wall with a list of (x0, y0, x1, y1, fill)."""
    x1 = h.long if x1 is None else x1
    h.part.wall(x0, y, x1, y + high, 0, [o[:4] for o in holes], wall or h.wall, depth)
    for a, c, b, d, fill in holes:
        h.taken.append((a, c, b, d))
        if fill:
            fill(h, a, c, b, d, -depth)
    h.y = max(h.y, y + high)


def frame(h, a, c, b, d, z, colour, wide=0.07, sill=True, out=0.05):
    for x0, y0, x1, y1 in ((a, c, a + wide, d), (b - wide, c, b, d), (a, d - wide, b, d), *(((a, c, b, c + wide),) if sill else ())):
        h.box(x0, y0, z, x1, y1, z + out + 0.1, colour, "b")


def pane(h, a, c, b, d, z):
    h.part.quad([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], "glass")


def leaf(h, a, c, b, d, z, colour, panels=3, glass=0.0, louvre=False):
    """One wing of a door or a shutter, with sunk panels."""
    dark = paint(shade(colour, 0.74))
    solid = paint(colour)
    h.box(a, c, z, b, d, z + 0.035, solid, "b")
    edge = min(0.09, (b - a) * 0.16)
    top = d - (d - c) * glass
    if glass:
        h.part.quad([(a + edge, top, z + 0.037), (b - edge, top, z + 0.037), (b - edge, d - edge, z + 0.037), (a + edge, d - edge, z + 0.037)], "glass")
    if louvre:
        n = max(4, int((top - c - 2 * edge) / 0.075))
        for k in range(n):
            y = c + edge + (top - c - 2 * edge) * k / n
            h.part.quad([(a + edge, y, z + 0.055), (b - edge, y, z + 0.055), (b - edge, y + 0.05, z + 0.036), (a + edge, y + 0.05, z + 0.036)], dark)
        return
    for k in range(panels):
        y0, y1 = c + edge + (top - c - edge) * k / panels, c + (top - c - edge) * (k + 1) / panels
        h.part.quad([(a + edge, y0, z + 0.037), (b - edge, y0, z + 0.037), (b - edge, y1, z + 0.037), (a + edge, y1, z + 0.037)], dark)
        h.box(a + edge + 0.03, y0 + 0.03, z + 0.037, b - edge - 0.03, y1 - 0.03, z + 0.046, solid, "b")


def door(colour, leaves=2, trim=None, over=0.0, glass=0.0, panels=3, ajar=False, louvre=False, vine=False):
    def fill(h, a, c, b, d, z):
        t = paint(trim) if trim else paint(shade(colour, 0.85))
        frame(h, a, c, b, d, z, t, sill=False)
        a, b, top = a + 0.07, b - 0.07, d - 0.07
        if over:
            h.box(a, d - over - 0.04, z, b, d - over + 0.02, z + 0.12, t, "b")
            pane(h, a, d - over, b, top, z + 0.02)
            if vine:
                # Forged tendrils in the fanlight.
                for k in range(5):
                    m = a + (b - a) * (k + 0.5) / 5
                    y, r = d - over / 2, over * 0.3
                    ring = [(m + r * math.cos(v * math.pi / 5), y + r * math.sin(v * math.pi / 5), z + 0.06) for v in range(9)]
                    worn.pipe(h.part, ring, 0.011, MOSS, 4)
                h.box(a, d - over / 2 - 0.01, z + 0.05, b, d - over / 2 + 0.01, z + 0.07, MOSS, "b")
            else:
                h.box((a + b) / 2 - 0.02, d - over, z, (a + b) / 2 + 0.02, top, z + 0.08, t, "b")
            top = d - over - 0.04
        if ajar:
            h.part.quad([(a, c, z - 0.6), (b, c, z - 0.6), (b, top, z - 0.6), (a, top, z - 0.6)], room("#4a3d30"))
            for x, flip in ((a, 1), (b, -1)):
                h.part.quad([(x, c, z), (x, c, z - 0.6), (x, top, z - 0.6), (x, top, z)][::flip], room("#5a4b3b"))
            h.part.quad([(a, c, z), (b, c, z), (b, c, z - 0.6), (a, c, z - 0.6)], room("#7a6a55"))
            h.part.quad([(a, top, z - 0.6), (b, top, z - 0.6), (b, top, z), (a, top, z)], room("#5a4b3b"))
            # Wings swung out towards the lane.
            half = (b - a) / 2
            for x, s in ((a, -1), (b, 1)):
                p, q = (x, z + 0.1), (x + s * half * 0.35, z + 0.1 + half * 0.93)
                for (m, n), way in (((p, q), 1), ((q, p), -1)):
                    h.part.quad([(m[0], c + 0.02, m[1]), (n[0], c + 0.02, n[1]), (n[0], top, n[1]), (m[0], top, m[1])], paint(shade(colour, 1 if way == 1 else 0.82)))
        else:
            h.part.quad([(a, c, z + 0.01), (b, c, z + 0.01), (b, top, z + 0.01), (a, top, z + 0.01)], paint(shade(colour, 0.3)))
            wide = (b - a) / leaves
            for k in range(leaves):
                leaf(h, a + wide * k + 0.008, c + 0.01, a + wide * (k + 1) - 0.008, top, z + 0.03, colour, panels, glass, louvre)
            x = a + wide * (leaves // 2) - 0.09 if leaves > 1 else b - 0.12
            h.box(x - 0.012, c + 0.98, z + 0.06, x + 0.012, c + 1.1, z + 0.11, paint("#b09a5a", 0.4, 0.6), "b")
    return fill


def lattice(h, a, c, b, d, z, colour, step=0.17):
    """Flat bars crossing into diamonds."""
    wide, high = b - a, d - c
    for way in (1, -1):
        n = int((wide + high) / step)
        for k in range(1, n + 1):
            s = k * step
            p, q = (max(0, s - high), min(s, high)), (min(s, wide), max(0, s - wide))
            if way < 0:
                p, q = (wide - p[0], p[1]), (wide - q[0], q[1])
            dx, dy = q[0] - p[0], q[1] - p[1]
            m = math.hypot(dx, dy) or 1
            ox, oy = -dy / m * 0.009, dx / m * 0.009
            h.part.quad([(a + p[0] - ox, c + p[1] - oy, z), (a + q[0] - ox, c + q[1] - oy, z), (a + q[0] + ox, c + q[1] + oy, z), (a + p[0] + ox, c + p[1] + oy, z)], colour)


def window(trim="#e6e2d6", wings=2, bars=None, shutters=None, glass=True, louvre=False, sill=True, wide=0.6):
    """`bars`: lattice, rods or None. `shutters`: the colour of wings that stand open beside it."""
    def fill(h, a, c, b, d, z):
        t = paint(trim)
        frame(h, a, c, b, d, z, t)
        if louvre:
            pane(h, a, c, b, d, z - 0.02)
            n = int((d - c - 0.14) / 0.1)
            for k in range(n):
                y = c + 0.07 + (d - c - 0.14) * k / n
                h.part.quad([(a + 0.07, y, z + 0.07), (b - 0.07, y, z + 0.07), (b - 0.07, y + 0.09, z + 0.01), (a + 0.07, y + 0.09, z + 0.01)], paint(shade(trim, 0.92)))
        else:
            pane(h, a, c, b, d, z)
            for k in range(1, wings):
                x = a + (b - a) * k / wings
                h.box(x - 0.035, c, z, x + 0.035, d, z + 0.1, t, "b")
            h.box(a, c + (d - c) * 0.72, z, b, c + (d - c) * 0.72 + 0.03, z + 0.07, t, "b")
        if bars == "lattice":
            lattice(h, a + 0.07, c + 0.07, b - 0.07, d - 0.07, z + 0.12, paint("#e8e6de"))
        elif bars == "dark":
            lattice(h, a + 0.07, c + 0.07, b - 0.07, d - 0.07, z + 0.12, IRON)
        elif bars == "rods":
            for k in range(1, max(3, int((b - a) / 0.12))):
                x = a + (b - a) * k / max(3, int((b - a) / 0.12))
                h.box(x - 0.007, c + 0.05, z + 0.11, x + 0.007, d - 0.05, z + 0.125, IRON, "btd")
        if sill:
            h.box(a - 0.06, c - 0.07, 0, b + 0.06, c, 0.09, h.wall, "b")
        if shutters:
            half = (b - a) * wide * 0.5 + 0.1
            for x0, x1 in ((a - half, a), (b, b + half)):
                leaf(h, x0, c, x1, d, 0.012, shutters, 2, 0, True)
                h.taken.append((x0, c, x1, d))
    return fill


def vents(h, x, y, n=3, size=0.2, colour=None, shape="flower"):
    """Cast blocks that let the warm air out."""
    for k in range(n):
        a = x + k * (size + 0.03)
        h.box(a, y, 0, a + size, y + size, 0.02, colour or OFF, "b")
        m, v, r = a + size / 2, y + size / 2, size * 0.2
        if shape == "flower":
            for dx, dy in ((-r, -r), (r, -r), (-r, r), (r, r)):
                h.part.quad([(m + dx + r * 0.72 * math.cos(t * math.pi / 3), v + dy + r * 0.72 * math.sin(t * math.pi / 3), 0.022) for t in range(6)], BLACK)
        else:
            for j in range(3):
                h.part.quad([(a + 0.025, y + 0.03 + j * size / 3, 0.022), (a + size - 0.025, y + 0.03 + j * size / 3, 0.022), (a + size - 0.025, y + 0.03 + (j + 0.55) * size / 3, 0.022), (a + 0.025, y + 0.03 + (j + 0.55) * size / 3, 0.022)], BLACK)
    h.taken.append((x, y, x + n * (size + 0.03), y + size))


# ---- Around the front ----


def rubble(h, x0, x1, y0, y1, z=0.05, dark=("#26282a", "#2f3133", "#1f2123", "#383a3b"), joint="#4a4a48", cell=0.3):
    """Rough stones with joints between them."""
    h.box(x0, y0, 0, x1, y1, z, paint(joint), "b")
    r = random.Random(int(x0 * 100) + 7)
    nx, ny = max(1, round((x1 - x0) / cell)), max(1, round((y1 - y0) / (cell * 0.75)))
    grid = [[(x0 + (x1 - x0) * (i + (r.uniform(-0.28, 0.28) if 0 < i < nx else 0)) / nx, y0 + (y1 - y0) * (j + (r.uniform(-0.28, 0.28) if 0 < j < ny else 0)) / ny) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            c = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            m = (sum(p[0] for p in c) / 4, sum(p[1] for p in c) / 4)
            c = [(m[0] + (p[0] - m[0]) * 0.88, m[1] + (p[1] - m[1]) * 0.88) for p in c]
            out = z + r.uniform(0.02, 0.05)
            tone = paint(r.choice(dark))
            h.part.quad([(x, y, out) for x, y in c], tone)
            for p, q in zip(c, c[1:] + c[:1]):
                h.part.quad([(p[0], p[1], z), (q[0], q[1], z), (q[0], q[1], out), (p[0], p[1], out)], tone)


def pot(h, x, y, z, r=0.16, colour=None, thing="tuft", size=0.7, high=None):
    high = high or r * 1.7
    c = colour or R.choice([CLAY, CLAY, paint("#d8d5ca"), paint("#2a2b2d"), paint("#8fb0a0"), paint("#c9b458")])
    h.part.spin([(r * 0.68, y), (r * 0.96, y + high * 0.86), (r * 1.1, y + high * 0.87), (r * 1.1, y + high), (r * 0.94, y + high), (r * 0.9, y + high * 0.9), (0, y + high * 0.9)], c, x, z, 10)
    if thing:
        h.plant(thing, x, y + high * 0.88, z, size, plants.MIXED if thing != "tuft" else plants.GREEN)


def railing(h, x0, x1, y0, y1, z, colour, step=0.13, bars=0.009, tops=(0.0, 0.16)):
    for t in tops:
        h.box(x0, y1 - t - 0.035, z - 0.017, x1, y1 - t, z + 0.017, colour)
    h.box(x0, y0 + 0.06, z - 0.014, x1, y0 + 0.09, z + 0.014, colour)
    n = max(1, round((x1 - x0) / step))
    for k in range(n + 1):
        x = x0 + (x1 - x0) * k / n
        b = 0.02 if k in (0, n) else bars
        h.box(x - b, y0, z - b, x + b, y1, z + b, colour, "td" if b < 0.02 else "")


def low_wall(h, z, high, colour, cap=None, gaps=(), x0=0.0, x1=None, thick=0.14):
    """Along the lane, with gaps to walk through."""
    x1 = h.long if x1 is None else x1
    at = x0
    for a, b in [*sorted(gaps), (x1, x1)]:
        if a - at > 0.05:
            h.box(at, 0, z - thick, a, high, z, colour, "d")
            h.box(at - 0.02, high, z - thick - 0.03, a + 0.02, high + 0.06, z + 0.03, cap or colour)
        at = b


def side_walls(h, high, colour, zs=None):
    """What closes a yard off from the neighbours."""
    for x in (0, h.long - 0.12):
        h.box(x, 0, 0, x + 0.12, high, zs or h.yard, colour, "db")


def floor(h, colour, y=0.12, x0=0.0, x1=None, z=None):
    h.box(x0, 0, 0, h.long if x1 is None else x1, y, h.yard if z is None else z, colour, "db")


def scallops(h, x0, x1, y, z, colour, size=0.2, drop=0.3):
    """A board cut into tongues."""
    n = max(1, round((x1 - x0) / size))
    h.box(x0, y - drop * 0.35, z - 0.015, x1, y, z + 0.015, colour)
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n + 0.008, x0 + (x1 - x0) * (k + 1) / n - 0.008
        m = (a + b) / 2
        shape = [(a, y - drop * 0.35), (a, y - drop * 0.78), (m, y - drop), (b, y - drop * 0.78), (b, y - drop * 0.35)]
        h.part.quad([(x, v, z) for x, v in shape], colour)
        h.part.quad([(x, v, z - 0.004) for x, v in shape[::-1]], colour)


def awning(h, x0, x1, y, out, drop, tones=("#b8332f", "#ece7da"), hang=0.22):
    n = max(3, round((x1 - x0) / 0.2))
    for k in range(n):
        a, b, c = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n, paint(tones[k % 2])
        h.part.quad([(a, y - drop, out), (b, y - drop, out), (b, y, 0), (a, y, 0)], c)
        h.part.quad([(a, y, 0), (b, y, 0), (b, y - drop, out), (a, y - drop, out)], paint(shade(tones[k % 2], 0.75)))
        m = (a + b) / 2
        h.part.quad([(a, y - drop - hang * 0.7, out), (m, y - drop - hang, out), (b, y - drop - hang * 0.7, out), (b, y - drop, out), (a, y - drop, out)], c)
        h.part.quad([(a, y - drop, out - 0.004), (b, y - drop, out - 0.004), (b, y - drop - hang * 0.7, out - 0.004), (m, y - drop - hang, out - 0.004), (a, y - drop - hang * 0.7, out - 0.004)], c)
    h.taken.append((x0, y - drop - hang, x1, y))


def bench(h, x, z, wide=1.3, colour=None, back=True):
    c = colour or paint("#6d4a30")
    for k in range(3):
        h.box(x, 0.42, z - 0.36 + k * 0.13, x + wide, 0.455, z - 0.26 + k * 0.13, c)
    for lx in (x + 0.1, x + wide - 0.16):
        h.box(lx, 0, z - 0.36, lx + 0.06, 0.42, z - 0.3, IRON, "td")
        h.box(lx, 0, z - 0.06, lx + 0.06, 0.42, z, IRON, "td")
    if back:
        for k in range(2):
            h.box(x, 0.58 + k * 0.17, z - 0.43, x + wide, 0.69 + k * 0.17, z - 0.4, c)


def chair(h, x, z, way, colour):
    """A folding garden chair."""
    for k in range(4):
        h.box(x - 0.2, 0.43, z - 0.18 + k * 0.1, x + 0.2, 0.45, z - 0.11 + k * 0.1, colour)
        h.box(x + way * 0.22 - 0.012, 0.5 + k * 0.11, z - 0.2, x + way * 0.22 + 0.012, 0.57 + k * 0.11, z + 0.2, colour)
    for a, b in ((-0.19, -0.18), (0.19, -0.18), (-0.19, 0.18), (0.19, 0.18)):
        worn.pipe(h.part, [(x + a, 0, z + b), (x - a * 0.5, 0.44, z + b)], 0.012, colour, 4)
        worn.pipe(h.part, [(x + way * 0.2, 0.42, z + b), (x + way * 0.23, 0.95, z + b)], 0.012, colour, 4)


def table(h, x, z, r=0.34, high=0.7, colour=None):
    c = colour or WHITE
    h.part.spin([(0, high), (r, high), (r, high - 0.03), (0, high - 0.03)][::-1], c, x, z, 14)
    h.part.spin([(0.025, 0.02), (0.025, high)], c, x, z, 6)
    for k in range(3):
        t = k * 2.094
        worn.pipe(h.part, [(x, 0.18, z), (x + 0.26 * math.sin(t), 0.0, z + 0.26 * math.cos(t))], 0.014, c, 4)


def cage(h, x, y, z, r=0.17):
    """A bird cage under the eaves."""
    c = paint("#a8814f")
    for k in range(10):
        t = k * math.pi / 5
        worn.pipe(h.part, [(x + r * math.sin(t), y, z + r * math.cos(t)), (x + r * math.sin(t), y + 0.28, z + r * math.cos(t)), (x + r * 0.55 * math.sin(t), y + 0.4, z + r * 0.55 * math.cos(t)), (x, y + 0.45, z)], 0.005, c, 3)
    h.part.spin([(0, y), (r + 0.01, y), (r + 0.01, y + 0.035), (0, y + 0.035)], c, x, z, 10)
    worn.pipe(h.part, [(x, y + 0.45, z), (x, y + 0.75, z)], 0.005, BLACK, 3)


def laundry(h, x0, x1, y, z):
    worn.pipe(h.part, [(x0, y, z), ((x0 + x1) / 2, y - 0.05, z), (x1, y, z)], 0.005, BLACK, 3)
    x = x0 + 0.1
    while x < x1 - 0.4:
        wide, long = R.uniform(0.28, 0.5), R.uniform(0.4, 0.85)
        c = paint(R.choice(("#d8d4c8", "#7a8fa8", "#a8584a", "#3d4656", "#c9b06a", "#6f8f76", "#8a5f7a")))
        bow = R.uniform(-0.04, 0.05)
        for flip in (1, -1):
            h.part.quad([(x, y - long, z + bow), (x + wide, y - long, z + bow * 0.4), (x + wide, y - 0.03, z), (x, y - 0.03, z)][::flip], c)
        x += wide + R.uniform(0.04, 0.2)


def lamp(h, x, y, z=0.0, out=0.28):
    """An old lantern on a bracket."""
    worn.pipe(h.part, [(x, y, z), (x, y + 0.12, z + out * 0.6), (x, y + 0.08, z + out)], 0.012, BLACK, 5)
    h.part.spin([(0.0, y - 0.22), (0.07, y - 0.22), (0.1, y - 0.02)], "bulb", x, z + out, 6)
    h.part.spin([(0.12, y - 0.03), (0.02, y + 0.08)], BLACK, x, z + out, 6)


def tidy(h, r):
    """The number, the meter and what stands beside the door."""
    free = lambda x, y, w, t: worn.free(h, x, y, x + w, y + t, 0.05)
    for k in range(12):
        x = r.uniform(0.2, h.long - 0.5)
        if free(x, 1.7, 0.24, 0.36):
            h.box(x, 1.7, 0, x + 0.22, 2.04, 0.12, paint("#d9d8d0"), "b").box(x + 0.04, 1.86, 0.12, x + 0.18, 2.0, 0.125, BLACK, "b")
            worn.pipe(h.part, [(x + 0.11, 2.04, 0.03), (x + 0.11, h.y, 0.03)], 0.012, BLACK, 4)
            break
    for k in range(8):
        x = r.uniform(0.15, h.long - 0.4)
        if free(x, 2.0, 0.2, 0.12):
            h.box(x, 2.0, 0, x + 0.2, 2.12, 0.012, paint("#2b5c9e"), "b").box(x + 0.05, 2.035, 0.012, x + 0.15, 2.085, 0.014, WHITE, "b")
            break


# ---- The ten old houses ----


def penghulu():
    """A wide low gable, a green shutter as large as a shop, a red striped awning."""
    GREEN = "#8fae6a"
    h = lot("penghulu", 3.0, paint("#e6dfc9"))
    w = h.long
    front(h, 3.0, [
        (1.15, 1.0, 1.95, 2.45, window("#b9b08c", 2, "rods", GREEN, wide=0.9)),
        (2.95, 0.12, 3.85, 2.75, door(GREEN, 2, "#7f8f5a", 0.5)),
        (4.35, 0.75, 6.25, 2.05, door(GREEN, 6, "#7f8f5a", panels=1)),
        (6.95, 0.12, 7.85, 2.3, door("#a9b56a", 1, "#8f8a52")),
    ])
    h.blank(3.0, paint("#d9bb62"), 6.55, 6.95, 0).blank(3.0, paint("#d9bb62"), 7.85, None, 0)
    rubble(h, 4.05, 6.5, 0, 0.72)
    roof_front(h, 3.0, 2.15, 0.7, 0.4, wall=paint("#ddd6c2"), trim=paint("#8b98a0"), peak=0.46, board=0.3)
    for x in (2.9, 3.9, 4.9):
        h.box(x - 0.16, 3.7, 0, x + 0.16, 3.78, 0.02, BLACK, "b")
    # A flat lid of concrete over the right-hand door.
    h.box(6.5, 2.72, 0, w, 2.86, 0.85, paint("#d6c58c"), "b")
    awning(h, 4.1, 6.5, 2.72, 0.75, 0.32)
    h.box(4.2, 2.72, 0.05, 6.4, 3.3, 0.1, paint("#5e1f27")).picture("sign-tengah", 4.25, 2.76, 6.35, 3.26, 0.1)
    floor(h, paint("#7f8486"), 0.1)
    railing(h, 6.5, w - 0.05, 0.1, 1.05, h.yard - 0.1, IRON)
    railing(h, 0.05, 2.7, 0.1, 1.0, h.yard - 0.1, IRON)
    h.hedge(0.1, 2.6, 0.1, h.yard - 0.35, 0.95)
    for y in (0.95, 1.35, 1.8, 2.2, 2.6):
        for x in (0.25, 0.55):
            h.plant("tuft", x + 0.1 * math.sin(y * 9), y, 0.12, 0.8)
    bench(h, 0.6, h.yard - 0.02, 1.4, paint("#2f6f86"), False)
    chair(h, 4.5, 0.95, -1, WHITE), chair(h, 5.8, 0.95, 1, WHITE), table(h, 5.15, 0.95)
    lamp(h, 4.15, 2.3)


def jengki():
    """1960s: a steep gable with its peak off centre, louvres, and pipes for a fence."""
    TRIM = paint("#3f9a86")
    h = lot("jengki", 3.0, paint("#dcd6c2"))
    w = h.long
    front(h, 3.0, [
        (0.5, 0.95, 3.3, 2.3, window("#3f8f7a", 4, "rods")),
        (3.75, 0.12, 5.25, 2.5, door("#e6e2d4", 2, "#3f8f7a", glass=0.6, ajar=True)),
        (5.7, 0.95, 8.0, 2.3, window("#3f8f7a", 3, "rods")),
    ])
    roof_front(h, 3.0, 3.3, 1.5, 0.5, wall=paint("#e9e5d6"), trim=TRIM, peak=0.44, board=0.34)
    # Tall louvres between two dark fins, and boards on the right-hand side.
    top = lambda x: 3.0 + 3.3 * (x / (w * 0.44) if x < w * 0.44 else (w - x) / (w * 0.56))
    for a, b in ((2.75, 3.72), (3.85, 5.2), (5.3, 6.4)):
        n = 22
        y1 = min(top(a), top(b)) - 0.25
        for k in range(n):
            y = 3.35 + (y1 - 3.35) * k / n
            h.part.quad([(a, y, 0.1), (b, y, 0.1), (b, y + (y1 - 3.35) / n * 0.9, 0.03), (a, y + (y1 - 3.35) / n * 0.9, 0.03)], paint("#4b4b48") if k % 2 else paint("#5a5a56"))
    for x in (2.6, 3.76, 5.22, 6.45):
        h.box(x, 3.05, 0, x + 0.09, top(x + 0.05) - 0.1, 0.24, BLACK, "b")
    h.box(-0.1, 2.72, 0, w + 0.1, 2.9, 1.35, paint("#d7d1be"), "b")
    for x in (0.4, 2.0, 3.5, 5.6, 7.2):
        h.plant("tuft", x, 2.86, 1.2, 1.0)
    for x in (3.55, 5.45):
        h.box(x - 0.07, 0.1, 1.15, x + 0.07, 2.72, 1.29, paint("#cfc9b6"), "td")
    floor(h, paint("#7b6a58"), 0.1)
    # Brown bricks below, turquoise pipes above, a gate that stands open.
    z = h.yard - 0.05
    for a, b in ((0.05, 3.5), (4.9, w - 0.05)):
        h.box(a, 0, z - 0.14, b, 0.55, z, paint("#6f4a37"), "d").box(a, 0.55, z - 0.17, b, 0.6, z + 0.03, SOOT)
        railing(h, a, b, 0.6, 1.5, z - 0.07, TRIM, 0.16, 0.012, (0.0, 0.42))
        x = a + 0.35
        while x < b - 0.2:
            h.plant(R.choice(("croton", "bush", "tuft")), x, 0.1, z - 0.6, R.uniform(0.8, 1.3), plants.MIXED)
            x += R.uniform(0.5, 0.8)
    railing(h, 4.86, 4.9, 0.1, 1.5, z, TRIM)
    h.part.quad([(3.5, 0.15, z), (3.42, 0.15, z - 1.2), (3.42, 1.4, z - 1.2), (3.5, 1.4, z)], paint("#357f70"))
    h.part.quad([(3.42, 0.15, z - 1.2), (3.5, 0.15, z), (3.5, 1.4, z), (3.42, 1.4, z - 1.2)], paint("#357f70"))
    table(h, 6.6, 1.6), chair(h, 6.05, 1.6, -1, paint("#6d4a30")), chair(h, 7.15, 1.6, 1, paint("#6d4a30"))
    h.box(2.0, 2.95, 1.36, 3.2, 3.25, 1.4, paint("#5e2a1f")).picture("sign-jengki", 2.03, 2.97, 3.17, 3.23, 1.4)


def eighteen_seventy():
    """The oldest one: a tiled hip, a valance of white tongues, green and white blocks in the balustrade."""
    CREAM_WALL, GREEN = paint("#e8e0c8"), paint("#2f7a5a")
    h = lot("eighteen-seventy", 3.1, CREAM_WALL)
    w, y = h.long, h.yard
    BROWN = "#5a2f22"
    # The left bay is a later addition under a striped awning.
    front(h, 3.1, [
        (0.25, 0.95, 1.35, 1.95, None),
        (2.55, 0.95, 3.35, 2.45, window("#e6e2d6", 2, None, BROWN, wide=0.95)),
        (4.25, 0.28, 5.45, 2.75, door(BROWN, 2, "#e6e2d6", 0.42, ajar=True, vine=True)),
        (6.35, 0.95, 7.15, 2.45, window("#e6e2d6", 2, None, BROWN, wide=0.95)),
    ])
    h.part.quad([(0.25, 0.95, -0.4), (1.35, 0.95, -0.4), (1.35, 1.95, -0.4), (0.25, 1.95, -0.4)], room("#3b4a40"))
    for k in range(4):
        h.box(0.3 + k * 0.26, 1.0, -0.36, 0.48 + k * 0.26, 1.22 + 0.06 * (k % 2), -0.2, room(("#a0522d", "#c9b458", "#6d7a66", "#8f4a38")[k]))
    h.box(0, 0, 0, 1.7, 0.9, 0.05, GREEN, "b").box(1.85, 0, 0, w, 0.32, 0.04, paint("#1f2123"), "b")
    roof_hip(h, 3.15, 1.9, 0.35, 0.3)
    # The porch: thin columns, a flat lid and the valance along the whole width.
    lid = 2.62
    h.box(1.75, lid, 0, w + 0.05, lid + 0.08, y - 0.02, paint("#8a8f88"))
    scallops(h, 1.75, w + 0.05, lid + 0.12, y, WHITE, 0.17, 0.36)
    for x in (1.95, 3.7, 5.95, w - 0.12):
        h.part.spin([(0.055, 0.9), (0.045, 1.1), (0.045, lid)], WHITE, x, y - 0.14, 10)
    floor(h, paint("#c9a45a"), 0.28, 1.8, w)
    floor(h, paint("#4f8a78"), 0.08, 0, 1.8)
    awning(h, 0.0, 1.72, 2.75, y - 0.1, 0.4, ("#2f7a5a", "#ece7da"))
    # Balustrade: green piers with a cream block between, each with a pierced middle.
    for a, b in ((1.85, 3.85), (5.75, w)):
        n = round((b - a) / 0.98)
        step = (b - a) / n
        for k in range(n + 1):
            x = a + k * step
            h.box(max(a, x - 0.13), 0, y - 0.24, min(b, x + 0.13), 1.02, y, GREEN, "d").box(max(a, x - 0.16), 1.02, y - 0.27, min(b, x + 0.16), 1.1, y + 0.03, GREEN)
        for k in range(n):
            x0, x1 = a + k * step + 0.13, a + (k + 1) * step - 0.13
            h.box(x0, 0.0, y - 0.2, x1, 0.28, y - 0.04, GREEN, "d").box(x0, 0.28, y - 0.2, x1, 0.84, y - 0.04, CREAM_WALL).box(x0, 0.84, y - 0.22, x1, 0.94, y - 0.02, GREEN)
            m = (x0 + x1) / 2
            h.box(m - 0.17, 0.43, y - 0.04, m + 0.17, 0.69, y - 0.03, GREEN, "b")
            for i in range(3):
                h.part.quad([(m + (i - 1) * 0.1 + 0.035 * math.cos(t), 0.56 + 0.08 * math.sin(t), y - 0.027) for t in [v * math.pi / 3 for v in range(6)]], BLACK)
    for k in range(2):
        h.box(3.9, 0, y - 0.35 + k * 0.0, 5.7, 0.14 * (2 - k), y - 0.02 + (k - 1) * 0.3, paint("#cbbf9d"), "db")
    h.box(3.95, 0.281, 0.2, 5.65, 0.285, y - 0.4, paint("#a8482f"), "d")
    chair(h, 2.5, 0.6, -1, paint("#5a3a26")), table(h, 3.2, 0.6, 0.28, 0.75, paint("#5a3a26"))
    lamp(h, 5.9, 2.35)
    h.box(5.72, 1.5, 0.0, 6.0, 1.9, 0.03, paint("#3b5a48"), "b")


def rindu():
    """Turquoise and white wings behind a plain white wall, a deep tiled roof."""
    T = "#2f9c93"
    h = lot("rindu", 2.9, paint("#d9dad4"))
    w, y = h.long, h.yard
    front(h, 2.9, [
        (0.6, 0.85, 1.4, 2.25, window(T, 1, "dark")), (1.5, 0.85, 2.3, 2.25, window("#e9e7df", 1, "dark")),
        (2.55, 0.12, 4.0, 2.35, door("#e6e6df", 2, T, glass=0.55)),
        (4.15, 0.85, 5.0, 2.25, window(T, 1, "dark")), (5.1, 0.85, 5.9, 2.25, window("#e9e7df", 1, "lattice")),
        (6.1, 0.85, 7.3, 2.25, door(T, 2, "#e9e7df", panels=2)), (7.5, 0.85, 8.4, 2.25, window(T, 2, "lattice")),
    ])
    h.box(0, 0, 0, 2.5, 0.6, 0.03, paint("#4f8f86"), "b").box(4.05, 0, 0, w, 0.6, 0.03, paint("#4f8f86"), "b")
    roof_side(h, 2.95, 1.9, 1.3, 0.3, 0.25, wall=paint("#c9c9c2"), middle=0.55)
    h.box(-0.2, 2.42, 1.26, w + 0.2, 2.6, 1.34, paint(T))
    for x in (0.12, w - 0.12):
        h.box(x - 0.05, 0.1, 1.1, x + 0.05, 2.45, 1.2, paint("#6d4a30"), "td")
    floor(h, paint("#8f918d"), 0.1)
    low_wall(h, y, 0.95, paint("#e3e2dc"), None, [(3.0, 4.2)])
    for k, x in enumerate((0.35, 0.7, 1.05, 1.4, 1.8)):
        pot(h, x, 0.1, y - 0.5, 0.13, None, ("tuft", "croton")[k % 2], 0.6)
    for y0 in (1.35, 1.75, 2.1):
        for x in (0.2, 0.42):
            pot(h, x, y0, 0.12, 0.08, CLAY, "tuft", 0.5)
    lamp(h, 6.0, 2.3)


def aisyah():
    """A low veranda with bird cages, and a barn of zinc above it."""
    WALL = paint("#d9cda6")
    h = lot("aisyah", 2.9, WALL)
    w, y = h.long, h.yard
    BROWN = "#7a4a2a"
    front(h, 2.9, [
        (0.6, 0.9, 2.3, 2.1, window(BROWN, 3, None)), (3.0, 0.1, 4.0, 2.4, door(BROWN, 2, "#5a3622", 0.35)),
        (4.8, 0.9, 5.7, 2.2, window(BROWN, 2, "rods")), (6.5, 0.1, 7.4, 2.4, door("#8f5a30", 1, "#5a3622", 0.35)),
        (7.7, 0.9, 9.0, 2.1, window(BROWN, 2, None)),
    ])
    for x in (0.8, 3.1, 4.9, 6.6, 8.0):
        vents(h, x, 2.42, 3, 0.18, CREAM)
    zinc(h, -0.1, w + 0.1, 2.95, y + 0.05, 0.42, "#8d8f8a", posts=paint("#7a5638"))
    # Two roofs: tiles on the left, and the tall barn end on the right.
    keep = h.long
    h.long = 4.1
    roof_side(h, 2.95, 1.5, 0.0, 0.3, 0.05)
    h.long = keep
    x0, x1, d = 4.1, w, h.deep
    m, e, top = (x0 + x1) / 2, 4.3, 6.3
    h.box(x0, 2.9, -d, x1, e, 0, paint("#e6e2d4"), "td")
    for k in range(3):
        a = x0 + 0.95 + k * 1.15
        pane(h, a, 3.25, a + 1.05, 4.1, 0.012)
        for v in (a, a + 0.5, a + 1.0):
            h.box(v, 3.2, 0, v + 0.05, 4.15, 0.05, paint("#5f6a6c"), "b")
    # Boards of old zinc in the gable.
    n = 14
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        up = lambda x: e + (top - e) * (1 - abs(x - m) / (m - x0))
        h.part.quad([(a, e, 0.03), (b, e, 0.03), (b, up(b), 0.03), (a, up(a), 0.03)], paint("#b9b6ab") if k % 2 else paint("#a8a498"))
    for a, b in ((x0 - 0.35, m), (x1 + 0.35, m)):
        low = e - (top - e) * 0.35 / (m - x0)
        z0, z1 = 0.45, -d - 0.2
        q = [(a, low, z1), (a, low, z0), (b, top, z0), (b, top, z1)] if a < m else [(a, low, z0), (a, low, z1), (b, top, z1), (b, top, z0)]
        slope(h, q, paint("#8b8a84"), WOOD, 0.06, False)
        h.part.quad([(a, low - 0.14, z0 + 0.02), (b, top - 0.14, z0 + 0.02), (b, top + 0.08, z0 + 0.02), (a, low + 0.08, z0 + 0.02)][::1 if a < m else -1], WHITE)
    floor(h, paint("#9a8f7c"), 0.1)
    for a, b in ((0, 2.7), (4.3, 6.2), (7.7, w)):
        h.box(a, 0, y - 0.3, b, 0.62, y, paint("#4b4d4f"), "d").box(a - 0.02, 0.62, y - 0.33, b + 0.02, 0.68, y + 0.03, paint("#6a6c6c"))
        x = a + 0.25
        while x < b - 0.15:
            pot(h, x, 0.68, y - 0.15, R.uniform(0.09, 0.13), None, R.choice(("tuft", "croton", "tuft")), R.uniform(0.45, 0.75))
            x += R.uniform(0.32, 0.5)
    for x in (1.6, 4.4, 7.1):
        cage(h, x, 1.75, y - 0.45)


def ndut():
    """A sharp white gable with turquoise boards, a yard with cream umbrellas."""
    T = "#2f9c93"
    h = lot("ndut", 3.0, paint("#e9e8e2"))
    w, y = h.long, h.yard
    keep, h.long = w, 5.6
    front(h, 3.0, [
        (1.0, 0.95, 1.7, 2.3, window(T, 2, None, T, wide=0.75)), (2.35, 0.14, 3.25, 2.75, door(T, 2, T, 0.45, louvre=True)),
        (3.95, 0.95, 4.65, 2.3, window(T, 2, None, T, wide=0.75)),
    ])
    roof_front(h, 3.0, 2.5, 0.4, 0.35, trim=paint(T), board=0.24)
    vents(h, 2.35, 3.7, 4, 0.2, WHITE)
    h.long = keep
    h.box(1.5, 3.12, 0.02, 4.1, 3.42, 0.05, WHITE, "b").picture("sign-gendhis", 1.55, 3.14, 4.05, 3.4, 0.05)
    # The kitchen on the right looks into the yard over a counter.
    out = 1.6
    h.box(5.6, 0, -h.deep, w, 3.1, out, paint("#e6e5de"), "d")
    h.box(5.5, 3.1, -h.deep, w, 3.25, out + 0.45, WHITE)
    a, b = 6.1, w - 0.35
    h.part.quad([(a, 1.0, out + 0.012), (b, 1.0, out + 0.012), (b, 2.3, out + 0.012), (a, 2.3, out + 0.012)], room("#4a5a50"))
    for k in range(5):
        h.box(a + 0.1 + k * 0.42, 1.55, out + 0.013, a + 0.36 + k * 0.42, 1.8 + 0.05 * (k % 3), out + 0.05, room(("#c9b458", "#8f4a38", "#d8d2c0", "#6d7a66", "#b08a3e")[k]))
    h.box(a - 0.1, 0.92, out, b + 0.1, 1.0, out + 0.35, paint("#8a6238"))
    zinc(h, a - 0.3, b + 0.2, 2.75, out + 1.0, 0.35, "#a9aca9", out)
    # Tiles to the door, a white wall with a step in it, umbrellas over the tables.
    floor(h, paint("#8d8a80"), 0.06)
    for k in range(9):
        for j in range(3):
            h.box(2.2 + j * 0.42, 0.06, 0.05 + k * 0.4, 2.6 + j * 0.42, 0.075, 0.43 + k * 0.4, paint(("#c9a24a", "#b8923e", "#d1ae5c")[(k + j) % 3]), "d")
    low_wall(h, y, 0.92, WHITE, None, [(2.1, 3.5)], 0, 6.2)
    h.box(1.5, 0, y - 0.3, 2.1, 1.12, y, WHITE, "d").box(3.5, 0, y - 0.3, 4.1, 1.12, y, WHITE, "d")
    cream, under = paint("#e6dcc2"), paint("#c9bea2")
    for x, z in ((1.05, y - 1.35), (4.75, y - 1.35)):
        worn.pipe(h.part, [(x, 0.05, z), (x, 2.75, z)], 0.028, paint("#6d4a30"), 6)
        for k in range(8):
            t0, t1 = k * math.pi / 4 + 0.39, (k + 1) * math.pi / 4 + 0.39
            p, q = [(x + 1.25 * math.sin(t), 2.2, z + 1.25 * math.cos(t)) for t in (t0, t1)]
            h.part.quad([p, q, (x, 2.72, z)], cream), h.part.quad([q, p, (x, 2.7, z)], under)
            h.part.quad([(p[0], 2.06, p[2]), (q[0], 2.06, q[2]), q, p], cream), h.part.quad([q, (q[0], 2.06, q[2]), (p[0], 2.06, p[2]), p][::-1], under)
        table(h, x + 0.0, z + 0.45, 0.36, 0.72, paint("#8a6238"))
        for s in (-1, 1):
            chair(h, x + s * 0.62, z + 0.45, s, paint("#8a6238"))
    h.box(4.5, 0.02, y + 0.03, 5.15, 0.95, y + 0.07, paint("#8a6238")).box(4.55, 0.07, y + 0.07, 5.1, 0.9, y + 0.075, paint("#20302a"), "b")
    for x in (0.3, 0.8, 5.3):
        h.plant("bush", x, 0.06, y - 0.5, 1.3)


def jacoeb():
    """A little pyramid of tiles over a front of ochre timber, black stones below."""
    OCHRE = "#c08a2c"
    h = lot("jacoeb", 2.85, paint("#e3d9b8"))
    w, y = h.long, h.yard
    front(h, 2.85, [
        (1.35, 0.15, 2.65, 2.0, door(OCHRE, 2, "#a87522", glass=0.6, panels=1)),
        *((1.35 + k * 0.62, 2.1, 1.92 + k * 0.62, 2.55, window("#e9e4d2", 1, sill=False)) for k in range(6)),
        *((2.75 + k * 0.57, 0.95, 3.27 + k * 0.57, 2.0, window("#b07c24", 1, "lattice", sill=False)) for k in range(4)),
    ])
    for x0, y0, x1, y1 in ((1.25, 0.12, 1.35, 2.65), (5.05, 0.9, 5.15, 2.65), (1.25, 2.55, 5.15, 2.66), (1.25, 2.0, 5.15, 2.1), (2.65, 0.88, 5.15, 0.95)):
        h.box(x0, y0, 0, x1, y1, 0.05, paint(OCHRE), "b")
    rubble(h, 2.7, 5.2, 0, 0.86), rubble(h, 0.0, 1.2, 0, 0.86)
    rubble(h, 5.2, 5.75, 0, 0.86)
    # A slab over the front, then the pyramid.
    h.box(-0.25, 2.72, -0.2, w + 0.2, 2.88, 0.95, paint("#dccb95"))
    roof_hip(h, 3.05, 1.7, 0.35, 0.25)
    h.box(5.75, 0.05, 0.02, 6.65, 2.1, 0.06, paint("#6a5a34"), "b")
    for k in range(7):
        t = k * 0.9
        ring = [(6.2 + 0.32 * math.cos(v) * (1 - k * 0.09), 1.1 + 0.8 * math.sin(v) * (1 - k * 0.09), 0.075) for v in [t + j * 0.5 for j in range(5)]]
        worn.pipe(h.part, ring, 0.012, paint("#b9a25a", 0.5, 0.4), 4)
    floor(h, paint("#6f7272"), 0.1)
    pale = paint("#cfc7ae")
    for a, b in ((0, 1.2), (2.9, w)):
        h.box(a, 0, y - 0.16, b, 0.55, y, pale, "d").box(a, 0.55, y - 0.18, b, 0.62, y + 0.02, CONCRETE)
    for x in (1.2, 2.72):
        h.box(x - 0.1, 0, y - 0.28, x + 0.22, 0.95, y, CONCRETE, "d").box(x - 0.13, 0.95, y - 0.31, x + 0.25, 1.02, y + 0.03, pale)
    h.box(5.9, 1.95, 0.08, 6.1, 2.2, 0.3, paint("#7a2f22"))
    h.plant("tuft", 6.0, 2.18, 0.2, 0.6)


def ningrat():
    """1964: two dark storeys, a balcony with a white rail, stones at its foot."""
    GREY = paint("#75787a")
    h = lot("ningrat", 3.2, GREY)
    w, y = h.long, h.yard
    front(h, 3.2, [
        (0.5, 0.75, 1.15, 2.3, window("#e9e7e0", 1, "lattice")), (1.2, 0.75, 1.85, 2.3, window("#e9e7e0", 1, "lattice")), (1.9, 0.75, 2.55, 2.3, window("#e9e7e0", 1, "lattice")),
        (2.85, 0.12, 3.8, 2.3, door("#e6e4dc", 1, "#d6d4cc", glass=0.45)),
        (4.7, 0.12, 6.0, 2.3, door("#e6e4dc", 2, "#e6e4dc", glass=0.7)), (6.2, 0.75, 7.1, 2.3, window("#e9e7e0", 1, "lattice")),
    ])
    front(h, 3.0, [(0.6, 3.75, 1.7, 5.3, window("#e9e7e0", 2, None)), (2.1, 3.4, 3.0, 5.4, door("#8a8c8c", 1, "#e6e4dc", glass=0.5))], y=3.2, x1=4.2)
    rubble(h, 0, 0.42, 0, 1.6), rubble(h, 3.85, 4.6, 0, 2.6, cell=0.36)
    # The upper storey covers the left half; tiles over the rest.
    h.high = 3.2
    h.box(0, 3.2, -h.deep, 4.2, 6.3, -0.17, paint("#8b8d8c"), "df")
    h.box(0, 3.2, -0.17, 0.02, 6.3, 0, GREY, "bdf").box(4.18, 3.2, -0.17, 4.2, 6.3, 0, GREY, "bdf")
    h.box(-0.25, 3.0, 0, 4.35, 3.75, 1.25, paint("#8f9293"), "b")
    railing(h, -0.2, 4.3, 3.75, 4.5, 1.18, WHITE, 0.16, 0.011)
    h.box(-0.3, 6.1, -h.deep, 4.5, 6.3, 1.5, paint("#6b6d6e"))
    # Five steps like a crown on the roof's edge.
    for k in range(5):
        h.box(0.3 + k * 0.35, 6.3 + k * 0.16, 0.9 - k * 0.1, 3.9 - k * 0.35, 6.46 + k * 0.16, 1.4 - k * 0.1, paint(("#a9a89e", "#8c8d88")[k % 2]))
    a, b, d = 4.25, w + 0.2, h.deep
    slope(h, [(a, 2.95, 0.9), (b, 2.95, 0.9), (b, 4.5, -d * 0.55), (a, 4.5, -d * 0.55)])
    slope(h, [(b, 3.2, -d - 0.2), (a, 3.2, -d - 0.2), (a, 4.5, -d * 0.55), (b, 4.5, -d * 0.55)], tiles=False)
    h.part.quad([(w, 3.2, 0), (w, 3.2, -d), (w, 4.4, -d * 0.55)], paint("#8b8d8c"))
    floor(h, SOOT, 0.12)
    low_wall(h, y, 0.55, paint("#3a3c3e"), None, [(2.8, 3.9)])
    railing(h, 0, 2.8, 0.6, 1.05, y - 0.07, IRON), railing(h, 3.9, w, 0.6, 1.05, y - 0.07, IRON)
    laundry(h, 0.2, 3.6, 5.6, 1.0)
    for x in (4.3, 5.2, 6.9):
        pot(h, x, 0.12, y - 0.4, 0.14, None, "croton", 0.8)
    lamp(h, 3.95, 2.4, 0.06)


def jamu():
    """White with a wavy turquoise edge on the gable, and a rough wall in front."""
    T = "#36a89c"
    h = lot("jamu", 2.9, paint("#e6e5dd"))
    w, y = h.long, h.yard
    front(h, 2.9, [
        (0.6, 0.9, 1.9, 2.2, window(T, 3, "rods")), (3.3, 0.12, 4.6, 2.4, door(T, 2, T, 0.3)),
        (5.4, 0.9, 6.9, 2.2, window(T, 3, "rods")),
    ])
    roof_front(h, 2.9, 1.75, 0.45, 0.3, trim=WHITE, board=0.1)
    for s, (ax, ay, bx, by) in enumerate(((-0.3, 2.77, w / 2, 4.65), (w / 2, 4.65, w + 0.3, 2.77))):
        n = 16
        for k in range(n):
            t0, t1 = k / n, (k + 1) / n
            p, q = (ax + (bx - ax) * t0, ay + (by - ay) * t0), (ax + (bx - ax) * t1, ay + (by - ay) * t1)
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.26)
            for flip, z in ((1, 0.5), (-1, 0.485)):
                h.part.quad([(p[0], p[1] - 0.14, z), (m[0], m[1], z), (q[0], q[1] - 0.14, z), (q[0], q[1] + 0.12, z), (p[0], p[1] + 0.12, z)][::flip], paint(T))
    h.box(0, 2.35, 0, w, 2.45, 1.0, paint(T), "b")
    h.box(3.1, 2.46, 0.95, 4.9, 2.8, 1.0, paint("#7a2f2a")).picture("sign-jamu", 3.13, 2.48, 4.87, 2.78, 1.0)
    floor(h, paint("#8f918d"), 0.1)
    low_wall(h, y, 1.0, paint("#dad8cf"), paint("#c5c3ba"), [(3.2, 4.7)])
    for x0 in (0.4, 1.5, 5.2, 6.4):
        if x0 + 0.8 < w:
            h.box(x0, 0.45, y, x0 + 0.8, 0.8, y + 0.01, BLACK, "b")
            for k in range(6):
                h.box(x0 + 0.08 + k * 0.13, 0.45, y + 0.01, x0 + 0.11 + k * 0.13, 0.8, y + 0.025, WHITE, "b")
    railing(h, 4.66, 4.7, 0.1, 1.3, y - 0.05, paint(T))
    for x in (0.5, 1.1, 1.8, 6.2):
        h.plant("shrub", x, 0.1, y - 0.6, R.uniform(1.0, 1.5))


def kartini():
    """Flat and cream: grey folding shutters, a brown door on yellow steps."""
    h = lot("kartini", 3.15, paint("#d9ceab"))
    w, y = h.long, h.yard
    front(h, 3.15, [
        (1.0, 0.35, 3.1, 2.35, door("#8fa3b0", 7, "#6f7f8a", panels=1)), (3.6, 0.35, 4.8, 2.45, door("#5a3422", 2, "#4a2a1c", glass=0.35)),
        (5.4, 0.95, 6.7, 2.35, window("#5a3422", 2, None, "#5a3422", wide=0.7)),
    ])
    for x in (1.5, 3.9, 5.7):
        vents(h, x, 2.68, 3, 0.2, OFF, "slot")
    roof_flat(h, 3.15, 1.25, paint("#c9bb95"))
    h.box(-0.05, 3.33, 1.0, w + 0.05, 3.42, 1.3, paint("#9a917a"))
    floor(h, paint("#b5a888"), 0.35, 0.2, w - 0.2, 0.9)
    floor(h, paint("#8f918d"), 0.06)
    for k in range(3):
        h.box(3.5, 0, 0.85, 4.9, 0.3 - k * 0.1, 1.15 + k * 0.25, paint("#d1a638"), "db")
    h.box(3.7, 0.355, 0.1, 4.7, 0.37, 0.7, paint("#2f5f9e"), "d")
    low_wall(h, y, 0.95, paint("#d3c8a6"), paint("#a9a086"), [(3.4, 5.0)])
    pot(h, 0.5, 0.06, y - 0.45, 0.2, None, "croton", 1.1), pot(h, 7.2, 0.06, y - 0.45, 0.2, None, "bush", 1.0)
    cage(h, 5.1, 1.9, 0.8)
    h.box(0.3, 1.35, 0, 0.7, 1.95, 0.025, paint("#7a4a2a"), "b")


# ---- Everybody else ----

PAINT = ["#e3dcc4", "#d6dccb", "#c3d3cf", "#e2e0d8", "#dcc9a0", "#e0cdbd", "#b9cbb6", "#e8e5dc", "#c9b98e", "#a9c3c6", "#d9b9a6", "#cfd0c6", "#e4d6a4", "#9fb7a4"]
LEAF = ["#3f7a5a", "#5a3422", "#6d4a30", "#2f6f86", "#7a2f28", "#e2dfd3", "#8f7a4a", "#35605a", "#46586a", "#4a6b3a"]


def opening(r, wide, colour, trim):
    """A door or window for a bay of this width: its hole and what fills it."""
    kind = r.choice(("lattice", "rods", "shutters", "louvre", "plain", "lattice"))
    w = min(wide - 0.45, r.uniform(1.0, 1.7) if wide > 1.7 else 0.9)
    if kind == "shutters":
        w = min(w, wide / 1.75)
        return w, r.uniform(0.85, 1.0), 2.2, window(trim, 2, None, colour, wide=0.6)
    if kind == "louvre":
        return min(w, 1.2), 0.95, 2.2, window(trim, 1, None, louvre=True)
    return w, r.uniform(0.8, 1.0), 2.2, window(trim, max(1, round(w / 0.55)), {"lattice": r.choice(("lattice", "dark")), "rods": "rods"}.get(kind))


def home(name, plot):
    r = random.Random(sum(ord(c) * (k + 3) for k, c in enumerate(name)) * 7 + 5)
    a, b = plot["points"][:2]
    w, yard = math.hypot(b["x"] - a["x"], b["z"] - a["z"]), plot["yard"]
    deep = math.hypot(plot["points"][3]["x"] - a["x"], plot["points"][3]["z"] - a["z"]) - yard
    colour, wall = r.choice(PAINT), None
    wall = paint(colour)
    leafy, trim = r.choice(LEAF), r.choice(("#e6e2d6", "#e6e2d6", "#5a3a26", "#3f7a6a", "#8a8a80"))
    storey = r.uniform(2.85, 3.15)
    two = deep > 4.5 and w > 3.6 and r.random() < 0.3
    h = lot(name, storey + (2.8 if two else 0), wall)
    h.busy = 0.5
    back = plot.get("back")
    if back:
        h.plain = True
        front(h, h.high, [])
    else:
        # Bays: one has the door. A few houses sell something from the front room.
        n = max(1, round(w / 2.1))
        step, at = w / n, r.randrange(n)
        sells = n > 1 and yard == 0 and r.random() < 0.26
        holes = []
        for k in range(n):
            x0 = k * step
            if k == at:
                dw = min(step - 0.3, r.choice((0.95, 1.2, 1.35)))
                m = x0 + step / 2
                holes.append((m - dw / 2, 0.14, m + dw / 2, 2.4 + (0.2 if r.random() < 0.5 else 0), door(leafy, 2 if dw > 1 else 1, trim, r.choice((0, 0.32, 0.4)), r.choice((0, 0, 0.45)), r.choice((2, 3, 4)), louvre=r.random() < 0.2)))
            elif sells and k == (at + 1) % n:
                holes.append((x0 + 0.2, 0.95, x0 + step - 0.2, 2.35, None))
                a0, a1 = x0 + 0.2, x0 + step - 0.2
                shop = (a0, a1)
            else:
                ww, y0, y1, fill = opening(r, step, leafy, trim)
                m = x0 + step / 2
                holes.append((m - ww / 2, y0, m + ww / 2, y1, fill))
        front(h, storey, holes)
        if r.random() < 0.65:
            k = r.choice([i for i in range(n)])
            for i in range(n):
                if r.random() < 0.7:
                    vents(h, i * step + step / 2 - 0.33, 2.55, 3, 0.19, OFF if r.random() < 0.7 else wall, r.choice(("flower", "slot")))
        # Tiles, stone or a darker coat where splashes reach.
        foot = r.random()
        doors = [(o[0] - 0.05, o[2] + 0.05) for o in holes if o[1] < 0.5]
        spans, x = [], 0.0
        for p, q in doors:
            spans.append((x, p))
            x = q
        spans.append((x, w))
        low = r.uniform(0.55, 0.78)
        shade_of = paint(shade(colour, r.uniform(0.5, 0.75)))
        tile = r.choice(("#7a3a30", "#2f5f52", "#3a4a5e", "#8f8a7c", "#caa24a"))
        for p, q in spans:
            if q - p < 0.1:
                continue
            if foot < 0.22:
                rubble(h, p, q, 0, low * 0.8, 0.03, cell=0.34)
            elif foot < 0.5:
                h.box(p, 0, 0, q, low, 0.025, paint("#c9c4b6"), "b")
                m = max(1, round((q - p) / 0.2))
                for i in range(m):
                    for j in range(3):
                        h.part.quad([(p + (q - p) * i / m + 0.006, low * j / 3 + 0.006, 0.028), (p + (q - p) * (i + 1) / m - 0.006, low * j / 3 + 0.006, 0.028), (p + (q - p) * (i + 1) / m - 0.006, low * (j + 1) / 3 - 0.006, 0.028), (p + (q - p) * i / m + 0.006, low * (j + 1) / 3 - 0.006, 0.028)], paint(shade(tile, 1.0 if (i + j) % 3 else 1.12)))
            else:
                h.box(p, 0, 0, q, low, 0.015, shade_of, "b")
        for p, q in doors:
            h.box(p - 0.05, 0, 0, q + 0.05, 0.13, 0.18 if yard == 0 else 0.35, CONCRETE, "db")
        if sells:
            a0, a1 = shop
            z = -0.9
            h.part.quad([(a0, 0.95, z), (a1, 0.95, z), (a1, 2.35, z), (a0, 2.35, z)], room("#4a4238"))
            for x, flip in ((a0, 1), (a1, -1)):
                h.part.quad([(x, 0.95, 0), (x, 0.95, z), (x, 2.35, z), (x, 2.35, 0)][::flip], room("#5a5044"))
            h.part.quad([(a0, 2.35, z), (a1, 2.35, z), (a1, 2.35, 0), (a0, 2.35, 0)], room("#5a5044"))
            for j in range(3):
                h.box(a0 + 0.05, 1.12 + j * 0.38, z, a1 - 0.05, 1.15 + j * 0.38, z + 0.3, room("#7a5a3a"))
                x = a0 + 0.1
                while x < a1 - 0.2:
                    s = r.uniform(0.08, 0.16)
                    h.box(x, 1.15 + j * 0.38, z + 0.05, x + s, 1.15 + j * 0.38 + r.uniform(0.12, 0.28), z + 0.22, room(r.choice(worn.GOODS + ("#c23a2e", "#e0b23a", "#2f6fae"))), "bd")
                    x += s + 0.02
            # Sachets on strings, and a shelf outside.
            for x in [a0 + 0.12 + i * 0.13 for i in range(int((a1 - a0 - 0.2) / 0.13))]:
                if r.random() < 0.7:
                    c = room(r.choice(("#c23a2e", "#e0b23a", "#2f6fae", "#3f8f5a", "#d8d4c8")))
                    for j in range(r.randint(2, 5)):
                        h.part.quad([(x, 2.2 - j * 0.11, -0.05), (x + 0.08, 2.2 - j * 0.11, -0.05), (x + 0.08, 2.3 - j * 0.11, -0.05), (x, 2.3 - j * 0.11, -0.05)], c)
            h.box(a0 - 0.08, 0.87, 0, a1 + 0.08, 0.95, 0.24, paint("#7a5a3a"))
            for i in range(3):
                h.part.spin([(0.07, 0.95), (0.075, 1.12), (0.05, 1.16), (0.05, 1.2), (0, 1.2)], paint(r.choice(("#c9c4b0", "#c23a2e", "#d8b04a"))), a0 + 0.15 + i * 0.22, 0.12, 8)
    if two:
        if back:
            pass
        else:
            y0 = storey
            h.box(-0.02, y0 - 0.02, 0, w + 0.02, y0 + 0.14, 0.12, paint("#a09a8c"), "b")
            n2 = max(1, round(w / 2.3))
            step2, top = w / n2, []
            balcony = r.random() < 0.5
            for k in range(n2):
                ww, s0, s1, fill = opening(r, step2, leafy, trim)
                m = k * step2 + step2 / 2
                top.append((m - ww / 2, y0 + s0, m + ww / 2, y0 + s1, fill))
            front(h, 2.8, top, y=y0)
            if balcony:
                h.box(0.0, y0 + 0.0, 0, w, y0 + 0.13, 0.62, paint("#a7a195"), "b")
                railing(h, 0.03, w - 0.03, y0 + 0.13, y0 + 0.95, 0.56, r.choice((IRON, WHITE, MOSS)), 0.15)
                if r.random() < 0.7:
                    laundry(h, 0.3, w - 0.3, y0 + 1.95, 0.45)
                for k in range(r.randint(0, 3)):
                    pot(h, r.uniform(0.3, w - 0.3), y0 + 0.13, 0.42, 0.1, None, "tuft", 0.6)
    # Roof.
    eave = h.high
    roll = r.random()
    old = r.choice((RUST, RUST, RUST, "roof-red", "roof-brown"))
    if roll < 0.5 or back:
        roof_side(h, eave, min(2.0, deep * 0.27) if not back else 1.5, 0.45 if yard == 0 else 0.7, 0.2, 0.06, old, paint(shade(colour, 0.85)))
    elif roll < 0.68 and w < 9:
        roof_front(h, eave, w * 0.27, 0.35, 0.05, old, trim=paint(r.choice(("#5a3a26", "#e2dfd3", leafy))))
    elif roll < 0.8:
        roof_hip(h, eave, min(1.9, w * 0.25), 0.45, 0.06, old)
    else:
        h.flat = True
        roof_flat(h, eave, 0.0)
        h.box(0, eave + 0.18, -0.12, w, eave + 0.75, 0, wall).box(-0.02, eave + 0.75, -0.16, w + 0.02, eave + 0.82, 0.04, CONCRETE)
    if back:
        return
    # A lid of zinc or cloth over the door.
    if yard == 0:
        if r.random() < 0.6:
            y = 2.75
            x0, x1 = (0.05, w - 0.05) if r.random() < 0.4 else (at * step + 0.05, (at + 1) * step - 0.05)
            zinc(h, x0, x1, y, r.uniform(0.55, 0.75), 0.2, r.choice(ZINC))
            for x in (x0 + 0.1, x1 - 0.1):
                worn.pipe(h.part, [(x, y - 0.65, 0.01), (x, y - 0.26, 0.5)], 0.015, IRON, 4)
        x = 0.25
        while x < w - 0.2:
            near = any(o[1] < 0.5 and o[0] - 0.25 < x < o[2] + 0.25 for o in holes)
            if not near and r.random() < 0.6:
                pot(h, x, 0, 0.19, r.uniform(0.09, 0.15), None, r.choice(("tuft", "croton", "tuft", "bush")), r.uniform(0.5, 0.85))
            x += r.uniform(0.35, 0.7)
    else:
        zinc(h, 0.0, w, 2.8, yard * 0.92, 0.3, r.choice(ZINC), posts=paint(r.choice(TIMBER)))
        floor(h, paint(r.choice(("#8a5a45", "#8f918d", "#a98f5a", "#6f7f7a"))), 0.1)
        m = at * step + step / 2
        gap = (max(0.1, m - 0.6), min(w - 0.1, m + 0.6))
        style = r.random()
        z = yard - 0.02
        if style < 0.5:
            low_wall(h, z, r.uniform(0.6, 0.95), paint(shade(colour, 0.92)), CONCRETE, [gap])
        elif style < 0.8:
            low_wall(h, z, 0.35, paint("#8a6a55"), CONCRETE, [gap])
            tone = r.choice((paint("#3f9a86"), MOSS, IRON, paint("#d8d6cc")))
            for p, q in ((0.03, gap[0]), (gap[1], w - 0.03)):
                if q - p > 0.3:
                    railing(h, p, q, 0.41, 1.2, z - 0.07, tone, 0.14, 0.01)
        else:
            for p, q in ((0.05, gap[0]), (gap[1], w - 0.05)):
                if q - p > 0.4:
                    h.hedge(p, q, 0.0, z - 0.2, 0.8)
        if r.random() < 0.6:
            bench(h, max(0.15, (gap[1] + 0.2) if gap[1] + 1.6 < w else 0.15), 0.55, 1.2)
        for k in range(r.randint(2, 5)):
            pot(h, r.uniform(0.2, w - 0.2), 0.1, yard - 0.42, r.uniform(0.1, 0.16), None, r.choice(("tuft", "croton", "bush")), r.uniform(0.55, 0.95))
        if r.random() < 0.3:
            cage(h, r.uniform(0.5, w - 0.5), 1.72, yard * 0.6)
    if r.random() < 0.55:
        lamp(h, max(0.2, at * step + 0.08), 2.3)
    tidy(h, r)


for name, build in (("penghulu", penghulu), ("jengki", jengki), ("eighteen-seventy", eighteen_seventy), ("rindu", rindu), ("aisyah", aisyah), ("ndut", ndut), ("jacoeb", jacoeb), ("ningrat", ningrat), ("jamu", jamu), ("kartini", kartini)):
    if name in LOTS:
        build()
        DONE[-1].dressed = True
for name, plot in LOTS.items():
    if name.startswith(("home-", "back-")):
        home(name, plot)


# ---- Walls between the houses ----


def between(p, q, name="wall"):
    h = House.__new__(House)
    h.name, h.a, h.b, h.wall = name, p, q, OFF
    h.long = math.dist(p, q)
    h.c, h.s = (q[0] - p[0]) / h.long, (q[1] - p[1]) / h.long
    h.part, h.body, h.y, h.high, h.taken, h.tone, h.flat, h.trade, h.busy, h.plain = Shape(), Shape(), 0.0, 2.2, [], None, False, None, 0.0, True
    DONE.append(h)
    return h


MURALS = ["mural-delman", "mural-batik", "mural-jendela", "mural-burung", "mural-sepeda"]
drawn = 0
for (p, q) in PLAN["walls"]:
    p, q = (p["x"], p["z"]), (q["x"], q["z"])
    whole = math.dist(p, q)
    if whole < 0.3:
        continue
    n = max(1, round(whole / 5.2))
    for k in range(n):
        a, b = [(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) for t in (k / n, (k + 1) / n)]
        h = between(a, b)
        w, high, colour = h.long, R.uniform(1.9, 2.35), R.choice(PAINT)
        kind = R.random()
        if w > 3.2 and kind < 0.45:
            h.box(0, 0, -0.14, w, high + 0.25, 0, paint(colour), "d").box(-0.02, high + 0.25, -0.18, w + 0.02, high + 0.32, 0.05, CONCRETE)
            h.picture(MURALS[drawn % len(MURALS)], 0.12, 0.1, w - 0.12, high + 0.18, 0.0)
            drawn += 1
        elif w > 1.4 and kind < 0.62:
            tone = R.choice(("#3f9a86", "#2f6b4f", "#6d4a30", "#4a5a6a"))
            g = min(1.5, w - 0.3)
            x0 = (w - g) / 2
            for s, t in ((0, x0), (x0 + g, w)):
                if t - s > 0.05:
                    h.box(s, 0, -0.14, t, high, 0, paint(colour), "d").box(s - 0.02, high, -0.17, t + 0.02, high + 0.06, 0.03, CONCRETE)
            h.box(x0, 0.06, -0.1, x0 + g, high - 0.15, -0.06, paint(tone))
            for i in range(int(g / 0.16)):
                h.box(x0 + 0.05 + i * 0.16, 0.06, -0.06, x0 + 0.08 + i * 0.16, high - 0.15, -0.035, paint(shade(tone, 0.8)), "b")
            h.box(x0, high - 0.15, -0.14, x0 + g, high, -0.02, paint(colour))
        elif w > 1.6 and kind < 0.8:
            h.box(0, 0, -0.14, w, 0.7, 0, paint(R.choice(("#8a5a45", "#8f8a7c", colour))), "d").box(-0.02, 0.7, -0.17, w + 0.02, 0.76, 0.03, CONCRETE)
            railing(h, 0.02, w - 0.02, 0.76, 1.7, -0.07, R.choice((paint("#3f9a86"), MOSS, IRON)), 0.14, 0.01)
            x = 0.3
            while x < w:
                h.plant(R.choice(("bush", "shrub", "croton")), x, 0.1, -0.55, R.uniform(1.2, 2.0), plants.MIXED)
                x += R.uniform(0.6, 0.9)
        else:
            h.box(0, 0, -0.14, w, high, 0, paint(colour), "d").box(-0.02, high, -0.17, w + 0.02, high + 0.07, 0.04, CONCRETE)
            h.box(0, 0, 0, w, 0.45, 0.012, paint(shade(colour, 0.6)), "b")
            if w > 1.2:
                m = R.uniform(0.3, w - 0.8)
                vents(h, m, high - 0.4, 3, 0.18, paint(shade(colour, 0.85)))
            for x in [0.3 + i * 0.55 for i in range(int(w / 0.55))]:
                if R.random() < 0.5:
                    pot(h, x, 0, 0.17, R.uniform(0.09, 0.14), None, R.choice(("tuft", "croton")), 0.7)

# ---- Over and along the lanes ----

BOARD = {"gang6": (121.4, 546.5), "gang4": (166.6, 549.5)}


def aside(x, z, gap=0.08):
    """The nearest spot that is in nobody's way."""
    for _ in range(12):
        best = None
        for lane in PLAN["lanes"]:
            for a, b in zip(lane["points"], lane["points"][1:]):
                dx, dz = b["x"] - a["x"], b["z"] - a["z"]
                t = max(0, min(1, ((x - a["x"]) * dx + (z - a["z"]) * dz) / (dx * dx + dz * dz or 1)))
                ox, oz = x - a["x"] - dx * t, z - a["z"] - dz * t
                d = math.hypot(ox, oz)
                over = lane["width"] / 2 + gap - d
                if over > 0.005 and (best is None or over > best[0]):
                    best = (over, ox / d if d else 1, oz / d if d else 0)
        if best is None:
            break
        x, z = x + best[1] * best[0], z + best[2] * best[0]
    return x, z


def along(lane):
    points = [(p["x"], p["z"]) for p in lane["points"]]
    total = sum(math.dist(a, b) for a, b in zip(points, points[1:]))

    def at(s):
        for a, b in zip(points, points[1:]):
            long = math.dist(a, b)
            if s <= long or (a, b) == (points[-2], points[-1]):
                t = min(1, s / long) if long else 0
                return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), ((b[0] - a[0]) / long, (b[1] - a[1]) / long)
            s -= long
    return total, at


air = between((0.0, 0.0), (1.0, 0.0), "air")  # Its own measure is the town's.
lane_bits = {}
for number, lane in enumerate(PLAN["lanes"]):
    total, at = along(lane)
    if total < 3:
        continue
    half = lane["width"] / 2
    # Bulbs on a wire that crosses from side to side.
    n = max(1, round(total / 6.5))
    knots = []
    for k in range(n + 1):
        (x, z), (ux, uz) = at(min(total, total * k / n))
        side = (half + 0.05) * (1 if k % 2 else -1)
        knots.append((x - uz * side, 3.5 + 0.15 * (k % 3), z + ux * side))
    h = between((knots[0][0], knots[0][2]), (knots[0][0] + 1, knots[0][2]), f"air-{number}")
    ox, oz = knots[0][0], knots[0][2]
    for a, b in zip(knots, knots[1:]):
        long = math.dist(a, b)
        m = max(3, round(long / 0.85))
        line = [tuple(a[i] + (b[i] - a[i]) * j / m - ((ox, 0, oz)[i]) - (0.3 * math.sin(math.pi * j / m) if i == 1 else 0) for i in range(3)) for j in range(m + 1)]
        worn.pipe(h.part, line, 0.008, BLACK, 3)
        for x, y, z in line[1:-1]:
            h.part.spin([(0.014, y - 0.05), (0.014, y)], BLACK, x, z, 5)
            h.part.spin([(0, y - 0.13), (0.032, y - 0.1), (0.03, y - 0.06), (0.012, y - 0.05)], "bulb", x, z, 6)
    # Black cables higher up, from pole to pole along one side.
    if total > 14:
        way = 1 if number % 2 else -1
        n = max(1, round(total / 21))
        tops = []
        for k in range(n + 1):
            (x, z), (ux, uz) = at(min(total - 0.5, 0.5 + (total - 1) * k / n))
            x, z = aside(x - uz * half * way, z + ux * half * way)
            x, z = x - ox, z - oz
            h.part.spin([(0.1, 0), (0.07, 6.4), (0, 6.42)], paint("#9a958a"), x, z, 9)
            h.box(x - 0.35, 5.95, z - 0.03, x + 0.35, 6.02, z + 0.03, SOOT)
            tops.append((x, 6.0, z))
        for a, b in zip(tops, tops[1:]):
            for s in range(5):
                sag, dy, dx = 0.35 + s * 0.09, -s * 0.13, (s - 2) * 0.12
                line = [(a[0] + (b[0] - a[0]) * j / 9 + dx, a[1] + dy + (b[1] - a[1]) * j / 9 - sag * math.sin(math.pi * j / 9), a[2] + (b[2] - a[2]) * j / 9) for j in range(10)]
                worn.pipe(h.part, line, 0.012 + 0.006 * (s == 2), BLACK, 3)

# Signposts where lanes meet: planks in the village's brown, our own words.
for (x, z, arts, turn) in ((117.9, 568.2, ("arah-1870", "arah-jengki", "arah-kali"), 0.6), (162.9, 573.2, ("arah-gang6", "arah-kali", "arah-pasar"), 2.2), (102.9, 613.0, ("arah-kali", "arah-1870", "arah-gang4"), 1.2)):
    x, z = aside(x, z)
    h = between((x, z), (x + math.cos(turn), z + math.sin(turn)), "post")
    h.part.spin([(0.05, 0), (0.045, 2.5), (0, 2.55)], paint("#5a3a26"), 0, 0, 8)
    for k, art in enumerate(arts):
        y, s = 2.2 - k * 0.3, 0.12 * (-1) ** k
        h.box(-0.5 + s, y - 0.11, 0.05, 0.5 + s, y + 0.11, 0.08, paint("#7a3f28")).picture(art, -0.49 + s, y - 0.1, 0.49 + s, y + 0.1, 0.08)
        g = between((x, z), (x - math.cos(turn), z - math.sin(turn)), "post")
        g.picture(art, -0.49 - s, y - 0.1, 0.49 - s, y + 0.1, -0.03)

# ---- Into pieces, so far-off ones need not be drawn ----

PIECES = {}
ALONE = sys.argv[sys.argv.index("preview") + 1:] if "preview" in sys.argv else []
for h in DONE:
    if ALONE and h.name not in ALONE:
        continue
    if h.long > 0 and not getattr(h, "plain", False):
        if not getattr(h, "dressed", False):
            worn.dress(h, paint, h.busy)
        if h.flat and not getattr(h, "dressed", False):
            worn.roof_things(h, paint)
    key = f"kampung-{int((h.a[0] - 60) // 38)}-{int((h.a[1] - 530) // 44)}"
    if ALONE:
        key = h.name
    s = PIECES.setdefault(key, Shape())
    h.settle(s)
    if h.body.verts:
        base = len(s.verts)
        s.verts += h.body.verts
        s.faces += [tuple(i + base for i in f) for f in h.body.faces]
        s.materials += h.body.materials
built = [s.object(name) for name, s in PIECES.items() if s.faces]
print("KAMPUNG", len(DONE), "things,", sum(len(f) - 2 for s in PIECES.values() for f in s.faces), "triangles,", len(plants._list), "plants")

if ALONE:
    for name in ALONE:
        h = next(h for h in DONE if h.name == name)
        for o in built:
            o.hide_render = o.name != name
        for tag, x, out, up, aim in (("", 0.5, 8.5, 1.7, 0.5), ("-side", 0.98, 4.6, 1.65, 0.3)):
            if tag and "SIDES" not in os.environ:
                continue
            eye, to = h.world(h.long * x, up, h.yard + out - 1.5), h.world(h.long * aim, 2.1, 0)
            shapes.preview(f"assets/build/ring/kampung-{name}{tag}.png", (eye[0], -eye[2], eye[1]), (to[0], -to[2], to[1]), 24, (760, 470))
else:
    plants.write("assets/build/ring/plants-kampung.json")
    json.dump(PICTURES, open("assets/build/ring/pictures-kampung.json", "w"))
    shapes.export(built, os.path.abspath("assets/build/ring/kampung.glb"))
