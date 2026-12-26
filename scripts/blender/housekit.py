"""One house after another: a front to decorate, plain sides and back, and a roof.
Shared by row.py (Kayutangan) and kampung.py (the lanes behind it).

Each house is drawn along x from the left end of its front, y up, z towards the street.
"""
import colorsys
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import plants  # noqa: E402
import shapes  # noqa: E402
import worn  # noqa: E402
from solid import Shape  # noqa: E402

# Outlines by name; whoever builds fills this in.
HOUSES = {}
PICTURES = []


def weathered(colour):
    """Paint outdoors is never as bright or as pure as on the tin."""
    red, green, blue = (int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5))
    hue, much, light = colorsys.rgb_to_hsv(red, green, blue)
    much, light = min(0.74, much * 0.84), light * (0.93 if light > 0.6 else 0.97)
    return "#" + "".join(f"{round(v * 255):02x}" for v in colorsys.hsv_to_rgb(hue, much, light))


def paint(colour, rough=0.85, metal=0.0):
    """A material named after its colour. The game reads the colour back from the file."""
    colour = weathered(colour)
    name = f"c{colour}"
    if name not in bpy.data.materials:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        line = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
        b.inputs["Base Color"].default_value = (*(line(int(colour[i:i + 2], 16) / 255) for i in (1, 3, 5)), 1)
        b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal
    return name


def room(colour):
    """The inside of a shop. The game lights it after dark."""
    name = f"room{colour}"
    if name not in bpy.data.materials:
        copy = bpy.data.materials[paint(colour)].copy()
        copy.name = name
    return name


for name, colour in (("glass-shop", "#1a1c1d"), ("glass-blue", "#3f86b8"), ("glass-teal", "#6fae9f"), ("glass-black", "#10141a")):
    bpy.data.materials[paint(colour, 0.12)].name = name

WHITE, OFF, CREAM, GREY, DARK, BLACK = (paint(c) for c in ("#e9e7e0", "#d5d1c6", "#ddd0ac", "#8f9092", "#4a4b4e", "#1d1d20"))
SOFFIT, STEEL, WOOD = paint("#b9b6ad"), paint("#a7abad"), paint("#4c3021")
RUST, TILE = "roof-tile-old", "roof-brown"
PLINTH = paint("#5f5b54")


def mixed(a, b, t):
    return "#" + "".join(f"{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}" for i in (1, 3, 5))


