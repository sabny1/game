"""The trees of Malang, grown branch by branch and dressed with twigs from twigs.py.

    blender -b --factory-startup -P scripts/blender/trees.py [-- preview]

After the owner's street photographs: old rain trees with great limbs under wide thin crowns
(the city council), trees that fork low and wind upwards (street, and tall over Gajah Mada),
slim pale ones, young tabebuyas (Kayutangan), a fig on its own roots (at the bridge), a
banyan behind a curtain of roots, garden palms and royal palms (Ijen). The great limbs are
laid out by hand towards the places where leaves gather; twigs there grow towards free
light, and each branch is as thick as what it carries. A tree called
x-low is what x looks like from further away. Sizes are read off the photographs.
"""
import math
import os
import random
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from leafwork import Cards, WHAT, bark_look, daylight, export, leaf_look, round_soft, scene  # noqa: E402


class Wood:
    """Tubes with bark that wraps around them; the pictures repeat."""

    def __init__(self):
        self.verts, self.faces, self.uvs, self.colours = [], [], [], []

    def tube(self, points, radii, sides, flare=0.0, seed=0, shade=1.0, wrap=1.1):
        r = random.Random(seed)
        points = [Vector(p) for p in points]
        n = len(points)
        turns = max(1, round(2 * math.pi * radii[0] / wrap))
        side, along = None, 0.0
        base = len(self.verts)
        knobs = [r.uniform(0, 6.28) for _ in range(3)]
        for k, p in enumerate(points):
            d = (points[min(k + 1, n - 1)] - points[max(k - 1, 0)]).normalized()
            side = (d.orthogonal() if side is None else side - d * side.dot(d)).normalized()
            up = d.cross(side)
            if k:
                along += (p - points[k - 1]).length
            for j in range(sides + 1):
                a = 2 * math.pi * j / sides
                q = radii[k] * (1 + 0.07 * math.sin(a * 3 + knobs[0] + along) + 0.05 * math.sin(a * 2 + knobs[1] - along * 1.7))
                if flare:
                    q *= 1 + flare * math.exp(-max(0, p.z) / 0.42) * (0.55 + 0.75 * max(0, math.sin(a * 2.5 + knobs[2])) ** 1.5)
                self.verts.append(p + (side * math.cos(a) + up * math.sin(a)) * q)
                self.uvs.append((turns * j / sides, along / (wrap * 1.0)))
                # Moss and damp near the ground, shade up in the crown.
                foot = min(1, 0.62 + max(0, p.z) * 0.32)
                self.colours.append((shade * foot, shade * (foot * 0.97 + 0.03), shade * foot * 0.96, 1))
        row = sides + 1
        for k in range(n - 1):
            for j in range(sides):
                a = base + k * row + j
                self.faces.append((a, a + 1, a + 1 + row, a + row))

    def object(self, name, look):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        layer = mesh.uv_layers.new(name="UVMap")
        for loop in mesh.loops:
            layer.data[loop.index].uv = self.uvs[loop.vertex_index]
        colour = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(self.colours):
            colour.data[i].color = c
        mesh.shade_smooth()
        mesh.materials.append(look)
        o = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(o)
        return o


def grow(seed, nodes, parent, light, step=0.35, reach=2.4, kill=0.62, rounds=40, droop=0.0):
    """Space colonisation: every point of light pulls the nearest tip a step closer."""
    r = np.random.default_rng(seed)
    nodes, parent = list(nodes), list(parent)
    for _ in range(rounds):
        if not len(light):
            break
        at = np.array(nodes)
        far = np.linalg.norm(light[:, None] - at[None], axis=2)
        near = far.argmin(1)
        close = far[np.arange(len(light)), near]
        pull = {}
        for i in np.nonzero(close < reach)[0]:
            pull.setdefault(int(near[i]), []).append((light[i] - at[near[i]]) / max(close[i], 1e-6))
        if not pull:
            break
        for k, ways in pull.items():
            way = np.mean(ways, axis=0) + r.normal(0, 0.16, 3)
            # Bough tips keep some of the way they were going.
            if parent[k] >= 0:
                way += (at[k] - at[parent[k]]) / step * 0.45
            way[2] -= droop
            p = at[k] + way / max(np.linalg.norm(way), 1e-6) * step
            nodes.append(p)
            parent.append(k)
        at = np.array(nodes)
        light = light[np.linalg.norm(light[:, None] - at[None], axis=2).min(1) > kill]
    return np.array(nodes), parent


def thickness(parent, tip, foot, power=2.35):
    """A branch is as thick as all it carries together."""
    n = len(parent)
    load, kids = np.zeros(n), [[] for _ in range(n)]
    for k in range(n - 1, -1, -1):
        if not kids[k]:
            load[k] = tip ** power
        if parent[k] >= 0:
            kids[parent[k]].append(k)
            load[parent[k]] += load[k]
    radii = load ** (1 / power)
    return radii * (1 + (foot / radii[0] - 1) * np.clip(2.4 * radii / radii[0], 0, 1)), kids


