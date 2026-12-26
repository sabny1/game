"""Bushes and hedges: twigs from twigs.py laid over the shape of each bush.

    blender -b --factory-startup -P scripts/blender/foliage.py [-- preview]

After the owner's photographs of Jalan Kahuripan: clipped red-tipped bushes on short stems,
and tall pale ones for the tubs. A model called x-low is what x looks like further away.
"""
import math
import os
import random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from leafwork import Cards, WHAT, daylight, export, leaf_look, round_soft  # noqa: E402


def ball(c, r, middle, radii, count, size, tiles, layers=((0.62, 0.5), (0.86, 1.0)), floor=None):
    """Twigs over a lumpy ball: a dark layer inside, a fresh one outside."""
    soft = round_soft(middle, radii[0] / radii[2])
    for layer, (depth, shade) in enumerate(layers):
        n = int(count * (0.34 if layer == 0 and len(layers) > 1 else 0.66))
        for k in range(n):
            a, u = k * 2.39996 + layer, 1 - 2 * (k + 0.5) / n
            s = math.sqrt(1 - u * u)
            way = Vector((math.cos(a) * s, math.sin(a) * s, u))
            lump = 1 + 0.06 * math.sin(a * 3 + u * 4) + 0.05 * math.sin(a * 5 - u * 7)
            p = Vector(middle) + Vector((way.x * radii[0], way.y * radii[1], way.z * radii[2])) * depth * lump
            if floor is not None and p.z < floor:
                p.z = floor + r.uniform(0, 0.06)
            # Twigs grow outward and up, lying half over the ones below.
            grow = Vector((0, 0, 1)) - way * way.z
            grow = grow.normalized() if grow.length > 0.2 else Vector((math.cos(a * 7), math.sin(a * 7), 0))
            grow = Matrix.Rotation(r.uniform(-0.9, 0.9), 3, way) @ grow
            up = grow * 0.85 + way * r.uniform(0.15, 0.75)
            tone = shade * r.uniform(0.86, 1.08) * (0.74 + 0.26 * min(1, (u + 1) * 0.9))
            if way.z < -0.72 and floor is None:
                continue
            c.card(p, up, way, size * r.uniform(0.85, 1.2), tiles(r, way), min(1.1, tone), soft)


def bush(count, size):
    r, c = random.Random(15), Cards()
    ball(c, r, (0, 0, 0.95), (0.55, 0.55, 0.53), count, size, lambda r, n: "young" if r.random() < 0.3 + 0.55 * max(0, n.z + 0.25) else "green")
    stems(c, r, 0.6)
    return c


def stems(c, r, top):
    """Bare stems, drawn with the foot of the twig on the sheet."""
    for k in range(4):
        a = k * 1.7
        foot, head = Vector((math.cos(a) * 0.05, math.sin(a) * 0.05, -0.02)), Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, top))
        way = head - foot
        out = Vector((math.cos(a * 2.3), math.sin(a * 2.3), 0))
        side = way.normalized().cross(out).normalized() * 0.018
        for turn in (side, out * 0.018):
            base = len(c.verts)
            for p, v in ((foot, 0.522), (head, 0.527)):
                for s, u in ((-1, 0.2485), (1, 0.2535)):
                    c.verts.append(p + turn * s)
                    c.uvs.append((u, v))
                    c.normals.append(out)
                    c.colours.append((0.9, 0, 0, 1))
            c.faces.append((base, base + 1, base + 3, base + 2))


def shrub(count, size):
    r, c = random.Random(5), Cards()
    ball(c, r, (0, 0, 0.46), (0.6, 0.6, 0.5), count, size, lambda r, n: "green", floor=0.1)
    return c


def croton(count, size):
    r, c = random.Random(16), Cards()
    for k in range(count):
        a = k * 2.39996
        ring = k / max(1, count - 1)
        lean = 0.02 + 0.5 * ring ** 1.4
        out = Vector((math.cos(a), math.sin(a), 0))
        c.card(out * 0.05 * ring + Vector((0, 0, -0.03)), Vector((0, 0, 1)) + out * lean, out * 1.0 - Vector((0, 0, 0.3)), size * (1.06 - 0.22 * ring), "striped", r.uniform(0.86, 1.05), round_soft((0, 0, 0.3)), 0.1, True)
    return c


