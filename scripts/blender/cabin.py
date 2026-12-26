"""The player's own coupe, opened up: a body with two doors on hinges, clear glass, and a
cabin to sit in, with the wheel on the right as in Indonesia.

    blender -b --factory-startup -P scripts/blender/cabin.py -- [preview eye|door|rear|low]

Starts from assets/build/vehicles/coupe.glb (vehicles.py). What cannot be seen from outside is
thrown away, the doors are cut out along their shut lines, and the roof gets a lining made from
its own surface, so every pillar ends where the window begins. +Y is forward, +X right, metres.
"""
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import ball, export, join, lathe, new_object, preview, rounded_box as box, scene, tube  # noqa: E402
from carbody import prism, rounded  # noqa: E402


def material(name, colour, rough, metal=0.0, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = (*colour, 1)
        b.inputs["Emission Strength"].default_value = glow


material("dash", (0.043, 0.042, 0.044), 0.72)
material("dash-soft", (0.062, 0.06, 0.06), 0.82)
material("lining", (0.17, 0.165, 0.155), 0.95)
material("carpet", (0.017, 0.017, 0.018), 0.98)
material("suede", (0.034, 0.034, 0.036), 0.93)
material("hide", (0.15, 0.03, 0.022), 0.58)
material("thread", (0.42, 0.05, 0.035), 0.8)
material("belt", (0.03, 0.03, 0.032), 0.75)
material("silver", (0.42, 0.42, 0.43), 0.34, 0.9)
material("lamp-red", (0.6, 0.03, 0.02), 0.3)
material("print", (0.55, 0.55, 0.53), 0.6)
material("brass", (0.45, 0.31, 0.11), 0.32, 0.9)

# ---- Where things are; the game reads the same numbers from own-car.json ----
SEAT_X = 0.37
WHEEL = (SEAT_X, 0.125, 0.785)
RAKE = 0.38  # The wheel leans back by this much.
KEY = (0.446, 0.318, 0.742)
DIALS = (SEAT_X, 0.492, 0.802)
GLASS = (0.03, 0.205, 1.088)  # The mirror under the roof.
HINGE = (0.9, 0.735)
LEVER = (0.0, 0.2, 0.46)
PULL = (0.075, 0.02, 0.44)

# ---- The body, taken apart ----
bpy.ops.import_scene.gltf(filepath=os.path.abspath("assets/build/vehicles/coupe.glb"))
whole = next(o for o in bpy.context.selected_objects if o.type == "MESH")
bpy.ops.object.select_all(action="DESELECT")
whole.select_set(True)
bpy.context.view_layer.objects.active = whole
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
mesh = whole.data
mesh.calc_loop_triangles()
count = len(mesh.loop_triangles)
co = np.empty(len(mesh.vertices) * 3)
mesh.vertices.foreach_get("co", co)
co = co.reshape(-1, 3)
tri = np.empty(count * 3, int)
mesh.loop_triangles.foreach_get("vertices", tri)
normals = np.empty(count * 9)
mesh.loop_triangles.foreach_get("split_normals", normals)
kinds = np.empty(count, int)
mesh.loop_triangles.foreach_get("material_index", kinds)
# After the import names may carry a number at the end.
names = [m.name.split(".")[0] for m in mesh.materials]
P = co[tri].reshape(-1, 3, 3)
N = normals.reshape(-1, 3, 3)
K = np.array([names[k] for k in kinds])
bpy.data.objects.remove(whole)
print("coupe", count, sorted(set(K)))

tree = BVHTree.FromPolygons([tuple(p) for p in P.reshape(-1, 3)], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(P))])
ways = []
for i in range(40):
    u, a = 1 - (i + 0.5) / 40 * 0.97, i * 2.399963
    ways.append(np.array((math.sqrt(1 - u * u) * math.cos(a), math.sqrt(1 - u * u) * math.sin(a), u)))


def seen(p, n):
    """Can this triangle be seen from anywhere outside?"""
    if np.linalg.norm(n) < 1e-9:
        return False
    n = n / np.linalg.norm(n)
    side = np.cross(n, (0, 0, 1) if abs(n[2]) < 0.9 else (0, 1, 0))
    side /= np.linalg.norm(side)
    up = np.cross(n, side)
    mid = p.mean(0)
    for spot in (mid, *(mid * 0.25 + c * 0.75 for c in p)):
        for x, y, z in ways:
            hit = tree.ray_cast(Vector(spot + n * 0.0015), Vector(side * x + up * y + n * z), 7)
            if hit[0] is None:
                return True
    return False


flat = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
# The same body gives the same answer: it is kept for the next time.
SEEN = "assets/build/own-car/seen.npy"
keep = np.load(SEEN) if os.path.exists(SEEN) else np.zeros(0)
if len(keep) != len(P) + 1 or abs(keep[-1] - co.sum()) > 1e-6:
    keep = np.array([*(float(seen(p, n)) for p, n in zip(P, flat)), co.sum()])
    os.makedirs(os.path.dirname(SEEN), exist_ok=True)
    np.save(SEEN, keep)
keep = keep[:-1] > 0.5
print("seen from outside", keep.sum(), "of", len(keep))
P, N, K = P[keep], N[keep], K[keep]

# Shut lines of the door, seen from the side (y, z), as two shapes without dents.
LOWER = [(0.76, 0.26), (0.74, 0.56), (0.64, 0.83), (-0.556, 0.83), (-0.62, 0.6), (-0.56, 0.36), (-0.4, 0.26)]
UPPER = [(0.64, 0.83), (0.685, 0.872), (0.0, 1.208), (-0.35, 1.238), (-0.605, 1.212), (-0.556, 0.83)]
OUTLINE = [(0.76, 0.26), (0.74, 0.56), (0.64, 0.83), (0.685, 0.872), (0.0, 1.208), (-0.35, 1.238), (-0.605, 1.212), (-0.556, 0.83), (-0.62, 0.6), (-0.56, 0.36), (-0.4, 0.26)]