def limbs(nodes, kids, radii, least):
    """Runs of branch, the thickest child carrying on from each fork."""
    out, todo = [], [(0, None)]
    while todo:
        k, before = todo.pop()
        run = ([before] if before is not None else []) + [k]
        while kids[k]:
            order = sorted(kids[k], key=lambda c: -radii[c])
            todo += [(c, k) for c in order[1:] if radii[c] >= least]
            k = order[0]
            if radii[k] < least:
                break
            run.append(k)
        if len(run) > 1:
            out.append(run)
    return out


def wood(nodes, kids, radii, least, fine, flare, seed, sides=(10, 7, 5, 3), tone=1.0):
    w = Wood()
    at = nodes.copy()
    # Growth goes in steps; age smooths them out.
    for _ in range(2):
        old = at.copy()
        for k in range(len(at)):
            if kids[k] and k > 1:
                c = max(kids[k], key=lambda c: radii[c])
                p = PARENT[k]
                at[k] = old[k] * 0.5 + (old[c] + old[p]) * 0.25
    for i, run in enumerate(limbs(at, kids, radii, least)):
        first = i == 0
        keep = [run[0]]
        for a, b in zip(run[1:], run[2:]):
            gap = np.linalg.norm(at[a] - at[keep[-1]])
            if gap > fine * (0.7 + radii[a] * 4) or (first and at[a][2] < 1.4):
                keep.append(a)
        keep.append(run[-1])
        thick = radii[run[1]] if not first else radii[run[0]]
        size = [min(radii[k], thick) for k in keep]
        n = sides[0] if thick > 0.16 else sides[1] if thick > 0.07 else sides[2] if thick > 0.032 else sides[3]
        height = float(np.mean([at[k][2] for k in keep]))
        w.tube([at[k] for k in keep], size, n, flare if first else 0, seed + i, tone * (1 - 0.3 * min(1, max(0, height - 3) / 6) * (thick < 0.12)))
    return w


def dress(nodes, kids, radii, parent, thin, count, size, tile, clumps, soft, seed, flat=0.0, tiles=None):
    """Twigs on the ends of the branches, spread evenly; the lower ones of a clump in shade."""
    r = random.Random(seed)
    home = lambda p: min(clumps, key=lambda c: math.hypot(*(np.array(p[:2]) - c[0][:2])) / c[1] + abs(p[2] - c[0][2]) / c[2])
    inside = lambda p, c: math.hypot((p[0] - c[0][0]) / c[1], (p[1] - c[0][1]) / c[1], (p[2] - c[0][2]) / c[2]) < 1.35
    tips = [k for k in range(len(nodes)) if radii[k] < thin and inside(nodes[k], home(nodes[k]))]
    r.shuffle(tips)
    lo, hi = 0.0, 3.0
    for _ in range(14):
        gap, chosen = (lo + hi) / 2, []
        spots = np.zeros((0, 3))
        for k in tips:
            if len(spots) and np.linalg.norm(spots - nodes[k], axis=1).min() < gap:
                continue
            chosen.append(k)
            spots = np.vstack([spots, nodes[k]])
            if len(chosen) > count:
                break
        lo, hi = (gap, hi) if len(chosen) > count else (lo, gap)
    # Where twigs should be denser than branches end, some ends carry two.
    twins = chosen[:max(0, count - len(chosen))]
    c = Cards()
    high, low = max(q[0][2] for q in clumps), min(q[0][2] for q in clumps)
    for i, k in enumerate(chosen + twins):
        p = Vector(nodes[k])
        if i >= len(chosen):
            p += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.7, 0.3))) * size * 0.45
        middle, wide, tall = home(nodes[k])
        out = p - Vector(middle)
        out = (Vector((out.x, out.y, out.z * 0.6))).normalized() if out.length else Vector((0, 0, 1))
        way = Vector(nodes[k] - nodes[parent[k]]).normalized()
        face = (Vector((0, 0, 1)) * (0.4 + flat) + out * (0.75 - flat * 0.5) + Vector((r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), 0))).normalized()
        up = way * 0.7 + out * 0.6 + Vector((r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), r.uniform(-0.45, 0.25)))
        t = min(1, max(0, ((p.z - middle[2]) / tall + 1) / 2))
        whole = (middle[2] - low) / max(0.1, high - low)
        shade = (0.46 + 0.54 * t ** 0.8) * (0.8 + 0.2 * whole) * r.uniform(0.84, 1.1)
        c.card(p - up.normalized() * size * 0.1, up, face, size * r.uniform(0.75, 1.22), tiles(r, t) if tiles else tile, shade, soft, 0.16)
    return c


PARENT = []


