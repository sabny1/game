"""The houses of Kayutangan, one by one, after street photographs.

  node scripts/ring-plan.mjs && blender -b --factory-startup -P scripts/blender/row.py [-- preview 9 12]

Outlines come from src/game/row.ts. Storeys, openings and paint are read from photographs
sent by the owner of the project; heights follow from each photograph's known place and
direction. Shop names, pictures and advertisements are our own: a house only says where a
picture hangs, and scripts/build-row-art.mjs draws it.
Each house is drawn along x from the left end of its front, y up, z towards the street.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from housekit import *  # noqa: E402, F403

PLAN = json.load(open("assets/build/ring/row.json", encoding="utf8"))
HOUSES.update({h["name"]: [(p["x"], p["z"]) for p in h["points"]] for h in PLAN["row"]})


# ---- The western side, from the church towards Semeru ----

GREEN = paint("#1f4a37")
PALE = paint("#cfd2b4")

h = house("patisserie", WHITE, 5.6)
h.windows(5.6, 6, 2.2, 3.4, 0.5, WHITE, GREEN, 3, (0.78,), glass="glass-shop").canopy(1.4, 0.2, GREEN, 4.5)
h.picture("sign-roti", h.long * 0.52, 5.7, h.long - 0.6, 7.6, 0.1, WHITE)
h.box(h.long * 0.48, 5.6, -0.4, h.long, 7.9, 0.02, WHITE).box(h.long * 0.8, 7.9, -0.4, h.long, 8.4, 0.02, WHITE)
for i in (1, 2, 3):
    f = side_of(h, i)
    f.windows(5.6, max(1, round(f.long / 3.2)), 2.1, 3.4, 0.5, WHITE, GREEN, 3, (0.78,), glass="glass-shop").canopy(1.2, 0.2, GREEN, 4.5)

h = house("garden-hall", WHITE, 3.6, roof=RUST, rise=3.4)
h.open(3.6, 4, GREEN, back="#4b3a2c").canopy(2.2, 0.14, paint("#3c6b4f"), 3.3, drop=0.5)
f = side_of(h, 1)
f.windows(3.6, 2, 1.8, 1.7, 1.0, WHITE, GREEN)

RED, LATTICE = paint("#b8262b"), paint("#c8424a")
h = house("lattice", WHITE, 13.2)
wide = h.long
panel = wide - 9.4
h.shopfront(4.6, 4, STEEL, BLACK, x1=panel).box(0, 4.6, 0, panel, 5.6, 1.6, RED, "b").picture("sign-sinyal", panel * 0.52, 4.72, panel * 0.95, 5.48, 1.62)
h.curtain(6.4, 12, 4, "glass-black", DARK, 0.6, panel - 0.4, 5.9, -0.05)
# A net of bent red bars in front of the glass.
nx, ny = 6, 3
cw, ch = (panel - 1.0) / nx, 6.4 / ny
for i in range(nx):
    for j in range(ny):
        for (x0, y0), (x1, y1) in (((0, 0.5), (0.5, 1)), ((0.5, 1), (1, 0.5)), ((1, 0.5), (0.5, 0)), ((0.5, 0), (0, 0.5))):
            last = None
            for k in range(5):
                t = k / 4
                bend = 0.1 * math.sin(math.pi * 2 * t)
                x, y = 0.6 + (i + x0 + (x1 - x0) * t + bend * (y1 - y0)) * cw, 5.9 + (j + y0 + (y1 - y0) * t - bend * (x1 - x0)) * ch
                if last:
                    dx, dy = x - last[0], y - last[1]
                    n = math.hypot(dx, dy)
                    ox, oy = -dy / n * 0.12, dx / n * 0.12
                    q = [(last[0] - ox, last[1] - oy, 0.16), (x - ox, y - oy, 0.16), (x + ox, y + oy, 0.16), (last[0] + ox, last[1] + oy, 0.16)]
                    h.part.quad(q if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) > 0 else q[::-1], LATTICE)
                last = (x, y)
h.box(0, 5.6, -0.1, 0.6, 13.2, 0.3, WHITE, "b").box(0, 12.3, -0.1, panel, 13.2, 0.3, WHITE, "b").box(panel - 0.4, 5.6, -0.1, panel, 13.2, 0.3, WHITE, "b")
h.blank(0.02, x0=panel, y=0)
h.pierced(16.2, 0.55, WHITE, paint("#4c4f53"), 0.52, panel, None, 0, z=0.5)
h.box(panel - 0.02, 0, -0.1, panel, 16.2, 0.5, WHITE)
h.box(panel, 16.2, -7, wide, 16.45, 0.5, WHITE).box(panel, 13.2, -7, panel + 0.2, 16.2, 0.4, WHITE, "d")
f = side_of(h, 1)
f.pierced(16.2, 0.55, WHITE, paint("#4c4f53"), 0.52, None, 7, 0)
BRICK = paint("#8a5442")
f.blank(5.2, BRICK, 7, None, 0).windows(3.6, 3, 1.3, 2.1, 0.7, BRICK, BLACK, 2, (0.5,), 7, None, 5.2)
f.ledge(0.5, 0.3, WHITE, 5.4, 7).ledge(0.25, 0.3, WHITE, 9.0, 7).blank(4.4, WHITE, 7, None, 8.8)
f.shutters(3.0, 2, "#38332f", BLACK, 7.4, 13.4, 0).picture("sign-pojok", 7.6, 3.1, 13.2, 3.8, 0.1, RED)

h = house("white-corner", WHITE, 6.0)
h.shutters(3.7, 3, "#dcdad3", WHITE, 5.2).blank(3.7, x1=5.2, y=0).canopy(1.5, 0.22, WHITE, 3.7).blank(2.3, y=3.7, x0=5.2)
h.box(0, 3.7, -5.6, 5.2, 9.6, 0.2, WHITE, "d")
for x0, x1, y0, y1, c in ((2.3, 2.9, 6.0, 9.0, paint("#6e6a60")), (0.9, 1.8, 4.7, 4.95, GREY), (0.9, 1.8, 5.1, 5.35, GREY), (3.4, 4.3, 4.7, 4.95, GREY), (3.4, 4.3, 5.1, 5.35, GREY), (3.4, 4.3, 5.5, 5.75, GREY)):
    h.box(x0, y0, 0.2, x1, y1, 0.24, c, "b")
ROSE = paint("#a8715b")
h.box(-0.7, 9.6, -6.3, 5.9, 9.95, 0.95, ROSE).box(-0.35, 9.3, -5.95, 5.55, 9.6, 0.6, WHITE)
for k in range(5):
    h.box(5.6, 6.6 + k * 0.42, 0, h.long, 6.66 + k * 0.42, 0.06, "metal")
f = side_of(h, 4)
f.windows(6.0, 5, 1.5, 1.3, 3.9, WHITE, "wall-white", 1).shutters(3.0, 1, "#dcdad3", WHITE, f.long - 7.4, f.long - 3.6, 0)
f.canopy(1.2, 0.2, WHITE, 3.5)

SHOP_GREEN = paint("#1d7d4c")
h = house("green-mart", WHITE, 7.6)
h.shopfront(3.4, 4, SHOP_GREEN, WHITE).box(0, 3.4, 0, h.long, 4.4, 1.1, WHITE, "b").picture("sign-mart", 1.0, 3.45, h.long - 1.0, 4.35, 1.12)
h.windows(3.2, 6, 1.5, 1.4, 1.0, OFF, "wall-white").ledge().parapet()
h.picture("sign-mart-high", h.long * 0.3, 7.0, h.long * 0.52, 9.6, 0.9, SHOP_GREEN)

BROWN = paint("#3d2a22")
h = house("batik", paint("#54392c"), 9.6)
h.shopfront(3.5, 3, paint("#8a6236"), paint("#6b4630")).box(0, 3.5, 0, h.long, 5.1, 0.7, BROWN, "b").picture("sign-batik", 0.6, 3.6, h.long - 0.6, 5.0, 0.74)
h.blank(0.5, BROWN, y=5.1)
h.y = 5.6
# Screens of brick, each with a slit beside it.
for k in range(6):
    x0 = k * h.long / 6
    h.pierced(4.0, 0.34, paint("#8b5140"), paint("#4b2a20"), 0.5, x0 + 0.12, x0 + h.long / 6 - 0.4, 5.6, z=0.3)
h.blank(4.0, BLACK).ledge(0.35, 0.45, BROWN).parapet()

METAL_WHITE = "#dfe1df"
h = house("cladding", WHITE, 9.4)
h.shutters(3.3, 3, "#d8d8d2", WHITE).ribbed(6.4, METAL_WHITE, 0.9).picture("sign-sinar", h.long * 0.42, 6.2, h.long * 0.96, 7.7, 0.1).parapet()

h = house("photo-shop", OFF, 9.2)
h.shutters(3.7, 2, "#6f8f7d", SHOP_GREEN).box(0, 3.7, 0, h.long, 5.0, 0.5, paint("#d9ddd4"), "b").picture("sign-foto", 0.3, 3.8, h.long - 0.3, 4.9, 0.52)
h.box(0, 5.0, 0, h.long, 5.35, 0.55, SHOP_GREEN, "b")
h.windows(3.9, 3, 1.4, 1.1, 1.8, OFF, GREY).ledge().parapet()
for k in range(4):
    h.box(0.4 + k * h.long / 4, 5.4, 0.2, 0.5 + k * h.long / 4, 8.6, 0.26, "metal")

h = house("garden-cafe", WHITE, 4.0, roof=TILE, rise=2.2)
h.open(4.0, 3, WHITE, back="#5c4433").canopy(2.6, 0.15, WHITE, 3.3)
for x in (0.3, h.long / 2, h.long - 0.3):
    h.box(x - 0.07, 0, 2.3, x + 0.07, 3.3, 2.44, WHITE, "td")
h.hedge(0.2, 9.0, 0, 3.68, 0.9)

ORANGE = paint("#e07a24")
h = house("minimart", WHITE, 7.4)
h.shopfront(3.5, 3, STEEL, WHITE).canopy(1.2, 0.2, WHITE, 3.5)
h.open(3.0, 3, WHITE, back="#a88f70", lit=True)
for k in range(3):
    h.box(0, 3.95 + k * 0.33, 0.95, h.long, 4.0 + k * 0.33, 1.0, "metal")
h.box(-0.2, 6.5, -0.5, h.long + 0.2, 7.9, 1.5, ORANGE).picture("sign-warung", 1.2, 6.6, h.long - 0.2, 7.8, 1.52)

h = house("terracotta", paint("#cf6f55"), 9.0)
h.open(3.4, 2, paint("#d9962f"), back="#6b3d1f").box(0, 3.4, 0, h.long, 4.1, 0.4, paint("#d9962f"), "b").picture("sign-ayam", 0.8, 3.42, h.long - 0.8, 4.08, 0.42)
h.blank(1.6, y=4.1)
h.y = 5.7
h.windows(3.3, 2, 1.0, 1.4, 1.0, None, WHITE).parapet()
for x0, x1, y in ((0, 2.2, 9.7), (2.2, 3.6, 9.4), (h.long - 1.6, h.long, 9.5)):
    h.box(x0, 9.0, -0.4, x1, y, 0.0, h.wall)

h = house("little-yellow", paint("#d9c065"), 5.2, roof=TILE, rise=1.6)
h.shopfront(3.0, 2, WHITE, paint("#e6d9a4")).canopy(1.4, 0.12, paint("#d8b13a"), 3.0, drop=0.25).blank(2.2)

h = house("old-white", WHITE, 7.8)
h.shutters(3.4, 2, "#b0b2ae", WHITE).canopy(1.5, 0.2, OFF).windows(4.4, 3, 1.5, 1.5, 1.3, None, "timber").ledge(0.3, 0.4).parapet()
h.picture("sign-buku", h.long * 0.1, 7.0, h.long * 0.6, 7.7, 0.12)

OLD = paint("#d6cfb6")
h = house("cream-deco", OLD, 9.0)
h.open(3.6, 4, paint("#7a5a3a"), back="#3c2c22").box(0, 3.6, 0, h.long, 4.3, 1.6, OLD, "b")
h.picture("banner-red", h.long * 0.52, 4.35, h.long * 0.78, 5.5, 1.0, RED)
h.y = 4.3
h.windows(3.2, 4, 1.7, 1.9, 0.7, None, WHITE, 3, (0.25, 0.5, 0.75)).ledge(0.3, 0.9, paint("#e3ddc8")).blank(1.6)
h.ledge(0.25, 0.35)
for k in range(5):
    h.box(k * h.long / 4 - 0.18 if k else 0, 4.3, 0, k * h.long / 4 + 0.18, 9.2, 0.2, paint("#e3ddc8"), "b")
h.parapet()

MAROON, STRIPE = paint("#5b2320"), paint("#8e3a38")
h = house("breakfast", STRIPE, 6.9)
w = h.long
h.open(3.0, 2, MAROON, back="#4a2318").canopy(1.3, 0.14, MAROON, 3.0, drop=0.3).blank(0.95, MAROON).ledge(0.12, 0.3, paint("#8b7468"))
h.blank(2.95).box(-0.5, 6.7, -0.4, w + 0.5, 7.0, 0.9, paint("#8f7f74"))
for k in range(5):
    h.box(0, 4.35 + k * 0.27, 0, w, 4.47 + k * 0.27, 0.06, WHITE, "b")
h.picture("sign-sarapan", 0.4, 3.1, w - 0.4, 3.9, 0.1)
f = side_of(h, 1)
f.blank(3.95, MAROON).blank(2.95)
for k in range(5):
    f.box(0, 4.35 + k * 0.27, 0, 3, 4.47 + k * 0.27, 0.06, WHITE, "b")

BEIGE = paint("#d3c08c")
h = house("hall-office", BEIGE, 3.6)
w = h.long
h.windows(3.0, 1, 1.15, 0.95, 1.05, None, paint("#5a2f20"), 0, (), 0.9, 2.3).blank(3.0, BEIGE, 0, 0.9, 0).blank(3.0, BEIGE, 2.3, None, 0).blank(0.6, paint("#c9b48a"))
h.box(2.45, 0.02, 0, 3.2, 2.05, 0.03, paint("#b0632c"), "b").box(0.1, 0, 0, 2.3, 0.45, 0.55, paint("#c98f58")).box(0.2, 0.45, 0, 2.2, 0.95, 0.03, paint("#a5673a"), "b")
h.box(-0.5, 2.95, -0.2, w + 0.1, 3.3, 0.55, paint("#cbb88f")).picture("sign-balai", 0.05, 3.35, w - 0.05, 4.35, 0.45, GREEN)
f = side_of(h, 1)
f.blank(3.6)
f.picture("umkm", 0.6, 3.75, 2.3, 4.85, 0.1, paint("#1d4796"))

h = house("old-shop", MAROON, 5.1, roof="gable", rise=1.35)
w = h.long
h.open(3.0, 1, MAROON, back="#4a2318").blank(0.9)
h.windows(1.2, 3, 0.86, 0.9, 0.15, paint("#aaa69b"), paint("#ded3b4"), 1, (0.33, 0.66))
h.part.quad([(0.02, 5.1, 0.02), (w - 0.02, 5.1, 0.02), (w / 2, 6.4, 0.02)], paint("#b4b0a5"))
h.picture("sign-lawas", 0.1, 3.05, w - 0.1, 3.85, 0.25, paint("#7c1f22")).box(0.1, 2.45, 0.28, w - 0.1, 2.98, 0.32, paint("#7a6a5c"))
h.canopy(0.8, 0.1, RUST, 4.98, -0.3, w + 0.3, drop=0.25)

STAIN = paint("#b9b1a0")
h = house("weathered", STAIN, 9.4, side=paint("#847d70"))
h.folding(3.6, 3, "#4a3227", paint("#8b8372")).canopy(1.4, 0.2, paint("#9b9383")).windows(4.4, 4, 1.3, 1.8, 1.2, None, "timber", 1).ledge(0.35, 0.5).blank(1.2).parapet()
r = random.Random(8)
for k in range(9):
    x, y = r.uniform(0.3, h.long - 1.6), r.uniform(4.0, 8.4)
    h.box(x, y, 0, x + r.uniform(0.5, 1.4), y + r.uniform(0.2, 0.7), 0.012, paint(r.choice(("#8d8577", "#a49c8b", "#77705f"))), "b")
f = side_of(h, 3, wall=paint("#847d70"))
f.blank(9.4)

h = house("cat", WHITE, 9.8)
h.shopfront(3.6, 2, BLACK, WHITE).windows(3.0, 2, 1.9, 2.2, 0.4, None, BLACK, 2).ledge(0.3, 0.5).blank(3.0, paint("#c9d2d6")).parapet()
h.picture("sign-kucing", h.long * 0.2, 6.8, h.long * 0.8, 9.6, 0.1).box(-0.1, 0, 0, 0.25, 9.8, 0.4, WHITE, "b").box(h.long - 0.25, 0, 0, h.long + 0.1, 9.8, 0.4, WHITE, "b")

h = house("dusk-coffee", paint("#6e3b30"), 7.4)
h.open(3.5, 1, paint("#4b2620"), back="#5b3423").canopy(1.3, 0.16, WOOD).slats(2.6, paint("#7d4636"), gap=0.3).blank(1.3).parapet().picture("sign-petang", 0.5, 6.2, h.long - 0.5, 7.3, 0.12)

h = house("cream-flats", CREAM, 8.6)
h.shutters(3.4, 3, "#a5a49c", CREAM).canopy(1.2, 0.18).windows(3.4, 4, 1.2, 1.5, 1.0, None, GREY).ledge().blank(1.8).parapet()
for x in (1.4, 4.2, 6.6):
    h.box(x, 6.9, 0, x + 0.85, 7.5, 0.35, WHITE, "b")

SAND = paint("#d8cba6")
h = house("brown-shop", SAND, 8.0)
h.folding(3.2, 1, "#c4b48a", SAND, 1.4).blank(3.2, SAND, 0, 1.4, 0).canopy(1.4, 0.12, paint("#a99b7c")).windows(3.4, 2, 1.1, 1.5, 1.0, None, paint("#a8573f")).blank(1.4).parapet()

INKED, SLATY = paint("#1c1d20"), paint("#55585a")
h = house("black-shop", WHITE, 9.5)
w = h.long
h.bays(3.0, 1, WHITE, 0, None, 0, width=0.5, head=0.5)
h.box(0.2, 0, -0.3, w - 0.2, 2.55, -0.22, INKED).picture("shutter-tags", 0.25, 0.05, w - 0.25, 2.5, -0.22).box(0.1, 3.0, 0, w - 0.1, 4.75, 0.35, INKED, "b").picture("sign-pojok", 0.2, 3.1, w - 0.2, 4.65, 0.36)
h.y = 3.0
h.blank(6.5)
for x in (0.4, 1.75, 3.1):
    h.box(x, 4.75, 0, x + 0.62, 9.3, 0.06, SLATY, "b")
    for k in range(3):
        h.box(x + 0.06, 8.5 - k * 0.2, 0.06, x + 0.56, 8.62 - k * 0.2, 0.14, WHITE)
h.parapet().box(-0.15, 9.35, -0.35, w + 0.15, 9.65, 0.75, SLATY).box(w - 0.12, 4.9, 0, w + 0.05, 9.4, 0.6, SLATY)

h = house("gang-tower", WHITE, 13.0)
w = h.long
h.blank(13.0).parapet().ledge(0.2, 0.2)
for k in range(30):
    h.box(0.35, 5.2 + k * 0.25, 0, 0.55, 5.27 + k * 0.25, 0.012, BLACK, "b")
h.picture("gg6", w - 1.3, 6.9, w - 0.3, 8.9, 0.06).box(1.0, 9.2, 0, 1.15, 9.45, 0.012, BLACK, "b")
f = side_of(h, 1)
f.blank(13.0)

STONE = paint("#8d8271")
# The post at the mouth of Gang 6: river stones, cream corners, a flat concrete roof.
CORNER = paint("#d8b184")
h = house("stone-stall", STONE, 3.6, side=paint("#6d5a46"))
w = h.long
h.blank(3.6).picture("stones", 0.24, 0.02, w - 0.2, 3.5, 0.02)
h.box(0, 0, 0, 0.24, 3.6, 0.06, CORNER, "b").box(w - 0.2, 0, -0.02, w, 3.6, 0.06, CORNER, "b").box(0.24, 0, 0, w - 0.2, 0.42, 0.09, paint("#4d3d33"), "b")
h.box(0.72, 1.9, 0.05, w - 0.24, 3.42, 0.1, paint("#2c2320"), "b")
for k in range(7):
    h.box(0.8, 2.75 + k * 0.09, 0.1, w - 0.3, 2.81 + k * 0.09, 0.13, paint("#463a33"), "b")
for k in range(6):
    h.box(0.86 + k * 0.13, 1.96, 0.1, 0.89 + k * 0.13, 2.72, 0.13, BLACK, "b")
SLAB_TOP = paint("#7b7168")
h.box(-0.15, 3.5, -3.0, w + 0.75, 3.76, 0.75, SLAB_TOP).box(-0.1, 3.44, -3.0, w + 0.7, 3.5, 0.7, CORNER)
h.box(0.46, 0.05, 0.3, 1.52, 2.12, 0.36, paint("#2f9161")).picture("sapta", 0.46, 0.05, 1.52, 2.55, 0.37)
h.box(w + 0.26, 3.2, 0.42, w + 0.31, 3.46, 0.47, paint("#a02a20")).picture("sign-wedang", w - 0.06, 2.52, w + 0.64, 3.22, 0.47)
f = side_of(h, 1)
f.blank(3.6).picture("stones", 0.2, 0.02, 2.1, 1.7, 0.02).box(0, 0, 0, 0.2, 3.6, 0.05, CORNER, "b").box(0.3, 1.75, 0, 1.9, 3.4, 0.05, paint("#2c2320"), "b").box(2.1, 0, 0, f.long, 3.6, 0.04, paint("#b58f63"), "b")

h = house("plain-deco", WHITE, 8.0)
w = h.long
h.blank(3.6, WHITE, 0, 1.6, 0).open(3.6, 3, WHITE, 1.6, None, 0, back="#241f1b", head=0.7, width=0.3)
h.windows(4.4, 1, 1.5, 1.3, 1.5, None, WHITE, 3, (), 3.2, 5.6, 3.6).blank(4.4, WHITE, 0, 3.2, 3.6).blank(4.4, WHITE, 5.6, None, 3.6)
h.y = 8.0
h.parapet().ledge(0.14, 0.12)
h.box(5.75, 4.9, 0, 6.5, 6.5, 0.05, OFF, "b").box(2.35, 4.9, 0, 3.05, 6.5, 0.05, OFF, "b").picture("sign-ring", 1.0, 6.0, 2.2, 7.4, 0.08)
# The weathered pillar beside the lane, with the electricity meters.
h.box(0, 0, 0, 1.6, 3.35, 0.22, OFF, "b")
h.box(0.95, 1.7, 0.22, 1.35, 2.55, 0.42, BLACK).box(1.05, 1.95, 0.42, 1.25, 2.3, 0.44, paint("#8b9092")).box(0.62, 1.75, 0.22, 0.86, 2.1, 0.34, paint("#cfc6ac")).box(1.38, 1.85, 0.22, 1.56, 2.15, 0.34, paint("#2f7d68"))
for k, (x, y, dx, dy) in enumerate(((0.3, 0.9, 0.25, 0.5), (1.2, 0.3, 0.3, 0.9), (0.1, 2.7, 0.7, 0.3), (0.7, 2.6, 0.02, 0.75), (1.14, 2.55, 0.02, 0.8), (0.2, 1.6, 0.12, 0.3))):
    h.box(x, y, 0.22, x + dx, y + dy, 0.235, BLACK if dx < 0.05 else paint("#b7b2a6") if k < 5 else paint("#7f9fb5"), "b")
h.box(1.62, 2.1, 0.25, 1.68, 2.75, 0.75, paint("#7a5638"))
TAUPE = paint("#8f8577")
for x0, x1 in ((1.6, 4.6), (4.7, w + 0.1)):
    h.canopy(1.5, 0.06, TAUPE, 4.0, x0, x1, drop=0.85)
    n = round((x1 - x0) / 0.34)
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        h.part.quad([(a, 3.2, 1.51), (a, 2.98, 1.51), ((a + b) / 2, 2.86, 1.51), (b, 2.98, 1.51), (b, 3.2, 1.51)], TAUPE)
h.box(4.7, 0.95, 0.5, w - 0.3, 1.08, 0.72, WHITE).box(4.7, 0, 0.5, w - 0.3, 0.14, 0.72, WHITE)
for k in range(12):
    x = 4.8 + k * (w - 5.2) / 11
    h.box(x - 0.05, 0.14, 0.56, x + 0.05, 0.95, 0.66, WHITE, "td")
h.hedge(4.8, w - 0.4, 1.0, 0.5, 0.42)

BRICKED = paint("#7d2f28")
h = house("maroon-canopy", WHITE, 7.0, side=paint("#8f8c84"))
w = h.long
h.open(3.0, 5, WHITE, back="#4a201c", head=0.3)
for k in (0, 4):
    h.box(k * w / 5 + 0.2, 0.02, -0.12, (k + 1) * w / 5 - 0.2, 2.7, -0.08, BRICKED, "b")
h.canopy(1.7, 0.9, BRICKED, 3.0)
for k in range(int(w / 0.3)):
    h.box(k * 0.3, 3.0, 1.7, k * 0.3 + 0.03, 3.9, 1.72, paint("#5e211c"), "b")
h.y = 3.9
h.windows(3.1, 1, 1.9, 1.1, 0.55, None, BRICKED, 3, (0.5,), 0.6, 4.4, 3.9).blank(3.1, WHITE, 0, 0.6, 3.9).blank(3.1, WHITE, 4.4, 5.6, 3.9)
h.windows(3.1, 2, 1.1, 1.0, 0.55, None, BRICKED, 2, (0.5,), 5.6, None, 3.9)
h.y = 7.0
h.parapet()
for x, top in ((0.25, 8.3), (5.0, 8.3), (w - 0.35, 7.6)):
    h.box(x - 0.3, 3.9, 0, x + 0.3, top, 0.35, WHITE, "b").box(x - 0.2, top - 0.75, 0.35, x + 0.2, top - 0.35, 0.37, BRICKED, "b").box(x - 0.45, top, -0.2, x + 0.45, top + 0.16, 0.5, BRICKED)
h.box(0, 7.0, -0.3, 5.0, 8.1, 0, WHITE).box(0, 8.1, -0.35, 5.0, 8.26, 0.3, BRICKED).box(5.0, 7.0, -0.35, w, 7.18, 0.35, BRICKED)
h.picture("sign-melati", 0.8, 6.35, 4.4, 7.0, 0.05)
for k in range(5):
    h.box(5.8 + k * 0.95, 6.75, 0, 5.92 + k * 0.95, 7.0, 0.3, BRICKED, "b")

# Seen from across the street: a shop behind square white panels, the old coffee house
# with its painted figures, an empty plot, a white villa with columns, and the yellow front.
h = house("panel-store", paint("#dfe0dc"), 10.9, side=paint("#a9a89f"))
h.open(3.3, 3, paint("#23304f"), back="#2a2c33").box(0, 3.3, 0, h.long, 3.6, 1.3, paint("#d8d6cf"), "b")
h.box(0.6, 2.75, 1.0, h.long * 0.5, 3.3, 1.25, paint("#25418a"))
h.y = 3.6
h.blank(7.3)
for k in range(1, 13):
    h.box(k * h.long / 13 - 0.025, 3.6, 0, k * h.long / 13 + 0.025, 10.9, 0.03, paint("#a4a59f"), "b")
for k in range(1, 8):
    h.box(0, 3.6 + k, 0, h.long, 3.65 + k, 0.03, paint("#a4a59f"), "b")
h.parapet().picture("store-print", h.long * 0.36, 3.7, h.long * 0.96, 6.1, 0.08, paint("#c9c7c0"))

h = house("lean-to", paint("#c9c1a8"), 3.6, side=paint("#8f897b"))
h.open(3.6, 1, paint("#7a6a4a"), back="#3a3026")
w = h.long
h.part.quad([(-0.2, 2.6, 1.6), (w + 0.1, 2.6, 1.6), (w + 0.1, 4.0, -0.2), (-0.2, 4.0, -0.2)], "roof-tile-old")
h.part.quad([(-0.2, 2.55, 1.6), (-0.2, 3.95, -0.2), (w + 0.1, 3.95, -0.2), (w + 0.1, 2.55, 1.6)], WOOD)
h.box(0, 0, -5, w, 8.4, -4.4, paint("#5d5b52"), "d")
r = random.Random(4)
for k in range(26):
    h.plant("shrub", r.uniform(0.3, w - 0.3), 3.4 + 4.2 * k / 25, -4.3, r.uniform(0.5, 0.8))

INK, CHALK, POT = paint("#1c1d1f"), paint("#e6e2d4"), paint("#4a2a20")
h = house("old-coffee", CHALK, 5.2, side=paint("#8f897b"))
w = h.long
h.open(2.9, 2, CHALK, back="#33261d", width=0.5).windows(2.3, 3, 0.55, 0.9, 0.35, None, WHITE, 0, ())
# Black bricks with white joints at both ends.
for x0, x1, top in ((0.0, 0.62, 5.2), (w - 0.66, w, 7.0)):
    h.box(x0, 0, -0.3, x1, top, 0.1, CHALK)
    rows = int(top / 0.26)
    for j in range(rows):
        half = 0.5 if j % 2 else 0
        for i in range(-1, 2):
            a, b = x0 + (i + half) * 0.44 + 0.02, x0 + (i + 1 + half) * 0.44 - 0.02
            a, b = max(a, x0 + 0.02), min(b, x1 - 0.02)
            if b - a > 0.06:
                h.box(a, j * 0.26 + 0.02, 0.1, b, j * 0.26 + 0.24, 0.12, INK, "b")
for i in range(8):
    h.box(2.9 + i * 0.3, 0.02, 0.0, 3.17 + i * 0.3, 0.42, 0.06, INK, "b")
h.canopy(1.7, 0.08, paint("#1d5a40"), 3.0, 0.5, w - 0.5, drop=0.75).box(-0.1, 5.05, -0.4, w - 0.6, 5.2, 0.7, CHALK)
h.picture("flag-koffie", w - 2.3, 3.55, w - 0.5, 4.95, 0.75, paint("#17543c")).box(1.4, 5.2, -1.2, w - 0.8, 6.4, -1.1, WHITE)
h.picture("sign-koffie", w * 0.32, 6.3, w * 0.76, 7.9, 0.0)
h.box(w * 0.32 - 0.05, 6.25, -0.15, w * 0.76 + 0.05, 7.95, 0.0, paint("#1d4a38"))
# Two pairs of friends and a basket of flowers. Our own plain figures.
SKIN = paint("#c68f6c")


def friend(x, coat, skirt, cap, high=1.75):
    from math import cos, pi, sin
    z = 0.25
    rings = [(0.0, 0.27), (0.42 * high, 0.25), (0.47 * high, 0.17), (0.6 * high, 0.24), (0.76 * high, 0.22), (0.8 * high, 0.08)]
    for i, ((y0, r0), (y1, r1)) in enumerate(zip(rings, rings[1:])):
        for k in range(8):
            a, b = 2 * pi * k / 8, 2 * pi * (k + 1) / 8
            h.part.quad([(x + r0 * sin(a), 5.2 + y0, z + r0 * cos(a)), (x + r0 * sin(b), 5.2 + y0, z + r0 * cos(b)), (x + r1 * sin(b), 5.2 + y1, z + r1 * cos(b)), (x + r1 * sin(a), 5.2 + y1, z + r1 * cos(a))], skirt if i < 2 else coat)
    ball = [(0.79, 0.07), (0.83, 0.12), (0.89, 0.13), (0.94, 0.11), (1.0, 0.03)]
    for i, ((y0, r0), (y1, r1)) in enumerate(zip(ball, ball[1:])):
        for k in range(8):
            a, b = 2 * pi * k / 8, 2 * pi * (k + 1) / 8
            h.part.quad([(x + r0 * sin(a), 5.2 + y0 * high, z + r0 * cos(a)), (x + r0 * sin(b), 5.2 + y0 * high, z + r0 * cos(b)), (x + r1 * sin(b), 5.2 + y1 * high, z + r1 * cos(b)), (x + r1 * sin(a), 5.2 + y1 * high, z + r1 * cos(a))], SKIN if i < 2 else cap)
    for s in (-1, 1):
        h.box(x + s * 0.24 - 0.06, 5.2 + 0.5 * high, z - 0.02, x + s * 0.24 + 0.06, 5.2 + 0.74 * high, z + 0.12, coat)
    h.box(x - 0.24, 5.2 + 0.52 * high, z + 0.12, x + 0.24, 5.2 + 0.58 * high, z + 0.24, SKIN)


SCARLET = paint("#c0392b")
friend(0.55, paint("#3f7fa6"), paint("#d8d2c4"), SCARLET)
friend(1.25, paint("#2a2d38"), POT, INK, 1.85)
friend(w - 1.75, paint("#2f6db0"), POT, SCARLET, 1.85)
friend(w - 1.15, paint("#7c6a62"), paint("#3a2a26"), SCARLET, 1.95)
h.box(2.35, 5.2, 0.05, 2.95, 5.6, 0.5, paint("#a5742f"))
r = random.Random(6)
for k in range(26):
    a, u = r.uniform(0, 6.28), r.uniform(0, 0.42)
    x, z, y = 2.65 + u * math.cos(a), 0.28 + u * 0.7 * math.sin(a), 5.62 + (0.42 - u) * r.uniform(0.6, 1.4)
    h.box(x - 0.07, y - 0.07, z - 0.07, x + 0.07, y + 0.07, z + 0.07, r.choice((SCARLET, paint("#e3b92f"), paint("#4f8a45"), paint("#d97fa0"))))

# A white villa in the classical manner, three storeys, empty behind its boards.
BONE, SHADE = paint("#eceae6"), paint("#d9d7d2")
h = house("palace", BONE, 12.6, side=paint("#dcdad5"))
w = h.long
h.windows(4.2, 2, 1.0, 1.7, 1.0, None, BLACK, 3, (0.5,)).windows(4.2, 3, 0.95, 2.3, 0.9, None, BLACK, 4, (0.5,)).windows(4.2, 3, 0.95, 2.1, 0.9, None, BLACK, 4, (0.5,))
h.parapet()
h.box(w / 2 - 0.75, 5.1, -0.14, w / 2 + 0.75, 7.5, 0.02, BLACK, "b").box(w / 2 - 0.8, 9.2, 0, w / 2 + 0.8, 11.5, 0.03, BLACK, "b")
for y, d in ((4.0, 0.45), (8.2, 0.4), (12.1, 0.55)):
    h.box(-d * 0.6, y, 0, w + d * 0.6, y + 0.16, d * 0.6, SHADE, "b").box(-d, y + 0.16, 0, w + d, y + 0.36, d, BONE, "b")
    for k in range(int(w / 0.3)):
        h.box(k * 0.3 + 0.08, y - 0.12, 0, k * 0.3 + 0.22, y, d * 0.4, BONE, "b")
column = lambda x, y0, y1, r, z: [h.part.quad([(x + r * math.sin(a), y0, z + r * math.cos(a)), (x + r * math.sin(b), y0, z + r * math.cos(b)), (x + r * math.sin(b), y1, z + r * math.cos(b)), (x + r * math.sin(a), y1, z + r * math.cos(a))], BONE if k % 2 else SHADE) for k in range(12) for a, b in [(2 * math.pi * k / 12, 2 * math.pi * (k + 1) / 12)]]
for x in (w * 0.29, w * 0.71):
    column(x, 4.36, 11.6, 0.2, 0.3)
    h.box(x - 0.34, 11.45, 0, x + 0.34, 12.1, 0.64, SHADE, "b").box(x - 0.28, 4.36, 0, x + 0.28, 4.7, 0.58, SHADE, "b")
    for k in range(5):
        h.box(x - 0.36 + k * 0.15, 11.2, 0.5, x - 0.28 + k * 0.15, 11.5, 0.66, BONE)
# Round heads over the outer windows of the top storey.
for x in (w / 6, w * 5 / 6):
    arch = [(x + 0.475 * math.cos(math.pi * k / 10), 11.4 + 0.42 * math.sin(math.pi * k / 10)) for k in range(11)]
    h.part.quad([(px, py, 0.01) for px, py in arch], BLACK)
    for (ax, ay), (bx, by) in zip(arch, arch[1:]):
        out = lambda px, py: (x + (px - x) * 1.25, 11.4 + (py - 11.4) * 1.3)
        h.part.quad([(ax, ay, 0.08), (*out(ax, ay), 0.08), (*out(bx, by), 0.08), (bx, by, 0.08)], SHADE)


def pediment(x0, x1, y, tall, z, deep):
    m = (x0 + x1) / 2
    h.part.quad([(x0, y, z), (x1, y, z), (m, y + tall, z)], SHADE)
    for a, b, flip in (((x0 - 0.2, y - 0.05), (m, y + tall), 1), ((m, y + tall), (x1 + 0.2, y - 0.05), 1)):
        h.part.quad([(a[0], a[1], z + 0.2), (b[0], b[1], z + 0.2), (b[0], b[1] + 0.26, z + 0.2), (a[0], a[1] + 0.26, z + 0.2)], BONE)
        h.part.quad([(a[0], a[1] + 0.26, z + 0.2), (b[0], b[1] + 0.26, z + 0.2), (b[0], b[1] + 0.26, z - deep), (a[0], a[1] + 0.26, z - deep)], BONE)
        h.part.quad([(a[0], a[1], z), (b[0], b[1], z), (b[0], b[1], z + 0.2), (a[0], a[1], z + 0.2)][::-1], SHADE)
    for k in range(9):
        a = math.pi * k / 8
        h.box(m + 0.5 * math.cos(a) - 0.07, y + 0.18 + 0.3 * math.sin(a), z, m + 0.5 * math.cos(a) + 0.07, y + 0.3 + 0.36 * math.sin(a), z + 0.07, BONE, "b")


pediment(0.3, w - 0.3, 12.6, 1.5, 0.4, 2.2)
for x in (0.75, 1.15, w - 2.2, w - 1.8):
    column(x, 0, 3.3, 0.15, 2.1)
h.box(0.3, 3.3, 0, w - 1.4, 3.75, 2.4, BONE, "b")
pediment(0.3, w - 1.4, 3.75, 1.35, 2.25, 2.2)

YELLOW, PALEYELLOW = paint("#e0a02c"), paint("#eab84c")
h = house("castle", YELLOW, 9.0)
w = h.long
h.open(3.3, 1, YELLOW, 1.2, w - 0.6, 0, back="#5b4a35").blank(3.3, x1=1.2, y=0).blank(3.3, x0=w - 0.6, y=0)
h.box(0.15, 0, 0, 0.95, 2.5, 0.02, paint("#a8741c"), "b")
h.y = 3.3
h.blank(5.7).parapet()
h.box(0.9, 3.3, 0, w, 3.6, 0.5, PALEYELLOW, "b").box(1.2, 3.75, 0, w - 0.4, 4.75, 0.05, "glass-black", "b").box(0.6, 4.95, 0, w + 0.05, 5.2, 0.6, PALEYELLOW, "b")
h.picture("board-seni", 1.9, 5.5, w - 0.2, 8.5, 0.35, WHITE)
h.box(0.5, 0, 0, 1.15, 10.2, 0.4, YELLOW, "d").box(0.4, 10.2, -0.5, 1.25, 10.45, 0.5, PALEYELLOW)
for k in range(5):
    x = 1.7 + k * (w - 2.4) / 4
    h.box(x - 0.55, 9.0, -0.4, x + 0.55, 9.55 if k % 2 else 10.0, 0.1, YELLOW)
h.box(w - 0.5, 5.2, 0, w, 10.1, 0.3, YELLOW, "d")
f = side_of(h, 3)
f.blank(9.0)
for k in range(7):
    f.box(f.long - 2.0 - k * 2, 9.0, -0.4, f.long - 0.9 - k * 2, 9.5, 0.02, YELLOW)

COAL = paint("#4d4a48")
h = house("dark-castle", COAL, 8.6)
h.folding(3.4, 5, "#2e4f57", paint("#38474b")).canopy(1.2, 0.18, COAL).windows(3.6, 8, 0.8, 1.9, 0.9, None, BLACK, 1).ledge(0.2, 0.25).blank(1.6).parapet()
for k in range(14):
    x = (k + 0.2) * h.long / 14
    h.box(x, 8.6, -0.35, x + 0.75, 9.3, 0.05, COAL)

# Not in any photograph: plain old shophouses.
for name, colour, shutter in (("guess-c", "#e4e2da", "#a9aaa4"), ("guess-d", "#cdc6b8", "#86897f")):
    h = house(name, paint(colour), 7.6)
    h.shutters(3.4, 3, shutter).canopy(1.4, 0.18).windows(3.4, 4, 1.3, 1.6, 1.0, None, WHITE).ledge(0.25, 0.35).blank(0.8).parapet()

CONCRETE = paint("#96948e")
h = house("grey-stairs", CONCRETE, 13.6)
h.open(4.0, 2, CONCRETE, back="#4c4a47").windows(3.2, 2, 2.4, 1.6, 0.9, None, BLACK, 2)
h.slats(6.4, paint("#6d6b66"), DARK, 0.7, 0.2, 0.6, 3.6).blank(6.4, x0=3.6, y=7.2).blank(6.4, x1=0.6, y=7.2).parapet()
f = side_of(h, 1)
f.blank(13.6)
for k in range(9):
    f.box(1.0, 2.4 + k * 1.15, 0, 4.6, 2.55 + k * 1.15, 0.8, DARK, "b")

# The old shop with murals.
h = house("mural", paint("#c6beaa"), 6.4, side=paint("#a39b88"))
h.blank(2.9, paint("#3f9d97")).picture("mural-street", 0.05, 0.06, h.long * 0.64, 2.86, 0.0)
h.shutters(2.9, 3, "#a19a8c", paint("#8f8672"), h.long * 0.65, None, 0)
h.canopy(1.0, 0.16, paint("#8f8672")).windows(3.5, 5, 1.6, 1.0, 1.4, None, "timber", 3).parapet()
h.box(0, 6.4, -1.8, 5.0, 10.4, 0.1, paint("#cfc8b6")).ledge(0.2, 0.2, paint("#8f8672"), 10.5, 0, 5)
for x in (0.6, 2.4, 4.2):
    h.box(x, 6.6, 0.1, x + 0.08, 10.2, 0.32, "metal", "b")
for k in range(4):
    h.box(0.5, 7.0 + k, 0.24, 4.4, 7.06 + k, 0.32, "metal")
r = random.Random(4)
for k in range(12):
    x, y = r.uniform(0.2, h.long - 1.8), r.uniform(3.2, 6.0)
    h.box(x, y, 0, x + r.uniform(0.4, 1.5), y + r.uniform(0.15, 0.5), 0.012, paint(r.choice(("#8d8577", "#a49c8b", "#756c59"))), "b")
f = side_of(h, 3, wall=paint("#a39b88"))
f.blank(6.4).picture("mural-side", 0.6, 0.1, f.long - 0.3, 2.8, 0.0)

h = house("electronics", WHITE, 12.0)
h.shopfront(3.8, 3, RED, WHITE).box(0, 3.8, 0, h.long, 4.9, 0.9, RED, "b").picture("sign-elektro", 0.5, 3.9, h.long - 0.5, 4.8, 0.92)
h.y = 4.9
h.blank(3.0, RED, None, h.long * 0.45, 4.9).windows(3.0, 2, 1.7, 1.8, 0.6, WHITE, STEEL, x0=h.long * 0.45)
h.curtain(4.1, 6, 3, "glass-blue").parapet(colour=WHITE)
f = side_of(h, 4)
f.blank(4.9, WHITE).curtain(7.1, 12, 4, "glass-blue", x0=f.long - 14).blank(7.1, WHITE, None, f.long - 14, 4.9)

h = house("motor-hall", WHITE, 8.4)
h.shopfront(4.4, 6, STEEL, WHITE).box(0, 4.4, 0, h.long, 5.6, 0.8, RED, "b").picture("sign-motor", h.long * 0.3, 4.5, h.long * 0.7, 5.5, 0.82).blank(1.2, WHITE)
h.y = 5.6
h.ribbed(2.8, "#d6d8d8", 0.5).parapet()

h = house("grey-bank", paint("#c7cacb"), 15.0)
h.shopfront(4.4, 5, STEEL, h.wall).canopy(2.0, 0.3, WHITE)
for k in range(3):
    h.windows(3.3, 7, 2.2, 1.7, 0.9, None, STEEL, 1, glass="glass-blue").ledge(0.35, 0.4, WHITE)
h.parapet().picture("sign-bank", h.long * 0.32, 13.6, h.long * 0.68, 14.9, 0.4, paint("#1f6f8b"))
f = side_of(h, 1)
for k in range(4):
    f.windows(3.7, 9, 2.0, 1.7, 1.0, None, STEEL, 1, glass="glass-blue")

# A white front with a pediment before a long tiled roof, and a narrow store beside it.
h = house("bank-cafe", WHITE, 5.0, roof=paint("#a55c40"), rise=2.6)
w = h.long
FERN = paint("#33403a")
h.windows(3.4, 1, 1.7, 2.3, 0.35, None, FERN, 3, (0.25,), 0.6, 3.2).windows(3.4, 1, 1.3, 2.6, 0.03, None, BLACK, 1, (0.8,), 3.2, 5.2, 0).windows(3.4, 1, 1.7, 2.3, 0.35, None, FERN, 3, (0.25,), 5.2, 7.9, 0)
h.y = 3.4
h.blank(5.4).box(0, 0, 0, 0.6, 8.8, 0.18, WHITE, "db").box(7.9, 0, 0, w, 8.8, 0.18, WHITE, "db")
for y, d in ((4.9, 0.3), (5.15, 0.42), (8.65, 0.34)):
    h.box(-d, y, -0.5, w + d, y + 0.14, d, WHITE)
h.box(0, 5.0, -0.5, w, 8.79, -0.02, WHITE, "d")
for x in (3.0, 5.4):
    h.box(x - 0.16, 5.3, 0, x + 0.16, 8.65, 0.14, WHITE, "db")
for x0 in (1.0, 5.95):
    h.box(x0, 6.4, 0, x0 + 1.5, 7.9, 0.02, paint("#6f716f"), "b")
    for k in range(6):
        h.box(x0 + 0.08 + k * 0.26, 6.4, 0.02, x0 + 0.2 + k * 0.26, 7.9, 0.1, WHITE, "b")
h.box(3.75, 6.5, 0, 4.65, 7.7, 0.03, BLACK, "b").picture("sign-griya", 3.3, 5.5, 5.1, 6.2, 0.08)
gable = [(2.6, 8.79), (5.8, 8.79), (4.2, 11.0)]
h.part.quad([(x, y, 0.0) for x, y in gable], WHITE), h.part.quad([(x, y, -0.5) for x, y in gable][::-1], WHITE)
for (ax, ay), (bx, by) in ((gable[0], gable[2]), (gable[2], gable[1])):
    h.part.quad([(ax, ay, 0.3), (bx, by, 0.3), (bx, by + 0.3, 0.3), (ax, ay + 0.3, 0.3)], WHITE)
    h.part.quad([(ax, ay + 0.3, 0.3), (bx, by + 0.3, 0.3), (bx, by + 0.3, -0.6), (ax, ay + 0.3, -0.6)], WHITE)
    h.part.quad([(ax, ay, 0.0), (bx, by, 0.0), (bx, by, 0.3), (ax, ay, 0.3)][::-1], WHITE)
for k in range(4):
    h.box(3.6 + k * 0.16, 9.2 + k * 0.28, 0, 4.8 - k * 0.16, 9.32 + k * 0.28, 0.06, OFF, "b")
for x in (0.25, w - 0.25):
    h.box(x - 0.12, 8.79, -0.3, x + 0.12, 9.25, -0.06, WHITE)


def barrel(g, x0, x1, y, out, tall, colour):
    """A rounded awning."""
    arc = [(y + tall * math.cos(math.pi / 2 * k / 5), out * math.sin(math.pi / 2 * k / 5)) for k in range(6)]
    for (ya, za), (yb, zb) in zip(arc, arc[1:]):
        g.part.quad([(x0, ya, za), (x0, yb, zb), (x1, yb, zb), (x1, ya, za)], colour)
    for x, flip in ((x0, 1), (x1, -1)):
        g.part.quad([(x, y, 0)] + [(x, yy, zz) for yy, zz in arc][::-1][::1], colour) if flip == 1 else g.part.quad(([(x, y, 0)] + [(x, yy, zz) for yy, zz in arc][::-1])[::-1], colour)
    g.part.quad([(x0, y, 0), (x1, y, 0), (x1, y, out), (x0, y, out)], SOFFIT)


CAR = paint("#26272a")
for x0, x1 in ((0.2, 2.9), (3.0, 5.5), (5.6, w - 0.1)):
    barrel(h, x0, x1, 3.0, 1.2, 1.1, CAR)
f = side_of(h, 3)
long = f.long
f.windows(5.0, 1, 1.7, 3.0, 0.03, None, BLACK, 1, (0.8,), long - 11, long - 8, 0).blank(5.0, WHITE, long - 8, None, 0).blank(5.0, WHITE, 0, long - 11, 0)
barrel(f, long - 12.5, long - 6.8, 3.2, 1.3, 1.3, CAR)
f.box(long - 6.2, 0.3, 0, long - 3.4, 2.7, 0.03, paint("#55564f"), "b").box(long - 6.4, 0, 0.6, long - 2.4, 1.3, 1.0, paint("#7d776a"))
for k in range(7):
    f.plant("shrub", long - 6.0 + k * 0.55, 1.25, 0.8, 0.45, plants.MIXED)
for k in (3.0, 6.0, 9.0):
    f.box(k, 2.0, 0, k + 0.7, 2.8, 0.02, BLACK, "b")

h = house("narrow-store", WHITE, 7.6, side=paint("#6c6a63"))
w = h.long
h.folding(3.6, 1, "#2d2a28", WHITE, 0, 2.7).windows(3.6, 1, 0.5, 2.3, 0.9, None, WOOD, 0, (), 2.7, None, 0).canopy(0.9, 0.08, paint("#6f7274"), 3.6)
h.blank(4.0).parapet().ledge(0.2, 0.2).box(w - 0.5, 0, 0, w, 9.6, 0.25, paint("#5b5953"), "d")
for k in range(4):
    h.box(0.35, 4.6 + k * 0.6, 0, 0.95, 4.85 + k * 0.6, 0.08, paint("#9a9c99"), "b").box(1.7, 4.6 + k * 0.6, 0, 2.3, 4.85 + k * 0.6, 0.08, paint("#9a9c99"), "b")
h.box(1.35, 3.7, 0, 1.6, 7.6, 0.14, WHITE, "db").box(1.0, 3.75, 0, 1.9, 4.45, 0.4, paint("#b9bab6"))

# Where Semeru begins: a worn white corner on the left, a terraced one on the right.
h = house("old-corner", WHITE, 7.4)
w = h.long
h.windows(3.7, 3, 1.6, 2.1, 0.75, None, paint("#b9b09a"), 1, (), glass="glass-shop").canopy(1.5, 0.28, WHITE)
h.windows(3.7, 4, 0.62, 1.05, 1.0, None, WHITE, 0, (), 0.7, 4.0, 3.7).blank(3.7, x1=0.7, y=3.7)
h.box(0.6, 4.5, 0, 4.1, 4.62, 0.3, WHITE).box(0.6, 5.85, 0, 4.1, 5.97, 0.3, WHITE)
h.windows(3.7, 1, 0.5, 1.9, 1.4, None, BLACK, 0, (), 4.0, None, 3.7).windows(2.3, 1, 0.5, 1.2, 0.2, None, BLACK, 0, (), 4.0, None, 7.4)
h.box(4.0, 7.4, -4.6, w - 0.01, 9.7, -0.2, WHITE, "d").box(3.8, 9.7, -4.9, w + 0.3, 9.95, 0.35, WHITE)
h.box(4.0, 7.4, -0.3, 4.03, 9.7, 0, WHITE).box(w - 0.02, 7.4, -0.3, w, 9.7, 0, WHITE).ledge(0.18, 0.3, WHITE, 7.4, 0, 4.0)
for x, y, a, b in ((0.3, 3.9, 2.6, 0.5), (4.2, 4.3, 0.7, 1.3), (2.4, 6.2, 1.2, 0.5)):
    h.box(x, y, 0, x + a, y + b, 0.012, paint("#c9c1ae"), "b")
f = side_of(h, 1)
f.windows(3.7, 7, 1.7, 2.1, 0.75, None, paint("#b9b09a"), 1, (), glass="glass-shop").canopy(1.4, 0.28, WHITE)
f.windows(3.7, 2, 0.45, 2.0, 1.3, None, BLACK, 0, (), 0, 3.0, 3.7).windows(3.7, 7, 1.7, 1.2, 1.2, None, WHITE, 2, (), 3.0, None, 3.7)

f = side_of(h, 2, high=8.8)
f.windows(3.7, 3, 1.5, 2.0, 0.8, None, WHITE, 0, (), glass="glass-shop").windows(2.8, 3, 1.2, 2.3, 0.2, None, WHITE, 1, (0.7,)).blank(2.3)
f.box(-0.1, 3.5, 0, f.long + 0.1, 3.72, 1.0, WHITE, "b").box(0, 4.6, 0.75, f.long, 4.72, 0.9, WHITE).box(-0.1, 6.5, 0, f.long + 0.1, 6.72, 0.8, WHITE, "b").box(0, 7.2, -4.5, f.long, 8.75, -0.02, WHITE, "d").box(-0.2, 8.75, -4.6, f.long + 0.2, 9.0, 0.4, WHITE)
for k in range(24):
    x = 0.1 + k * (f.long - 0.2) / 23
    f.box(x - 0.04, 3.72, 0.78, x + 0.04, 4.6, 0.88, WHITE, "td")

h = house("terrace-corner", WHITE, 7.9)
w = h.long
# One tower of storeys around the corner: arcade, small windows, balcony, name.
SLATE = paint("#6d7274")


def terrace(g, x0, x1):
    g.open(4.3, 2, WHITE, x0, x1, 0, back="#3a332c", head=0.7, width=0.7)
    g.windows(3.6, 2, 1.7, 1.2, 1.3, None, WHITE, 3, (0.5,), x0, x1, 4.3)
    g.windows(3.4, 2, 2.0, 2.5, 0.15, None, WHITE, 3, (0.72,), x0, x1, 7.9).blank(2.0, WHITE, x0, x1, 11.3)
    g.box(x0 - 0.2, 4.0, 0, x1 + 0.2, 4.45, 1.5, WHITE, "b").box(x0 - 0.1, 7.6, 0, x1 + 0.1, 7.95, 1.0, WHITE, "b")
    g.box(x0 - 0.1, 11.3, 0, x1 + 0.1, 11.6, 0.9, WHITE, "b").box(x0, 13.1, 0, x1, 13.4, 0.35, WHITE, "b")
    for k in range(5):
        g.box(x0, 8.1 + k * 0.2, 0.92, x1, 8.13 + k * 0.2, 0.95, "metal")
    g.box(x0, 13.4, -0.1, x1, 14.3, -0.06, "glass-teal")


terrace(h, 0, w)
h.box(0.01, 7.9, -7.6, w - 0.01, 13.3, -0.22, WHITE, "d").box(0, 13.3, -7.6, w, 13.42, 0, GREY)
h.box(0.9, 13.4, -7.4, w - 0.3, 17.2, -1.2, SLATE, "d").box(0.3, 17.2, -8.0, w + 0.3, 17.5, -0.4, SLATE)
h.box(1.6, 14.2, -1.2, w - 1.0, 16.4, -1.14, "glass-blue").box(0.84, 14.2, -6.6, 0.9, 16.4, -2.0, "glass-blue")
h.picture("sign-teras", 0.8, 11.75, w - 0.8, 12.95, 0.1)
f = side_of(h, 6)
long = f.long
terrace(f, long - 7.6, long)
f.picture("sign-teras", long - 6.6, 11.75, long - 1.2, 12.95, 0.1)
LAMP = paint("#23221f")


def wall_lamps(g, xs, y=3.0):
    for x in xs:
        g.box(x - 0.09, y, 0, x + 0.09, y + 0.38, 0.22, LAMP).box(x - 0.05, y + 0.08, 0.22, x + 0.05, y + 0.28, 0.24, "bulb")


m = long - 7.6
f.windows(4.3, 2, 2.3, 2.7, 0.35, None, WHITE, 3, (0.33, 0.66), 0, 6.4, 0)
f.windows(4.3, 1, 2.6, 2.4, 0.05, None, WHITE, 3, (0.4, 0.75), 6.4, 10.4, 0).open(4.3, 3, WHITE, 10.4, m, 0, back="#3a332c", head=0.7, width=0.4)
fan = [(8.4 + 1.3 * math.cos(math.pi * k / 12), 2.45 + 1.0 * math.sin(math.pi * k / 12)) for k in range(13)]
f.part.quad([(x, y, 0.01) for x, y in fan], "glass-black")
for (ax, ay), (bx, by) in zip(fan, fan[1:]):
    big = lambda x, y: (8.4 + (x - 8.4) * 1.22, 2.45 + (y - 2.45) * 1.28)
    f.part.quad([(ax, ay, 0.07), (*big(ax, ay), 0.07), (*big(bx, by), 0.07), (bx, by, 0.07)], WHITE)
    f.part.quad([(8.4, 2.45, 0.03), (ax - 0.02, ay, 0.03), (ax + 0.02, ay, 0.03)], WHITE)
wall_lamps(f, (0.35, 3.2, 6.2, 10.6, 13.0, 15.3))
f.windows(3.6, 7, 1.7, 1.2, 1.4, None, WHITE, 2, (0.5,), 0, m, 4.3).box(0, 4.0, 0, m, 4.35, 1.3, WHITE, "b").picture("sign-teras", 7.2, 4.4, 13.2, 5.6, 0.12)
# A roof garden behind a rail, with the cooling boxes below its edge.
f.box(0, 7.55, 0, m, 7.9, 0.5, WHITE, "b")
r = random.Random(12)
for k in range(34):
    f.plant("shrub" if k % 3 else "tuft", r.uniform(0.2, m - 0.3), 7.84, 0.28, r.uniform(0.3, 0.55) * (1 if k % 3 else 1.7), plants.MIXED)
for k in range(8):
    f.box(0.8 + k * 2.1, 8.1, -0.2, 1.7 + k * 2.1, 8.7, 0.15, paint("#d9dad6"))
for y in (9.0, 9.35, 9.7):
    f.box(0, y, -1.0, m, y + 0.05, -0.95, LAMP)
for k in range(10):
    f.box(k * m / 9 - 0.03, 7.9, -1.0, k * m / 9 + 0.03, 9.75, -0.94, LAMP)

# The western half: another corner with a balcony, and a covered deck on its roof.
f = side_of(h, 5, high=9.2)
w5 = f.long
f.windows(4.2, 3, 2.0, 2.6, 0.45, None, WHITE, 3, (0.33, 0.66)).windows(3.4, 2, 2.4, 2.4, 0.4, None, WHITE, 4, (0.33, 0.66)).blank(1.6)
f.box(-1.3, 3.95, 0, w5, 4.25, 1.3, WHITE, "b").box(-1.0, 7.35, 0, w5 - 3, 7.6, 0.9, WHITE, "b")
wall_lamps(f, (0.3, 2.75, 5.5, 7.9))
f = side_of(h, 4, high=9.2)
long4 = f.long
e = long4 - 6.4
f.windows(4.2, 7, 2.0, 2.5, 0.45, None, WHITE, 3, (0.33, 0.66)).box(0, 3.95, 0, long4 + 1.3, 4.25, 1.3, WHITE, "b")
wall_lamps(f, [0.2 + k * long4 / 7 for k in range(8)])
f.windows(3.4, 4, 2.0, 1.2, 1.2, None, WHITE, 3, (0.5,), 0, e, 4.2).windows(3.4, 1, 3.4, 2.4, 0.4, None, WHITE, 5, (0.33, 0.66), e, None, 4.2)
f.blank(0.4, WHITE, 0, e, 7.6).blank(1.6, WHITE, e, None, 7.6).box(0, 7.0, 0, e, 7.2, 0.6, WHITE, "b").box(e, 7.35, 0, long4 + 0.9, 7.6, 0.9, WHITE, "b")
for g, x0, x1 in ((f, e, long4 + 0.9), (DONE[-2], -0.9, w5 - 3)):
    for y in (4.75, 5.0, 5.25):
        g.box(x0, y, 0.85, x1, y + 0.04, 0.89, LAMP)
f.box(e, 9.2, -5.6, long4, 9.3, 0, GREY).box(e, 10.2, -5.6, e + 0.12, 10.24, 0, LAMP)
for x, z in ((e + 0.2, -0.3), (long4 - 0.3, -0.3), (e + 0.2, -5.4), (long4 - 0.3, -5.4)):
    f.box(x - 0.1, 9.3, z - 0.1, x + 0.1, 11.6, z + 0.1, WHITE)
f.part.quad([(e - 0.5, 11.9, 0.6), (long4 + 0.6, 11.9, 0.6), (long4 + 0.6, 11.4, -6), (e - 0.5, 11.4, -6)], paint("#3c3733"))
f.part.quad([(e - 0.5, 11.8, 0.6), (e - 0.5, 11.3, -6), (long4 + 0.6, 11.3, -6), (long4 + 0.6, 11.8, 0.6)], WOOD)
f.box(e, 9.3, -0.08, long4, 10.15, -0.05, "glass-blue").box(long4 - 0.1, 9.3, -5.4, long4 - 0.07, 10.15, 0, "glass-blue")
for k in range(26):
    x = r.uniform(0.4, long4 - 0.6)
    f.plant("shrub" if k % 3 else "tuft", x, 7.14 if x < e else 7.54, 0.35 if x < e else 0.5, r.uniform(0.3, 0.55) * (1 if k % 3 else 1.7), plants.MIXED)

# ---- Jl. Semeru, both sides ----

DUST = paint("#a89d88")
h = house("semeru-worn", DUST, 7.4)
w = h.long
h.folding(3.2, 5, "#8e8f88", paint("#8b7f6c")).canopy(1.2, 0.35, paint("#b7ab94")).blank(1.0, paint("#a08d74"))
h.windows(3.2, 7, 1.2, 1.7, 0.7, paint("#cfc8b8"), BLACK, 1, (0.6,)).parapet()
r = random.Random(21)
for k in range(12):
    x = r.uniform(0, w - 1.5)
    h.box(x, 3.6, 0, x + r.uniform(0.5, 1.6), 3.75 + r.uniform(0, 0.5), 0.012, paint(r.choice(("#8f5d43", "#7c705d", "#c0b49d"))), "b")
h.picture("tag-wall", w * 0.62, 0.7, w * 0.62 + 1.9, 2.1, 0.02)

VERMILION, NAVY = paint("#a92a32"), paint("#27479b")
h = house("semeru-red", WHITE, 11.6)
w = h.long
h.blank(11.6, WHITE, 0, 2.7).windows(3.0, 1, 1.4, 2.0, 0.4, None, VERMILION, 1, (0.5,), 0.6, 2.4, 7.4)
h.open(3.8, 3, WHITE, 2.7, w - 0.5, 0, back="#4a4d52", width=0.3).curtain(6.9, 13, 5, "glass-blue", WHITE, 2.7, w - 0.5, 3.8)
h.box(2.7, 3.6, 0, w, 3.95, 0.5, NAVY, "b").box(2.6, 10.7, -0.3, w + 0.1, 11.9, 0.7, VERMILION).box(w - 0.5, 0, 0, w, 10.7, 0.45, NAVY, "db").blank(11.6, WHITE, w - 0.5, None, 0)
h.y = 11.6
h.parapet()

h = house("semeru-white", OFF, 10.6)
h.folding(3.5, 3, "#8a2f2c", OFF).canopy(1.3, 0.2, OFF).windows(3.5, 3, 1.8, 1.8, 0.8, None, GREY, 2).windows(2.8, 3, 1.8, 1.4, 0.7, None, GREY, 2).blank(0.8).parapet()
for k in range(9):
    h.box(0.3 + k * h.long / 9, 10.6, -0.3, 1.0 + k * h.long / 9, 11.0, 0.1, WHITE)

CLAY = paint("#8f4f37")
h = house("semeru-brick", CLAY, 8.6)
w = h.long
h.shopfront(3.6, 2, BLACK, CLAY, 0, w - 2.6).blank(5.0).parapet()
for k in range(14):
    h.box(0, 3.9 + k * 0.33, 0, w - 2.6, 3.93 + k * 0.33, 0.015, paint("#7a402c"), "b")
h.box(w - 2.6, 0, 0, w - 0.4, 6.3, 0.7, STEEL, "db")
for k in range(9):
    h.box(w - 2.55 + k * 0.25, 0, 0.7, w - 2.5 + k * 0.25, 6.3, 0.72, paint("#8e9294"), "b")
h.box(w - 0.35, 0, 0.3, w - 0.15, 7.0, 0.5, WHITE).picture("cakes-1", w - 1.9, 4.95, w - 0.7, 6.05, 0.85, VERMILION).picture("cakes-2", w - 1.9, 3.7, w - 0.7, 4.75, 0.85, VERMILION)
f = side_of(h, 1)
f.blank(8.6)

MOSS = paint("#b3ad97")
h = house("semeru-green", MOSS, 4.4, side=paint("#8d8876"))
w = h.long
h.folding(3.9, 1, "#2f6b58", MOSS, 0.3, 6.6, head=1.3).blank(3.9, MOSS, 0, 0.3, 0).blank(3.9, MOSS, 6.6, None, 0).blank(0.5)
h.box(0.5, 2.6, -0.1, 6.4, 3.0, -0.05, paint("#26332d"), "b").box(-0.2, 3.9, -0.4, w + 0.2, 4.5, 1.6, paint("#9d978a")).picture("tag-wall", 7.1, 0.9, 9.0, 2.4, 0.03)
h.part.quad([(0.4, 4.52, 1.3), (w, 4.52, 1.3), (w, 6.0, -7), (0.4, 6.0, -7)], paint("#8c4a3c"))
h.part.quad([(w, 4.4, 1.3), (w, 4.4, -7), (w, 6.0, -7)], MOSS), h.part.quad([(0.4, 4.4, 1.3), (0.4, 6.0, -7), (0.4, 4.4, -7)], MOSS)

h = house("semeru-louvres", WHITE, 9.8, side=OFF)
w = h.long
h.windows(3.4, 3, 1.5, 1.8, 0.9, None, WOOD, 1).canopy(1.1, 0.16, WHITE).windows(3.3, 2, 1.6, 1.4, 1.0, None, WHITE, 3, (0.5,), 0, 5.4).blank(3.3, WHITE, 5.4, None, 3.4).windows(3.1, 2, 1.6, 1.3, 0.9, None, WHITE, 3, (0.5,), 0, 5.4).blank(3.1, WHITE, 5.4, None, 6.7).parapet()
h.box(-0.2, 6.5, 0, 5.4, 6.75, 1.0, WHITE, "b").box(-0.2, 6.75, 0.85, 5.4, 7.5, 0.98, WHITE).box(5.4, 0, -4.2, 8.4, 11.6, 0.5, WHITE, "db").box(5.1, 11.6, -4.5, 8.8, 11.85, 0.95, WHITE)
for k in range(9):
    h.box(6.0, 4.1 + k * 0.5, 0.5, 7.8, 4.45 + k * 0.5, 0.52, "glass-black", "b").box(5.9, 4.45 + k * 0.5, 0.5, 7.9, 4.55 + k * 0.5, 0.72, WHITE, "b")
for k in range(6):
    h.box(5.7 + k * 0.42, 10.6, 0.5, 5.9 + k * 0.42, 10.8, 0.51, BLACK, "b")
f = side_of(h, 3)
f.blank(9.8, OFF)
for k in range(12):
    f.box(1 + k * 1.05, 8.9, 0, 1.3 + k * 1.05, 9.15, 0.012, BLACK, "b")

h = house("semeru-slats", paint("#d2d0c8"), 8.2)
h.shopfront(3.4, 4, BLACK, paint("#2c2a29")).canopy(1.4, 0.2, paint("#2c2a29")).slats(4.2, paint("#4a3a2e"), paint("#1f1c1a"), 0.3).blank(0.6).parapet()
h.box(-0.3, 8.0, -8, h.long + 0.3, 8.35, 1.4, paint("#6a5a4b"))

h = house("semeru-rattan", paint("#8f8b80"), 9.4, side=paint("#7c776b"))
w = h.long
h.open(2.9, 1, paint("#8d2a28"), back="#4a1d1a").blank(0.7, paint("#d9a79a")).windows(2.9, 1, 3.4, 1.7, 0.7, None, GREY, 5, (0.5,)).windows(2.9, 1, 3.4, 1.7, 0.6, None, GREY, 5, (0.5,)).parapet()
h.picture("sign-rotan", 0.3, 2.95, w - 0.3, 3.5, 0.06).box(-0.1, 6.3, 0, w + 0.1, 6.5, 0.9, paint("#7a7567")).box(-0.1, 9.2, -0.2, w + 0.1, 9.4, 0.9, paint("#7a7567"))

h = house("semeru-blue", WHITE, 7.6)
w = h.long
h.folding(3.4, 4, "#2f5fae", paint("#b03a36"))
h.windows(4.2, 5, 1.3, 1.8, 0.9, None, GREY, 1).parapet().box(0, 3.35, 0, w, 3.55, 1.2, WHITE, "b").box(0, 4.45, 1.12, w, 4.55, 1.2, NAVY)
for k in range(int(w / 0.22)):
    h.box(k * 0.22, 3.55, 1.14, k * 0.22 + 0.09, 4.45, 1.18, NAVY, "td")


# Its long side towards the hotel's forecourt: grey pilasters below, lime above.
LIME = paint("#a3bd34")
cafe = next(d for d in DONE if d.name == "terrace-corner")
for i in (1, 2):
    f = side_of(cafe, i)
    n = f.long
    f.blank(7.9, WHITE, 0, 0.9 if i == 1 else 0.01, 0).blank(4.4, paint("#8e9293"), 0.9 if i == 1 else 0.01, None, 0).blank(3.5, LIME, 0.9 if i == 1 else 0.01, None, 4.4)
    for k in range(int(n / 2.6) + 1):
        x = (1.0 if i == 1 else 0.1) + k * 2.6
        if x + 0.35 < n:
            f.box(x, 0, 0, x + 0.35, 4.6, 0.14, paint("#777c7e"), "b")
    f.box(0.9 if i == 1 else 0, 4.4, 0, n, 4.62, 0.18, paint("#6e7375"), "b").box(7.8 if i == 1 else 0, 7.9, -0.12, n, 8.8, -0.08, "glass-teal")

# The hotel, on its own plot: a low front block behind a forecourt, ten storeys behind that.
MID = paint("#8c9092")
PALE, EAVE = paint("#c5cecb", 0.2), paint("#474b50")
h = house("hotel-front", WHITE, 17.8)
w = h.long
h.curtain(5.8, 11, 2, PALE, WHITE, 0.7, w - 1.3, 0).blank(5.8, WHITE, 0, 0.7, 0).blank(5.8, WHITE, w - 1.3, None, 0).box(-0.3, 5.8, 0, w + 0.3, 6.3, 1.0, paint("#98a1a6"), "b")
h.blank(0.5, WHITE, y=5.8).windows(3.1, 1, 3.0, 2.5, 0.25, None, WHITE, 2, (0.55,), 0.8, 4.6, 6.3, glass=PALE).windows(3.1, 1, 3.2, 2.5, 0.25, None, WHITE, 2, (0.55,), 5.4, 9.4, 6.3, glass=PALE)
h.blank(3.1, WHITE, 0, 0.8, 6.3).blank(3.1, WHITE, 4.6, 5.4, 6.3).blank(3.1, WHITE, 9.4, None, 6.3).blank(8.4, WHITE, y=9.4)
h.picture("sign-singgah", 9.8, 6.9, 13.0, 8.5, 0.1)
# The grey box that hangs out over the entrance, with four windows.
h.box(3.4, 9.2, 0, w - 1.1, 17.5, 1.1, MID, "b")
for x in (5.6, 9.0):
    for y in (10.6, 14.4):
        h.box(x, y, 1.1, x + 1.9, y + 1.5, 1.14, WHITE, "b").box(x + 0.08, y + 0.08, 1.14, x + 1.82, y + 1.42, 1.15, PALE, "b")
h.box(-0.9, 15.0, -5.5, 3.4, 17.8, 1.1, WHITE).box(3.4, 17.5, 0, w, 17.8, 1.12, WHITE, "b")
for k in range(5):
    h.box(w - 0.95, 9.9 + k * 1.6, 0, w - 0.05, 10.5 + k * 1.6, 0.03, "glass-black", "b")
h.box(-0.9, 17.8, 1.0, w, 18.8, 1.05, "glass-teal").box(-0.9, 17.8, -5.5, -0.85, 18.8, 1.05, "glass-teal")
# A storey set back on top of it, under a dark roof that reaches out.
h.box(4.4, 17.8, -7.1, w - 0.5, 24.2, -1.3, MID).box(3.6, 17.8, -7.1, 4.4, 24.2, -0.9, EAVE).box(3.0, 24.2, -7.2, w + 0.7, 24.7, -0.1, EAVE)
h.box(5.4, 18.2, -1.3, w - 1.2, 20.0, -1.25, PALE, "b").box(5.4, 21.6, -1.3, w - 1.2, 23.3, -1.25, PALE, "b")
for k in range(7):
    x = 5.4 + k * (w - 6.65) / 6
    h.box(x, 18.2, -1.25, x + 0.07, 20.0, -1.2, WHITE, "b").box(x, 21.6, -1.25, x + 0.07, 23.3, -1.2, WHITE, "b")
f = side_of(h, 3)
f.blank(6.3).windows(2.9, 2, 1.0, 1.1, 1.0, None, WHITE, 1, ()).windows(2.9, 2, 1.0, 1.1, 1.0, None, WHITE, 1, ()).windows(2.9, 2, 1.0, 1.1, 1.0, None, WHITE, 1, ()).blank(2.8)
# The forecourt: lawn, hedge, flag, and a mirror post with the name.
h.box(-0.6, 0, 8.4, 6.6, 0.22, 11.2, paint("#a9a59a")).box(-0.45, 0.22, 8.55, 6.45, 0.26, 11.05, paint("#6f8a35"))
r = random.Random(31)
for k in range(3):
    h.plant("bush", 1.7 + k * 1.7, 0.2, 9.7, r.uniform(0.85, 1.05))
for k in range(16):
    h.plant("tuft" if k % 2 else "shrub", r.uniform(0.6, 5.8), 0.22, r.uniform(8.9, 10.7), r.uniform(0.45, 0.7) * (1.5 if k % 2 else 0.8), plants.MIXED)
h.box(3.4, 0.2, 8.85, 3.46, 6.4, 8.91, STEEL).box(3.46, 5.5, 8.87, 4.5, 5.85, 8.89, RED).box(3.46, 5.15, 8.87, 4.5, 5.5, 8.89, WHITE)
h.box(6.0, 0.2, 9.4, 6.4, 3.6, 9.6, STEEL)

h = house("hotel", MID, 30.0)
w = h.long
# Above the front block: louvres, a white slab, a grey one.
h.blank(30.0, MID, y=0).box(1.5, 17.5, 0, 4.9, 30.6, 0.5, WHITE, "b").box(4.9, 17.5, -4, w, 31.6, 0.25, paint("#9b9d9c"), "")
h.box(1.2, 30.6, -4, 5.0, 30.9, 0.9, WHITE)
for k in range(4):
    h.slats(2.7, STEEL, BLACK, 0.2, 0.08, 0, 1.5, 18.0 + k * 3.1).box(0, 20.7 + k * 3.1, 0, 1.5, 21.1 + k * 3.1, 0.3, MID, "b")
for x in (7.0, 9.6):
    h.box(x, 28.4, 0.25, x + 1.5, 29.3, 0.29, WHITE, "b").box(x + 0.07, 28.47, 0.29, x + 1.43, 29.23, 0.3, PALE, "b")
# The north wing: a lime frame around the windows of the stairs, then white, then grey.
f = side_of(h, 2, high=30.0)
f.blank(9.0).windows(21.0, 1, 0.1, 0.1, 10, None, MID, 0, (), 0, 9.6, 9.0)
for k in range(7):
    f.windows(3.0, 4, 1.5, 0.9, 1.1, None, WHITE, 1, (), 9.6, None, 9.0 + k * 3.0)
f.box(0.6, 10.4, 0, 1.8, 29.4, 2.2, LIME, "b").box(5.6, 10.4, 0, 6.8, 29.4, 2.2, LIME, "b").box(0.6, 28.6, 0, 6.8, 29.6, 2.25, LIME, "b").box(0.6, 10.0, 0, 6.8, 10.6, 2.25, LIME, "b")
f.box(1.8, 10.6, 0, 5.6, 28.6, 1.8, LIME, "b")
for k in range(6):
    for x in (2.0, 3.8):
        y = 10.9 + k * 2.98
        f.box(x, y, 1.8, x + 1.6, y + 2.3, 1.84, WHITE, "b")
        for a in (0.07, 0.82):
            f.box(x + a, y + 0.07, 1.84, x + a + 0.71, y + 1.5, 1.86, PALE, "b").box(x + a, y + 1.57, 1.84, x + a + 0.71, y + 2.23, 1.86, PALE, "b")
for x in (1.85, 3.66, 5.45):
    f.box(x, 10.6, 1.8, x + 0.1, 28.6, 1.95, EAVE, "b")
f.box(6.8, 8.0, -3, 9.4, 32.0, 1.6, WHITE)
# The south side, over the café's roofs.
f = side_of(h, 7, high=32.4)
f.blank(8.4, WHITE)
for k in range(8):
    y = 8.4 + k * 2.9
    f.windows(2.9, 4, 2.4, 1.0, 1.1, WHITE, "metal", 3, (), 0, 15, y)
    f.curtain(2.3, 5, 1, "glass-black", MID, 15, 22.5, y, 1.0).box(15, y - 0.4, 0, 22.5, y + 0.02, 1.3, MID, "b").box(15, y + 2.3, 0, 22.5, y + 2.6, 1.0, MID, "b")
f.box(15, 8.0, 0, 15.1, 32, 1.0, MID, "b").box(22.4, 8.0, 0, 22.5, 32, 1.0, MID, "b")
f.blank(24.8, WHITE, 22.5, 26.5, 8.4).blank(21.6, MID, 26.5, None, 8.4)
f.box(0, 29.9, -11, 26.5, 32.4, -0.01, WHITE, "d").box(22, 32.4, -5, 26.9, 33.4, 1.2, WHITE).blank(1.4, WHITE, 0, 22.5, 31.6)
f.picture("sign-hotel", 15.2, 32.6, 22.0, 36.0, 0.4, MID)

# Next door: a white house under a wide tiled roof, behind a grey wall.
h = house("tile-house", OFF, 6.6, roof=RUST, rise=3.6)
w = h.long
h.blank(3.1, paint("#7d8184")).windows(3.5, 5, 2.6, 1.5, 1.0, None, WHITE, 2, ()).canopy(1.6, 0.14, RUST, 2.9, None, None, drop=0.5)
f = side_of(h, 3)
f.blank(3.1, paint("#7d8184")).windows(3.5, 4, 2.4, 1.5, 1.0, None, WHITE, 2, ())

# ---- The eastern side, from Kahuripan towards the church ----

# A bank behind mirror glass, on a planted terrace, with a big screen at the corner.
SLAB, PANE = paint("#a9b0b5"), paint("#7f95ab", 0.12)
h = house("mirror-bank", SLAB, 19.0)
w = h.long
h.open(4.6, 5, SLAB, w * 0.45, w - 4, 1.6, back="#3d4146", head=0.5, width=0.6).blank(1.6, y=0).blank(4.6, None, 0, w * 0.45, 1.6).blank(4.6, None, w - 4, None, 1.6)
h.y = 6.2
h.curtain(9.6, 20, 7, "glass-blue", paint("#9fb0be")).blank(3.2).parapet().picture("sign-cermin", w * 0.3, 15.9, w * 0.3 + 9, 17.4, 0.1)
f = side_of(h, 1)
f.blank(6.2).curtain(9.6, 12, 7, "glass-blue", paint("#9fb0be")).blank(3.2).box(8, 6.2, 0, 9.2, 19, 0.3, paint("#77818a"), "b")
BASALT = paint("#3a393b")
h.box(6, 0, 0, w + 1.5, 1.5, 4.2, BASALT, "").box(6.3, 1.5, 0.3, w + 1.2, 1.7, 3.9, paint("#6f7d3a"))
r = random.Random(17)
for k in range(34):
    h.plant("bush" if k % 5 == 0 else "shrub", r.uniform(6.8, w + 0.4), 1.62, r.uniform(0.8, 3.4), r.uniform(1.0, 1.4) if k % 5 == 0 else r.uniform(0.5, 1.0), plants.MIXED)
h.box(w - 8.4, 1.6, 3.0, w - 8.0, 9.0, 3.4, WHITE).box(w - 0.8, 1.6, 3.0, w - 0.4, 9.0, 3.4, WHITE).picture("screen", w - 8.0, 3.8, w - 0.8, 8.8, 3.3, BLACK)

h = house("kiosk", paint("#7c7a74"), 4.2)
h.folding(2.9, 1, "#26262a", BLACK).ribbed(1.3, "#cfd6da", 0.3)
f = side_of(h, 6, wall=paint("#3a393b"))
f.blank(2.9, BLACK).ribbed(1.3, "#cfd6da", 0.3).picture("graffiti", 1.0, 0.3, f.long - 0.6, 2.6, 0.02).picture("sign-dijual", 2.2, 3.05, 5.4, 4.0, 0.1)
# A wide advertisement stands on the roof and looks at the crossing.
f.box(-0.4, 4.6, -0.2, f.long + 1.2, 10.4, 0.1, RED).picture("ad-printer", -0.1, 4.9, f.long + 0.9, 10.1, 0.12)
for x in (0.5, f.long / 2, f.long):
    f.box(x - 0.1, 0, 0.1, x + 0.1, 4.8, 0.3, "metal")
f = side_of(h, 5, wall=paint("#8b8983"))
# Along Kahuripan: murals, then the shutters of the shop on the corner; an old brick storey above.
f.blank(4.2)
for k in range(3):
    f.picture(f"mural-k{k}", 0.4 + k * 8.4, 0.1, 8.6 + k * 8.4, 3.1, 0.05)
f.box(26, 0, -0.1, f.long - 0.2, 3.0, 0.03, BLACK, "b").folding(2.9, 3, "#2a2a2e", BLACK, 26.2, -0.4, 0.0)
f.box(4, 4.2, -7, 25.5, 8.6, -0.25, paint("#7b5b4b"), "d").box(3.8, 8.6, -7.2, 25.7, 8.85, -0.1, paint("#5c463c"))
for k in range(5):
    f.box(6 + k * 4, 5.4, -0.26, 8 + k * 4, 7.2, -0.2, "glass-black", "b").box(5.9 + k * 4, 6.25, -0.22, 8.1 + k * 4, 6.35, -0.16, WHITE, "b")

h = house("red-shop", paint("#6b221f"), 7.4)
h.folding(3.4, 2, "#25252a", BLACK).canopy(1.0, 0.12, BLACK).blank(4.0).parapet().picture("sign-dijual", 0.9, 4.4, 3.8, 5.4, 0.08)

h = house("black-mesh", OFF, 13.0)
h.open(3.6, 2, OFF, back="#3a2a28", width=0.4).box(0, 0, 0, 0.4, 3.6, 0.1, RED, "b").box(h.long - 0.4, 0, 0, h.long, 3.6, 0.1, RED, "b")
h.canopy(1.3, 0.2).windows(2.2, 1, h.long - 1.4, 1.5, 0.35, None, BLACK, 5).ledge(0.2, 0.3)
h.slats(3.0, paint("#3c3e42"), BLACK, 0.26, 0.12).ledge(0.3, 0.4, OFF)
h.windows(3.9, 2, 2.6, 1.6, 1.2, paint("#b9b6ad"), GREY, 2).parapet()

# Yellow sheet over the shop, and a blind wall of worn concrete on its southern side.
CEMENT, BLUE = paint("#8d9090"), paint("#1d3f8f")
h = house("hoarding", CEMENT, 9.4)
w = h.long
h.open(3.0, 2, paint("#3a3a3c"), 0, w * 0.55, 0, back="#5a2a22").shutters(3.0, 1, "#b7b5ab", paint("#3a3a3c"), w * 0.55, w, 0).picture("tag-wall", w * 0.62, 0.5, w * 0.94, 2.2, -0.2)
h.box(w * 0.7, 2.75, 0.1, w * 0.95, 3.15, 0.2, RED)
h.y = 3.0
h.blank(1.3, WHITE).ribbed(5.1, "#b39a35", 0.4, 0, w - 0.9).blank(5.1, None, w - 0.9, None, 4.3).parapet().canopy(0.9, 0.1, WHITE, 3.0)
f = side_of(h, 1)
f.blank(9.4)
r = random.Random(31)
for k in range(46):
    x, y = r.uniform(0, 12.6), 9.35 - abs(r.gauss(0, 2.4))
    f.box(x, max(0.1, y - r.uniform(0.8, 3.2)), 0, x + r.uniform(0.1, 0.5), max(0.6, y), 0.008 + k * 0.0002, paint(r.choice(("#7a7d7d", "#9a9d9c", "#6d7070", "#a5a8a6"))), "b")
for x in (0.05, 2.0, 5.6, 9.2):
    f.box(x, 0, 0, x + 0.32, 9.4, 0.12, paint("#7f8282"), "b")
for x in (4.4, 5.0):
    f.box(x, 0.6, 0.15, x + 0.05, 7.6, 0.2, "metal")
for k in range(22):
    f.box(4.4, 0.8 + k * 0.31, 0.15, 5.05, 0.84 + k * 0.31, 0.19, "metal")

h = house("blue-glass", GREY, 22.0)
h.open(4.0, 4, GREY, back="#3b3d40", lit=False)
h.curtain(17.6, 9, 12, "glass-blue", paint("#7fa9c4"), None, h.long - 3.2).blank(17.6, paint("#b3b7ba"), h.long - 3.2, None, 4.0)
h.ledge(0.4, 0.2, RED).parapet()
for i, n in ((1, 16), (5, 5)):
    f = side_of(h, i)
    f.blank(4.0, GREY).curtain(18.0, n, 12, "glass-black" if i == 1 else "glass-blue", STEEL)

TERRA = paint("#c07a5c")
h = house("balconies", paint("#7f8387"), 25.0)
h.shopfront(4.4, 4, STEEL, DARK).canopy(2.4, 0.3, DARK)
for k in range(6):
    y = 4.4 + k * 3.4
    h.blank(3.4, x1=4.4, y=y).windows(3.4, 3, 2.4, 1.6, 0.9, TERRA if k % 3 else h.wall, STEEL, 1, x0=4.4, y=y)
    h.box(9.6, y + 0.1, 0, 15.6, y + 0.32, 1.7, WHITE, "b").box(9.6, y + 0.32, 1.6, 15.6, y + 1.2, 1.68, STEEL)
h.y = 24.8
h.parapet()
for i in (1, 3):
    f = side_of(h, i)
    for k in range(7):
        f.windows(3.5, 9, 2.0, 1.6, 1.0, TERRA if k in (2, 3, 5) else None, STEEL, 1)

h = house("low-white", WHITE, 7.4)
h.windows(3.6, 4, 2.0, 2.4, 0.4, None, BLACK, 2).canopy(1.2, 0.18).windows(3.8, 4, 1.8, 1.5, 1.1, None, BLACK, 2).ledge(0.3, 0.4).parapet()
h = house("red-stripe", WHITE, 13.4)
h.shopfront(3.8, 2, STEEL, WHITE).canopy(1.5, 0.2)
for k in range(3):
    h.windows(3.2, 2, 1.9, 1.5, 0.9, None, GREY, 2, x1=h.long * 0.66, y=3.8 + k * 3.2).blank(3.2, x0=h.long * 0.66, y=3.8 + k * 3.2)
h.box(h.long * 0.72, 6.6, 0, h.long * 0.88, 12.6, 0.12, RED, "b")
h.y = 13.4
h.parapet()
f = side_of(h, 1)
f.blank(13.4)

PALEBLUE, SAND = paint("#aab0bb"), paint("#e0cd8f")
h = house("grey-deco", PALEBLUE, 10.6)
h.shopfront(3.5, 2, BLACK, paint("#cbb98a")).canopy(1.6, 0.2, SAND)
h.balcony(3.2, "metal", 1.1, PALEBLUE, 2).ledge(0.25, 0.7, SAND).windows(3.0, 3, 1.1, 1.4, 0.8, None, BLACK, 1).ledge(0.25, 0.5, SAND).blank(0.9, SAND)
h.box(h.long / 2 - 0.5, 6.7, 0, h.long / 2 + 0.5, 11.2, 0.3, SAND, "d").parapet()

MUSTARD = paint("#c99a4a")
h = house("breeze-cafe", MUSTARD, 6.6)
h.open(3.6, 3, MUSTARD, back="#3a2417", width=0.5).ledge(0.24, 0.9, MUSTARD)
for k in range(4):
    h.box(1.9, 0, 0, h.long - 0.6, 0.6 - k * 0.15, 0.35 + k * 0.32, paint("#a08a66"), "db")
h.pierced(3.0, 0.5, paint("#d8c49a"), paint("#40301f"), 0.56, sides=8, z=0.3).blank(0.02, x0=0).parapet()
h.picture("sign-lentera", h.long * 0.06, 4.4, h.long * 0.62, 6.0, 0.42)

h = house("steel-shutter", paint("#b6b1a5"), 8.2)
h.shutters(3.9, 2, "#a7a396", h.wall).canopy(1.4, 0.2, h.wall).windows(3.4, 4, 1.3, 1.6, 0.9, None, "timber").ledge(0.3, 0.45).blank(0.9).parapet()
h = house("dark-front", paint("#77736e"), 7.8)
# Its ground floor is the clothes shop: distro.py.
h.y = 3.6
h.canopy(1.3, 0.16).windows(3.4, 4, 1.4, 1.5, 0.9, None, GREY).blank(0.8).parapet()
h = house("red-front", paint("#8f8983"), 7.4)
h.folding(3.4, 3, "#7f2b25", paint("#3c3633")).canopy(1.4, 0.16, DARK).pierced(2.6, 0.44, None, BLACK).blank(1.4).parapet()

STONE = paint("#6d6e70")
h = house("stone-front", STONE, 8.4)
h.open(3.4, 2, BLACK, back="#2a2422").box(0, 3.4, 0, h.long, 4.3, 0.5, BLACK, "b").picture("sign-batu", 0.4, 3.45, h.long * 0.62, 4.25, 0.52)
h.y = 4.3
r = random.Random(2)
y = 4.3
while y < 8.3:
    x, tall = 0.0, r.uniform(0.4, 0.7)
    while x < h.long - 0.1:
        w = min(h.long - x, r.uniform(0.8, 1.8))
        h.box(x + 0.02, y + 0.02, 0, x + w - 0.02, min(8.4, y + tall) - 0.02, r.uniform(0.04, 0.16), paint(r.choice(("#6d6e70", "#7a7b7c", "#626365"))), "b")
        x += w
    y += tall
h.blank(4.1).parapet().picture("face", h.long * 0.3, 4.6, h.long * 0.7, 7.4, 0.2)
h.box(h.long * 0.2, 8.4, -0.5, h.long * 0.8, 9.8, 0, STONE)

SUN = paint("#e8b82a")
h = house("yellow-kiosk", SUN, 8.0)
h.folding(3.0, 2, "#c98a8e", paint("#d9a3a5")).box(0, 3.0, 0, h.long, 3.6, 0.4, paint("#5aa38f"), "b").picture("strip-kios", 0.2, 3.03, h.long - 0.2, 3.57, 0.42).blank(4.4, y=3.6)
h.y = 8.0
h.parapet().picture("sign-tiga", 0.4, 4.9, h.long - 0.4, 6.6, 0.1)

FLAME = paint("#d4552a")
h = house("orange-mural", FLAME, 8.8)
h.shopfront(3.1, 2, BLACK, paint("#2a2322")).blank(5.7).parapet().picture("mural-sun", 0.05, 3.15, h.long - 0.05, 8.75, 0.02)

h = house("grey-cube", paint("#a3a5a6"), 10.4)
h.shutters(3.2, 1, "#8d9092", GREY).box(0, 3.2, 0, h.long, 4.2, 0.6, OFF, "b").picture("sign-satria", 0.2, 3.3, h.long - 0.2, 4.1, 0.62)
h.y = 4.2
h.windows(3.0, 1, h.long - 1.0, 2.2, 0.4, None, GREY, 3, (0.33, 0.66)).ribbed(3.2, "#c3c6c7", 0.8).parapet().picture("hexagon", h.long * 0.22, 7.7, h.long * 0.78, 10.1, 0.12)
h.box(-0.12, 3.2, -0.3, 0.12, 10.6, 0.3, MAROON)

h = house("steel-mesh", paint("#777b7f"), 9.0)
h.open(3.4, 2, DARK, back="#2f2a28").box(0, 3.4, 0, h.long, 4.0, 1.0, DARK, "b")
h.y = 4.0
h.pierced(5.0, 0.3, paint("#9a9ea2"), paint("#64686c"), 0.6, z=0.25).parapet().picture("sign-sanggar", h.long * 0.15, 4.9, h.long * 0.85, 7.9, 0.34)

TEAL = "#2f9e82"
h = house("teal", paint(TEAL), 8.8)
h.open(3.3, 3, paint("#25806a"), back="#33413c").canopy(1.5, 0.14, paint("#25806a"), drop=0.2).ribbed(5.5, TEAL, 0.6).parapet()
h.box(0, 8.8, -4, h.long, 9.0, 0.6, paint("#25806a"))

OCHRE = paint("#a8854e")
h = house("balcony-shop", OCHRE, 7.4, roof=RUST, rise=1.6)
h.open(3.3, 2, paint("#5a4327"), back="#3d2c1c").balcony(4.1, "metal", 1.2, OCHRE, 2)
h = house("purple-shop", paint("#c8b083"), 7.4, roof=RUST, rise=1.6)
h.open(3.1, 2, paint("#5d3264"), back="#40264a").box(0, 3.1, 0, h.long, 4.6, 0.3, WHITE, "b").picture("sign-rupa", h.long * 0.2, 3.3, h.long * 0.8, 4.3, 0.32)
h.y = 4.6
h.windows(2.8, 1, h.long - 0.6, 1.9, 0.4, None, WHITE, 8, (0.7,))

h = house("noodles", paint("#d8cfae"), 9.6)
h.folding(3.6, 3, "#b5432a", paint("#7d3322")).box(0, 3.6, 0, h.long, 6.0, 0.5, paint("#2c2b2a"), "b").picture("sign-bakmi", 0.15, 3.7, h.long - 0.15, 5.9, 0.52)
h.y = 6.0
h.windows(3.6, 2, 2.2, 1.2, 1.0, None, "timber", 3, hood=paint("#5a4a3a")).ledge(0.3, 0.5, OFF).parapet()

h = house("black-bank", BLACK, 17.0)
h.shopfront(4.0, 3, STEEL, BLACK).box(0, 4.0, 0, h.long, 5.9, 1.0, paint("#c8cbcd"), "b").picture("sign-aruna", 0.4, 4.15, h.long - 0.4, 5.75, 1.02)
h.y = 5.9
h.curtain(11.1, 9, 8, "glass-black", DARK).parapet(colour=BLACK)
for i in (1, 3):
    f = side_of(h, i, wall=BLACK)
    f.blank(5.9).curtain(11.1, 11, 8, "glass-black", DARK)

h = house("arcade", paint("#b3aca0"), 8.8)
h.folding(3.5, 6, "#45423f", paint("#6d675d")).canopy(1.9, 0.24, paint("#8d877b")).windows(3.3, 7, 1.7, 1.5, 0.9, None, "timber", 3).ledge(0.3, 0.6).blank(0.9).parapet()
h.box(3.0, 8.8, -5.0, 11.4, 11.2, -0.3, paint("#cf9a3b"), "d")
for x in range(3, 11):
    h.box(x + 0.4, 8.9, -0.3, x + 0.5, 11.1, -0.24, paint("#a97b2a"), "b")

OLDGREY = paint("#a8a294")
h = house("concrete", OLDGREY, 9.2, side=paint("#8f897b"))
h.folding(3.7, 3, "#3c3937", paint("#77715f")).canopy(1.8, 0.24, paint("#8d877b")).box(0, 3.95, 0, h.long, 4.9, 0.3, OLDGREY, "b").picture("sign-riang", h.long * 0.3, 4.05, h.long * 0.95, 4.75, 0.32)
h.y = 4.9
h.windows(3.1, 4, 1.4, 1.5, 0.8, None, "timber", 2).ledge(0.25, 0.4).blank(0.5)
for k in range(int(h.long / 0.5)):
    h.box(k * 0.5 + 0.12, 8.5, -0.2, k * 0.5 + 0.36, 9.2, -0.02, OLDGREY, "d")
h.box(0, 9.2, -0.3, h.long, 9.4, 0.12, OLDGREY)

# The covered car park: a gable with green boards.
SAGE = paint("#4f7f6a")
h = house("parking-shed", paint("#dfe3dd"), 5.0, roof=None)
h.shutters(3.4, 1, "#5d6b66", SAGE, 5.6, 9.6, 0).blank(5.0, x1=5.6, y=0).blank(5.0, x0=9.6, y=0).blank(1.6, x0=5.6, x1=9.6, y=3.4)
w, top = h.long, 8.9
h.part.quad([(0, 5.0, 0), (w, 5.0, 0), (w / 2, top, 0)], h.wall)
for a, b in (((-0.6, 4.6), (w / 2, top + 0.1)), ((w / 2, top + 0.1), (w + 0.6, 4.6))):
    h.part.quad([(a[0], a[1], 0.3), (b[0], b[1], 0.3), (b[0], b[1] + 0.3, 0.3), (a[0], a[1] + 0.3, 0.3)], SAGE)
    q = [(a[0], a[1] + 0.3, 0.3), (b[0], b[1] + 0.3, 0.3), (b[0], b[1] + 0.3, -30), (a[0], a[1] + 0.3, -30)]
    h.part.quad(q, "roof-slate")
    h.part.quad([(x, y - 0.3, z) for x, y, z in q][::-1], SOFFIT)
h.part.quad([(w, 5.0, -29.4), (0, 5.0, -29.4), (w / 2, top, -29.4)], h.wall)
for x0, x1, y0, y1 in ((w / 2 - 2.6, w / 2 - 2.35, 3.4, 6.2), (w / 2 + 2.35, w / 2 + 2.6, 3.4, 6.2), (w / 2 - 2.6, w / 2 + 2.6, 6.2, 6.5), (w / 2 - 0.8, w / 2 + 0.8, 6.5, 7.6)):
    h.box(x0, y0, 0, x1, y1, 0.1, SAGE, "b")
h.picture("sign-parkir", 5.5, 3.6, 9.8, 5.2, 0.35, SAGE)

h = house("white-shutters", WHITE, 4.6)
h.shutters(3.6, 2, "#c5c7c4", WHITE).blank(1.0).parapet()
h = house("blue-front", GREY, 13.6)
h.shopfront(3.2, 2, STEEL, BLUE).box(0, 3.2, 0, h.long, 6.2, 0.4, BLUE, "b").picture("sign-koperasi", 0.5, 3.8, h.long - 0.5, 5.6, 0.42)
h.y = 6.2
h.ribbed(7.4, "#a4a9ab", 0.3).parapet()
f = side_of(h, 3)
f.ribbed(13.6, "#a4a9ab", 0.5)
h = house("sea-glass", paint("#9fbdb2"), 13.0)
h.shopfront(3.2, 2, STEEL, paint("#3b9a8d")).box(0, 3.2, 0, h.long, 4.0, 0.5, paint("#3b9a8d"), "b").picture("strip-laut", 0.2, 3.25, h.long - 0.2, 3.95, 0.52)
h.y = 4.0
h.curtain(9.0, 4, 9, "glass-teal", paint("#8fb7aa")).parapet()
h = house("arcade-hall", paint("#4b4a47"), 9.6)
h.open(3.4, 6, paint("#55534f"), back="#26241f").canopy(1.4, 0.2, paint("#3c3b38"))
h.curtain(6.0, 16, 4, "glass-black", paint("#33322f")).parapet()
h.picture("sign-pertokoan", h.long * 0.1, 9.9, h.long * 0.9, 12.3, 0.1)
for k in range(5):
    h.box(h.long * (0.12 + k * 0.19), 9.5, -0.2, h.long * (0.12 + k * 0.19) + 0.08, 12.2, 0.0, "metal")
h = house("row-end", OFF, 7.2, roof=RUST, rise=1.8)
h.folding(3.4, 5, "#5a5650", paint("#8b8679")).canopy(1.6, 0.16).windows(3.8, 7, 1.2, 1.6, 1.1, None, "timber")


# ---- Between the houses: footbridge, garden walls, bus shelter ----

def between(p, q):
    """A free-standing piece drawn from p to q."""
    h = House.__new__(House)
    h.a, h.b = p, q
    h.long = math.hypot(q[0] - p[0], q[1] - p[1])
    h.c, h.s = (q[0] - p[0]) / h.long, (q[1] - p[1]) / h.long
    h.part, h.body, h.y, h.high, h.wall, h.name = Shape(), Shape(), 0.0, 0.0, WHITE, "street"
    h.taken, h.plain, h.trade, h.tone, h.busy, h.flat = [], True, None, None, 0, False
    DONE.append(h)
    return h


xy = lambda p: (p["x"], p["z"])
NAVY = paint("#25285c")
h = between(xy(PLAN["bridge"]["to"]), xy(PLAN["bridge"]["from"]))
L = h.long
for z, flip in ((1.1, 1), (-1.1, -1)):
    # Beams with six-sided holes.
    n = round(L / 1.15)
    for k in range(n):
        a, b = k * L / n, (k + 1) * L / n
        m, r = (a + b) / 2, 0.33
        hexagon = [(m + r * math.cos(t * math.pi / 3), 5.7 + r * math.sin(t * math.pi / 3)) for t in range(6)]
        for q in ([(a, 5.1), (b, 5.1), (b, 5.7), hexagon[0], hexagon[5], hexagon[4], hexagon[3], (a, 5.7)], [(a, 5.7), hexagon[3], hexagon[2], hexagon[1], hexagon[0], (b, 5.7), (b, 6.3), (a, 6.3)]):
            face = [(x, y, z) for x, y in q]
            h.part.quad(face, NAVY), h.part.quad([(x, y, z - 0.03 * flip) for x, y in q][::-1], NAVY)
    h.box(0, 5.0, z - 0.14, L, 5.12, z + 0.14, NAVY).box(0, 6.26, z - 0.14, L, 6.38, z + 0.14, NAVY)
    for v in (6.75, 7.1, 7.45):
        h.box(0, v, z - 0.02, L, v + 0.05, z + 0.02, NAVY)
    for k in range(int(L / 1.5) + 1):
        h.box(k * 1.5 - 0.03, 6.38, z - 0.03, k * 1.5 + 0.03, 7.5, z + 0.03, NAVY)
h.box(0, 6.3, -1.1, L, 6.4, 1.1, paint("#55565a"))
for x in (0.4, L - 0.4):
    h.box(x - 0.3, 0, -1.2, x + 0.3, 5.1, -0.6, NAVY, "d").box(x - 0.3, 0, 0.6, x + 0.3, 5.1, 1.2, NAVY, "d")
# Tin roofs at the ends, the large picture in the middle.
for x0, x1 in ((-1.5, 6.0), (L - 6.0, L + 1.5)):
    h.box(x0, 9.1, -1.6, x1, 9.2, 1.6, paint("#8b6f5c"))
    for x in (x0 + 0.3, x1 - 0.3):
        for z in (-1.1, 1.1):
            h.box(x - 0.05, 6.4, z - 0.05, x + 0.05, 9.1, z + 0.05, NAVY)
for z, face in ((1.3, 1), (-1.3, -1)):
    h.box(6.8, 6.6, z - 0.12, L - 6.8, 12.6, z + 0.12, GREY)
h.picture("ad-bridge-back", 6.9, 6.7, L - 6.9, 12.5, 1.44)
back = between(xy(PLAN["bridge"]["from"]), xy(PLAN["bridge"]["to"]))
back.picture("ad-bridge", 6.9, 6.7, L - 6.9, 12.5, 1.44)
for k in range(6):
    x = 7.6 + k * (L - 15.2) / 5
    for z in (1.3, -1.3):
        h.box(x - 0.03, 12.6, z - 0.03, x + 0.03, 13.6, z + 0.03, "metal").box(x - 0.18, 13.5, z - 0.1, x + 0.18, 13.62, z + 0.5 * (1 if z > 0 else -1), "metal")
# A stair along each pavement: down towards the church on one side, away from it on the other.
for x, way in ((0.0, 1), (L, 1)):
    steps = 26
    for k in range(steps):
        y1, z0 = 6.35 * (1 - k / steps), way * (1.1 + k * 0.34)
        lo, hi = sorted((z0, z0 + way * 0.34))
        h.box(x - 0.85, y1 - 0.1, lo, x + 0.85, y1, hi, paint("#4a4b52"))
        if k % 4 == 0:
            for s in (-0.85, 0.85):
                h.box(x + s - 0.03, y1, lo, x + s + 0.03, y1 + 1.05, lo + 0.06, NAVY)
    for s in (-0.88, 0.88):
        for up, tall in ((-0.35, 0.3), (1.0, 0.07)):
            q = [(x + s, 6.35 + up, way * 1.1), (x + s, up, way * (1.1 + steps * 0.34)), (x + s, up + tall, way * (1.1 + steps * 0.34)), (x + s, 6.35 + up + tall, way * 1.1)]
            h.part.quad(q, NAVY), h.part.quad(q[::-1], NAVY)

points = [xy(p) for p in PLAN["panelWall"]]
for i, (p, q) in enumerate(zip(points, points[1:])):
    h = between(q, p)
    h.box(0, 0, -0.1, h.long, 2.6, 0.1, paint("#b7b1a3"), "d")
    n = round(h.long / 3.2)
    for k in range(n):
        a = k * h.long / n + 0.35
        h.picture(f"panel-{(i * 3 + k) % 4}", a, 0.35, a + h.long / n - 0.7, 2.25, 0.11)
points = [xy(p) for p in PLAN["hoarding"]]
h = between(points[0], points[1])
h.ribbed(2.1, "#c9c4b8", 0.2, 0, 0.75, 0).box(0.75, 0, -0.1, h.long, 2.15, 0.05, INK, "d").picture("graffiti-dark", 0.78, 0.05, h.long - 0.03, 2.1, 0.06)
h = between(points[1], points[2])
h.box(0, 0, -0.1, h.long, 2.0, 0.05, WHITE, "d").picture("graffiti-white", 0.03, 0.04, h.long - 0.03, 1.96, 0.06)
points = [xy(p) for p in PLAN["whiteWall"]]
for p, q in zip(points, points[1:]):
    h = between(p, q)
    h.box(0, 0, -0.12, h.long, 0.4, 0.14, BLACK, "d").box(0, 0.4, -0.12, h.long, 2.3, 0.12, WHITE, "d")

p, q = [xy(p) for p in PLAN["hotelGap"]]
h = between(p, q)
h.box(0, 0, -0.1, h.long, 6.2, 0.1, WHITE, "d").box(-0.1, 6.2, -2.5, h.long + 0.1, 6.35, 0.4, EAVE)
for k in range(12):
    h.box(h.long - 0.7, 0.9 + k * 0.4, 0.1, h.long - 0.2, 0.94 + k * 0.4, 0.16, STEEL)
points = [xy(p) for p in PLAN["driveWall"]]
for p, q in zip(points, points[1:]):
    h = between(p, q)
    h.box(0, 0, -0.12, h.long, 2.5, 0.12, paint("#777b7e"), "d").box(0, 2.5, -0.18, h.long, 2.64, 0.18, paint("#5c6063"))
    for k in range(int(h.long / 2.4) + 1):
        h.box(min(k * 2.4, h.long - 0.25), 0, -0.2, min(k * 2.4, h.long - 0.25) + 0.25, 2.5, 0.2, paint("#6a6e71"), "d")

# The shelter where buses stop, in front of the red net.
a = HOUSES["lattice"][0]
b = HOUSES["lattice"][1]
u = ((b[0] - a[0]) / 25.9, (b[1] - a[1]) / 25.9)
at = lambda t, out: (a[0] + u[0] * t - u[1] * out, a[1] + u[1] * t + u[0] * out)
h = between(at(11.5, 8.6), at(18.5, 8.6))
DEEP = paint("#23347a")
for x in (0.2, 6.8):
    h.box(x - 0.08, 0, -1.4, x + 0.08, 2.8, -1.24, BLACK).box(x - 0.08, 0, -0.1, x + 0.08, 2.8, 0.06, BLACK)
h.box(-0.3, 2.8, -1.7, 7.3, 3.25, 0.4, DEEP).picture("sign-shelter", 0.2, 2.84, 6.8, 3.22, 0.42)
h.box(0.2, 0.45, -1.3, 6.8, 0.55, -0.85, STEEL).box(0.2, 0.6, -1.36, 6.8, 2.4, -1.32, "glass-black")

# The flower bed at the junction: a low ring of grey stone, and white stones cut to facets.
p = PLAN["planter"]
h = between((p["x"], p["z"]), (p["x"] + 1, p["z"]))
r, n = p["radius"], 28
rim = lambda k, r: (r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n))
for k in range(n):
    (ax, az), (bx, bz) = rim(k, r), rim(k + 1, r)
    (cx, cz), (dx, dz) = rim(k, r - 0.28), rim(k + 1, r - 0.28)
    tone = paint(("#77766f", "#85847c", "#6c6b65")[k % 3])
    h.part.quad([(bx, 0, bz), (ax, 0, az), (ax, 0.5, az), (bx, 0.5, bz)], tone)
    h.part.quad([(ax, 0.5, az), (cx, 0.5, cz), (dx, 0.5, dz), (bx, 0.5, bz)], paint("#a3a29a"))
    h.part.quad([(cx, 0.42, cz), (0, 0.46, 0), (dx, 0.42, dz)], paint("#6f7d3a"))
for x, z in ((3.4, -1.0), (3.1, -2.3), (2.0, -3.2)):
    rings = [[(x + 0.3 * math.cos(t) * math.cos(a), 0.27 + 0.3 * math.sin(t), z + 0.3 * math.cos(t) * math.sin(a)) for a in [2 * math.pi * k / 6 + j * 0.5 for k in range(6)]] for j, t in enumerate((-0.75, 0.0, 0.8))]
    for low, top in zip(rings, rings[1:]):
        for k in range(6):
            h.part.quad([low[(k + 1) % 6], low[k], top[k]], WHITE), h.part.quad([low[(k + 1) % 6], top[k], top[(k + 1) % 6]], WHITE)
    h.part.quad(rings[-1][::-1], WHITE)

# Two more ways into the kampung, each with a name overhead and two frames on top of it.
for way in PLAN["ways"]:
    h = between(xy(way["from"]), xy(way["to"]))
    w = h.long
    y = 2.95 if way["arched"] else 3.0
    # Two small frames stand on the board: a round emblem and a lamp.
    x0, x1 = (w - 2.6, w - 0.25) if way["arched"] else (0.45, 3.1)
    y = 2.95 if way["arched"] else 2.55
    h.picture(way["art"], x0, y, x1, y + 1.0, 0.12)
    h.box(x0 - 0.04, y + 0.26, 0.0, x1 + 0.04, y + 1.04, 0.12, BLACK).box(x0, y - 0.03, 0.0, x1, y + 0.25, 0.1, BLACK)
    for k, art in ((0.32, "emblem-tree"), (0.66, "emblem-lamp")):
        x = x0 + (x1 - x0) * k
        for a, b, c, d in ((-0.28, 0, 0.28, 0.04), (-0.28, 0.5, 0.28, 0.54), (-0.28, 0, -0.24, 0.54), (0.24, 0, 0.28, 0.54)):
            h.box(x + a, y + 1.05 + b, 0.03, x + c, y + 1.05 + d, 0.09, BLACK)
        h.picture(art, x - 0.18, y + 1.12, x + 0.18, y + 1.5, 0.07)
    if way["arched"]:
        for x in (0.0, w - 0.45):
            h.box(x, 0, -0.45, x + 0.45, 1.0, 0, paint("#8a4f35"), "d").box(x - 0.04, 1.0, -0.49, x + 0.49, 1.08, 0.04, WHITE).box(x + 0.04, 1.08, -0.41, x + 0.41, 3.0, -0.04, paint("#d9cba6"))
        bow = [(w * k / 10, 3.9 + 0.95 * math.sin(math.pi * k / 10)) for k in range(11)]
        for (ax, ay), (bx, by) in zip(bow, bow[1:]):
            h.part.quad([(ax, ay, 0.1), (bx, by, 0.1), (bx, by + 0.12, 0.1), (ax, ay + 0.12, 0.1)], paint("#a58a4a"))
            h.part.quad([(ax, ay + 0.12, 0.1), (bx, by + 0.12, 0.1), (bx, by + 0.12, -3.0), (ax, ay + 0.12, -3.0)], paint("#b7b09c"))
            h.part.quad([(ax, ay, -3.0), (bx, by, -3.0), (bx, by, 0.1), (ax, ay, 0.1)], paint("#8f8774"))
    else:
        # A covered lane: dark timber sides, a low ceiling, a gable of rough planks above.
        PLANK, SOOT = [paint(c) for c in ("#7a5b3f", "#8a6a4a", "#6a4d35")], paint("#5b4635")
        r = random.Random(6)
        x = 0.2
        while x < w:
            wide = min(w - x, r.uniform(0.16, 0.3))
            h.box(x, 3.5, -0.3, x + wide - 0.015, 4.05 + max(0, 0.95 * (1 - abs(x - w * 0.62) / (w * 0.62))), -0.22, r.choice(PLANK))
            x += wide
        for p, q in (((-0.2, 4.0), (w * 0.62, 5.2)), ((w * 0.62, 5.2), (w + 0.1, 4.5))):
            h.part.quad([(p[0], p[1], 0.1), (q[0], q[1], 0.1), (q[0], q[1], -7), (p[0], p[1], -7)], paint("#6f5a47"))
            h.part.quad([(p[0], p[1] - 0.12, 0.1), (q[0], q[1] - 0.12, 0.1), (q[0], q[1], 0.1), (p[0], p[1], 0.1)], WOOD)
        h.part.quad([(0, 3.35, -7), (w, 3.35, -7), (w, 3.35, -0.1), (0, 3.35, -0.1)][::-1], SOOT)
        h.box(w - 0.12, 0, -7, w, 3.4, -0.1, SOOT, "d").box(0.0, 2.2, -7, 0.1, 3.4, -2.6, SOOT, "d")
        h.picture("sign-sregep", 0.75, 4.12, 2.75, 4.72, 0.12)
        for z in (-2, -4.5):
            h.box(w / 2 - 0.1, 3.15, z - 0.1, w / 2 + 0.1, 3.33, z + 0.1, "bulb")
        # A menu on legs, plastic stools along a bench, a pot by the pillar.
        h.box(0.12, 0.95, 0.5, 0.9, 1.95, 0.54, BLACK).picture("menu-gang", 0.15, 0.98, 0.87, 1.92, 0.55)
        for x in (0.2, 0.78):
            h.box(x, 0, 0.44, x + 0.04, 0.95, 0.48, BLACK)
        h.box(w - 0.75, 0.68, -3.4, w - 0.3, 0.74, -0.9, WOOD).box(w - 0.77, 0.74, -1.7, w - 0.28, 0.76, -0.9, paint("#1f4fa8"))
        for z in (-3.3, -2.1, -1.0):
            h.box(w - 0.6, 0, z, w - 0.5, 0.68, z + 0.08, WOOD)
        for z in (-3.0, -2.4, -1.8):
            h.box(w - 1.2, 0.38, z, w - 0.9, 0.42, z + 0.3, RED)
            for dx, dz in ((0, 0), (0.25, 0), (0, 0.25), (0.25, 0.25)):
                h.box(w - 1.2 + dx, 0, z + dz, w - 1.15 + dx, 0.38, z + dz + 0.05, RED)
        h.box(w - 0.55, 0, 0.25, w - 0.1, 0.8, 0.65, paint("#4c423b"))
        h.plant("croton", w - 0.33, 0.76, 0.45, 0.7)

# Advertisements on tall posts, with a picture on both sides.
for b in PLAN["boards"]:
    c, s = math.cos(b["facing"]), -math.sin(b["facing"])
    ends = [(b["x"] + c * b["width"] / 2 * k, b["z"] + s * b["width"] / 2 * k) for k in (-1, 1)]
    w, y0, y1 = b["width"], b["foot"], b["foot"] + b["height"]
    colour = paint("#2445a8") if b["art"] in ("ad-kopi", "ad-pasar") else paint("#5e6265")
    h = between(*ends)
    for x in (w / 2,) if w < 5 else (w * 0.25, w * 0.75):
        h.box(x - 0.24, 0, -0.24, x + 0.24, y0 + 0.4, 0.24, colour, "d")
    h.box(-0.08, y0 - 0.08, -0.28, w + 0.08, y1 + 0.08, 0.28, colour).picture(b["art"], 0.05, y0 + 0.05, w - 0.05, y1 - 0.05, 0.29)
    between(*ends[::-1]).picture(b["art"], 0.05, y0 + 0.05, w - 0.05, y1 - 0.05, 0.29)

# The way to the Tugu has a file of its own.
exec(compile(open("scripts/blender/kahuripan.py", encoding="utf8").read(), "kahuripan.py", "exec"))

exec(compile(open("scripts/blender/gajahmada.py", encoding="utf8").read(), "gajahmada.py", "exec"))

# ---- Into a few pieces, so far-off ones need not be drawn ----

PIECES = {}
KAHURIPAN = {h["name"] for h in PLAN["kahuripan"]["KAHURIPAN_HOUSES"]}
for h in DONE:
    if h.long > 0 and not getattr(h, "plain", False):
        worn.dress(h, paint, h.busy)
        if h.flat and not hasattr(h, "turned_from"):
            worn.roof_things(h, paint)
    west = h.a[1] > 514 or (h.a[0] > 230 and h.name in ("patisserie", "garden-hall", "lattice", "white-corner", "green-mart", "batik", "cladding", "photo-shop", "garden-cafe"))
    key = f"{'west' if west else 'east'}-{int((h.points[0][0] if hasattr(h, 'points') else h.a[0]) // 100) + 2}"
    if h.name.startswith("k-") or h.name in KAHURIPAN:
        key = f"kahuripan-{int(h.a[1] // 80)}"
    if h.name.startswith("gm-"):
        key = f"gajahmada-{int((h.a[0] + 1000) // 60)}"
    s = PIECES.setdefault(key, Shape())
    h.settle(s)
    if h.body.verts:
        base = len(s.verts)
        s.verts += h.body.verts
        s.faces += [tuple(i + base for i in f) for f in h.body.faces]
        s.materials += h.body.materials
        h.body = Shape()
built = [s.object(name) for name, s in PIECES.items()]
plants.write("assets/build/ring/plants-row.json")
json.dump(PICTURES, open("assets/build/ring/pictures.json", "w"))

if "preview" in sys.argv:
    north = 1.506
    cams = {c["n"]: c for c in json.load(open("assets/build/ring/cams.json"))}
    for n in map(int, sys.argv[sys.argv.index("preview") + 1:]):
        c = cams[n]
        t = north - math.radians(c["h"])
        dx, dz, dy = -math.sin(t), -math.cos(t), math.tan(math.radians(c["p"]))
        shapes.preview(f"assets/build/ring/row-{n}.png", (c["x"], -c["z"], 2.5), (c["x"] + dx * 10, -(c["z"] + dz * 10), 2.5 + dy * 10), 36 / (2 * math.tan(math.radians(37.5)) * 1917 / 919), (960, 460))
else:
    shapes.export(built, os.path.abspath("assets/build/ring/row.glb"))
