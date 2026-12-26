"""Pictures of finished models, front and back in one frame, to compare with photographs.

    blender -b --factory-startup -P scripts/blender/show.py -- folder length out name …
"""
import math
import os
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
from shapes import preview, scene  # noqa: E402

folder, length, out, *names = sys.argv[sys.argv.index("--") + 1 :]
length = float(length)
PAINT = {"roadster": (0.006, 0.006, 0.007), "matic": (0.01, 0.12, 0.42), "maxi": (0.03, 0.032, 0.036), "retro": (0.13, 0.32, 0.36), "bebek": (0.3, 0.012, 0.012), "naked": (0.02, 0.02, 0.022), "trail": (0.012, 0.04, 0.32), "chopper": (0.02, 0.02, 0.022), "sport": (0.6, 0.6, 0.59), "cafe": (0.6, 0.59, 0.55), "bobber": (0.02, 0.022, 0.025), "coupe": (0.16, 0.004, 0.008), "angkot": (0.008, 0.06, 0.24), "commuter": (0.6, 0.6, 0.58), "mpv": (0.32, 0.33, 0.35), "suv": (0.01, 0.01, 0.012), "sedan": (0.02, 0.03, 0.06), "jeep": (0.04, 0.08, 0.04), "hatch": (0.45, 0.2, 0.01), "truck": (0.5, 0.33, 0.02), "lorry": (0.03, 0.12, 0.2), "bus": (0.07, 0.02, 0.12)}
first = True
for name in names:
    if not first:
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=f"{folder}/{name}.glb")
    if os.environ.get("WITH"):
        # Somebody in the saddle: rider-<name>, and more after commas.
        for rider in os.environ["WITH"].split(","):
            bpy.ops.import_scene.gltf(filepath=f"{folder}/rider-{rider}.glb")
        meshes = [q for q in bpy.data.objects if q.type == "MESH"]
        bpy.ops.object.select_all(action="DESELECT")
        for q in meshes:
            q.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        bpy.ops.object.join()
    o = [o for o in bpy.data.objects if o.type == "MESH"][0]
    size = max(o.dimensions)
    for slot in o.material_slots:
        if slot.material and slot.material.name.split(".")[0] == "paint":
            b = slot.material.node_tree.nodes["Principled BSDF"]
            b.inputs["Base Color"].default_value = (*PAINT.get(name, (0.3, 0.02, 0.015)), 1)
            b.inputs["Roughness"].default_value = 0.2
            b.inputs["Coat Weight"].default_value = 0.7
    k = size / length
    o.rotation_mode = "XYZ"
    twin = o.copy()
    scene.collection.objects.link(twin)
    o.location, o.rotation_euler = (-0.62 * size, 0, 0), (0, 0, math.pi - 0.66)
    twin.location, twin.rotation_euler = (0.62 * size, 0.25 * size, 0), (0, 0, 0.72)
    view = os.environ.get("VIEW")
    if view:
        # One bike filling the frame: side, front, back.
        bpy.data.objects.remove(twin)
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, {"side": -math.pi / 2, "front": math.pi - 0.72, "back": 0.8, "left": math.pi / 2}[view])
        preview(f"{out}-{name}.png", (0, -3.0, float(os.environ.get("EYE", 1.15))), (0, 0, float(os.environ.get("AIM", 0.62))), float(os.environ.get("LENS", 44)), (1500, 900))
    elif os.environ.get("CLOSE"):
        twin.location, twin.rotation_euler = (0.75 * size, 1.1 * size, 0), (0, 0, 0.5)
        o.location, o.rotation_euler = (-0.1 * size, 0, 0), (0, 0, math.pi - 0.75)
        preview(f"{out}-{name}.png", (0, -1.5 * size, float(os.environ.get("EYE", 0.33)) * size), (0.05 * size, 0.2 * size, float(os.environ.get("AIM", 0.12)) * size), 35, (1600, 900))
    else:
        preview(f"{out}-{name}.png", (0, -2.5 * size, 0.52 * size), (0, 0.1 * size, float(os.environ.get("AIM", 0.13)) * size), 36, (1200, 520))
    first = False
