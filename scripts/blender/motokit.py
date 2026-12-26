"""Parts to build motorbikes from: thin moulded panels, castings, tubes and wheels you can see through.

Side panels are traced as outlines in (y, z) and given a relief: how far they stand
out at a few spots, with creases where two planes meet. +Y is forward, metres.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from carbody import apply, copy, curve, outwards, prism, rounded
from shapes import new_object, rounded_box as box, scene, tube


def v3(*p):
    return np.array(p, float)


# ---- Panels ----


class Relief:
    """x over (y, z): a smooth sheet through the given spots, with ridges along creases.

    creases: (polyline, height, reach) – a straight-sided ridge, so its edge stays crisp.
    """

    def __init__(self, spots, creases=()):
        p = np.array(spots, float)
        self.p, self.creases = p[:, :2], [(np.array(a, float), h, w) for a, h, w in creases]
        n = len(p)
        a = np.zeros((n + 3, n + 3))
        a[:n, :n] = self._k(np.linalg.norm(p[:, None, :2] - p[None, :, :2], axis=2)) + np.eye(n) * 1e-5
        a[:n, n], a[:n, n + 1 :] = 1, p[:, :2]
        a[n:, :n] = a[:n, n:].T
        self.w = np.linalg.lstsq(a, np.r_[p[:, 2] - self._ridge(p[:, :2]), 0, 0, 0], rcond=None)[0]

    @staticmethod
    def _k(r):
        return np.where(r > 1e-9, r * r * np.log(np.maximum(r, 1e-9)), 0)

    def _ridge(self, q):
        out = np.zeros(len(q))
        for line, height, reach in self.creases:
            best = np.full(len(q), 1e9)
            for a, b in zip(line, line[1:]):
                d = b - a
                t = np.clip(((q - a) @ d) / (d @ d), 0, 1)
                best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * d, axis=1))
            out += height * np.maximum(0, 1 - best / reach)
        return out

    def __call__(self, q):
        q = np.atleast_2d(np.array(q, float))
        n = len(self.p)
        r = np.linalg.norm(q[:, None] - self.p[None], axis=2)
        return self._k(r) @ self.w[:n] + self.w[n] + q @ self.w[n + 1 :] + self._ridge(q)


def inside(poly, q):
    p = np.array(poly, float)
    a, b = p, np.roll(p, -1, 0)
    out = np.zeros(len(q), bool)
    for (y0, z0), (y1, z1) in zip(a, b):
        cross = ((z0 > q[:, 1]) != (z1 > q[:, 1])) & (q[:, 0] < (y1 - y0) * (q[:, 1] - z0) / ((z1 - z0) or 1e-12) + y0)
        out ^= cross
    return out


def finish(o, thick, bevel, angle=28):
    if thick:
        m = o.modifiers.new("t", "SOLIDIFY")
        m.thickness, m.offset = thick, -1
        apply(o, m)
    if bevel:
        m = o.modifiers.new("b", "BEVEL")
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, 2, "ANGLE", math.radians(55)
        m.use_clamp_overlap = True
        apply(o, m)
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=math.radians(angle))
    return o


def plate(outline, relief, material="paint", thick=0.004, radius=0.012, step=0.02, decals=(), bevel=0.0016, sides=(1, -1), angle=28):
    """A moulded panel on both sides of the bike."""
    if not callable(relief):
        relief = Relief(relief)
    edge = rounded(outline, radius, 4) if radius else [tuple(p[:2]) for p in outline]
    rim = []
    for a, b in zip(edge, edge[1:] + edge[:1]):
        a, b = np.array(a), np.array(b)
        for k in range(max(1, int(np.linalg.norm(b - a) / step))):
            rim.append(a + (b - a) * k / max(1, int(np.linalg.norm(b - a) / step)))
    rim = np.array(rim)
    points = [tuple(p) for p in rim]
    n = len(points)
    edges = [(i, (i + 1) % n) for i in range(n)]
    lines = [(list(c[0]), False) for c in relief.creases] if isinstance(relief, Relief) else []
    lines += [(list(rounded(d, 0.004, 2)), True) for d, _ in decals]
    for line, closed in lines:
        line = [np.array(p[:2], float) for p in line]
        pairs = list(zip(line, line[1:] + line[:1])) if closed else list(zip(line, line[1:]))
        for a, b in pairs:
            k = max(1, int(np.linalg.norm(b - a) / step))
            run = [a + (b - a) * i / k for i in range(k + 1)]
            at = len(points)
            points += [tuple(p) for p in run]
            edges += [(at + i, at + i + 1) for i in range(k)]
    lo, hi = rim.min(0), rim.max(0)
    grid = []
    for j, z in enumerate(np.arange(lo[1], hi[1], step * 0.87)):
        for y in np.arange(lo[0] + (j % 2) * step / 2, hi[0], step):
            grid.append((y, z))
    grid = np.array(grid) if grid else np.zeros((0, 2))
    if len(grid):
        keep = inside(rim, grid)
        fixed = np.array(points)
        keep &= np.min(np.linalg.norm(grid[:, None] - fixed[None], axis=2), axis=1) > step * 0.45
        points += [tuple(p) for p in grid[keep]]
    flat, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in points], edges, [], 0, 1e-5)
    flat = np.array([tuple(p) for p in flat])
    faces = [tuple(f) for f in faces]
    middle = np.array([flat[list(f)].mean(0) for f in faces])
    good = inside(rim, middle)
    faces = [f for f, g in zip(faces, good) if g]
    middle = middle[good]
    names = np.array([material] * len(faces), dtype=object)
    for shape, m in decals:
        names[inside(rounded(shape, 0.004, 2), middle)] = m
    x = relief(flat)
    out = []
    for s in sides:
        verts = np.c_[s * x, flat]
        turned = [f if s > 0 else f[::-1] for f in faces]
        o = new_object("plate", verts, turned, list(names) if decals else material, angle=angle)
        out.append(finish(o, thick, bevel, angle))
    return out


def cage(verts, faces, creases, material, levels, thick, bevel, angle=30):
    o = new_object("cage", verts, faces, material, angle=180)
    if not thick:
        outwards(o)
    if creases:
        layer = o.data.attributes.new("crease_edge", "FLOAT", "EDGE")
        for e in o.data.edges:
            layer.data[e.index].value = creases.get(tuple(sorted(e.vertices)), 0)
    m = o.modifiers.new("s", "SUBSURF")
    m.levels, m.boundary_smooth = levels, "PRESERVE_CORNERS"
    apply(o, m)
    return finish(o, thick, bevel, angle)


def patch(net, material="paint", thick=0.004, sym=False, rows=(), cols=(), hold=0.9, levels=2, bevel=0.0016, sides=(1, -1)):
    """A panel from a small net of points. `sym` spans the middle; its first column is at x = 0."""
    net = [[tuple(p) for p in row] for row in net]
    if sym:
        net = [[(-x, y, z) for x, y, z in row[:0:-1]] + row for row in net]
        off = len(net[0]) // 2
        cols = [c for k in cols for c in {off + k, off - k}]
        sides = (1,)
    out = []
    h, w = len(net), len(net[0])
    for s in sides:
        verts = [(s * x, y, z) for row in net for x, y, z in row]
        faces = [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(h - 1) for j in range(w - 1)]
        # Outwards: away from the middle line of the bike, or ahead / up for a panel across it.
        a, b, c, d = [np.array(verts[k]) for k in faces[len(faces) // 2]]
        normal = np.cross(b - a, d - a)
        centre = np.mean(verts, axis=0)
        out_way = np.array((s, 0, 0)) if not sym else np.mean([verts[i * w + w // 2] for i in range(h)], axis=0) - np.mean([verts[i * w] for i in range(h)] + [verts[i * w + w - 1] for i in range(h)], axis=0)
        if np.dot(normal, out_way) < 0:
            faces = [f[::-1] for f in faces]
        creases = {}
        for i in rows:
            for j in range(w - 1):
                creases[tuple(sorted((i * w + j, i * w + j + 1)))] = hold
        for j in cols:
            for i in range(h - 1):
                creases[tuple(sorted((i * w + j, (i + 1) * w + j)))] = hold
        out.append(cage(verts, faces, creases, material, levels, thick, bevel))
    return out


def hull(stations, material="paint", creases={}, ends=0.0, levels=2, angle=35):
    """A closed body. Each station: (y, [(x, z), …]) from the top middle to the bottom middle,
    or [(x, y, z), …] when it leans. creases: {point index: how sharp}."""
    rings = []
    for st in stations:
        half = [(p[0], st[0], p[1]) for p in st[1]] if isinstance(st, tuple) else [tuple(p) for p in st]
        rings.append(half + [(-x, y, z) for x, y, z in half[-2:0:-1]])
    n, k = len(rings[0]), len(rings[0]) // 2
    verts = [p for r in rings for p in r]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rings) - 1) for j in range(n)]
    for i in (0, len(rings) - 1):
        # Quads across the end, from the top down.
        faces.append((i * n, i * n + 1, i * n + n - 1))
        for j in range(1, k - 1):
            faces.append((i * n + j, i * n + j + 1, i * n + n - j - 1, i * n + n - j))
        faces.append((i * n + k - 1, i * n + k, i * n + k + 1))
    sharp = {}
    for j, hold in creases.items():
        for q in {j, (n - j) % n}:
            for i in range(len(rings) - 1):
                sharp[tuple(sorted((i * n + q, (i + 1) * n + q)))] = hold
    if ends:
        for i in (0, len(rings) - 1):
            for j in range(n):
                sharp[tuple(sorted((i * n + j, i * n + (j + 1) % n)))] = ends
    o = new_object("hull", verts, faces, material, angle=180)
    outwards(o)
    if sharp:
        layer = o.data.attributes.new("crease_edge", "FLOAT", "EDGE")
        for e in o.data.edges:
            layer.data[e.index].value = sharp.get(tuple(sorted(e.vertices)), 0)
    m = o.modifiers.new("s", "SUBSURF")
    m.levels = levels
    apply(o, m)
    o.data.set_sharp_from_angle(angle=math.radians(angle))
    return o


def slab(outline, low, high, material="steel", bevel=0.004, radius=0.01, both=False, axis="x", segments=2):
    """A casting or bracket: an outline pushed through, with its edges broken."""
    out = []
    for a, b in ((low, high), (-high, -low)) if both else ((low, high),):
        o = prism(axis, rounded(outline, radius, 3) if radius else outline, a, b, material)
        out.append(finish(o, 0, bevel, 40))
    return out


# ---- Turned parts, tubes, springs ----


def spin(profile, at, way, material, segments=24, angle=35):
    """Turns (radius, along) points around the line from `at` towards `way`."""
    d = np.array(way, float)
    d /= np.linalg.norm(d)
    u = np.cross(d, (1, 0, 0) if abs(d[0]) < 0.9 else (0, 1, 0))
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    at = np.array(at, float)
    verts = [at + d * t + (u * math.cos(a) + w * math.sin(a)) * r for a in np.linspace(0, 2 * math.pi, segments, endpoint=False) for r, t in profile]
    n = len(profile)
    faces = [(i * n + j, i * n + j + 1, ((i + 1) % segments) * n + j + 1, ((i + 1) % segments) * n + j) for i in range(segments) for j in range(n - 1)]
    o = new_object("spin", verts, faces, material, angle=angle)
    outwards(o)
    return o


def rod(a, b, r, material="steel", sides=12, chamfer=0.0015):
    a, b = np.array(a, float), np.array(b, float)
    long = np.linalg.norm(b - a)
    c = min(chamfer, r * 0.4, long * 0.3)
    return spin([(0.0005, 0), (r - c, 0), (r, c), (r, long - c), (r - c, long), (0.0005, long)], a, b - a, material, sides)


def pipe(points, r, material="trim", sides=10, bends=None):
    """A bent tube of even thickness, or of the thickness given at each point."""
    radii = r if hasattr(r, "__len__") else [r] * len(points)
    return tube(points, radii, material, None, sides)


def cable(points, r=0.0032, material="rubber"):
    return tube(points, [r] * len(points), material, None, 6)


def spring(a, b, r, turns=7, wire=0.005, material="red-paint", sides=6):
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    long = np.linalg.norm(d)
    d /= long
    u = np.cross(d, (1, 0, 0))
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    n = turns * 14
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n
        q = t * turns * 2 * math.pi
        out = u * math.cos(q) + w * math.sin(q)
        c = a + d * long * t + out * r
        for k in range(sides):
            p = 2 * math.pi * k / sides
            verts.append(c + (out * math.cos(p) + d * math.sin(p)) * wire)
    for i in range(n):
        for k in range(sides):
            j = (k + 1) % sides
            faces.append((i * sides + k, i * sides + j, (i + 1) * sides + j, (i + 1) * sides + k))
    o = new_object("spring", verts, faces, material, angle=80)
    outwards(o)
    return o


def shock(a, b, material="red-paint", r=0.026, body="steel"):
    """Spring and damper between two eyes."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    return [
        rod(a, b, 0.009, "chrome"),
        rod(a + d * 0.02, a + (b - a) * 0.45, 0.017, body, 14),
        spring(a + d * 0.045, b - d * 0.035, r, max(5, int(np.linalg.norm(b - a) / 0.03)), 0.0048, material),
        spin([(0.006, 0), (r * 1.2, 0.002), (r * 1.2, 0.01), (0.006, 0.014)], a + d * 0.034, d, body, 16),
        spin([(0.006, 0), (r * 1.2, 0.002), (r * 1.2, 0.01), (0.006, 0.014)], b - d * 0.04, d, body, 16),
        rod(a - v3(0.014, 0, 0), a + v3(0.014, 0, 0), 0.014, "trim"),
        rod(b - v3(0.014, 0, 0), b + v3(0.014, 0, 0), 0.014, "trim"),
    ]


