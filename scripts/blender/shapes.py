"""Shape helpers shared by the modelling scripts. Units are metres, +Y is forward."""
import math
import os

import bmesh
import bpy
import numpy as np

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

MATERIALS = {
    # name: colour, roughness, metalness, glow
    "paint": ((0.55, 0.1, 0.07), 0.28, 0.2, 0),
    "glass": ((0.012, 0.015, 0.02), 0.05, 0.0, 0),
    "trim": ((0.02, 0.02, 0.022), 0.55, 0.0, 0),
    "rubber": ((0.018, 0.018, 0.018), 0.9, 0.0, 0),
    "chrome": ((0.55, 0.55, 0.56), 0.18, 1.0, 0),
    "rim": ((0.32, 0.33, 0.35), 0.35, 0.9, 0),
    "headlight": ((0.8, 0.82, 0.85), 0.1, 0.1, 1),
    "taillight": ((0.45, 0.012, 0.01), 0.15, 0.0, 1),
    "amber": ((0.7, 0.24, 0.02), 0.2, 0.0, 0),
    "plate": ((0.75, 0.75, 0.72), 0.5, 0.0, 0),
    "cargo": ((0.62, 0.6, 0.56), 0.6, 0.1, 0),
    "skin": ((0.36, 0.18, 0.1), 0.55, 0.0, 0),
    "hair": ((0.012, 0.01, 0.01), 0.6, 0.0, 0),
    "trousers": ((0.03, 0.036, 0.055), 0.9, 0.0, 0),
    "leather": ((0.03, 0.019, 0.013), 0.55, 0.0, 0),
    "denim": ((0.035, 0.06, 0.11), 0.9, 0.0, 0),
    "enamel": ((0.012, 0.12, 0.105), 0.22, 0.0, 0),
    "saddle": ((0.09, 0.042, 0.022), 0.6, 0.0, 0),
    "seal": ((0.008, 0.008, 0.009), 0.6, 0.0, 0),
    "gloss": ((0.012, 0.012, 0.013), 0.12, 0.0, 0),
    "steel": ((0.3, 0.3, 0.31), 0.4, 0.9, 0),
    "bronze": ((0.17, 0.125, 0.09), 0.38, 0.85, 0),
    "lens": ((0.085, 0.09, 0.1), 0.06, 0.25, 0),
    "bowl": ((0.62, 0.64, 0.67), 0.16, 0.85, 0),
    "red": ((0.2, 0.006, 0.006), 0.09, 0.0, 0),
    "white": ((0.62, 0.61, 0.58), 0.35, 0.0, 0),
    "cream": ((0.42, 0.36, 0.26), 0.9, 0.0, 0),
    "olive": ((0.07, 0.085, 0.035), 0.9, 0.0, 0),
    "green": ((0.02, 0.2, 0.05), 0.7, 0.0, 0),
    "red-cloth": ((0.3, 0.022, 0.02), 0.7, 0.0, 0),
    "paint-white": ((0.6, 0.6, 0.59), 0.2, 0.0, 0),
    "paint-black": ((0.014, 0.014, 0.016), 0.16, 0.1, 0),
    "satin": ((0.022, 0.022, 0.024), 0.42, 0.1, 0),
    "red-paint": ((0.42, 0.018, 0.014), 0.22, 0.0, 0),
    "blue-paint": ((0.015, 0.1, 0.42), 0.22, 0.1, 0),
    "gold": ((0.42, 0.27, 0.08), 0.3, 0.85, 0),
    "disc": ((0.36, 0.36, 0.37), 0.3, 1.0, 0),
    "caliper": ((0.05, 0.05, 0.054), 0.4, 0.5, 0),
    "chain": ((0.12, 0.105, 0.085), 0.45, 0.9, 0),
    "tan": ((0.23, 0.092, 0.036), 0.5, 0.0, 0),
    "pipe": ((0.2, 0.16, 0.125), 0.3, 0.95, 0),
    "cream-gloss": ((0.5, 0.42, 0.29), 0.25, 0.0, 0),
    "green-paint": ((0.012, 0.17, 0.04), 0.25, 0.0, 0),
    "second": ((0.6, 0.6, 0.59), 0.22, 0.0, 0),
    "accent": ((0.42, 0.018, 0.014), 0.22, 0.0, 0),
    "seat": ((0.02, 0.019, 0.019), 0.62, 0.0, 0),
    "canvas": ((0.055, 0.08, 0.1), 0.85, 0.0, 0),
    "wood": ((0.16, 0.085, 0.045), 0.8, 0.0, 0),
    "mirror": ((0.8, 0.8, 0.8), 0.02, 1.0, 0),
}
for name, (colour, rough, metal, glow) in MATERIALS.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = (*colour, 1)
        b.inputs["Emission Strength"].default_value = 0.6


