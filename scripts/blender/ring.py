"""Buildings, fences and gates around the Tugu.

  node scripts/ring-plan.mjs && blender -b --factory-startup -P scripts/blender/ring.py [-- preview]

The city council, two schools, a café and the hall of the army command stand here. Outlines
follow OpenStreetMap. Heights, windows and colours are read from street photographs sent by
the owner of the project; backs that no photograph shows are plain. The café's name is ours.
Coordinates are the game's: x right, y up, z towards the viewer, metres.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import plants  # noqa: E402
import shapes  # noqa: E402
from shapes import join, new_object  # noqa: E402
from solid import Shape, lettering  # noqa: E402

PLAN = json.load(open("assets/build/ring/plan.json", encoding="utf8"))


def put(s, part, p0, p1, lift=0.0):
    """Sets a part drawn along x, facing the viewer, on the line from p0 to p1."""
    long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    c, d = (p1[0] - p0[0]) / long, (p1[1] - p0[1]) / long
    base = len(s.verts)
    for x, my, y in part.verts:
        u, w = x, -my
        s.verts.append((p0[0] + c * u - d * w, -(p0[1] + d * u + c * w), y + lift))
    s.faces += [tuple(i + base for i in f) for f in part.faces]
    s.materials += part.materials


def spot(s, part, at, facing, lift=0.0):
    """Sets a part drawn around the origin, facing the viewer, at a place in the game."""
    put(s, part, at, (at[0] + math.cos(facing), at[1] - math.sin(facing)), lift)


def along(p0, p1, x, y, z):
    """Game coordinates of a spot on a wall drawn from p0 to p1; z is out of the wall."""
    w = span(p0, p1)
    c, s = (p1[0] - p0[0]) / w, (p1[1] - p0[1]) / w
    return p0[0] + c * x - s * z, y, p0[1] + s * x + c * z


def local(at, f, x, y, z):
    return at[0] + x * math.cos(f) + z * math.sin(f), y, at[1] - x * math.sin(f) + z * math.cos(f)


def span(p0, p1):
    return math.hypot(p1[0] - p0[0], p1[1] - p0[1])


# ---- The city council (DPRD), between Jalan Kertanegara and Jalan Gajahmada ----
# The outline follows the map. Heights and widths are worked out from the owner's street
# photographs, whose place, direction and angle of view are known, so they are estimates.

def council():
    s = Shape()
    WALL, TRIM, SHUT = "wall-white", "trim-blue", "shutter"
    # Tops of the two bands between the floors, and the underside of the eaves.
    LOW, MID, TOP = 5.3, 10.0, 14.2

    def place(part, p0, p1):
        """Sets a part drawn along x, facing the viewer, on the line from p0 to p1."""
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        c, d = (p1[0] - p0[0]) / long, (p1[1] - p0[1]) / long
        base = len(s.verts)
        for x, my, y in part.verts:
            u, w = x, -my
            s.verts.append((p0[0] + c * u - d * w, -(p0[1] + d * u + c * w), y))
        s.faces += [tuple(i + base for i in f) for f in part.faces]
        s.materials += part.materials

    def shutters(part, x0, y0, x1, y1, ajar):
        """Two louvred leaves, swung out from the sides of a window."""
        half = (x1 - x0) / 2
        for x, side in ((x0, -1), (x1, 1)):
            c, d = math.cos(ajar) * side, math.sin(ajar)
            at = lambda u, w: (x + c * u - d * w * side, 0.04 + d * u + abs(c) * w)
            def leaf(u0, v0, u1, v1, w0, w1):
                a, b, e, f = at(u0, w1), at(u1, w1), at(u1, w0), at(u0, w0)
                for (p, q) in ((a, b), (e, f)):
                    face = [(p[0], v0, p[1]), (q[0], v0, q[1]), (q[0], v1, q[1]), (p[0], v1, p[1])]
                    part.quad(face if side > 0 else face[::-1], SHUT)
            leaf(0, y0, half, y1, 0, 0.03)
            for u in (0, half - 0.07):
                leaf(u, y0, u + 0.07, y1, -0.012, 0.05)
            rows = 9
            for k in range(rows + 1):
                v = y0 + (y1 - y0 - 0.07) * k / rows
                leaf(0.07, v, half - 0.07, v + 0.07, 0, 0.055)

    def windows(part, holes, seed):
        r = random.Random(seed)
        for x0, y0, x1, y1 in holes:
            part.window(x0, y0, x1, y1, -0.22, bars=((x0 + x1) / 2,), rails=(y0 + (y1 - y0) * 0.36, y0 + (y1 - y0) * 0.72), frame=SHUT, width=0.08)
            part.box(x0 - 0.08, y0 - 0.1, 0, x1 + 0.08, y0, 0.12, WALL, "b")
            shutters(part, x0, y0, x1, y1, r.choice((0.25, 0.5, 0.9, 1.2)))

    def pier(part, x, half=0.36, top=TOP):
        """A blue-grey pier with stepped mouldings under every floor."""
        part.box(x - half, 0, 0, x + half, top, 0.3, TRIM, "b")
        part.box(x - half - 0.14, 0, 0, x + half + 0.14, 0.75, 0.44, TRIM, "b")
        for y in (LOW, MID, TOP):
            if y <= top:
                for k, (drop, grow) in enumerate(((0.95, 0.1), (1.35, 0.07))):
                    part.box(x - half - grow, y - drop, 0, x + half + grow, y - drop + 0.24, 0.3 + grow, TRIM, "b")

    def side(p0, p1, bays, seed, balconies=(), first=2):
        """One front of a wing. `balconies` holds (bay, floor)."""
        part = Shape()
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        gap = long / bays
        holes, doors = [], []
        for k in range(bays):
            c = (k + 0.5) * gap
            for floor, (y0, y1, half) in enumerate(((1.15, 4.15, 0.62), (6.35, 9.0, 0.6), (10.75, 13.1, 0.46))):
                if (k, floor) in balconies:
                    doors.append((c - 0.85, LOW + 0.05 if floor == 1 else MID + 0.05, c + 0.85, y1))
                    continue
                for q in ((0,) if k == first and floor < 2 else (-1, 1)):
                    m = c + q * gap * 0.215
                    holes.append((m - half, y0, m + half, y1))
        part.wall(0, 0, long, TOP, 0, holes + doors, WALL, 0.24)
        windows(part, holes + doors, seed)
        # Shallow joints in the white wall.
        part.box(0, 0, 0, long, 0.7, 0.1, WALL, "b")
        for y in (LOW, MID):
            part.box(0, y - 0.42, 0, long, y, 0.34, TRIM, "b")
            part.box(0, y - 0.62, 0, long, y - 0.42, 0.2, TRIM, "b")
            part.box(0, y, 0, long, y + 0.1, 0.46, TRIM, "b")
        for k in range(bays + 1):
            pier(part, min(long - 0.36, max(0.36, k * gap)))
        for k in range(bays):
            c = (k + 0.5) * gap
            # A flat arch over the ground floor, a sloping hood over the first.
            reach, steps = gap / 2 - 0.5, 10
            for j in range(steps):
                a, b = (-reach + 2 * reach * v / steps for v in (j, j + 1))
                rise = lambda u: 4.2 + 0.42 * (1 - (u / reach) ** 2)
                part.quad([(c + a, rise(a), 0.24), (c + b, rise(b), 0.24), (c + b, rise(b) + 0.2, 0.24), (c + a, rise(a) + 0.2, 0.24)], TRIM)
                part.quad([(c + a, rise(a) + 0.2, 0.24), (c + b, rise(b) + 0.2, 0.24), (c + b, rise(b) + 0.2, 0), (c + a, rise(a) + 0.2, 0)], TRIM)
                part.quad([(c + a, rise(a), 0), (c + b, rise(b), 0), (c + b, rise(b), 0.24), (c + a, rise(a), 0.24)], TRIM)
            if (k, 1) not in balconies:
                h = reach * 0.86
                part.quad([(c - h, 9.12, 0.75), (c + h, 9.12, 0.75), (c + h, 9.36, 0), (c - h, 9.36, 0)], WALL)
                part.quad([(c - h, 9.02, 0.75), (c + h, 9.02, 0.75), (c + h, 9.12, 0.75), (c - h, 9.12, 0.75)], WALL)
                part.quad([(c - h, 9.1, 0), (c + h, 9.1, 0), (c + h, 9.02, 0.75), (c - h, 9.02, 0.75)], WALL)
            if k % 2:
                # Outdoor unit of an air conditioner.
                part.box(c + 0.3, 5.55, 0.02, c + 1.1, 6.15, 0.4, WALL, "b")
                part.quad([(c + 0.38, 5.6, 0.41), (c + 0.9, 5.6, 0.41), (c + 0.9, 6.1, 0.41), (c + 0.38, 6.1, 0.41)], "stone-light")
            for floor, y in ((1, LOW), (2, MID)):
                if (k, floor) in balconies:
                    a, b = c - gap / 2 + 0.5, c + gap / 2 - 0.5
                    part.box(a, y - 0.35, 0, b, y + 0.08, 1.45, TRIM, "b")
                    rail(part, a, b, y + 0.08, 1.38)
                    for x in (a + 0.04, b - 0.04):
                        part.box(x - 0.03, y + 0.98, 0, x + 0.03, y + 1.04, 1.38, "metal")
                        for j in range(6):
                            part.box(x - 0.012, y + 0.08, 0.12 + j * 0.22, x + 0.012, y + 0.98, 0.145 + j * 0.22, "metal", "td")
        # Brackets under the wide white eaves.
        for k in range(bays * 2 + 1):
            x = min(long - 0.2, max(0.2, k * gap / 2))
            for sign in (-1, 1):
                q = x + sign * 0.09
                tri = [(q, TOP - 1.0, 0.05), (q, TOP, 1.7), (q, TOP, 0.05)]
                part.quad(tri[::-1] if sign > 0 else tri, WALL)
            part.quad([(x - 0.09, TOP - 1.0, 0.05), (x + 0.09, TOP - 1.0, 0.05), (x + 0.09, TOP, 1.7), (x - 0.09, TOP, 1.7)], WALL)
        place(part, p0, p1)

    def rail(part, a, b, y, z, high=0.95):
        """Thin black bars with rings between them."""
        for v in (0.08, high - 0.22, high - 0.04):
            part.box(a, y + v, z - 0.02, b, y + v + 0.045, z + 0.025, "metal")
        count = max(2, round((b - a) / 0.22))
        for k in range(count + 1):
            x = a + (b - a) * k / count
            part.box(x - 0.011, y + 0.08, z - 0.01, x + 0.011, y + high - 0.2, z + 0.012, "metal", "td")

    def lattice(p0, p1, top):
        """The tall screen beside the porch: white squares and rings on blue-grey."""
        part = Shape()
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        part.quad([(0, 0, 0), (long, 0, 0), (long, top, 0), (0, top, 0)], TRIM)
        bar = lambda x0, y0, x1, y1: part.box(x0, y0, 0, x1, y1, 0.09, WALL, "b")
        w = 0.075
        cell = long / 4
        rows = int((top - 1.0) / cell)
        ring = lambda cx, cy, r: [part.quad([(cx + q * math.cos(a), cy + q * math.sin(a), 0.09) for q, a in ((r, t), (r, u), (r - w, u), (r - w, t))], WALL)
                                  for t, u in (((k + 1) * math.pi / 8, k * math.pi / 8) for k in range(16))]
        for j in range(rows):
            y = 0.7 + j * cell
            for i in range(4):
                x = i * cell
                kind = (i + j * 2) % 4
                if kind == 0:
                    m = cell * 0.2
                    bar(x + m, y + m, x + cell - m, y + m + w), bar(x + m, y + cell - m - w, x + cell - m, y + cell - m)
                    bar(x + m, y + m, x + m + w, y + cell - m), bar(x + cell - m - w, y + m, x + cell - m, y + cell - m)
                    bar(x, y + cell / 2 - w / 2, x + m, y + cell / 2 + w / 2)
                    bar(x + cell / 2 - w / 2, y + cell - m, x + cell / 2 + w / 2, y + cell)
                elif kind == 1:
                    r = cell * 0.3
                    ring(x + cell / 2, y + cell / 2, r)
                    bar(x + cell / 2 - w / 2, y, x + cell / 2 + w / 2, y + cell / 2 - r)
                    bar(x + cell / 2 + r, y + cell / 2 - w / 2, x + cell, y + cell / 2 + w / 2)
                elif kind == 2:
                    bar(x, y + cell * 0.3, x + cell * 0.7, y + cell * 0.3 + w), bar(x + cell * 0.7 - w, y + cell * 0.3, x + cell * 0.7, y + cell)
                    bar(x + cell * 0.25, y, x + cell * 0.25 + w, y + cell * 0.3)
                else:
                    bar(x + cell * 0.3, y, x + cell * 0.3 + w, y + cell * 0.65), bar(x + cell * 0.3, y + cell * 0.65, x + cell, y + cell * 0.65 + w)
                    bar(x, y + cell * 0.4, x + cell * 0.3, y + cell * 0.4 + w)
        for x in (0, long - 0.22):
            part.box(x, 0, 0, x + 0.22, top, 0.16, TRIM, "b")
        place(part, p0, p1)

    # The two wings, bent forward a little, each with one end on a side street.
    LEFT = [(-29.3, 15.8), (-12.9, 13.6)]
    RIGHT = [(12.3, 13.9), (26.9, 16.4)]
    side(*LEFT, 4, 1, first=0)
    side(*RIGHT, 4, 2, first=3)
    side((-31.6, -3.2), LEFT[0], 3, 3, balconies={(1, 1), (1, 2), (0, 2)}, first=9)
    side(RIGHT[1], (29.9, -2.1), 3, 4, balconies={(1, 1), (1, 2)}, first=9)
    # Backs of the wings and the block behind, seen only over the neighbours' walls.
    def plain(p0, p1, bays, top=TOP):
        part = Shape()
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        part.quad([(0, 0, 0), (long, 0, 0), (long, top, 0), (0, top, 0)], WALL)
        for y in (LOW, MID):
            if y < top:
                part.box(0, y - 0.42, 0, long, y, 0.2, TRIM, "b")
        for k in range(bays):
            c = (k + 0.5) * long / bays
            for y0, y1 in ((1.3, 3.9), (6.4, 8.9), (10.9, 13.0)):
                if y1 < top:
                    part.window(c - 0.9, y0, c + 0.9, y1, 0.02, bars=(c,), frame=SHUT)
        place(part, p0, p1)

    back = [(29.9, -2.1), (19.5, -4.2), (17.4, -23.0), (10.8, -32.1), (-12.1, -32.6), (-18.2, -23.7), (-21.4, -5.2), (-31.6, -3.2)]
    for a, b, n in zip(back, back[1:], (2, 5, 2, 6, 2, 5, 2)):
        plain(a, b, n)

    def roof(p0, p1, depth, rise, over=2.0, start=0.0, end=0.0):
        """A hipped roof over a block whose front runs from p0 to p1, with white eaves."""
        part = Shape()
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        part.hip(-start, -depth, long + end, 0, TOP + 0.22, rise, "roof-red", over)
        # The clay ridge: a thin cap with raised ends.
        a, b = -start - over + depth / 2 + over, long + end + over - depth / 2 - over
        if b - a > 1:
            part.box(a - 0.2, TOP + 0.1 + rise, -depth / 2 - 0.13, b + 0.2, TOP + 0.42 + rise, -depth / 2 + 0.13, "roof-red")
            for x in (a, b):
                part.box(x - 0.14, TOP + 0.3 + rise, -depth / 2 - 0.1, x + 0.14, TOP + 0.95 + rise, -depth / 2 + 0.1, "roof-red")
        place(part, p0, p1)

    roof(*LEFT, 18.6, 4.4, end=5)
    roof(*RIGHT, 18.6, 4.4, start=5)
    roof((-18, -9), (17, -9), 23.4, 4.8)

    # The middle: a taller block with roofs in two tiers, between the lattice screens.
    HIGH = 15.4
    s.box(-10.6, 0, -9, 10.6, HIGH, 15.6, WALL, "tdf")
    for x0, x1 in ((-10.6, -8.8), (8.8, 10.6)):
        s.quad([(x0, 0, 15.6), (x1, 0, 15.6), (x1, HIGH, 15.6), (x0, HIGH, 15.6)], WALL)
    lattice((-13.2, 13.9), (-9.0, 17.2), HIGH - 0.4)
    lattice((8.8, 17.2), (12.8, 14.1), HIGH - 0.4)
    for x0, x1 in ((-9.1, -8.75), (8.75, 9.1)):
        s.box(x0, 0, 15.5, x1, HIGH - 0.4, 17.25, TRIM, "d")
    s.hip(-12.4, -9, 12.4, 15.8, HIGH, 3.2, "roof-red", 1.4, ridge=8.5)
    s.box(-6.2, HIGH + 1.9, -2.2, 6.2, HIGH + 3.6, 9.2, WALL, "td")
    s.hip(-6.2, -2.2, 6.2, 9.2, HIGH + 3.6, 2.4, "roof-red", 1.1)
    for x in (-5.0, -2.6, 2.6, 5.0):
        s.box(x - 0.12, HIGH + 3.8, 9.6, x + 0.12, HIGH + 4.5, 9.9, "roof-red")

    # The porch: cars drive through below, a balcony with the name above.
    FLOOR, SLAB, UNDER, ROOF = 5.5, 6.65, 11.4, 12.25
    for x in (-6.9, -2.3, 2.3, 6.9):
        for z in (22.3, 17.6):
            for y0, y1 in ((0, FLOOR), (SLAB if abs(x) < 6 else FLOOR, UNDER)):
                s.box(x - 0.4, y0, z - 0.4, x + 0.4, y1, z + 0.4, TRIM, "td")
                s.box(x - 0.52, y0, z - 0.52, x + 0.52, y0 + 0.5, z + 0.52, TRIM, "d")
                for drop, grow in ((0.45, 0.24), (0.8, 0.14), (1.3, 0.08)):
                    s.box(x - 0.4 - grow, y1 - drop, z - 0.4 - grow, x + 0.4 + grow, y1 - drop + 0.24, z + 0.4 + grow, TRIM)
    s.box(-6.5, FLOOR, 15.6, 6.5, SLAB, 22.9, WALL)
    s.box(-6.5, SLAB, 22.72, 6.5, SLAB + 0.06, 22.95, WALL)
    for a, b in ((-6.45, -2.75), (-1.85, 1.85), (2.75, 6.45)):
        rail(s, a, b, SLAB, 22.75)
    for sign in (-1, 1):
        for v in (0.08, 0.73, 0.91):
            s.box(sign * 6.42 - 0.02, SLAB + v, 18, sign * 6.42 + 0.02, SLAB + v + 0.045, 22, "metal")
        for k in range(19):
            z = 18.05 + k * 0.215
            s.box(sign * 6.42 - 0.011, SLAB + 0.08, z - 0.011, sign * 6.42 + 0.011, SLAB + 0.75, z + 0.011, "metal", "td")
    # The upper roof slab: white below, a blue-grey edge, and a dark coffer with lamps.
    s.box(-8.2, UNDER, 15.6, 8.2, UNDER + 0.2, 23.9, WALL, "t")
    s.box(-8.35, UNDER + 0.2, 15.6, 8.35, ROOF, 24.05, TRIM)
    s.quad([(-2.0, UNDER - 0.02, 18.2), (2.0, UNDER - 0.02, 18.2), (2.0, UNDER - 0.02, 21.8), (-2.0, UNDER - 0.02, 21.8)], "canopy-dark")
    for x in (-1.2, -0.4, 0.4, 1.2):
        s.box(x - 0.13, UNDER - 0.08, 19.87, x + 0.13, UNDER - 0.03, 20.13, "bulb")
    for x in (-4.6, 0, 4.6):
        s.box(x - 0.16, FLOOR - 0.07, 19.8, x + 0.16, FLOOR - 0.01, 20.12, "bulb")
    s.hip(-7.4, 16.2, 7.4, 22.6, ROOF + 0.12, 2.1, "roof-red", 0.5)
    # The pointed shield on the roof's edge, blue-grey with a pale rim, between low stepped walls.
    for x0, x1, high in ((-2.5, -1.2, 0.55), (1.2, 2.5, 0.55), (-3.9, -2.5, 0.28), (2.5, 3.9, 0.28)):
        s.box(x0, ROOF, 22.2, x1, ROOF + high, 22.6, WALL)
    def shield(half, y0, shoulder, tip, z, material):
        s.quad([(-half, y0, z), (half, y0, z), (half, shoulder, z), (0, tip, z), (-half, shoulder, z)], material)
    shield(1.3, ROOF, ROOF + 2.6, ROOF + 4.3, 22.75, WALL)
    shield(1.08, ROOF, ROOF + 2.5, ROOF + 3.98, 22.77, TRIM)
    s.box(-0.2, ROOF + 0.7, 22.7, 0.2, ROOF + 1.15, 22.8, "timber", "b")
    for a, b in (((1.3, ROOF), (1.3, ROOF + 2.6)), ((1.3, ROOF + 2.6), (0, ROOF + 4.3)), ((0, ROOF + 4.3), (-1.3, ROOF + 2.6)), ((-1.3, ROOF + 2.6), (-1.3, ROOF))):
        s.quad([(a[0], a[1], 22.75), (a[0], a[1], 21.9), (b[0], b[1], 21.9), (b[0], b[1], 22.75)], TRIM)
    s.quad([(1.3, ROOF, 21.9), (-1.3, ROOF, 21.9), (-1.3, ROOF + 2.6, 21.9), (0, ROOF + 4.3, 21.9), (1.3, ROOF + 2.6, 21.9)], TRIM)
    # Doors behind the porch on both floors.
    s.quad([(-8.8, 0, 15.6), (8.8, 0, 15.6), (8.8, HIGH, 15.6), (-8.8, HIGH, 15.6)], WALL)
    for y0, y1 in ((0.45, 3.9), (SLAB, 9.9)):
        for x in (-5.6, -1.9, 1.9, 5.6):
            s.window(x - 1.2, y0, x + 1.2, y1, 15.64, bars=(x - 0.6, x, x + 0.6), rails=(y1 - 0.8,), frame=SHUT, width=0.13)
        s.box(-8.8, y1 + 0.35, 15.6, 8.8, y1 + 0.6, 15.75, TRIM, "b")
    for k in range(3):
        s.box(-7.6, 0, 15.6, 7.6, 0.45 - k * 0.15, 16.9 + k * 0.35, "stone-light", "db")
    return s


# ---- Shared pieces for the schools, the café and the hall ----

def gable(s, p0, p1, depth, eave, rise, tiles, over=1.1, field="wall-cream", trim="maroon", ends=(True, True)):
    """A saddle roof. Its ridge runs back from the middle of the front p0-p1."""
    part, long = Shape(), span(p0, p1)
    mid, x0, x1, z1 = long / 2, -over, long + over, over
    drop = rise * over / mid
    top, low = eave + rise, eave - drop
    back = -depth - (over if ends[1] else 0)
    for lift, material in ((0.16, tiles), (0, "wall-white")):
        left = [(x0, low + lift, back), (x0, low + lift, z1), (mid, top + lift, z1), (mid, top + lift, back)]
        right = [(x1, low + lift, z1), (x1, low + lift, back), (mid, top + lift, back), (mid, top + lift, z1)]
        for q in (left, right):
            part.quad(q if lift else q[::-1], material)
    for z, sign in ((z1, 1), (back, -1)):
        for a, b in (((x0, low), (mid, top)), ((mid, top), (x1, low))):
            q = [(a[0], a[1] - 0.18, z), (b[0], b[1] - 0.18, z), (b[0], b[1] + 0.2, z), (a[0], a[1] + 0.2, z)]
            part.quad(q if sign > 0 else q[::-1], trim)
    for x, sign in ((x0, -1), (x1, 1)):
        q = [(x, low - 0.12, z1), (x, low - 0.12, back), (x, low + 0.18, back), (x, low + 0.18, z1)]
        part.quad(q if sign > 0 else q[::-1], trim)
    part.box(mid - 0.14, top + 0.1, back, mid + 0.14, top + 0.3, z1, tiles)
    for z, sign, on in ((0, 1, ends[0]), (-depth, -1, ends[1])):
        if on:
            q = [(0, eave, z), (long, eave, z), (mid, top, z)]
            part.quad(q if sign > 0 else q[::-1], field)
    put(s, part, p0, p1)


def hipped(s, p0, p1, depth, eave, rise, tiles, over=1.2):
    part = Shape()
    part.hip(0, -depth, span(p0, p1), 0, eave + 0.2, rise, tiles, over)
    put(s, part, p0, p1)


def moved(points, by):
    """The outline pushed outwards by a distance (inwards if negative)."""
    p = points if area(points) < 0 else points[::-1]
    out = []
    for before, here, after in zip(p[-1:] + p[:-1], p, p[1:] + p[:1]):
        a, b = span(before, here), span(here, after)
        u, v = ((here[0] - before[0]) / a, (here[1] - before[1]) / a), ((after[0] - here[0]) / b, (after[1] - here[1]) / b)
        # Outward is to the left of the way we walk round.
        n, m = (-u[1], u[0]), (-v[1], v[0])
        k = by / max(0.3, 1 + n[0] * m[0] + n[1] * m[1])
        out.append((here[0] + (n[0] + m[0]) * k, here[1] + (n[1] + m[1]) * k))
    return out


def slopes(s, points, eave, rise, tiles, over=1.4, run=4.4):
    """One tiled roof over any outline: it climbs from the eaves and is flat on top, out of sight."""
    inner, wall, outer = moved(points, -run), moved(points, 0), moved(points, over)
    low = eave - rise * over / run
    n = len(outer)
    for i in range(n):
        j = (i + 1) % n
        a, b, c, d = outer[i], outer[j], inner[j], inner[i]
        s.quad([(a[0], low + 0.25, a[1]), (b[0], low + 0.25, b[1]), (c[0], eave + rise + 0.25, c[1]), (d[0], eave + rise + 0.25, d[1])], tiles)
        s.quad([(a[0], low, a[1]), (b[0], low, b[1]), (b[0], low + 0.25, b[1]), (a[0], low + 0.25, a[1])], "wall-white")
        c, d = wall[j], wall[i]
        s.quad([(b[0], low, b[1]), (a[0], low, a[1]), (d[0], low, d[1]), (c[0], low, c[1])], "wall-white")
    s.quad([(x, eave + rise + 0.25, z) for x, z in inner], tiles)


def lid(s, points, y, material="stone-light"):
    """A flat top. Points run clockwise as seen from above."""
    s.quad([(x, y, z) for x, z in points][::-1] if area(points) > 0 else [(x, y, z) for x, z in points], material)


def area(points):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:] + points[:1])) / 2


def ring_of(points):
    """Pairs of corners, so that each wall looks outwards."""
    p = points if area(points) < 0 else points[::-1]
    return list(zip(p, p[1:] + p[:1]))


def front(s, p0, p1, top, rows, wall="wall-white", gap=3.6, frame="maroon", base="wall-base", bands=(), post=None, bare=0.6):
    """A wall with rows of windows: (bottom, top, half width, inner bars)."""
    part, long = Shape(), span(p0, p1)
    n = max(1, int((long - bare) / gap)) if long > 2.4 else 0
    step = long / n if n else 0
    holes = [(c - min(h, step / 2 - 0.2), y0, c + min(h, step / 2 - 0.2), y1, bars) for y0, y1, h, bars in rows for c in ((k + 0.5) * step for k in range(n))]
    part.wall(0, 0, long, top, 0, [h[:4] for h in holes], wall, 0.18)
    for x0, y0, x1, y1, bars in holes:
        part.window(x0, y0, x1, y1, -0.18, bars=tuple(x0 + (x1 - x0) * k / (bars + 1) for k in range(1, bars + 1)), rails=(y1 - 0.5,), frame=frame, width=0.07)
        part.box(x0 - 0.08, y0 - 0.1, 0, x1 + 0.08, y0, 0.1, wall, "b")
    if base:
        part.box(0, 0, 0, long, 0.55, 0.06, base, "b")
    for y0, y1, out, material in bands:
        part.box(-0.02, y0, 0, long + 0.02, y1, out, material, "b")
    if post:
        for k in range(n + 1):
            x = min(long - 0.2, max(0.2, k * step))
            part.box(x - 0.2, 0, 0, x + 0.2, top, 0.22, post, "b")
    put(s, part, p0, p1)


# ---- State senior high school 1, between the Tugu and Jalan Kertanegara ----

def school_one():
    s = Shape()
    TOP = 13.2
    # The long side: three rows of wide windows under a brown roof.
    long_rows = [(1.7, 3.6, 1.55, 3), (6.3, 8.2, 1.62, 3), (10.7, 12.4, 1.62, 3)]
    bands = [(4.5, 4.95, 0.3, "wall-white"), (5.4, 5.75, 0.24, "school-green"), (9.1, 9.5, 0.3, "wall-white"), (9.95, 10.25, 0.24, "school-green"), (12.55, 12.8, 0.12, "school-green")]
    a, b, c, d = (-20.4, -83.2), (-14.8, -108.6), (-25.4, -110.9), (-29.4, -92.8)
    e0, f0, g0 = (-34.6, -78.5), (-44.5, -91.0), (-34.3, -99.0)
    front(s, a, b, TOP, long_rows, gap=3.7, bands=bands, post="wall-white")
    front(s, b, c, TOP, [(6.3, 8.2, 0.7, 1)], gap=5)
    front(s, c, d, TOP, long_rows[:3], gap=3.7, bands=bands[:1])
    slopes(s, [a, b, c, d, g0, f0, e0], TOP, 3.2, "roof-brown", 1.6, 4.6)
    # The end that looks at the Tugu: open rooms below and on top, a nearly blank wall between.
    e, f, g = (-34.6, -78.5), (-44.5, -91.0), (-34.3, -99.0)
    part, wide = Shape(), span(e, a)
    lower = [(0.5 + k * 3.75, 0.9, 3.3 + k * 3.75, 3.7) for k in range(4)]
    small = [(3.0, 5.7, 4.1, 7.9), (11.0, 5.7, 12.0, 7.9)]
    gallery = [(0.4, 10.2, 4.6, 12.7), (5.0, 10.2, 9.0, 12.7)]
    part.wall(0, 0, wide, TOP, 0, lower + small, "wall-white", 0.3)
    for h in lower:
        part.window(*h, -0.3, bars=((h[0] + h[2]) / 2,), rails=(h[3] - 0.8,), frame="metal", width=0.09)
    for h in small:
        part.window(*h, -0.3, bars=((h[0] + h[2]) / 2,), rails=(), frame="metal")
        part.box(h[0] - 0.15, h[3] + 0.08, 0, h[2] + 0.15, h[3] + 0.2, 0.4, "wall-white", "b")
    for x0, y0, x1, y1 in gallery:
        part.quad([(x0, y0, 0.02), (x1, y0, 0.02), (x1, y1, 0.02), (x0, y1, 0.02)], "room")
        for v in (0.35, 0.65, 0.95):
            part.box(x0, y0 + v, 0.02, x1, y0 + v + 0.05, 0.1, "metal", "b")
    part.box(-0.05, 8.7, 0, wide + 0.05, 9.7, 0.28, "school-green", "b")
    part.box(-0.05, 3.9, 0, wide + 0.05, 4.15, 0.5, "metal", "b")
    for x in (0.3, 5.0, 9.9, wide - 0.4):
        part.box(x - 0.34, 0, 0, x + 0.34, 9.6, 0.42, "wall-white", "b")
        part.box(x - 0.52, 9.6, 0, x + 0.52, 10.0, 0.62, "brick-red", "b")
        part.box(x - 0.42, 10.0, 0, x + 0.42, 10.18, 0.5, "brick-red", "b")
    part.box(11.6, 11.3, 0.0, 12.4, 11.7, 0.03, "stone-light", "b")
    put(s, part, e, a)
    # Towards the yard: galleries with a rail on every floor.
    part, wide = Shape(), span(f, e)
    part.quad([(0, 0, -1.8), (wide, 0, -1.8), (wide, TOP, -1.8), (0, TOP, -1.8)], "wall-cream")
    for y in (0.0, 4.6, 9.2):
        for k in range(4):
            m = (k + 0.5) * wide / 4
            part.window(m - 1.3, y + 1.0, m + 0.2, y + 2.9, -1.77, bars=(m - 0.55,), frame="metal")
            part.box(m + 0.5, y + 0.1, -1.8, m + 1.4, y + 2.9, -1.74, "timber", "b")
        if y:
            part.box(0, y - 0.35, -1.8, wide, y + 0.1, 0.1, "wall-white")
            part.box(0, y - 0.2, 0.1, wide, y + 0.12, 0.16, "school-green", "b")
            for v in (0.4, 0.7, 1.0):
                part.box(0, y + v, 0.0, wide, y + v + 0.05, 0.05, "metal")
    for k in range(5):
        x = min(wide - 0.3, max(0.3, k * wide / 4))
        part.box(x - 0.3, 0, -0.35, x + 0.3, TOP, 0.2, "wall-white", "td")
        part.box(x - 0.42, 8.4, -0.4, x + 0.42, 8.8, 0.32, "brick-red")
    put(s, part, f, e)
    front(s, g, f, TOP, long_rows, gap=4)
    front(s, d, g, TOP, [])
    lid(s, [a, e, f, g, d], TOP, "wall-white")
    return [s.object("one")]


# ---- The old school of 1931 behind the fence: single-storey wings under high tiled roofs ----

def old_school():
    s = Shape()
    EAVE = 4.7
    rows = [(1.1, 3.5, 1.1, 3)]
    outline = [(-70.9, -63.7), (-79.7, -76.0), (-91.8, -92.8), (-83.5, -98.8), (-61.8, -114.6), (-40.7, -85.1), (-49.2, -78.9), (-58.3, -91.6), (-71.5, -82.0), (-62.6, -69.7)]
    for p0, p1 in ring_of(outline):
        front(s, p0, p1, EAVE, rows, gap=3.4, frame="wall-white", base="maroon", bands=[(3.9, 4.15, 0.08, "wall-white")])
    lid(s, outline, EAVE, "wall-white")
    gable(s, (-70.9, -63.7), (-62.6, -69.7), 36.0, EAVE, 5.4, "roof-brown", 1.3, "wall-olive")
    gable(s, (-49.2, -78.9), (-40.7, -85.1), 36.2, EAVE, 5.4, "roof-brown", 1.3, "school-green")
    # The wing that ties both together.
    part = Shape()
    wide, deep = 27.0, 15.6
    part.hip(0, -deep, wide, 0, EAVE + 0.2, 5.3, "roof-brown", 0.6)
    put(s, part, (-79.0, -76.6), (-57.2, -92.5))
    # A dark board with the first school's name closes its wing.
    p0, p1 = (-49.2, -78.9), (-40.7, -85.1)
    part = Shape()
    part.box(0.6, 0.6, 0.1, span(p0, p1) - 0.6, 4.5, 0.32, "school-green", "b")
    put(s, part, p0, p1)
    f = math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0])
    m = ((p0[0] + p1[0]) / 2 + math.sin(f) * 0.34, (p0[1] + p1[1]) / 2 + math.cos(f) * 0.34)
    return [s.object("old"), lettering("SMA NEGERI 1", 1.0, (m[0], 2.9, m[1]), 0, "letters", facing=f), lettering("MALANG", 1.0, (m[0], 1.7, m[1]), 0, "letters", facing=f)]


# ---- State senior high school 4, on the corner of Jalan Suropati ----

def school_four():
    s = Shape()
    EAVE = 7.7
    a, b, c, d = (-77.7, -41.6), (-75.6, -52.1), (-93.8, -55.8), (-95.9, -45.3)
    # The gabled front: brown timbers, two rows of wide windows.
    part, wide = Shape(), span(a, b)
    upper = [(0.9, 5.3, 3.9, 7.0), (4.5, 5.3, 6.9, 7.0), (7.5, 5.3, wide - 0.9, 7.0)]
    lower = [(0.9, 1.0, 3.9, 3.3), (4.5, 0.2, 6.9, 3.3), (7.5, 1.0, wide - 0.9, 3.3)]
    part.wall(0, 0, wide, EAVE, 0, upper + lower, "wall-white", 0.2)
    for h in upper + lower:
        part.window(*h, -0.2, bars=(h[0] + (h[2] - h[0]) / 3, h[0] + (h[2] - h[0]) * 2 / 3), rails=(h[1] + 0.75,), frame="metal")
    for x in (0.25, 4.2, 7.2, wide - 0.25):
        part.box(x - 0.16, 4.1, 0, x + 0.16, EAVE, 0.16, "maroon", "b")
    part.box(-0.1, 3.8, 0, wide + 0.1, 4.2, 0.9, "wall-white", "b")
    for x in (2.0, 8.4):
        part.box(x, 4.3, 0.1, x + 0.9, 4.9, 0.5, "wall-white", "b")
        part.quad([(x + 0.08, 4.36, 0.51), (x + 0.6, 4.36, 0.51), (x + 0.6, 4.84, 0.51), (x + 0.08, 4.84, 0.51)], "stone-light")
    put(s, part, a, b)
    # Boards stand upright in the gable.
    part, mid = Shape(), wide / 2
    for k in range(1, 22):
        x = k * wide / 22
        part.box(x - 0.02, EAVE + 0.02, 0, x + 0.02, EAVE + 4.1 * (1 - abs(x - mid) / mid) - 0.06, 0.04, "wall-olive", "b")
    put(s, part, a, b)
    side = [(4.9, 6.6, 1.0, 1), (1.2, 3.2, 1.0, 1)]
    front(s, d, a, EAVE, side, gap=3.6, frame="timber", bands=[(3.85, 4.1, 0.14, "wall-white")])
    front(s, b, c, EAVE, side, gap=3.6)
    front(s, c, d, EAVE, [], gap=5)
    gable(s, a, b, 18.6, EAVE, 4.1, "roof-tile-old", 1.3, "wall-olive")
    # Behind it a taller house, its gable end above the first roof.
    e, f, g, h = (-97.2, -44.8), (-94.8, -56.4), (-119.7, -61.4), (-122.0, -49.9)
    tall = [(5.9, 7.7, 0.8, 1), (1.3, 3.4, 0.9, 1)]
    for p0, p1 in ((e, f), (f, g), (g, h), (h, e)):
        front(s, p0, p1, 9.2, tall, gap=4.2, frame="timber", bands=[(4.6, 4.85, 0.16, "wall-white"), (8.6, 8.8, 0.1, "maroon")])
    gable(s, e, f, 25.4, 9.2, 4.2, "roof-tile-old", 1.4, "wall-cream")
    arm = [(-106.2, -58.7), (-100.6, -86.3), (-101.1, -92.6), (-110.6, -93.2), (-117.1, -60.9)]
    for p0, p1 in ring_of(arm):
        front(s, p0, p1, 8.2, [(1.3, 3.4, 1.1, 2), (5.3, 7.2, 1.1, 2)], gap=3.6, bands=[(4.0, 4.3, 0.2, "wall-white")])
    gable(s, (-117.1, -60.9), (-106.2, -58.7), 32.8, 8.2, 3.6, "roof-tile-old", 0.9, "wall-cream")
    # The house in the middle of the yard: white, with a planted terrace on its roof.
    core = [(-101.0, -92.6), (-95.6, -97.0), (-83.6, -80.6), (-91.0, -75.2), (-100.6, -86.2)]
    for p0, p1 in ring_of(core):
        front(s, p0, p1, 8.6, [(1.0, 3.6, 1.2, 2), (5.2, 7.2, 1.0, 2)], gap=3.2, bands=[(4.0, 4.5, 0.8, "wall-white"), (7.9, 8.1, 0.12, "maroon")])
    lid(s, core, 8.0)
    part, wide = Shape(), span(core[3], core[2])
    part.box(0.6, 8.6, -6, wide - 0.6, 11.2, -2.4, "wall-white", "d")
    for k in range(4):
        part.box(0.4 + k * (wide - 1.2) / 3, 8.6, -0.5, 0.8 + k * (wide - 1.2) / 3, 10.9, -0.1, "wall-white", "d")
        for j in range(3):
            plants.plant("shrub", *along(core[3], core[2], 1.2 + k * 2.1 + j * 0.5, 8.5, -0.45), 0.55 + 0.1 * (j % 2), plants.MIXED)
    part.box(0.2, 10.9, -6.2, wide - 0.2, 11.15, 0.2, "wall-white")
    put(s, part, core[3], core[2])
    # The rounded stair tower beside the gabled house.
    s.spin([(2.2, 0), (2.2, 9.6), (0, 9.6)], "wall-white", -89.8, -60.4, 20)
    for y in (4.6, 6.0, 7.4):
        s.spin([(2.22, y), (2.22, y + 0.75)], "glass", -89.8, -60.4, 20)
    return [s.object("four")]


# ---- The café on the other corner. In the game it has a name of our own. ----

def cafe():
    s = Shape()
    a, b, c, d = (-102.6, 1.0), (-101.2, -6.4), (-105.6, -11.4), (-107.9, -0.2)
    part, wide = Shape(), span(a, b)
    ground = [(0.4, 0.15, 2.4, 2.9), (2.8, 0.15, 4.8, 2.9), (5.2, 0.15, wide - 0.4, 2.9)]
    part.wall(0, 0, wide, 6.7, 0, ground + [(0.5, 3.6, wide - 0.5, 6.0)], "timber-dark", 0.25)
    for h in ground:
        part.window(*h, -0.25, bars=((h[0] + h[2]) / 2,), rails=(2.3,), frame="timber-dark", width=0.09)
        part.quad([(h[0] + 0.1, 2.3, -0.2), (h[2] - 0.1, 2.3, -0.2), (h[2] - 0.1, 2.8, -0.2), (h[0] + 0.1, 2.8, -0.2)], "lamp-warm")
    part.quad([(0.5, 3.6, -0.25), (wide - 0.5, 3.6, -0.25), (wide - 0.5, 6.0, -0.25), (0.5, 6.0, -0.25)], "room")
    # The upper balcony of dark timber, with a pale valance and a strip of leaves.
    part.box(-0.4, 3.15, 0, wide + 0.4, 3.4, 2.4, "timber-dark")
    part.box(-0.4, 6.35, 0, wide + 0.4, 6.5, 2.7, "metal")
    part.box(-0.4, 5.75, 2.55, wide + 0.4, 6.35, 2.62, "wall-cream")
    for x in (-0.3, wide / 2, wide + 0.3):
        part.box(x - 0.08, 0, 2.2, x + 0.08, 6.4, 2.36, "timber-dark", "td")
    for y in (3.55, 3.8, 4.05, 4.3):
        part.box(-0.4, y, 2.3, wide + 0.4, y + 0.09, 2.36, "timber-dark")
    r = random.Random(5)
    for k in range(26):
        plants.plant("tuft", *along(a, b, -0.3 + k * (wide + 0.6) / 25, 4.2 + r.uniform(-0.08, 0.08), 2.42), r.uniform(0.75, 1.05))
    for k in range(5):
        part.box(0.4 + k * wide / 5, 2.75, 2.2, 0.55 + k * wide / 5, 2.95, 2.35, "bulb")
    part.box(0.6, 2.45, 2.36, wide - 0.6, 3.1, 2.44, "metal")
    put(s, part, a, b)
    plain = [(0.8, 2.6, 0.5, 1), (4.2, 5.6, 0.45, 1)]
    for p0, p1 in ((b, c), (c, d), (d, a)):
        front(s, p0, p1, 6.7, plain, gap=3.4, frame="metal")
    lid(s, [a, b, c, d], 6.7)
    # The white house behind it, with outdoor units along its wall.
    e = [(-112.4, 6.8), (-110.2, -3.6), (-116.4, -5.0), (-118.6, 5.5)]
    for p0, p1 in ring_of(e):
        front(s, p0, p1, 7.0, plain, gap=2.9, frame="metal", bands=[(3.4, 3.55, 0.1, "wall-white"), (6.6, 7.0, 0.35, "wall-white")])
    lid(s, e, 6.9)
    part = Shape()
    for k, y in ((1.0, 4.4), (3.4, 4.4), (6.2, 3.8), (8.2, 4.4)):
        part.box(k, y, 0.05, k + 0.85, y + 0.6, 0.42, "wall-white", "b")
        part.quad([(k + 0.08, y + 0.06, 0.43), (k + 0.55, y + 0.06, 0.43), (k + 0.55, y + 0.54, 0.43), (k + 0.08, y + 0.54, 0.43)], "stone-light")
    put(s, part, e[0], e[1])
    f = math.atan2(-(b[1] - a[1]), b[0] - a[0])
    m = [(a[k] + b[k]) / 2 + (math.sin(f), math.cos(f))[k] * 2.46 for k in (0, 1)]
    for t in PLAN["tables"]:
        x, z = t["x"], t["z"]
        s.spin([(0.03, 0), (0.03, 2.7)], "metal", x, z, 6)
        s.spin([(1.55, 2.15), (0.05, 2.75), (0, 2.78)], "umbrella", x, z, 8)
        s.spin([(0.05, 2.72), (1.55, 2.13)], "umbrella", x, z, 8)
        s.spin([(0.42, 0.74), (0.42, 0.78), (0, 0.78)], "timber", x, z, 12)
        for k in range(3):
            q = k * 2.1 + x
            s.spin([(0.2, 0), (0.2, 0.45), (0, 0.45)], "timber-dark", x + 0.85 * math.sin(q), z + 0.85 * math.cos(q), 8)
    return [s.object("cafe"), lettering("KOPI TEDUH", 0.55, (m[0], 2.57, m[1]), 0, "lamp-warm", facing=f)]


# ---- The hall of the army command ----

def hall():
    s = Shape()
    # Across the front (towards the left as you face it) and along the axis to the Tugu.
    at = lambda p, q: (p * 0.485 + q * 0.875, p * 0.875 - q * 0.485)
    f = math.atan2(0.875, -0.485)
    EAVE, RISE, FRONT = 5.4, 7.4, -98.3
    p0, p1 = at(13.0, FRONT), at(-12.6, FRONT)
    part, wide = Shape(), span(p0, p1)
    mid = wide / 2
    doors = [(mid - 4.3, 0.75, mid - 2.0, 3.5), (mid - 1.2, 0.75, mid + 1.2, 3.5), (mid + 2.0, 0.75, mid + 4.3, 3.5)]
    part.wall(0, 0, wide, EAVE, 0, doors, "wall-white", 0.3)
    for h in doors:
        part.window(*h, -0.3, bars=(h[0] + 0.6, (h[0] + h[2]) / 2, h[2] - 0.6), rails=(2.8,), frame="timber", width=0.1)
    # Rubble stone on both sides.
    r = random.Random(3)
    for a, b in ((0, mid - 5.2), (mid + 5.2, wide)):
        part.box(a, 0, 0, b, 4.0, 0.12, "rubble", "b")
        y = 0.0
        while y < 3.9:
            x, high = a, r.uniform(0.2, 0.32)
            while x < b - 0.1:
                w = min(b - x, r.uniform(0.3, 0.75))
                part.box(x + 0.02, y + 0.02, 0.1, x + w - 0.02, min(4.0, y + high) - 0.02, 0.12 + r.uniform(0.02, 0.07), r.choice(("rubble", "rubble", "stone-light", "wall-base")), "b")
                x += w
            y += high
    # The gable: courses of dark joints that step up to the ridge, green boards in the middle.
    rise = lambda x: EAVE + RISE * (1 - abs(x - mid) / mid)
    k, y = 0, 5.9
    while y < EAVE + RISE - 0.9:
        reach = mid * (1 - (y + 0.45 - EAVE) / RISE) - 0.9
        for sign in (-1, 1):
            inner = 5.6 if y < 8.3 else 2.4 if y < 10.2 else 0.0
            x = inner + (0.45 if k % 2 else 0)
            while x + 0.9 < reach:
                x0, x1 = sorted((mid + sign * x, mid + sign * (x + 0.95)))
                part.box(x0, y, 0, x1, y + 0.05, 0.05, "stone", "b")
                part.box(x0, y, 0, x0 + 0.05, y + 0.42, 0.05, "stone", "b")
                x += 1.25
        y += 0.42
        k += 1
    part.box(mid - 5.2, 6.1, 0, mid + 5.2, 8.0, 0.14, "army-green", "b")
    part.box(mid - 2.1, 8.0, 0, mid + 2.1, 9.8, 0.14, "army-green", "b")
    # A flat white canopy on slim columns, over three steps.
    part.box(-1.2, 4.15, 0, wide + 0.4, 4.6, 3.2, "wall-white")
    for x in (0.4, mid - 5.0, mid - 1.6, mid + 1.6, mid + 5.0, wide - 0.6):
        part.box(x - 0.17, 0.4, 2.5, x + 0.17, 4.15, 2.85, "wall-white", "td")
    for k in range(3):
        part.box(0.2, 0, 0, wide - 0.2, 0.45 - k * 0.15, 3.3 + k * 0.4, "stone-light", "db")
    put(s, part, p0, p1)
    gable(s, p0, p1, 34.6, EAVE, RISE, "roof-slate", 1.6, "wall-white", "stone")
    for a, b in ((at(-12.6, FRONT), at(-12.6, FRONT - 34.6)), (at(-12.6, FRONT - 34.6), at(13, FRONT - 34.6)), (at(13, FRONT - 34.6), at(13, FRONT))):
        front(s, a, b, EAVE, [(1.4, 3.6, 0.9, 2)], gap=4.4, frame="wall-white", base="rubble")
    # Low white rooms to the right of the hall.
    low = [at(-12.6, -102.3), at(-24.8, -102.3), at(-24.8, -110.2), at(-24.0, -126.0), at(-12.6, -126.0)]
    for a, b in ring_of(low):
        front(s, a, b, 4.3, [(1.2, 3.1, 1.1, 2)], gap=3.6, frame="wall-white", bands=[(3.7, 4.0, 1.1, "wall-white")])
    lid(s, low, 4.2, "wall-white")
    # The long house at the back, under a pale green metal roof.
    g, h, i, j = (-109.3, 19.0), (-118.6, 17.0), (-126.9, 55.9), (-117.6, 57.9)
    for a, b in ((h, i), (i, j), (j, g), (g, h)):
        front(s, a, b, 7.4, [(1.3, 3.3, 1.0, 2), (4.9, 6.6, 1.0, 2)], "wall-cream", gap=3.8, frame="wall-white")
    gable(s, g, h, 39.8, 7.4, 2.9, "roof-olive", 1.0, "wall-cream", "wall-white")
    text = []
    for body, size, y in (("SKODAM V / BRAWIJAYA", 0.92, 6.4), ("AULA", 0.92, 7.35)):
        m = at(0.2, FRONT + 0.2)
        text.append(lettering(body, size, (m[0], y, m[1]), 0, "stone", 0.012, facing=f))
    return [s.object("hall"), *text]


# ---- Fences, gates and yards ----

def shorten(points, long):
    """Cuts a line into pieces of about the same length."""
    out = []
    for a, b in zip(points, points[1:]):
        n = max(1, round(span(a, b) / long))
        out += [((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n), (a[0] + (b[0] - a[0]) * (k + 1) / n, a[1] + (b[1] - a[1]) * (k + 1) / n)) for k in range(n)]
    return out


def council_panel(long, ends):
    """Black plaster: a high foot, balusters with round-ended openings, a coping and stepped posts."""
    p = Shape()
    p.box(0, 0, -0.19, long, 1.0, 0.19, "fence-black", "d")
    p.box(0, 0.86, -0.25, long, 1.0, 0.25, "fence-black")
    n = max(2, round((long - 0.7) / 0.52))
    x0, step = 0.36, (long - 0.72) / n
    lo, hi = 1.0, 2.05
    for face, sign in ((0.13, 1), (-0.13, -1)):
        for k in range(n):
            a, b = x0 + k * step, x0 + (k + 1) * step
            m, w = (a + b) / 2, step * 0.27
            arch = lambda y, up: [(m + w * math.cos(t) * (1 if up else -1), y + w * math.sin(t) * (1 if up else -1)) for t in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4, math.pi)]
            top, low = arch(hi - 0.32, True), arch(lo + 0.32, False)
            for poly in (
                [(a, lo), (m, lo), low[2], low[1], low[0], top[4], top[3], top[2], (m, hi), (a, hi)],
                [(m, lo), (b, lo), (b, hi), (m, hi), top[2], top[1], top[0], low[4], low[3], low[2]],
            ):
                q = [(x, y, face) for x, y in poly]
                p.quad(q if sign > 0 else q[::-1], "fence-black")
            if sign > 0:
                rim = low + top
                for (xa, ya), (xb, yb) in zip(rim, rim[1:] + rim[:1]):
                    p.quad([(xb, yb, 0.13), (xa, ya, 0.13), (xa, ya, -0.13), (xb, yb, -0.13)], "fence-black")
    p.box(0, hi, -0.2, long, hi + 0.16, 0.2, "fence-black")
    p.box(0, hi + 0.16, -0.13, long, hi + 0.26, 0.13, "fence-black")
    # White and black blocks along the foot.
    for k in range(max(1, int(long / 0.5))):
        p.box(k * 0.5, 0, 0.19, min(long, k * 0.5 + 0.5), 0.17, 0.27, "wall-white" if k % 2 else "fence-black", "b")
    for x in ((0, long) if ends else (0,)):
        council_post(p, x)
    return p


def council_post(p, x):
    p.box(x - 0.34, 0, -0.34, x + 0.34, 2.2, 0.34, "fence-black", "td")
    for w, y0, y1 in ((0.42, 2.2, 2.32), (0.5, 2.32, 2.46), (0.38, 2.46, 2.56), (0.24, 2.56, 2.64), (0.42, 0, 1.0)):
        p.box(x - w, y0, -w, x + w, y1, w, "fence-black", "" if y0 else "d")


def council_gate(wide):
    """Two stepped posts like a small temple gate, and iron leaves swung inwards."""
    p = Shape()
    for sign in (-1, 1):
        x = sign * wide / 2
        for w, y0, y1 in ((0.62, 0, 0.9), (0.5, 0.9, 2.5), (0.6, 2.5, 2.66), (0.7, 2.66, 2.84), (0.56, 2.84, 3.05), (0.62, 3.05, 3.2), (0.46, 3.2, 3.4), (0.5, 3.4, 3.54), (0.34, 3.54, 3.74), (0.38, 3.74, 3.86), (0.22, 3.86, 4.0)):
            p.box(x - w, y0, -w, x + w, y1, w, "fence-black", "" if y0 else "d")
        p.spin([(0.1, 4.0), (0.24, 4.14), (0.2, 4.32), (0.06, 4.55), (0, 4.7)], "fence-black", x, 0, 8)
        leaf(p, x - sign * 0.55, sign, 2.9, 1.95, "metal")
    return p


# ---- The city hall's forecourt: fence, gates, guards' rooms, billboard and planters ----

LOW_WALL, HIGH_WALL = 1.22, 2.06


def hall_panel(long, rise, ends):
    """Black plaster with tall round-ended slots. Beside a gate its top sweeps up."""
    p = Shape()
    ease = lambda t: t * t * (3 - 2 * t)
    def top(x):
        t = x / long
        return LOW_WALL if not rise else LOW_WALL + (HIGH_WALL - LOW_WALL) * ease(max(0, min(1, (t if rise > 0 else 1 - t) * 1.25 - 0.2)))
    n = max(2, round((long - 0.4) / (0.46 if rise else 0.36)))
    step = long / n
    w, lo = (0.085, 0.62) if rise else (0.07, 0.56)
    for k in range(n):
        a, b = k * step, (k + 1) * step
        m, hi = (a + b) / 2, min(top(a), top(b)) - 0.26
        turn = [math.pi * i / 4 for i in range(5)]
        up = [(m + w * math.cos(t), hi - w + w * math.sin(t)) for t in turn]
        low = [(m - w * math.cos(t), lo + w - w * math.sin(t)) for t in turn]
        for face, sign in ((0.13, 1), (-0.13, -1)):
            for poly in ([(a, 0.3), (m, 0.3), low[2], low[1], low[0], up[4], up[3], up[2], (m, top(m)), (a, top(a))],
                         [(m, 0.3), (b, 0.3), (b, top(b)), (m, top(m)), up[2], up[1], up[0], low[4], low[3], low[2]]):
                q = [(x, y, face) for x, y in poly]
                p.quad(q if sign > 0 else q[::-1], "fence-black")
        rim = low + up
        for (xa, ya), (xb, yb) in zip(rim, rim[1:] + rim[:1]):
            p.quad([(xb, yb, 0.13), (xa, ya, 0.13), (xa, ya, -0.13), (xb, yb, -0.13)], "fence-black")
        # The coping follows the sweep.
        for c, d in ((a, m), (m, b)):
            for lift, out in ((0.0, 0.2), (0.09, 0.15)):
                y0, y1 = top(c) + lift, top(d) + lift
                p.quad([(c, y0 + 0.09, out), (d, y1 + 0.09, out), (d, y1 + 0.09, -out), (c, y0 + 0.09, -out)], "fence-black")
                for sign in (1, -1):
                    q = [(c, y0, out * sign), (d, y1, out * sign), (d, y1 + 0.09, out * sign), (c, y0 + 0.09, out * sign)]
                    p.quad(q if sign > 0 else q[::-1], "fence-black")
                p.quad([(c, y0, -out), (d, y1, -out), (d, y1, out), (c, y0, out)], "fence-black")
    for out, y in ((0.3, 0.18), (0.22, 0.32)):
        p.box(0, 0, -out, long, y, out, "fence-black", "d")
    for x in ((0, long) if ends else (0,)):
        if rise and (x == 0) == (rise < 0):
            continue
        for w, y0, y1 in ((0.3, 0, 0.42), (0.22, 0.42, 1.36), (0.29, 1.36, 1.44), (0.33, 1.44, 1.54), (0.22, 1.54, 1.62)):
            p.box(x - w, y0, -w, x + w, y1, w, "fence-black", "" if y0 else "d")
        p.spin([(0.2, 1.62), (0.12, 1.7), (0, 1.74)], "fence-black", x, 0, 8)
    return p


def hall_gate(wide):
    """Two heavy piers with tops stacked like a small temple, and tall iron leaves swung open."""
    p = Shape()
    for sign in (-1, 1):
        x = sign * wide / 2
        for w, y0, y1 in ((0.78, 0, 0.16), (0.7, 0.16, 0.34), (0.62, 0.34, 0.56), (0.48, 0.56, 1.98), (0.54, 1.98, 2.06), (0.62, 2.06, 2.14), (0.72, 2.14, 2.24), (0.8, 2.24, 2.36), (0.66, 2.36, 2.44),
                          (0.5, 2.44, 2.54), (0.4, 2.54, 2.68), (0.5, 2.68, 2.76), (0.56, 2.76, 2.84), (0.4, 2.84, 2.92), (0.3, 2.92, 3.02), (0.38, 3.02, 3.09), (0.42, 3.09, 3.15), (0.26, 3.15, 3.22)):
            p.box(x - w, y0, -w, x + w, y1, w, "fence-black", "" if y0 else "d")
        # Raised frames on the faces of the pier.
        for face in range(4):
            c, d = math.cos(face * math.pi / 2), math.sin(face * math.pi / 2)
            at = lambda u, y, w: (x + u * c + w * d, y, -u * d + w * c)
            for u0, y0, u1, y1 in ((-0.36, 0.7, 0.36, 0.76), (-0.36, 1.78, 0.36, 1.84), (-0.36, 0.76, -0.3, 1.78), (0.3, 0.76, 0.36, 1.78)):
                p.quad([at(u0, y0, 0.5), at(u1, y0, 0.5), at(u1, y1, 0.5), at(u0, y1, 0.5)], "fence-slate")
            if face % 2 == 0:
                # A plain green shield; the city's own arms are not copied.
                shield = [(-0.15, 1.44), (-0.12, 1.2), (0, 1.1), (0.12, 1.2), (0.15, 1.44), (0, 1.52)]
                p.quad([at(u, y, 0.51) for u, y in shield], "wall-white")
                p.quad([at(u * 0.8, 1.32 + (y - 1.32) * 0.8, 0.516) for u, y in shield], "army-green")
        p.spin([(0.16, 3.22), (0.25, 3.32), (0.22, 3.46), (0.08, 3.6), (0.05, 3.68), (0, 3.74)], "fence-black", x, 0, 10)
        leaf(p, x - sign * 0.5, sign, 3.7, 2.15, "metal", 1.42)
    return p


def curls(p, x0, x1, y, z, material="metal"):
    """A crest of iron scrolls between two points."""
    n = max(1, round((x1 - x0) / 0.8))
    w = (x1 - x0) / n
    for k in range(n):
        m = x0 + (k + 0.5) * w
        for side in (-1, 1):
            line = [(m + side * w * (0.24 + 0.2 * (1 - t / 14) * math.cos(t * 0.62)), y + 0.2 + 0.2 * (1 - t / 14) * math.sin(t * 0.62)) for t in range(12)]
            for (xa, ya), (xb, yb) in zip(line, line[1:]):
                d = math.hypot(xb - xa, yb - ya) or 1
                nx, ny = -(yb - ya) / d * 0.014, (xb - xa) / d * 0.014
                q = [(xa - nx, ya - ny, z), (xb - nx, yb - ny, z), (xb + nx, yb + ny, z), (xa + nx, ya + ny, z)]
                p.quad(q, material), p.quad(q[::-1], material)


def guard_room(wide, deep):
    """White, with blue pictures beside the window and two red roofs."""
    p = Shape()
    x, z = wide / 2, deep / 2
    p.box(-x, 0, -z, x, 0.42, z, "wall-base", "d")
    p.box(-x + 0.05, 0.42, -z + 0.05, x - 0.05, 2.85, z - 0.05, "wall-white", "d")
    for a, b in ((-x, -x + 0.24), (x - 0.24, x)):
        for c, d in ((-z, -z + 0.24), (z - 0.24, z)):
            p.box(a, 0.42, c, b, 2.85, d, "wall-white", "d")
    p.window(-0.55, 0.95, 0.55, 2.15, z - 0.03, bars=(0,), rails=(1.8,), frame="metal")
    for side in (-1, 1):
        a, b = sorted((side * 0.8, side * (x - 0.36)))
        p.box(a, 0.95, z - 0.05, b, 2.15, z + 0.0, "wall-white", "b")
        p.quad([(a + 0.06, 1.0, z + 0.01), (b - 0.06, 1.0, z + 0.01), (b - 0.06, 2.1, z + 0.01), (a + 0.06, 2.1, z + 0.01)], "gate-blue")
        m, h = (a + b) / 2, (b - a) * 0.34
        p.quad([(m - h, 1.55, z + 0.016), (m, 1.55 - h, z + 0.016), (m + h, 1.55, z + 0.016), (m, 1.55 + h, z + 0.016)], "wall-white")
        # A vent above, a door at the end.
        p.box(m - 0.1, 2.35, z - 0.05, m + 0.1, 2.6, z - 0.02, "stone", "b")
    q = -z + 0.8
    p.quad([(-x + 0.03, 0.42, q - 0.45), (-x + 0.03, 0.42, q + 0.45), (-x + 0.03, 2.35, q + 0.45), (-x + 0.03, 2.35, q - 0.45)], "timber-dark")
    p.hip(-x, -z, x, z, 2.95, 0.95, "roof-tile", 0.75)
    p.box(-x * 0.56, 3.35, -z * 0.42, x * 0.56, 3.95, z * 0.42, "wall-white", "d")
    p.hip(-x * 0.56, -z * 0.42, x * 0.56, z * 0.42, 3.98, 0.85, "roof-tile", 0.62)
    p.spin([(0.1, 4.7), (0.13, 4.92), (0.04, 5.1), (0, 5.22)], "roof-tile", 0, 0, 8)
    return p


def billboard(wide):
    """A poster on a white arch. The picture is ours: a hill, a sun and a road."""
    p = Shape()
    w = wide / 2
    for side in (-1, 1):
        a, b = sorted((side * 1.5, side * 2.3))
        p.box(a, 0, -0.32, b, 3.0, 0.32, "wall-white", "d")
    p.box(-2.3, 2.5, -0.32, 2.3, 3.0, 0.32, "wall-white")
    lo, hi = 3.0, 7.0
    p.box(-w - 0.14, lo, -0.2, w + 0.14, hi + 0.14, 0.2, "wall-white")
    for z, s in ((0.21, 1), (-0.21, -1)):
        def face(points, material, step):
            q = [(x, y, z + s * step * 0.006) for x, y in points]
            p.quad(q if s > 0 else q[::-1], material)
        face([(-w, lo + 0.14), (w, lo + 0.14), (w, hi), (-w, hi)], "gate-blue", 0)
        sun = [(1.35 + 0.62 * math.cos(k * math.tau / 20), 5.75 + 0.62 * math.sin(k * math.tau / 20)) for k in range(20)]
        face(sun, "sign-gold", 1)
        face([(-w, lo + 0.14), (w, lo + 0.14), (w, 4.3), (1.7, 5.0), (0.9, 4.5), (-0.4, 5.7), (-1.5, 4.7), (-w, 5.1)], "trim-blue", 2)
        face([(-w, lo + 0.14), (w, lo + 0.14), (w, 3.9), (0.6, 4.2), (-w, 3.75)], "sign-green", 3)
        face([(-0.7, lo + 0.14), (0.9, lo + 0.14), (0.45, 3.7), (0.3, 4.1), (0.2, 4.1), (0.12, 3.7)], "wall-white", 4)
    return p


def kerb_blocks(s, points, high=0.2, wide=0.16, closed=True):
    """Kerb stones painted white and black in turn. Points in game coordinates."""
    k = 0
    for a, b in zip(points, points[1:] + (points[:1] if closed else [])):
        n = max(1, round(span(a, b) / 0.55))
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            q = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in (t0, t1)]
            p = Shape()
            p.box(0, 0, -wide / 2, span(*q), high, wide / 2, "wall-white" if k % 2 else "fence-black", "d")
            put(s, p, *q)
            k += 1


def hall_yard():
    """Everything between the city hall and its fence that is built, not planted."""
    h = PLAN["hall"]
    s, r = Shape(), random.Random(12)
    f = h["facing"]
    world = lambda x, z: (h["x"] + x * math.cos(f) + z * math.sin(f), h["z"] - x * math.sin(f) + z * math.cos(f))
    for g in h["guards"]:
        spot(s, guard_room(g["wide"], g["deep"]), world(g["x"], g["z"]), f + g["turn"])
    b = h["billboard"]
    spot(s, billboard(b["wide"]), world(b["x"], b["z"]), f + b["turn"])
    kerb_blocks(s, [world(*p) for p in h["lawn"]])
    i = h["island"]
    circle = [(i["x"] + i["radius"] * math.sin(k * math.tau / 18), i["z"] + i["radius"] * math.cos(k * math.tau / 18)) for k in range(18)]
    kerb_blocks(s, circle, 0.24, 0.2)
    # Raised beds at the foot of the wings, behind a low white wall.
    for line in h["terraces"]:
        a, b = (world(*p) for p in line)
        long = span(a, b)
        p = Shape()
        p.box(0, 0, -0.16, long, 0.55, 0, "wall-white", "bd")
        p.box(-0.05, 0.55, -0.24, long + 0.05, 0.63, 0.06, "wall-white")
        for x in (0, long):
            p.box(x - 0.09, 0, -2.2, x + 0.09, 0.6, 0, "wall-white", "d")
        p.box(0.09, 0.3, -2.2, long - 0.09, 0.5, -0.16, "leaf", "dfblr")
        put(s, p, a, b)
        for k in range(int(long / 0.62)):
            x = 0.5 + k * 0.62
            q = along(a, b, x, 0.5, -0.5)
            plants.plant("tuft", *q, r.uniform(0.9, 1.3), ["#a85a72", "#c08a2e", "#9c9a34", "#7d2430"])
            if k % 3 == 1:
                plants.plant("shrub", *along(a, b, x, 0.5, -1.35), r.uniform(0.55, 0.95), plants.MIXED)
            if k % 7 == 3:
                plants.plant("cycad", *along(a, b, x, 0.5, -1.2), r.uniform(0.8, 1.1), plants.GREEN)
    # The hotel's planters: rough stone walls with red leaves.
    for points in h["planters"]:
        points = [(p["x"], p["z"]) for p in points]
        s.quad([(x, 0.5, z) for x, z in (points if area(points) < 0 else points[::-1])], "timber-dark")
        for a, b in ring_of(points):
            p = Shape()
            p.box(0, 0, -0.24, span(a, b), 0.62, 0, "rubble", "d")
            p.box(-0.04, 0.62, -0.28, span(a, b) + 0.04, 0.7, 0.05, "stone-light")
            put(s, p, a, b)
        inner = moved(points, -0.55)
        for a, b in zip(inner, inner[1:] + inner[:1]):
            for k in range(max(1, round(span(a, b) / 0.55))):
                t = k * 0.55 / span(a, b)
                plants.plant("tuft", a[0] + (b[0] - a[0]) * t, 0.52, a[1] + (b[1] - a[1]) * t, r.uniform(1.1, 1.5), ["#8a2630", "#9c3038", "#6e1f2a"])
    # Traffic cones along the kerb in front of them.
    for x, z in ((43.2, 41.2), (42.8, 46.8), (45.2, 51.4)):
        q = world(x, z)
        s.box(q[0] - 0.17, 0, q[1] - 0.17, q[0] + 0.17, 0.04, q[1] + 0.17, "fence-black", "d")
        for (r0, y0), (r1, y1), m in (((0.14, 0.04), (0.1, 0.26), "letters-red"), ((0.1, 0.26), (0.075, 0.42), "wall-white"), ((0.075, 0.42), (0.03, 0.68), "letters-red"), ((0.03, 0.68), (0, 0.68), "letters-red")):
            s.spin([(r0, y0), (r1, y1)], m, q[0], q[1], 14)
    return [s.object("yard")]


def leaf(p, x, sign, long, high, material, open_by=1.25, curve=None):
    """A gate leaf of upright bars, hinged at x and opened into the yard."""
    c, d = -math.cos(open_by) * sign, -math.sin(open_by)
    def bar(u0, y0, u1, y1, t=0.03):
        a, b = (x + c * u0, d * u0), (x + c * u1, d * u1)
        n = (-d * t, c * t)
        ring = [(a[0] - n[0], a[1] - n[1]), (b[0] - n[0], b[1] - n[1]), (b[0] + n[0], b[1] + n[1]), (a[0] + n[0], a[1] + n[1])]
        for (q, r) in zip(ring, ring[1:] + ring[:1]):
            face = [(q[0], y0, q[1]), (r[0], y0, r[1]), (r[0], y1, r[1]), (q[0], y1, q[1])]
            p.quad(face, material), p.quad(face[::-1], material)
    for k in range(int(long / 0.17) + 1):
        bar(k * 0.17, 0.12, k * 0.17 + 0.05, high)
    for y in (0.15, high * 0.42, high - 0.12):
        bar(0, y, long, y + 0.08, 0.04)


def panel_wall(long, ends):
    """A cream wall with a thin dark frame drawn on it, brown posts and foot."""
    p = Shape()
    p.box(0, 0, -0.1, long, 0.42, 0.14, "maroon", "d")
    p.box(0, 0.42, -0.1, long, 1.55, 0.1, "wall-cream-pale")
    p.box(0, 1.55, -0.16, long, 1.66, 0.16, "wall-cream-pale")
    a, b = 0.75, long - 0.75
    if b > a:
        for x0, y0, x1, y1 in ((a, 0.72, b, 0.77), (a, 1.25, b, 1.3), (a, 0.72, a + 0.05, 1.3), (b - 0.05, 0.72, b, 1.3)):
            p.box(x0, y0, 0.1, x1, y1, 0.115, "stone", "b")
    for x in ((0, long) if ends else (0,)):
        p.box(x - 0.3, 0, -0.26, x + 0.3, 1.9, 0.26, "maroon", "d")
        p.box(x - 0.37, 1.9, -0.33, x + 0.37, 2.02, 0.33, "maroon")
    return p


def picket(long, high, foot, bars, rail, gap=0.21, top_rail=True):
    p = Shape()
    p.box(0, 0, -0.13, long, foot, 0.13, "fence-slate", "d")
    n = max(1, round(long / gap))
    for k in range(n):
        x = (k + 0.5) * long / n
        p.box(x - 0.045, foot, -0.03, x + 0.045, high, 0.03, bars, "d")
    for y in ((foot + 0.18, high - 0.3) if top_rail else (high - 0.55,)):
        p.box(0, y, -0.05 if top_rail else 0.03, long, y + (0.08 if top_rail else 0.2), 0.06 if top_rail else 0.09, rail)
    return p


def barracks_wall(long, ends):
    p = Shape()
    p.box(0, 0, -0.14, long, 0.28, 0.16, "fence-black", "d")
    p.box(0, 0.28, -0.1, long, 1.0, 0.1, "wall-white")
    p.box(0, 1.0, -0.2, long, 1.16, 0.2, "fence-black")
    for x in ((0, long) if ends else (0,)):
        p.box(x - 0.24, 0, -0.24, x + 0.24, 1.3, 0.24, "fence-black", "d")
        for w, y in ((0.34, 1.3), (0.26, 1.42), (0.16, 1.54)):
            p.box(x - w, y, -w, x + w, y + 0.12, w, "fence-black")
    return p


def fences():
    s, parts = Shape(), []
    xy = lambda p: (p["x"], p["z"])
    for fence in PLAN["fences"]:
        style, points = fence["style"], [xy(p) for p in fence["points"]]
        pieces = shorten(points, {"council": 4.4, "panels": 4.6, "pickets": 3.0, "slats": 3.0, "barracks": 5.4, "hall": 3.2}.get(style, 9))
        for k, (a, b) in enumerate(pieces):
            last, long = k == len(pieces) - 1, span(a, b)
            part = (hall_panel(long, {"hall": 0, "hallUp": 1, "hallDown": -1}[style], last) if style.startswith("hall") else council_panel(long, last) if style == "council" else panel_wall(long, last) if style == "panels" else barracks_wall(long, last) if style == "barracks"
                    else picket(long, 1.9, 0.62, "school-green", "school-green") if style == "pickets" else picket(long, 2.1, 0.5, "maroon", "stone-light", 0.24, False))
            put(s, part, a, b)
    for gate in PLAN["gates"]:
        at, f, wide = xy(gate), gate["facing"], gate["width"]
        if gate["style"] == "council":
            spot(s, council_gate(wide), at, f)
        elif gate["style"] == "hall":
            spot(s, hall_gate(wide), at, f)
        elif gate["style"] == "sma1":
            parts += first_gate(s, at, f, wide)
        else:
            parts += fourth_gate(s, at, f, wide)
    parts += boards(s, xy)
    deck(s, xy)
    for yard in PLAN["yards"]:
        points = [xy(p) for p in yard]
        s.quad([(x, 0.025, z) for x, z in (points if area(points) < 0 else points[::-1])], "yard")
    return [s.object("fences"), *parts]


def text_at(body, size, at, f, x, y, out, material, swell=0.0, spacing=1.0):
    return lettering(body, size, (at[0] + math.cos(f) * x + math.sin(f) * out, y, at[1] - math.sin(f) * x + math.cos(f) * out), 0, material, swell, facing=f, spacing=spacing)


def first_gate(s, at, f, wide):
    """Blue posts carry a black beam; the school's name stands on it in red letters."""
    p = Shape()
    for sign in (-1, 1):
        x = sign * wide / 2
        p.box(x - 0.5, 0, -0.35, x + 0.5, 3.3, 0.35, "gate-blue", "d")
        leaf(p, x - sign * 0.55, sign, 2.5, 1.9, "school-green", 0.75)
    p.box(-wide / 2 - 0.5, 3.3, -0.4, wide / 2 + 0.5, 3.75, 0.4, "fence-black")
    p.box(-wide / 2 - 0.5, 3.75, -0.3, wide / 2 + 0.5, 4.35, 0.42, "sign-gold")
    # The six-sided shield beside it.
    x, w = wide / 2 + 1.35, 0.95
    for z, material, k in ((0.3, "fence-black", 1.0), (0.32, "gate-blue", 0.9)):
        p.quad([(x - w * k, 2.75 - 0.1 * (k - 1), z), (x, 2.3 + (1 - k), z), (x + w * k, 2.75, z), (x + w * k, 4.55, z), (x, 5.0 - (1 - k), z), (x - w * k, 4.55, z)], material)
    p.box(x - 0.8, 3.0, 0.32, x + 0.8, 3.85, 0.34, "letters-red", "b")
    p.quad([(x + w, 2.75, 0.28), (x, 2.3, 0.28), (x - w, 2.75, 0.28), (x - w, 4.55, 0.28), (x, 5.0, 0.28), (x + w, 4.55, 0.28)], "fence-black")
    p.box(x - 0.09, 0, 0.1, x + 0.09, 2.5, 0.28, "metal", "d")
    # The porter's hut under a small tiled roof.
    hut = Shape()
    hut.box(-1.5, 0, -1.3, 1.5, 2.6, 1.3, "wall-cream", "d")
    hut.window(-1.1, 1.0, 1.1, 2.1, 1.32, bars=(0,), frame="metal")
    hut.hip(-1.5, -1.3, 1.5, 1.3, 2.6, 1.3, "roof-tile-old", 0.7)
    spot(s, p, at, f)
    back = (at[0] - math.cos(f) * 6.6 - math.sin(f) * 3.4, at[1] + math.sin(f) * 6.6 - math.cos(f) * 3.4)
    spot(s, hut, back, f)
    return [
        text_at("SMAN 1 MALANG", 0.98, at, f, 0, 4.42, 0.2, "sign-pink", 0.014),
        text_at("BHUMI MITREKA SATATA", 0.5, at, f, 0, 3.87, 0.44, "fence-black", 0.004),
        text_at("mitreka", 0.4, at, f, wide / 2 + 1.35, 3.45, 0.36, "letters"),
        text_at("satata", 0.4, at, f, wide / 2 + 1.35, 3.1, 0.36, "letters"),
    ]