def halves(corners, a, b):
    """Cuts a polygon of (place, normal) along the line a→b in the side view: left of it, right of it."""
    inside, outside = [], []
    dist = [(b[0] - a[0]) * (p[2] - a[1]) - (b[1] - a[1]) * (p[1] - a[0]) for p, _ in corners]
    for i, (p, n) in enumerate(corners):
        j = (i + 1) % len(corners)
        (q, m), d, e = corners[j], dist[i], dist[j]
        (inside if d >= 0 else outside).append((p, n))
        if d * e < 0:
            t = d / (d - e)
            both = (p + (q - p) * t, n + (m - n) * t)
            inside.append(both)
            outside.append(both)
    return inside, outside


def cut(p, n, shapes):
    """What lies inside any of the shapes, and what does not, as triangles."""
    left, got = [list(zip(p, n))], []
    for shape in shapes:
        rest = []
        for piece in left:
            for a, b in zip(shape, shape[1:] + shape[:1]):
                if len(piece) < 3:
                    break
                piece, out = halves(piece, a, b)
                if len(out) >= 3:
                    rest.append(out)
            if len(piece) >= 3:
                got.append(piece)
        left = rest
    fan = lambda polygons: [(q[0], q[i], q[i + 1]) for q in polygons for i in range(1, len(q) - 1)]  # noqa: E731
    return fan(got), fan(left)


sort = {name: ([], [], []) for name in ("body", "door-r", "door-l", "pane", "pane-r", "pane-l")}


def add(name, corners, kind):
    p = np.array([c[0] for c in corners])
    if np.linalg.norm(np.cross(p[1] - p[0], p[2] - p[0])) < 1e-9:
        return
    n = np.array([c[1] for c in corners])
    for to, value in zip(sort[name], (p, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9), kind)):
        to.append(value)


gone = 0
for p, n, k in zip(P, N, K):
    x, y, z = p.mean(0)
    side = "r" if x > 0 else "l"
    if k == "mirror":
        # Real mirrors take their place.
        gone += 1
        continue
    glass = k == "glass"
    if not glass and abs(x) > 0.74 and z > 0.845 and 0.3 < y < 0.64 and n[:, 2].mean() < 2:
        # The mirror on its stalk goes along with the door.
        if abs(x) > 0.835 or z > 0.9:
            add(f"door-{side}", list(zip(p, n)), k)
            continue
    # Turned the right way round, both shapes run anticlockwise.
    if np.abs(p[:, 0]).min() > 0.4 and p[:, 1].max() > -0.63 and p[:, 1].min() < 0.77 and p[:, 2].max() > 0.26:
        inside, outside = cut(p, n, (LOWER, UPPER))
        for t in inside:
            add(f"pane-{side}" if glass else f"door-{side}", t, k)
        for t in outside:
            add("pane" if glass else "body", t, k)
    else:
        add("pane" if glass else "body", list(zip(p, n)), k)
print("mirror faces taken out", gone)


def solid(name, triangles):
    p, n, k = triangles
    verts = np.array(p).reshape(-1, 3)
    normal = np.array(n).reshape(-1, 3)
    o = new_object(name, verts, [(i, i + 1, i + 2) for i in range(0, len(verts), 3)], list(k), smooth=False)
    o.data.polygons.foreach_set("use_smooth", [True] * len(p))
    o.data.normals_split_custom_set([tuple(v) for v in normal])
    return o


skin = BVHTree.FromPolygons([tuple(p) for p in P.reshape(-1, 3)], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(P))])


def side_at(y, z):
    hit = skin.ray_cast(Vector((3, y, z)), Vector((-1, 0, 0)))
    return hit[0].x if hit[0] else 0.8


def dense(outline, step=0.05):
    out = []
    for (a, b), (c, d) in zip(outline, outline[1:] + outline[:1]):
        n = max(1, round(math.hypot(c - a, d - b) / step))
        out += [(a + (c - a) * k / n, b + (d - b) * k / n) for k in range(n)]
    return out


def band(outline, deep, inward, material_, x_of):
    """The edge of an opening, or of what fills it: painted below the window, dark around the glass."""
    verts, faces, kinds = [], [], []
    for y, z in outline:
        x = x_of(y, z)
        verts += [(x - 0.003, y, z), (x - deep(z), y, z)]
    n = len(outline)
    for i in range(n):
        a, b = i * 2, ((i + 1) % n) * 2
        # The outline runs anticlockwise seen from the right.
        face = (a, b, b + 1, a + 1)
        faces.append(face if inward else face[::-1])
        kinds.append(material_ if max(outline[i][1], outline[(i + 1) % n][1]) < 0.86 else "trim")
    return new_object("band", verts, faces, kinds, angle=50)


LINE = dense(OUTLINE)
edge_x = {q: side_at(q[0] * 0.985 + 0.001, q[1] * 0.985 + 0.012) for q in LINE}
deep = lambda z: 0.13 if z < 0.8 else 0.13 - 0.095 * min(1, (z - 0.8) / 0.08)  # noqa: E731


def flipped(name, triangles, inset, kind, where):
    """A lining: the same surface a little further in, facing the other way."""
    p, n, k = [], [], []
    for q, m, what in zip(*triangles):
        mid = q.mean(0)
        if not where(mid) or what in ("rubber", "chrome", "bronze", "steel", "headlight", "taillight", "rim", "caliper", "disc"):
            continue
        p.append((q - m * inset)[::-1])
        n.append(-m[::-1])
        k.append(kind(mid) if callable(kind) else kind)
    return solid(name, (p, n, k))


