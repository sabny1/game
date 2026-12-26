"""Facade pieces of Malang's streets, and Malang's landmarks.

  blender -b --factory-startup -P scripts/blender/malang.py [-- preview]

Coordinates below are the game's: x right, y up, z towards the viewer, metres.
Shapes are our own, drawn after public photographs; they are impressions, not surveys.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

import shapes  # noqa: E402
from solid import Shape, lettering  # noqa: E402
from shapes import join, new_object, scene  # noqa: E402

# ---- Facade pieces, three by three metres ----

W, H = 1.5, 3.0


def curtain():
    s = Shape()
    s.box(-W, 0, -0.2, W, 0.55, -0.02, "metal", "blr")
    s.window(-W, 0.55, W, H, -0.14, bars=(-0.5, 0.5), rails=(2.35,), width=0.05, proud=0.16)
    return s


def ribbon():
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-W, 1.0, W, 2.55)], "plaster", 0.2)
    s.window(-W, 1.0, W, 2.55, -0.2, bars=(-0.5, 0.5), frame="paint", width=0.05)
    s.box(-W, 0.95, 0, W, 1.0, 0.07, "plaster", "b")
    return s


def slot():
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-0.65, 0.35, 0.65, 2.65)], "plaster", 0.22)
    s.window(-0.65, 0.35, 0.65, 2.65, -0.22, bars=(0,), rails=(0.95,), frame="paint")
    s.box(-0.72, 2.65, 0, 0.72, 2.72, 0.22, "plaster", "b")
    return s


def balcony():
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-1.2, 0.1, 1.2, 2.55)], "plaster", 0.22)
    s.window(-1.2, 0.1, 1.2, 2.55, -0.22, bars=(-0.4, 0.4))
    s.box(-W, -0.14, 0, W, 0.04, 1.2, "plaster", "b")
    # Thin steel bars carry a timber handrail.
    for k in range(13):
        x = -W + 0.06 + k * (2 * W - 0.12) / 12
        s.box(x - 0.01, 0.04, 1.12, x + 0.01, 1.0, 1.14, "metal", "td")
    for x in (-W + 0.02, W - 0.05):
        for k in range(4):
            z = 0.15 + k * 0.28
            s.box(x, 0.04, z, x + 0.02, 1.0, z + 0.02, "metal", "td")
        s.box(x, 1.0, 0, x + 0.03, 1.05, 1.16, "timber", "b")
    s.box(-W, 1.0, 1.1, W, 1.05, 1.17, "timber")
    return s


def railing(s, out, y=0.04, bars=15):
    """Dark steel bars under a flat handrail, around a balcony that reaches `out` metres."""
    for k in range(bars):
        x = -W + 0.05 + k * (2 * W - 0.1) / (bars - 1)
        s.box(x - 0.009, y, out - 0.05, x + 0.009, 1.02, out - 0.032, "metal", "td")
    s.box(-W, 1.02, out - 0.07, W, 1.06, out - 0.01, "metal")
    s.box(-W, y + 0.06, out - 0.052, W, y + 0.09, out - 0.03, "metal", "b")


def loggia():
    """A hotel balcony: sliding doors, a white slab all along the front, a fin between neighbours."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-1.3, 0.08, 1.3, 2.58)], "plaster", 0.25)
    s.window(-1.3, 0.08, 1.3, 2.58, -0.25, bars=(-0.43, 0.43), width=0.06, proud=0.07)
    s.box(-W, -0.2, 0, W, 0.04, 1.3, "plaster", "b")
    s.box(-W, 0.04, 0, -W + 0.09, 2.8, 1.12, "plaster", "bd")
    railing(s, 1.3)
    return s


def glassbay():
    """Glass from slab to slab, for the corner of a tower."""
    s = Shape()
    s.box(-W, -0.12, -0.2, W, 0.14, 0.34, "plaster", "b")
    s.window(-W, 0.14, W, H - 0.12, -0.08, bars=(-0.75, 0, 0.75), rails=(1.05,), width=0.05, proud=0.09)
    s.box(-W, 1.05, 0.28, W, 1.09, 0.33, "metal")
    for k in range(5):
        x = -W + 0.02 + k * (2 * W - 0.04) / 4
        s.box(x - 0.015, 0.14, 0.29, x + 0.015, 1.05, 0.32, "metal", "td")
    return s


def slit():
    """White wall with one tall strip of windows that runs through all floors."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-0.52, 0, 0.52, H)], "plaster", 0.24)
    s.window(-0.52, 0.42, 0.52, H, -0.24, bars=(0,), rails=(1.15,), width=0.05, proud=0.06)
    s.box(-0.52, 0, -0.24, 0.52, 0.42, -0.16, "paint", "blr")
    return s


def eyebrow():
    """Art deco: a wide window under a concrete brow, three lines drawn around the building."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-1.22, 0.98, 1.22, 2.3)], "plaster", 0.22)
    s.window(-1.22, 0.98, 1.22, 2.3, -0.22, bars=(-0.61, 0, 0.61), rails=(1.9,), frame="paint", width=0.055)
    s.box(-W, 2.42, 0, W, 2.56, 0.62, "plaster", "blr")
    s.box(-1.3, 0.9, 0, 1.3, 0.98, 0.1, "plaster", "b")
    for y in (0.3, 0.46, 0.62):
        s.box(-W, y, 0, W, y + 0.07, 0.05, "paint", "blr")
    return s


def loft():
    """A large square window in a frame that stands out from the wall."""
    s = Shape()
    x, y0, y1 = 1.2, 0.42, 2.66
    s.wall(-W, 0, W, H, 0, [(-x, y0, x, y1)], "plaster", 0.26)
    s.window(-x, y0, x, y1, -0.26, bars=(-0.4,), rails=(2.1,), width=0.055, proud=0.07)
    for a, b in ((-x - 0.12, -x), (x, x + 0.12)):
        s.box(a, y0 - 0.12, 0, b, y1 + 0.12, 0.2, "plaster", "b")
    s.box(-x, y1, 0, x, y1 + 0.12, 0.2, "plaster", "blr")
    s.box(-x, y0 - 0.12, 0, x, y0, 0.2, "plaster", "blr")
    return s


def fins():
    s = Shape()
    s.box(-W, 0, -0.2, W, 0.35, 0.02, "plaster", "blr")
    s.window(-W, 0.35, W, H, -0.2, bars=(0,), rails=(2.5,), width=0.05)
    for k in range(8):
        x = -W + (k + 0.5) * 2 * W / 8
        s.box(x - 0.03, 0.2, -0.05, x + 0.03, H, 0.26, "timber", "td")
    return s


def lobby():
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-1.1, 0, 1.1, 2.5)], "plaster", 0.24)
    s.window(-1.1, 0.02, 1.1, 2.5, -0.24, bars=(0,), rails=(2.1,), width=0.07)
    for x in (-0.12, 0.09):
        s.box(x, 0.8, -0.18, x + 0.03, 1.4, -0.12, "gold")
    s.box(-1.5, 2.62, 0, 1.5, 2.78, 1.5, "timber", "b")
    s.box(-1.52, 2.78, 0, 1.52, 2.84, 1.53, "metal", "b")
    return s


def slab():
    s = Shape()
    s.box(-W, -0.07, -0.02, W, 0.09, 0.07, "plaster", "blr")
    return s


def coping():
    s = Shape()
    s.box(-W, 0, -0.3, W, 0.85, 0, "plaster", "dlr")
    s.box(-W, 0.85, -0.36, W, 0.91, 0.06, "metal", "lr")
    return s


def post():
    s = Shape()
    s.box(-0.12, 0, -0.2, 0.12, H, 0.05, "plaster", "btd")
    return s


def casement():
    """The wide timber window of an ordinary Javanese home, with vents above."""
    s = Shape()
    vents = [(-0.93 + k * 0.62, 2.42, -0.93 + k * 0.62 + 0.5, 2.62) for k in range(3)]
    s.wall(-W, 0, W, H, 0, [(-1.05, 0.85, 1.05, 2.25), *vents], "plaster", 0.14)
    s.window(-1.05, 0.85, 1.05, 2.25, -0.14, bars=(-0.36, 0.36), frame="paint", width=0.1, proud=0.09)
    for x0, y0, x1, y1 in vents:
        s.quad([(x0, y0, -0.14), (x1, y0, -0.14), (x1, y1, -0.14), (x0, y1, -0.14)], "metal")
        for k in range(1, 4):
            x = x0 + (x1 - x0) * k / 4
            s.box(x - 0.02, y0, -0.14, x + 0.02, y1, -0.03, "paint", "btd")
    s.box(-1.15, 0.76, 0, 1.15, 0.85, 0.09, "plaster", "b")
    s.box(-W, 0, 0, W, 0.32, 0.03, "plaster", "blr")
    return s