def tree(name, seed, trunk, stems, foot, tile, near, far, tip=0.011, flare=0.5, flat=0.0, tone=1.0, sides=((12, 8, 5, 3), (6, 4, 3, 3)), per=42, wind=0.055, tiles=None, more=None, extra=None, **growth):
    """Both versions of one tree. `stems` are great limbs: (where its leaves gather, how far
    that reaches sideways and up, [(how far along a side limb leaves, and the same again)]).
    near and far are (twigs, their size)."""
    global PARENT
    nodes, parent, clumps = skeleton(seed, trunk, stems, wind)
    r = np.random.default_rng(seed + 5)
    light = np.vstack([gather(r, c, per) for c in clumps])
    nodes, parent = grow(seed, nodes, parent, light, **growth)
    PARENT = parent
    radii, kids = thickness(parent, tip, foot)
    middle = np.mean([c[0] for c in clumps], axis=0) - np.array([0, 0, 1.5])

    def soft(p):
        # Light rounds every clump, and a little the crown as a whole.
        q = np.array(p)
        c = min(clumps, key=lambda c: math.hypot(*(q[:2] - c[0][:2])) / c[1] + abs(q[2] - c[0][2]) / c[2])
        own, whole = Vector((q - c[0]) / (c[1], c[1], c[2])), Vector(q - middle)
        n = own * 0.6 + whole.normalized() * 0.5 + Vector((0, 0, 0.22))
        return n.normalized() if n.length > 1e-4 else Vector((0, 0, 1))
    objects = []
    for suffix, (count, size), least, fine, round_ in (("", near, 0.02, 0.4, sides[0]), ("-low", far, min(0.05, foot * 0.17), 1.0, sides[1])):
        w = wood(nodes, kids, radii, least, fine, flare, seed, round_, tone)
        if more:
            more(w, suffix == "", nodes, radii)
        c = dress(nodes, kids, radii, parent, 0.034, count, size, tile, clumps, soft, seed + 1, flat, tiles)
        if extra and suffix == "":
            extra(c, nodes, radii)
        objects += [w.object(f"{name}{suffix}-wood", BARK), c.object(f"{name}{suffix}-leaves", BOUGHS)]
    print(name, "high", round(float(nodes[:, 2].max()), 1), "wide", round(float(np.abs(nodes[:, :2]).max() * 2), 1), "nodes", len(nodes), "triangles", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects})
    return objects


def gather(r, clump, count):
    middle, wide, tall = clump
    out = []
    while len(out) < count * wide * wide * 0.5 + 12:
        way = r.normal(0, 1, 3)
        way /= np.linalg.norm(way)
        d = r.uniform(0.02, 1) ** (1 / 3) * (1 + 0.16 * math.sin(math.atan2(way[1], way[0]) * 3 + middle[0]))
        out.append(middle + way * d * (wide, wide, tall * (0.75 if way[2] < 0 else 1)))
    return np.array(out)


def skeleton(seed, trunk, stems, wind, fuller=1.18, step=0.3):
    """Trunk and great limbs, which leave steeply, wind, and end where leaves gather."""
    r = np.random.default_rng(seed + 3)
    nodes, parent, clumps = [np.array(p, float) for p in trunk], [k - 1 for k in range(len(trunk))], []

    def limb(at, way, stem):
        (target, wide, tall, *rest) = stem
        a, d = nodes[at], np.array(target, float)
        far = np.linalg.norm(d - a)
        out = (d - a) / far
        b, c = a + way * far * 0.36, d - (out * 0.7 + np.array([0, 0, 0.3])) * far * 0.3
        n = max(3, round(far * 1.06 / step))
        side = np.cross(out, r.normal(0, 1, 3))
        side /= np.linalg.norm(side)
        other = np.cross(out, side)
        turns, phase = r.uniform(1.2, 2.0), r.uniform(0, 6.28, 2)
        run, last = [], at
        for k in range(1, n + 1):
            t = k / n
            p = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
            swing = wind * far * 0.5 * math.sin(math.pi * t) ** 0.7
            p = p + side * swing * math.sin(turns * 6.28 * t + phase[0]) + other * swing * math.sin(turns * 5 * t + phase[1])
            nodes.append(p)
            parent.append(last)
            last = len(nodes) - 1
            run.append(last)
        clumps.append((d, wide * fuller, tall * fuller))
        for along, *twig in (rest[0] if rest else []):
            i = min(len(run) - 2, max(1, int(along * len(run))))
            on = nodes[run[i + 1]] - nodes[run[i - 1]]
            aim = np.array(twig[0], float) - nodes[run[i]]
            go = on / np.linalg.norm(on) + aim / np.linalg.norm(aim) * 0.7
            limb(run[i], go / np.linalg.norm(go), twig)

    foot = len(trunk) - 1
    for low, stem in stems:
        at = foot - low
        aim = np.array(stem[0], float) - nodes[at]
        way = np.array([aim[0], aim[1], 0]) / max(1e-6, math.hypot(aim[0], aim[1])) * 0.62 + np.array([0, 0, 1])
        limb(at, way / np.linalg.norm(way), stem)
    return nodes, parent, clumps


def on(a, far, high):
    return math.cos(a) * far, math.sin(a) * far, high


def stands(high, lean=0.0, bend=0.05, seed=0.0, step=0.3):
    """A trunk that is never quite straight."""
    n = round(high / step)
    return [(lean * k * step + bend * math.sin(k * step * 1.4 + seed), bend * math.sin(k * step * 1.1 + seed * 2), k * step - 0.2) for k in range(n + 1)]


