"""The two people you can play: Rangga (man) and Nadia (woman). Sculpted and dressed
with the tools of students.py, then baked in the three pieces the game puts together,
as wardrobe.py does for the first player.

    blender -b --factory-startup -P scripts/blender/mains.py -- woman look    head only, quick
    blender -b --factory-startup -P scripts/blender/mains.py -- woman dress photo
    blender -b --factory-startup -P scripts/blender/mains.py -- woman bake
    blender -b --factory-startup -P scripts/blender/mains.py -- woman head    new head and hair on a dressed body
    blender -b --factory-startup -P scripts/blender/mains.py -- woman card    picture for the choice screen

Both have the "warm" skin: arms belong to a top, and the tops for sale have those.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import students  # noqa: E402  (resets the scene, so it comes first)
from face import CHIN, make_head, smooth  # noqa: E402


def bangs(p):
    """Which locks fall in front: those around the parting, at the hairline."""
    return smooth(0.020, 0.045, p[:, 1]) * (1 - smooth(0.014, 0.024, np.abs(p[:, 0] + 0.006)))


def tucked(p):
    """Parted in the middle: two loose locks frame the face, the rest goes back behind the ears."""
    s = np.sign(p[:, 0] + 0.006)
    front = smooth(-0.045, 0.03, p[:, 1])
    back = np.stack([s * 0.75 * front + 2.0 * p[:, 0] * (1 - front), -0.95 * front - 0.30 * (1 - front), 0.30 * front - 0.9 * (1 - front)], 1)
    loose = np.stack([s * 2.1, np.full(len(p), 0.22), np.full(len(p), 0.30)], 1)
    b = 0.55 * bangs(p)[:, None]
    return back * (1 - b) + loose * b


def brushed(p):
    """Textured on top and combed over from a soft parting, with the sides kept close."""
    top = smooth(0.130, 0.165, p[:, 2])
    back = smooth(-0.02, -0.07, p[:, 1])
    over = np.tanh((p[:, 0] - 0.036) / 0.012)
    side = np.sign(p[:, 0])
    x = (0.62 * over * (1 - back) + 5.0 * p[:, 0] * back) * top + 0.25 * side * (1 - top)
    y = (0.42 * (1 - back) - 0.75 * back) * top - 0.55 * (1 - top)
    return np.stack([x, y, 0.42 * top - 0.75 * (1 - top)], 1)


students.HAIR.update(
    tucked=dict(count=9000, comb=tucked, length=lambda p: 0.175 + 0.03 * smooth(0.0, -0.09, p[:, 1]) - 0.035 * bangs(p), wild=0.12, lift=0.16, fall=0.36, body=0.0050, nape=0.02, thick=0.0025, curl=0.05),
    brushed=dict(count=7200, comb=brushed, length=lambda p: 0.012 + 0.046 * smooth(0.140, 0.185, p[:, 2]) * (1 - 0.55 * smooth(0.030, 0.060, np.abs(p[:, 0]))), wild=0.42, lift=0.34, fall=0.13, body=0.003, thick=0.0014, curl=0.12),
)
WHITE = (0.55, 0.53, 0.48)
students.STUDENTS.update(
    man=dict(
        head=dict(skin="warm", jaw=0.96, nose=0.92, lips=0.96, eyes=0.90, cheeks=0.10, smile=0.8),
        hair=("brushed", (0.020, 0.013, 0.010)),
        top=dict(colour=(0.030, 0.031, 0.036), kind="tee", hem=0.80, cut=dict(length=0.80, wide=1.02, sleeve=0.90)),
        bottom=dict(colour=(0.085, 0.125, 0.20), kind="denim", cut=dict(wide=0.90, length=0.040)),
        shoes=dict(upper=WHITE, accent=(0.02, 0.02, 0.022)),
    ),
    woman=dict(
        head=dict(skin="warm", female=True, wide=0.96, jaw=0.80, nose=0.76, lips=1.04, eyes=0.96, cheeks=0.35, smile=1.0),
        hair=("tucked", (0.036, 0.020, 0.013)),
        top=dict(colour=(0.36, 0.060, 0.045), kind="sweater", hem=0.90, cut=dict(length=0.90, wide=1.00, long=True, set_in=True)),
        bottom=dict(colour=(0.30, 0.33, 0.37), kind="denim", cut=dict(wide=0.96, length=0.036)),
        shoes=dict(upper=WHITE, accent=(0.35, 0.05, 0.04)),
    ),
)
MAINS = ("man", "woman")
# You see these two up close, so their hair gets more triangles and a finer shell than a passer-by's.
students.LIGHT["hair"] = (3000, 2.0, 0.012, 0.0032)
# What the game puts together again; any top for sale can take the place of the second.
PIECES = {"self": ("head", "eyes", "hair", "shoes"), "top": ("arms", "top", "collar"), "bottom": ("bottom",)}


def new_head(name):
    """Swaps head, eyes and hair in the dressed scene; the clothes stay as they fell."""
    who = students.STUDENTS[name]
    for part in ("head", "eyes", "hair"):
        bpy.data.objects.remove(bpy.context.scene.objects[part])
    head, eyes, clay = make_head(**who["head"])
    style, colour = who["hair"]
    parts = {"head": head, "eyes": students.merge("eyes", eyes), "hair": students.make_hair(clay, students.HAIR[style], colour)}
    scene = students.scene
    scene.cycles.samples = 16
    scene.render.bake.target = "VERTEX_COLORS"
    scene.render.bake.use_selected_to_active = False
    for part, rough in (("head", 0.50), ("eyes", 0.12), ("hair", 0.55)):
        o = parts[part]
        students.wear(o, students.cloth_material(part, None, "tone", rough=rough))
        o.data.color_attributes.active_color = o.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
        students.only(o)
        bpy.ops.object.bake(type="AO")
        o.name = part
    scene.render.bake.target = "IMAGE_TEXTURES"


def card(name, objects):
    """Chest up, facing you, on a clear background for the choice screen."""
    students.show(name, objects, {}, (720, 960))
    scene = students.scene
    bpy.data.objects.remove(bpy.context.object)  # the ground
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    for at, power, size, colour in (((-1.3, 2.2, 2.1), 42, 1.2, (1, 0.93, 0.85)), ((1.5, -1.2, 2.0), 70, 0.6, (1, 0.45, 0.30))):
        lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "AREA"))
        lamp.data.energy, lamp.data.size, lamp.data.color = power, size, colour
        lamp.location = at
        lamp.rotation_euler = (Vector((0, 0, 1.5)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lamp)
    next(o for o in scene.objects if o.type == "LIGHT" and o.data.type == "SUN").data.energy = 0.6
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.55
    cam, eye = scene.camera, Vector((-0.22, 2.6, 1.52))
    cam.location, cam.data.lens = eye, 112
    cam.rotation_euler = (Vector((0, 0, 1.42)) - eye).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.abspath(f"{students.OUT}/{name}-card.png")
    bpy.ops.render.render(write_still=True)
    students.log("card")


def start_over():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    students.scene = bpy.context.scene
    students.scene.render.engine = "CYCLES"
    students.use_gpu()


def look(name):
    """Head and hair from three sides, without waiting for clothes."""
    who = students.STUDENTS[name]
    head, eyes, clay = make_head(**who["head"], voxel=0.0014)
    style, colour = who["hair"]
    parts = {"head": head, "eyes": students.merge("eyes", eyes), "hair": students.make_hair(clay, students.HAIR[style], colour)}
    for part, rough in (("head", 0.50), ("eyes", 0.12), ("hair", 0.55)):
        o = parts[part]
        layer = o.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.ones(len(o.data.vertices) * 4, np.float32))
        students.wear(o, students.cloth_material(part, None, "tone", rough=rough))
    students.scene.world = bpy.data.worlds.new("w")
    at = (0, 0, CHIN + 0.09)
    views = {f"look-{i}": ((1.35 * math.sin(a), 1.35 * math.cos(a), CHIN + 0.12), at, 105) for i, a in enumerate((0, -0.7, 2.7))}
    students.show(name, list(parts.values()), views, (400, 477))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    for name in [a for a in args if a in MAINS]:
        saved = os.path.abspath(f"{students.OUT}/{name}.blend")
        start_over()
        if "look" in args:
            look(name)
            continue
        if "dress" in args:
            students.make(name)
            bpy.ops.wm.save_as_mainfile(filepath=saved)
        if "bake" not in args:
            if "dress" not in args:
                bpy.ops.wm.open_mainfile(filepath=saved)
                students.scene = bpy.context.scene
                students.use_gpu()
            if "head" in args:
                new_head(name)
                bpy.ops.wm.save_as_mainfile(filepath=saved)
            clays = {n: bpy.context.scene.objects[n] for n in students.LIGHT if n in bpy.context.scene.objects}
            if "card" in args:
                card(name, list(clays.values()))
            else:
                students.show(name, list(clays.values()), students.VIEWS, (700, 1000))
            continue
        # `bake top` does only that piece.
        for piece, parts in PIECES.items():
            if set(args) & set(PIECES) and piece not in args:
                continue
            bpy.ops.wm.open_mainfile(filepath=saved)
            students.scene = bpy.context.scene
            students.use_gpu()
            students.STUDENTS[f"{name}-{piece}"] = students.STUDENTS[name]
            clays = {n: bpy.context.scene.objects[n] for n in students.LIGHT if n in bpy.context.scene.objects and n in parts}
            if name == "man" and piece == "top":
                # Black cloth would bleed into the skin beside it in the picture, so it is
                # woven pale and gets its dark dye in the game, like the first player's shirt.
                pale = {**{k: v for k, v in students.STUDENTS[name]["top"].items() if k != "cut"}, "colour": (0.80, 0.80, 0.80), "tint": 1.0}
                students.wear(clays["top"], students.cloth_material("top", **pale))
            students.light_model(f"{name}-{piece}", clays, 1024)
    students.log("done")
