"""What one can take from the shelves of the shop at the petrol station: bags that puff up,
bottles, cans, cartons, a cup of noodles. Sizes come from src/game/goods.json; their names and
pictures are drawn by src/game/goods.ts, all of our own making.

    blender -b --factory-startup -P scripts/blender/goods.py [-- preview]

Each stands on the ground, its front to -Y. One picture holds all labels in four by four
fields, in the order of the file; the last field holds plain colours, four by four.

Whatever can be opened comes a second time in pieces, for hands to use: "-open" is the pack
torn open or without its lid, "-cap" the lid, "-fill" what is to drink, "-bite" one mouthful,
and "-0", "-1", "-2" something that gets smaller with every bite.
"""
import json
import math
import os
import random
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import join, preview, scene  # noqa: E402

plan = json.load(open("src/game/goods.json", encoding="utf8"))
order = list(plan["goods"])
for name, rough, metal in (("goods", 0.42, 0.0), ("goods-gloss", 0.14, 0.0), ("goods-metal", 0.28, 0.75)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = rough, metal


def field(i):
    """Turns a spot on a label, 0 to 1 from the lower left, into a spot in the big picture."""
    return lambda u, v: ((i % 4 + 0.004 + u * 0.992) / 4, 1 - (i // 4 + 1 - 0.004 - v * 0.992) / 4)


def plain(k):
    u, v = (3 + (k % 4 + 0.5) / 4) / 4, 1 - (3 + (k // 4 + 0.5) / 4) / 4
    return lambda *_: (u, v)


def sheet(points, spots, material, angle=60):
    """A grid of points as one surface, each with its spot in the picture."""
    rows, cols = len(points), len(points[0])
    verts = [p for row in points for p in row]
    flat = [s for row in spots for s in row]
    faces = [(r * cols + c, r * cols + c + 1, (r + 1) * cols + c + 1, (r + 1) * cols + c) for r in range(rows - 1) for c in range(cols - 1)]
    mesh = bpy.data.meshes.new("sheet")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(bpy.data.materials[material])
    layer = mesh.uv_layers.new(name="UVMap")
    for loop in mesh.loops:
        layer.data[loop.index].uv = flat[loop.vertex_index]
    mesh.update()
    o = bpy.data.objects.new("sheet", mesh)
    scene.collection.objects.link(o)
    mesh.shade_smooth()
    mesh.set_sharp_from_angle(angle=math.radians(angle))
    return o


def bag(w, h, d, at, seed, torn=False):
    """Two foils, welded and crimped above and below, blown up in between, with creases that run from the corners."""
    rng = random.Random(seed)
    folds = [(rng.uniform(0, 6.28), rng.uniform(2.5, 6), rng.uniform(-4, 4), rng.uniform(0.35, 1)) for _ in range(6)]
    parts = []
    nx, ny = 22, 30
    seam = 0.062
    # Torn open, the upper end gapes and its edge is ragged.
    rip = [0.9 + 0.022 * rng.random() for _ in range(nx + 1)]
    for side in (-1, 1):
        points, spots = [], []
        for j in range(ny + 1):
            v = j / ny
            row, marks = [], []
            t = max(0.0, min(1.0, (v - seam) / (1 - 2 * seam)))
            puff = math.sin(math.pi * t) ** 0.5 if 0 < t < 1 else 0
            if torn and v > 0.5:
                puff = max(puff * 0.92, 0.62)
            # What goes into the belly is missing at the sides.
            width = w * (1 - 0.1 * puff)
            for i in range(nx + 1):
                u = i / nx if side < 0 else 1 - i / nx
                a = abs(2 * u - 1)
                lens = (1 - a**2.4) ** 0.62
                y = d / 2 * puff * lens
                near = math.exp(-((min(v, 1 - v) - seam) ** 2) / 0.012)
                for turn, fu, fv, much in folds:
                    y += 0.0021 * much * math.sin(turn + fu * 4.2 * (u - 0.5) * (1.2 - v if v > 0.5 else 0.2 + v) + fv * v) * lens * min(1, puff * 2) * (0.5 + near * 1.6)
                y += 0.0012 * near * math.sin(u * 61 + side) * min(1, puff * 3) * lens
                crimp = 0.0007 * math.sin(v * h * 2600) if puff == 0 else 0
                row.append(((u - 0.5) * width, side * max(0.0004, y) + (0 if torn and v > 0.5 else crimp), min(v, rip[i]) * h if torn else v * h))
                # The picture is on both sides, and reads the right way on each.
                marks.append(at(u if side < 0 else 1 - u, min(v, rip[i]) if torn else v))
            points.append(row)
            spots.append(marks)
        parts.append(sheet(points, spots, "goods", 80))
        if torn:
            # Bags are silver inside.
            inner = [[(x * 0.985, y * 0.94, z) for x, y, z in row][::-1] for row in points]
            parts.append(sheet(inner, [[plain(2)()] * (nx + 1)] * (ny + 1), "goods-metal", 80))
    return parts


def round_(profile, material, sides=28, angle=35):
    """Turned on a lathe: rows of radius, height, and a function that gives the spot in the picture for a share of the way round."""
    points = [[(r * math.sin(2 * math.pi * k / sides) * -1, -r * math.cos(2 * math.pi * k / sides), z) for k in range(sides + 1)][::-1] for r, z, _ in profile]
    spots = [[at(k / sides) for k in range(sides + 1)] for _, _, at in profile]
    return sheet(points, spots, material, angle)


def bottle(w, h, at, body, cap, part="all"):
    r = w / 2
    b, c = (lambda u: plain(body)()), (lambda u: plain(cap)())
    low, high = h * 0.3, h * 0.62
    ribs = []
    for k in range(9):
        z = h * 0.05 + (low - h * 0.05) * k / 8
        ribs.append((r * (0.985 - 0.03 * (k % 2)), z, b))
    under = round_([(0.001, 0.006, b), (r * 0.5, 0.004, b), (r * 0.72, 0, b), (r * 0.93, h * 0.012, b), *ribs, (r * 0.985, low, b), (r * 0.955, low + 0.001, b)], "goods-gloss")
    # A paper sleeve; the front of the label is in its middle.
    turn = lambda v: lambda u: at((u + 0.5) % 1 if u not in (0, 1) else 0.5, v)
    label = []
    sides = 32
    pts, sp = [], []
    for z, v in ((low, 0), (high, 1)):
        pts.append([(r * 1.004 * -math.sin(2 * math.pi * (k / sides - 0.5)) * -1, -r * 1.004 * math.cos(2 * math.pi * (k / sides - 0.5)), z) for k in range(sides + 1)])
        sp.append([at(k / sides, v) for k in range(sides + 1)])
    label = sheet(pts, sp, "goods")
    neck = r * 0.41
    over = round_([(r * 0.955, high - 0.001, b), (r * 0.985, high, b), (r * 0.99, h * 0.66, b), (r * 0.93, h * 0.72, b), (r * 0.74, h * 0.8, b), (r * 0.52, h * 0.865, b), (neck, h * 0.9, b), (neck, h * 0.915, b), (neck * 1.22, h * 0.917, b), (neck * 1.22, h * 0.926, b), (neck, h * 0.928, b)], "goods-gloss")
    lid = round_([(neck * 1.13, h * 0.93, c), (neck * 1.16, h * 0.935, c), (neck * 1.16, h * 0.992, c), (neck * 1.06, h, c), (0.001, h, c)], "goods", 30)
    pieces = {"all": [under, label, over, lid], "open": [under, label, over], "cap": [lid]}[part]
    for o in (under, label, over, lid):
        if o not in pieces:
            bpy.data.objects.remove(o)
    return pieces


def liquid(w, h, body):
    """What is in a bottle, up to the neck. The game cuts it off at the level that is left."""
    r = w / 2 * 0.955
    b = lambda u: plain(body)()
    return [round_([(0.001, 0.003, b), (r * 0.7, 0.003, b), (r * 0.94, h * 0.02, b), (r, h * 0.05, b), (r, h * 0.3, b), (r * 0.985, h * 0.5, b), (r, h * 0.66, b), (r * 0.93, h * 0.72, b), (r * 0.74, h * 0.8, b), (r * 0.5, h * 0.865, b), (r * 0.36, h * 0.9, b), (0.001, h * 0.9, b)], "goods-gloss")]


def can(w, h, at):
    r = w / 2
    steel = lambda u: plain(2)()
    sides = 36
    pts, sp = [], []
    for z, v, q in ((h * 0.055, 0, 1), (h * 0.9, 1, 1)):
        pts.append([(r * q * math.sin(2 * math.pi * (k / sides - 0.5)), -r * q * math.cos(2 * math.pi * (k / sides - 0.5)), z) for k in range(sides + 1)])
        sp.append([at(k / sides, v) for k in range(sides + 1)])
    side = sheet(pts, sp, "goods-gloss")
    foot = round_([(0.001, h * 0.05, steel), (r * 0.6, h * 0.03, steel), (r * 0.76, 0, steel), (r * 0.82, 0.001, steel), (r, h * 0.055, steel)], "goods-metal", 36)
    top = round_([(r, h * 0.9, steel), (r * 0.9, h * 0.965, steel), (r * 0.9, h * 0.995, steel), (r * 0.87, h, steel), (r * 0.84, h * 0.995, steel), (r * 0.82, h * 0.962, steel), (0.001, h * 0.966, steel)], "goods-metal", 36)
    tab = sheet([[(x * r * 0.17, -r * 0.42 + y * r * 0.62, h * (0.972 + 0.006 * (1 - abs(x)))) for x in (-1, -0.5, 0.5, 1)] for y in (0, 0.2, 0.8, 1)], [[plain(2)()] * 4] * 4, "goods-metal")
    return [side, foot, top, tab]


def box(w, h, d, at, top=0, straw=False):
    """A carton. Its label runs over the front and one side; the back shows the front again."""
    share = w / (w + d)
    q = 0.0012
    f = lambda a, b: [at(a, 0), at(b, 0), at(b, 1), at(a, 1)]
    x, y = w / 2, d / 2
    faces = [([(-x, -y, 0), (x, -y, 0), (x, -y, h), (-x, -y, h)], f(0, share)), ([(x, -y, 0), (x, y, 0), (x, y, h), (x, -y, h)], f(share, 1)), ([(x, y, 0), (-x, y, 0), (-x, y, h), (x, y, h)], f(0, share)), ([(-x, y, 0), (-x, -y, 0), (-x, -y, h), (-x, y, h)], f(share, 1)),
             ([(-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)], [plain(top)()] * 4), ([(-x, y, 0), (x, y, 0), (x, -y, 0), (-x, -y, 0)], [plain(top)()] * 4)]
    parts = [sheet([[p[0], p[1]], [p[3], p[2]]], [[s[0], s[1]], [s[3], s[2]]], "goods", 30) for p, s in faces]
    if straw:
        parts += [sheet([[(-x * 0.7, y + 0.001, h * 0.05), (-x * 0.55, y + 0.004, h * 0.05), (-x * 0.4, y + 0.001, h * 0.05)], [(x * 0.35, y + 0.001, h * 0.92), (x * 0.5, y + 0.004, h * 0.92), (x * 0.65, y + 0.001, h * 0.92)]][::-1], [[plain(0)()] * 3] * 2, "goods")]
    return parts


def cup(w, h, foot, at):
    sides = 36
    r0, r1 = foot / 2, w / 2
    pts, sp = [], []
    for v in (0, 0.5, 1):
        r = r0 + (r1 - r0) * v
        pts.append([(r * math.sin(2 * math.pi * (k / sides - 0.5)), -r * math.cos(2 * math.pi * (k / sides - 0.5)), 0.004 + (h - 0.012) * v) for k in range(sides + 1)])
        sp.append([at(k / sides, v) for k in range(sides + 1)])
    white, foil = (lambda u: plain(0)()), (lambda u: plain(3)())
    return [sheet(pts, sp, "goods"), round_([(0.001, 0.003, white), (r0 * 0.94, 0.003, white), (r0 * 0.96, 0, white), (r0, 0.004, white)], "goods"), round_([(r1, h - 0.008, white), (r1 * 1.045, h - 0.006, white), (r1 * 1.045, h - 0.002, white), (r1, h - 0.001, white)], "goods"), round_([(r1 * 1.05, h - 0.0012, foil), (r1 * 0.9, h, foil), (0.001, h, foil)], "goods")]


def slab(w, d, h, k, seed, bumps=0.0006):
    """A flat crisp with a wave in it."""
    rng = random.Random(seed)
    n = 14
    parts = []
    lift = lambda x, y: 0.1 * (x * x / w - y * y / d) + bumps * (math.sin(x * 900 + seed) + math.sin(y * 760))
    rim = [1 + 0.09 * math.sin(3 * a + seed) + 0.05 * math.sin(7 * a) for a in [2 * math.pi * j / 24 for j in range(25)]]
    rim[24] = rim[0]
    for side in (1, -1):
        rows, marks = [], []
        for q in range(n // 2 + 1):
            t = q / (n // 2)
            row = []
            for j in range(25):
                a = 2 * math.pi * j / 24 * side
                x, y = w / 2 * t * math.cos(a) * rim[j if side > 0 else 24 - j], d / 2 * t * math.sin(a) * rim[j if side > 0 else 24 - j]
                row.append((x, y, lift(x, y) + side * h / 2 * (1 - t**6)))
            rows.append(row)
            marks.append([plain(k)()] * 25)
        parts.append(sheet(rows, marks, "goods", 60))
    return parts


def hoop(r, t, k):
    rows = [[((r + t * math.cos(b)) * math.cos(a), (r + t * math.cos(b)) * math.sin(a), t * 1.3 * math.sin(b)) for a in [2 * math.pi * i / 22 for i in range(23)]] for b in [2 * math.pi * j / 9 for j in range(10)]]
    return [sheet(rows, [[plain(k)()] * 23] * 10, "goods", 70)]


def bun(w, d, h, eaten):
    """Sweet bread with chocolate inside, bitten off from the right."""
    parts = []
    end = 1 - 0.36 * eaten
    n, m = 26, 20
    rows, marks = [], []
    for i in range(n + 1):
        t = -1 + (1 + end) * i / n
        size = max(0.03, (1 - abs(t) ** 2.8) ** 0.5)
        rows.append([(t * w / 2 + (0.004 * math.sin(a * 3 + i) if i == n and eaten else 0), d / 2 * size * math.cos(a), h / 2 + h / 2 * size * (math.sin(a) if math.sin(a) > 0 else 0.72 * math.sin(a))) for a in [2 * math.pi * j / m for j in range(m + 1)]])
        marks.append([plain(9 if math.sin(2 * math.pi * j / m) > -0.35 else 13)() for j in range(m + 1)])
    parts.append(sheet(rows, marks, "goods", 80))
    if eaten:
        last = rows[-1]
        middle = (sum(p[0] for p in last[:-1]) / m, 0, h * 0.5)
        ring = lambda f, dent: [(p[0] - dent, middle[1] + (p[1] - middle[1]) * f, middle[2] + (p[2] - middle[2]) * f) for p in last]
        parts.append(sheet([ring(1, 0), ring(0.72, 0.006), ring(0.42, 0.007)], [[plain(13)()] * (m + 1)] * 3, "goods", 80))
        parts.append(sheet([ring(0.42, 0.007), ring(0.2, 0.003), ring(0.01, 0.002)], [[plain(10)()] * (m + 1)] * 3, "goods-gloss", 80))
    return parts


def block(x0, x1, y0, y1, z0, z1, k, material="goods"):
    p = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return [sheet([[p[a], p[b]], [p[d], p[c]]], [[plain(k)()] * 2] * 2, material, 30) for a, b, c, d in faces]


def chocolate(w, h, d, eaten):
    """The lower half still in its wrapper, squares of chocolate above."""
    parts = []
    for row in range(5 - eaten * 2):
        for col in (-1, 1):
            z = h * (0.44 + row * 0.108)
            parts += block(col * w * 0.21 - w * 0.2, col * w * 0.21 + w * 0.2, -d * 0.36, d * 0.36, z, z + h * 0.1, 10, "goods-gloss")
    parts += block(-w * 0.41, w * 0.41, -d * 0.24, d * 0.24, h * 0.1, h * (0.44 + (5 - eaten * 2) * 0.108 - 0.01), 10, "goods-gloss")
    return parts


def pieces(name, thing, i):
    """The second set, for hands."""
    w, h, d = thing["size"]
    at, shape = field(i), thing["shape"]
    if shape == "bottle":
        body, cap = thing["body"], thing["cap"]
        return {"open": bottle(w, h, at, body, cap, "open"), "cap": bottle(w, h, at, body, cap, "cap"), "fill": liquid(w, h, body)}
    if name in ("tempe", "cassava", "rings", "peanuts"):
        rng = random.Random(i)
        one = lambda q: {"tempe": lambda: slab(0.046, 0.034, 0.0036, 13, q, 0.0005), "cassava": lambda: slab(0.05, 0.042, 0.003, 11, q), "rings": lambda: hoop(0.0115, 0.0042, 13), "peanuts": lambda: bun(0.017, 0.0095, 0.0095, 0)}[name]()
        inside = []
        for q in range({"tempe": 14, "cassava": 14, "rings": 34, "peanuts": 40}[name]):
            o = join("piece", one(q))
            o.rotation_euler = (rng.uniform(-1.3, 1.3), rng.uniform(-1.3, 1.3), rng.uniform(0, 6))
            o.location = (rng.uniform(-0.33, 0.33) * w, rng.uniform(-0.2, 0.2) * d, h * rng.uniform(0.5, 0.78))
            inside.append(o)
        return {"open": bag(w, h, d, at, i, True), "fill": inside, "bite": one(3)}
    if name == "bread":
        return {"open": bag(w, h, d, at, i, True), **{str(k): bun(0.128, 0.076, 0.062, k) for k in range(3)}}
    if name == "chocolate":
        half = bag(w, h * 0.5, d, lambda u, v: at(u, v * 0.5), i, True)
        return {"open": half, **{str(k): chocolate(w, h, d, k) for k in range(3)}}
    if name == "wafers":
        stack = [q for k in range(5) for q in block(-0.034, 0.034, -0.0095, 0.0095, k * 0.0028, k * 0.0028 + 0.0027, 10 if k % 2 else 13)]
        lid = [sheet([[(-w / 2, d / 2, h), (w / 2, d / 2, h)], [(-w / 2, d / 2 + 0.018, h + 0.036), (w / 2, d / 2 + 0.018, h + 0.036)]], [[plain(11)()] * 2] * 2, "goods"), sheet([[(w / 2, d / 2 + 0.0004, h), (-w / 2, d / 2 + 0.0004, h)], [(w / 2, d / 2 + 0.0184, h + 0.036), (-w / 2, d / 2 + 0.0184, h + 0.036)]], [[plain(0)()] * 2] * 2, "goods")]
        inside = []
        for k in range(4):
            o = join("piece", [q for n in range(5) for q in block(-0.0095, 0.0095, -0.034, 0.034, n * 0.0028, n * 0.0028 + 0.0027, 10 if n % 2 else 13)])
            o.rotation_euler, o.location = (math.pi / 2, 0, 0), (-0.036 + k * 0.024, 0.006, h - 0.04)
            inside.append(o)
        return {"open": box(w, h, d, at, 1)[:-2] + lid, "fill": inside, "bite": stack}
    if shape == "carton":
        straw = [tube_([(0.012, 0, h - 0.01), (0.012, 0, h + 0.03), (0.012, -0.004, h + 0.042), (0.012, -0.028, h + 0.056)], 0.0028, 0)]
        return {"open": box(w, h, d, at, 0) + straw}
    if shape == "can":
        r = w / 2
        hole = sheet([[(r * 0.3 * math.cos(a) * f, -r * 0.42 + r * 0.24 * math.sin(a) * f, h * 0.969) for a in [2 * math.pi * k / 16 for k in range(17)]] for f in (1, 0.01)], [[plain(1)()] * 17] * 2, "goods-gloss")
        return {"open": can(w, h, at) + [hole]}
    if shape == "cup":
        rng = random.Random(4)
        soup = []
        for k in range(26):
            a, far = rng.uniform(0, 6.28), rng.uniform(0.1, 0.62) * w / 2
            mid = (far * math.cos(a), far * math.sin(a))
            size, turn = rng.uniform(0.007, 0.015), rng.uniform(0, 6)
            soup.append(tube_([(mid[0] + size * math.cos(turn + q), mid[1] + size * math.sin(turn + q) * 0.8, h * 0.8 + 0.004 * math.sin(q * 1.7 + k) + k * 0.0002) for q in [0.7 * n for n in range(8)]], 0.0014, 13))
        broth = round_([(w / 2 * 0.94, h * 0.795, lambda u: plain(11)()), (0.001, h * 0.795, lambda u: plain(11)())], "goods-gloss")
        whole = cup(w, h, d, at)
        inner = round_([(d / 2 * 0.95, 0.008, lambda u: plain(0)()), (w / 2 * 0.985, h * 0.99, lambda u: plain(0)())][::-1], "goods")
        lid = whole.pop()
        bpy.data.objects.remove(lid)
        return {"open": whole + [inner], "cap": cup(w, h, d, at)[-1:], "fill": [broth] + soup}
    return {}


def tube_(points, r, k):
    from shapes import tube

    o = tube(points, [r] * len(points), "goods", sides=6)
    layer = o.data.uv_layers.new(name="UVMap")
    for loop in layer.data:
        loop.uv = plain(k)()
    return o


built = []
for i, (name, thing) in enumerate(plan["goods"].items()):
    w, h, d = thing["size"]
    at, shape = field(i), thing["shape"]
    parts = {"bag": lambda: bag(w, h, d, at, i), "bar": lambda: bag(w, h, d, at, i), "box": lambda: box(w, h, d, at, 11), "carton": lambda: box(w, h, d, at, 0, True), "bottle": lambda: bottle(w, h, at, thing.get("body"), thing.get("cap")), "can": lambda: can(w, h, at), "cup": lambda: cup(w, h, d, at)}[shape]()
    built.append(join(name, parts))
    for part, bits in pieces(name, thing, i).items():
        built.append(join(f"{name}-{part}", bits))
# What was made for a set and not used there stays out of the file.
for o in list(scene.objects):
    if o not in built:
        bpy.data.objects.remove(o)
os.makedirs("assets/build/goods", exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in built:
    # Every piece looks outwards.
    o.select_set(True)
    o.data.calc_loop_triangles()
    print("model", o.name, len(o.data.loop_triangles))
bpy.ops.export_scene.gltf(filepath="assets/build/goods/goods.glb", export_format="GLB", use_selection=True)
if "preview" in sys.argv:
    for i, o in enumerate(built):
        o.location = (-0.95 + i % 15 * 0.14, i // 15 * 0.3, 0)
        if o.name.endswith("fill"):
            o.location.z += 0.0
    preview("assets/build/goods/preview.png", (0, -1.1, 1.25), (0, 0.45, 0.05), 32, (1700, 900))