def rain_tree():
    """Limbs as thick as trees, far out and nearly level, under a thin wide roof of leaves."""
    stems = [
        (0, (on(0.3, 4.6, 9.4), 2.2, 0.9, [(0.42, on(-0.25, 7.4, 8.8), 2.2, 0.8, [(0.6, on(0.1, 8.6, 9.6), 1.5, 0.6)]), (0.6, on(0.75, 7.0, 9.7), 2.1, 0.8)])),
        (1, (on(1.65, 5.6, 9.9), 2.2, 0.9, [(0.45, on(1.25, 7.8, 9.0), 1.9, 0.75), (0.5, on(2.15, 7.6, 9.0), 2.1, 0.8)])),
        (0, (on(2.9, 4.4, 10.4), 2.2, 0.9, [(0.4, on(2.75, 8.2, 9.2), 2.0, 0.75), (0.55, on(3.4, 7.2, 9.6), 2.1, 0.8)])),
        (2, (on(4.1, 5.4, 9.0), 2.2, 0.9, [(0.5, on(3.85, 8.0, 8.4), 1.9, 0.7), (0.45, on(4.6, 7.4, 9.0), 2.1, 0.8)])),
        (0, (on(5.4, 3.6, 10.9), 2.2, 0.9, [(0.45, on(5.2, 7.2, 9.7), 2.2, 0.8), (0.6, on(5.75, 5.8, 10.7), 2.0, 0.8)])),
        (1, (on(0.9, 1.6, 11.6), 2.2, 0.9, [(0.6, on(3.4, 2.0, 11.7), 1.9, 0.8)])),
    ]

    def lodgers(c, nodes, radii):
        # Ferns and creepers settle on the trunk and where limbs part.
        s = random.Random(3)
        seats = [k for k in range(len(nodes)) if radii[k] > 0.1 and 1.7 < nodes[k][2] < 6.4]
        for k in s.sample(seats, min(34, len(seats))):
            a = s.uniform(0, 6.28)
            out = Vector((math.cos(a), math.sin(a), 0.1))
            hang = s.random() < 0.55
            c.card(Vector(nodes[k]) + out * radii[k] * 0.9, Vector((out.x * 0.5, out.y * 0.5, -1 if hang else 0.9)), out + Vector((0, 0, 0.5)), s.uniform(0.4, 0.75), s.choice(("rain", "street")), s.uniform(0.5, 0.8), lambda p: (out + Vector((0, 0, 0.4))).normalized(), 0.12)
    return tree("rain", 31, stands(3.0, 0.03, 0.05), stems, 0.5, "rain", (640, 1.3), (130, 2.75), flare=0.75, flat=0.4, tone=0.72, per=34, wind=0.09, extra=lodgers, reach=2.0, kill=0.55, step=0.34)


def street_tree():
    stems = [
        (0, (on(0.4, 2.3, 6.4), 1.35, 1.0, [(0.5, on(-0.2, 3.2, 5.6), 1.15, 0.85)])),
        (1, (on(2.0, 2.4, 6.9), 1.4, 1.05, [(0.55, on(1.4, 3.1, 6.0), 1.1, 0.8), (0.6, on(2.0, 0.9, 8.1), 1.3, 0.95)])),
        (0, (on(3.6, 2.2, 7.3), 1.4, 1.05, [(0.5, on(3.1, 3.3, 5.7), 1.2, 0.85), (0.6, on(4.0, 1.0, 8.6), 1.2, 0.9)])),
        (2, (on(5.1, 2.6, 6.1), 1.35, 1.0, [(0.55, on(5.7, 2.2, 7.4), 1.2, 0.9)])),
    ]
    return tree("street", 12, stands(2.0, 0.05, 0.05, 1), stems, 0.19, "street", (430, 0.95), (100, 1.8), flare=0.55, tone=0.7, reach=1.5, kill=0.4, step=0.26, per=60)


def tall_tree():
    """Over Jalan Gajah Mada: forked at head height, dark, winding, bare up to the roofs."""
    stems = [
        (0, (on(0.2, 3.2, 10.6), 1.8, 1.25, [(0.5, on(-0.3, 4.9, 8.8), 1.7, 1.1), (0.66, on(0.6, 4.6, 11.4), 1.6, 1.1)])),
        (1, (on(1.9, 3.6, 11.4), 1.8, 1.3, [(0.55, on(1.3, 5.0, 9.6), 1.7, 1.1), (0.7, on(2.4, 2.4, 13.2), 1.7, 1.2)])),
        (0, (on(3.5, 3.0, 12.2), 1.9, 1.3, [(0.5, on(3.1, 5.2, 9.4), 1.7, 1.1), (0.62, on(4.0, 4.6, 10.9), 1.6, 1.1)])),
        (3, (on(5.0, 4.4, 8.6), 1.7, 1.1, [(0.55, on(4.6, 5.4, 7.6), 1.4, 0.9), (0.6, on(5.5, 3.6, 10.4), 1.7, 1.2)])),
        (0, (on(1.0, 0.7, 13.6), 1.9, 1.2, [(0.55, on(2.6, 1.8, 9.8), 1.6, 1.0)])),
    ]
    return tree("tall", 17, stands(2.3, 0.1, 0.07, 2), stems, 0.27, "street", (760, 1.15), (150, 2.35), flare=0.6, tone=0.6, wind=0.07, reach=1.9, kill=0.48, step=0.3, per=44)


