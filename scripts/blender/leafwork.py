"""Shared by twigs.py, foliage.py and trees.py: cards that carry a drawn twig, and daylight
to look at the result. Units are metres, z is up."""
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

OUT = os.path.abspath("assets/build/foliage")
WHAT = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
# Where each twig is on its sheet (twigs.py draws them).
TILE = {"green": (0, 0.5), "young": (0.5, 0.5), "striped": (0, 0), "bedding": (0.5, 0), "rain": (0, 0.5), "street": (0.5, 0.5), "blossom": (0, 0), "frond": (0.5, 0)}


def material(name, build):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    build(tree)
    return m


class Cards:
    def __init__(self):
        self.verts, self.faces, self.uvs, self.normals, self.colours = [], [], [], [], []

    def card(self, at, up, out, size, tile, shade, soft, bulge=0.12, root=False, dye=0.0):
        """A square with a twig on it. `soft` gives the direction light sees at a corner."""
        up, out = Vector(up).normalized(), Vector(out).normalized()
        side = up.cross(out).normalized()
        out = side.cross(up)
        base = len(self.verts)
        u0, v0 = TILE[tile]
        middle = 0.5 if root else 0.0
        for x, y, z in ((-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0), (0, 0, bulge)):
            p = Vector(at) + side * (x * size) + up * ((y + middle) * size) + out * (z * size)
            self.verts.append(p)
            self.uvs.append((u0 + 0.004 + (x + 0.5) * 0.492, v0 + 0.004 + (y + 0.5) * 0.492 * (0.84 if tile == "bedding" else 1)))
            self.normals.append(soft(p))
            # Red is the shade inside the bush, green whether the pale leaves take the dye.
            self.colours.append((shade * (0.72 + 0.28 * (y + 0.5) if root else 1.0), dye, 0, 1))
        self.faces += [(base, base + 1, base + 4), (base + 1, base + 2, base + 4), (base + 2, base + 3, base + 4), (base + 3, base, base + 4)]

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
        mesh.normals_split_custom_set_from_vertices([tuple(n) for n in self.normals])
        mesh.materials.append(look)
        o = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(o)
        return o


def round_soft(middle, squash=1.0):
    def soft(p):
        d = Vector(p) - Vector(middle)
        n = Vector((d.x, d.y, d.z * squash + 0.12))
        return n.normalized() if n.length > 1e-4 else Vector((0, 0, 1))
    return soft


def leaf_look(sheet):
    """The drawn twigs, cut out, for previews."""
    def leafy(tree):
        out, shade, picture, clear, both, alpha, dark, times = (tree.nodes.new(f"ShaderNode{n}") for n in ("OutputMaterial", "BsdfDiffuse", "TexImage", "BsdfTransparent", "MixShader", "TexImage", "VertexColor", "MixRGB"))
        picture.image, alpha.image = bpy.data.images.load(f"{OUT}/{sheet}-colour.png"), bpy.data.images.load(f"{OUT}/{sheet}-skin.png")
        alpha.image.colorspace_settings.name = "Non-Color"
        split, cut, one = tree.nodes.new("ShaderNodeSeparateColor"), tree.nodes.new("ShaderNodeMath"), tree.nodes.new("ShaderNodeSeparateColor")
        cut.operation, cut.inputs[1].default_value = "GREATER_THAN", 0.4
        times.blend_type, times.inputs[0].default_value = "MULTIPLY", 1
        dark.layer_name = "Color"
        for a, b in ((picture.outputs[0], times.inputs[1]), (dark.outputs[0], one.inputs[0]), (one.outputs[0], times.inputs[2]), (times.outputs[0], shade.inputs[0]), (alpha.outputs[0], split.inputs[0]), (split.outputs[1], cut.inputs[0]),
                     (cut.outputs[0], both.inputs[0]), (clear.outputs[0], both.inputs[1]), (shade.outputs[0], both.inputs[2]), (both.outputs[0], out.inputs[0])):
            tree.links.new(a, b)
    return material(sheet, leafy)


def bark_look(name="bark", tint=(0.4, 0.34, 0.28, 1)):
    def wood(tree):
        out, shade = tree.nodes.new("ShaderNodeOutputMaterial"), tree.nodes.new("ShaderNodeBsdfDiffuse")
        shade.inputs[0].default_value = tint
        file = f"{OUT}/{name}-colour.png"
        if os.path.exists(file):
            picture = tree.nodes.new("ShaderNodeTexImage")
            picture.image = bpy.data.images.load(file)
            dark, times = tree.nodes.new("ShaderNodeVertexColor"), tree.nodes.new("ShaderNodeMixRGB")
            times.blend_type, times.inputs[0].default_value, dark.layer_name = "MULTIPLY", 1, "Color"
            tree.links.new(picture.outputs[0], times.inputs[1])
            tree.links.new(dark.outputs[0], times.inputs[2])
            tree.links.new(times.outputs[0], shade.inputs[0])
        tree.links.new(shade.outputs[0], out.inputs[0])
    return material(name, wood)


def export(file):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=f"{OUT}/{file}.glb", export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_normals=True, export_yup=True, export_image_format="NONE")


def daylight(file, eye, tilt, lens, size, samples=24):
    """Draws what is in the scene on a pale ground, in morning sun."""
    if "ground" in bpy.data.objects:
        scene.camera.location, scene.camera.rotation_euler, scene.camera.data.lens = eye, (math.radians(tilt), 0, 0), lens
        scene.render.filepath = f"{OUT}/{file}.png"
        bpy.ops.render.render(write_still=True)
        return
    ground = bpy.data.meshes.new("ground")
    ground.from_pydata([(-300, -100, 0), (300, -100, 0), (300, 500, 0), (-300, 500, 0)], [], [(0, 1, 2, 3)])
    def plain(tree):
        out, shade = tree.nodes.new("ShaderNodeOutputMaterial"), tree.nodes.new("ShaderNodeBsdfDiffuse")
        shade.inputs[0].default_value = (0.42, 0.38, 0.32, 1)
        tree.links.new(shade.outputs[0], out.inputs[0])
    ground.materials.append(material("ground", plain))
    scene.collection.objects.link(bpy.data.objects.new("ground", ground))
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.data.color = 4.5, 0.02, (1, 0.94, 0.84)
    sun.rotation_euler = (0.8, 0.25, 0.7)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.45, 0.6, 0.85, 1)
    scene.world = world
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.lens = lens
    camera.location, camera.rotation_euler = eye, (math.radians(tilt), 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine, scene.cycles.samples, scene.cycles.transparent_max_bounces = "CYCLES", samples, 32
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = f"{OUT}/{file}.png"
    bpy.ops.render.render(write_still=True)