def tuft(count, size):
    """A bedding plant: a low mound, full in the middle."""
    r, c = random.Random(2), Cards()
    for k in range(count):
        a = k * 2.39996
        ring = math.sqrt((k + 0.3) / count)
        out = Vector((math.cos(a), math.sin(a), 0))
        c.card(out * 0.13 * ring - Vector((0, 0, 0.03)), Vector((0, 0, 1)) + out * (1.05 * ring ** 1.5), out * 0.7 + Vector((0, 0, 0.5)), size * r.uniform(0.9, 1.1) * (1.08 - 0.2 * ring), "bedding", r.uniform(0.85, 1.05), round_soft((0, 0, -0.05)), 0.1, True, 1.0)
    return c


def hedge(count, size):
    """A clipped metre of hedge along X, 0.47 m high."""
    r, c = random.Random(7), Cards()
    def soft(p):
        return Vector((0, p.y * 3.2, max(0, p.z - 0.2) * 3.6 + 0.12)).normalized()
    for k in range(count):
        inner = k % 4 == 0
        t = (k * 0.618) % 1
        x = -0.5 + (k + 0.5) / count
        if t < 0.36:
            y, z, n = r.uniform(-0.17, 0.17), 0.33 if inner else 0.4, Vector((0, 0, 1))
        else:
            s = 1 if k % 2 else -1
            y, z, n = s * (0.13 if inner else 0.2), 0.07 + 0.3 * ((k * 0.377) % 1), Vector((0, s, 0.15))
        up = Matrix.Rotation(r.uniform(-1.2, 1.2), 3, n) @ (Vector((0, 0, 1)) if abs(n.z) < 0.5 else Vector((1, 0, 0)))
        c.card((x, y, z), up + n * r.uniform(0.1, 0.35), n, size * r.uniform(0.85, 1.15), "green", (0.5 if inner else 1.0) * r.uniform(0.85, 1.05) * (0.66 + 0.34 * min(1, z / 0.35)), soft, 0.08)
    # Too dense to see through: darkness inside, on a speck of leaf from the sheet.
    for corners, n in (((-1, -1), (1, -1)), (0, -1, 0)), (((1, 1), (-1, 1)), (0, 1, 0)), (((1, -1), (1, 1)), (1, 0, 0)), (((-1, 1), (-1, -1)), (-1, 0, 0)):
        base = len(c.verts)
        for (x, y), z in ((corners[0], 0), (corners[1], 0), (corners[1], 0.33), (corners[0], 0.33)):
            c.verts.append(Vector((x * 0.5, y * 0.12, z)))
            c.uvs.append((0.2510, 0.524 + z * 0.001))
            c.normals.append(Vector(n))
            c.colours.append((0.22, 0.6, 0, 1))
        c.faces.append((base, base + 1, base + 2, base + 3))
    return c


BUSHES = {
    "bush": lambda: bush(210, 0.36), "bush-low": lambda: bush(70, 0.52), "shrub": lambda: shrub(170, 0.38), "shrub-low": lambda: shrub(56, 0.56),
    "croton": lambda: croton(16, 0.92), "croton-low": lambda: croton(7, 0.95), "tuft": lambda: tuft(15, 0.42), "tuft-low": lambda: tuft(6, 0.48), "hedge": lambda: hedge(150, 0.27), "hedge-low": lambda: hedge(44, 0.42),
}

look = leaf_look("leaves")
built = [make().object(name, look) for name, make in BUSHES.items()]
print("TRIANGLES", {o.name: len(o.data.polygons) for o in built})
export("foliage")
if "preview" in WHAT:
    for k, o in enumerate(built):
        o.location = (-5.0 + k * 1.12 + 0.65, 0, 0)
    daylight("preview", (0.6, -15.5, 2.1), 84.5, 50, (1900, 420))