def fourth_gate(s, at, f, wide):
    """Black slabs of two heights with gold letters down their fronts."""
    p = Shape()
    for sign in (-1, 1):
        x = sign * (wide / 2 + 0.1)
        p.box(x - 0.42, 0, -0.42, x + 0.42, 3.3, 0.42, "fence-black", "d")
        q = x + sign * 0.55
        p.box(q - 0.3, 0, -0.6, q + 0.3, 5.6, 0.1, "fence-black", "d")
        p.box(x - 0.42, 3.75, -0.42, x + 0.42, 5.1, 0.38, "metal")
        p.box(x - 0.3, 3.3, -0.3, x + 0.3, 3.75, 0.2, "stone")
        leaf(p, x - sign * 0.5, sign, 2.8, 2.0, "maroon", 0.55)
    spot(s, p, at, f)
    letters = []
    for sign, word in ((-1, "SMAN4MALANG"), (1, "STETSA")):
        size = 0.33
        for k, letter in enumerate(word):
            letters.append(text_at(letter, size, at, f, sign * (wide / 2 + 0.1), 2.85 - k * 0.25, 0.44, "sign-gold"))
    return letters


def boards(s, xy):
    out = []
    # The fourth school: a cream wall with a marble panel, green letters above.
    b = PLAN["boards"]["sma4"]
    at, f, w = xy(b), b["facing"], b["width"] / 2
    p = Shape()
    p.box(-w, 0, -0.16, w, 0.35, 0.16, "maroon", "d")
    p.box(-w, 0.35, -0.12, w, 2.35, 0.12, "wall-cream-pale")
    p.box(-w, 2.35, -0.22, w, 2.5, 0.22, "wall-cream-pale")
    p.box(-w + 1.1, 0.6, 0.12, w - 1.1, 2.2, 0.17, "marble", "b")
    for x in (-w, w):
        p.box(x - 0.3, 0, -0.25, x + 0.3, 2.65, 0.25, "wall-cream-pale", "d")
    r = random.Random(9)
    for k in range(9):
        x = -w + 1 + k * (2 * w - 2) / 8
        plants.plant("shrub", *local(at, f, x, 0, 0.85), r.uniform(0.7, 0.95), plants.MIXED)
    spot(s, p, at, f)
    out += [text_at("SMAN 4 MALANG", 1.05, at, f, 0, 2.55, 0, "sign-green", 0.012), text_at("PEMERINTAH PROVINSI JAWA TIMUR", 0.22, at, f, 0, 1.9, 0.18, "stone"), text_at("DINAS PENDIDIKAN", 0.22, at, f, 0, 1.62, 0.18, "stone"),
            text_at("SEKOLAH MENENGAH ATAS NEGERI 4", 0.36, at, f, 0, 1.2, 0.18, "stone", 0.004), text_at("MALANG", 0.3, at, f, 0, 0.84, 0.18, "stone", 0.004)]
    # The first school: marble in a stepped black frame.
    b = PLAN["boards"]["sma1"]
    at, f, w = xy(b), b["facing"], b["width"] / 2
    p = Shape()
    p.box(-w, 0, -0.18, w, 0.75, 0.18, "fence-slate", "d")
    p.box(-w + 0.8, 0.75, -0.14, w - 0.8, 2.35, 0.14, "fence-black")
    p.quad([(-1.5, 2.35, 0.14), (1.5, 2.35, 0.14), (1.2, 2.75, 0.14), (0, 3.2, 0.14), (-1.2, 2.75, 0.14)], "marble")
    p.quad([(1.5, 2.35, -0.14), (-1.5, 2.35, -0.14), (-1.2, 2.75, -0.14), (0, 3.2, -0.14), (1.2, 2.75, -0.14)], "fence-black")
    p.box(-w + 1.0, 0.92, 0.14, w - 1.0, 2.2, 0.19, "marble", "b")
    for x in (-w, w):
        p.box(x - 0.25, 0, -0.25, x + 0.25, 2.1, 0.25, "fence-slate", "d")
    spot(s, p, at, f)
    out += [text_at("SMA NEGERI 1", 0.62, at, f, 0, 1.45, 0.2, "stone", 0.008), text_at("PUBLIC SENIOR HIGH SCHOOL 1", 0.24, at, f, 0, 1.08, 0.2, "stone")]
    # The council's marble under a curved top, in front of its flagpole.
    c = PLAN["council"]
    f = c["facing"]
    middle = (-1.4 + 75.0 * math.sin(math.radians(130.4)), 1.9 + 75.0 * math.cos(math.radians(130.4)))
    look = math.radians(130.4) + math.pi
    p = Shape()
    curve = [(-2.6, 2.2), (-1.9, 2.32), (-1.2, 2.62), (-0.6, 2.85), (0, 2.95), (0.6, 2.85), (1.2, 2.62), (1.9, 2.32), (2.6, 2.2)]
    for z, sign in ((0.62, 1), (-0.3, -1)):
        q = [(-2.6, 0, z), (2.6, 0, z), *[(x, y, z) for x, y in curve[::-1]]]
        p.quad(q if sign > 0 else q[::-1], "fence-black")
    for a, b in zip(curve, curve[1:]):
        p.quad([(a[0], a[1], 0.72), (b[0], b[1], 0.72), (b[0], b[1], -0.36), (a[0], a[1], -0.36)], "fence-black")
        p.quad([(a[0], a[1] - 0.14, 0.72), (b[0], b[1] - 0.14, 0.72), (b[0], b[1], 0.72), (a[0], a[1], 0.72)], "fence-black")
    p.box(-2.2, 0.9, 0.62, 2.2, 2.15, 0.67, "marble", "b")
    spot(s, p, middle, look)
    out += [text_at("DEWAN PERWAKILAN RAKYAT DAERAH", 0.2, middle, look, 0, 1.78, 0.68, "stone", 0.004), text_at("KOTA MALANG", 0.3, middle, look, 0, 1.42, 0.68, "stone", 0.004), text_at("Jl. Tugu No. 1A", 0.17, middle, look, 0, 1.1, 0.68, "stone")]
    # The guards' white booth inside the council's fence, under a tilted slab.
    p = Shape()
    p.box(-1.3, 0, -1.2, 1.3, 2.9, 1.2, "wall-white", "d")
    p.window(-0.8, 1.0, 0.8, 2.0, 1.22, bars=(0,), frame="metal")
    p.quad([(-2.0, 2.9, 1.9), (2.0, 3.35, 1.9), (2.0, 3.35, -1.8), (-2.0, 2.9, -1.8)], "wall-white")
    p.quad([(2.0, 3.2, 1.9), (-2.0, 2.75, 1.9), (-2.0, 2.75, -1.8), (2.0, 3.2, -1.8)], "wall-white")
    p.quad([(-2.0, 2.75, 1.9), (2.0, 3.2, 1.9), (2.0, 3.35, 1.9), (-2.0, 2.9, 1.9)], "trim-blue")
    turn = lambda x, z: (c["x"] + x * math.cos(f) + z * math.sin(f), c["z"] - x * math.sin(f) + z * math.cos(f))
    spot(s, p, turn(-20.5, 25.6), f - 0.45)
    # Low gardens at the foot of the council's wings.
    for x0, z0, x1, z1 in ((-27, 17.2, -15, 15.6), (14.5, 15.9, 25, 17.6)):
        for k in range(13):
            t = k / 12
            q = turn(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)
            plants.plant("shrub", q[0], 0, q[1], r.uniform(0.6, 0.85), plants.MIXED)
    return out