def bolt(at, r=0.006, side=1, material="steel"):
    x, y, z = at
    return spin([(r, 0), (r, 0.004), (r * 0.75, 0.0055), (r * 0.5, 0.0055), (r * 0.45, 0.003), (0.0004, 0.003)], (x, y, z), (side, 0, 0), material, 6, 20)


def ring_of_bolts(at, radius, count, side=1, r=0.005, turn=0.0, material="steel"):
    x, y, z = at
    return [bolt((x, y + radius * math.sin(a), z + radius * math.cos(a)), r, side, material) for a in np.linspace(0, 2 * math.pi, count, endpoint=False) + turn]


# ---- Wheels ----


def tyre(y, r, width, rim_r, tread="road", flat=0.5, wall=None):
    """flat: 0 is a round section, 1 a square one."""
    w = width / 2
    high = r - rim_r
    section = []
    p = 2 + flat * 2.5
    for a in np.linspace(-math.pi * 0.98, 0, 19):
        c, s = math.cos(a), math.sin(a)
        section.append((r - high * 0.62 + high * 0.62 * abs(s) ** (2 / p), w * math.copysign(abs(c) ** (2 / p), c)))
    left = [(rim_r, -w * 0.72), (rim_r + high * 0.1, -w * 0.8), (rim_r + high * 0.17, -w * 0.9), (rim_r + high * 0.19, -w * 0.88)]
    right = [(a, -b) for a, b in left[::-1]]
    parts = [spin(left + section + right, (0, y, r), (1, 0, 0), "rubber", 56, 24)]

    def surface(x):
        c = min(0.999, abs(x) / w)
        s = (1 - c**p) ** (1 / p)
        return r - high * 0.62 + high * 0.62 * s

    verts, faces = [], []

    def tile(corners, up, down=0.004):
        """A block (or a cut, drawn as a darker sliver) lying on the tread."""
        at = len(verts)
        for lift in (-down, up):
            for x, a in corners:
                q = surface(x) + lift
                verts.append((x, y + math.sin(a) * q, r + math.cos(a) * q))
        n = len(corners)
        faces.append(tuple(at + n + k for k in range(n)))
        faces.extend((at + k, at + (k + 1) % n, at + n + (k + 1) % n, at + n + k) for k in range(n))

    if tread == "road":
        n = 26
        for k in range(n):
            a = 2 * math.pi * k / n
            for s in (-1, 1):
                q = a + (math.pi / n if s > 0 else 0)
                for x0, x1, a0, long in ((0.06, 0.62, 0.0, 0.16), (0.5, 0.86, 0.12, 0.09)):
                    t = 0.017 / r
                    tile([(s * w * x0, q + a0), (s * w * x1, q + a0 + long), (s * w * x1, q + a0 + long + t * 0.6), (s * w * x0, q + a0 + t)][:: 1 if s > 0 else -1], 0.0006)
        parts.append(new_object("cuts", verts, faces, "seal", angle=30))
    elif tread in ("knobs", "blocks"):
        n = 30 if tread == "knobs" else 40
        up = 0.013 if tread == "knobs" else 0.006
        for k in range(n):
            a = 2 * math.pi * k / n
            h = (0.55 if tread == "knobs" else 0.72) * math.pi / n
            odd = math.pi / n
            rows = [(-0.2, 0.2, 0), (0.3, 0.62, odd), (-0.62, -0.3, odd), (0.68, 0.92, 0), (-0.92, -0.68, 0)]
            for x0, x1, off in rows:
                tile([(w * x0, a + off - h), (w * x1, a + off - h), (w * x1, a + off + h), (w * x0, a + off + h)], up)
        o = new_object("knobs", verts, faces, "rubber", angle=30)
        parts.append(o)
    outwards(parts[-1])
    return parts