def mirror_x(o):
    """The same on the other side."""
    twin = o.copy()
    twin.data = o.data.copy()
    scene.collection.objects.link(twin)
    twin.data.transform(((-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    twin.data.flip_normals()
    return twin


def applied(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def grid(name, rows, material_, angle=40, close=False):
    """A skin through rows of points."""
    n = len(rows[0])
    verts = [p for row in rows for p in row]
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n if close else n - 1)]
    return new_object(name, verts, faces, material_, angle=angle)


bump = lambda x, m, w: math.exp(-(((x - m) / w) ** 2))  # noqa: E731
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))  # noqa: E731


# ---- Doors ----
def door_card(side):
    """The inside of a door: soft top, armrest, pull, pocket and loudspeaker."""
    parts = []
    # A panel that follows the door, bulging where the arm lies.
    ys = np.linspace(0.725, -0.6, 15)
    zs = [0.285, 0.34, 0.42, 0.5, 0.56, 0.585, 0.6, 0.645, 0.665, 0.69, 0.74, 0.79, 0.83, 0.862, 0.885]
    rows = []
    for z in zs:
        front = 0.75 if z < 0.56 else 0.75 - (z - 0.56) * 0.37
        back = -0.585 if z < 0.86 else -0.555
        if z < 0.4:
            back += (0.4 - z) * 1.2
        row = []
        for y in ys:
            q = back + (front - back) * (y + 0.6) / 1.325
            arm = step(0.555, 0.61, z) * (1 - step(0.655, 0.7, z)) * step(-0.52, -0.42, q) * (1 - step(0.18, 0.4, q))
            x = 0.762 - 0.05 * step(0.62, 0.86, z) - 0.055 * arm - 0.01 * bump(z, 0.44, 0.09)
            row.append((side * x, q, z))
        rows.append(row if side > 0 else row[::-1])
    tone = ["dash"] * (len(rows) - 1)
    card = grid("card", rows, "dash", 30)
    card.data.materials.append(bpy.data.materials["dash-soft"])
    card.data.materials.append(bpy.data.materials["hide"])
    wide = len(ys) - 1
    for f, p in enumerate(card.data.polygons):
        z = zs[f // wide]
        p.material_index = 2 if 0.66 <= z < 0.79 else 1 if z >= 0.79 or 0.58 < z < 0.66 else 0
    parts.append(card)
    x = side * 0.742
    parts.append(tube([(x, 0.1, 0.735), (x - side * 0.042, 0.06, 0.732), (x - side * 0.042, -0.1, 0.722), (x, -0.14, 0.72)], [0.011, 0.012, 0.012, 0.011], "silver", None, 10))
    parts.append(lathe([(0.001, -0.012), (0.078, -0.012), (0.084, -0.004), (0.084, 0.02)], (x - side * 0.004, 0.52, 0.41), "trim", segments=30))
    for r in (0.02, 0.036, 0.052, 0.068):
        parts.append(lathe([(r - 0.003, -0.014), (r, -0.0165), (r + 0.003, -0.014)], (x - side * 0.004, 0.52, 0.41), "dash-soft", segments=26))
    parts.append(box((0.03, 0.6, 0.012), (x - side * 0.03, 0.0, 0.47), "dash-soft", 0.005))
    parts.append(box((0.012, 0.6, 0.11), (x - side * 0.042, 0.0, 0.415), "dash", 0.005))
    # Switches for the windows on the armrest, and the lock.
    for k in range(3 if side > 0 else 1):
        parts.append(box((0.024, 0.03, 0.012), (side * 0.7, 0.16 - k * 0.042, 0.664), "gloss", 0.004, (0.1, 0, 0)))
    parts.append(box((0.016, 0.075, 0.022), (side * 0.72, 0.27, 0.752), "silver", 0.006))
    parts.append(tube([(side * 0.725, y, 0.79) for y in (0.56, 0.2, -0.2, -0.55)], [0.0018] * 4, "thread", None, 5))
    return parts


for side, name in ((1, "door-r"), (-1, "door-l")):
    skin_ = solid(name, sort[name])
    lining = flipped("lining", sort[name], 0.016, "lining" if False else "dash", lambda m: m[2] > 0.85 and abs(m[0]) < 0.8)
    rim = band(LINE, lambda z: deep(z) - 0.012, False, "paint", lambda y, z: edge_x[(y, z)])
    if side < 0:
        rim_ = mirror_x(rim)
        bpy.data.objects.remove(rim)
        rim = rim_
    # Keep the split normals of the outer skin: join goes last.
    sort[name] = [skin_, lining, rim, *map(applied, door_card(side))]

# ---- Everything else that stays with the body ----
frame = band(LINE, lambda z: deep(z) + 0.03 * (z < 0.8), True, "paint", lambda y, z: edge_x[(y, z)])
body = [solid("body", sort["body"]), frame, mirror_x(frame)]
inside = lambda m: -1.95 < m[1] < 1.02 and m[2] > 0.2 and abs(m[0]) < 0.95  # noqa: E731
high = lambda m: "lining" if m[2] > 1.1 else "dash" if m[2] > 0.84 else "carpet"  # noqa: E731
cabin = [flipped("roof", sort["body"], 0.018, high, inside)]


def put(*parts):
    cabin.extend(applied(o) for o in parts)


# Floor, sills, tunnel, the wall ahead of the feet and the one behind the seats.
put(box((1.36, 1.98, 0.03), (0, 0.0, 0.2), "carpet", 0.01))
for s in (-1, 1):
    put(box((0.15, 1.36, 0.17), (s * 0.735, 0.08, 0.27), "dash", 0.04, segments=3))
    put(box((0.05, 0.9, 0.012), (s * 0.755, 0.08, 0.358), "silver", 0.005))
    put(box((0.05, 0.34, 0.6), (s * 0.735, 0.92, 0.52), "carpet", 0.02))
    put(box((0.06, 0.55, 0.66), (s * 0.74, -0.86, 0.55), "dash", 0.03, segments=3))
    # The mats, with a stitched edge.
    put(box((0.44, 0.62, 0.012), (s * SEAT_X, 0.42, 0.222), "suede", 0.006))
    put(tube([(s * SEAT_X - 0.215, 0.72, 0.229), (s * SEAT_X - 0.215, 0.12, 0.229), (s * SEAT_X + 0.215, 0.12, 0.229), (s * SEAT_X + 0.215, 0.72, 0.229)], [0.004] * 4, "thread", None, 5))
put(box((1.5, 0.05, 0.7), (0, 0.96, 0.52), "carpet", 0.02), box((1.46, 0.06, 0.62), (0, -1.06, 0.52), "carpet", 0.02))
put(box((1.36, 0.86, 0.03), (0, -1.46, 0.815), "carpet", 0.012))
tunnel = [[(x * (0.115 + 0.03 * step(0.35, 0.7, y)), y, z) for x, z in ((-1.25, 0.2), (-1.12, 0.33), (-1, 0.4), (-0.8, 0.425), (0.8, 0.425), (1, 0.4), (1.12, 0.33), (1.25, 0.2))] for y in np.linspace(-1.03, 0.72, 12)]
put(grid("tunnel", tunnel, "dash", 35))
# On the tunnel: a tray, the gear lever in its boot, the hand brake, cup holders and a lid.
put(box((0.2, 0.62, 0.014), (0, 0.1, 0.43), "gloss", 0.006))
put(box((0.19, 0.34, 0.1), (0, -0.4, 0.465), "hide", 0.035, segments=4))
put(tube([(-0.09, -0.235, 0.5), (0, -0.228, 0.518), (0.09, -0.235, 0.5)], [0.0018] * 3, "thread", None, 5))
for y in (-0.12, -0.2):
    put(lathe([(0.036, 0.004), (0.04, 0.012), (0.044, 0.01), (0.044, 0.0)], (-0.045, y, 0.43), "silver", "Y", 26))
cabin[-1].data.transform(((1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))


def upright(profile, at, material_, segments=26):
    """Spun around the vertical."""
    verts, faces = [], []
    n = len(profile)
    for i in range(segments):
        a = math.tau * i / segments
        verts += [(at[0] + r * math.cos(a), at[1] + r * math.sin(a), at[2] + h) for r, h in profile]
    for i in range(segments):
        for j in range(n - 1):
            a, b = i * n + j, ((i + 1) % segments) * n + j
            faces.append((a, b, b + 1, a + 1))
    return new_object("upright", verts, faces, material_, angle=40)


for y in (-0.12, -0.2):
    bpy.data.objects.remove(cabin.pop())
for y in (-0.105, -0.2):
    put(upright([(0.001, 0.002), (0.036, 0.002), (0.037, 0.012), (0.042, 0.014), (0.045, 0.006)], (-0.045, y, 0.434), "silver"))
put(upright([(0.062, 0.0), (0.056, 0.012), (0.05, 0.022)], (LEVER[0], LEVER[1], 0.436), "silver"))
put(upright([(0.05, 0.02), (0.046, 0.035), (0.036, 0.05), (0.028, 0.062), (0.016, 0.075)], (LEVER[0], LEVER[1], 0.436), "suede", 14))

# ---- The dashboard ----
# A cut from the windscreen to the knees, wider and higher where the clocks are.
FACE = [(0.99, 0.805), (0.86, 0.852), (0.7, 0.872), (0.585, 0.872), (0.535, 0.86), (0.512, 0.836), (0.516, 0.8), (0.538, 0.76), (0.545, 0.7), (0.53, 0.67), (0.527, 0.635), (0.56, 0.57), (0.62, 0.5), (0.72, 0.45)]
rows = []
for y, z in FACE:
    row = []
    for x in np.linspace(-0.76, 0.76, 45):
        hood = bump(x, SEAT_X, 0.17)
        near = step(0.95, 0.6, y) * step(0.6, 0.83, z)
        middle = bump(x, 0, 0.17) * step(0.86, 0.72, z)
        curve = 0.05 * (abs(x) / 0.76) ** 2.2 * step(0.9, 0.6, y)
        row.append((x, y - 0.03 * middle * step(0.7, 0.6, y) - curve * 0.4 - 0.03 * hood * near * step(0.8, 0.86, z), z + 0.034 * hood * near * step(0.83, 0.87, z) - 0.012 * (abs(x) / 0.76) ** 2))
    rows.append(row)
dash = grid("dash", rows, "dash", 34)
dash.data.materials.append(bpy.data.materials["dash-soft"])
dash.data.materials.append(bpy.data.materials["hide"])
for f, p in enumerate(dash.data.polygons):
    row = f // 44
    p.material_index = 1 if row < 5 else 2 if row in (7,) else 0
put(dash)
# Seams with thread along the edge, a strip of metal below.
for lift, r, m in ((0.0, 0.0017, "thread"), (0.007, 0.0017, "thread")):
    put(tube([(x, 0.568 + lift - 0.02 * (abs(x) / 0.76) ** 2.2 - 0.03 * bump(x, SEAT_X, 0.17) * 0.95, 0.8745 + 0.034 * bump(x, SEAT_X, 0.17) * 0.97 - 0.012 * (abs(x) / 0.76) ** 2) for x in np.linspace(-0.72, 0.72, 25)], [r] * 25, m, None, 5))

# The clocks sit in a tunnel of their own under the hood; the game draws their faces.
cx, cy, cz = DIALS
shroud = rounded([(-0.15, -0.052), (0.15, -0.052), (0.158, 0.02), (0.11, 0.058), (-0.11, 0.058), (-0.158, 0.02)], 0.03)
rows = []
for d, grow in ((-0.047, 1.1), (-0.043, 1.06), (-0.02, 1.02), (0.012, 1.0)):
    rows.append([(cx + a * grow, cy + d + b * 0.3, cz + b * grow) for a, b in shroud])
put(grid("shroud", rows, "dash", 60, close=True))
rows = [[(cx + a * g, cy - 0.047 + b * 0.3 + e, cz + b * g) for a, b in shroud] for g, e in ((1.1, 0.0), (1.16, 0.012), (1.16, 0.08))]
put(grid("shroud-out", [r[::-1] for r in rows], "dash-soft", 60, close=True))
for s in (-1, 1):
    put(tube([(cx + s * 0.07 + 0.052 * math.cos(a), cy - 0.004 + 0.3 * 0.052 * math.sin(a) - 0.004, cz + 0.052 * math.sin(a)) for a in np.linspace(0, math.tau, 25)], [0.0032] * 25, "silver", None, 6, False))


def vent(x, y, z, r=0.036, turn=0.0):
    """A round air vent with blades."""
    parts = [lathe([(r, 0.02), (r, -0.004), (r * 1.1, -0.009), (r * 1.2, -0.004), (r * 1.22, 0.012)], (0, 0, 0), "silver", "Y", 30), lathe([(0.001, 0.016), (r, 0.016)], (0, 0, 0), "seal", "Y", 20)]
    for k in range(4):
        h = (k - 1.5) * r * 0.42
        parts.append(box((2 * math.sqrt(r * r - h * h) * 0.97, 0.012, 0.0024), (0, 0.004, h), "trim", 0.001, (-0.3, 0, 0), 1))
    parts.append(box((0.006, 0.012, r * 1.5), (0, -0.002, 0), "trim", 0.002, segments=1))
    o = join("vent", parts)
    o.rotation_euler, o.location = (-0.1, 0, turn), (x, y, z)
    return o


put(vent(-0.655, 0.482, 0.79, turn=0.12), vent(0.662, 0.482, 0.797, 0.03, turn=-0.12), vent(-0.115, 0.5, 0.79), vent(0.125, 0.5, 0.79, 0.034))
# The middle: a screen, three knobs, a row of switches, the hazard button.
put(box((0.225, 0.02, 0.085), (0, 0.497, 0.708), "gloss", 0.008, (-0.06, 0, 0)))
put(box((0.24, 0.014, 0.1), (0, 0.507, 0.708), "silver", 0.01, (-0.06, 0, 0)))
for k in (-1, 0, 1):
    put(lathe([(0.001, -0.026), (0.015, -0.026), (0.018, -0.022), (0.019, 0.002), (0.025, 0.004), (0.026, 0.012)], (k * 0.078, 0.51, 0.617), "silver", "Y", 24))
    put(box((0.0025, 0.004, 0.011), (k * 0.078 + 0.003 * k, 0.4835, 0.627), "lamp-red", 0.001, segments=1))
for k in range(5):
    put(box((0.03, 0.014, 0.018), (-0.078 + k * 0.039, 0.545, 0.562), "gloss", 0.004, (-0.5, 0, 0)))
    put(box((0.012, 0.004, 0.0025), (-0.078 + k * 0.039, 0.536, 0.566), "print", 0.001, (-0.5, 0, 0), 1))
put(box((0.024, 0.01, 0.018), (0.005, 0.497, 0.786), "lamp-red", 0.004, (-0.1, 0, 0)))
# Two small round meters on top, oil and boost, as on a car for the night runs.
for k, x in enumerate((-0.045, 0.045)):
    put(lathe([(0.026, -0.012), (0.03, -0.016), (0.033, -0.01), (0.033, 0.045), (0.02, 0.055)], (x, 0.62, 0.905), "trim", "Y", 28))
    put(lathe([(0.001, -0.007), (0.027, -0.007)], (x, 0.62, 0.905), "white", "Y", 26))
    for j in range(9):
        a = math.radians(-130 + j * 32)
        put(box((0.0014, 0.001, 0.005), (x + math.sin(a) * 0.021, 0.612, 0.905 + math.cos(a) * 0.021), "seal", 0.0002, (0, a, 0), 1))
    a = math.radians((-60, 20)[k])
    put(box((0.0016, 0.001, 0.02), (x + math.sin(a) * 0.009, 0.6115, 0.905 + math.cos(a) * 0.009), "lamp-red", 0.0002, (0, a, 0), 1))
# What joins the dashboard to the tunnel.
put(box((0.3, 0.3, 0.3), (0, 0.73, 0.46), "dash", 0.04, segments=3), box((1.4, 0.1, 0.4), (0, 0.9, 0.66), "carpet", 0.02))
# The glove box on the left.
put(box((0.4, 0.016, 0.14), (-0.42, 0.555, 0.61), "dash-soft", 0.012, (0.32, 0, 0), 3), box((0.07, 0.012, 0.016), (-0.42, 0.538, 0.655), "silver", 0.004, (0.32, 0, 0)))

# ---- The column: stalks, shroud, and the ignition to its right with room for the key ----
c, s = math.cos(RAKE), math.sin(RAKE)
along = lambda d, u=0.0, v=0.0: (WHEEL[0] + u, WHEEL[1] + d * c + v * s, WHEEL[2] - d * s + v * c)  # noqa: E731
put(tube([along(0.05), along(0.12), along(0.26), along(0.43)], [0.038, 0.046, 0.05, 0.054], "dash", [0.9, 1.0, 1.05, 1.1], 18))
put(tube([along(0.085, -0.03), along(0.08, -0.1, 0.008), along(0.07, -0.165, 0.016)], [0.006, 0.006, 0.0085], "trim", [1, 1, 0.7], 10))
put(tube([along(0.085, 0.03), along(0.08, 0.1, 0.008), along(0.07, 0.165, 0.016)], [0.006, 0.006, 0.0085], "trim", [1, 1, 0.7], 10))
kx, ky, kz = KEY
put(lathe([(0.001, -0.004), (0.0125, -0.004), (0.016, -0.01), (0.022, -0.009), (0.026, 0.004), (0.028, 0.06)], KEY, "silver", "Y", 30))
put(lathe([(0.022, -0.0095), (0.0255, -0.004), (0.0262, 0.0)], KEY, "gloss", "Y", 30))
for a in (-0.9, -0.3, 0.3, 0.9):
    put(box((0.0016, 0.0016, 0.005), (kx + math.sin(a) * 0.0335, ky + 0.018, kz + math.cos(a) * 0.0335), "print", 0.0004, (0, a, 0), 1))
# A switch panel to the right of it.
for k in range(2):
    put(box((0.028, 0.012, 0.02), (0.545 + k * 0.036, 0.523, 0.655), "gloss", 0.004, (0.1, 0, 0)))
# Pedals.
for x, y, w, h in ((0.24, 0.62, 0.055, 0.07), (0.35, 0.62, 0.06, 0.065), (0.47, 0.64, 0.045, 0.15)):
    put(box((w, 0.014, h), (x, y, 0.36), "steel", 0.006, (-0.55, 0, 0)))
    for k in range(3):
        put(box((w * 0.7, 0.006, 0.006), (x, y - 0.009 + (k - 1) * h * 0.16, 0.364 + (k - 1) * h * 0.26), "rubber", 0.002, (-0.55, 0, 0), 1))
    put(tube([(x, y + 0.01, 0.37), (x, y + 0.08, 0.5), (x, y + 0.12, 0.6)], [0.008, 0.009, 0.01], "trim", None, 8))
put(box((0.07, 0.02, 0.2), (0.135, 0.7, 0.34), "steel", 0.008, (-0.6, 0, 0)))


# ---- Seats: a shell with wings, cushions in two colours, a slot for the belts ----
def seat(x):
    parts = []

    def slab(rows, mat):
        parts.append(grid("slab", rows, mat, 50))

    hip = -0.36
    # Cushion: across u, along the thighs v.
    us = np.linspace(-1, 1, 13)

    def cushion(lift, tone):
        rows = []
        for v in np.linspace(0, 1, 10):
            y = hip - 0.14 + 0.5 * v
            row = []
            for u in us:
                wing = 0.075 * step(0.5, 0.82, abs(u)) * (1 - 0.35 * v)
                roll = -0.09 * step(0.86, 1.0, v) - 0.05 * step(0.12, 0, v)
                edge = -0.11 * step(0.9, 1.0, abs(u)) ** 1.5
                row.append((x + u * 0.255, y, 0.375 + 0.035 * v + wing + roll + edge + lift))
            rows.append(row)
        slab(rows, tone)

    cushion(0, "suede")
    # Back: from the hip up, leaning, with wings at the ribs and narrow at the neck.
    lean = 0.36
    rows = []
    for v in np.linspace(0, 1, 19):
        h = 0.02 + v * 0.8
        wide = 0.245 * (1 - 0.1 * step(0.5, 0.62, v)) * (1 - 0.5 * step(0.7, 0.8, v)) * (1 - 0.25 * step(0.95, 1, v))
        row = []
        for u in us:
            wing = (0.1 * bump(v, 0.36, 0.26) + 0.03) * step(0.5, 0.86, abs(u)) * (1 - step(0.66, 0.76, v))
            lumbar = 0.022 * bump(v, 0.22, 0.14)
            edge = -0.1 * step(0.9, 1.0, abs(u)) ** 1.5
            top = -0.1 * step(0.95, 1.0, v) ** 1.6
            head = 0.025 * step(0.76, 0.84, v)
            out = wing + lumbar + edge + top + head
            row.append((x + u * wide, hip - 0.15 - math.sin(lean) * h + math.cos(lean) * out, 0.4 + math.cos(lean) * h + math.sin(lean) * out))
        rows.append(row)
    slab(rows, "suede")
    # The insert in the middle, in the colour of the car's trim, with ribs.
    for k in range(9):
        v = 0.05 + k * 0.068
        h = 0.02 + v * 0.8
        o = 0.022 * bump(v, 0.22, 0.14) + 0.012
        parts.append(box((0.235, 0.024, 0.05), (x, hip - 0.15 - math.sin(lean) * h + math.cos(lean) * o, 0.4 + math.cos(lean) * h + math.sin(lean) * o), "hide", 0.011, (lean, 0, 0), 3))
    for k in range(7):
        parts.append(box((0.235, 0.05, 0.024), (x, hip - 0.06 + k * 0.053, 0.383 + 0.035 * (0.16 + k * 0.106)), "hide", 0.011, (0.07, 0, 0), 3))
    # The hard shell behind.
    rows = []
    for v in np.linspace(0, 1, 12):
        h = -0.06 + v * 0.86
        wide = 0.262 * (1 - 0.1 * step(0.5, 0.62, v)) * (1 - 0.48 * step(0.7, 0.8, v)) * (1 - 0.2 * step(0.95, 1, v))
        rows.append([(x + u * wide, hip - 0.235 - math.sin(lean) * h + 0.11 * abs(u) ** 5 + 0.05 * step(0.93, 1, v), 0.39 + math.cos(lean) * h) for u in us[::-1]])
    slab(rows, "gloss")
    for sx in (-0.05, 0.05):
        h = 0.02 + 0.83 * 0.8
        parts.append(box((0.045, 0.03, 0.03), (x + sx, hip - 0.15 - math.sin(lean) * h + 0.02, 0.4 + math.cos(lean) * h + 0.01), "silver", 0.009, (lean, 0, 0)))
    for sx in (-0.2, 0.2):
        parts.append(box((0.03, 0.62, 0.035), (x + sx, hip + 0.02, 0.235), "steel", 0.006))
        parts.append(box((0.03, 0.06, 0.12), (x + sx, hip + 0.2, 0.3), "trim", 0.008))
        parts.append(box((0.03, 0.06, 0.12), (x + sx, hip - 0.12, 0.3), "trim", 0.008))
    return parts


put(*seat(SEAT_X), *seat(-SEAT_X))
for s in (-1, 1):
    # Belts, from the pillar down to the floor, and the buckle at the tunnel.
    x = s * 0.655
    put(tube([(x - s * 0.035, -0.64, 1.1), (x + s * 0.02, -0.66, 0.8), (x + s * 0.045, -0.66, 0.36)], [0.022, 0.022, 0.022], "belt", [0.07] * 3, 8))
    put(box((0.03, 0.03, 0.05), (x - s * 0.035, -0.64, 1.11), "trim", 0.01))
    put(tube([(s * 0.13, -0.42, 0.3), (s * 0.135, -0.41, 0.46)], [0.011, 0.011], "trim", [0.5] * 2, 8), box((0.024, 0.036, 0.055), (s * 0.135, -0.408, 0.485), "gloss", 0.006), box((0.016, 0.018, 0.004), (s * 0.135, -0.408, 0.513), "lamp-red", 0.001, segments=1))
    # Sun visors.
    put(box((0.36, 0.12, 0.014), (s * 0.3, -0.055, 1.212), "lining", 0.007, (-0.24, s * 0.13, 0), 3))
# Half a cage behind the seats, bolted in.
HOOP = [(-0.6, -0.93, 0.3), (-0.59, -0.9, 0.75), (-0.47, -0.84, 1.12), (-0.3, -0.83, 1.195), (0, -0.83, 1.205), (0.3, -0.83, 1.195), (0.47, -0.84, 1.12), (0.59, -0.9, 0.75), (0.6, -0.93, 0.3)]
put(tube(HOOP, [0.021] * 9, "satin", None, 12), tube([(-0.45, -0.845, 1.1), (0.58, -0.92, 0.5)], [0.018, 0.018], "satin", None, 12), tube([(-0.59, -0.905, 0.72), (0.59, -0.905, 0.72)], [0.018, 0.018], "satin", None, 12))
for s in (-1, 1):
    put(tube([(s * 0.5, -0.845, 1.08), (s * 0.52, -1.5, 0.84)], [0.018, 0.018], "satin", None, 12))
# The mirror under the roof: its case; the glass is alive in the game.
gx, gy, gz = GLASS
put(tube([(gx - 0.01, 0.15, 1.166), (gx - 0.01, 0.17, 1.12), (gx - 0.006, gy + 0.018, gz + 0.012)], [0.016, 0.009, 0.009], "trim", None, 10))
case = box((0.255, 0.03, 0.074), (0, 0, 0), "trim", 0.016, segments=4)
case.rotation_euler, case.location = (0.05, 0, 0.34), (gx - 0.0045, gy + 0.0175, gz)
put(case)
put(box((0.15, 0.09, 0.02), (0, 0.06, 1.24), "lining", 0.008), box((0.06, 0.04, 0.006), (0, 0.055, 1.229), "white", 0.002))

# ---- Things that move ----
# The steering wheel lies around the origin, its axle along y, so the game can turn it.
R = 0.176
rim = tube([(R * math.sin(a), 0, R * math.cos(a)) for a in np.linspace(0, math.tau, 61)], [0.0158] * 61, "suede", None, 14, False)
wheel = [rim]
for a0, a1, m in ((-0.12, 0.12, "hide"),):
    wheel.append(tube([(R * math.sin(a), 0, R * math.cos(a)) for a in np.linspace(a0, a1, 7)], [0.0166] * 7, m, None, 14, False))
for at in (1.75, -1.75, math.pi):
    # Three spokes, each a pair of flat bars.
    for turn in (-0.13, 0.13):
        t0, t1 = at + turn * 2.1, at + turn
        q0, q1 = (0.034 * math.sin(t0), 0.012, 0.034 * math.cos(t0)), (0.166 * math.sin(t1), 0.001, 0.166 * math.cos(t1))
        wheel.append(tube([q0, tuple((a + b) / 2 for a, b in zip(q0, q1)), q1], [0.0125, 0.0115, 0.0115], "satin", [0.36] * 3, 10))
    wheel.append(tube([(R * math.sin(at + b), -0.0162, R * math.cos(at + b)) for b in np.linspace(-0.32, 0.32, 9)], [0.0013] * 9, "thread", None, 5))
wheel.append(lathe([(0.001, -0.017), (0.02, -0.0165), (0.036, -0.012), (0.044, -0.003), (0.046, 0.014), (0.04, 0.05)], (0, 0, 0), "satin", "Y", 36))
wheel.append(lathe([(0.0185, -0.0172), (0.0205, -0.019), (0.0225, -0.0172)], (0, 0, 0), "silver", "Y", 30))
# Our own mark on the horn: a leaf in a ring.
wheel.append(prism("y", rounded([(-0.009, -0.009), (0.004, -0.008), (0.011, 0.011), (-0.006, 0.005)], 0.004), -0.0195, -0.016, "brass"))
for k in range(6):
    a = math.tau * k / 6
    wheel.append(lathe([(0.001, -0.0085), (0.0032, -0.0085), (0.0035, -0.004)], (0.0385 * math.sin(a), 0, 0.0385 * math.cos(a)), "silver", "Y", 8))
wheel = join("wheel", wheel)

# The key: head and bow in the lock, its ring and what hangs from it around the ring.
key = join("key", [
    prism("y", rounded([(-0.0155, -0.012), (0.0155, -0.012), (0.0155, 0.012), (-0.0155, 0.012)], 0.008), -0.0025, 0.0025, "gloss"),
    box((0.012, 0.0062, 0.009), (0, 0, 0.002), "silver", 0.002),
    box((0.006, 0.0032, 0.004), (0, 0, 0), "silver", 0.001),
])
key.data.transform(((1, 0, 0, 0), (0, 0, -1, -0.026), (0, 1, 0, 0), (0, 0, 0, 1)))
blade = applied(box((0.006, 0.016, 0.0022), (0, -0.008, 0), "silver", 0.0006, segments=1))
key = join("key", [key, blade])
ring = [tube([(0, 0.012 * math.sin(a), -0.012 + 0.012 * math.cos(a)) for a in np.linspace(0, math.tau, 25)], [0.0011] * 25, "silver", None, 6, False)]
ring.append(prism("x", rounded([(-0.0125, -0.026), (0.0125, -0.026), (0.016, -0.078), (0, -0.086), (-0.016, -0.078)], 0.006), -0.0022, 0.0022, "hide"))
ring.append(tube([(0.0024, -0.0095, -0.03), (0.0024, -0.0125, -0.075), (0.0024, 0, -0.081), (0.0024, 0.0125, -0.075), (0.0024, 0.0095, -0.03)], [0.0007] * 5, "thread", None, 5))
ring.append(tube([(0, 0.004, -0.022), (0.004, 0.011, -0.04), (0.005, 0.014, -0.062)], [0.0022, 0.003, 0.0032], "brass", [0.35] * 3, 8))
ring.append(tube([(0, -0.004, -0.022), (-0.005, -0.012, -0.036), (-0.006, -0.016, -0.054)], [0.0022, 0.003, 0.0034], "silver", [0.35] * 3, 8))
ring = join("ring", ring)
# The gear lever and the tall hand brake, each around its own foot.
gear = join("gear", [tube([(0, 0, 0), (0, 0.004, 0.06), (0, -0.006, 0.12)], [0.0062, 0.0056, 0.0052], "silver", None, 10), ball((0, -0.007, 0.143), (0.0255, 0.0255, 0.027), "gloss"), upright([(0.009, 0.108), (0.0115, 0.113), (0.012, 0.122)], (0, -0.006, 0), "silver", 18), upright([(0.001, 0.171), (0.0125, 0.1702), (0.0135, 0.168)], (0, -0.007, 0), "print", 20)])
pull = join("pull", [box((0.03, 0.05, 0.03), (0, 0, 0.0), "steel", 0.006), tube([(0, 0, 0), (0, 0.01, 0.12), (0, -0.004, 0.2)], [0.0085, 0.008, 0.0085], "satin", None, 10), tube([(0, -0.003, 0.19), (0, -0.012, 0.25), (0, -0.026, 0.315)], [0.0155, 0.0165, 0.015], "hide", None, 14), ball((0, -0.027, 0.318), (0.015, 0.015, 0.008), "silver")])

made = {
    "body": join("body", body),
    "cabin": join("cabin", cabin),
    "door-r": join("door-r", sort["door-r"]),
    "door-l": join("door-l", sort["door-l"]),
    "pane": solid("pane", sort["pane"]),
    "pane-r": solid("pane-r", sort["pane-r"]),
    "pane-l": solid("pane-l", sort["pane-l"]),
}
objects = [*made.values(), wheel, key, ring, gear, pull]
side_glass = [round(float(v), 4) for v in (np.abs(co[tri].reshape(-1, 3, 3)[np.array([names[k] for k in kinds]) == "mirror"]).reshape(-1, 3).min(0).tolist() + np.abs(co[tri].reshape(-1, 3, 3)[np.array([names[k] for k in kinds]) == "mirror"]).reshape(-1, 3).max(0).tolist())]
print("side mirrors", side_glass)

args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
if "preview" not in args or "export" in args:
    export(objects, "assets/build/own-car/own-car.glb")
    # In the game +x is right, y up, and -z ahead.
    game = lambda p: [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]  # noqa: E731
    with open("src/game/own-car.json", "w") as f:
        json.dump({"wheel": game(WHEEL), "rake": RAKE, "key": game(KEY), "dials": game(DIALS), "glass": game(GLASS), "hinge": [HINGE[0], -HINGE[1]], "gear": game(LEVER), "pull": game(PULL), "seat": SEAT_X, "sides": side_glass}, f, separators=(",", ":"))

if "preview" in args:
    bpy.data.materials["paint"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.004, 0.008, 1)
    clear = bpy.data.materials["glass"].node_tree
    clear.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.12
    wheel.location, wheel.rotation_euler = WHEEL, (-RAKE, 0, 0)
    key.location = (KEY[0], KEY[1] - 0.004, KEY[2])
    ring.location = (KEY[0], KEY[1] - 0.036, KEY[2] - 0.004)
    gear.location, pull.location = LEVER, PULL
    views = {
        "eye": ((SEAT_X, -0.44, 1.05), (SEAT_X - 0.05, 0.6, 0.93), 17),
        "low": ((SEAT_X - 0.05, -0.4, 1.02), (SEAT_X + 0.06, 0.5, 0.72), 28),
        "left": ((SEAT_X, -0.44, 1.05), (-0.6, 0.45, 0.8), 18),
        "door": ((3.2, 1.6, 1.5), (0.4, -0.1, 0.65), 38),
        "rear": ((0.0, 0.42, 1.1), (0.0, -1.0, 0.72), 15),
        "out": ((3.3, 3.6, 1.35), (0, 0.1, 0.6), 38),
    }
    opened = False
    for v in [a for a in args if a in views]:
        if v in ("door",) and not opened:
            opened = True
            for name, s in (("door-r", 1), ("pane-r", 1)):
                o = made[name]
                o.data.transform(((1, 0, 0, -HINGE[0]), (0, 1, 0, -HINGE[1]), (0, 0, 1, 0), (0, 0, 0, 1)))
                o.location, o.rotation_euler = (*HINGE, 0), (0, 0, 1.1)
        eye, to, lens = views[v]
        preview(f"assets/build/own-car/{v}.png", eye, to, lens, (1500, 860))
