"""Museum Ganapati: a museum at Karanglo, north of Malang, made for this game.

The front follows the owner's photo of a real museum there: a round tower, a gable lit
in cyan, a tall tower with stained glass, and a giant gong on a red and gold frame.
The rooms are our own design, because no floor plan or photo of the inside was found.
The things on show are made for the game and copy no piece of any collection.

Directions as in rooms.py. The three floors lie side by side, 80 m apart. Stairs end
in a copy of the same stairwell, and src/game/museum.ts moves the visitor across.

    blender -b --factory-startup -P scripts/blender/museum.py [-- yard floor1 floor2 floor3] [preview [view]]
    node scripts/build-city-assets.mjs museum
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rooms import UP, blob, box, bpy, export, frame, join, new_object, parts, pipe, plan, plant, preview, scene, slab, solid, spin, wall  # noqa: E402
from shapes import tube  # noqa: E402

random.seed(5)
TOP = 3.9          # ceiling of every floor
LEVEL = 4.0        # from one floor to the next
FLOOR = 80         # from one floor to the next on the plan
plan["panes"] = []  # stained glass: x, y, z of the middle, width, height, facing


def taper(points, radii, material, sides=10):
    parts.append(tube([(x, -z, y) for x, y, z in points], radii, material, sides=sides))


def roll(profile, y, z, material, sides=22):
    """A turned shape lying along x, from (x, radius) points."""
    n = len(profile)
    v = [(x, -(z + r * math.cos(i * math.tau / sides)), y + r * math.sin(i * math.tau / sides)) for i in range(sides) for x, r in profile]
    f = [(i * n + j, i * n + j + 1, (i + 1) % sides * n + j + 1, (i + 1) % sides * n + j) for i in range(sides) for j in range(n - 1)]
    f += [tuple(i * n for i in range(sides)), tuple(i * n + n - 1 for i in range(sides))[::-1]]
    o = new_object("roll", v, f, material, angle=40)
    o.data.update()
    parts.append(o)


def sculpt(make, voxel=0.022, ratio=0.35, relax=4):
    """Melts simple shapes into one carved piece."""
    start = len(parts)
    make()
    mine = parts[start:]
    del parts[start:]
    o = join("carved", mine)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for kind, settings in (("REMESH", {"mode": "VOXEL", "voxel_size": voxel, "use_smooth_shade": True}), ("SMOOTH", {"iterations": relax, "factor": 0.5}), ("DECIMATE", {"ratio": ratio})):
        m = o.modifiers.new(kind, kind)
        for key, value in settings.items():
            setattr(m, key, value)
        bpy.ops.object.modifier_apply(modifier=m.name)
    parts.append(o)


def pane(x, y, z, w, h, facing):
    plan["panes"].append([round(v, 3) for v in (x, y, z, w, h, facing)])


def window(x, y, z, w, h, facing, paint="facade"):
    """Stained glass in a raised surround. (x, z) is on the wall; `facing` 0 looks to +z."""
    s, c = math.sin(facing), math.cos(facing)
    def put(bw, bh, u, v):
        box(bw, bh, 0.16, x + c * u + s * 0.02, y + v, z - s * u + c * 0.02, paint, 0.012, facing, segments=1)
    for u in (-w / 2 - 0.09, w / 2 + 0.09):
        put(0.18, h + 0.3, u, -0.15)
    for v in (-0.2, h):
        put(w + 0.5, 0.2, 0, v)
    pane(x + s * 0.045, y + h / 2, z + c * 0.045, w, h, facing)


def prism(ring, y0, y1, material):
    n = len(ring)
    v = [(x, -z, y) for y in (y0, y1) for x, z in ring]
    f = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    parts.append(new_object("prism", v, f, material, smooth=False))


def ring_of(x, z, r, sides, turn=0.0):
    # Counter-clockwise as Blender sees it from above.
    return [(x + r * math.cos(turn + i * math.tau / sides), z - r * math.sin(turn + i * math.tau / sides)) for i in range(sides)]


# ======== The front and the yard ========
def yard():
    F = 0.0
    # Ground floor wall with the way in. The rooms behind it are 14 m wide.
    wall(-7, F, 7, F, "facade", "gallery", [(-4.6, -1.2, 0, 2.9)], 0.3, top=6.4)
    slab(-9.4, 0, F - 0.3, -7, 6.4, F, "facade")
    frame(-4.6, -1.2, 0, 2.9, F, paint="iron", glass=False, wide=0.08)
    for x, side in ((-4.5, 1), (-1.3, -1)):
        box(0.05, 2.7, 1.2, x + side * 0.06, UP, F - 0.75, "pane", 0.004)
    # Everything above and beside it is drawn small first and then grown, until the
    # proportions to the gong are those of the photo.
    front, glass = len(parts), len(plan["panes"])
    # Round tower on the left.
    X = -9.9
    spin([(2.7, 0), (2.7, 0.9), (2.55, 1.0), (2.55, 11.6), (2.75, 11.8), (2.75, 12.3), (2.55, 12.4), (2.55, 13.6), (2.85, 13.9), (2.85, 14.3), (2.6, 14.35), (0, 14.9)], X, 0, F - 1.0, "facade-sand", 40)
    for turn in (-0.62, 0.08, 0.78):
        s, c = math.sin(turn), math.cos(turn)
        for y, h in ((5.0, 2.0), (7.9, 3.2)):
            window(X + s * 2.55, y, F - 1.0 + c * 2.55, 0.95, h, turn, "facade-sand")
    for turn in (-0.4, 0.45):
        s, c = math.sin(turn), math.cos(turn)
        pane(X + s * 2.62, 12.95, F - 1.0 + c * 2.62, 0.9, 0.9, turn)
    # The gable, washed in cyan light: bay, pilasters, three arched openings, a pointed window.
    x0, x1, peak = -6.9, 0.9, 17.2
    mid = (x0 + x1) / 2
    slab(x0, 4.6, F - 0.4, x1, 12.2, F, "facade-lit")
    prism_front = [(x0 - 0.4, 12.2), (x1 + 0.4, 12.2), (mid, peak)]
    v = [(x, -(F + d), y) for d in (0.25, -1.2) for x, y in prism_front]
    parts.append(new_object("gable", v, [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], "facade-lit", smooth=False))
    for side in (-1, 1):
        a, b = (mid + side * 4.6, 11.9), (mid, peak + 0.35)
        length, angle = math.hypot(b[0] - a[0], b[1] - a[1]), math.atan2(b[1] - a[1], b[0] - a[0])
        from shapes import rounded_box
        parts.append(rounded_box((length, 0.9, 0.28), ((a[0] + b[0]) / 2, -(F + 0.1), (a[1] + b[1]) / 2), "facade", 0.03, (0, -angle, 0)))
    for x in (x0 + 0.35, x1 - 0.35):
        box(0.8, 12.2, 0.5, x, 0, F + 0.18, "facade", 0.03)
        box(1.1, 0.35, 0.8, x, 11.9, F + 0.2, "facade", 0.04)
    slab(x0, 4.3, F, x1, 4.75, F + 0.35, "facade")
    slab(x0 + 0.7, 8.7, F, x1 - 0.7, 9.0, F + 0.5, "facade")
    for k in range(18):
        box(0.09, 0.55, 0.09, x0 + 0.95 + k * 0.35, 9.0, F + 0.4, "facade", 0.02, segments=1)
    slab(x0 + 0.7, 9.55, F + 0.32, x1 - 0.7, 9.65, F + 0.48, "facade")
    for k in (-1, 0, 1):
        x = mid + k * 1.75
        arch = [(x + 0.68 * math.cos(math.pi * i / 12), 10.2 + 0.68 * math.sin(math.pi * i / 12)) for i in range(13)]
        outline = [(x + 0.68, 9.1)] + arch + [(x - 0.68, 9.1)]
        parts.append(new_object("glow", [(a, -(F + 0.03), b) for a, b in outline], [tuple(range(len(outline)))], "arch-lit", smooth=False))
        pipe([(a, b, F + 0.06) for a, b in outline], 0.075, "facade", 8)
        for j in range(5):
            blob(x - 0.44 + j * 0.22, 10.0 + 0.24 * math.sin(math.pi * (j + 0.5) / 5), F + 0.1, 0.1, 0.13, 0.07, "gold")
    # Tracery of the pointed window.
    pane(mid, 14.0, F + 0.3, 1.3, 2.4, 0)
    for r in (0.95, 0.5):
        pipe([(mid + r * math.sin(i * math.tau / 18), 14.3 + r * math.cos(i * math.tau / 18), F + 0.34) for i in range(19)], 0.06, "facade", 6)
    for side in (-1, 1):
        pipe([(mid + side * 0.95, 12.7, F + 0.34), (mid + side * 0.95, 14.2, F + 0.34), (mid, 15.9, F + 0.34)], 0.08, "facade", 6)
    # A narrow dark bay with small windows.
    slab(0.9, 4.6, F - 1.5, 3.4, 15.2, F - 0.9, "iron")
    slab(0.9, 4.0, F - 0.15, 3.4, 4.6, F, "facade")
    for y in (5.6, 7.6, 9.6, 11.6):
        for x in (1.6, 2.65):
            frame(x - 0.4, x + 0.4, y, y + 1.2, F - 0.88, paint="facade-sand", wide=0.09)
            slab(x - 0.35, y + 0.05, F - 0.9, x + 0.35, y + 1.15, F - 0.88, "arch-lit" if (y, x) in ((5.6, 1.6), (9.6, 2.65)) else "black")
    # The big tower: eight sides, white ribs, tall glass.
    X, Z, R = 6.6, F + 3.7, 3.7
    turn = math.pi / 8
    prism(ring_of(X, Z, R, 8, turn), 0, 18.2, "facade")
    for y, r, h in ((0, 3.95, 1.0), (5.0, 3.95, 0.3), (11.2, 3.95, 0.35), (17.4, 4.1, 0.5), (18.2, 3.9, 0.5)):
        prism(ring_of(X, Z, r, 8, turn), y, y + h, "facade")
    prism(ring_of(X, Z, 3.3, 8, turn), 18.7, 20.4, "stall")
    spin([(3.5, 0), (3.5, 0.2), (2.4, 1.5), (0.9, 2.5), (0.12, 3.6), (0, 4.6)], X, 20.4, Z, "facade-lit", 8)
    for px, pz in ring_of(X, Z, 3.72, 8, turn):
        spin([(0.3, 0), (0.3, 17.4)], px, 0.5, pz, "facade", 10)
    flat = R * math.cos(math.pi / 8)
    for k in (-1, 0, 1):
        a = k * math.pi / 4
        s, c = math.sin(a), math.cos(a)
        for y, h in ((1.6, 3.0), (6.0, 4.6), (12.1, 4.6)):
            window(X + s * flat, y, Z + c * flat, 1.3, h, a)
    # Plain wings, left and right.
    slab(10.0, 0, F - 3.2, 24, 15.6, F - 2.6, "facade-sand")
    slab(10.0, 15.6, F - 3.4, 24, 16.1, F - 2.3, "facade-sand")
    for k in range(9):
        slab(10.6 + k * 1.5, 14.7, F - 2.6, 11.0 + k * 1.5, 15.2, F - 2.55, "black")
    for x in (13, 15.2, 17.4):
        slab(x, 7.2, F - 2.62, x + 1.3, 8.3, F - 2.57, "black")
    slab(-26, 0, F - 3.2, -12.0, 9.6, F - 2.6, "facade-sand")
    slab(-26, 9.6, F - 3.4, -12.0, 10.0, F - 2.3, "facade-sand")
    for k in range(5):
        slab(-24.6 + k * 2.6, 5.4, F - 2.62, -23.2 + k * 2.6, 6.8, F - 2.57, "black")
    for x in (-13.2, -25.4):
        spin([(0.9, 0), (0.9, 10.5), (1.1, 10.7), (1.1, 11.2)], x, 0, F - 2.4, "facade-sand", 20)
        spin([(1.05, 0), (0.75, 0.9), (0.1, 1.9), (0, 2.3)], x, 11.2, F - 2.4, "facade-lit", 20)
    from mathutils import Matrix
    grow, door = 1.35, -2.9
    bigger = Matrix.Translation((door, 0, 0)) @ Matrix.Scale(grow, 4) @ Matrix.Translation((-door, 0, 0))
    for part in parts[front:]:
        part.data.transform(bigger @ part.matrix_basis)
        part.matrix_basis = Matrix.Identity(4)
    wider = lambda x: door + (x - door) * grow  # noqa: E731
    for p in plan["panes"][glass:]:
        p[:] = [round(v, 3) for v in (wider(p[0]), p[1] * grow, p[2] * grow, p[3] * grow, p[4] * grow, p[5])]
    for a, b in ((-26, -15.5), (-9.5, -7), (14.5, 24)):
        plan["walls"].append([a, 0.05, b, 0.05])
    for ring in (ring_of(-9.9, F - 1.0, 2.75, 12), ring_of(X, Z, 3.95, 8, turn)):
        ring = [(wider(x), z * grow) for x, z in ring]
        plan["walls"] += [[round(v, 3) for v in (*p, *q)] for p, q in zip(ring, ring[1:] + ring[:1])]

    # Steel canopy over the entrance.
    for x in (-11.4, -6.9, -2.4, 1.6):
        box(0.16, 4.2, 0.16, x, 0, 6.6, "iron", 0.01)
        solid(x - 0.1, 6.5, x + 0.1, 6.7)
        box(0.12, 0.22, 7.0, x, 4.2, 3.4, "iron", 0.01)
        pipe([(x, 7.2, 0.1), (x, 4.45, 5.4)], 0.035, "iron", 6)
    for z in (0.6, 2.6, 4.6, 6.8):
        box(13.6, 0.14, 0.1, -4.9, 4.42, z, "iron", 0.01)
    for k in range(10):
        slab(-11.7 + k * 1.36, 4.57, 0.3, -10.42 + k * 1.36, 4.59, 7.1, "pane")
    for x in (-9, -5.8, -2.6, 0.4):
        for z in (1.7, 5.4):
            spin([(0.13, 0), (0.13, 0.03)], x, 4.17, z, "bulb", 14)

    # White gate with onion domes.
    gx, gz = -2.5, 12.0
    start = len(parts)
    for k, x in enumerate((-3.4, -2.05, 2.05, 3.4)):
        h = 3.3
        box(0.62, h, 0.62, gx + x, 0, gz, "white", 0.03)
        box(0.8, 0.2, 0.8, gx + x, h, gz, "white", 0.03)
        solid(gx + x * 0.76 - 0.25, gz - 0.25, gx + x * 0.76 + 0.25, gz + 0.25)
    slab(gx - 3.4, 2.75, gz - 0.2, gx + 3.4, 3.3, gz + 0.2, "white")
    ring = [(gx + 1.75 * math.cos(math.pi * i / 16), 1.75 + 1.0 * math.sin(math.pi * i / 16)) for i in range(17)]
    for z in (gz - 0.22, gz + 0.22):
        outline = ring + [(gx - 1.75, 2.8), (gx + 1.75, 2.8)]
        parts.append(new_object("arch", [(a, -z, b) for a, b in outline], [tuple(range(len(outline)))], "white", smooth=False))
        pipe([(a, b, z) for a, b in ring], 0.07, "stall-lit", 6)
    for k, x in enumerate((-3.4, -2.05, -0.7, 0.7, 2.05, 3.4)):
        base = 3.5 if abs(x) > 1 else 3.3
        spin([(0.24, 0), (0.24, 0.12), (0.18, 0.16), (0.36, 0.42), (0.38, 0.6), (0.27, 0.86), (0.09, 1.05), (0.03, 1.3), (0, 1.4)], gx + x, base, gz, "facade-lit", 16)
        for i in range(8):
            a = i * math.tau / 8
            pipe([(gx + x + math.cos(a) * r, base + y, gz + math.sin(a) * r) for r, y in ((0.36, 0.42), (0.385, 0.6), (0.28, 0.86), (0.1, 1.05))], 0.018, "gold", 5)

    shrink = Matrix.Translation((gx, -gz, 0)) @ Matrix.Scale(0.76, 4) @ Matrix.Translation((-gx, gz, 0))
    for part in parts[start:]:
        part.data.transform(shrink @ part.matrix_basis)
        part.matrix_basis = Matrix.Identity(4)

    # The gong: 3.5 m across, on a black stage.
    sx, sz = 9.0, 18.0
    box(9.0, 0.45, 4.2, sx, 0, sz, "black", 0.02)
    solid(sx - 4.5, sz - 2.1, sx + 4.5, sz + 2.1)
    for side in (-1, 1):
        x = sx + side * 2.3
        box(1.0, 1.65, 1.0, x, 0.45, sz, "lacquer", 0.03)
        for a, b in ((1.06, 0.12), (1.1, 0.1)):
            box(a, b, a, x, 0.45 if a < 1.1 else 2.0, sz, "gold", 0.03)
        for u in (-1, 1):
            for v in (0, 1):
                box(0.62 if not v else 0.03, 1.1, 0.03 if not v else 0.62, x + (0 if not v else u * 0.5), 0.72, sz + (u * 0.5 if not v else 0), "gold", 0.02)
        spin([(0.36, 0), (0.42, 0.12), (0.3, 0.3), (0.24, 0.5), (0.34, 0.95), (0.3, 1.3), (0.2, 1.5), (0.33, 1.7), (0.33, 1.8), (0.22, 1.95), (0.27, 2.3), (0.38, 2.5), (0.38, 2.62)], x, 2.1, sz, "lacquer", 24)
        for y, r in ((2.2, 0.43), (2.58, 0.26), (3.05, 0.355), (3.62, 0.22), (3.85, 0.345), (4.4, 0.29), (4.66, 0.39)):
            spin([(r - 0.02, -0.05), (r + 0.015, 0), (r - 0.02, 0.05)], x, y, sz, "gold", 24)
        for i in range(8):
            a = i * math.tau / 8
            blob(x + 0.31 * math.cos(a), 3.2, sz + 0.31 * math.sin(a), 0.07, 0.28, 0.07, "gold", (0, 0, 0))
        box(0.85, 1.55, 0.85, x, 4.72, sz, "lacquer", 0.04)
        for u in (-1, 1):
            blob(x, 5.5, sz + u * 0.43, 0.27, 0.5, 0.05, "gold")
            blob(x, 5.5, sz + u * 0.46, 0.13, 0.3, 0.06, "lacquer")
            blob(x + u * 0.43, 5.5, sz, 0.05, 0.5, 0.27, "gold")
        # Scroll feet.
        for u in (-1, 1):
            for v in (-1, 1):
                taper([(x + u * 0.3, 0.7, sz + v * 0.42), (x + u * 0.75, 0.62, sz + v * 0.6), (x + u * 1.15, 0.6, sz + v * 0.7), (x + u * 1.3, 0.82, sz + v * 0.72), (x + u * 1.12, 0.95, sz + v * 0.7)], [0.16, 0.19, 0.17, 0.13, 0.08], "lacquer", 10)
    roll([(sx - 3.72, 0.08), (sx - 3.66, 0.2), (sx - 3.5, 0.27), (sx + 3.5, 0.27), (sx + 3.66, 0.2), (sx + 3.72, 0.08)], 6.45, sz, "lacquer")
    for side in (-1, 1):
        for d in (3.3, 3.12):
            spin_x = sx + side * d
            roll([(spin_x - 0.05, 0.285), (spin_x + 0.05, 0.285)], 6.45, sz, "gold")
        # Two dragons along the beam, heads outwards.
        points, radii = [], []
        for i in range(60):
            t = i / 59
            points.append((sx + side * (0.08 + t * 2.15), 6.93 + 0.19 * math.sin(t * 19.6 - 0.8) * (1 - t * 0.35) + max(0, t - 0.78) * 1.7, sz + 0.07 * math.cos(t * 12)))
            radii.append(0.045 + 0.125 * math.sin(math.pi * min(0.62, t * 0.62 + 0.02)))
        taper(points, radii, "gold", 12)
        for i in range(4, 58, 2):
            x, y, z = points[i]
            spin([(0.045, 0), (0.0, 0.14)], x, y + radii[i] * 0.85, z, "lacquer", 5)
        hx, hy, hz = points[-1]
        hx += side * 0.12
        blob(hx, hy + 0.14, hz, 0.26, 0.2, 0.18, "gold")
        blob(hx + side * 0.27, hy + 0.1, hz, 0.2, 0.09, 0.12, "gold")
        blob(hx + side * 0.24, hy - 0.03, hz, 0.16, 0.05, 0.1, "lacquer")
        for v in (-1, 1):
            blob(hx + side * 0.12, hy + 0.27, hz + v * 0.11, 0.05, 0.05, 0.05, "white")
            blob(hx + side * 0.15, hy + 0.275, hz + v * 0.13, 0.025, 0.025, 0.025, "black")
            taper([(hx - side * 0.02, hy + 0.28, hz + v * 0.08), (hx - side * 0.2, hy + 0.48, hz + v * 0.14), (hx - side * 0.18, hy + 0.66, hz + v * 0.16)], [0.045, 0.03, 0.008], "gold", 7)
            pipe([(hx + side * 0.4, hy + 0.1, hz + v * 0.08), (hx + side * 0.6, hy + 0.2, hz + v * 0.2), (hx + side * 0.62, hy + 0.02, hz + v * 0.3)], 0.013, "gold", 5)
        for k in range(7):
            a = k * 0.45 - 1.2
            taper([(hx - side * 0.15, hy + 0.12, hz), (hx - side * (0.32 + 0.08 * (k % 2)), hy + 0.12 + 0.3 * math.cos(a), hz + 0.3 * math.sin(a))], [0.07, 0.005], "lacquer", 5)
    # Hung a little below the beam, bulging towards the visitor.
    gy, gr = 3.55, 1.75
    ring = [(gr, -0.2), (gr, 0.0), (gr - 0.06, 0.05), (0.62, 0.05), (0.56, 0.1), (0.34, 0.14), (0.3, 0.3), (0.2, 0.38), (0, 0.4)]
    sides, n = 64, len(ring)
    verts = [(sx + r * math.cos(i * math.tau / sides), -(sz + d), gy + r * math.sin(i * math.tau / sides)) for i in range(sides) for r, d in ring]
    faces = [(i * n + j, ((i + 1) % sides) * n + j, ((i + 1) % sides) * n + j + 1, i * n + j + 1) for i in range(sides) for j in range(n - 1)]
    parts.append(new_object("gong", verts, faces, "gong", angle=30))
    blob(sx, gy, sz + 0.36, 0.2, 0.2, 0.1, "gold")
    for u in (-0.75, 0.75):
        pipe([(sx + u, 6.3, sz), (sx + u, gy + math.sqrt(gr * gr - u * u) - 0.03, sz - 0.08)], 0.035, "gold", 6)
    # The mallet leans on the stage.
    pipe([(sx + 1.2, 0.5, sz + 1.5), (sx + 1.9, 1.35, sz + 1.1)], 0.03, "teak", 8)
    blob(sx + 1.95, 1.42, sz + 1.07, 0.16, 0.16, 0.16, "velvet")

    # A bed with a tree beside the gong.
    box(3.2, 0.4, 2.0, 15.4, 0, 13.4, "facade-sand", 0.03)
    box(2.9, 0.05, 1.7, 15.4, 0.38, 13.4, "soil", 0.01)
    solid(13.8, 12.4, 17.0, 14.4)
    # Stalls with scalloped valances.
    for x0, x1, z, lit in ((-18, -11.5, 11, "stall-lit"), (-20, -13.5, 17, "stall-lit"), (17, 23.5, 9.0, "stall"), (17, 23.5, 17.5, "stall")):
        for x in (x0, x1):
            for dz in (-1.4, 1.4):
                box(0.08, 2.6, 0.08, x, 0, z + dz, "white", 0.01)
        mx, half = (x0 + x1) / 2, (x1 - x0) / 2 + 0.3
        verts = [(mx - half, -(z - 1.7), 2.6), (mx + half, -(z - 1.7), 2.6), (mx + half, -(z + 1.7), 2.6), (mx - half, -(z + 1.7), 2.6), (mx - half * 0.6, -z, 3.5), (mx + half * 0.6, -z, 3.5)]
        parts.append(new_object("tent", verts, [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)], "stall", smooth=False))
        count = 16
        for k in range(count):
            for dz in (-1.7, 1.7):
                cx, w = mx - half + (k + 0.5) * 2 * half / count, half / count
                scallop = [(cx - w, 2.62), (cx - w, 2.42)] + [(cx - w * math.cos(math.pi * i / 6), 2.42 - 0.13 * math.sin(math.pi * i / 6)) for i in range(1, 6)] + [(cx + w, 2.42), (cx + w, 2.62)]
                parts.append(new_object("scallop", [(a, -(z + dz), b) for a, b in scallop], [tuple(range(len(scallop)))], "white" if k % 2 else "stall", smooth=False))
        slab(x0, 0, z - 1.35, x1, 2.5, z - 1.3, lit)
        box(x1 - x0 - 0.3, 0.95, 0.7, mx, 0, z + 0.6, "white", 0.02)
        box(x1 - x0 - 0.2, 0.05, 0.85, mx, 0.95, z + 0.6, "teak", 0.01)
        for k in range(14):
            blob(x0 + 0.5 + k * 0.42, 1.1, z + 0.55 + 0.1 * (k % 2), 0.12, 0.11, 0.1, ("cloth-red", "yellow", "stall-lit", "white", "cloth-green")[k % 5])
        for x in (mx - 1.6, mx + 1.6):
            blob(x, 2.35, z, 0.12, 0.12, 0.12, "bulb")
        solid(x0 - 0.1, z - 1.5, x1 + 0.1, z + 1.05)

    # A wall around the yard, with the road out at the front.
    for a, b, c, d in ((-26, 0, -26, 40), (24, 0, 24, 40), (-26, 40, -4, 40), (4, 40, 24, 40)):
        slab(min(a, c) - 0.12, 0, min(b, d) - 0.12, max(a, c) + 0.12, 2.3, max(b, d) + 0.12, "facade-sand")
        slab(min(a, c) - 0.2, 2.3, min(b, d) - 0.2, max(a, c) + 0.2, 2.42, max(b, d) + 0.2, "facade")
        plan["walls"].append([a, b, c, d])
    for x in (-4, 4):
        box(0.9, 3.4, 0.9, x, 0, 40, "facade", 0.03)
        spin([(0.3, 0), (0.45, 0.3), (0.34, 0.65), (0.08, 0.95), (0, 1.15)], x, 3.4, 40, "facade-lit", 16)
        solid(x - 0.45, 39.5, x + 0.45, 40.5)
    for x, z, h in ((-20, 51, 6), (-9, 55, 7.5), (12, 53, 6), (24, 49, 7), (36, 12, 6), (37, 24, 8), (-38, 10, 6.5), (-38, 25, 7)):
        slab(x - 4, 0, z - 3.5, x + 4, h, z + 3.5, "facade-sand")
        verts = [(x - 4.6, -(z - 4.1), h), (x + 4.6, -(z - 4.1), h), (x + 4.6, -(z + 4.1), h), (x - 4.6, -(z + 4.1), h), (x - 2, -z, h + 2), (x + 2, -z, h + 2)]
        parts.append(new_object("roof", verts, [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)], "roof", smooth=False))


# ======== Stairs ========
def stairs(floor, side, base, closed):
    """One turn of stairs in its own shaft, from `base` to one level up. `side` 1 is the
    right-hand shaft. `closed` names the lane that leads to no real place here."""
    o = floor * FLOOR
    near, half = (7.0, 1.45) if side > 0 else (-11.0, 1.45)
    x = lambda u: o + near + side * u  # noqa: E731
    def block(u0, y0, z0, u1, y1, z1, m):
        a, b = sorted((x(u0), x(u1)))
        slab(a, base + y0, z0, b, base + y1, z1, m)
    width = 2 * half + 0.1
    # Shell.
    block(width, -0.2, -10.1, width + 0.12, LEVEL + TOP, -3.4, "gallery")
    for z in (-10.1, -3.52):
        block(0, -0.2, z, width, LEVEL + TOP, z + 0.12, "gallery")
    block(0, LEVEL + TOP, -10.1, width, LEVEL + TOP + 0.1, -3.4, "ceiling")
    block(0, -0.05, -5, width, UP, -3.4, "deck")
    # The hall's own wall has a door on both levels; this closes the rest of that side.
    block(0.03, -0.2, -10.1, 0.1, LEVEL + TOP, -5.05, "gallery")
    for low, high in ((2.7, LEVEL - 0.12), (LEVEL + 2.7, LEVEL + TOP)):
        block(0.03, low, -5.05, 0.1, high, -3.4, "gallery")
    block(half, 0, -8.45, half + 0.1, LEVEL + TOP, -5, "gallery")
    steps = 12
    for lane in (0, 1):
        u0, u1 = (0.1, half) if lane == 0 else (half + 0.1, width)
        for i in range(steps):
            rise = LEVEL / 2 / steps
            y = UP + (i + 1) * rise + lane * LEVEL / 2
            back = i * 3.4 / steps
            a, b = (-5 - back - 3.4 / steps, -5 - back) if lane == 0 else (-8.4 + back, -8.4 + back + 3.4 / steps)
            block(u0, y - rise - 0.14, a, u1, y - 0.03, b, "polished")
            block(u0, y - 0.04, a - (0.0 if lane == 0 else 0.03), u1, y, b + (0.03 if lane == 0 else 0.0), "teak")
        for k in range(2):
            u = u0 + 0.07 if k == (0 if lane == 0 else 1) else None
            if u is None:
                continue
            u = 0.17 if lane == 0 else width - 0.08
            s0, s1 = lane * LEVEL / 2, (lane + 1) * LEVEL / 2
            z0, z1 = (-5, -8.4) if lane == 0 else (-8.4, -5)
            pipe([(x(u), base + UP + 0.95 + s0, z0), (x(u), base + UP + 0.95 + s1, z1)], 0.028, "brass", 10)
    block(0.1, LEVEL / 2 - 0.12, -10, width, LEVEL / 2 + UP, -8.4, "teak")
    # The upper foyer, with a rail where the first flight comes up.
    block(0, LEVEL - 0.12, -5, width, LEVEL + UP, -3.4, "deck")
    block(0.1, LEVEL + UP, -5.05, half, LEVEL + UP + 0.95, -5.0, "teak")
    block(0.1, LEVEL + UP + 0.95, -5.09, half, LEVEL + UP + 1.0, -4.96, "brass")
    # Below the second flight.
    block(half + 0.1, 0, -5.06, width, LEVEL - 0.12, -5.0, "gallery")
    for y in (2.9, LEVEL + 2.9):
        box(0.5, 0.1, 0.06, x(width - 0.04), base + y, -6.7, "bulb", 0.01, math.pi / 2)
    a, b = sorted((x(0), x(width)))
    plan["walls"] += [[round(v, 3) for v in w] for w in ((x(width), -10, x(width), -3.4), (a, -9.98, b, -9.98), (a, -3.46, b, -3.46), (x(half + 0.05), -8.4, x(half + 0.05), -5), (x(0), -10, x(0), -5.05))]
    lane = (0.1, half) if closed == 0 else (half, width)
    plan["walls"].append([round(v, 3) for v in (x(lane[0]), -5, x(lane[1]), -5)])


# ======== Rooms ========
def room(o, x0, x1, z0, left, right, paint, floor):
    slab(o + x0, -0.05, z0, o + x1, UP, 0, floor)
    slab(o + x0 - 0.1, TOP, z0 - 0.1, o + x1 + 0.1, TOP + 0.12, 0.1, "gallery-dark")
    wall(o + x0, z0, o + x1, z0, paint, "facade-sand", (), 0.2, top=TOP)
    if o:
        wall(o + x0, 0, o + x1, 0, "facade-sand", paint, (), 0.2, top=TOP)
    door = [(-5.05, -3.4, 0, 2.7)]
    wall(o + x0, z0, o + x0, 0, paint, "facade-sand", door if left else (), 0.04 if left else 0.2, top=TOP)
    wall(o + x1, z0, o + x1, 0, "facade-sand", paint, door if right else (), 0.04 if right else 0.2, top=TOP)
    for z in (z0 + 0.12, -0.17):
        if o or z < -1:
            box(x1 - x0, 0.14, 0.03, o + (x0 + x1) / 2, UP, z, "teak-dark", 0.004)
    # Rails with small lamps under a dark ceiling.
    for z in (z0 * 0.25, z0 * 0.75):
        box(x1 - x0 - 1.5, 0.04, 0.05, o + (x0 + x1) / 2, TOP - 0.35, z, "iron", 0.004)
        count = round((x1 - x0) / 2.2)
        for k in range(count):
            x = o + x0 + (k + 0.5) * (x1 - x0) / count
            spin([(0.045, 0), (0.06, 0.14), (0.05, 0.16)], x, TOP - 0.53, z, "iron", 12)
            spin([(0.04, 0), (0.04, 0.006)], x, TOP - 0.535, z, "bulb", 10)


def plinth(x, z, w, d, h, paint="gallery-dark"):
    box(w, h, d, x, UP, z, paint, 0.012)
    box(w + 0.06, 0.05, d + 0.06, x, UP, z, "brass", 0.006)
    solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2)


def case(x, z, w, d, base=0.85, high=1.15, back=None):
    """A glass case on a dark foot. Returns the height of its floor."""
    plinth(x, z, w, d, base)
    y = UP + base
    box(w - 0.06, 0.03, d - 0.06, x, y, z, "velvet", 0.004)
    for sx in (-1, 1):
        for sz in (-1, 1):
            box(0.025, high, 0.025, x + sx * (w / 2 - 0.013), y, z + sz * (d / 2 - 0.013), "brass", 0.002, segments=1)
    box(w, 0.04, d, x, y + high, z, "gallery-dark", 0.004)
    box(w - 0.2, 0.012, 0.05, x, y + high - 0.014, z, "bulb", 0.002)
    slab(x - w / 2, y, z + d / 2 - 0.006, x + w / 2, y + high, z + d / 2, "pane")
    slab(x - w / 2, y, z - d / 2, x + w / 2, y + high, z - d / 2 + 0.006, back or "pane")
    for sx in (-1, 1):
        a, b = sorted((x + sx * w / 2, x + sx * (w / 2 - 0.006)))
        slab(a, y, z - d / 2, b, y + high, z + d / 2, "pane")
    return y + 0.03


def rope(x0, x1, z):
    count = max(2, round((x1 - x0) / 1.6) + 1)
    xs = [x0 + (x1 - x0) * k / (count - 1) for k in range(count)]
    for x in xs:
        spin([(0.15, 0), (0.15, 0.03), (0.025, 0.06), (0.022, 0.9), (0.05, 0.94), (0.03, 1.0), (0, 1.01)], x, UP, z, "brass", 14)
    for a, b in zip(xs, xs[1:]):
        pipe([(a + (b - a) * i / 8, UP + 0.9 - 0.22 * math.sin(math.pi * i / 8), z) for i in range(9)], 0.018, "cloth-red", 7)
    solid(x0 - 0.1, z - 0.06, x1 + 0.1, z + 0.06)


# ---- Stone ----
def ganesha(x, y, z, s=1.0):
    def make():
        m = "carving"
        B = lambda a, b, c, p, q, r, t=(0, 0, 0): blob(x + a * s, y + b * s, z + c * s, p * s, q * s, r * s, m, t)  # noqa: E731
        P = lambda pts, radii: taper([(x + a * s, y + b * s, z + c * s) for a, b, c in pts], [r * s for r in radii], m, 12)  # noqa: E731
        spin([(0.0, 0), (0.62 * s, 0), (0.66 * s, 0.05 * s), (0.6 * s, 0.13 * s), (0.66 * s, 0.22 * s), (0.6 * s, 0.26 * s), (0, 0.27 * s)], x, y, z, m, 28)
        box(1.05 * s, 1.55 * s, 0.13 * s, x, y + 0.2 * s, z - 0.4 * s, m, 0.05 * s)
        B(0, 1.72, -0.4, 0.53, 0.34, 0.065)
        for side in (-1, 1):  # soles together, knees out
            P([(side * 0.1, 0.4, 0.12), (side * 0.42, 0.42, 0.22), (side * 0.5, 0.4, 0.3), (side * 0.2, 0.36, 0.44), (side * 0.06, 0.35, 0.46)], [0.16, 0.17, 0.15, 0.11, 0.09])
        B(0, 0.72, 0.06, 0.37, 0.34, 0.34)
        B(0, 1.02, -0.04, 0.32, 0.24, 0.24)
        for side in (-1, 1):
            B(side * 0.33, 1.12, -0.05, 0.13, 0.13, 0.13)
            P([(side * 0.33, 1.12, -0.05), (side * 0.5, 0.9, 0.03), (side * 0.36, 0.72, 0.3)], [0.1, 0.08, 0.07])
            P([(side * 0.33, 1.14, -0.14), (side * 0.52, 1.1, -0.2), (side * 0.5, 1.42, -0.18)], [0.085, 0.07, 0.06])
            B(side * 0.5, 1.5, -0.2, 0.08, 0.12, 0.05)
            B(side * 0.34, 1.33, -0.05, 0.21, 0.25, 0.045, (0, 0, side * 0.35))
            B(side * 0.095, 1.38, 0.2, 0.03, 0.022, 0.02)
            P([(side * 0.11, 1.2, 0.17), (side * 0.15, 1.12, 0.29)], [0.035, 0.018])
        B(0, 1.34, 0.02, 0.22, 0.23, 0.21)
        P([(0, 1.3, 0.18), (0.0, 1.12, 0.31), (-0.03, 0.93, 0.36), (-0.14, 0.8, 0.38), (-0.25, 0.8, 0.4), (-0.27, 0.87, 0.4)], [0.115, 0.095, 0.075, 0.06, 0.045, 0.03])
        B(-0.29, 0.74, 0.36, 0.1, 0.06, 0.1)
        spin([(0.23 * s, 0), (0.25 * s, 0.05 * s), (0.2 * s, 0.09 * s), (0.21 * s, 0.14 * s), (0.14 * s, 0.24 * s), (0.15 * s, 0.28 * s), (0.06 * s, 0.4 * s), (0, 0.45 * s)], x, y + 1.46 * s, z - 0.02 * s, m, 18)
        P([(-0.24, 1.1, 0.13), (0.0, 0.92, 0.29), (0.26, 0.72, 0.28)], [0.02, 0.022, 0.02])
        for k in range(13):
            a = math.pi * (0.1 + 0.8 * k / 12)
            B(0.24 * math.cos(a), 1.12 - 0.13 * math.sin(a), 0.2, 0.024, 0.024, 0.024)
    sculpt(make, 0.016, 0.3, 2)


def standing(x, y, z, arms, beard):
    """A standing figure before a slab, in the way of the thirteenth century."""
    def make():
        m = "carving"
        B = lambda a, b, c, p, q, r: blob(x + a, y + b, z + c, p, q, r, m)  # noqa: E731
        P = lambda pts, radii: taper([(x + a, y + b, z + c) for a, b, c in pts], radii, m, 12)  # noqa: E731
        box(0.95, 0.24, 0.62, x, y, z, m, 0.03)
        box(0.86, 1.4, 0.13, x, y + 0.2, z - 0.2, m, 0.05)
        B(0, 1.6, -0.2, 0.43, 0.3, 0.065)
        for side in (-1, 1):
            P([(side * 0.1, 0.24, 0.08), (side * 0.105, 0.55, 0.04), (side * 0.11, 0.9, 0.02)], [0.075, 0.085, 0.11])
            B(side * 0.11, 0.28, 0.14, 0.06, 0.05, 0.11)
        P([(0, 0.3, 0.03), (0, 0.6, 0.02), (0, 0.92, 0.0)], [0.17, 0.16, 0.18])
        B(0, 0.98, 0.0, 0.2, 0.12, 0.15)
        B(0, 1.22, 0.0, 0.2, 0.22, 0.13)
        B(0, 1.55, 0.03, 0.1, 0.125, 0.105)
        P([(0, 1.35, 0.0), (0, 1.47, 0.02)], [0.07, 0.06])
        spin([(0.115, 0), (0.125, 0.04), (0.095, 0.08), (0.1, 0.12), (0.06, 0.22), (0.02, 0.3), (0, 0.31)], x, y + 1.62, z + 0.01, m, 16)
        if beard:
            P([(0, 1.45, 0.12), (0, 1.32, 0.15)], [0.055, 0.02])
            B(0, 1.12, 0.07, 0.17, 0.16, 0.12)
        for i in range(arms):
            for side in (-1, 1):
                lift = (i - (arms - 1) / 2) * 0.62
                ex, ey = 0.3 * math.cos(lift), 0.32 * math.sin(lift)
                hx, hy = (0.2, 0.95) if i == 0 else (0.36, 1.32 + ey)
                P([(side * 0.2, 1.34, 0), (side * (0.2 + ex * 0.55), 1.2 + ey * 0.5, 0.02), (side * hx, hy, 0.12 if i == 0 else 0.0)], [0.06, 0.05, 0.04])
                B(side * hx, hy + 0.02, 0.13 if i == 0 else 0.02, 0.045, 0.055, 0.045)
        for k in range(5):
            P([(-0.14, 0.86 - k * 0.12, 0.15), (0, 0.8 - k * 0.12, 0.19), (0.14, 0.86 - k * 0.12, 0.15)], [0.014, 0.018, 0.014])
        for k in range(9):
            a = math.pi * k / 8
            B(0.13 * math.cos(a), 1.38 - 0.1 * math.sin(a), 0.1 + 0.03 * math.sin(a), 0.02, 0.02, 0.02)
    sculpt(make, 0.015, 0.32, 2)


def candi(x, y, z):
    """A small temple in the shape of those around Malang: foot, body, stepped roof."""
    m = "carving"
    def tier(w, h, at):
        box(w, h, w, x, at, z, m, 0.006, segments=1)
        return at + h
    for w, h in ((1.2, 0.09), (1.06, 0.07), (1.12, 0.04), (0.82, 0.1), (0.88, 0.035), (0.62, 0.05), (0.56, 0.4), (0.64, 0.04), (0.72, 0.045), (0.78, 0.035)):
        y = tier(w, h, y)
    body = y - 0.52
    for dx, dz in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        turn = math.atan2(dx, dz)
        box(0.26, 0.36, 0.1, x + dx * 0.31, body + 0.02, z + dz * 0.31, m, 0.006, turn, segments=1)
        box(0.13, 0.25, 0.11, x + dx * 0.315, body + 0.02, z + dz * 0.315, "black", 0.003, turn, segments=1)
        blob(x + dx * 0.38, body + 0.37, z + dz * 0.38, 0.11 if dz else 0.05, 0.07, 0.05 if dz else 0.11, m)
    for k in range(5):
        w = 0.62 - k * 0.11
        y = tier(w, 0.085, y)
        y = tier(w + 0.05, 0.025, y)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                if (dx or dz) and k < 4:
                    spin([(0.032, 0), (0.036, 0.03), (0.012, 0.075), (0, 0.09)], x + dx * w * 0.43, y, z + dz * w * 0.43, m, 6)
    tier(0.12, 0.13, y)
    for k in range(7):
        box(0.34, 0.034 * (k + 1), 0.055, x, UP + 0.6, z + 0.98 - k * 0.055, m, 0.003, segments=1)


# ---- Things in cases ----
def keris(x, y, z, waves):
    """Blade upwards, on a small stand, seen from the front."""
    high, cut = 0.42, 26
    left, right = [], []
    for i in range(cut + 1):
        t = i / cut
        sway = 0.018 * math.sin(t * waves * math.pi) * (1 - t * 0.35)
        wide = (0.021 + 0.05 * max(0, 1 - t * 9)) * (1 - t ** 3) + 0.0008
        left.append((x - wide + sway, y + 0.24 + t * high))
        right.append((x + wide * (1.5 if t < 0.08 else 1) + sway, y + 0.24 + t * high))
    for a, b, d in ((left, right, 0.004), (right, left, -0.004)):
        mids = [((p[0] + q[0]) / 2, p[1]) for p, q in zip(a, b)]
        verts = [(p[0], -z, p[1]) for p in a] + [(p[0], -(z + d), p[1]) for p in mids] + [(p[0], -z, p[1]) for p in b]
        n = cut + 1
        faces = [(i, i + n, i + n + 1, i + 1) for i in range(cut)] + [(i + n, i + 2 * n, i + 2 * n + 1, i + n + 1) for i in range(cut)]
        parts.append(new_object("blade", verts, faces, "steel", angle=20))
    taper([(x, y + 0.24, z), (x + 0.006, y + 0.19, z), (x - 0.004, y + 0.13, z), (x + 0.02, y + 0.08, z), (x + 0.045, y + 0.065, z)], [0.013, 0.02, 0.016, 0.021, 0.012], "teak", 10)
    spin([(0.022, 0), (0.026, 0.012), (0.018, 0.022)], x, y + 0.225, z, "gold", 14)
    box(0.1, 0.05, 0.08, x, y, z, "teak-dark", 0.006)
    pipe([(x - 0.03, y + 0.04, z - 0.02), (x - 0.03, y + 0.2, z - 0.02)], 0.005, "brass", 6)


def pot(x, y, z, s, m="clay", kind=0):
    shapes = ([(0.05, 0), (0.1, 0.05), (0.13, 0.13), (0.1, 0.21), (0.05, 0.25), (0.045, 0.29), (0.07, 0.32), (0.055, 0.32), (0.035, 0.29)],
              [(0.06, 0), (0.05, 0.02), (0.12, 0.09), (0.16, 0.12), (0.155, 0.125), (0.1, 0.085), (0, 0.07)],
              [(0.055, 0), (0.09, 0.07), (0.085, 0.16), (0.04, 0.23), (0.03, 0.31), (0.05, 0.35), (0.035, 0.35), (0.02, 0.31)])
    spin([(r * s, h * s) for r, h in shapes[kind]], x, y, z, m, 26)


def head(x, y, z, m, crown):
    def make():
        blob(x, y + 0.13, z, 0.062, 0.082, 0.066, m)
        blob(x, y + 0.12, z + 0.066, 0.011, 0.02, 0.014, m)
        blob(x, y + 0.088, z + 0.056, 0.02, 0.008, 0.012, m)
        for s in (-1, 1):
            blob(x + s * 0.025, y + 0.14, z + 0.056, 0.014, 0.006, 0.01, m)
            blob(x + s * 0.064, y + 0.12, z, 0.01, 0.026, 0.014, m)
        taper([(x, y, z), (x, y + 0.07, z)], [0.045, 0.036], m)
        spin(crown, x, y + 0.18, z, m, 16)
    sculpt(make, 0.0045, 0.3, 1)


def mask(x, y, z, paint, nose, fierce, crown="gold"):
    """A carved face for the wall, about 0.3 m high."""
    start = len(parts)
    n, rows, verts, faces = 18, 14, [], []
    for j in range(rows + 1):
        v = -1 + 2 * j / rows
        for i in range(n + 1):
            u = -1 + 2 * i / n
            wide = 0.098 * math.sqrt(max(0, 1 - (abs(v) ** 2.3))) * (1 - 0.16 * max(0, -v))
            deep = 0.062 * math.sqrt(max(0, 1 - u * u * 0.98)) * math.sqrt(max(0.02, 1 - abs(v) ** 3))
            deep += 0.012 * math.exp(-((abs(u) - 0.42) ** 2) / 0.03 - ((v + 0.12) ** 2) / 0.05)
            deep -= 0.012 * math.exp(-((abs(u) - 0.4) ** 2) / 0.02 - ((v - 0.2) ** 2) / 0.012)
            verts.append((x + u * wide, -(z + deep), y + v * 0.135))
    for j in range(rows):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + 1, a + n + 2, a + n + 1))
    parts.append(new_object("mask", verts, faces, paint, angle=70))
    for s in (-1, 1):
        # Eyes, brows and the rim of the headdress.
        blob(x + s * 0.04, y + 0.026, z + 0.05, 0.02 if not fierce else 0.024, 0.008 if not fierce else 0.02, 0.012, "white")
        blob(x + s * 0.04, y + 0.024, z + 0.061, 0.008, 0.007 if not fierce else 0.01, 0.006, "black")
        lift = 0.012 if fierce else -0.002
        pipe([(x + s * 0.014, y + 0.045, z + 0.063), (x + s * 0.04, y + 0.056 + lift, z + 0.058), (x + s * 0.07, y + 0.046 + lift, z + 0.042)], 0.0042, "black", 6)
        blob(x + s * 0.1, y, z + 0.008, 0.012, 0.042, 0.014, crown)
    taper([(x, y + 0.035, z + 0.062), (x, y - 0.012, z + 0.07 + nose * 0.6), (x, y - 0.018, z + 0.072 + nose)], [0.007, 0.012, 0.009 if nose < 0.05 else 0.014], paint, 10)
    blob(x, y - 0.058, z + 0.058, 0.026 if not fierce else 0.038, 0.009 if not fierce else 0.015, 0.012, "face-red" if paint != "face-red" else "black")
    if fierce:
        for k in range(5):
            box(0.009, 0.012, 0.006, x - 0.024 + k * 0.012, y - 0.064, z + 0.068, "white", 0.001, segments=1)
        pipe([(x - 0.05, y - 0.032, z + 0.058), (x - 0.02, y - 0.036, z + 0.071), (x + 0.02, y - 0.036, z + 0.071), (x + 0.05, y - 0.032, z + 0.058)], 0.006, "black", 6)
    for k in range(9):
        a = math.pi * (0.12 + 0.76 * k / 8)
        blob(x + 0.1 * math.cos(a), y + 0.055 + 0.092 * math.sin(a), z + 0.03, 0.017, 0.022, 0.014, crown)
        if k % 2 == 0:
            blob(x + 0.1 * math.cos(a), y + 0.057 + 0.092 * math.sin(a), z + 0.045, 0.007, 0.007, 0.005, "cloth-red")
    blob(x, y + 0.165, z + 0.028, 0.026, 0.036, 0.014, crown)
    # Life size is small on a wall this high, so everything here is half as big again.
    for o in parts[start:]:
        for vertex in o.data.vertices:
            vx, vy, vz = o.matrix_world @ vertex.co
            vertex.co = o.matrix_world.inverted() @ type(vertex.co)((x + (vx - x) * 1.6, -z + (vy + z) * 1.6, y + (vz - y) * 1.6))


def puppet(x, y, z, robe, face, crown, s=1.0, rod=True):
    """A rod puppet: carved head, jacket and skirt."""
    if rod:
        pipe([(x, y, z), (x, y + 0.3 * s, z)], 0.008 * s, "teak", 6)
    spin([(0.09 * s, 0), (0.075 * s, 0.1 * s), (0.05 * s, 0.24 * s), (0.065 * s, 0.33 * s), (0.055 * s, 0.38 * s), (0.02 * s, 0.4 * s)], x, y + 0.1 * s, z, robe, 18)
    spin([(0.094 * s, 0), (0.09 * s, 0.03 * s)], x, y + 0.1 * s, z, "gold", 18)
    blob(x, y + 0.56 * s, z, 0.036 * s, 0.05 * s, 0.038 * s, face)
    blob(x, y + 0.555 * s, z + 0.038 * s, 0.006 * s, 0.01 * s, 0.01 * s, face)
    pipe([(x, y + 0.48 * s, z), (x, y + 0.53 * s, z)], 0.014 * s, face, 8)
    for side in (-1, 1):
        blob(x + side * 0.014 * s, y + 0.568 * s, z + 0.034 * s, 0.006 * s, 0.003 * s, 0.004 * s, "black")
        taper([(x + side * 0.055 * s, y + 0.45 * s, z), (x + side * 0.11 * s, y + 0.34 * s, z + 0.02 * s), (x + side * 0.09 * s, y + 0.25 * s, z + 0.07 * s)], [0.02 * s, 0.016 * s, 0.01 * s], robe, 8)
        if rod:
            pipe([(x + side * 0.09 * s, y + 0.25 * s, z + 0.07 * s), (x + side * 0.05 * s, y + 0.03 * s, z + 0.05 * s)], 0.003, "teak", 5)
    if crown == "tall":
        spin([(0.042 * s, 0), (0.046 * s, 0.015 * s), (0.034 * s, 0.03 * s), (0.036 * s, 0.045 * s), (0.02 * s, 0.075 * s), (0.004 * s, 0.11 * s)], x, y + 0.585 * s, z, "gold", 14)
    else:
        blob(x, y + 0.595 * s, z - 0.004, 0.042 * s, 0.03 * s, 0.042 * s, crown)


# ======== Floor 1: tickets and the way up ========
def floor1():
    room(0, -7, 7, -10, False, True, "gallery", "terrazzo")
    slab(-7, TOP - 0.05, -0.1, 7, 4.62, 0.0, "gallery-dark")
    # Ticket desk.
    box(3.6, 1.02, 0.75, -4.4, UP, -7.4, "teak", 0.02)
    box(3.8, 0.06, 0.95, -4.4, UP + 1.02, -7.38, "stone", 0.012)
    for k in range(17):
        box(0.05, 0.85, 0.03, -6.0 + k * 0.2, UP + 0.08, -7.01, "teak-dark", 0.005, segments=1)
    solid(-6.3, -7.85, -2.5, -6.9)
    box(0.42, 0.28, 0.03, -5.2, UP + 1.16, -7.4, "black", 0.01, 0.2)
    box(0.18, 0.08, 0.12, -5.2, UP + 1.08, -7.4, "black", 0.01, 0.2)
    box(0.22, 0.12, 0.16, -3.3, UP + 1.08, -7.35, "white", 0.01)
    for k in range(3):
        box(0.1, 0.16, 0.012, -4.4 + k * 0.13, UP + 1.08, -7.2, ("cloth-red", "yellow", "stall")[k], 0.002, 0, 0.3)
    # A lamp of brass petals over the hall.
    for k in range(10):
        a = k * math.tau / 10
        pipe([(0.6 + 0.1 * math.cos(a), 3.5, -4.6 + 0.1 * math.sin(a)), (0.6 + 0.55 * math.cos(a), 3.2, -4.6 + 0.55 * math.sin(a)), (0.6 + 0.68 * math.cos(a), 3.32, -4.6 + 0.68 * math.sin(a))], 0.014, "brass", 6)
        blob(0.6 + 0.68 * math.cos(a), 3.38, -4.6 + 0.68 * math.sin(a), 0.055, 0.075, 0.055, "bulb")
    pipe([(0.6, 3.3, -4.6), (0.6, TOP, -4.6)], 0.02, "brass", 8)
    blob(0.6, 3.32, -4.6, 0.13, 0.13, 0.13, "brass")
    # Benches, plants, and the board with the floors.
    for x in (0.2, 2.6):
        box(1.7, 0.09, 0.5, x, UP + 0.38, -9.2, "teak", 0.015)
        for u in (-0.7, 0.7):
            box(0.08, 0.38, 0.44, x + u, UP, -9.2, "iron", 0.006)
        solid(x - 0.85, -9.45, x + 0.85, -8.95)
    for x, z in ((-6.4, -0.75), (6.35, -0.75), (6.35, -9.3), (-0.3, -0.7)):
        plant(x, UP, z, 1.1, 16, 0.45, "white", 0.17)
        solid(x - 0.2, z - 0.2, x + 0.2, z + 0.2)
    box(2.5, 1.7, 0.06, 1.4, UP + 1.0, -9.86, "teak-dark", 0.01)
    # A guardian at the foot of the stairs.
    plinth(5.6, -6.6, 1.0, 0.9, 0.35)
    ganesha(5.6, UP + 0.35, -6.6, 0.62)
    stairs(0, 1, 0.0, 1)


# ======== Floor 2: history ========
def floor2():
    o = FLOOR
    room(o, -11, 7, -14, True, True, "gallery", "teak-floor")
    # The great Ganesha in the middle.
    plinth(o - 2, -7, 2.2, 1.9, 0.5)
    ganesha(o - 2, UP + 0.5, -7, 1.15)
    rope(o - 3.6, o - 0.4, -5.2)
    for x, arms, beard in ((o - 5.6, 1, True), (o + 1.6, 4, False)):
        plinth(x, -12.7, 1.2, 0.95, 0.45)
        standing(x, UP + 0.45, -12.75, arms, beard)
    # An inscription stone between them.
    plinth(o - 2, -12.8, 1.3, 0.8, 0.4)
    def stone():
        box(0.95, 1.25, 0.24, o - 2, UP + 0.4, -12.8, "carving", 0.05)
        blob(o - 2, UP + 1.62, -12.8, 0.475, 0.33, 0.12, "carving")
    sculpt(stone, 0.02, 0.4, 3)
    for i in range(11):
        k = 0
        while k < 17:
            wide = random.choice((0.02, 0.03, 0.04))
            if random.random() < 0.9:
                box(wide, 0.045 * random.uniform(0.6, 1), 0.012, o - 2.37 + k * 0.0455 + random.uniform(0, 0.008), UP + 0.55 + i * 0.092, -12.672, "gallery-dark", 0.003, 0, 0, 1)
            k += 1
    # The temple stands free, seen from all sides.
    plinth(o - 7.6, -8.0, 1.5, 1.5, 0.55)
    candi(o - 7.6, UP + 0.55, -8.0)
    # Bronze.
    y = case(o + 4.6, -8.2, 1.8, 0.8)
    for k, x in enumerate((-0.62, -0.3)):
        spin([(0.07, 0), (0.075, 0.02), (0.055, 0.1), (0.035, 0.14), (0.012, 0.16), (0.014, 0.22), (0.03, 0.25), (0, 0.29)], o + 4.6 + x, y, -8.2 + 0.1 * k, "bronze", 22)
    pot(o + 4.6 + 0.05, y, -8.15, 0.9, "bronze", 1)
    pot(o + 4.6 + 0.4, y, -8.25, 0.85, "bronze", 2)
    head(o + 4.6 + 0.7, y + 0.02, -8.1, "bronze", [(0.05, 0), (0.055, 0.02), (0.03, 0.05), (0.012, 0.1), (0, 0.11)])
    # Terracotta.
    y = case(o - 9.9, -11.6, 0.8, 1.9)
    for k, (dz, s, kind) in enumerate(((-0.7, 1.1, 0), (-0.3, 0.9, 2), (0.05, 1.0, 1))):
        pot(o - 9.9 + 0.05 * (k % 2), y, -11.6 + dz, s, "clay", kind)
    for k, dz in enumerate((0.4, 0.62, 0.82)):
        head(o - 9.9, y, -11.6 + dz, "clay", ([(0.05, 0), (0.06, 0.02), (0.02, 0.06), (0, 0.07)], [(0.045, 0), (0.03, 0.04), (0.035, 0.06), (0, 0.09)], [(0.055, 0), (0.05, 0.03), (0, 0.04)])[k])
    # Keris, along the front wall.
    y = case(o - 2.4, -0.62, 3.0, 0.6, 0.85, 1.0, "gallery-dark")
    for k, waves in enumerate((0, 3, 5, 7, 9, 11, 13)):
        keris(o - 2.4 - 1.26 + k * 0.42, y, -0.62, waves)
    # Beads.
    y = case(o + 3.4, -0.62, 1.8, 0.6, 0.85, 1.0, "gallery-dark")
    for k in range(4):
        x = o + 3.4 - 0.63 + k * 0.42
        spin([(0.06, 0), (0.045, 0.02), (0.05, 0.3), (0.12, 0.38), (0.05, 0.46), (0.045, 0.52), (0, 0.53)], x, y, -0.66, "velvet", 20)
        for strand in range(3):
            r, drop, count = 0.07 + strand * 0.018, 0.09 + strand * 0.05, 26
            for i in range(count):
                a = i * math.tau / count
                front = max(0, math.sin(a))
                blob(x + r * math.cos(a), y + 0.43 - drop * front ** 1.2, -0.66 + r * 0.95 * math.sin(a) + 0.02 * front, 0.0085, 0.0085, 0.0085, ("cloth-red", "yellow", "stall", "cloth-green", "white")[(i + strand * 2 + k) % 5 if k % 2 else (i // 4 + k) % 5])
    # Coins under flat glass.
    plinth(o - 7.2, -3.0, 1.7, 0.9, 0.8)
    box(1.6, 0.02, 0.8, o - 7.2, UP + 0.8, -3.0, "velvet", 0.004)
    for i in range(9):
        for j in range(4):
            x, z, r = o - 7.2 - 0.66 + i * 0.165, -3.0 - 0.27 + j * 0.18, 0.045 + 0.012 * ((i + j) % 3)
            spin([(r, 0), (r, 0.008), (r - 0.007, 0.011), (r - 0.012, 0.008), (0, 0.008)], x, UP + 0.82, z, "bronze" if (i * j) % 3 else "gold", 20)
            box(0.022, 0.003, 0.022, x, UP + 0.827, z, "black", 0.0005, 0, 0, 1)
    slab(o - 8.02, UP + 0.9, -3.42, o - 6.38, UP + 0.906, -2.58, "pane")
    for dx in (-0.81, 0.81):
        box(0.02, 0.1, 0.86, o - 7.2 + dx, UP + 0.8, -3.0, "brass", 0.002)
    # Standards with gilded points.
    for k in range(5):
        x = o + 3.6 + k * 0.62
        spin([(0.16, 0), (0.16, 0.05), (0.05, 0.09)], x, UP, -13.4, "iron", 14)
        pipe([(x, UP, -13.4), (x, 3.1, -13.4)], 0.02, "teak", 8)
        spin([(0.03, 0), (0.055, 0.05), (0.03, 0.1), (0.045, 0.16), (0.01, 0.3), (0, 0.34)], x, 3.1, -13.4, "gold", 12)
        cloth = ("cloth-red", "cloth-gold", "cloth-green", "cloth-red", "cloth-blue")[k]
        rows, verts, faces = 12, [], []
        for j in range(rows + 1):
            for i in range(7):
                u, v = i / 6, j / rows
                tail = 1.35 + 0.25 * (1 - abs(u * 2 - 1))
                verts.append((x + 0.02 + (u - 0.5) * 0.46, 13.36 - 0.03 * math.sin(u * 9 + v * 3) - 0.02, 3.0 - v * tail))
        for j in range(rows):
            for i in range(6):
                a = j * 7 + i
                faces.append((a, a + 7, a + 8, a + 1))
        parts.append(new_object("cloth", verts, faces, cloth, angle=80))
        blob(x, 2.35, -13.33, 0.13, 0.13, 0.012, "gold")
        blob(x, 2.35, -13.32, 0.08, 0.08, 0.012, cloth)
    solid(o + 3.3, -13.7, o + 6.4, -13.1)
    rope(o + 3.4, o + 6.3, -12.5)
    box(1.8, 0.42, 0.6, o + 1.2, UP, -4.6, "teak", 0.03)
    solid(o + 0.3, -4.9, o + 2.1, -4.3)
    stairs(1, 1, -LEVEL, 0)
    stairs(1, -1, 0.0, 1)


# ======== Floor 3: stage and masks ========
def floor3():
    o = 2 * FLOOR
    room(o, -11, 10, -14, True, False, "gallery-dark", "teak-floor")
    # Twenty-one faces on a red wall.
    box(7.4, 2.35, 0.08, o - 6.2, 0.95, -13.85, "velvet", 0.01)
    box(7.6, 0.06, 0.12, o - 6.2, 0.9, -13.84, "gold", 0.01)
    box(7.6, 0.06, 0.12, o - 6.2, 3.3, -13.84, "gold", 0.01)
    kinds = [("face-green", 0.012, False), ("face-white", 0.01, False), ("face-yellow", 0.01, False), ("face-red", 0.02, True), ("face-red", 0.14, True), ("face-white", 0.012, False), ("face-brown", 0.025, True)]
    for j in range(3):
        for i in range(7):
            paint, nose, fierce = kinds[(i + j * 3) % 7]
            mask(o - 9.2 + i * 1.0, 1.38 + j * 0.72, -13.8, paint, nose, fierce)
    rope(o - 9.6, o - 2.8, -12.7)
    # The shadow screen. The picture on it is painted in src/game/Museum.tsx.
    sx = o + 4.2
    for x in (sx - 3.0, sx + 3.0):
        box(0.16, 2.9, 0.16, x, UP, -12.6, "lacquer", 0.02)
        spin([(0.1, 0), (0.14, 0.08), (0.05, 0.2), (0, 0.3)], x, UP + 2.9, -12.6, "gold", 14)
    box(6.2, 0.18, 0.12, sx, 2.72, -12.6, "lacquer", 0.02)
    box(6.2, 0.5, 0.2, sx, UP + 0.2, -12.6, "lacquer", 0.02)
    for k in range(15):
        blob(sx - 2.8 + k * 0.4, UP + 0.45, -12.48, 0.13, 0.13, 0.02, "gold")
    # A banana stem holds the puppets, and one lamp hangs over it.
    roll([(sx - 2.9, 0.11), (sx + 2.9, 0.1)], 0.92, -12.35, "leafy")
    solid(sx - 3.1, -12.85, sx + 3.1, -12.2)
    rope(sx - 2.9, sx + 2.9, -11.1)
    # Rod puppets and glove puppets.
    y = case(o - 9.8, -8.0, 0.9, 3.0, 0.8, 1.15)
    for k, (robe, face, crown) in enumerate((("cloth-green", "skin", "tall"), ("cloth-blue", "face-white", "black"), ("cloth-red", "skin", "tall"), ("cloth-gold", "face-white", "tall"), ("cloth-blue", "face-red", "black"))):
        puppet(o - 9.8, y, -9.2 + k * 0.6, robe, face, crown, 1.45)
    px, pz = o + 8.6, -6.2
    plinth(px, pz, 1.2, 2.6, 0.85)
    for dz in (-1.2, 1.2):
        box(0.12, 1.3, 0.12, px + 0.1, UP + 0.85, pz + dz, "lacquer", 0.01)
        box(0.12, 1.3, 0.12, px - 0.45, UP + 0.85, pz + dz, "lacquer", 0.01)
    box(1.0, 0.09, 2.8, px - 0.1, UP + 2.15, pz, "lacquer", 0.02)
    box(1.15, 0.05, 2.95, px - 0.1, UP + 2.24, pz, "gold", 0.02)
    box(0.03, 0.3, 2.4, px - 0.5, UP + 1.85, pz, "gold", 0.01)
    box(0.04, 1.2, 2.4, px + 0.35, UP + 0.87, pz, "cloth-gold", 0.004)
    for k, (robe, face, crown) in enumerate((("cloth-red", "face-white", "tall"), ("cloth-blue", "face-red", "black"), ("cloth-gold", "skin", "tall"), ("cloth-green", "face-white", "black"))):
        # These face the room, so they are turned after they are made.
        start = len(parts)
        puppet(0, 0, 0, robe, face, crown, 1.1, False)
        from mathutils import Matrix
        for part in parts[start:]:
            part.data.transform(Matrix.Translation((px - 0.1, -(pz - 0.85 + k * 0.57), UP + 0.87)) @ Matrix.Rotation(-math.pi / 2, 4, "Z") @ part.matrix_basis)
            part.matrix_basis = Matrix.Identity(4)
    # Gamelan on a low stage.
    gx, gz = o - 1.4, -5.6
    box(6.4, 0.22, 3.8, gx, UP, gz, "teak-dark", 0.02)
    box(6.2, 0.02, 3.6, gx, UP + 0.22, gz, "velvet", 0.004)
    solid(gx - 3.2, gz - 1.9, gx + 3.2, gz + 1.9)
    base = UP + 0.24
    for x in (gx - 1.9, gx + 0.1, gx + 2.0):  # saron: a trough with bronze bars
        box(1.35, 0.3, 0.36, x, base, gz + 1.2, "lacquer", 0.03)
        for u in (-0.7, 0.7):
            blob(x + u, base + 0.24, gz + 1.2, 0.07, 0.17, 0.18, "gold")
        for k in range(7):
            box(0.13, 0.03, 0.3 - k * 0.012, x - 0.54 + k * 0.18, base + 0.33, gz + 1.2, "bronze", 0.012)
        pipe([(x - 0.2, base + 0.4, gz + 1.42), (x + 0.18, base + 0.42, gz + 1.5)], 0.012, "teak", 6)
        box(0.12, 0.05, 0.05, x + 0.2, base + 0.4, gz + 1.5, "teak", 0.01)
    box(2.3, 0.34, 0.8, gx - 1.7, base, gz + 0.1, "lacquer", 0.03)  # bonang: two rows of kettles
    for i in range(6):
        for j in range(2):
            spin([(0.13, 0), (0.16, 0.1), (0.15, 0.16), (0.06, 0.18), (0.045, 0.22), (0, 0.23)], gx - 2.6 + i * 0.36, base + 0.33, gz - 0.08 + j * 0.37, "bronze", 20)
    for x, r, long in ((gx + 0.6, 0.17, 0.7), (gx + 1.35, 0.13, 0.5)):  # kendang
        roll([(x - long / 2, r * 0.8), (x - long / 4, r * 1.06), (x, r * 1.15), (x + long / 4, r * 1.08), (x + long / 2, r * 0.9)], base + 0.34, gz + 0.1, "teak")
        for u in (-1, 1):
            roll(sorted([(x + u * (long / 2 - 0.01), r * 0.93), (x + u * (long / 2 + 0.006), r * 0.84)]), base + 0.34, gz + 0.1, "paper")
            box(0.06, 0.24, 0.4, x + u * long * 0.28, base, gz + 0.1, "teak-dark", 0.01)
    for x in (gx - 0.4, gx + 2.9):  # gong stand
        box(0.14, 1.75, 0.14, x, base, gz - 1.4, "lacquer", 0.02)
        box(0.24, 0.12, 0.7, x, base, gz - 1.4, "lacquer", 0.03)
        spin([(0.06, 0), (0.1, 0.06), (0.03, 0.2), (0, 0.26)], x, base + 1.8, gz - 1.4, "gold", 12)
    box(3.7, 0.14, 0.12, gx + 1.25, base + 1.68, gz - 1.4, "lacquer", 0.02)
    for x, r in ((gx + 0.35, 0.46), (gx + 1.4, 0.38), (gx + 2.3, 0.3)):
        cy = base + 1.62 - r - 0.12
        ring = [(r * 0.94, -0.12), (r, 0.0), (r * 0.95, 0.03), (r * 0.4, 0.045), (r * 0.36, 0.06), (r * 0.2, 0.08), (r * 0.16, 0.13), (0, 0.15)]
        n, sides = len(ring), 40
        verts = [(x + q * math.cos(i * math.tau / sides), -(gz - 1.4 + d), cy + q * math.sin(i * math.tau / sides)) for i in range(sides) for q, d in ring]
        faces = [(i * n + j, ((i + 1) % sides) * n + j, ((i + 1) % sides) * n + j + 1, i * n + j + 1) for i in range(sides) for j in range(n - 1)]
        parts.append(new_object("gong", verts, faces, "bronze", angle=30))
        for u in (-0.4, 0.4):
            pipe([(x + r * u, base + 1.72, gz - 1.4), (x + r * u, cy + r * 0.9, gz - 1.44)], 0.01, "cloth-red", 5)
    # Spears and shields on the front wall.
    for k in range(7):
        x = o - 7.6 + k * 0.4
        pipe([(x, UP + 0.12, -0.3), (x, 2.75, -0.3)], 0.017, "teak", 8)
        point = [(0.0, 0.34), (0.036, 0.1), (0.018, 0), (-0.018, 0), (-0.036, 0.1)] if k % 2 else [(0.0, 0.38), (0.024, 0.2), (0.05, 0.12), (0.016, 0), (-0.016, 0), (-0.05, 0.12), (-0.024, 0.2)]
        for d in (-0.004, 0.004):
            face = tuple(range(len(point)))
            parts.append(new_object("point", [(x + a, 0.3 - d, 2.78 + b) for a, b in point], [face if d < 0 else face[::-1]], "steel", smooth=False))
        spin([(0.024, 0), (0.028, 0.03), (0.02, 0.06)], x, 2.72, -0.3, "gold", 12)
    for y in (0.75, 2.0):
        box(3.0, 0.08, 0.1, o - 6.4, y, -0.28, "teak-dark", 0.01)
    solid(o - 8.0, -0.5, o - 4.8, 0)
    for k, m in enumerate(("lacquer", "bronze", "lacquer")):
        x = o - 3.6 + k * 1.1
        ring = [(0.42, -0.03), (0.42, 0.0), (0.36, 0.02), (0.12, 0.07), (0.1, 0.12), (0, 0.14)]
        n, sides = len(ring), 36
        verts = [(x - q * math.cos(i * math.tau / sides), 0.16 + d, 1.75 + q * math.sin(i * math.tau / sides)) for i in range(sides) for q, d in ring]
        faces = [(i * n + j, ((i + 1) % sides) * n + j, ((i + 1) % sides) * n + j + 1, i * n + j + 1) for i in range(sides) for j in range(n - 1)]
        parts.append(new_object("shield", verts, faces, m, angle=40))
        for i in range(16):
            a = i * math.tau / 16
            blob(x + 0.39 * math.cos(a), 1.75 + 0.39 * math.sin(a), -0.18, 0.022, 0.022, 0.015, "gold")
            if i % 2:
                blob(x + 0.24 * math.cos(a), 1.75 + 0.24 * math.sin(a), -0.21, 0.05, 0.05, 0.012, "gold")
    for x in (o + 3.4, o + 5.8):
        box(1.8, 0.42, 0.6, x, UP, -7.4, "teak", 0.03)
        solid(x - 0.9, -7.7, x + 0.9, -7.1)
    stairs(2, -1, -LEVEL, 0)


objects = []
PIECES = {"yard": yard, "floor1": floor1, "floor2": floor2, "floor3": floor3}
for name in [a for a in sys.argv if a in PIECES] or list(PIECES):
    for part in plan.values():
        part.clear()
    PIECES[name]()
    objects.append(join(name, list(parts)))
    parts.clear()
    if "preview" not in sys.argv:
        export(objects[-1:], os.path.abspath(f"assets/build/museum/{name}.glb"))
        with open(f"assets/build/museum/{name}.json", "w") as f:
            json.dump(plan, f)
        print("plan", name, {key: len(value) for key, value in plan.items()})

if "preview" in sys.argv:
    views = {
        "front": ((13, 1.8, 24), (-1, 6.5, 0)), "door": ((-3, 1.8, 14), (-3, 3, 0)), "hall": ((-2.8, 1.75, -0.6), (1.5, 1.6, -9)),
        "stone": ((FLOOR + 6, 1.8, -2.2), (FLOOR - 4, 1.2, -9)), "stone2": ((FLOOR - 10, 1.8, -5), (FLOOR + 2, 1.2, -9)),
        "stage": ((2 * FLOOR + 8.6, 1.8, -1.2), (2 * FLOOR - 4, 1.2, -9)), "masks": ((2 * FLOOR - 6.2, 1.75, -10.4), (2 * FLOOR - 6.2, 1.8, -13.8)),
        "stairs": ((7.8, 1.75, -4), (8.0, 2.6, -9)),
    }
    for f, (xs, z0) in enumerate((((-4, 3), -6), ((-8, -2, 4), -7), ((-7, 0, 7), -7))):
        for x in xs:
            for z in ((z0 / 2, z0 * 1.5) if f else (z0,)):
                lamp = bpy.data.objects.new("l", bpy.data.lights.new("l", "POINT"))
                lamp.data.energy, lamp.data.shadow_soft_size, lamp.data.color = 90, 0.3, (1, 0.85, 0.66)
                lamp.location = (f * FLOOR + x, -z, 3.2)
                scene.collection.objects.link(lamp)
    flip = lambda p: (p[0], -p[2], p[1])  # noqa: E731
    for name in [a for a in sys.argv if a in views] or list(views):
        preview(f"assets/build/museum/{name}.png", flip(views[name][0]), flip(views[name][1]), 20, (960, 600))