def slim_tree():
    """A pale straight stem between the dark ones, with its few leaves at the very top."""
    trunk = stands(8.6, 0.05, 0.16, 0.6)
    stems = [
        (0, (on(0.6, 1.0, 13.4), 1.4, 1.1, [(0.5, on(0.2, 2.3, 12.0), 1.2, 0.85)])),
        (3, (on(2.6, 2.1, 11.9), 1.3, 0.95, [(0.55, on(2.0, 1.7, 13.0), 1.1, 0.85)])),
        (6, (on(4.6, 2.5, 10.8), 1.3, 0.9, [])),
        (10, (on(5.9, 2.2, 9.6), 1.0, 0.75, [])),
        (15, (on(1.4, 1.9, 8.2), 0.85, 0.6, [])),
    ]
    return tree("slim", 23, trunk, stems, 0.17, "street", (270, 1.0), (66, 1.9), flare=0.4, tone=1.0, reach=1.5, kill=0.42, step=0.28, per=52)


def young_tree(name, seed, tile, tiles=None):
    a = seed * 1.0
    stems = [
        (0, (on(a, 1.0, 5.2), 0.95, 0.75, [(0.5, on(a - 0.7, 1.7, 4.3), 0.8, 0.6)])),
        (1, (on(a + 2.2, 1.2, 4.7), 0.9, 0.7, [(0.6, on(a + 1.6, 0.5, 5.9), 0.8, 0.65)])),
        (2, (on(a + 4.2, 1.4, 4.1), 0.9, 0.65, [(0.6, on(a + 4.9, 1.1, 5.2), 0.8, 0.6)])),
    ]
    return tree(name, seed, stands(1.9, 0.02, 0.03, a), stems, 0.085, tile, (190, 0.82), (56, 1.4), tip=0.008, flare=0.3, tone=0.85, reach=1.2, kill=0.34, step=0.22, per=90, tiles=tiles)


def crown(seed, count, low, high, wide, fat, tall=0.78):
    """Great limbs that rise like the ribs of a vase, each into its own heads of leaves."""
    r = random.Random(seed)
    stems = []
    for k in range(count):
        a = k * 2.4 + r.uniform(-0.3, 0.3)
        t = (k + 0.5) / count
        far, z = wide * (1 - 0.72 * t ** 1.4), low + (high - low) * t ** 0.85
        side = [(r.uniform(0.42, 0.55), on(a + r.uniform(0.45, 0.75), far * r.uniform(1.0, 1.25), z - r.uniform(0.4, 1.4)), fat * 0.85, fat * tall * 0.8)]
        if k % 2 == 0:
            side.append((r.uniform(0.58, 0.7), on(a - r.uniform(0.5, 0.8), far * r.uniform(0.75, 1.05), z + r.uniform(0.2, 1.3)), fat * 0.8, fat * tall * 0.8))
        stems.append((min(3, k % 4), (on(a, far, z), fat, fat * tall, side)))
    return stems


def mahogany():
    """The old shade trees of Jalan Semeru and the north of Ijen: a dark straight trunk, limbs
    like a vase from four metres up, and a high dome of many round heads."""
    return tree("mahogany", 41, stands(4.4, 0.02, 0.05, 1.2), crown(4, 9, 8.8, 15.4, 4.9, 2.1), 0.42, "street", (980, 1.35), (190, 2.7), flare=0.8, tone=0.58, wind=0.06, reach=2.1, kill=0.55, step=0.34, per=34)


def bare_tree():
    """The same trees at the end of the dry months: every branch shows, with leaves left in tufts."""
    return tree("bare", 47, stands(3.6, 0.03, 0.07, 0.4), crown(9, 8, 8.4, 15.0, 5.2, 2.1), 0.4, "street", (210, 0.95), (90, 1.5), tip=0.013, flare=0.8, tone=0.66, wind=0.075, reach=2.1, kill=0.5, step=0.34, per=44, sides=((12, 8, 5, 3), (6, 4, 3, 3)))


def round_tree():
    """Dark and dense as a ball, on a short trunk: in front of shops and along Jalan Bromo."""
    stems = [(k % 3, (on(k * 2.4, 1.5 * (1 - 0.5 * k / 7), 3.5 + 2.6 * k / 7), 1.35, 1.15, [])) for k in range(8)]
    return tree("round", 53, stands(2.1, 0.02, 0.03, 2), stems, 0.16, "street", (520, 0.86), (110, 1.6), flare=0.4, tone=0.62, reach=1.4, kill=0.38, step=0.24, per=60)