def rim(y, r, rim_r, width, colour="rim", lip=None):
    w = width / 2 * 0.74
    inner = rim_r - 0.022
    shape = [(rim_r + 0.006, -w), (rim_r + 0.006, -w + 0.004), (rim_r - 0.006, -w + 0.007), (rim_r - 0.012, -w * 0.5), (rim_r - 0.012, w * 0.5), (rim_r - 0.006, w - 0.007), (rim_r + 0.006, w - 0.004), (rim_r + 0.006, w), (rim_r - 0.008, w - 0.001), (inner, w * 0.55), (inner - 0.004, 0), (inner, -w * 0.55), (rim_r - 0.008, -w + 0.001), (rim_r + 0.006, -w)]
    parts = [spin(shape, (0, y, r), (1, 0, 0), colour, 56, 30)]
    if lip:
        for s in (-1, 1):
            parts.append(spin([(rim_r + 0.0068, s * (w + 0.0004)), (rim_r - 0.0005, s * (w + 0.0006))], (0, y, r), (1, 0, 0), lip, 56))
    return parts, inner


def spokes(y, r, inner, hub, style, colour, width):
    """Cast spokes with chamfered edges, or a net of wires."""
    parts = []
    if style == "wire":
        n = 36
        for k in range(n):
            a = 2 * math.pi * k / n
            s = 1 if k % 2 else -1
            lean = 0.42 * (1 if (k // 2) % 2 else -1)
            b = a + lean
            p = (s * width * 0.27, y + math.sin(b) * hub, r + math.cos(b) * hub)
            q = (s * 0.006, y + math.sin(a) * inner, r + math.cos(a) * inner)
            parts.append(rod(p, q, 0.0019, "chrome", 5, 0.0005))
            parts.append(rod(np.array(q) + (np.array(p) - q) * 0.0, np.array(q) + (np.array(p) - q) * 0.07, 0.0034, "chrome", 5, 0.0005))
        return parts
    plans = {
        # start angle, end angle, width at hub / middle / rim, depth
        "five": [(k * 0.4 * math.pi, 0.0, (0.05, 0.03, 0.036)) for k in range(5)],
        "fan": [(k * 0.4 * math.pi + s * 0.1, s * 0.13, (0.024, 0.015, 0.021)) for k in range(5) for s in (-1, 1)],
        "swirl": [(k * 0.4 * math.pi + s * 0.09, 0.34 + s * 0.02, (0.028, 0.018, 0.02)) for k in range(5) for s in (-1, 1)],
        "six": [(k * math.pi / 3, 0.0, (0.044, 0.028, 0.036)) for k in range(6)],
        "ten": [(k * 0.2 * math.pi, 0.0, (0.022, 0.012, 0.017)) for k in range(10)],
        "three": [(k * 2 * math.pi / 3 + s * 0.13, s * 0.08, (0.05, 0.03, 0.036)) for k in range(3) for s in (-1, 1)],
    }[style]
    for start, turn, (w0, w1, w2) in plans:
        verts, faces = [], []
        steps = 7
        for i in range(steps):
            t = i / (steps - 1)
            d = hub * 0.8 + (inner + 0.004 - hub * 0.8) * t
            a = start + turn * t**1.2
            half = (w0 + (w1 - w0) * min(1, t * 2.2) if t < 0.45 else w1 + (w2 - w1) * ((t - 0.45) / 0.55) ** 2) / 2
            deep = 0.019 - 0.008 * math.sin(t * math.pi) * 0.9
            out, over = np.array((0, math.sin(a), math.cos(a))), np.array((0, math.cos(a), -math.sin(a)))
            for x, e in ((-deep, -0.62), (-deep, 0.62), (-deep * 0.45, 1), (deep * 0.45, 1), (deep, 0.62), (deep, -0.62), (deep * 0.45, -1), (-deep * 0.45, -1)):
                verts.append(v3(0, y, r) + out * d + over * e * half + v3(x, 0, 0))
        for i in range(steps - 1):
            for k in range(8):
                j = (k + 1) % 8
                faces.append((i * 8 + k, i * 8 + j, (i + 1) * 8 + j, (i + 1) * 8 + k))
        o = new_object("spoke", verts, faces, colour, angle=30)
        outwards(o)
        parts.append(o)
    return parts


def brake(y, r, radius, x, side=1, caliper=0.8, colour="caliper", big=False, holes=True):
    """A drilled disc on its carrier and the caliper that bites it, at an angle around the wheel."""
    at = (x, y, r)
    parts = [spin([(radius, -0.0022), (radius, 0.0022), (radius * 0.74, 0.0022), (radius * 0.74, -0.0022), (radius, -0.0022)], at, (1, 0, 0), "disc", 44)]
    if holes:
        for k in range(30):
            a = 2 * math.pi * k / 30
            d = radius * (0.81 if k % 2 else 0.92)
            for s in (-1, 1):
                parts.append(spin([(0.0045, 0), (0.0004, 0.0001)], (x + s * 0.0024, y + math.sin(a) * d, r + math.cos(a) * d), (s, 0, 0), "seal", 6))
    for k in range(6):
        a = 2 * math.pi * k / 6 + 0.3
        u = np.array((0, math.sin(a), math.cos(a)))
        parts.append(rod(np.array(at) + u * radius * 0.28, np.array(at) + u * radius * 0.78, 0.006, "trim", 6))
    parts.append(spin([(radius * 0.36, -0.005), (radius * 0.36, 0.005), (0.018, 0.006)], at, (1, 0, 0), "trim", 20))
    a = caliper
    c = np.array(at) + np.array((side * 0.004, math.sin(a) * radius * 0.86, math.cos(a) * radius * 0.86))
    long = 0.12 if big else 0.09
    parts.append(box((0.05, long, 0.048), tuple(c), colour, 0.011, (-a, 0, 0), 2))
    parts.append(box((0.058, long * 0.55, 0.034), tuple(c), colour, 0.012, (-a, 0, 0), 2))
    for k in (-1, 1):
        over = np.array((0, math.cos(a), -math.sin(a))) * k * long * 0.27
        parts.append(spin([(0.013, 0), (0.013, 0.004), (0.009, 0.007), (0.0005, 0.007)], c + over + v3(side * 0.027, 0, 0), (side, 0, 0), "steel", 14))
    return parts


def hub(y, r, size, width, colour="trim"):
    s = [(0.012, -width), (size * 0.55, -width), (size * 0.6, -width * 0.8), (size * 0.9, -width * 0.6), (size, -width * 0.42), (size * 0.72, -width * 0.2), (size * 0.72, width * 0.2), (size, width * 0.42), (size * 0.9, width * 0.6), (size * 0.6, width * 0.8), (size * 0.55, width), (0.012, width)]
    return [spin(s, (0, y, r), (1, 0, 0), colour, 28), rod((-width * 1.9, y, r), (width * 1.9, y, r), 0.009, "steel"), rod((-width * 2.0, y, r), (-width * 1.8, y, r), 0.015, "steel", 6), rod((width * 1.8, y, r), (width * 2.0, y, r), 0.015, "steel", 6)]


def wheel(y, r, width, rim_r, style="five", colour="rim", tread="road", flat=0.4, lip=None, core="trim", size=0.045):
    parts = tyre(y, r, width, rim_r, tread, flat)
    ring, inner = rim(y, r, rim_r, width, colour if style != "wire" else (colour if colour != "rim" else "chrome"), lip)
    parts += ring + spokes(y, r, inner, size, style, colour, width) + hub(y, r, size, min(0.062, width * 0.42), core)
    return parts


# ---- Engines ----


def cylinder(at, way, r=0.055, tall=0.11, fins=9, head=0.075, material="steel", cover="chrome", wide=1.35, long=1.2, spark=1):
    """A finned barrel with its head on top."""
    d = np.array(way, float)
    d /= np.linalg.norm(d)
    at = np.array(at, float)
    lean = -math.atan2(d[1], d[2])
    parts = [rod(at - d * 0.02, at + d * (tall + 0.01), r * 0.93, material, 24)]

    def fin(h, grow, thick=0.0032):
        c = at + d * h
        parts.append(box((2 * r * wide * grow, 2 * r * long * grow, thick), tuple(c), material, r * 0.45, (lean, 0, 0), 2) if False else slab_at(c, lean, r * wide * grow, r * long * grow, thick, material))

    for k in range(fins):
        fin(0.012 + (tall - 0.02) * k / (fins - 1), 1.0)
    for k in range(max(3, fins // 3)):
        fin(tall + 0.012 + k * 0.0125, 1.1, 0.004)
    c = at + d * (tall + head * 0.45)
    parts.append(box((r * 1.9, r * 1.75, head * 0.8), tuple(c), material, 0.014, (lean, 0, 0), 2))
    c = at + d * (tall + head * 0.98)
    parts.append(box((r * 2.25, r * 1.95, head * 0.42), tuple(c), cover, 0.013, (lean, 0, 0), 3))
    over = np.array((0, math.cos(lean), math.sin(lean)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = c + v3(sx * r * 0.93, 0, 0) + over * sy * r * 0.72 + d * head * 0.19
            parts.append(spin([(0.0055, 0), (0.0055, 0.005), (0.0004, 0.006)], q, d, "steel", 6))
    if spark:
        q = at + d * (tall + head * 0.3) + v3(spark * r * 0.95, 0, 0)
        parts.append(rod(q, q + v3(spark * 0.045, 0, 0), 0.007, "rubber", 8))
        parts.append(cable([q + v3(spark * 0.045, 0, 0), q + v3(spark * 0.06, 0, 0.03), q + v3(spark * 0.02, -0.01, 0.09)], 0.0035))
    return parts


def slab_at(c, lean, half, along, thick, material):
    """A thin plate with cut corners, for fins."""
    k = 0.28
    o = [(half, along * (1 - k)), (half * (1 - k), along), (-half * (1 - k), along), (-half, along * (1 - k)), (-half, -along * (1 - k)), (-half * (1 - k), -along), (half * (1 - k), -along), (half, -along * (1 - k))]
    cs, sn = math.cos(lean), math.sin(lean)
    verts = []
    for t in (-thick / 2, thick / 2):
        for x, y in o:
            verts.append((c[0] + x, c[1] + y * cs - t * sn, c[2] + y * sn + t * cs))
    faces = [tuple(range(8))[::-1], tuple(range(8, 16))] + [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    o = new_object("fin", verts, faces, material, angle=30)
    outwards(o)
    return o


def cover(y, z, r, x, side, material="steel", dome=0.02, bolts=8, inset=True):
    """A round engine cover with a machined face."""
    profile = [(r, -0.02), (r, dome * 0.35), (r * 0.94, dome * 0.75)]
    profile += [(r * 0.8, dome * 0.8), (r * 0.78, dome * 0.62), (r * 0.5, dome * 0.62), (r * 0.48, dome * 1.0), (0.0005, dome * 1.15)] if inset else [(r * 0.7, dome * 1.05), (r * 0.35, dome * 1.22), (0.0005, dome * 1.27)]
    parts = [spin(profile, (side * x, y, z), (side, 0, 0), material, 36, 30)]
    if bolts:
        parts += ring_of_bolts((side * (x + dome * 0.6), y, z), r * 0.9, bolts, side, 0.0048, 0.2)
    return parts


def chain(y0, z0, r0, y1, z1, r1, x):
    """Links around two sprockets, and the big sprocket."""
    parts = []
    a, b = v3(y0, z0), v3(y1, z1)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array((-d[1], d[0]))
    path = []
    for s, p, q, rp, rq in ((1, a, b, r0, r1), (-1, b, a, r1, r0)):
        long = np.linalg.norm(b - a)
        for t in np.linspace(0, 1, int(long / 0.016), endpoint=False):
            path.append((p + n * s * rp) * (1 - t) + (q + n * s * rq) * t)
        base = math.atan2(*(n * s))
        turn = 1 if s > 0 else 1
        steps = int(math.pi * rq / 0.016)
        for k in range(steps):
            g = math.pi * k / steps
            path.append(q + rq * (n * s * math.cos(g) + d * s * math.sin(g)))
    path = np.array(path)
    verts, faces = [], []
    for i in range(len(path)):
        p, q = path[i], path[(i + 1) % len(path)]
        e = q - p
        long = np.linalg.norm(e)
        if long < 1e-5:
            continue
        e /= long
        m = np.array((-e[1], e[0]))
        wide = 0.0085 if i % 2 else 0.0062
        half = 0.0065 if i % 2 else 0.0045
        at = len(verts)
        for sx in (-half, half):
            for u, v in ((-0.1, -1), (1.1, -1), (1.1, 1), (-0.1, 1)):
                g = p + e * long * u + m * v * wide * 0.8
                verts.append((x + sx, g[0], g[1]))
        faces += [(at, at + 1, at + 2, at + 3), (at + 7, at + 6, at + 5, at + 4), (at, at + 4, at + 5, at + 1), (at + 1, at + 5, at + 6, at + 2), (at + 2, at + 6, at + 7, at + 3), (at + 3, at + 7, at + 4, at)]
    o = new_object("chain", verts, faces, "chain", angle=20)
    outwards(o)
    parts.append(o)
    teeth = []
    count = int(2 * math.pi * r1 / 0.017)
    for k in range(count):
        for t, h in ((0, -0.004), (0.35, 0.005), (0.65, 0.005)):
            g = 2 * math.pi * (k + t) / count
            teeth.append((y1 + math.sin(g) * (r1 + h), z1 + math.cos(g) * (r1 + h)))
    parts.append(prism("x", teeth, x - 0.003, x + 0.003, "steel"))
    parts.append(spin([(r1 * 0.75, 0.0035), (r1 * 0.75, 0.004), (0.02, 0.004)], (x, y1, z1), (1, 0, 0), "seal", 24))
    parts.append(spin([(r1 * 0.75, -0.0035), (r1 * 0.75, -0.004), (0.02, -0.004)], (x, y1, z1), (1, 0, 0), "seal", 24))
    return parts


# ---- Front end ----


def fork(top, axle, gap=0.095, r=0.0205, kind="usual", low="steel", upper="chrome", gaiter=False, clamp="steel", reach=0.0, split=0.52):
    """top, axle: (y, z). kind 'usd' puts the thick part on top."""
    parts = []
    a, b = v3(0, *top), v3(0, *axle)
    d = (b - a) / np.linalg.norm(b - a)
    long = np.linalg.norm(b - a)
    m = a + d * long * split
    for s in (-1, 1):
        x = v3(s * gap, 0, 0)
        if kind == "usd":
            parts.append(rod(a + x - d * 0.01, m + x, r * 1.25, low, 20))
            parts.append(rod(m + x, b + x - d * 0.02, r * 0.95, "chrome", 18))
            parts.append(spin([(r * 1.36, 0), (r * 1.36, 0.016), (r * 1.1, 0.022)], m + x - d * 0.016, d, "trim", 20))
            parts.append(box((0.05, 0.05, 0.09), tuple(b + x * 0.98 - d * 0.02), "trim", 0.014, (math.atan2(d[1], -d[2]), 0, 0)))
        else:
            parts.append(rod(a + x - d * 0.01, m + x + d * 0.05, r, upper, 20))
            parts.append(spin([(r * 1.1, 0), (r * 1.42, 0.004), (r * 1.42, 0.02), (r * 1.3, 0.03), (r * 1.3, long * (1 - split) - 0.07), (r * 1.15, long * (1 - split) - 0.03), (r * 0.5, long * (1 - split) + 0.012)], m + x, d, low, 20))
            parts.append(box((0.04, 0.045, 0.05), tuple(b + x), low, 0.012, (math.atan2(d[1], -d[2]), 0, 0)))
        parts.append(spin([(r * 0.95, 0), (r * 0.95, 0.004), (r * 0.6, 0.006), (r * 0.5, 0.004), (0.0005, 0.004)], a + x - d * 0.01, -d, "steel", 14))
        if gaiter:
            fold = []
            n = 13
            for k in range(n * 2 + 1):
                fold.append((r * (1.95 if k % 2 else 1.4) * (1 - 0.1 * k / (2 * n)), 0.0062 * k))
            parts.append(spin(fold, m + x - d * 0.155, d, "rubber", 18, 20))
    lean = math.atan2(d[1], -d[2])
    for t, thick in ((0.012, 0.03), (0.2, 0.034)):
        c = a + d * long * t
        c2 = c - np.array((0, math.cos(lean), math.sin(lean))) * reach
        parts.append(box((gap * 2 + 0.062, 0.05, thick), tuple(c), clamp, 0.013, (lean, 0, 0), 2))
    back = np.array((0, math.cos(lean), math.sin(lean))) * -(0.035 + reach)
    parts.append(rod(a + back + d * 0.0, a + back + d * long * 0.23, 0.021, "trim", 16))
    parts.append(rod(a + back - d * 0.024, a + back, 0.012, "chrome", 6))
    return parts


def bars(points, r=0.011, grip=0.12, material="trim", ends="trim", levers=True, side_gear=True):
    """points: one half of the bar from the middle out, (x, y, z)."""
    half = [np.array(p, float) for p in points]
    whole = [(-p[0], p[1], p[2]) for p in half[::-1] if p[0] > 1e-6] + [tuple(p) for p in half]
    parts = [pipe(whole, r, material, 12)]
    end, d = half[-1], half[-1] - half[-2]
    d /= np.linalg.norm(d)
    for s in (-1, 1):
        f = v3(s, 1, 1)
        e, way = end * f, d * f
        rib = [(r * 1.2, 0)]
        for k in range(11):
            rib += [(r * 1.62, grip * (k + 0.15) / 11), (r * 1.62, grip * (k + 0.75) / 11), (r * 1.48, grip * (k + 0.85) / 11)]
        rib += [(r * 1.9, grip), (r * 1.9, grip + 0.004), (0.0005, grip + 0.004)]
        parts.append(spin(rib, e - way * grip, way, "rubber", 16, 25))
        parts.append(spin([(r * 1.3, 0), (r * 1.3, 0.018), (r * 0.8, 0.024), (0.0005, 0.024)], e, way, ends, 14))
        if side_gear:
            c = e - way * (grip + 0.028)
            parts.append(box((0.04, 0.036, 0.042), tuple(c), "trim", 0.01))
            parts.append(box((0.012, 0.01, 0.01), tuple(c + v3(-s * 0.004, -0.02, 0.006)), "amber", 0.003))
            parts.append(box((0.01, 0.01, 0.01), tuple(c + v3(s * 0.008, -0.02, -0.008)), "red", 0.003))
        if levers:
            q = e - way * (grip + 0.045)
            parts.append(box((0.034, 0.05, 0.026), tuple(q + v3(0, 0.022, 0)), "trim", 0.008))
            parts.append(tube([q + v3(0, 0.045, 0), q + way * 0.05 + v3(0, 0.055, -0.004), q + way * 0.12 + v3(0, 0.046, -0.01), q + way * 0.185 + v3(0, 0.05, -0.008)], [0.0062, 0.0062, 0.0055, 0.006], "steel", [0.6] * 4, 8))
    return parts, end, d


def mirror(at, foot, shape="oval", material="trim"):
    """A mirror on its stalk, on both sides. The glass looks back."""
    parts = []
    for s in (-1, 1):
        f = v3(s, 1, 1)
        a, b = np.array(at, float) * f, np.array(foot, float) * f
        mid = (a + b) / 2 + v3(s * 0.012, 0.022, 0.0)
        parts.append(tube([b, mid, a], [0.0055, 0.005, 0.0045], material, None, 8))
        parts.append(rod(b - v3(0, 0, 0.012), b + v3(0, 0, 0.012), 0.0085, material, 6))
        w, h = {"oval": (0.072, 0.045), "round": (0.052, 0.052), "sharp": (0.08, 0.04)}[shape]
        if shape == "sharp":
            o = [(-w, -h * 0.2), (-w * 0.6, h * 0.8), (w * 0.7, h), (w, h * 0.35), (w * 0.8, -h * 0.75), (-w * 0.5, -h * 0.9)]
            o = rounded([(x * s, z) for x, z in o], 0.014, 4)
        else:
            o = [(w * math.cos(q) * (1 if shape == "round" else abs(math.cos(q)) ** -0.15), h * math.sin(q)) for q in np.linspace(0.05, 2 * math.pi + 0.05, 26, endpoint=False)]
        c = a + v3(s * w * 0.35, 0, h * 0.35)
        turn = lambda k, y: [(c[0] + x * k, c[1] + y + x * k * s * 0.12, c[2] + z * k) for x, z in o]
        rings = [turn(0.9, -0.004), turn(1.0, -0.006), turn(1.0, 0.002), turn(0.86, 0.016), turn(0.5, 0.026), turn(0.05, 0.029)]
        n = len(o)
        verts = [p for ring in rings for p in ring]
        faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(5) for k in range(n)]
        shell = new_object("mirror", verts, faces, material, angle=40)
        glass = new_object("glass", turn(0.92, -0.003), [tuple(range(n))], "mirror")
        for q in (shell, glass):
            outwards(q)
        if glass.data.polygons[0].normal.y > 0:
            glass.data.flip_normals()
        parts += [shell, glass]
    return parts


def lamp(y, z, r=0.085, shell="trim", ring="chrome", tilt=0.0, grille=False, deep=0.11):
    """A round headlamp: bucket, ring, reflector, bulb and glass ribs."""
    d = v3(0, math.cos(tilt), math.sin(tilt))
    at = v3(0, y, z)
    parts = [
        spin([(0.0005, -deep), (r * 0.42, -deep * 0.98), (r * 0.8, -deep * 0.68), (r * 0.98, -deep * 0.25), (r * 1.0, 0)], at, d, shell, 32),
        spin([(r * 1.0, -0.006), (r * 1.08, -0.002), (r * 1.08, 0.01), (r * 1.0, 0.017), (r * 0.93, 0.013)], at, d, ring, 36),
        spin([(r * 0.94, 0.012), (r * 0.82, -0.012), (r * 0.5, -0.03), (r * 0.2, -0.036)], at, d, "bowl", 30),
        spin([(r * 0.24, -0.036), (r * 0.24, -0.012), (r * 0.16, -0.002), (0.0005, 0.0)], at, d, "headlight", 18),
    ]
    if grille:
        for k in (-2, -1, 0, 1, 2):
            parts.append(rod((-r * math.sqrt(1 - (k / 3.2) ** 2), y + 0.014, z + k * r / 3.2), (r * math.sqrt(1 - (k / 3.2) ** 2), y + 0.014, z + k * r / 3.2), 0.0028, "trim", 6))
    return parts


def indicator(at, way=1, material="amber", stalk=0.05, both=True, size=1.0):
    """at: where the stalk leaves the bike; way: 1 looks ahead, -1 back."""
    parts = []
    for s in (-1, 1) if both else (1,):
        a = np.array(at, float) * v3(s, 1, 1)
        b = a + v3(s * stalk, 0, 0.002)
        parts.append(rod(a, b, 0.0055, "rubber", 8))
        c = b + v3(s * 0.014, 0, 0)
        parts.append(spin([(0.0005, -0.026 * size), (0.012 * size, -0.018 * size), (0.0185 * size, 0.0), (0.0185 * size, 0.004)], c, (0, way, 0), "trim", 14))
        parts.append(spin([(0.018 * size, 0.004), (0.0165 * size, 0.011 * size), (0.009 * size, 0.0155 * size), (0.0005, 0.0165 * size)], c, (0, way, 0), material, 14))
    return parts


def number(y, z, lean=-0.35, bracket=None, wide=0.25, tall=0.095, lamp_=True, back=0.004):
    """A plate as motorbikes here carry it, left without a number."""
    c = v3(0, y, z)
    parts = [box((wide, 0.003, tall), tuple(c), "plate", 0.0012, (lean, 0, 0), 1), box((wide + 0.012, 0.004, tall + 0.012), tuple(c + v3(0, back, -abs(back) / 2 if back < 0 else 0)), "trim", 0.0015, (lean, 0, 0), 1)]
    if bracket:
        parts.append(tube([bracket, (0, (bracket[1] + y) / 2, (bracket[2] + z) / 2 + 0.01), (0, y + 0.012, z + 0.02)], [0.016, 0.014, 0.012], "trim", [0.5] * 3, 8))
    if lamp_:
        parts.append(box((0.05, 0.022, 0.014), tuple(c + v3(0, 0.002, tall / 2 + 0.014)), "trim", 0.004))
    return parts


def guard(y, r, a0, a1, half, material="paint", lift=0.022, drop=0.035, taper=(0.75, 0.55), thick=0.0035, crease=0, rows=9, edge=0.7):
    """A mudguard: follows the wheel from angle a0 to a1 (0 is ahead, π/2 on top)."""
    net = []
    for k in range(rows):
        t = k / (rows - 1)
        a = a0 + (a1 - a0) * t
        w = half * (1 - (1 - taper[0]) * max(0, 1 - t * 3) ** 2 - (1 - taper[1]) * max(0, t * 3 - 2) ** 2)
        q = r + lift
        side = drop * (1 - 0.75 * max(0, 1 - t * 3) ** 2 - 0.75 * max(0, t * 3 - 2) ** 2)
        put = lambda x, d: (x, y + math.cos(a) * (q - d), r + math.sin(a) * (q - d))
        net.append([put(0, 0), put(w * 0.55, 0.003), put(w * 0.95, 0.012), put(w, 0.012 + side)])
    return patch(net, material, thick, sym=True, cols=[crease] if crease else [], hold=edge)


def disc_tail(at, r=0.03, material="taillight", ring="chrome"):
    x, y, z = at
    return [spin([(r * 1.15, 0.012), (r * 1.15, -0.006), (r, -0.012)], at, (0, 1, 0), ring, 24), spin([(r, -0.01), (r * 0.8, -0.02), (0.0005, -0.024)], at, (0, 1, 0), material, 22)]


def peg(at, out=0.1, both=True, rubber=True):
    parts = []
    x, y, z = at
    for s in (-1, 1) if both else (1,):
        a, b = v3(s * x, y, z), v3(s * (x + out), y - 0.01, z + 0.004)
        parts.append(rod(a, b, 0.009, "steel", 10))
        if rubber:
            for k in range(6):
                q = a + (b - a) * (0.28 + 0.13 * k)
                parts.append(spin([(0.0145, 0), (0.0145, 0.0075), (0.0125, 0.0085)], q, b - a, "rubber", 10))
    return parts


def silencer(a, b, r=0.05, material="steel", ends="trim", flat=1.0, tip=0.5):
    """A can with bands, caps and a hollow tail pipe."""
    a, b = np.array(a, float), np.array(b, float)
    long = np.linalg.norm(b - a)
    d = (b - a) / long
    prof = [(r * 0.5, -0.045), (r * 0.62, -0.03), (r * 0.98, 0.0), (r * 1.03, 0.004), (r * 1.03, 0.02), (r, 0.022)]
    return [
        spin(prof, a, d, ends, 28),
        spin([(r, 0.02), (r, long - 0.03)], a, d, material, 28),
        spin([(r, long - 0.032), (r * 1.03, long - 0.03), (r * 1.03, long - 0.008), (r * 0.9, long + 0.004), (r * tip * 1.15, long + 0.006), (r * tip * 1.1, long + 0.02), (r * tip, long + 0.02), (r * tip * 0.95, long - 0.05), (0.0005, long - 0.05)], a, d, ends, 28),
    ]