def deck(s, xy):
    """The steel platform for scooters on the corner of Jalan Suropati."""
    line = [xy(p) for p in PLAN["fences"][3]["points"]][1:4]
    for a, b in shorten(line, 3.4):
        long = span(a, b)
        p = Shape()
        p.box(0, 2.3, -4.4, long, 2.42, -0.7, "timber")
        for z in (-4.3, -0.8):
            p.box(0, 2.14, z - 0.06, long, 2.3, z + 0.06, "metal")
            p.box(-0.05, 0, z - 0.05, 0.05, 2.2, z + 0.05, "metal", "d")
        for y in (2.62, 3.0):
            p.box(0, y, -0.72, long, y + 0.13, -0.68, "stone-light")
        n = round(long / 0.3)
        for k in range(n):
            x = (k + 0.5) * long / n
            p.box(x - 0.06, 2.42, -0.68, x + 0.06, 3.22, -0.64, "maroon")
        put(s, p, a, b)


def council_site():
    c = PLAN["council"]
    s = Shape()
    part = council()
    spot(s, part, (c["x"], c["z"]), c["facing"])
    at, f = (c["x"], c["z"]), c["facing"]
    return [s.object("house"), *(text_at(text, size, at, f, 0, y, out, material, swell)
            for text, size, y in (("KOTA MALANG", 1.02, 5.72), ("DPRD", 1.4, 6.78))
            for out, material, swell in ((22.98, "letters", 0.055), (23.06, "stone", 0.012)))]