def spire(name, seed, high, trunk, tiers, outline, droop, tile, size, tone, low_count, loose=0.0):
    """A mast with level after level of boughs, shorter towards the top."""
    objects = []
    for suffix, sides, share, grow_ in (("", 9, 1.0, 1.0), ("-low", 5, low_count, 1.75)):
        r = random.Random(seed)
        w, c = Wood(), Cards()
        line = [(0.02 * math.sin(y * 0.6), 0.02 * math.sin(y * 0.45 + 1), y) for y in np.linspace(-0.2, high, 14)]
        w.tube(line, [trunk * (1 - 0.94 * k / 13) + 0.008 for k in range(14)], sides, 0.4, seed, tone, 0.9)
        for k in range(tiers):
            t = k / (tiers - 1)
            y = high * (0.13 + 0.85 * t ** 0.92)
            far = outline(t) * (0.82 + 0.36 * r.random()) + 0.16
            arms = max(3, round((7 - 3 * t) * (1 if suffix == "" else 0.75)))
            turn = r.uniform(0, 6.28)
            for j in range(arms):
                a = turn + j * 6.283 / arms + r.uniform(-0.2, 0.2)
                out = Vector((math.cos(a), math.sin(a), 0))
                own = far * r.uniform(0.75, 1.12)
                # Boughs leave the stem at their own height, and no level is quite level.
                foot = Vector((0, 0, y + r.uniform(-loose, loose)))
                tip = foot + out * own + Vector((0, 0, -droop * own + r.uniform(-loose, loose) * 0.8))
                if suffix == "" and own > 0.7:
                    w.tube([foot, foot.lerp(tip, 0.5) + Vector((0, 0, own * 0.06)), tip], [0.03 + 0.012 * own, 0.022, 0.008], 3, 0, seed + k, tone)
                n = max(1, round(own / (size * 0.55) * share))
                for q in range(n):
                    u = (q + 0.75) / n
                    at = foot.lerp(tip, u) + Vector((r.uniform(-0.12, 0.12), r.uniform(-0.12, 0.12), r.uniform(-0.08, 0.08)))
                    face = (Vector((0, 0, 1)) + out * 0.35 + Vector((r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), 0))).normalized()
                    c.card(at, out + Vector((r.uniform(-0.45, 0.45), r.uniform(-0.45, 0.45), -droop * 0.8)), face, size * grow_ * r.uniform(0.8, 1.15) * (1 - 0.3 * t), tile, (0.42 + 0.58 * u) * r.uniform(0.8, 1.06), lambda p, out=out: (out * 0.8 + Vector((0, 0, 0.55))).normalized(), 0.14)
        objects += [w.object(f"{name}{suffix}-wood", BARK), c.object(f"{name}{suffix}-leaves", BOUGHS)]
    print(name, "high", high, "triangles", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects})
    return objects


def pine():
    """The layered dark tree where Semeru meets Ijen, and on the islands there."""
    return spire("pine", 61, 14.5, 0.24, 30, lambda t: 2.9 * min(1, 0.55 + t * 3) * (1 - t) ** 0.75, 0.22, "rain", 1.3, 0.62, 0.5, 0.32)


def pillar():
    """The slim green pillars of Jalan Dempo and the museum: long leaves that hang close to the stem."""
    return spire("pillar", 67, 9.8, 0.13, 34, lambda t: 0.85 * math.sin(math.pi * min(1, 0.18 + 0.82 * t)) ** 0.7, 1.1, "street", 0.95, 0.66, 0.5, 0.15)


def fig():
    r = random.Random(9)

    def roots(w, near, nodes, radii):
        # Roots over the ground, and others that ran down the trunk and grew together.
        s = random.Random(4)
        for k in range(15 if near else 7):
            a = k * 2.4 + s.uniform(-0.2, 0.2)
            long, thick = s.uniform(1.3, 2.9), s.uniform(0.09, 0.2)
            way, bend = Vector((math.cos(a), math.sin(a), 0)), s.uniform(-0.5, 0.5)
            points = [way * 0.32 + Vector((0, 0, s.uniform(1.0, 2.0))), way * 0.5 + Vector((0, 0, 0.6)), way * 0.72 + Vector((0, 0, 0.16))]
            for j in range(1, 6):
                t = j / 5
                q = Matrix.Rotation(bend * t, 3, "Z") @ way
                points.append(q * (0.72 + long * t) + Vector((0, 0, 0.07 * math.sin(j * 2) * (1 - t) - 0.1 * t)))
            w.tube(points, [thick * f for f in (0.5, 1, 1.05, 0.9, 0.75, 0.6, 0.45, 0.25)], 7 if near else 4, 0, k, 0.8)
        hanging(w, s, nodes, radii, 26 if near else 0, 3.4, 0.9, 3.8, (0.3, 0.75))
    stems = [(k % 3, (on(a, 3.0, high), 1.9, 1.4, [(0.5, on(a + 0.5, 4.5, high - 1.5), 1.7, 1.1), (0.6, on(a - 0.5, 1.6, high + 1.6), 1.7, 1.2)])) for k, (a, high) in enumerate(((0.2, 7.6), (1.5, 8.2), (2.9, 7.2), (4.1, 8.4), (5.3, 7.4)))]
    return tree("fig", 9, [(0.1 * math.sin(k * 0.8), 0.05 * k, k * 0.32 - 0.2) for k in range(8)], stems, 0.52, "street", (600, 1.15), (130, 2.4), flare=0.35, tone=0.82, reach=1.9, kill=0.5, step=0.32, per=40, more=roots)