def new_object(name, verts, faces, materials, smooth=True, angle=38):
    """`materials` is one name, or one per face."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    names = [materials] if isinstance(materials, str) else sorted(set(materials))
    for n in names:
        mesh.materials.append(bpy.data.materials[n])
    if not isinstance(materials, str):
        mesh.polygons.foreach_set("material_index", [names.index(m) for m in materials])
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    if smooth:
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(angle))
    return o


def rounded_box(size, at, material, bevel=0.02, rotate=(0, 0, 0), segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    limit = min(size) * 0.49
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, limit), segments=segments, affect="EDGES", profile=0.5)
    mesh = bpy.data.meshes.new("box")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[material])
    o = bpy.data.objects.new("box", mesh)
    scene.collection.objects.link(o)
    o.location, o.rotation_euler = at, rotate
    for p in mesh.polygons:
        p.use_smooth = True
    return o


def lathe(profile, at, material, axis="X", segments=28):
    """Spins (radius, along) points around an axis."""
    verts, faces = [], []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        for r, t in profile:
            p = (t, r * math.cos(a), r * math.sin(a)) if axis == "X" else (r * math.cos(a), t, r * math.sin(a))
            verts.append((p[0] + at[0], p[1] + at[1], p[2] + at[2]))
    n = len(profile)
    for i in range(segments):
        for j in range(n - 1):
            a, b = i * n + j, ((i + 1) % segments) * n + j
            faces.append((a, a + 1, b + 1, b))
    o = new_object("lathe", verts, faces, material, angle=40)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def wheel(x, y, radius, width):
    side = 1 if x > 0 else -1
    r, w = radius, width / 2
    outer = side * w
    tyre = [(r * 0.66, -w), (r * 0.9, -w), (r * 0.985, -w * 0.8), (r, -w * 0.4), (r, w * 0.4), (r * 0.985, w * 0.8), (r * 0.9, w), (r * 0.66, w * 0.94)]
    parts = [lathe([(a, side * b) for a, b in tyre], (x, y, r), "rubber")]
    parts.append(lathe([(r * 0.67, outer * 0.93), (r * 0.6, outer * 0.9), (r * 0.57, outer * 0.3), (0.001, outer * 0.2)], (x, y, r), "trim", segments=20))
    parts.append(lathe([(r * 0.68, outer * 0.96), (r * 0.62, outer * 1.0), (r * 0.6, outer * 0.86)], (x, y, r), "rim", segments=28))
    parts.append(lathe([(r * 0.17, outer * 0.6), (r * 0.15, outer * 0.95), (0.001, outer * 0.98)], (x, y, r), "rim", segments=14))
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3
        mid = r * 0.37
        spoke = rounded_box((0.03, r * 0.13, r * 0.52), (x + outer * 0.8, y + math.sin(a) * mid, r + math.cos(a) * mid), "rim", 0.012, (-a, 0, 0), 1)
        parts.append(spoke)
    return parts


def tube(points, radii, material, squash=None, sides=14, cap=True):
    """A smooth limb through `points`. `squash` narrows it along its flat side."""
    pts = np.array(points, float)
    radii = np.array(radii, float)
    squash = np.ones(len(pts)) if squash is None else np.array(squash, float)
    # Resample so bends come out round.
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    count = max(8, len(pts) * 6)
    fine = np.linspace(0, seg[-1], count)

    def curve(values):
        m = np.gradient(values, seg, axis=0)
        i = np.clip(np.searchsorted(seg, fine) - 1, 0, len(seg) - 2)
        h = seg[i + 1] - seg[i]
        t = (fine - seg[i]) / h
        if values.ndim > 1:
            h, t = h[:, None], t[:, None]
        return (1 + 2 * t) * (1 - t) ** 2 * values[i] + t * (1 - t) ** 2 * h * m[i] + t * t * (3 - 2 * t) * values[i + 1] + t * t * (t - 1) * h * m[i + 1]

    p, r, q = curve(pts), np.maximum(curve(radii), 0.002), curve(squash)
    along = np.gradient(p, axis=0)
    along /= np.linalg.norm(along, axis=1)[:, None]
    side = np.cross(along[0], (0, 0, 1) if abs(along[0][2]) < 0.9 else (0, 1, 0))
    verts, faces = [], []
    for i in range(count):
        side = side - along[i] * np.dot(side, along[i])
        side /= np.linalg.norm(side)
        up = np.cross(side, along[i])
        for k in range(sides):
            a = 2 * math.pi * k / sides
            verts.append(p[i] + side * math.cos(a) * r[i] + up * math.sin(a) * r[i] * q[i])
    for i in range(count - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    if cap:
        faces.append(tuple(range(sides))[::-1])
        faces.append(tuple((count - 1) * sides + k for k in range(sides)))
    # The loops above run clockwise, so turn every face outwards.
    return new_object("tube", verts, [f[::-1] for f in faces], material, angle=70)


def ball(at, size, material, rotate=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=at, rotation=rotate, scale=size)
    o = bpy.context.object
    o.data.materials.append(bpy.data.materials[material])
    bpy.ops.object.shade_smooth()
    return o


def join(name, parts):
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    return o


def fuse(parts, material, voxel, triangles, smooth=6):
    """Melts overlapping shapes into one soft skin, as cloth or a glove has."""
    o = join("fused", parts)
    modifier = o.modifiers.new("r", "REMESH")
    modifier.mode, modifier.voxel_size = "VOXEL", voxel
    soft = o.modifiers.new("s", "SMOOTH")
    soft.factor, soft.iterations = 0.5, smooth
    bpy.ops.object.modifier_apply(modifier="r")
    bpy.ops.object.modifier_apply(modifier="s")
    o.data.calc_loop_triangles()
    thin = o.modifiers.new("d", "DECIMATE")
    thin.ratio = min(1, triangles / len(o.data.loop_triangles))
    bpy.ops.object.modifier_apply(modifier="d")
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials[material])
    bpy.ops.object.shade_smooth()
    return o


def export(objects, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
        o.data.calc_loop_triangles()
        print("model", o.name, len(o.data.loop_triangles))
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_texcoords=False)


def preview(path, eye, target, lens=32, size=(1500, 900)):
    from mathutils import Vector

    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(os.environ.get("SAMPLES", 24))
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = size
    world = bpy.data.worlds.new("w")
    scene.world = world
    world.use_nodes = True
    env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.join(os.getcwd(), "assets/source/polyhaven/belfast_sunset_puresky/belfast_sunset_puresky.hdr"))
    world.node_tree.links.new(env.outputs[0], world.node_tree.nodes["Background"].inputs[0])
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    bpy.ops.mesh.primitive_plane_add(size=80)
    ground = bpy.data.materials.new("ground")
    ground.use_nodes = True
    ground.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.08, 0.08, 0.085, 1)
    bpy.context.object.data.materials.append(ground)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens, cam.data.clip_start = lens, 0.02
    cam.location = eye
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)