def front():
    """A panelled front door with a barred window beside it."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-1.15, 0, -0.15, 2.25), (0.2, 0.85, 1.2, 2.25)], "plaster", 0.14)
    s.window(0.2, 0.85, 1.2, 2.25, -0.14, bars=(0.7,), frame="paint", width=0.09, proud=0.09)
    for k in range(6):
        x = 0.33 + k * 0.148
        s.box(x - 0.008, 0.85, -0.03, x + 0.008, 2.25, -0.014, "metal", "btd")
    s.quad([(-1.15, 0, -0.13), (-0.15, 0, -0.13), (-0.15, 2.25, -0.13), (-1.15, 2.25, -0.13)], "paint")
    for x0, x1 in ((-1.15, -1.06), (-0.24, -0.15), (-0.69, -0.61)):
        s.box(x0, 0, -0.13, x1, 2.25, -0.08, "paint", "bd")
    for y0, y1 in ((0, 0.16), (0.85, 0.97), (2.13, 2.25)):
        s.box(-1.15, y0, -0.13, -0.15, y1, -0.085, "paint", "blr")
    s.box(-0.34, 1.0, -0.08, -0.3, 1.16, -0.04, "metal", "b")
    s.box(0.1, 0.76, 0, 1.3, 0.85, 0.09, "plaster", "b")
    return s


def tall():
    """A renovated home: two narrow windows in deep white surrounds."""
    s = Shape()
    holes = [(-1.0, 0.5, -0.25, 2.45), (0.25, 0.5, 1.0, 2.45)]
    s.wall(-W, 0, W, H, 0, holes, "plaster", 0.16)
    for h in holes:
        s.window(*h, -0.16, rails=(1.75,), frame="paint", width=0.06)
        for x in (h[0] - 0.08, h[2]):
            s.box(x, h[1] - 0.08, 0, x + 0.08, h[3] + 0.08, 0.07, "plaster", "b")
        for y in (h[1] - 0.08, h[3]):
            s.box(h[0], y, 0, h[2], y + 0.08, 0.07, "plaster", "blr")
    return s


def shopfront(s, jamb=0.13, top=2.62):
    """The wall around a shop opening: two narrow piers and a beam."""
    s.wall(-W, 0, W, H, 0, [(-W + jamb, 0, W - jamb, top)], "plaster", 0.24)
    return -W + jamb, W - jamb, top


def folding():
    """Steel doors that fold like a paper fan, closed, with a vent strip on top."""
    s = Shape()
    x0, x1, top = shopfront(s)
    folds = 24
    step = (x1 - x0) / folds
    z = lambda k: -0.2 if k % 2 else -0.115
    for k in range(folds):
        a, b = x0 + k * step, x0 + (k + 1) * step
        s.quad([(a, 0.03, z(k)), (b, 0.03, z(k + 1)), (b, 2.3, z(k + 1)), (a, 2.3, z(k))], "paint")
    for k in range(0, folds + 1, 4):
        s.box(x0 + k * step - 0.012, 0, -0.13, x0 + k * step + 0.012, 2.3, -0.1, "paint", "btd")
    for y in (0.62, 1.32, 2.0):
        s.box(x0, y, -0.13, x1, y + 0.03, -0.106, "paint", "blr")
    s.box(x0, 2.28, -0.24, x1, 2.36, -0.06, "paint", "blr")
    s.quad([(x0, 2.36, -0.22), (x1, 2.36, -0.22), (x1, top, -0.22), (x0, top, -0.22)], "room")
    for k in range(19):
        x = x0 + (k + 0.5) * (x1 - x0) / 19
        s.box(x - 0.01, 2.36, -0.2, x + 0.01, top, -0.17, "paint", "btd")
    s.box(-0.09, 0.98, -0.11, 0.09, 1.06, -0.07, "metal", "b")
    return s


def rolling():
    """A roller door of curved steel slats."""
    s = Shape()
    x0, x1, top = shopfront(s, 0.1, 2.7)
    rows = 26
    for k in range(rows):
        y0, y1 = 0.08 + k * 2.42 / rows, 0.08 + (k + 1) * 2.42 / rows
        m = (y0 + y1) / 2
        s.quad([(x0, y0, -0.2), (x1, y0, -0.2), (x1, m, -0.165), (x0, m, -0.165)], "paint")
        s.quad([(x0, m, -0.165), (x1, m, -0.165), (x1, y1, -0.2), (x0, y1, -0.2)], "paint")
    s.box(x0, 0, -0.21, x1, 0.09, -0.13, "metal", "b")
    s.box(x0, 2.48, -0.24, x1, top, -0.03, "paint", "blrt")
    for x in (x0, x1 - 0.06):
        s.box(x, 0, -0.2, x + 0.06, 2.48, -0.12, "metal", "bt")
    s.box(-0.1, 0.32, -0.17, 0.1, 0.37, -0.14, "metal", "b")
    return s


def ajar():
    """Open for business: the doors are pushed aside and you look into the shop."""
    s = Shape()
    x0, x1, top = shopfront(s)
    s.quad([(x0, 0, -0.24), (x1, 0, -0.24), (x1, top, -0.24), (x0, top, -0.24)], "room")
    for side in (-1, 1):
        for k in range(7):
            x = side * (x1 - 0.02 - k * 0.045)
            s.box(x - 0.01, 0.02, -0.2 if k % 2 else -0.24, x + 0.01, 2.4, -0.03 if k % 2 else -0.08, "paint", "bd")
    s.box(x0, 2.4, -0.24, x1, 2.48, -0.05, "paint", "blr")
    # Goods stand right behind the threshold.
    s.box(x0 + 0.36, 0, -0.24, x0 + 1.02, 0.86, -0.02, "timber", "bd")
    s.box(x0 + 0.33, 0.86, -0.24, x0 + 1.05, 0.9, 0.0, "metal", "bd")
    return s


def store():
    """A newer shopfront: tempered glass from floor to beam in slim aluminium."""
    s = Shape()
    x0, x1, top = shopfront(s, 0.1, 2.66)
    s.box(x0, 0, -0.24, x1, 0.12, -0.06, "paint", "blr")
    s.quad([(x0, 0.12, -0.2), (x1, 0.12, -0.2), (x1, top, -0.2), (x0, top, -0.2)], "room")
    for x in (x0, -0.5, 0.44, x1 - 0.06):
        s.box(x, 0.12, -0.2, x + 0.06, top, -0.12, "paint", "btd")
    for y in (2.12, top - 0.07):
        s.box(x0, y, -0.2, x1, y + 0.07, -0.13, "paint", "blr")
    s.box(0.36, 0.95, -0.13, 0.39, 1.45, -0.08, "metal", "b")
    return s


def grid():
    """The upper floor most shop houses here have: aluminium from wall to wall, small lights on top."""
    s = Shape()
    x0, x1, y0, y1 = -W + 0.16, W - 0.16, 0.92, 2.5
    s.wall(-W, 0, W, H, 0, [(x0, y0, x1, y1)], "plaster", 0.18)
    bars = [x0 + (x1 - x0) * k / 4 for k in (1, 2, 3)]
    s.window(x0, y0, x1, y1, -0.18, bars=bars, rails=(2.06,), frame="paint", width=0.055, proud=0.06)
    # Two lights slide or tilt, so they carry a second frame.
    for k in (0, 2):
        a, b = x0 + (x1 - x0) * k / 4 + 0.05, x0 + (x1 - x0) * (k + 1) / 4 - 0.05
        s.box(a, y0 + 0.05, -0.18, a + 0.035, 2.03, -0.13, "paint", "btd")
        s.box(b - 0.035, y0 + 0.05, -0.18, b, 2.03, -0.13, "paint", "btd")
    s.box(x0 - 0.06, y0 - 0.07, 0, x1 + 0.06, y0, 0.09, "plaster", "b")
    return s


def nako():
    """Glass louvres in timber frames under a thin concrete hood."""
    s = Shape()
    spans = [(-1.2, -0.44), (-0.38, 0.38), (0.44, 1.2)]
    s.wall(-W, 0, W, H, 0, [(-1.26, 0.9, 1.26, 2.36)], "plaster", 0.18)
    s.quad([(-1.26, 0.9, -0.18), (1.26, 0.9, -0.18), (1.26, 2.36, -0.18), (-1.26, 2.36, -0.18)], "glass")
    for a, b in spans:
        for x in (a - 0.03, b - 0.03):
            s.box(x, 0.9, -0.18, x + 0.06, 2.36, -0.07, "paint", "btd")
        for k in range(10):
            y = 0.98 + k * 0.135
            s.quad([(a + 0.03, y, -0.09), (b - 0.03, y, -0.09), (b - 0.03, y + 0.125, -0.15), (a + 0.03, y + 0.125, -0.15)], "glass")
    for y in (0.9, 2.3):
        s.box(-1.26, y, -0.18, 1.26, y + 0.06, -0.06, "paint", "blr")
    s.box(-1.42, 2.44, 0, 1.42, 2.53, 0.42, "plaster", "b")
    s.box(-1.32, 0.82, 0, 1.32, 0.9, 0.08, "plaster", "b")
    return s


def pair():
    """Two casements in raised plaster surrounds, as on houses of the fifties."""
    s = Shape()
    holes = [(-1.12, 0.85, -0.18, 2.3), (0.18, 0.85, 1.12, 2.3)]
    s.wall(-W, 0, W, H, 0, holes, "plaster", 0.18)
    for x0, y0, x1, y1 in holes:
        s.window(x0, y0, x1, y1, -0.18, bars=((x0 + x1) / 2,), rails=(1.88,), frame="paint", width=0.08, proud=0.09)
        s.box(x0 - 0.1, y1, 0, x1 + 0.1, y1 + 0.1, 0.05, "plaster", "b")
        for x in (x0 - 0.1, x1):
            s.box(x, y0, 0, x + 0.1, y1, 0.05, "plaster", "btd")
        s.box(x0 - 0.14, y0 - 0.09, 0, x1 + 0.14, y0, 0.1, "plaster", "b")
    s.box(-W, 2.6, 0, W, 2.68, 0.55, "plaster", "b")
    return s


def louvred(s, x0, y0, x1, y1, z, slant=1):
    """One leaf of a louvred shutter."""
    r = 0.06
    s.box(x0, y0, z, x0 + r, y1, z + 0.045, "paint", "b")
    s.box(x1 - r, y0, z, x1, y1, z + 0.045, "paint", "b")
    for y in (y0, (y0 + y1) / 2 - r / 2, y1 - r):
        s.box(x0 + r, y, z, x1 - r, y + r, z + 0.045, "paint", "blr")
    count = int((y1 - y0 - 0.1) / 0.075)
    for k in range(count):
        y = y0 + 0.06 + k * (y1 - y0 - 0.12) / count
        s.quad([(x0 + r, y, z + 0.04), (x1 - r, y, z + 0.04), (x1 - r, y + 0.085, z + 0.004), (x0 + r, y + 0.085, z + 0.004)], "paint")


def krepyak():
    """Colonial window: tall glass doors with louvred shutters folded back on the wall."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-0.62, 0.55, 0.62, 2.5)], "plaster", 0.22)
    s.window(-0.62, 0.55, 0.62, 2.5, -0.22, bars=(0,), rails=(1.0, 2.05), frame="paint", width=0.08, proud=0.08)
    louvred(s, -1.27, 0.55, -0.65, 2.46, 0.015)
    louvred(s, 0.65, 0.55, 1.27, 2.46, 0.015)
    s.box(-0.72, 0.47, 0, 0.72, 0.55, 0.1, "plaster", "b")
    s.box(-0.72, 2.5, 0, 0.72, 2.6, 0.08, "plaster", "b")
    return s


def shut():
    """The same shutters, closed against the sun, in a row of three narrow openings."""
    s = Shape()
    holes = [(-1.3, 0.6, -0.5, 2.42), (-0.4, 0.6, 0.4, 2.42), (0.5, 0.6, 1.3, 2.42)]
    s.wall(-W, 0, W, H, 0, holes, "plaster", 0.12)
    for x0, y0, x1, y1 in holes:
        m = (x0 + x1) / 2
        louvred(s, x0, y0, m - 0.005, y1, -0.11)
        louvred(s, m + 0.005, y0, x1, y1, -0.11)
    s.box(-1.4, 0.52, 0, 1.4, 0.6, 0.08, "plaster", "b")
    s.box(-W, 2.62, 0, W, 2.7, 0.38, "plaster", "b")
    return s