def hanging(w, s, nodes, radii, count, clear, least, most, share):
    """Air roots. Each hangs from a branch that is really there."""
    boughs = [tuple(float(v) for v in p) for p, q in zip(nodes, radii) if 0.03 < q < 0.2 and p[2] > clear and least < math.hypot(p[0], p[1]) < most]
    for k in range(count):
        x, y, top = s.choice(boughs)
        foot = top * (1 - s.uniform(*share))
        thick = s.uniform(0.006, 0.016)
        w.tube([(x, y, top), (x + s.uniform(-0.05, 0.05), y, (top + foot) / 2), (x + s.uniform(-0.12, 0.12), y + s.uniform(-0.1, 0.1), foot)], [thick, thick * 0.9, thick * 0.4], 3, 0, k, 0.55)


def banyan():
    """Behind the fence on Gajah Mada: roots came down on all sides and became the trunk."""
    def roots(w, near, nodes, radii):
        s = random.Random(8)
        for k in range(30 if near else 12):
            a, far = k * 2.4 + s.uniform(-0.3, 0.3), 0.35 + 1.75 * ((k + 0.5) / (30 if near else 12)) ** 0.7
            top, thick = s.uniform(3.6, 6.4), s.uniform(0.035, 0.13) * (1.5 if far < 0.9 else 1)
            x, y = math.cos(a) * far, math.sin(a) * far
            b = a + s.uniform(-0.6, 0.6)
            inward = s.uniform(0.35, 0.8)
            points = [(math.cos(b) * far * inward, math.sin(b) * far * inward, top)]
            for j in range(1, 6):
                t = j / 5
                points.append((x * (inward + (1 - inward) * t ** 0.6) + s.uniform(-0.05, 0.05), y * (inward + (1 - inward) * t ** 0.6) + s.uniform(-0.05, 0.05), top * (1 - t) - 0.1 * t))
            w.tube(points, [thick * f for f in (0.6, 0.8, 0.85, 0.95, 1.05, 1.5)], 6 if near else 3, 0, k, s.uniform(0.6, 0.85), 0.8)
        hanging(w, s, nodes, radii, 120 if near else 26, 4.4, 0.8, 4.6, (0.35, 1.0))
    stems = [(k % 3, (on(a, 2.6, high), 1.9, 1.5, [(0.45, on(a + 0.45, 4.6, high - 2.6), 1.8, 1.3), (0.6, on(a - 0.5, 1.4, high + 1.9), 1.7, 1.3)])) for k, (a, high) in enumerate(((0.5, 9.4), (1.8, 10.2), (3.0, 9.0), (4.2, 10.6), (5.5, 9.6)))]
    return tree("banyan", 14, stands(3.6, 0.02, 0.08, 1), stems, 0.6, "street", (640, 1.2), (140, 2.5), flare=0.3, tone=0.62, reach=1.9, kill=0.5, step=0.32, per=40, more=roots)


def fronds(c, crown, r, count, parts, rise0, rise1, longs, bow, wide=0.72):
    """Feathers around the top of a palm, the oldest lowest."""
    for k in range(count):
        old = k / (count - 1)
        a = k * 2.39996
        out, across = Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))
        rise, long = rise0 - rise1 * old ** 0.85 + r.uniform(-0.09, 0.09), r.uniform(*longs) * (0.8 + 0.2 * min(1, old * 4))
        p, points = crown - Vector((0, 0, 0.25 * old)), []
        for i in range(parts + 1):
            t = i / parts
            slope = rise - t ** 1.35 * (bow + 0.35 * old)
            points.append((p.copy(), slope))
            p = p + (out * math.cos(slope) + Vector((0, 0, math.sin(slope)))) * (long / parts)
        twist = r.uniform(-0.45, 0.45)
        base = len(c.verts)
        for i, (q, slope) in enumerate(points):
            t = i / parts
            up = Vector((0, 0, math.cos(slope))) - out * math.sin(slope)
            lie = across * math.cos(twist * t) + up * math.sin(twist * t)
            hang = 0.25 + 0.3 * old
            for s in (-1, 0, 1):
                c.verts.append(q + lie * (s * wide) - up * (abs(s) * hang * 0.8))
                c.uvs.append((0.75 + s * 0.244, 0.006 + 0.49 * t))
                c.normals.append((up * 0.8 + lie * s * 0.35 + Vector((0, 0, 0.5))).normalized())
                c.colours.append(((0.72 + 0.34 * (1 - old)) * (0.8 + 0.2 * t), 0, 0, 1))
        for i in range(parts):
            for s in (0, 1):
                b = base + i * 3 + s
                c.faces.append((b, b + 1, b + 4, b + 3))