class House:
    """One house: a front to decorate, plain sides and back, and a roof."""

    def __init__(self, name, wall=WHITE, high=8.0, side=None, roof="flat", rise=2.2, trade=None, busy=1.0):
        self.name, self.wall, self.high = name, wall, high
        self.points = HOUSES[name]
        self.a, self.b = self.points[0], self.points[1]
        self.long = math.hypot(self.b[0] - self.a[0], self.b[1] - self.a[1])
        self.c, self.s = (self.b[0] - self.a[0]) / self.long, (self.b[1] - self.a[1]) / self.long
        self.part, self.body, self.y = Shape(), Shape(), 0.0
        self.trade, self.busy, self.flat = trade, busy, roof == "flat"
        self.tone = wall[1:] if wall.startswith("c#") else None
        # Rectangles of the front where something already is.
        self.taken = []
        # Nobody paints the walls between houses: bare render, darker than the front.
        side = side or (paint(mixed(self.tone, "#8f897d", 0.62)) if self.tone else wall)
        for p, q in zip(self.points[1:], self.points[2:] + self.points[:1]):
            self.body.quad([(p[0], 0, p[1]), (q[0], 0, q[1]), (q[0], high, q[1]), (p[0], high, p[1])], side)
        if roof == "flat":
            self.body.quad([(x, high - 0.35, z) for x, z in self.points][::-1], paint("#77736b"))
        elif roof == "gable":
            # The ridge runs away from the street.
            (ax, az), (bx, bz) = self.a, self.b
            deep = 6.4
            nx, nz = self.s * deep, -self.c * deep
            m = ((ax + bx) / 2, (az + bz) / 2)
            over, low = 0.4, high - 0.12
            end = lambda p, way, back: (p[0] + self.c * over * way + nx * back - self.s * 0.45 * (back == 0), p[1] + self.s * over * way + nz * back + self.c * 0.45 * (back == 0))
            for back, flip in ((0, 1), (1, -1)):
                self.body.quad([(ax + nx * back, high, az + nz * back), (bx + nx * back, high, bz + nz * back), (m[0] + nx * back, high + rise, m[1] + nz * back)][::flip], wall)
            top = [end(m, 0, 0), end(m, 0, 1)]
            for p, way, flip in ((self.a, -1, -1), (self.b, 1, 1)):
                e = [end(p, way, 0), end(p, way, 1)]
                q = [(e[0][0], low, e[0][1]), (e[1][0], low, e[1][1]), (top[1][0], high + rise, top[1][1]), (top[0][0], high + rise, top[0][1])][::flip]
                self.body.quad([(x, y + 0.14, z) for x, y, z in q], RUST)
                self.body.quad(q[::-1], WOOD)
                self.body.quad([(q[k][0], q[k][1] + d, q[k][2]) for k, d in ((((0, 0), (3, 0), (3, 0.14), (0, 0.14))) if flip == 1 else ((0, 0), (3, 0), (3, 0.14), (0, 0.14)))], WOOD)
        elif roof:
            from_middle = [(sum(p[k] for p in self.points) / len(self.points)) for k in (0, 1)]
            low, big = high - 0.25, 1.05
            ring = [(from_middle[0] + (x - from_middle[0]) * big, from_middle[1] + (z - from_middle[1]) * big) for x, z in self.points]
            top = [(from_middle[0] + (x - from_middle[0]) * 0.3, from_middle[1] + (z - from_middle[1]) * 0.3) for x, z in self.points]
            for i in range(len(ring)):
                j = (i + 1) % len(ring)
                self.body.quad([(ring[i][0], low, ring[i][1]), (ring[j][0], low, ring[j][1]), (top[j][0], high + rise, top[j][1]), (top[i][0], high + rise, top[i][1])], roof)
            self.body.quad([(x, high + rise, z) for x, z in top][::-1], roof)
            self.body.quad([(x, low, z) for x, z in ring], SOFFIT)

    # ---- What a storey can look like. Each one fills x0-x1 and climbs by `high`. ----

    def span(self, x0, x1):
        return (x0 or 0.0), (self.long if x1 is None else x1 if x1 > 0 else self.long + x1)

    def blank(self, high, colour=None, x0=None, x1=None, y=None):
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        self.part.quad([(x0, y0, 0), (x1, y0, 0), (x1, y0 + high, 0), (x0, y0 + high, 0)], colour or self.wall)
        return self.up(high, y)

    def up(self, high, y):
        if y is None:
            self.y += high
        return self

    def windows(self, high, n, wide, tall, sill=0.9, wall=None, frame="wall-white", bars=1, rails=(0.7,), x0=None, x1=None, y=None, deep=0.2, glass=None, hood=None):
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        step = (x1 - x0) / n
        holes = [(x0 + (k + 0.5) * step - wide / 2, y0 + sill, x0 + (k + 0.5) * step + wide / 2, y0 + sill + tall) for k in range(n)]
        self.part.wall(x0, y0, x1, y0 + high, 0, holes, wall or self.wall, deep)
        for a, c, b, d in holes:
            at = len(self.part.materials)
            self.part.window(a, c, b, d, -deep, bars=tuple(a + (b - a) * k / (bars + 1) for k in range(1, bars + 1)), rails=tuple(c + (d - c) * r for r in rails), frame=frame)
            if glass:
                self.part.materials[at] = glass
            self.taken.append((a, c - 0.12, b, d + 0.12))
            if sill > 0.4:
                # A sill that throws the rain off, and a lip above against drips.
                self.part.box(a - 0.07, c - 0.07, 0, b + 0.07, c, 0.08, wall or self.wall, "b")
            if not hood and d < y0 + high - 0.2:
                self.part.box(a - 0.05, d + 0.03, 0, b + 0.05, d + 0.08, 0.05, wall or self.wall, "b")
            if hood:
                self.part.box(a - 0.2, d + 0.1, 0, b + 0.2, d + 0.2, 0.55, hood, "b")
        return self.up(high, y)

    def bays(self, high, n, post, x0, x1, y, width=0.24, head=0.35, colour=None):
        """Posts and a beam around n openings; gives the openings back."""
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        step = (x1 - x0) / n
        holes = [(x0 + k * step + width / 2, y0 + 0.02, x0 + (k + 1) * step - width / 2, y0 + high - head) for k in range(n)]
        self.part.wall(x0, y0, x1, y0 + high, 0, holes, colour or post or self.wall, 0.3)
        self.taken.append((x0, y0, x1, y0 + high - 0.05))
        if y0 < 0.01 and width > 0.2:
            # Posts stand on a darker foot that takes the knocks.
            for x in (x0, *(x0 + k * step - width / 2 for k in range(1, n)), x1 - width / 2):
                self.part.box(x, 0, 0, x + (width / 2 if x in (x0, x1 - width / 2) else width), 0.38, 0.025, PLINTH, "b")
        return holes

    def shutters(self, high, n=2, colour="#9a9c9b", post=None, x0=None, x1=None, y=None, head=0.35):
        """Roller shutters, ribbed."""
        pale, dark = paint(colour), paint(shade(colour, 0.93))
        for a, c, b, d in self.bays(high, n, post, x0, x1, y, head=head):
            rows = max(4, int((d - c) / 0.12))
            for k in range(rows):
                lo, hi = c + (d - c) * k / rows, c + (d - c) * (k + 1) / rows
                self.part.quad([(a, lo, -0.25), (b, lo, -0.25), (b, hi, -0.29), (a, hi, -0.29)], pale if k % 2 else dark)
            # The roll in its box, rails at both sides, a bottom bar with a handle.
            self.part.box(a, d - 0.3, -0.29, b, d, -0.06, pale, "b")
            for x in (a, b - 0.06):
                self.part.box(x, c, -0.29, x + 0.06, d - 0.3, -0.2, dark, "bd")
            self.part.box(a, c, -0.29, b, c + 0.09, -0.21, paint(shade(colour, 0.6)), "bd")
            self.part.box((a + b) / 2 - 0.1, c + 0.5, -0.26, (a + b) / 2 + 0.1, c + 0.53, -0.21, BLACK, "b")
        return self.up(high, y)

    def folding(self, high, n=2, colour="#8a3020", post=None, x0=None, x1=None, y=None, head=0.35):
        """Folding doors: steel or timber leaves side by side."""
        pale, dark = paint(colour), paint(shade(colour, 0.88))
        for a, c, b, d in self.bays(high, n, post, x0, x1, y, head=head):
            strips = max(4, 2 * round((b - a) / 0.34))
            for y in (c + 0.06, c + (d - c) * 0.36, c + (d - c) * 0.68, d - 0.12):
                self.part.box(a, y, -0.24, b, y + 0.05, -0.185, dark, "b")
            for k in range(strips):
                p, q = a + (b - a) * k / strips, a + (b - a) * (k + 1) / strips
                near, far = (-0.2, -0.3) if k % 2 else (-0.3, -0.2)
                self.part.quad([(p, c, near), (q, c, far), (q, d, far), (p, d, near)], pale if k % 2 else dark)
        return self.up(high, y)

    def shopfront(self, high, n=2, frame=BLACK, post=None, x0=None, x1=None, y=None, head=0.45, door=True):
        """Lit shop windows with a door in the middle."""
        holes = self.bays(high, n, post, x0, x1, y, head=head)
        for k, (a, c, b, d) in enumerate(holes):
            self.part.quad([(a, c, -0.3), (b, c, -0.3), (b, d, -0.3), (a, d, -0.3)], "glass-shop")
            parts = max(1, round((b - a) / 1.3))
            for j in range(parts + 1):
                x = a + (b - a) * j / parts
                self.part.box(max(a, x - 0.04), c, -0.3, min(b, x + 0.04), d, -0.22, frame, "b")
            self.part.box(a, c + 2.25, -0.3, b, c + 2.33, -0.22, frame, "b")
            if not (door and k == n // 2):
                self.part.box(a, c, -0.3, b, c + 0.45, -0.16, frame, "b")
        return self.up(high, y)

    def open(self, high, n=2, post=None, x0=None, x1=None, y=None, back="#2b2623", head=0.4, lit=True, width=0.3):
        """A dark room open to the street, with a counter and lamps."""
        for k, (a, c, b, d) in enumerate(self.bays(high, n, post, x0, x1, y, head=head, width=width)):
            z = -3.0
            self.part.quad([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], room(back))
            self.part.quad([(a, d, 0), (a, d, z), (b, d, z), (b, d, 0)], room(shade(back, 1.3)))
            self.part.quad([(a, c, z), (a, d, z), (a, d, 0), (a, c, 0)][::-1], room(shade(back, 1.15)))
            self.part.quad([(b, c, 0), (b, d, 0), (b, d, z), (b, c, z)][::-1], room(shade(back, 1.15)))
            self.part.quad([(a, c, 0), (b, c, 0), (b, c, z), (a, c, z)], room("#8d867b"))
            if b - a > 0.9:
                worn.furnish(self, a, c, b, d, z, room, shade, back, k)
            if lit:
                # A tube on the ceiling and a bulb or two on a wire.
                x = (a + b) / 2
                self.part.box(x - min(0.6, (b - a) * 0.3), d - 0.06, -1.62, x + min(0.6, (b - a) * 0.3), d - 0.02, -1.56, "bulb", "t")
                if b - a > 1.6:
                    for x in (a + (b - a) * 0.25, a + (b - a) * 0.75):
                        self.part.box(x - 0.006, d - 0.55, -0.856, x + 0.006, d, -0.844, BLACK, "td")
                        self.part.box(x - 0.05, d - 0.67, -0.9, x + 0.05, d - 0.55, -0.8, "bulb")
        return self.up(high, y)

    def balcony(self, high, rail="metal", out=1.1, wall=None, n=2, x0=None, x1=None, y=None, bars=True, solid=None):
        a, b = self.span(x0, x1)
        y0 = self.y if y is None else y
        self.windows(high, n, (b - a) / n * 0.62, high - 1.0, 0.15, wall, x0=x0, x1=x1, y=y0)
        self.part.box(a, y0 - 0.14, 0, b, y0 + 0.05, out, wall or self.wall, "b")
        self.taken.append((a, y0 - 0.2, b, y0 + high))
        if solid:
            self.part.box(a, y0, out - 0.12, b, y0 + 0.95, out, solid)
        else:
            self.part.box(a, y0 + 0.92, out - 0.08, b, y0 + 1.0, out, rail)
            for k in range(int((b - a) / 0.16)):
                x = a + 0.08 + k * 0.16
                self.part.box(x - 0.015, y0, out - 0.055, x + 0.015, y0 + 0.92, out - 0.025, rail, "td")
        return self.up(high, y)

    def curtain(self, high, nx, ny, glass="glass-blue", frame=STEEL, x0=None, x1=None, y=None, z=0.0):
        """A wall of glass panes."""
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        for i in range(nx):
            for j in range(ny):
                a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
                c, d = y0 + high * j / ny, y0 + high * (j + 1) / ny
                self.part.quad([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], glass)
        for i in range(nx + 1):
            x = x0 + (x1 - x0) * i / nx
            self.part.box(x - 0.04, y0, z, x + 0.04, y0 + high, z + 0.07, frame, "b")
        for j in range(ny + 1):
            c = y0 + high * j / ny
            self.part.box(x0, c - 0.04, z, x1, c + 0.04, z + 0.07, frame, "b")
        self.taken.append((x0, y0, x1, y0 + high))
        return self.up(high, y)

    def ribbed(self, high, colour="#a9adb0", step=0.34, x0=None, x1=None, y=None, flat=False):
        """Corrugated sheet."""
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        n = max(2, int((x1 - x0) / step))
        pale, dark = paint(colour), paint(shade(colour, 0.86))
        for k in range(n):
            a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
            m = (a + b) / 2
            self.part.quad([(a, y0, 0.02), (m, y0, 0.08), (m, y0 + high, 0.08), (a, y0 + high, 0.02)], pale)
            self.part.quad([(m, y0, 0.08), (b, y0, 0.02), (b, y0 + high, 0.02), (m, y0 + high, 0.08)], dark)
        self.taken.append((x0, y0, x1, y0 + high))
        return self.up(high, y)

    def pierced(self, high, cell=0.42, wall=None, hole=BLACK, size=0.6, x0=None, x1=None, y=None, sides=4, z=0.0):
        """Concrete blocks with a hole in each."""
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        self.part.quad([(x0, y0, z), (x1, y0, z), (x1, y0 + high, z), (x0, y0 + high, z)], wall or self.wall)
        nx, ny = max(1, round((x1 - x0) / cell)), max(1, round(high / cell))
        for i in range(nx):
            for j in range(ny):
                mx, my = x0 + (i + 0.5) * (x1 - x0) / nx, y0 + (j + 0.5) * high / ny
                r = cell * size / 2 * (math.sqrt(2) if sides == 4 else 1)
                turn = math.pi / 4 if sides == 4 else 0
                self.part.quad([(mx + r * math.cos(turn + 2 * math.pi * k / sides), my + r * math.sin(turn + 2 * math.pi * k / sides), z + 0.015) for k in range(sides)], hole)
        self.taken.append((x0, y0, x1, y0 + high))
        return self.up(high, y)

    def slats(self, high, colour, back=BLACK, gap=0.4, wide=0.16, x0=None, x1=None, y=None, out=0.18):
        x0, x1 = self.span(x0, x1)
        y0 = self.y if y is None else y
        self.part.quad([(x0, y0, 0), (x1, y0, 0), (x1, y0 + high, 0), (x0, y0 + high, 0)], back)
        for k in range(int((x1 - x0) / gap) + 1):
            x = min(x1 - wide, x0 + k * gap)
            self.part.box(x, y0, 0.02, x + wide, y0 + high, out, colour, "b")
        self.taken.append((x0, y0, x1, y0 + high))
        return self.up(high, y)

    # ---- Things that stick out ----

    def canopy(self, out=1.5, thick=0.16, colour=None, y=None, x0=None, x1=None, drop=0.0):
        a, b = self.span(x0, x1)
        y0 = self.y if y is None else y
        c = colour or self.wall
        self.taken.append((a, y0 - 0.1, b, y0 + thick + 0.1))
        if thick > 0.1 and drop == 0:
            # A lip along the edge, where the water leaves a line.
            self.part.box(a - 0.03, y0 + thick - 0.05, out - 0.04, b + 0.03, y0 + thick + 0.03, out + 0.05, c)
        self.part.quad([(a, y0, 0), (b, y0, 0), (b, y0 - drop, out), (a, y0 - drop, out)][::-1], SOFFIT)
        self.part.quad([(a, y0 + thick, 0), (a, y0 + thick - drop, out), (b, y0 + thick - drop, out), (b, y0 + thick, 0)], c)
        self.part.quad([(a, y0 - drop, out), (b, y0 - drop, out), (b, y0 + thick - drop, out), (a, y0 + thick - drop, out)], c)
        for x, flip in ((a, 1), (b, -1)):
            self.part.quad([(x, y0, 0), (x, y0 - drop, out), (x, y0 + thick - drop, out), (x, y0 + thick, 0)][::flip], c)
        return self

    def ledge(self, thick=0.22, out=0.25, colour=None, y=None, x0=None, x1=None):
        a, b = self.span(x0, x1)
        y0 = self.y if y is None else y
        c = colour or self.wall
        self.part.box(a - 0.04, y0 - thick * 0.55, 0, b + 0.04, y0, out, c, "b")
        self.part.box(a - 0.01, y0 - thick, 0, b + 0.01, y0 - thick * 0.55, out * 0.6, c, "bt")
        self.taken.append((a, y0 - thick, b, y0))
        return self

    def box(self, x0, y0, z0, x1, y1, z1, colour, skip=""):
        self.part.box(x0, y0, z0, x1, y1, z1, colour, skip)
        if z1 > 0.005:
            self.taken.append((x0, y0, x1, y1))
        return self

    def plant(self, thing, x, y, z, size=1.0, tones=plants.GREEN):
        gx, gy, gz = self.world(x, y, z)
        plants.plant(thing, gx, gy, gz, size, tones)
        return self

    def hedge(self, x0, x1, y, z, high, tones=plants.GREEN):
        p, q = self.world(x0, y, z), self.world(x1, y, z)
        plants.row((p[0], p[2]), (q[0], q[2]), y, high, tones)
        return self

    def parapet(self, deep=0.3, colour=None):
        """The front stands a little above the roof, so it needs a back."""
        a, b, y = 0.0, self.long, self.y
        self.part.quad([(b, self.high - 0.4, -deep), (a, self.high - 0.4, -deep), (a, y, -deep), (b, y, -deep)], colour or self.wall)
        self.part.quad([(a, y, 0), (b, y, 0), (b, y, -deep), (a, y, -deep)], colour or self.wall)
        # A capping stone, a little wider than the wall.
        self.part.box(a - 0.02, y, -deep - 0.05, b + 0.02, y + 0.07, 0.06, paint(mixed((colour or self.wall)[1:], "#8f897d", 0.35)) if (colour or self.wall).startswith("c#") else colour or self.wall)
        for x, flip in ((a, 1), (b, -1)):
            self.part.quad([(x, self.high - 0.4, -deep), (x, self.high - 0.4, 0), (x, y, 0), (x, y, -deep)][::flip], colour or self.wall)
        return self

    def picture(self, art, x0, y0, x1, y1, z=0.05, board=None):
        """Leaves room for a picture. With `board` it hangs on a panel of that colour."""
        if board:
            self.part.box(x0 - 0.05, y0 - 0.05, 0, x1 + 0.05, y1 + 0.05, z, board, "b")
        self.taken.append((x0, y0, x1, y1))
        PICTURES.append({"art": art, "size": [round(x1 - x0, 2), round(y1 - y0, 2)], "corners": [self.world(x, y, z + 0.02) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]})
        return self

    def world(self, x, y, z):
        return [round(self.a[0] + self.c * x - self.s * z, 3), round(y, 3), round(self.a[1] + self.s * x + self.c * z, 3)]

    def turned(self, i, wall=None, high=None):
        """Another side of the same house, to decorate like a front. Its plain wall goes."""
        other = House.__new__(House)
        other.__dict__.update(self.__dict__)
        n = len(self.points)
        other.a, other.b = self.points[i], self.points[(i + 1) % n]
        other.long = math.hypot(other.b[0] - other.a[0], other.b[1] - other.a[1])
        other.c, other.s = (other.b[0] - other.a[0]) / other.long, (other.b[1] - other.a[1]) / other.long
        other.part, other.y, other.wall, other.taken = Shape(), 0.0, wall or self.wall, []
        other.turned_from = self
        other.high = high or self.high
        for k, face in enumerate(self.body.faces[:n - 1]):
            if k == i - 1:
                for v in face:
                    x, my, y = self.body.verts[v]
                    self.body.verts[v] = (x + 0.45 * other.s, my + 0.45 * other.c, y)
        return other

    def settle(self, s):
        """Moves the front to its place in the town."""
        base = len(s.verts)
        for x, mz, y in self.part.verts:
            wx, _, wz = self.a[0] + self.c * x + self.s * mz, 0, self.a[1] + self.s * x - self.c * mz
            s.verts.append((wx, -wz, y))
        s.faces += [tuple(i + base for i in f) for f in self.part.faces]
        s.materials += self.part.materials


def shade(colour, k):
    return "#" + "".join(f"{max(0, min(255, round(int(colour[i:i + 2], 16) * k))):02x}" for i in (1, 3, 5))


DONE = []


def house(*args, **more):
    h = House(*args, **more)
    DONE.append(h)
    return h


def side_of(h, i, **more):
    other = h.turned(i, **more)
    DONE.append(other)
    return other
