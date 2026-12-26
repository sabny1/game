"""Twigs modelled leaf by leaf and drawn once, for the cards of foliage.py and trees.py.

    blender -b --factory-startup -P scripts/blender/twigs.py -- leaves|boughs
    node scripts/build-foliage.mjs

"leaves" is for bushes near the eye: a green twig, one with young red leaves, striped leaves
and bedding. "boughs" is for trees: rain tree, street tree, yellow blossom and a palm frond.
"""
import math
import os
import random
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
from leafwork import OUT, WHAT, material, scene  # noqa: E402


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def vary(r, colour, much=0.1):
    """Lighter or darker, and a little yellower or greener."""
    light, warm = r.uniform(1 - much, 1 + much), r.uniform(-0.12, 0.2)
    return colour[0] * light * (1 + warm), colour[1] * light, colour[2] * light * (1 - warm * 0.5)


class Mesh:
    def __init__(self):
        self.verts, self.faces, self.colours = [], [], []

    def leaf(self, at, along, face, long, wide, colour, rim=None, rib=None, curl=0.25, blunt=0.62, rows=15, cols=9):
        """One leaf: a pointed blade that bends down, folded along a pale rib, with side veins."""
        along = Vector(along).normalized()
        side = along.cross(Vector(face)).normalized()
        up = side.cross(along)
        base = len(self.verts)
        for i in range(rows):
            t = i / (rows - 1)
            half = wide * 0.5 * max(0.0, math.sin(math.pi * t ** blunt)) ** 0.85 * (1 - 0.25 * t)
            bow = -curl * long * t * t
            for j in range(cols):
                s = j / (cols - 1) * 2 - 1
                fold = abs(s) * half * 0.32 - 0.05 * wide * math.sin(t * 40 + abs(s) * 5) * abs(s) * 0.5
                p = Vector(at) + along * (long * t) + side * (s * half) + up * (bow + fold)
                self.verts.append(p)
                c = mix(colour, tuple(x * 0.72 for x in colour), abs(s) ** 2)
                if rim:
                    c = mix(c, rim, max(0, min(1, (abs(s) - 0.35) * 3)))
                vein = max(0, math.sin((t * 13 - abs(s) * 2.2) * math.pi)) ** 6
                c = mix(c, tuple(min(1, x * 1.5 + 0.02) for x in c), 0.3 * vein)
                if j == cols // 2:
                    c = mix(c, rib or tuple(min(1, x * 1.9 + 0.05) for x in colour), 0.75)
                self.colours.append(c)
        for i in range(rows - 1):
            for j in range(cols - 1):
                a = base + i * cols + j
                self.faces.append((a, a + 1, a + cols + 1, a + cols))

    def stem(self, points, thick, colour):
        base = len(self.verts)
        for k, p in enumerate(points):
            q = points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]
            side = q.cross(Vector((0, 0, 1))).normalized()
            up = side.cross(q.normalized())
            r = thick * (1 - 0.65 * k / len(points))
            for j in range(6):
                a = j * math.pi / 3
                self.verts.append(p + side * math.cos(a) * r + up * math.sin(a) * r)
                self.colours.append(colour)
        for k in range(len(points) - 1):
            for j in range(6):
                a, b = base + k * 6 + j, base + k * 6 + (j + 1) % 6
                self.faces.append((a, b, b + 6, a + 6))

    def object(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(self.colours):
            layer.data[i].color = (*c, 1)
        mesh.shade_smooth()
        mesh.materials.append(material)
        o = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(o)
        return o


def path(a, way, long, bend, n=9):
    """A gently curved twig."""
    out, p, d = [], Vector(a), Vector(way).normalized()
    for _ in range(n):
        out.append(p.copy())
        p = p + d * (long / (n - 1))
        d = (d + Vector((bend / n, 0, 0))).normalized()
    return out


def shoot(m, r, points, long, wide, greens, young=None, pairs=6, start=0.12):
    """Leaves in pairs along a twig, smaller and fresher towards the tip."""
    n = len(points) - 1
    for k in range(pairs + 1):
        t = start + (1 - start) * k / pairs
        i = min(n - 1, int(t * n))
        p = points[i].lerp(points[i + 1], t * n - i)
        d = (points[i + 1] - points[i]).normalized()
        size = (1 - 0.45 * max(0, t - 0.35) / 0.65) * r.uniform(0.85, 1.12)
        base = r.choice(greens)
        base = vary(r, base, 0.2)
        if young and t > 0.55:
            tone = r.choice(young)
            base = mix(base, tone, min(1, (t - 0.45) * 2.4) * r.uniform(0.7, 1))
        for s in ((-1, 1) if k < pairs else (-0.35, 0.35, 0.0)):
            a = s * r.uniform(0.75, 1.15)
            way = Matrix.Rotation(a, 3, "Z") @ d + Vector((0, 0, r.uniform(-0.25, 0.45)))
            face = Vector((r.uniform(-0.55, 0.55), r.uniform(-0.35, 0.65), 1))
            m.leaf(p + Vector((0, 0, r.uniform(-0.01, 0.03))), way, face, long * size, wide * size, vary(r, base), curl=r.uniform(0.05, 0.4))


def twig(r, cx, cy, long, wide, greens, young=None, crowd=9):
    """A branched twig that fills a square of one by one around (cx, cy)."""
    m = Mesh()
    bark = (0.09, 0.06, 0.03)
    main = path((cx, cy - 0.47, 0), (0.05, 1, 0), 0.74, r.uniform(-0.3, 0.3))
    m.stem(main, 0.011, bark)
    shoot(m, r, main, long, wide, greens, young, 8, 0.05)
    for k in range(crowd):
        t = 0.04 + 0.78 * k / crowd
        i = int(t * 8)
        s = -1 if k % 2 else 1
        a = s * r.uniform(0.6, 1.15) * (1.15 - 0.4 * t)
        side = path(main[i] + Vector((0, 0, r.uniform(-0.05, 0.05))), (math.sin(a), math.cos(a), r.uniform(-0.1, 0.25)), r.uniform(0.34, 0.44) * (1.08 - 0.5 * abs(t - 0.3)), -s * 0.5)
        m.stem(side, 0.006, bark)
        shoot(m, r, side, long * 0.95, wide * 0.95, greens, young, 6)
    return m


def striped(r, cx, cy):
    """Long leaves with yellow edges, in whorls up a few stems: the pale bush in the tubs."""
    m = Mesh()
    for k, (x, lean, tall) in enumerate(((0, 0.04, 0.62), (-0.03, -0.42, 0.5), (0.03, 0.45, 0.48), (-0.02, -0.18, 0.42), (0.02, 0.2, 0.36))):
        stem = path((cx + x, cy - 0.48, -0.03 * k), (lean, 1, 0), tall, -lean * 0.5)
        m.stem(stem, 0.012, (0.13, 0.1, 0.05))
        whorls = 9
        for w in range(whorls):
            t = 0.22 + 0.78 * w / (whorls - 1)
            i = min(7, int(t * 8))
            p = stem[i].lerp(stem[i + 1], t * 8 - i)
            for j in range(5):
                a = (j - 2) * 0.55 * (1.25 - 0.55 * t) + r.uniform(-0.2, 0.2) + lean * 0.5
                z = r.uniform(-0.45, 0.6)
                size = r.uniform(0.8, 1.1) * (1.05 - 0.3 * t)
                green = mix((0.075, 0.13, 0.03), (0.16, 0.23, 0.05), r.random())
                m.leaf(p, (math.sin(a), math.cos(a), z), (r.uniform(-0.5, 0.5), r.uniform(-0.4, 0.4), 1), 0.27 * size, 0.047 * size, green, rim=mix((0.52, 0.5, 0.17), (0.62, 0.58, 0.3), r.random()), curl=r.uniform(0.2, 0.75), blunt=0.75)
    return m


def bedding(r, cx, cy):
    """A low plant with broad pale leaves that take the colour of their bed, green below."""
    m = Mesh()
    for k in range(70):
        t = k / 70
        a = (r.random() - 0.5) * 2.7 * (1 - 0.35 * t)
        rise = Vector((cx + math.sin(a) * 0.1, cy - 0.46 + 0.38 * t, 0.12 * (0.5 - t)))
        pale = t > 0.28
        light = r.uniform(0.65, 1.15)
        tone = (0.5, 0.5, 0.5) if pale else (0.07, 0.15, 0.03)
        tone = tuple(c * light for c in tone)
        m.leaf(rise, (math.sin(a), math.cos(a) * 0.9 + 0.1, r.uniform(-0.2, 0.5)), (r.uniform(-0.5, 0.5), r.uniform(-0.2, 0.7), 1), r.uniform(0.2, 0.32), r.uniform(0.07, 0.11), tone, curl=r.uniform(0.15, 0.6))
    return m


def vein_free(m, at, along, face, long, wide, colour, curl=0.2, blunt=0.7):
    """A small leaf: from this far its veins do not show."""
    m.leaf(at, along, face, long, wide, colour, curl=curl, blunt=blunt, rows=6, cols=3)


def rain(r, cx, cy):
    """The rain tree: feathers of many small round-ended leaflets, on a forked bough."""
    m = Mesh()
    bark = (0.1, 0.075, 0.05)
    main = path((cx, cy - 0.48, 0), (0.05, 1, 0), 0.8, r.uniform(-0.3, 0.3))
    m.stem(main, 0.012, bark)
    boughs = [main]
    for k in range(9):
        i, s = min(7, 1 + k * 6 // 9), -1 if k % 2 else 1
        a = s * r.uniform(0.65, 1.2)
        boughs.append(path(main[i], (math.sin(a), math.cos(a), r.uniform(-0.2, 0.3)), r.uniform(0.3, 0.46) * (1.05 - 0.06 * i), -s * 0.6))
        m.stem(boughs[-1], 0.006, bark)
    for bough in boughs:
        for k in range(9):
            t = 0.14 + 0.86 * k / 8
            i = min(7, int(t * 8))
            p, d = bough[i].lerp(bough[i + 1], t * 8 - i), (bough[i + 1] - bough[i]).normalized()
            for s in (-1, 1):
                a = s * r.uniform(0.6, 1.25)
                feather = path(p + Vector((0, 0, r.uniform(-0.04, 0.05))), Matrix.Rotation(a, 3, "Z") @ d + Vector((0, 0, r.uniform(-0.3, 0.3))), r.uniform(0.1, 0.16), -s * 0.4, 6)
                m.stem(feather, 0.0018, (0.12, 0.16, 0.04))
                tone = vary(r, r.choice(((0.045, 0.11, 0.016), (0.07, 0.15, 0.022), (0.1, 0.18, 0.03), (0.035, 0.085, 0.014))), 0.22)
                for j in range(9):
                    u = 0.12 + 0.88 * j / 8
                    n = min(4, int(u * 5))
                    q, e = feather[n].lerp(feather[n + 1], u * 5 - n), (feather[n + 1] - feather[n]).normalized()
                    for w in (-1, 1):
                        vein_free(m, q, Matrix.Rotation(w * r.uniform(0.8, 1.2), 3, "Z") @ e, (r.uniform(-0.5, 0.5), r.uniform(-0.3, 0.6), 1), r.uniform(0.022, 0.032), r.uniform(0.012, 0.017), vary(r, tone, 0.12), blunt=0.85)
    return m


def street(r, cx, cy):
    """A dense street tree: glossy oval leaves crowded at the ends of short twigs."""
    m = Mesh()
    bark = (0.09, 0.065, 0.04)
    main = path((cx, cy - 0.48, 0), (0.05, 1, 0), 0.74, r.uniform(-0.3, 0.3))
    m.stem(main, 0.012, bark)
    twigs = [(main, 1.0)]
    for k in range(13):
        i, s = min(7, k * 7 // 13), -1 if k % 2 else 1
        a = s * r.uniform(0.55, 1.35)
        side = path(main[i] + Vector((0, 0, r.uniform(-0.06, 0.06))), (math.sin(a), math.cos(a), r.uniform(-0.2, 0.3)), r.uniform(0.26, 0.5) * (1.05 - 0.06 * i), -s * 0.5)
        m.stem(side, 0.006, bark)
        twigs.append((side, 0.95))
        for j in (3, 5):
            b = a + (1 if j == 3 else -1) * r.uniform(0.5, 0.9)
            small = path(side[j], (math.sin(b), math.cos(b), r.uniform(-0.2, 0.4)), r.uniform(0.12, 0.2), 0)
            m.stem(small, 0.003, bark)
            twigs.append((small, 0.9))
    greens = [(0.036, 0.08, 0.012), (0.056, 0.112, 0.017), (0.085, 0.145, 0.024), (0.028, 0.062, 0.011)]
    fresh = [(0.14, 0.23, 0.035), (0.17, 0.25, 0.05)]
    for points, size in twigs:
        for k in range(15):
            t = 0.16 + 0.84 * k / 14
            i = min(7, int(t * 8))
            p, d = points[i].lerp(points[i + 1], t * 8 - i), (points[i + 1] - points[i]).normalized()
            a = (-1 if k % 2 else 1) * r.uniform(0.35, 1.3)
            tone = vary(r, r.choice(fresh if t > 0.8 and r.random() < 0.4 else greens), 0.2)
            long = r.uniform(0.052, 0.078) * size
            m.leaf(p, Matrix.Rotation(a, 3, "Z") @ d + Vector((0, 0, r.uniform(-0.3, 0.5))), (r.uniform(-0.6, 0.6), r.uniform(-0.35, 0.7), 1), long, long * r.uniform(0.46, 0.58), tone, curl=r.uniform(0.05, 0.4), blunt=0.8, rows=8, cols=5)
    return m


def blossom(r, cx, cy):
    """Tabebuya: round bunches of yellow trumpets at the ends of twigs, few leaves."""
    m = Mesh()
    main = path((cx, cy - 0.48, 0), (0.05, 1, 0), 0.72, 0.2)
    m.stem(main, 0.011, (0.12, 0.09, 0.06))
    ends = [main[-1]]
    for k in range(13):
        i, s = min(7, 1 + k * 6 // 13), -1 if k % 2 else 1
        a = s * r.uniform(0.5, 1.35)
        side = path(main[i], (math.sin(a), math.cos(a), r.uniform(-0.3, 0.3)), r.uniform(0.22, 0.44) * (1.05 - 0.05 * i), -s * 0.5)
        m.stem(side, 0.005, (0.12, 0.09, 0.06))
        ends += [side[-1], side[5]]
        for j in (2, 4, 6):
            m.leaf(side[j], (r.uniform(-1, 1), r.uniform(-0.4, 1), 0.2), (0, 0.2, 1), r.uniform(0.07, 0.1), 0.03, vary(r, (0.06, 0.13, 0.025), 0.2), rows=8, cols=5)
    for p in ends:
        for k in range(24):
            way = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0.4, 0.8))).normalized()
            tone = vary(r, r.choice(((0.78, 0.5, 0.02), (0.85, 0.6, 0.04), (0.7, 0.4, 0.015))), 0.12)
            at = p + way * r.uniform(0.012, 0.04)
            for j in range(3):
                b = Matrix.Rotation(j * 2.1, 3, way) @ way.orthogonal().normalized()
                vein_free(m, at, way + b * 0.8, way - b * 0.4, r.uniform(0.03, 0.042), 0.03, tone, 0.5, 0.95)
    return m


def frond(r, cx, cy):
    """One feather of a royal palm. The game stretches it to three times as long as wide."""
    m = Mesh()
    spine = [Vector((cx, cy - 0.49 + 0.97 * k / 20, 0)) for k in range(21)]
    m.stem(spine, 0.011, (0.16, 0.22, 0.05))
    pairs = 62
    for k in range(pairs):
        t = 0.06 + 0.94 * k / (pairs - 1)
        for s in (-1, 1):
            reach = 0.46 * math.sin(math.pi * (0.16 + 0.78 * t)) ** 0.8 * r.uniform(0.86, 1.04)
            tone = vary(r, r.choice(((0.045, 0.12, 0.018), (0.065, 0.155, 0.025), (0.09, 0.18, 0.035))), 0.2)
            y = cy - 0.49 + 0.95 * t + r.uniform(-0.003, 0.003)
            m.leaf((cx, y, r.uniform(-0.03, 0.03)), (s, 0.1 + 0.16 * t + r.uniform(-0.05, 0.05), r.uniform(-0.25, 0.12)), (r.uniform(-0.15, 0.15), r.uniform(-0.5, 0.5), 1), reach, 0.02, tone, curl=r.uniform(0, 0.18), blunt=0.5, rows=10, cols=3)
    return m


def draw(sheet):
    """Colour with the shade between the leaves, then which way every leaf faces."""
    def coloured(tree):
        out, shade, colour = tree.nodes.new("ShaderNodeOutputMaterial"), tree.nodes.new("ShaderNodeBsdfDiffuse"), tree.nodes.new("ShaderNodeVertexColor")
        colour.layer_name = "Col"
        tree.links.new(colour.outputs[0], shade.inputs[0])
        tree.links.new(shade.outputs[0], out.inputs[0])

    def facing(tree):
        out, glow, place, half = tree.nodes.new("ShaderNodeOutputMaterial"), tree.nodes.new("ShaderNodeEmission"), tree.nodes.new("ShaderNodeNewGeometry"), tree.nodes.new("ShaderNodeVectorMath")
        half.operation = "MULTIPLY_ADD"
        half.inputs[1].default_value = half.inputs[2].default_value = (0.5, 0.5, 0.5)
        tree.links.new(place.outputs["Normal"], half.inputs[0])
        tree.links.new(half.outputs[0], glow.inputs[0])
        tree.links.new(glow.outputs[0], out.inputs[0])

    r = random.Random(12)
    greens = [(0.035, 0.1, 0.014), (0.05, 0.135, 0.02), (0.075, 0.17, 0.03), (0.028, 0.08, 0.014)]
    red = [(0.42, 0.075, 0.03), (0.5, 0.15, 0.045), (0.34, 0.045, 0.028), (0.4, 0.22, 0.06)]
    colour = material("colour", coloured)
    if sheet == "leaves":
        parts = [twig(r, -0.5, 0.5, 0.15, 0.062, greens), twig(r, 0.5, 0.5, 0.15, 0.056, greens, red), striped(r, -0.5, -0.5), bedding(r, 0.5, -0.5)]
    else:
        parts = [rain(r, -0.5, 0.5), street(r, 0.5, 0.5), blossom(r, -0.5, -0.5), frond(r, 0.5, -0.5)]
    things = [m.object(f"twig-{k}", colour) for k, m in enumerate(parts)]
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(camera)
    camera.location = (0, 0, 5)
    camera.data.type, camera.data.ortho_scale = "ORTHO", 2
    scene.camera = camera
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    scene.world = world
    sky = world.node_tree.nodes["Background"]
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = False
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 2048
    scene.render.image_settings.file_format, scene.render.image_settings.color_mode = "PNG", "RGBA"
    scene.view_settings.view_transform = "Standard"
    sky.inputs[0].default_value, sky.inputs[1].default_value = (1, 1, 1, 1), 1.25
    scene.render.filepath = f"{OUT}/{sheet}-drawn.png"
    bpy.ops.render.render(write_still=True)
    face = material("facing", facing)
    for o in things:
        o.data.materials[0] = face
    sky.inputs[1].default_value = 0
    scene.cycles.samples = 12
    scene.view_settings.view_transform = "Raw"
    scene.render.filepath = f"{OUT}/{sheet}-facing.png"
    bpy.ops.render.render(write_still=True)


draw("boughs" if "boughs" in WHAT else "leaves")