def coco():
    """The feathery palms of the city hall's garden: a thin leaning stem, long hanging leaves."""
    objects = []
    for suffix, sides, count, parts in (("", 9, 20, 8), ("-low", 5, 12, 4)):
        r = random.Random(5)
        w = Wood()
        line = [(0.02 * y * y * 0.6 + 0.05 * math.sin(y), 0.04 * math.sin(y * 0.7), y) for y in (-0.2, 0.2, 0.8, 1.8, 3.0, 4.2, 5.3, 6.2)]
        w.tube(line, [0.21, 0.17, 0.13, 0.115, 0.11, 0.105, 0.1, 0.13], sides, 0, 1, 0.7, 0.8)
        objects.append(w.object(f"coco{suffix}-wood", PALM))
        c = Cards()
        fronds(c, Vector(line[-1]), r, count, parts, 1.38, 2.0, (2.9, 3.6), 1.5, 0.6)
        objects.append(c.object(f"coco{suffix}-leaves", BOUGHS))
    print("coco", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects})
    return objects


def palm():
    r = random.Random(11)
    objects = []
    tall = 13.2
    for suffix, sides, count, parts in (("", 14, 19, 9), ("-low", 6, 13, 4)):
        w = Wood()
        # Smooth and grey, a little swollen halfway, then the green shaft.
        profile = [(-0.15, 0.37), (0.12, 0.34), (0.6, 0.27), (1.8, 0.225), (4.0, 0.235), (6.2, 0.25), (8.8, 0.225), (11.6, 0.18), (tall, 0.155)]
        w.tube([(0.03 * y * math.sin(y * 0.19), 0, y) for y, _ in profile], [q for _, q in profile], sides, 0, 1, 1.0, 1.5)
        objects.append(w.object(f"palm{suffix}-wood", PALM))
        c = Cards()
        top = Vector((0.03 * tall * math.sin(tall * 0.19), 0, tall))
        shaft = [(0.0, 0.17), (0.25, 0.19), (1.0, 0.15), (1.7, 0.09)]
        n = 10 if suffix == "" else 5
        base = len(c.verts)
        for y, q in shaft:
            for j in range(n + 1):
                a = 2 * math.pi * j / n
                way = Vector((math.cos(a), math.sin(a), 0))
                c.verts.append(top + way * q + Vector((0, 0, y)))
                # The rib of a frond is as smooth and green as the shaft.
                c.uvs.append((0.747 + 0.007 * j / n, 0.03 + 0.2 * y))
                c.normals.append(way)
                c.colours.append((1.15, 0, 0, 1))
        for i in range(len(shaft) - 1):
            for j in range(n):
                a = base + i * (n + 1) + j
                c.faces.append((a, a + 1, a + n + 2, a + n + 1))
        fronds(c, top + Vector((0, 0, 1.55)), r, count, parts, 1.42, 1.62, (3.0, 3.6), 1.2)
        objects.append(c.object(f"palm{suffix}-leaves", BOUGHS))
    print("palm", {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objects})
    return objects


BOUGHS, BARK, PALM = leaf_look("boughs"), bark_look("bark"), bark_look("palm", (0.42, 0.4, 0.36, 1))
MAKE = {"rain": rain_tree, "street": street_tree, "tall": tall_tree, "slim": slim_tree, "young": lambda: young_tree("young", 21, "street"), "blossom": lambda: young_tree("blossom", 25, "blossom", lambda r, t: "blossom" if r.random() < 0.86 else "street"), "fig": fig, "banyan": banyan, "coco": coco, "palm": palm, "mahogany": mahogany, "bare": bare_tree, "round": round_tree, "pine": pine, "pillar": pillar}
ONLY = os.environ.get("ONLY", "").split(",") if os.environ.get("ONLY") else list(MAKE)
built = {name: make() for name, make in MAKE.items() if name in ONLY}
if len(ONLY) == len(MAKE):
    export("trees")
if "preview" in WHAT:
    for file, row in (("trees-preview", (("street", 9), ("tall", 13), ("slim", 7), ("rain", 21), ("banyan", 14))), ("trees-preview-2", (("young", 6), ("blossom", 6), ("fig", 14), ("coco", 9), ("palm", 9))), ("trees-preview-3", (("mahogany", 15), ("round", 7), ("pine", 9), ("pillar", 5), ("palm", 9)))):
        for parts in built.values():
            for o in parts:
                o.hide_render = True
        x = -sum(w for _, w in row) / 2
        if not all(name in built for name, _ in row):
            continue
        for name, wide in row:
            for i, o in enumerate(built[name]):
                o.hide_render = False
                o.location = (x + wide / 2 + (2 if i > 1 else 0), 60 if i > 1 else 0, 0)
            x += wide
        daylight(file, (0, -46, 2.6), 96 if file != "trees-preview-3" else 99, 30 if file != "trees-preview-2" else 40, (1900, 700), 16)