def strip():
    """Modernist band of 1935: a long low window between two sharp concrete lips."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-W, 1.15, W, 2.25)], "plaster", 0.2)
    s.window(-W, 1.15, W, 2.25, -0.2, bars=(-0.9, -0.3, 0.3, 0.9), rails=(1.88,), frame="paint", width=0.05)
    s.box(-W, 2.25, 0, W, 2.37, 0.62, "plaster", "blr")
    s.box(-W, 1.03, 0, W, 1.15, 0.14, "plaster", "blr")
    s.box(-W, 0.42, 0, W, 0.47, 0.03, "plaster", "blr")
    return s


def roster():
    """Breeze blocks: a wall of square holes that lets the wind through."""
    s = Shape()
    x0, x1, y0, y1, n, m = -1.2, 1.2, 0.75, 2.55, 9, 7
    dx, dy, r = (x1 - x0) / n, (y1 - y0) / m, 0.028
    holes = [(x0 + i * dx + r, y0 + j * dy + r, x0 + (i + 1) * dx - r, y0 + (j + 1) * dy - r) for i in range(n) for j in range(m)]
    s.wall(-W, 0, W, H, 0, holes, "plaster", 0.12)
    s.quad([(x0, y0, -0.16), (x1, y0, -0.16), (x1, y1, -0.16), (x0, y1, -0.16)], "metal")
    s.box(-1.3, y1 + 0.02, 0, 1.3, y1 + 0.1, 0.3, "plaster", "b")
    return s


def panel():
    """Old front hidden behind ribbed metal sheets, the usual quick renovation."""
    s = Shape()
    ribs = 20
    step = 2 * W / ribs
    for k in range(ribs):
        a = -W + k * step
        for u0, u1, z0, z1 in ((0, 0.3, 0.05, 0.05), (0.3, 0.42, 0.05, 0.015), (0.42, 0.88, 0.015, 0.015), (0.88, 1, 0.015, 0.05)):
            s.quad([(a + u0 * step, 0, z0), (a + u1 * step, 0, z1), (a + u1 * step, H, z1), (a + u0 * step, H, z0)], "paint")
    s.box(-W, 0, 0, W, 0.07, 0.08, "metal", "blr")
    s.box(-W, 2.93, 0, W, H, 0.08, "metal", "blr")
    return s


def terrace():
    """An upper floor set back behind a concrete balustrade."""
    s = Shape()
    s.wall(-W, 0, W, H, 0, [(-W + 0.12, 0.95, W - 0.12, 2.6)], "plaster", 0.25)
    s.quad([(-W + 0.12, 0.95, -0.25), (W - 0.12, 0.95, -0.25), (W - 0.12, 2.6, -0.25), (-W + 0.12, 2.6, -0.25)], "plaster")
    s.window(-0.95, 0.95, -0.05, 2.3, -0.245, bars=(-0.5,), frame="paint", width=0.07, proud=0.05)
    s.window(0.3, 1.1, 1.15, 2.3, -0.245, bars=(0.72,), frame="paint", width=0.07, proud=0.05)
    for k in range(9):
        x = -W + 0.3 + k * 0.3
        s.box(x - 0.045, 0.2, 0, x + 0.045, 0.86, 0.06, "plaster", "b")
    s.box(-W, 0.86, 0, W, 0.97, 0.12, "plaster", "blr")
    s.box(-W, 0.1, 0, W, 0.2, 0.08, "plaster", "blr")
    return s


def arch():
    """A pointed window for prayer rooms."""
    s = Shape()
    pts = [(0.62, 0.7), (0.62, 1.75), (0.5, 2.15), (0.28, 2.45), (0, 2.68), (-0.28, 2.45), (-0.5, 2.15), (-0.62, 1.75), (-0.62, 0.7)]
    s.quad([(-W, 0, 0), (W, 0, 0), (W, 0.7, 0), (-W, 0.7, 0)], "plaster")
    rim = [(W, 0.7), (W, 1.75), (W, 2.4), (W, H), (0, H), (-W, H), (-W, 2.4), (-W, 1.75), (-W, 0.7)]
    for (a, b), (c, d) in zip(zip(pts, rim), zip(pts[1:], rim[1:])):
        s.quad([(*a, 0), (*b, 0), (*d, 0), (*c, 0)], "plaster")
        s.quad([(*a, 0), (*c, 0), (*c, -0.2), (*a, -0.2)], "plaster")
    s.quad([(x, y, -0.2) for x, y in pts], "glass")
    for x in (-0.62, -0.03, 0.56):
        s.box(x, 0.7, -0.2, x + 0.06, 2.6 if abs(x) < 0.1 else 1.8, -0.13, "paint", "btd")
    for y in (0.7, 1.7):
        s.box(-0.62, y, -0.2, 0.62, y + 0.06, -0.14, "paint", "blr")
    s.box(-0.75, 0.6, 0, 0.75, 0.7, 0.1, "plaster", "b")
    return s


PIECES = (folding, rolling, ajar, store, front, grid, nako, pair, krepyak, shut, strip, roster, panel, terrace, arch, casement, tall,
          curtain, ribbon, slot, balcony, fins, lobby, loggia, glassbay, slit, eyebrow, loft, slab, coping, post)
pieces = [f().object(f.__name__) for f in PIECES]


# ---- Tugu, in the middle of its lily pond ----
# The pond and the drum are as wide as on the map. Heights are measured from the
# owner's photographs against the width of the pond, so they are estimates.

def tugu():
    r = random.Random(3)
    s = Shape()
    # The water lies half a metre below the path; the game leaves the ground open here.
    s.spin([(0, -0.5), (27.3, -0.5)][::-1], "water", sides=72)
    s.spin([(27.2, 0.05), (27.2, -1)], "stone-light", sides=72)
    s.spin([(27.65, 0.0), (27.65, 0.1), (27.2, 0.1)], "stone-light", sides=72)
    s.spin([(7.5, -1), (7.4, 0.65), (7.6, 0.7), (7.6, 0.85), (7.3, 0.95), (5.5, 1.0)], "stone", sides=56)
    for k in range(5):
        q, y = 5.6 - k * 0.62, 1.0 + k * 0.33
        s.spin([(q, y), (q, y + 0.33), (q - 0.62, y + 0.33)], "stone", sides=48)
    s.spin([(2.55, 2.65), (0, 2.65)], "stone", sides=48)
    # Short piers around the drum.
    for k in range(28):
        a = k * math.tau / 28
        c, d = math.sin(a), math.cos(a)
        x, z, w = c * 7.52, d * 7.52, 0.16
        s.quad([(x - d * w + c * 0.1, -0.6, z + c * w + d * 0.1), (x + d * w + c * 0.1, -0.6, z - c * w + d * 0.1), (x + d * w + c * 0.1, 0.66, z - c * w + d * 0.1), (x - d * w + c * 0.1, 0.66, z + c * w + d * 0.1)], "stone-light")
    for half, y0, y1 in ((1.75, 2.65, 2.95), (1.45, 2.95, 3.25), (1.2, 3.25, 3.5)):
        s.box(-half, y0, -half, half, y1, half, "stone", "d")
    # Bronze reliefs on four sides, between gold mouldings.
    s.box(-0.98, 3.5, -0.98, 0.98, 4.3, 0.98, "copper", "td")
    for y in (3.5, 4.24):
        s.box(-1.04, y, -1.04, 1.04, y + 0.08, 1.04, "gold")
    for side in range(4):
        for k in range(7):
            x, h, t = -0.78 + k * 0.26, r.uniform(0.38, 0.55), r.uniform(0.02, 0.05)
            a = side * math.pi / 2
            p = lambda u, y, w: (u * math.cos(a) + w * math.sin(a), y, -u * math.sin(a) + w * math.cos(a))
            s.quad([p(x - 0.08, 3.6, 0.985 + t), p(x + 0.08, 3.6, 0.985 + t), p(x + 0.05, 3.6 + h, 0.985 + t), p(x - 0.05, 3.6 + h, 0.985 + t)], "gold" if k % 3 == 1 else "copper")
    s.box(-1.1, 4.32, -1.1, 1.1, 4.46, 1.1, "stone")
    # The shaft is a bundle of eight black stems around a golden spear.
    n = 48
    ring = lambda q, y: [(q * (0.8 + 0.2 * abs(math.cos(4 * k * math.tau / n))) * math.sin(k * math.tau / n), y, q * (0.8 + 0.2 * abs(math.cos(4 * k * math.tau / n))) * math.cos(k * math.tau / n)) for k in range(n)]
    rows = [ring(0.86, 4.46), ring(0.8, 6.2), ring(0.72, 8.0), ring(0.62, 9.5)]
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            s.quad([a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]], "stone")
    for k in range(8):
        a = (k + 0.0) * math.tau / 8
        s.spin([(0.2, 9.4), (0.17, 9.75 + (k % 2) * 0.2), (0, 10.15 + (k % 2) * 0.25)], "stone", 0.43 * math.sin(a), 0.43 * math.cos(a), 8)
    s.spin([(0.34, 9.6), (0.36, 10.1), (0.4, 10.35), (0.3, 10.8), (0.14, 11.2), (0, 11.6)], "gold", sides=10)
    # A narrow dark bridge from the ring path to the drum.
    s.box(7.2, -0.75, -0.85, 27.4, 0.02, 0.85, "stone", "d")
    for side in (-0.85, 0.75):
        s.box(7.3, 0.02, side, 27.0, 0.42, side + 0.1, "stone", "d")
    # Leaves, thinner towards the rim, and a few flowers.
    for _ in range(760):
        a, d = r.random() * math.tau, math.sqrt(r.uniform(8.2 ** 2, 26.7 ** 2))
        x, z, size, t = d * math.sin(a), d * math.cos(a), r.uniform(0.28, 0.66), r.random() * math.tau
        if abs(z) < 1.4 and x > 0 or r.random() < 0.35 * math.sin(a * 3 + d * 0.3):
            continue
        y = -0.48 + r.random() * 0.05
        s.quad([(x + size * math.sin(t + k * 0.72), y, z + size * math.cos(t + k * 0.72)) for k in range(9)], "leaf")
        if r.random() < 0.09:
            for k in range(6):
                b = k * math.tau / 6
                p = lambda q0, h, o: (x + q0 * math.sin(b + o), -0.4 + h, z + q0 * math.cos(b + o))
                s.quad([p(0.02, 0, 0), p(0.11, 0.1, -0.4), p(0.2, 0.26, 0), p(0.11, 0.1, 0.4)], "bloom")
    return s


# ---- City hall: wings bent towards the Tugu, and three roofs stacked over the middle ----
# The outline follows the map. Heights are measured from the owner's photographs.

def city_hall():
    s = Shape()
    WALL = "wall-lit"

    def place(part, p0, p1, up=0.0):
        """Sets a part drawn along x, facing the viewer, on the line from p0 to p1."""
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        c, d = (p1[0] - p0[0]) / long, (p1[1] - p0[1]) / long
        base = len(s.verts)
        for x, my, y in part.verts:
            u, w = x, -my
            s.verts.append((p0[0] + c * u - d * w, -(p0[1] + d * u + c * w), y + up))
        s.faces += [tuple(i + base for i in f) for f in part.faces]
        s.materials += part.materials

    def wing(p0, p1, depth, floors, bays, rise, inner=0.0, outer=0.0):
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        top = 9.6 if floors == 2 else 4.9
        part = Shape()
        gap = long / bays
        holes, lights = [], []
        for k in range(bays):
            c = (k + 0.5) * gap
            for q in (-1, 1):
                holes.append((c + q * gap * 0.24 - 0.62, 1.5, c + q * gap * 0.24 + 0.62, 3.75))
            if floors == 2:
                lights.append((c - 1.85, 6.35, c + 1.85, 8.25))
        part.wall(0, 0.6, long, top, 0, holes + lights, WALL, 0.28)
        for h in holes:
            part.window(*h, -0.28, bars=((h[0] + h[2]) / 2,), rails=(3.0,), frame="timber-dark", width=0.12)
            part.box(h[0] - 0.1, h[1] - 0.12, 0, h[2] + 0.1, h[1], 0.12, WALL, "b")
        for h in lights:
            step = (h[2] - h[0]) / 6
            part.window(*h, -0.28, bars=tuple(h[0] + step * k for k in range(1, 6)), rails=(7.7,), frame="timber-dark", width=0.08)
            for k in (1, 2):
                part.box(h[0] + step * 2 * k - 0.11, h[1], -0.24, h[0] + step * 2 * k + 0.11, h[3], 0.02, WALL, "b")
            part.box(h[0] - 0.15, h[1] - 0.14, 0, h[2] + 0.15, h[1], 0.14, WALL, "b")
        part.box(0, 0, 0, long, 0.6, 0.1, "wall-base", "b")
        if floors == 2:
            # The ledge between the floors, and flat piers above it.
            part.box(0, 4.75, 0, long, 5.0, 0.55, WALL, "b")
            part.box(0, 5.0, 0, long, 5.55, 0.2, WALL, "b")
            for k in range(bays + 1):
                x = min(long - 0.35, max(0.35, k * gap))
                part.box(x - 0.35, 5.0, 0, x + 0.35, top - 0.5, 0.42, WALL, "b")
                part.box(x - 0.28, 0.6, 0, x + 0.28, 4.75, 0.16, WALL, "b")
        part.box(0, top - 0.5, 0, long, top, 0.5, WALL, "b")
        # Ends and back.
        for x, sign in ((0, -1), (long, 1)):
            if floors == 2 and (outer if sign > 0 else inner) == 0:
                open_end(x, sign, depth, top, p0, p1)
                continue
            c = [(x, 0, 0), (x, 0, -depth), (x, top, -depth), (x, top, 0)]
            part.quad(c if sign > 0 else c[::-1], WALL)
            for k in range(3):
                z = -depth * (k + 0.5) / 3
                for y0, y1 in ((1.5, 3.75), (6.35, 8.25))[:floors]:
                    q = x + sign * 0.03
                    pane = [(q, y0, z + 0.7), (q, y0, z - 0.7), (q, y1, z - 0.7), (q, y1, z + 0.7)]
                    part.quad(pane if sign > 0 else pane[::-1], "glass")
        part.quad([(long, 0, -depth), (0, 0, -depth), (0, top, -depth), (long, top, -depth)], WALL)
        for k in range(bays):
            c = (k + 0.5) * gap
            for y0, y1 in ((1.5, 3.75), (6.35, 8.25))[:floors]:
                part.quad([(c + 0.9, y0, -depth - 0.03), (c - 0.9, y0, -depth - 0.03), (c - 0.9, y1, -depth - 0.03), (c + 0.9, y1, -depth - 0.03)], "glass")
        tiled(part, -inner, -depth, long + outer, 0, top, rise, 1.35)
        place(part, p0, p1)
        return top

    def tiled(part, x0, z0, x1, z1, y, rise, over):
        """A hipped roof with caps along its edges, a deep white eave and a knob at each end."""
        part.hip(x0, z0, x1, z1, y, rise, "roof-tile", over)
        x0, z0, x1, z1 = x0 - over, z0 - over, x1 + over, z1 + over
        part.box(x0 - 0.05, y - 0.42, z0 - 0.05, x1 + 0.05, y - 0.02, z1 + 0.05, WALL, "t")
        inset, m, top = min(x1 - x0, z1 - z0) / 2, (z0 + z1) / 2, y + rise
        a, b = ((x0 + inset, top, m), (x1 - inset, top, m)) if x1 - x0 >= z1 - z0 else (((x0 + x1) / 2, top, z0 + inset), ((x0 + x1) / 2, top, z1 - inset))
        near, far = ((x0, z0), (x0, z1)), ((x1, z0), (x1, z1))
        if x1 - x0 < z1 - z0:
            near, far = ((x0, z0), (x1, z0)), ((x0, z1), (x1, z1))
        for end, corners in ((a, near), (b, far)):
            for cx, cz in corners:
                cap(part, (cx, y, cz), end)
        cap(part, a, b)
        for x, _, z in (a, b):
            part.spin([(0.2, top), (0.26, top + 0.28), (0.12, top + 0.42), (0.17, top + 0.58), (0.03, top + 1.0), (0, top + 1.02)], "roof-tile", x, z, 8)

    def cap(part, a, b, w=0.13, h=0.13):
        """A row of ridge tiles from a to b."""
        dx, dz = b[0] - a[0], b[2] - a[2]
        d = math.hypot(dx, dz) or 1
        nx, nz = -dz / d * w, dx / d * w
        low = [(a[0] - nx, a[1], a[2] - nz), (b[0] - nx, b[1], b[2] - nz), (b[0] + nx, b[1], b[2] + nz), (a[0] + nx, a[1], a[2] + nz)]
        up = [(x, y + h, z) for x, y, z in low]
        for q in ([up[3], up[2], up[1], up[0]], [low[3], low[2], up[2], up[3]], [low[1], low[0], up[0], up[1]]):
            part.quad(q, "roof-dark")

    def open_end(x, sign, depth, top, p0, p1):
        """The tip of a wing: plain below, upstairs a deep gallery behind thick columns."""
        end = Shape()
        lights = [(depth * (k + 0.5) / 4 - 0.55, 1.5, depth * (k + 0.5) / 4 + 0.55, 3.75) for k in range(4)]
        end.wall(0, 0, depth, top, 0, [(0.9, 5.75, depth - 0.9, 8.75), *lights], WALL, 0.28)
        for h in lights:
            end.window(*h, -0.28, bars=((h[0] + h[2]) / 2,), rails=(3.0,), frame="timber-dark", width=0.09)
        deep = -2.1
        end.quad([(0.9, 5.75, -0.28), (depth - 0.9, 5.75, -0.28), (depth - 0.9, 5.75, deep), (0.9, 5.75, deep)], "stone-light")
        end.quad([(0.9, 8.75, deep), (depth - 0.9, 8.75, deep), (depth - 0.9, 8.75, -0.28), (0.9, 8.75, -0.28)], WALL)
        end.quad([(0.9, 5.75, deep), (0.9, 5.75, -0.28), (0.9, 8.75, -0.28), (0.9, 8.75, deep)][::-1], WALL)
        end.quad([(depth - 0.9, 5.75, -0.28), (depth - 0.9, 5.75, deep), (depth - 0.9, 8.75, deep), (depth - 0.9, 8.75, -0.28)][::-1], WALL)
        end.quad([(0.9, 5.75, deep), (depth - 0.9, 5.75, deep), (depth - 0.9, 8.75, deep), (0.9, 8.75, deep)], WALL)
        for k in range(4):
            c = 0.9 + (depth - 1.8) * (k + 0.5) / 4
            end.window(c - 0.75, 5.85, c + 0.75, 8.1, deep + 0.02, bars=(c,), rails=(7.4,), frame="timber-dark", width=0.09)
        for k in range(1, 7):
            c = 0.9 + (depth - 1.8) * k / 7
            end.box(c - 0.24, 5.75, -0.5, c + 0.24, 8.75, -0.02, WALL, "td")
        end.box(0, 4.75, 0, depth, 5.0, 0.55, WALL, "b")
        end.box(0, 5.0, 0, depth, 5.75, 0.2, WALL, "b")
        end.box(0, top - 0.5, 0, depth, top, 0.5, WALL, "b")
        end.box(0, 0, 0, depth, 0.6, 0.1, "wall-base", "b")
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        u, v = ((p1[0] - p0[0]) / long, (p1[1] - p0[1]) / long)
        at = lambda along, out: (p0[0] + u * along - v * out, p0[1] + v * along + u * out)
        # Seen from outside, the wall runs from the front to the back on the right-hand tip.
        a, b = at(x, 0), at(x, -depth)
        place(end, *((a, b) if sign > 0 else (b, a)))

    def bay(p0, p1, middle):
        """The round bay on the ground floor, under a ledge of its own."""
        long = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        u, v = ((p1[0] - p0[0]) / long, (p1[1] - p0[1]) / long)
        at = lambda along, out: (p0[0] + u * along - v * out, p0[1] + v * along + u * out)
        line = [(-3.3, 0), (-2.5, 0.85), (-1.15, 1.35), (1.15, 1.35), (2.5, 0.85), (3.3, 0)]
        for (a, b), (c, d) in zip(line, line[1:]):
            q0, q1 = at(middle + a, b), at(middle + c, d)
            wide = math.hypot(c - a, d - b)
            part = Shape()
            half = min(0.75, wide / 2 - 0.26)
            holes = [(wide / 2 - half, 1.5, wide / 2 + half, 3.85)] if wide > 1.3 else []
            part.wall(0, 0, wide, 4.75, 0, holes, WALL, 0.24)
            for h in holes:
                part.window(*h, -0.24, bars=((h[0] + h[2]) / 2,), rails=(3.1,), frame="timber-dark", width=0.09)
                part.box(h[0] - 0.1, h[1] - 0.12, 0, h[2] + 0.1, h[1], 0.1, WALL, "b")
            part.box(0, 0, 0, wide, 0.6, 0.1, "wall-base", "b")
            for x in (0, wide):
                part.box(x - 0.16, 0.6, -0.1, x + 0.16, 4.75, 0.1, WALL, "b")
            place(part, q0, q1)
        for grow, y0, y1 in ((1.12, 4.6, 4.78), (1.24, 4.78, 5.02)):
            rim = [at(middle + a * grow, b * grow + (0.35 if b else 0)) for a, b in line]
            s.quad([(x, y1, z) for x, z in rim], WALL)
            s.quad([(x, y0, z) for x, z in rim][::-1], WALL)
            for (a, b), (c, d) in zip(rim, rim[1:]):
                s.quad([(a, y0, b), (c, y0, d), (c, y1, d), (a, y1, b)], WALL)

    # Front wings, lower offices behind their tips, and the row that closes the yard.
    wing((9.0, 16.1), (31.4, 24.7), 14.5, 2, 4, 6.0, inner=4)
    wing((-33.0, 24.9), (-9.6, 16.1), 14.5, 2, 4, 6.0, outer=4)
    wing((32.0, 22.3), (51, -6.5), 13, 1, 6, 4.2)
    wing((-52, -6.5), (-33.8, 22.6), 13, 1, 6, 4.2)
    wing((50.0, -7.5), (12, -28.5), 8, 1, 7, 3.0)
    wing((-12, -28.5), (-51, -7.5), 8, 1, 7, 3.0)

    bay((9.0, 16.1), (31.4, 24.7), 19.6)
    bay((-33.0, 24.9), (-9.6, 16.1), 4.4)

    # The middle, taller than the wings.
    high = 12.6
    s.box(-9.4, 0, 1.0, 9.4, high, 18, WALL, "td")
    for x in (-9.4, 9.4):
        s.box(x - 0.45, 0, 17.6, x + 0.45, high, 18.35, WALL, "d")
    s.box(-9.7, high - 0.7, 0.7, 9.7, high, 18.4, WALL)
    for x in (-8, 8):
        s.box(x - 0.8, 0, 18, x + 0.8, 0.6, 18.1, "wall-base", "b")
    cz = 9.5

    def skirt(half_x, half_z, y, inset, rise):
        """A roof cut off where the next one begins."""
        # It climbs slowly at the eave and faster above, and its corners lift a little.
        def ring(t):
            x, z, up = half_x - inset * t, half_z - inset * t, y + rise * (0.62 * t + 0.38 * t * t)
            lift = 0.28 * (1 - t) ** 2
            out = []
            for (ax, az), (bx, bz) in zip(((-x, z), (x, z), (x, -z), (-x, -z)), ((x, z), (x, -z), (-x, -z), (-x, z))):
                for k in range(6):
                    q = k / 6
                    out.append((ax + (bx - ax) * q, up + lift * abs(2 * q - 1) ** 4, cz + az + (bz - az) * q))
            return out
        rings = [ring(t) for t in (0, 0.3, 0.65, 1)]
        for low, up in zip(rings, rings[1:]):
            for k in range(24):
                j = (k + 1) % 24
                s.quad([low[k], low[j], up[j], up[k]], "roof-tile")
            for k in range(0, 24, 6):
                cap(s, low[k], up[k])
        # A white board under the edge of the tiles.
        for k in range(24):
            j = (k + 1) % 24
            (ax, ay, az), (bx, by, bz) = rings[0][k], rings[0][j]
            s.quad([(ax, ay - 0.28, az), (bx, by - 0.28, bz), (bx, by, bz), (ax, ay, az)], WALL)
        s.box(-half_x + 0.05, y - 0.12, cz - half_z + 0.05, half_x - 0.05, y + 0.02, cz + half_z - 0.05, WALL, "tflrb")
        return half_x - inset, half_z - inset, y + rise

    w, d, y = skirt(11.2, 10.4, high, 4.0, 2.3)
    s.box(-w, y - 0.6, cz - d, w, y + 0.45, cz + d, "timber", "td")
    w, d, y = skirt(w + 0.75, d + 0.75, y + 0.45, 3.5, 2.1)
    s.box(-w, y - 0.6, cz - d, w, y + 0.4, cz + d, "timber", "td")
    tiled(s, -w, cz - d, w, cz + d, y + 0.4, 2.7, 0.75)
    # Ridge caps along the hips read as pale lines from the street.

    # The porch: four columns, a balcony with a sign, four columns, and a roof of its own.
    for x in (-5.9, -2.1, 2.1, 5.9):
        s.box(x - 0.42, 0.3, 21.8, x + 0.42, 4.2, 22.64, WALL, "d")
        s.box(x - 0.5, 0.3, 21.72, x + 0.5, 0.7, 22.72, WALL, "d")
        s.box(x - 0.34, 5.9, 21.9, x + 0.34, 8.9, 22.56, WALL, "d")
    for x in (-5.9, 5.9):
        s.box(x - 0.42, 0.3, 18, x + 0.42, 4.2, 18.4, WALL, "d")
    s.box(-6.9, 4.2, 18, 6.9, 4.9, 23.1, WALL)
    s.box(-6.9, 8.9, 18, 6.9, 9.9, 23.2, WALL)
    s.box(-7.2, 9.7, 18, 7.2, 9.95, 23.5, WALL)
    tiled(s, -6.9, 18, 6.9, 23.1, 9.95, 2.0, 0.7)
    # A plain green shield above the board; the city's own arms are not copied.
    for grow, z, paint in ((1.0, 23.22, "wall-white"), (0.82, 23.24, "army-green")):
        s.quad([(x * grow, 6.55 + y * grow, z) for x, y in ((-0.5, 0.35), (-0.42, -0.3), (0, -0.62), (0.42, -0.3), (0.5, 0.35), (0, 0.6))], paint)
    s.box(-0.06, 5.85, 23.05, 0.06, 6.3, 23.2, "metal")
    # Balcony rail of thin black bars, with the board in the middle.
    for x0, x1 in ((-6.6, -3.2), (3.2, 6.6)):
        s.box(x0, 5.85, 22.7, x1, 5.93, 22.8, "metal")
        for k in range(12):
            x = x0 + 0.1 + k * (x1 - x0 - 0.2) / 11
            s.box(x - 0.02, 4.9, 22.73, x + 0.02, 5.85, 22.77, "metal", "td")
    s.box(-3.3, 4.75, 22.95, 3.3, 5.85, 23.2, "stone")
    # Doors in the wall behind the columns.
    for y0, y1, xs, half in ((0.6, 3.6, (-4, 0, 4), 1.15), (5.3, 8.2, (-4, 0, 4), 1.0)):
        for x in xs:
            s.window(x - half, y0, x + half, y1, 18.03, bars=(x,), rails=(y1 - 0.7,), frame="timber", width=0.12)
    for k in range(3):
        s.box(-7.2, 0, 18, 7.2, 0.3 - k * 0.1, 23.2 + k * 0.45, "stone-light", "db")
    return s


# ---- The cathedral on Jalan Ijen ----
# Drawn after five photographs. One newspaper gives its towers 33 metres; every other
# height and width follows from the photographs with that as the measure.

def cathedral():
    s = Shape()
    PINK, WHITE, DARK = "wall-pink", "wall-white", "roof-slate"
    back = -34.0

    def disc(x, y, z, q, material, sides=24, turn=0.0):
        s.quad([(x + q * math.cos(k * math.tau / sides + turn), y + q * math.sin(k * math.tau / sides + turn), z) for k in range(sides)], material)

    def hoop(x, y, z, q0, q1, material, sides=24, turn=0.0):
        for k in range(sides):
            a, b = k * math.tau / sides + turn, (k + 1) * math.tau / sides + turn
            s.quad([(x + q0 * math.cos(a), y + q0 * math.sin(a), z), (x + q1 * math.cos(a), y + q1 * math.sin(a), z), (x + q1 * math.cos(b), y + q1 * math.sin(b), z), (x + q0 * math.cos(b), y + q0 * math.sin(b), z)], material)

    # Nave: a steep dark roof that comes down low, over side aisles with fins.
    ridge, eave, half = 20.5, 7.2, 9.4
    s.box(-half, 0, back, half, eave - 1.2, -2, WHITE, "td")
    for side in (-1, 1):
        a, b, c, d = (side * 9.9, eave - 1.6, back), (side * 9.9, eave - 1.6, -1), (0, ridge, -1), (0, ridge, back)
        s.quad([b, a, d, c] if side > 0 else [a, b, c, d], DARK)
        for k in range(8):
            z = -4.4 - k * 3.9
            # A stepped fin, then a tall window in the bay behind it.
            for out, y in ((11.3, 3.2), (10.7, 5.0), (10.1, 7.0)):
                x0, x1 = sorted((side * 8.6, side * out))
                s.box(x0, 0, z - 0.28, x1, y, z + 0.28, WHITE, "d")
            if k < 7:
                for q in (-0.75, 0.75):
                    pane = [(side * (half + 0.03), 1.6, z - 1.95 + q + 0.45), (side * (half + 0.03), 1.6, z - 1.95 + q - 0.45), (side * (half + 0.03), 4.9, z - 1.95 + q - 0.45), (side * (half + 0.03), 4.9, z - 1.95 + q + 0.45)]
                    s.quad(pane if side > 0 else pane[::-1], "glass")
    s.quad([(half, 0, back), (-half, 0, back), (-half, eave - 1.2, back), (0, ridge - 0.5, back), (half, eave - 1.2, back)], WHITE)

    # Front wall between the towers, up to its white-edged gable.
    w = 6.9
    s.box(-w, 0, -2, w, 14.6, 0, PINK, "td")
    s.quad([(-w, 14.6, 0), (w, 14.6, 0), (0, 22.6, 0)], WHITE)
    s.quad([(w, 14.6, -2), (-w, 14.6, -2), (0, 22.6, -2)], WHITE)
    for side in (-1, 1):
        a, b = (side * (w + 0.4), 14.1), (0, 22.9)
        for z0, z1 in ((0.18, -2.2),):
            top = [(a[0], a[1] + 0.35, z0), (a[0], a[1] + 0.35, z1), (0, b[1] + 0.35, z1), (0, b[1] + 0.35, z0)]
            s.quad(top if side > 0 else top[::-1], WHITE)
        face = [(a[0], a[1] - 0.25, 0.18), (a[0], a[1] + 0.35, 0.18), (0, b[1] + 0.35, 0.18), (0, b[1] - 0.45, 0.18)]
        s.quad(face if side > 0 else face[::-1], WHITE)
    # The white disc with a star window and six round ones.
    disc(0, 15.2, 0.05, 4.15, WHITE, 40)
    hoop(0, 15.2, 0.12, 4.0, 4.25, WHITE, 40)
    disc(0, 15.2, 0.1, 1.45, "glass", 8, math.pi / 8)
    hoop(0, 15.2, 0.2, 1.35, 1.6, "wall-base", 8, math.pi / 8)
    for turn in (0, math.pi / 4):
        hoop(0, 15.2, 0.17, 0.98, 1.1, WHITE, 4, turn)
    for k in range(6):
        a = math.pi / 6 + k * math.pi / 3
        x, y = 2.85 * math.cos(a), 15.2 + 2.85 * math.sin(a)
        disc(x, y, 0.1, 0.56, "glass", 8, math.pi / 8)
        hoop(x, y, 0.16, 0.52, 0.68, "wall-base", 8, math.pi / 8)
        s.box(x - 0.04, y - 0.5, 0.1, x + 0.04, y + 0.5, 0.17, WHITE, "b")
        s.box(x - 0.5, y - 0.04, 0.1, x + 0.5, y + 0.04, 0.17, WHITE, "b")
    # Red cross in the point of the gable.
    s.box(-0.2, 19.7, 0.1, 0.2, 21.5, 0.25, "letters-red")
    s.box(-0.65, 20.65, 0.1, 0.65, 21.0, 0.25, "letters-red")
    # Seven arches under zigzag hoods, on a white ledge.
    s.box(-w, 7.0, 0, w, 7.55, 2.9, WHITE)
    s.box(-w, 7.55, 2.6, w, 8.25, 2.85, WHITE)
    s.box(-w + 0.1, 7.55, 0, w - 0.1, 10.0, 0.35, WHITE, "db")
    for k in range(7):
        x = -5.4 + k * 1.8
        arch(s, x, 7.75, 0.56, 2.15, 0.37, PINK)
        arch(s, x, 7.95, 0.17, 1.6, 0.4, "glass")
        for side in (-1, 1):
            p, q = (x + side * 0.9, 9.95), (x, 10.95)
            hood = [(p[0], p[1] - 0.12, 0.6), (p[0], p[1] + 0.14, 0.6), (q[0], q[1] + 0.14, 0.6), (q[0], q[1] - 0.16, 0.6)]
            s.quad(hood if side > 0 else hood[::-1], WHITE)
            slab = [(p[0], p[1] + 0.14, 0.6), (p[0], p[1] + 0.14, 0), (q[0], q[1] + 0.14, 0), (q[0], q[1] + 0.14, 0.6)]
            s.quad(slab if side > 0 else slab[::-1], WHITE)
        s.quad([(x - 0.9, 9.9, 0.42), (x + 0.9, 9.9, 0.42), (x, 10.9, 0.42)], WHITE)
    # The porch: three round arches on dark stone feet, doors behind.
    front = 3.4
    s.box(-7.3, 0, 0, 7.3, 7.0, front - 0.6, PINK, "tdf")
    pts = lambda x: [(x + 1.75 * math.cos(math.pi * k / 14), 3.4 + 1.75 * math.sin(math.pi * k / 14)) for k in range(15)]
    centres = (-4.35, 0, 4.35)
    edges = [-7.3] + [(centres[i] + centres[i + 1]) / 2 for i in range(2)] + [7.3]
    for i, x in enumerate(centres):
        line = pts(x)
        l, r = edges[i], edges[i + 1]
        s.quad([(l, 0, front), (x - 1.75, 0, front), (x - 1.75, 3.4, front), (l, 3.4, front)], PINK)
        s.quad([(x + 1.75, 0, front), (r, 0, front), (r, 3.4, front), (x + 1.75, 3.4, front)], PINK)
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            far = lambda q: r if q > x else l
            s.quad([(x1, y1, front), (x0, y0, front), (x0, 7.0, front), (x1, 7.0, front)], PINK)
            s.quad([(x0, y0, front), (x1, y1, front), (x1, y1, front - 2.6), (x0, y0, front - 2.6)], WHITE)
            c0, c1 = ((x0 - x) * 1.16 + x, (y0 - 3.4) * 1.16 + 3.4), ((x1 - x) * 1.16 + x, (y1 - 3.4) * 1.16 + 3.4)
            s.quad([(x0, y0, front + 0.06), (c0[0], c0[1], front + 0.06), (c1[0], c1[1], front + 0.06), (x1, y1, front + 0.06)], WHITE)
        s.quad([(l, 3.4, front), (x - 1.75, 3.4, front), (x - 1.75, 7.0, front), (l, 7.0, front)], PINK)
        s.quad([(x + 1.75, 3.4, front), (r, 3.4, front), (r, 7.0, front), (x + 1.75, 7.0, front)], PINK)
        for side in (-1, 1):
            q = x + side * 1.75
            wall = [(q, 0, front - 2.6), (q, 0, front), (q, 3.4, front), (q, 3.4, front - 2.6)]
            s.quad(wall if side < 0 else wall[::-1], WHITE)
        arch(s, x, 0.3, 1.75, 4.85, front - 2.6, "door-red", 14)
        for q in (-0.9, 0, 0.9):
            s.box(x + q - 0.05, 0.3, front - 2.6, x + q + 0.05, 4.6, front - 2.52, "timber", "b")
        s.box(x - 1.7, 3.3, front - 2.6, x + 1.7, 3.45, front - 2.5, "timber", "b")
    for x in (-6.7, -2.18, 2.18, 6.7):
        s.box(x - 0.52, 0, front - 0.4, x + 0.52, 1.7, front + 0.25, "wall-base", "d")
        s.box(x - 0.42, 1.7, front - 0.3, x + 0.42, 3.3, front + 0.16, "wall-base", "d")
        s.box(x - 0.55, 3.25, front - 0.4, x + 0.55, 3.5, front + 0.27, WHITE)
    s.box(-7.5, 6.75, 0, 7.5, 7.05, front + 0.2, WHITE)
    for k in range(5):
        s.box(-8.2, 0, 0, 8.2, 0.75 - k * 0.15, front + 0.6 + k * 0.42, "stone-light", "db")
    # Towers, square with white corners, a grid of openings and a pointed roof.
    for side in (-1, 1):
        c, q, tall = side * 9.4, 2.5, 22.4
        s.box(c - q, 0, -3.6, c + q, tall, 1.4, PINK, "td")
        for u in (-1, 1):
            for v in (-3.6, 1.4):
                s.box(c + u * q - 0.62, 0, v - 0.62, c + u * q + 0.62, tall - 1.6, v + 0.62, WHITE, "d")
        s.box(c - q - 0.3, 0, -3.9, c + q + 0.3, 1.5, 1.75, "wall-base", "d")
        s.box(c - q - 0.5, tall - 1.7, -4.1, c + q + 0.5, tall - 1.35, 1.9, WHITE)
        s.box(c - q - 0.35, tall - 1.35, -3.95, c + q + 0.35, tall, 1.75, WHITE, "d")
        s.box(c - q - 0.6, tall, -4.2, c + q + 0.6, tall + 0.35, 2.0, WHITE)
        for turn in range(4):
            part = Shape()
            for col in range(3):
                for row in range(8):
                    x, y = (col - 1) * 0.98, 15.6 + row * 0.62
                    part.quad([(x - 0.33, y, 0), (x + 0.33, y, 0), (x + 0.33, y + 0.42, 0), (x - 0.33, y + 0.42, 0)], "door-red" if row % 2 else "glass")
            for col in range(4):
                part.box((col - 1.5) * 0.98 - 0.14, 15.3, 0, (col - 1.5) * 0.98 + 0.14, 20.6, 0.22, WHITE, "b")
            for y in (6.2, 11.0):
                part.box(-0.13, y, 0, 0.13, y + 2.1, 0.03, "glass", "b")
                part.box(-0.36, y + 1.45, 0, 0.36, y + 1.62, 0.03, "glass", "b")
            for u in (-1.75, 1.75):
                part.box(u - 0.62, tall - 1.2, 0.38, u + 0.62, tall - 0.15, 0.5, "door-red", "b")
            if (side < 0 and turn in (0, 3)):
                part.box(-0.72, tall - 1.32, 0.38, 0.72, tall - 0.05, 0.52, "gold", "b")
                part.box(-0.05, tall - 0.75, 0.52, 0.05, tall - 0.25, 0.55, "metal", "b")
                part.box(-0.05, tall - 0.75, 0.52, 0.4, tall - 0.65, 0.55, "metal", "b")
            a = turn * math.pi / 2
            base = len(s.verts)
            for x, my, y in part.verts:
                z = -my + q + 0.02
                s.verts.append((c + x * math.cos(a) + z * math.sin(a), -(-1.1 - x * math.sin(a) + z * math.cos(a)), y))
            s.faces += [tuple(i + base for i in f) for f in part.faces]
            s.materials += part.materials
        s.spin([(3.95, tall + 0.35), (3.1, tall + 1.0), (2.5, tall + 2.0), (0.0, 32.0)], DARK, c, -1.1, 8, math.pi / 8)
        s.spin([(0.06, 31.6), (0.05, 33.0), (0, 33.0)], "gold", c, -1.1, 6)
        s.box(c - 0.4, 32.4, -1.15, c + 0.4, 32.5, -1.05, "gold")
        # Round chapels against the towers, under half-cone roofs.
        cx = side * 12.6
        s.spin([(3.7, 0), (3.7, 1.4)], "wall-base", cx, -4.4, 28)
        s.spin([(3.6, 1.4), (3.6, 5.6), (3.85, 5.7), (3.85, 6.1), (4.1, 6.15)], PINK, cx, -4.4, 28)
        s.spin([(4.2, 6.1), (0.0, 10.6)], DARK, cx, -4.4, 28)
        for k in range(5):
            a = side * (0.15 + k * 0.42)
            for off in (-0.09, 0.09):
                b = a + off
                p = lambda t, y: (cx + 3.64 * math.sin(b + t), y, -4.4 + 3.64 * math.cos(b + t))
                s.quad([p(-0.06, 2.9), p(0.06, 2.9), p(0.06, 4.1), p(0, 4.4), p(-0.06, 4.1)], "glass")
        if side < 0:
            disc(c, 3.6, 1.46, 0.75, "glass", 20)
            hoop(c, 3.6, 1.5, 0.7, 1.0, WHITE, 20)
            s.box(c - 0.05, 2.9, 1.46, c + 0.05, 4.3, 1.52, WHITE, "b")
            s.box(c - 0.7, 3.55, 1.46, c + 0.7, 3.65, 1.52, WHITE, "b")
        else:
            for off in (-0.55, 0.55):
                arch(s, c + off, 2.9, 0.36, 1.6, 1.46, "glass")
    return s


# ---- The new station of 2021, east of the tracks: a copper gable over a long hall ----

def new_station():
    s = Shape()
    s.box(-33, 0, -9, 33, 0.25, 9.6, "stone-light", "d")
    # Glass ground floor behind round columns, deep flat roofs above.
    for k in range(22):
        x = -33 + k * 3
        s.window(x, 0.25, x + 3, 4.3, 4.2, bars=(x + 1.5,), rails=(2.6,), width=0.08, proud=0.1)
        for z in (-9,):
            s.quad([(x + 3, 0.25, z), (x, 0.25, z), (x, 4.6, z), (x + 3, 4.6, z)], "wall-white")
    for x in (-33, 33):
        corners = [(x, 0.25, -9), (x, 0.25, 4.2), (x, 4.6, 4.2), (x, 4.6, -9)]
        s.quad(corners if x < 0 else corners[::-1], "wall-white")
    for k in range(12):
        s.spin([(0.26, 0.25), (0.26, 4.5)], "wall-white", -31.6 + k * 5.75, 7.8, 12)
    s.box(-34, 4.5, -9.6, 34, 5.0, 9.4, "wall-white")
    s.box(-34.1, 4.62, -9.7, 34.1, 4.88, 9.5, "copper", "td")
    for k in range(18):
        x = -31.5 + k * 3.5
        if -13 < x < 13:
            continue
        s.window(x - 1.75, 5.0, x + 1.75, 7.3, 2.6, bars=(x,), width=0.07)
    s.box(-32.4, 5.0, -8.6, 32.4, 7.3, 2.5, "wall-white", "td")
    # Saw-tooth roofs along the wings.
    for side in (-1, 1):
        for k in range(4):
            a, b = side * (13.5 + k * 5), side * (13.5 + (k + 1) * 5)
            x0, x1 = min(a, b), max(a, b)
            mid = x0 + (x1 - x0) * (0.35 if side > 0 else 0.65)
            for z0, z1 in ((-9.5, 5.2),):
                s.quad([(x0, 7.3, z1), (x1, 7.3, z1), (mid, 9.6, z1)], "copper")
                s.quad([(x1, 7.3, z0), (x0, 7.3, z0), (mid, 9.6, z0)], "copper")
                s.quad([(x0, 7.3, z0), (x0, 7.3, z1), (mid, 9.6, z1), (mid, 9.6, z0)], "copper")
                s.quad([(x1, 7.3, z1), (x1, 7.3, z0), (mid, 9.6, z0), (mid, 9.6, z1)], "copper")
                s.quad([(x0, 7.28, z0), (x1, 7.28, z0), (x1, 7.28, z1), (x0, 7.28, z1)], "timber")
    # The tall front, leaning out as it rises, folded into a steep roof.
    front = [(-13, 5.0), (13, 5.0), (12.2, 10.6), (3.2, 17.2), (-3.2, 17.2), (-12.2, 10.6)]
    lean = lambda y: 6.2 + (y - 5) * 0.16
    f = [(x, y, lean(y)) for x, y in front]
    b = [(x, y, -9.6) for x, y in front]
    s.quad(f, "copper")
    s.quad(b[::-1], "copper")
    for i in range(6):
        j = (i + 1) % 6
        s.quad([f[j], f[i], b[i], b[j]], "copper")
    # Battens give the copper its fine vertical lines.
    for k in range(49):
        x = -12 + k * 0.5
        tops = 17.2 if abs(x) <= 3.2 else 10.6 + (12.2 - abs(x)) / 9 * 6.6
        s.quad([(x - 0.03, 5.05, lean(5.05) + 0.05), (x + 0.03, 5.05, lean(5.05) + 0.05), (x + 0.03, tops, lean(tops) + 0.05), (x - 0.03, tops, lean(tops) + 0.05)], "timber")
    return s


# ---- The old station of 1941 on Jalan Trunojoyo: a plain white block ----
# The plot is 90 by 16 metres.

def old_station():
    s = Shape()
    w, h, front = 19, 12.6, 5.6
    s.box(-w, 0, -8, w, 0.5, front + 0.1, "wall-base", "d")
    # Small square windows beside a tall grid of glass and sunshades.
    holes = [(x - 0.65, y, x + 0.65, y + 1.3) for y in (4.7, 7.3, 9.9) for x in (-15.6, -12, 12, 15.6)]
    grid = [(-8.6 + k * 3.5, 4.6 + f * 1.75, -8.6 + k * 3.5 + 3.2, 4.6 + f * 1.75 + 1.45) for k in range(5) for f in range(4)]
    entrance = [(-6.4, 0.5, 6.4, 3.7)]
    s.wall(-w, 0.5, w, h, front, holes + grid + entrance, "wall-white", 0.3)
    for o in holes:
        s.window(*o, front - 0.3, bars=((o[0] + o[2]) / 2,), rails=(o[1] + 0.8,), width=0.06)
    for o in grid:
        s.window(*o, front - 0.3, bars=(o[0] + 1.07, o[0] + 2.13), width=0.06)
    s.window(-6.4, 0.5, 6.4, 3.7, front - 0.3, bars=(-3.2, 0, 3.2), rails=(2.7,), width=0.09)
    for f in range(5):
        s.box(-9.1, 4.28 + f * 1.75, front, 9.1, 4.44 + f * 1.75, front + 0.75, "wall-white", "b")
    for x in (-w, w):
        c = [(x, 0.5, -8), (x, 0.5, front), (x, h, front), (x, h, -8)]
        s.quad(c if x < 0 else c[::-1], "wall-white")
    s.wall(-w, 0.5, w, h, -8, [(x - 1.2, y, x + 1.2, y + 1.8) for y in (5, 8.6) for x in range(-15, 16, 5)], "wall-white", 0.3, back=True)
    s.quad([(w, 0.5, -7.7), (-w, 0.5, -7.7), (-w, h, -7.7), (w, h, -7.7)], "glass")
    # Wide eaves under a roof so low that you hardly see it.
    s.box(-w - 1.4, h, -9.4, w + 1.4, h + 0.35, front + 1.5, "wall-white")
    s.hip(-w, -8, w, front, h + 0.36, 1.9, "roof-dark", 1.2)
    # The porch roof over the doors.
    s.box(-9.6, 3.75, front, 9.6, 4.05, front + 4.2, "wall-white")
    for x in (-9, -3.2, 3.2, 9):
        s.box(x - 0.2, 0, front + 3.6, x + 0.2, 3.75, front + 4, "wall-white", "td")
    # Low wings along the platform, with dark steel canopies in front.
    for side in (-1, 1):
        x0, x1 = sorted((side * w, side * 44.8))
        openings = [(x0 + 1.4 + k * 3.2, 1.2, x0 + 3.4 + k * 3.2, 3.2) for k in range(int((x1 - x0 - 1) / 3.2))]
        s.wall(x0, 0, x1, 4.6, 2.4, openings, "wall-white", 0.25)
        for o in openings:
            s.window(*o, 2.15, bars=((o[0] + o[2]) / 2,), width=0.07)
        s.quad([(x1, 0, -6), (x0, 0, -6), (x0, 4.6, -6), (x1, 4.6, -6)], "wall-white")
        c = [(x0, 0, -6), (x0, 0, 2.4), (x0, 4.6, 2.4), (x0, 4.6, -6)]
        s.quad(c, "wall-white")
        s.quad([(x1, y, z) for _, y, z in c][::-1], "wall-white")
        s.box(x0 - 0.2, 4.6, -7.4, x1 + 0.2, 4.9, 3.4, "wall-white")
        a, b = sorted((side * 21, side * 43))
        s.box(a, 3.35, 3.2, b, 3.65, 7.8, "canopy-dark")
        for k in range(6):
            x = a + 0.4 + k * (b - a - 0.8) / 5
            s.box(x - 0.08, 0, 7.3, x + 0.08, 3.35, 7.5, "canopy-dark", "td")
    return s


# ---- The church on Kayutangan: twin spires ----

def church():
    s = Shape()
    nave = 9.5
    back = -26.4  # The plot is 40 metres long.

    def pointed(cx, y, w, h, z, material="glass", turn=0):
        """An arch window as a slightly raised pane."""
        pts = [(-w, 0), (w, 0), (w, h * 0.62), (w * 0.62, h * 0.85), (0, h), (-w * 0.62, h * 0.85), (-w, h * 0.62)]
        if turn == 0:
            s.quad([(cx + a, y + b, z) for a, b in pts], material)
        else:
            s.quad([(z * turn, y + b, cx - a * turn) for a, b in pts], material)

    s.box(-6, 0, back, 6, 0.5, 12, "wall-base", "d")
    s.box(-5.6, 0.5, back + 0.4, 5.6, nave, 10.5, "wall-cream", "td")
    for side in (1, -1):
        for k in range(8):
            z = -21 + k * 4
            pointed(z, 2.4, 0.85, 5.6, 5.63, turn=side)
            x0, x1 = sorted((side * 5.6, side * 6.5))
            s.box(x0, 0, z - 2.35, x1, 6.6, z - 1.65, "wall-cream", "d")
    s.quad([(-6.3, nave, 10.6), (-6.3, nave, back), (0, nave + 7.2, back), (0, nave + 7.2, 10.6)][::-1], "roof-red")
    s.quad([(6.3, nave, back), (6.3, nave, 10.6), (0, nave + 7.2, 10.6), (0, nave + 7.2, back)][::-1], "roof-red")
    s.quad([(5.6, nave, back + 0.4), (-5.6, nave, back + 0.4), (0, nave + 6.4, back + 0.4)], "wall-cream")
    # Front between the towers: door, rose window, gable.
    s.box(-2.6, 0, 10, 2.6, 13.5, 12.3, "wall-cream", "td")
    s.quad([(-2.6, 13.5, 12.3), (2.6, 13.5, 12.3), (0, 17.2, 12.3)], "wall-cream")
    s.quad([(2.6, 13.5, 10), (-2.6, 13.5, 10), (0, 17.2, 10)], "wall-cream")
    s.quad([(-2.6, 13.5, 10), (-2.6, 13.5, 12.3), (0, 17.2, 12.3), (0, 17.2, 10)], "wall-cream")
    s.quad([(2.6, 13.5, 12.3), (2.6, 13.5, 10), (0, 17.2, 10), (0, 17.2, 12.3)], "wall-cream")
    pointed(0, 0.5, 1.25, 4.6, 12.34, "timber")
    s.quad([(1.45 * math.cos(k * math.tau / 20), 8.6 + 1.45 * math.sin(k * math.tau / 20), 12.34) for k in range(20)], "glass")
    for k in range(20):
        a, b = k * math.tau / 20, (k + 1) * math.tau / 20
        ring = lambda q, t: (q * math.cos(t), 8.6 + q * math.sin(t), 12.42)
        s.quad([ring(1.4, a), ring(1.75, a), ring(1.75, b), ring(1.4, b)], "wall-white")
    for k in range(6):
        a = k * math.tau / 6
        x, y = math.cos(a), math.sin(a)
        s.quad([(-y * 0.06, 8.6 + x * 0.06, 12.4), (y * 0.06, 8.6 - x * 0.06, 12.4), (x * 1.4 + y * 0.06, 8.6 + y * 1.4 - x * 0.06, 12.4), (x * 1.4 - y * 0.06, 8.6 + y * 1.4 + x * 0.06, 12.4)], "wall-white")
    for side in (-1, 1):
        c = side * 4.7
        s.box(c - 2.1, 0, 9.2, c + 2.1, 17.6, 13.4, "wall-cream", "td")
        for y in (5.2, 10.6, 17.3):
            s.box(c - 2.25, y, 9.05, c + 2.25, y + 0.32, 13.55, "wall-white")
        for y, w, h in ((1.2, 0.6, 3.2), (6.4, 0.6, 3.4), (11.8, 0.75, 4.8)):
            pointed(c, y, w, h, 13.44)
        for y, h in ((6.4, 3.4), (11.8, 4.8)):
            z = 11.3
            x = c + side * 2.14
            pts = [(-0.6, 0), (0.6, 0), (0.6, h * 0.62), (0, h), (-0.6, h * 0.62)]
            s.quad([(x, y + b, z - a * side) for a, b in pts], "glass")
        s.spin([(2.75, 17.6), (2.2, 18.6), (0.0, 30.5)], "roof-dark", c, 11.3, 8, math.pi / 8)
        s.spin([(0.05, 30.2), (0.04, 32.2), (0, 32.2)], "gold", c, 11.3, 6)
        s.box(c - 0.4, 31.3, 11.26, c + 0.4, 31.4, 11.34, "gold")
        for u in (-1, 1):
            for v in (-1, 1):
                s.spin([(0.42, 17.6), (0.36, 18.9), (0, 21)], "wall-white", c + u * 1.75, 11.3 + v * 1.75, 4, math.pi / 4)
    return s


def arch(s, x, y, w, h, z, material, steps=9, point=0.0):
    """A round or pointed arch as one pane facing the viewer."""
    pts = [(-w, 0), (w, 0)]
    for k in range(steps + 1):
        t = math.pi * k / steps
        pts.append((w * math.cos(t), h - w + w * math.sin(t) * (1 + point * (1 - abs(math.cos(t))))))
    s.quad([(x + a, y + b, z) for a, b in pts], material)


def sideways(s, part, at, sign):
    """Adds a shape that was drawn facing the viewer to the wall at x = at instead."""
    base = len(s.verts)
    s.verts += [(sign * (at + -y), sign * x, z) for x, y, z in part.verts]
    s.faces += [tuple(i + base for i in f) for f in part.faces]
    s.materials += part.materials


# ---- The church of 1861 beside the square: one tower and a pale tiled nave ----
# The plot is 17 by 43 metres.

def immanuel():
    s = Shape()
    z0, z1, w, h = -21, 14.6, 6.4, 8.4
    s.box(-w - 0.4, 0, z0, w + 0.4, 0.6, z1, "wall-base", "d")
    s.box(-w, 0.6, z0, w, h, z1, "wall-white", "td")
    for side in (-1, 1):
        part = Shape()
        for k in range(8):
            x = -18.4 + k * 4.3
            arch(part, x, 2.2, 0.85, 4.6, 0.04, "wall-base", point=0.5)
            arch(part, x, 2.4, 0.66, 4.2, 0.08, "glass", point=0.5)
            part.box(x + 1.8, 0, 0, x + 2.5, 7.2, 0.9, "wall-white", "bd")
        sideways(s, part, w, side)
    top = h + 6.4
    s.quad([(-w - 0.7, h - 0.5, z1 + 0.3), (0, top, z1 + 0.3), (0, top, z0 - 0.3), (-w - 0.7, h - 0.5, z0 - 0.3)], "stone-light")
    s.quad([(w + 0.7, h - 0.5, z0 - 0.3), (0, top, z0 - 0.3), (0, top, z1 + 0.3), (w + 0.7, h - 0.5, z1 + 0.3)], "stone-light")
    s.quad([(-w, h, z1), (w, h, z1), (0, top - 0.1, z1)], "wall-white")
    s.quad([(w, h, z0), (-w, h, z0), (0, top - 0.1, z0)], "wall-white")
    # The tower, in four steps that get narrower.
    c = 17.2
    for r, y0, y1 in ((3.3, 0, 7.6), (3.0, 7.6, 13.4), (2.6, 13.4, 18.2)):
        s.box(-r, y0, c - r, r, y1, c + r, "wall-white", "d")
        s.box(-r - 0.25, y1 - 0.35, c - r - 0.25, r + 0.25, y1, c + r + 0.25, "wall-white")
        for u in (-1, 1):
            for v in (-1, 1):
                s.box(u * r - 0.4, y0, c + v * r - 0.4, u * r + 0.4, y1 + 0.9, c + v * r + 0.4, "wall-white", "d")
                s.spin([(0.5, y1 + 0.9), (0, y1 + 2.4)], "wall-white", u * r, c + v * r, 4, math.pi / 4)
    arch(s, 0, 0.6, 1.5, 4.8, c + 3.34, "wall-base", point=0.6)
    arch(s, 0, 0.6, 1.2, 4.3, c + 3.38, "timber", point=0.6)
    arch(s, 0, 8.4, 0.9, 4.2, c + 3.04, "glass", point=0.6)
    for x in (-1.1, 1.1):
        arch(s, x, 14.2, 0.6, 2.9, c + 2.64, "glass", point=0.6)
        for side in (-1, 1):
            part = Shape()
            arch(part, -c + x if side > 0 else c + x, 14.2, 0.6, 2.9, 0.04, "glass", point=0.6)
            for i, (px, py, pz) in enumerate(part.verts):
                part.verts[i] = (-px if side > 0 else px, py, pz)
            part.faces = [f[::-1] for f in part.faces] if side > 0 else part.faces
            sideways(s, part, 2.6, side)
    s.spin([(2.9, 18.2), (2.3, 19.4), (0, 28.6)], "roof-dark", 0, c, 8, math.pi / 8)
    s.spin([(0.05, 28.4), (0.04, 30.4), (0, 30.4)], "gold", 0, c, 6)
    s.box(-0.4, 29.6, c - 0.04, 0.4, 29.7, c + 0.04, "gold")
    return s


# ---- The great mosque: a green dome between two minarets, tiled roofs behind ----
# The plot is 36 by 65 metres.

def grand_mosque():
    s = Shape()
    # Prayer hall with the stacked square roofs of Javanese mosques.
    s.box(-17, 0, -32, 17, 6.4, 6, "wall-white", "d")
    for side in (-1, 1):
        part = Shape()
        for k in range(8):
            x = -29.2 + k * 4.6
            arch(part, -x if side > 0 else x, 0.8, 1.3, 4.4, 0.06, "mosque-green")
            arch(part, -x if side > 0 else x, 0.8, 1.05, 4.05, 0.1, "glass")
        sideways(s, part, 17, side)
    s.hip(-17, -32, 17, 6, 6.4, 4.6, "roof-red", 1.0, 15)
    s.box(-9, 9.0, -22, 9, 11.6, -4, "wall-white", "td")
    s.hip(-9, -22, 9, -4, 11.6, 3.4, "roof-red", 1.0, 8)
    s.box(-4.4, 13.6, -17.4, 4.4, 15.8, -8.6, "wall-white", "td")
    s.hip(-4.4, -17.4, 4.4, -8.6, 15.8, 5.2, "roof-red", 0.9)
    s.spin([(0.3, 20.8), (0.4, 21.4), (0.1, 22), (0.05, 23.6), (0, 23.7)], "gold", 0, -13, 8)
    # The newer front with its tall doorway.
    s.box(-17.4, 0, 6, 17.4, 8, 26, "wall-white", "d")
    s.box(-17.8, 7.6, 5.6, 17.8, 8.2, 26.4, "mosque-green")
    for k in range(17):
        s.box(-17.2 + k * 2.1, 8.2, 25.9, -16.4 + k * 2.1, 9, 26.3, "wall-white", "d")
    for x in (-14.4, -10.6, 10.6, 14.4):
        arch(s, x, 0.6, 1.45, 5.6, 26.04, "mosque-green", point=0.4)
        arch(s, x, 0.6, 1.2, 5.2, 26.08, "glass", point=0.4)
    s.box(-7.4, 0, 24, 7.4, 13.2, 31, "wall-white", "d")
    s.box(-7.8, 12.7, 23.6, 7.8, 13.3, 31.4, "mosque-green")
    arch(s, 0, 0.4, 3.9, 10.4, 31.04, "mosque-green", 14, 0.35)
    arch(s, 0, 0.4, 3.4, 9.7, 31.08, "wall-white", 14, 0.35)
    arch(s, 0, 0.4, 2.5, 7.4, 31.12, "glass", 12, 0.35)
    for x in (-5.8, 5.8):
        arch(s, x, 0.6, 0.95, 4.4, 31.05, "glass", point=0.4)
        arch(s, x, 6.4, 0.95, 4, 31.05, "mosque-green", point=0.4)
    s.spin([(4.4, 13.2), (4.4, 15.2)], "wall-white", 0, 27, 24)
    s.spin([(4.7, 15.2), (4.7, 15.5)], "mosque-green", 0, 27, 24)
    s.spin([(4.4, 15.5), (4.85, 17), (4.7, 18.6), (3.7, 20.4), (2.0, 21.9), (0.6, 22.9), (0.15, 23.8), (0.1, 25.6), (0, 25.7)], "dome-tile", 0, 27, 24)
    for side in (-1, 1):
        x, z = side * 10.4, 28
        s.box(x - 1.9, 0, z - 1.9, x + 1.9, 9, z + 1.9, "wall-white", "d")
        s.spin([(1.55, 9), (1.45, 17.6)], "wall-white", x, z, 8, math.pi / 8)
        for y in (9, 17.6, 25.2):
            s.spin([(1.4, y - 0.5), (2.35, y), (2.35, y + 0.9), (2.2, y + 0.9), (1.3, y + 0.15)], "mosque-green", x, z, 8, math.pi / 8)
        s.spin([(1.25, 17.6), (1.15, 25.2)], "wall-white", x, z, 8, math.pi / 8)
        s.spin([(0.95, 25.2), (0.95, 28.4)], "wall-white", x, z, 8, math.pi / 8)
        s.spin([(1.3, 28.4), (1.5, 29.4), (1.2, 30.6), (0.5, 31.8), (0.08, 32.6), (0.05, 34), (0, 34)], "dome-tile", x, z, 12)
    s.box(-9, 0, 31, 9, 0.35, 32.3, "stone-light", "d")
    return s


sites = [
    tugu().object("tugu"),
    join("cityHall", [city_hall().object("h"), lettering("BALAI KOTA MALANG", 0.62, (0, 5.08, 23.24))]),
    join("cathedral", [cathedral().object("c"), lettering("IHS", 1.0, (0, 19.75, 0.12), 0, "letters-red")]),
    join("station", [old_station().object("s"), lettering("STASIUN MALANG", 1.35, (0, 13.1, 6.9), 0, "letters-red")]),
    join("newStation", [new_station().object("n"), lettering("STASIUN", 1.05, (0, 9.6, 7.15), -0.16), lettering("MALANG", 1.9, (0, 7.6, 6.85), -0.16)]),
    church().object("church"),
    immanuel().object("immanuel"),
    grand_mosque().object("grandMosque"),
]

preview = "preview" in sys.argv
if "sites" in sys.argv:
    for o in pieces + sites[3:]:
        o.hide_render = True
    if "hall" in sys.argv:
        for o in sites:
            o.hide_render = o.name != "cityHall"
        shapes.preview("assets/build/malang/hall-front.png", (4, -66, 5), (2, 0, 7), 32, (1900, 800))
        shapes.preview("assets/build/malang/hall-right.png", (27, -47, 2.4), (12, -16, 7.4), 26, (1900, 960))
        sys.exit()
    sites[1].location, sites[2].location = (62, 20, 0), (-52, 10, 0)
    shapes.preview("assets/build/malang/sites.png", (4, -78, 14), (6, 8, 9), 34, (2000, 800))
elif "pieces" in sys.argv:
    for o in sites:
        o.hide_render = True
    for i, o in enumerate(pieces):
        o.location = ((i % 9 - 4) * 3.3, 0, 6.6 - i // 9 * 3.3)
    shapes.preview("assets/build/malang/pieces.png", (0, -26, 5.2), (0, 0, 4.9), 28, (2100, 760))
elif preview:
    for i, o in enumerate(pieces[:7] + pieces[10:]):
        o.location = (-10 + i * 3.4, -30, 0)
    for o, (x, y) in zip(sites, ((0, 0), (0, 95), (-75, 30), (-140, 60), (48, 62), (150, 90), (-66, 0), (-34, 2), (52, 0), (92, 10), (126, 10))):
        o.location = (x, y, 0)
    shapes.preview("assets/build/malang/preview.png", (10, -120, 62), (30, 20, 0), 24, (1900, 950))
else:
    shapes.export(pieces, os.path.abspath("assets/build/malang/facades.glb"))
    shapes.export(sites, os.path.abspath("assets/build/malang/landmarks.glb"))