built = [join(name, make()) for name, make in (("council", council_site), ("one", school_one), ("old", old_school), ("four", school_four), ("cafe", cafe), ("hall", hall), ("fences", fences), ("balai", hall_yard))]

if "preview" in sys.argv:
    # From where the owner's photographs were taken; the last number is the compass bearing.
    north = 1.506
    views = {
        "dprd-2": (49.6, -46.3, 136.5, 15.9), "dprd-3": (49.6, -46.3, 167.8, 13.9), "dprd-4": (86.9, -27.2, 74.4, 22.1), "dprd-6": (34.5, -77.7, 171.3, 11.7), "dprd-7": (34.5, -77.7, 220.5, 12.6),
        "sma1-1": (11.2, -94.3, 20.1, 10.2), "sma1-2": (-26.6, -63.3, 79.5, 11.5), "sma1-3": (-17.5, -67.7, 93.2, 11.3), "sma4-1": (-56.3, -35.7, 43.8, 4.4), "sma4-3": (-60.2, -27.1, 26.5, 1.2), "sma4-4": (-78.2, -23.8, 70.3, 0.3),
        "aula": (-54.2, 31.5, 1.9, 3.3),
    }
    h = PLAN["hall"]
    world = lambda x, z: (h["x"] + x * math.cos(h["facing"]) + z * math.sin(h["facing"]), h["z"] - x * math.sin(h["facing"]) + z * math.cos(h["facing"]))
    for name, a, b in (("balai-1", (25, 50), (12, 20)), ("balai-2", (30, 47), (34, 20)), ("balai-3", (-26, 53), (-18, 20))):
        (ax, az), (bx, bz) = world(*a), world(*b)
        views[name] = (ax, az, math.degrees(north - math.atan2(ax - bx, az - bz)), 3)
    only = sys.argv[sys.argv.index("preview") + 1:]
    for name, (x, z, bearing, pitch) in views.items():
        if only and not any(name.startswith(o) for o in only):
            continue
        h = north - math.radians(bearing)
        dx, dz, dy = -math.sin(h), -math.cos(h), math.tan(math.radians(pitch))
        # 75 degrees from top to bottom, as in the photographs.
        shapes.preview(f"assets/build/ring/{name}.png", (x, -z, 2.5), (x + dx * 10, -(z + dz * 10), 2.5 + dy * 10), 36 / (2 * math.tan(math.radians(37.5)) * 960 / 520), (960, 520))
else:
    plants.write("assets/build/ring/plants-ring.json")
    shapes.export(built, os.path.abspath("assets/build/ring/ring.glb"))
