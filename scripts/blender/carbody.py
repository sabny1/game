"""Builds car bodies the way a panel shop would: smooth volumes first, then openings.

A lower body and a glasshouse are subdivided from coarse cages. Windows, lamps,
grilles and shut lines are cut out of them, and what fills an opening is cut from
the same surface, so everything follows the curves. +Y is forward, metres.
"""
import math

import bmesh
import bpy
import numpy as np

from shapes import lathe, new_object, rounded_box, scene


def curve(table, y):
    """Smooth curve through (y, value) pairs without overshooting."""
    ys, vs = np.array([p[0] for p in table], float), np.array([p[1] for p in table], float)
    if len(ys) == 1:
        return vs[0]
    d = np.diff(vs) / np.diff(ys)
    m = np.zeros(len(vs))
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(d)):
        m[i] = 0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])
    i = int(np.clip(np.searchsorted(ys, y) - 1, 0, len(d) - 1))
    h = ys[i + 1] - ys[i]
    t = np.clip((y - ys[i]) / h, 0, 1)
    return (1 + 2 * t) * (1 - t) ** 2 * vs[i] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * vs[i + 1] + t * t * (t - 1) * h * m[i + 1]


def smooth(a, b, t):
    t = min(1, max(0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


def boxgrid(name, rows, columns, stations, place, material, levels=2):
    """A closed box of quads: `place(s, f, r)` gives each cage point.

    s runs along the length, f across (-1..1), r up (0..1)."""
    index, verts, faces = {}, [], []
    fs = [-c for c in columns[:0:-1]] + list(columns)
    ns, nf, nr = len(stations), len(fs), len(rows)

    def at(i, j, k):
        key = (i, j, k)
        if key not in index:
            index[key] = len(verts)
            verts.append(place(stations[i], fs[j], rows[k]))
        return index[key]

    for i in range(ns - 1):
        for j in range(nf - 1):
            for k in (0, nr - 1):
                faces.append((at(i, j, k), at(i, j + 1, k), at(i + 1, j + 1, k), at(i + 1, j, k)))
        for k in range(nr - 1):
            for j in (0, nf - 1):
                faces.append((at(i, j, k), at(i, j, k + 1), at(i + 1, j, k + 1), at(i + 1, j, k)))
    for j in range(nf - 1):
        for k in range(nr - 1):
            for i in (0, ns - 1):
                faces.append((at(i, j, k), at(i, j + 1, k), at(i, j + 1, k + 1), at(i, j, k + 1)))
    o = new_object(name, verts, faces, material, angle=180)
    outwards(o)
    m = o.modifiers.new("s", "SUBSURF")
    m.levels = levels
    apply(o, m)
    return o


def outwards(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()


def apply(o, modifier):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def copy(o, offset=0.0, material=None):
    c = o.copy()
    c.data = o.data.copy()
    scene.collection.objects.link(c)
    if offset:
        normals = [v.normal.copy() for v in c.data.vertices]
        for v, n in zip(c.data.vertices, normals):
            v.co += n * offset
    if material:
        c.data.materials.clear()
        c.data.materials.append(bpy.data.materials[material])
        c.data.polygons.foreach_set("material_index", [0] * len(c.data.polygons))
    return c


def rounded(points, radius, steps=4):
    """A polygon with its corners rounded. A point may carry its own radius."""
    out = []
    n = len(points)
    for i, p in enumerate(points):
        r = p[2] if len(p) > 2 else radius
        p, a, b = np.array(p[:2], float), np.array(points[i - 1][:2], float), np.array(points[(i + 1) % n][:2], float)
        u, v = a - p, b - p
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        u, v = u / lu, v / lv
        half = math.acos(np.clip(np.dot(u, v), -1, 1)) / 2
        cut = min(r / max(math.tan(half), 1e-3), lu * 0.45, lv * 0.45)
        if cut < 1e-4 or half > 1.5:
            out.append(tuple(p))
            continue
        s, e = p + u * cut, p + v * cut
        for k in range(steps + 1):
            t = k / steps
            out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e))
    return out


def prism(axis, outline, low, high, material="trim"):
    """Extrudes a flat outline along an axis. Outlines: x→(y,z), y→(x,z), z→(x,y)."""
    put = {"x": lambda a, b, c: (c, a, b), "y": lambda a, b, c: (a, c, b), "z": lambda a, b, c: (a, b, c)}[axis]
    n = len(outline)
    verts = [put(a, b, low) for a, b in outline] + [put(a, b, high) for a, b in outline]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = new_object("prism", verts, faces, material, smooth=False)
    outwards(o)
    return o


def strip(points, width=0.007, closed=False):
    """The outline of a thin line through points, for shut lines."""
    p = np.array(points, float)
    if closed:
        p = np.vstack([p, p[:1]])
    d = np.gradient(p, axis=0)
    if closed:
        d[0] = d[-1] = (p[1] - p[0]) + (p[-1] - p[-2])
    d /= np.linalg.norm(d, axis=1)[:, None]
    n = np.stack([-d[:, 1], d[:, 0]], 1) * width / 2
    return [tuple(q) for q in p + n] + [tuple(q) for q in (p - n)[::-1]]


def mirrored(outline):
    return [(-a, b) for a, b in outline][::-1]


def merge(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def boolean(target, tool, operation):
    m = target.modifiers.new("cut", "BOOLEAN")
    m.operation, m.object, m.solver = operation, tool, "EXACT"
    m.use_self = len(tool.data.polygons) > 60
    m.material_mode = "TRANSFER"
    apply(target, m)


def follow(o, source):
    """Takes the shading of the uncut surface, so cuts leave no dents in reflections."""
    m = o.modifiers.new("n", "DATA_TRANSFER")
    m.object = source
    m.use_loop_data = True
    m.data_types_loops = {"CUSTOM_NORMAL"}
    m.loop_mapping = "POLYINTERP_NEAREST"
    apply(o, m)


class Skin:
    """One volume with its openings. Cutters are gathered and applied at once."""

    def __init__(self, whole):
        self.whole = whole
        self.cutters = []
        self.parts = []

    def open(self, axis, outline, low, high, material="trim", mirror=False):
        self.cutters.append(prism(axis, outline, low, high, material))
        if mirror:
            if axis == "x":
                self.cutters.append(prism(axis, outline, -high, -low, material))
            else:
                self.cutters.append(prism(axis, mirrored(outline), low, high, material))

    def fill(self, axis, outline, low, high, material, sink=0.004, mirror=False):
        """A piece of the same surface, sunk (or raised, when negative) a little."""
        spans = [(outline, low, high)]
        if mirror:
            spans.append((outline, -high, -low) if axis == "x" else (mirrored(outline), low, high))
        for shape, a, b in spans:
            piece = copy(self.whole, -sink, material)
            source = copy(piece)
            tool = prism(axis, shape, a, b, material)
            boolean(piece, tool, "INTERSECT")
            bpy.data.objects.remove(tool)
            if len(piece.data.polygons):
                follow(piece, source)
                hollow(piece, source)
                self.parts.append(piece)
            else:
                print("empty piece", axis, outline[0], a, b)
            bpy.data.objects.remove(source)

    def finish(self):
        body = copy(self.whole)
        if self.cutters:
            tool = merge(self.cutters)
            boolean(body, tool, "DIFFERENCE")
            bpy.data.objects.remove(tool)
            follow(body, self.whole)
        bpy.data.objects.remove(self.whole)
        return [body, *self.parts]


def hollow(piece, source):
    """Only the outer face of a filling can be seen; drops the rest of the solid."""
    from mathutils.bvhtree import BVHTree

    tree = BVHTree.FromPolygons([v.co for v in source.data.vertices], [p.vertices for p in source.data.polygons])
    bm = bmesh.new()
    bm.from_mesh(piece.data)
    gone = []
    for f in bm.faces:
        spot, normal, _, distance = tree.find_nearest(f.calc_center_median())
        if distance is None or distance > 0.006 or f.normal.dot(normal) < 0.3:
            gone.append(f)
    kept = len(bm.faces) - len(gone)
    if kept:
        normals = None
        bmesh.ops.delete(bm, geom=gone, context="FACES")
        bm.to_mesh(piece.data)
    bm.free()


# ---- Wheels ----


def alloy(x, y, radius, width, design="five", disc=True, colour="rim"):
    """A tyre with shoulders and grooves around a wheel with depth."""
    s = 1 if x > 0 else -1
    r, w = radius, width / 2
    wall = r * 0.7 if design != "steel" else r * 0.64
    tyre = [(wall, -w * 0.9), (r * 0.84, -w), (r * 0.95, -w * 0.96), (r * 0.99, -w * 0.8)]
    for g in (-0.4, 0, 0.4):
        tyre += [(r, w * (g - 0.09)), (r * 0.972, w * (g - 0.07)), (r * 0.972, w * (g + 0.07)), (r, w * (g + 0.09))]
    tyre += [(r * 0.99, w * 0.8), (r * 0.95, w * 0.96), (r * 0.84, w), (wall * 1.03, w * 0.93), (wall, w * 0.86)]
    at = (x, y, r)
    parts = [lathe([(a, s * b) for a, b in tyre], at, "rubber", segments=36)]
    q = lambda pts, m, n=36: parts.append(lathe([(a, s * b) for a, b in pts], at, m, segments=n))
    q([(wall * 1.02, w * 0.86), (wall * 1.0, w * 0.93), (wall * 0.95, w * 0.9), (wall * 0.9, w * 0.5), (wall * 0.88, -w * 0.3)], colour)
    q([(wall * 0.9, -w * 0.28), (0.001, -w * 0.3)], "trim", 20)
    if disc:
        q([(wall * 0.72, w * 0.02), (wall * 0.72, w * 0.08), (wall * 0.3, w * 0.09)], "steel", 28)
    face = w * 0.72
    if design == "steel":
        # A pressed wheel behind a plastic cover with slots.
        q([(wall * 0.97, w * 0.72), (wall * 0.8, w * 0.86), (wall * 0.45, w * 0.8), (wall * 0.25, w * 0.92), (0.001, w * 0.95)], colour)
        for k in range(10):
            a = 2 * math.pi * k / 10
            parts.append(rounded_box((0.012, wall * 0.13, wall * 0.17), (x + s * w * 0.83, y + math.sin(a) * wall * 0.7, r + math.cos(a) * wall * 0.7), "trim", 0.006, (-a, 0, 0), 1))
        return parts
    q([(wall * 0.27, face * 0.6), (wall * 0.25, face * 1.02), (wall * 0.16, face * 1.1), (wall * 0.15, face * 1.0), (0.001, face * 1.0)], colour, 20)
    count, twin, thick = {"five": (5, 0.0, 0.2), "twin": (5, 0.15, 0.1), "multi": (10, 0.0, 0.09), "six": (6, 0.0, 0.2), "ten": (10, 0.0, 0.075)}[design]
    for k in range(count):
        for side in (-1, 1) if twin else (0,):
            a = 2 * math.pi * k / count + side * twin
            u, v = np.array((math.sin(a), math.cos(a))), np.array((math.cos(a), -math.sin(a)))
            inner, outer = wall * 0.2, wall * 0.93
            verts = []
            for rr, half, out in ((inner, thick * 0.8, 1.0), (wall * 0.55, thick * 0.62, 0.96), (outer, thick * 1.0, 1.08)):
                for side_, depth in ((-1, 0.45), (-0.8, 1), (0.8, 1), (1, 0.45)):
                    p = u * rr + v * side_ * half * wall
                    verts.append((x + s * face * out * depth, y + p[0], r + p[1]))
            faces = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(2) for j in range(3)]
            spoke = new_object("spoke", verts, [f if s < 0 else f[::-1] for f in faces], colour, angle=35)
            parts.append(spoke)
    for k in range(5):
        a = 2 * math.pi * (k + 0.5) / 5
        parts.append(lathe([(0.009, s * face * 0.9), (0.009, s * face * 1.06), (0.001, s * face * 1.06)], (x, y + math.sin(a) * wall * 0.2, r + math.cos(a) * wall * 0.2), "trim", segments=6))
    return parts


# ---- The whole car ----


class Car:
    """Tables describe the lower body along y; see vehicles.py for examples.

    half: widest half width. low / shoulder / hood: heights of the sill, the shoulder
    under the windows and the crown in the middle. nose / tail: (height, y) profiles.
    house: glasshouse as dict(front=(y at belt, y at roof), rear=(...), belt, roof
    table, base half width, top half width).
    """

    def __init__(self, half, low, shoulder, crown, nose, tail, bulge=(0.13, 0.07), tuck=0.05, crease=0.55, wheels=(), radius=0.3, tread=0.2, flare=0.016, sides=None):
        self.half, self.low, self.shoulder, self.crown, self.nose, self.tail = half, low, shoulder, crown, nose, tail
        self.bulge, self.wheels, self.radius, self.tread = bulge, wheels, radius, tread
        self.parts = []
        start, end = min(y for _, y in tail), max(y for _, y in nose)
        self.start, self.end = start, end
        inner = np.linspace(start + 0.24, end - 0.26, 13)
        stations = [start, start + 0.06, *inner, end - 0.07, end]
        rows = [0, 0.09, 0.3, 0.52, 0.72, 0.9, 1]
        columns = [0, 0.4, 0.74, 0.93, 1]
        # How far the side stands in from the widest point, by height.
        sides = sides or [(0, tuck), (0.09, tuck * 0.55), (0.3, 0.006), (0.52, 0.0), (0.72, 0.004), (0.9, 0.022), (1, 0.05)]

        def place(s, f, r):
            lo, hi = curve(low, s), curve(shoulder, s)
            z = lo + (hi - lo) * r
            w = curve(half, s) - curve(sides, r)
            if r == 1:
                z += curve(crown, s) * (1 - abs(f) ** 2.2)
            if r == 0:
                z += 0.02 * abs(f) ** 4
            y = s
            ahead, behind = smooth(end - 0.55, end, s), 1 - smooth(start, start + 0.5, s)
            y += ahead * (curve(nose, z) - end - bulge[0] * abs(f) ** 2.4)
            y += behind * (curve(tail, z) - start + bulge[1] * abs(f) ** 2.6)
            return (f * w, y, z)

        body = boxgrid("body", rows, columns, stations, place, "paint")
        # Arches swell outwards around the wheels.
        for v in body.data.vertices:
            x, y, z = v.co
            for wy in wheels:
                away = math.hypot(y - wy, z - radius * 1.03)
                if abs(x) > 0.4 and z > 0.1:
                    v.co.x += math.copysign(flare * (1 - smooth(radius * 1.2, radius * 1.75, away)), x)
        body.data.update()
        self.body = Skin(body)
        self.house = None
        self.half_at = lambda y: curve(half, y)
        for wy in wheels:
            w = curve(half, wy) + 0.05
            arch = [(wy + math.cos(a) * radius * 1.17, radius * 1.03 + math.sin(a) * radius * 1.17) for a in np.linspace(0, 2 * math.pi, 41)[:-1]]
            self.body.open("x", arch, w - 0.36, w + 0.2, "trim", mirror=True)

    def glasshouse(self, front, rear, belt, roof, base, top, plan=(0.12, 0.05), crown=0.035, lean=1.15, round_=0.1):
        """front, rear: (y at the belt, y at the roof). belt: height. roof: (y, height) table."""
        self.belt = belt
        dip = 0.1
        rows = [0, 0.12, 0.45, 0.8, 0.945, 1]
        ends = lambda t, pair, bend: pair[0] + (pair[1] - pair[0]) * (t + bend * t * (1 - t))
        columns = [0, 0.45, 0.8, 0.95, 1]
        stations = [0, 0.035, 0.14, 0.32, 0.5, 0.68, 0.86, 0.965, 1]

        def place(s, f, r):
            t = (r * 1.12 - 0.12) if r < 1 else 1.0
            fy, ry = ends(max(t, -0.12), front, 0.12), ends(max(t, -0.12), rear, 0.16)
            y = ry + (fy - ry) * s
            z = belt + (curve(roof, y) - belt) * t
            w = curve(base, y) + (curve(top, y) - curve(base, y)) * max(t, 0) ** lean
            if r == 1:
                z += crown * (1 - abs(f) ** 2)
            y -= plan[0] * abs(f) ** 2.4 * smooth(0.5, 1, s)
            y += plan[1] * abs(f) ** 2.4 * (1 - smooth(0, 0.5, s))
            return (f * w, y, z)

        house = boxgrid("house", rows, columns, stations, place, "paint")
        self.house = Skin(house)
        glass = copy(house, -0.011, "glass")
        self.parts.append(glass)
        return self

    def windows(self, outline, radius=0.035, pillars=(), low=0.25):
        """One opening along each side; pillars are (y at belt, y at roof, width)."""
        shape = rounded(outline, radius)
        self.house.open("x", shape, low, 1.4, "seal", mirror=True)
        zs = [p[1] for p in shape]
        lo, hi = min(zs) - 0.005, max(zs) + 0.005
        for a, b, width in pillars:
            self.house.fill("x", [(a - width / 2, lo), (a + width / 2, lo), (b + width / 2, hi), (b - width / 2, hi)], low, 1.4, "gloss", 0.007, mirror=True)

    def screen(self, outline, front=True, radius=0.05, middle=0.0):
        """Windscreen or rear window, from its (x, z) outline seen head on (right half)."""
        full = rounded(outline + [(-x, *rest) for x, *rest in outline[::-1]], radius)
        self.house.open("y", full, middle if front else -9, 9 if front else middle, "seal")

    def seams(self, *lines, axis="x", low=0.2, high=1.6, width=0.007, mirror=True, skin=None):
        for line in lines:
            (skin or self.body).open(axis, strip(line, width), low, high, "seal", mirror=mirror)

    def rolling(self, design="five", width=None, inset=0.012, colour="rim"):
        for wy in self.wheels:
            for s in (-1, 1):
                x = s * (curve(self.half, wy) - (width or self.tread) / 2 - inset)
                self.parts += alloy(x, wy, self.radius, width or self.tread, design, colour=colour)

    def side_at(self, y, z):
        """Half width of the finished surface at a spot, straight from the mesh."""
        for skin in (self.body, self.house):
            if skin is None:
                continue
            hit, spot, *_ = skin.whole.ray_cast((3, y, z), (-1, 0, 0))
            if hit:
                return spot.x
        return curve(self.half, y)

    def surface(self, x, z, front=True):
        """Where the nose or tail stands at a spot seen head on."""
        hit, spot, *_ = self.body.whole.ray_cast((x, 9 if front else -9, z), (0, -1 if front else 1, 0))
        return spot.y if hit else (self.end if front else self.start)

    def height(self, x, y):
        for skin in (self.house, self.body):
            if skin is None:
                continue
            hit, spot, *_ = skin.whole.ray_cast((x, y, 9), (0, 0, -1))
            if hit:
                return spot.z
        return 1

    def handles(self, *spots, chrome=False):
        for y, z in spots:
            x = self.side_at(y, z)
            self.body.open("x", rounded([(y - 0.075, z - 0.028), (y + 0.075, z - 0.028), (y + 0.075, z + 0.02), (y - 0.075, z + 0.02)], 0.02), x - 0.02, x + 0.2, "gloss", mirror=True)
            for s in (-1, 1):
                self.parts.append(rounded_box((0.016, 0.2, 0.026), (s * (x + 0.016), y - 0.01, z + 0.004), "chrome" if chrome else "paint", 0.008))
                for e in (-0.09, 0.075):
                    self.parts.append(rounded_box((0.03, 0.026, 0.024), (s * (x + 0.004), y + e, z + 0.004), "chrome" if chrome else "paint", 0.008))

    def mirrors(self, y, z, size=(0.19, 0.1, 0.135), stalk=0.05, colour="paint"):
        x = self.side_at(y, z)
        for s in (-1, 1):
            w, d, h = size
            cx = s * (x + stalk + w / 2)
            shell = rounded_box((w, d, h), (cx, y - 0.02, z + 0.035), colour, 0.045, (0, 0, s * 0.12), 4)
            self.parts.append(shell)
            self.parts.append(rounded_box((w * 1.02, d * 0.5, h * 0.32), (cx, y - 0.01, z + 0.035 - h * 0.42), "gloss", 0.02, (0, 0, s * 0.12), 2))
            self.parts.append(rounded_box((stalk + 0.09, 0.05, 0.03), (s * (x + stalk / 2), y + 0.0, z - 0.012), "gloss", 0.012))
            self.parts.append(rounded_box((w * 0.86, 0.008, h * 0.76), (cx, y - 0.02 - d / 2 - 0.001, z + 0.037), "mirror", 0.004, (0, 0, s * 0.12), 1))
            self.parts.append(rounded_box((w * 0.35, 0.012, 0.014), (cx + s * w * 0.22, y + 0.03 , z + 0.045), "amber", 0.005, (0, 0, -s * 0.2)))

    def plate(self, z, front=True, size=(0.43, 0.135)):
        y = self.surface(0, z, front)
        s = 1 if front else -1
        self.parts.append(rounded_box((size[0] + 0.03, 0.02, size[1] + 0.03), (0, y + s * 0.006, z), "trim", 0.008))
        self.parts.append(rounded_box((size[0], 0.012, size[1]), (0, y + s * 0.016, z), "plate", 0.004))

    def wipers(self, y, z, count=2, reach=0.55, slope=0.5):
        for k in range(count):
            x = (-0.42, 0.18, 0.5)[k]
            mid = (x + reach / 2 * 0.98, y - 0.05, z + 0.055)
            self.parts.append(rounded_box((reach, 0.016, 0.018), mid, "trim", 0.005, (slope, -0.1, 0.05)))

    def finish(self):
        for skin in (self.body, self.house):
            if skin:
                self.parts += skin.finish()
        return self.parts
