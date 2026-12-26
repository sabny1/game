"""What the player can put on: the same body as in students.py, dressed anew, then
baked in pieces, so that any top goes with any trousers.

    blender -b --factory-startup -P scripts/blender/wardrobe.py -- boxy overshirt dress photo
    blender -b --factory-startup -P scripts/blender/wardrobe.py -- boxy overshirt bake

Dress first and bake in a second run. Pieces come from the .blend files in between.
"""
import os
import sys

import bpy

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import students  # noqa: E402  (resets the scene, so it comes first)

CLOTH = (0.80, 0.80, 0.80)
YOU = students.STUDENTS["player"]
PLAIN = dict(colour=(0.150, 0.100, 0.062), kind="twill", cut=dict(wide=1.03, length=0.030))


def dressed(**clothes):
    return {**{k: YOU[k] for k in ("head", "hair", "shoes")}, "bottom": {**PLAIN, "cut": dict(PLAIN["cut"])}, **clothes}


# Everything for sale is woven pale and dyed in the game.
students.STUDENTS.update(
    boxy=dressed(top=dict(colour=CLOTH, tint=1.0, kind="tee", hem=0.79, image="print-gang", box=(0, 1.13, 0.31, True), cut=dict(length=0.79, wide=1.15, sleeve=1.02))),
    overshirt=dressed(collar=True, top=dict(colour=CLOTH, tint=1.0, kind="overshirt", hem=0.75, cut=dict(length=0.75, wide=1.06, long=True, set_in=True))),
    sweater=dressed(hood=True, top=dict(colour=CLOTH, tint=1.0, kind="sweater", hem=0.80, cut=dict(length=0.80, wide=1.08, long=True, set_in=True))),
    baggy=dressed(
        top=dict(colour=CLOTH, tint=1.0, kind="tee", hem=0.86, cut=dict(length=0.86, wide=1.0)),
        bottom=dict(colour=CLOTH, tint=1.0, kind="trousers", hem=0.05, cut=dict(wide=1.09, length=0.05)),
    ),
)
# piece: whose clay, and which parts of it
PIECES = {
    "self": ("player", ("head", "eyes", "hair", "shoes")),
    "own-top": ("player", ("arms", "top")),
    "own-bottom": ("player", ("bottom",)),
    "boxy": ("boxy", ("arms", "top")),
    "overshirt": ("overshirt", ("arms", "top", "collar")),
    "sweater": ("sweater", ("arms", "top", "hood")),
    "baggy": ("baggy", ("bottom",)),
}


def reopen(name):
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f"{students.OUT}/{name}.blend"))
    students.scene = bpy.context.scene
    students.use_gpu()


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    for piece in [a for a in args if a in PIECES]:
        name, parts = PIECES[piece]
        if "dress" in args:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            students.scene = bpy.context.scene
            students.scene.render.engine = "CYCLES"
            students.use_gpu()
            students.make(name)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f"{students.OUT}/{name}.blend"))
        else:
            reopen(name)
        clays = {n: bpy.context.scene.objects[n] for n in students.LIGHT if n in bpy.context.scene.objects}
        if "photo" in args:
            students.show(name, list(clays.values()), students.VIEWS, (700, 1000))
        elif "bake" in args:
            students.STUDENTS[piece] = students.STUDENTS[name]
            students.light_model(piece, {n: o for n, o in clays.items() if n in parts}, 1024, rack=name != "player")
        students.log(piece, "done")
