# Jalan Kahuripan: the mosque with its minaret, the school beside it, the bridge, the
# army's district command, and the walls between them. Part of row.py, which runs this
# file with its own tools (house, side_of, between, paint) and adds it to row.glb.
K = PLAN["kahuripan"]
ORANGE, STONE_GREY, PALE_STONE = paint("#c4622a"), paint("#6b6963"), paint("#cfc6b2")
GOLD, GOLD_DARK = paint("#c9a04a", 0.4), paint("#7a5a22")
BROWN, MINT, MINT_DARK = paint("#3f2c25"), paint("#a9c7ae"), paint("#2f5a43")
GREEN_ROOF, PICKET, COPING = paint("#4b7350"), paint("#2e6a4b"), paint("#2f2d2c")
GRILLE = paint("#17181a")


def free(p, q=None, name="k-street"):
    h = between(p, q or (p[0] + 1, p[1]))
    h.name = name
    return h


def pointed(w, tall, steps=5):
    """Half width and height of a pointed arch, as corners from the lower left round to the lower right."""
    spring = tall - w * 1.7
    right = []
    for k in range(steps + 1):
        a = math.acos(min(1, 1 - k / steps * 0.5))
        right.append((w - (w * 2 - 2 * w * math.cos(a)), spring + (w * 1.7) * math.sin(a) / math.sin(math.acos(0.5))))
    return [(-w, 0), (w, 0)] + right + [(-x, y) for x, y in reversed(right[:-1])]


def arch(h, x, y, w, tall, z, colour, rim=None, wide=0.18, proud=0.06):
    """A pointed arch on a wall, with a raised rim."""
    if rim:
        out = pointed(w + wide, tall + wide * 1.6)
        h.part.quad([(x + a, y + b, z + proud) for a, b in out], rim)
        for (a, b), (c, d) in zip(out[1:], out[2:] + out[:1]):
            h.part.quad([(x + c, y + d, z), (x + a, y + b, z), (x + a, y + b, z + proud), (x + c, y + d, z + proud)][::-1], rim)
    h.part.quad([(x + a, y + b, z + proud + 0.02) for a, b in pointed(w, tall)], colour)


def lattice(h, x, y, w, tall, z, cell=0.5):
    """A golden screen in a pointed arch, with openings in a pattern of diamonds."""
    arch(h, x, y, w, tall, z, GOLD, WHITE, 0.3, 0.14)
    for j in range(int(tall / cell)):
        for i in range(-6, 7):
            a, b = (i + 0.5 * (j % 2)) * cell, (j + 0.7) * cell
            room = w * (1 if b < tall - w * 1.7 else max(0, (tall - b) / (w * 1.7)) ** 0.7)
            if abs(a) + cell * 0.4 < room and b + cell * 0.4 < tall:
                r = cell * 0.3
                h.part.quad([(x + a, y + b - r, z + 0.18), (x + a + r, y + b, z + 0.18), (x + a, y + b + r, z + 0.18), (x + a - r, y + b, z + 0.18)], GOLD_DARK)


# ---- The mosque ----

h = house("mosque", WHITE, 12.0)
w = h.long
h.blank(12.0).ledge(0.5, 0.6, WHITE, 12.0).parapet()
h.windows(3.4, 7, 1.8, 2.5, 0.3, WHITE, "timber", 1, (0.8,), y=0.0, x0=2, x1=-2, deep=0.05)
for k in range(5):
    lattice(h, w * (0.12 + 0.19 * k), 4.0, 1.5, 6.6, 0.0)
h.canopy(1.6, 0.25, WHITE, 3.6)
for i, n in ((1, 2), (2, 1), (3, 4), (4, 2), (5, 7), (6, 5)):
    f = side_of(h, i)
    f.blank(8.6).blank(2.6, paint("#c9a877")).blank(0.8).ledge(0.4, 0.5, WHITE)
    for k in range(n):
        x = f.long * (k + 0.5) / n
        arch(f, x, 8.9, min(0.9, f.long / n * 0.36), 1.9, 0.0, GRILLE, WHITE, 0.14)
        if i in (5, 6):
            arch(f, x, 1.2, 0.8, 4.6, 0.0, "glass", WHITE, 0.16)
# The golden dome stands over the middle of the hall.
f = free((-118.6, 286.8))
f.part.spin([(5.6, 11.6), (5.6, 13.6), (5.2, 13.7), (5.2, 14.9)], WHITE, sides=16)
f.part.spin([(5.35, 14.9), (5.45, 15.3), (4.95, 15.4)], GOLD_DARK, sides=24)
f.part.spin([(4.95 * math.cos(t) ** 0.9 if t < 1.5 else 0.0, 15.4 + 5.2 * math.sin(t)) for t in [k * math.pi / 2 / 9 for k in range(9)] + [math.pi / 2]], GOLD, sides=28)
f.part.spin([(0.5, 20.45), (0.22, 20.9), (0.4, 21.2), (0.1, 21.6), (0.22, 22.1), (0.03, 22.5), (0.0, 23.6)], GOLD, sides=10)

# Deep eaves on square columns, with golden screens between them.
h = house("mosque-porch", WHITE, 5.7, side=OFF)
w = h.long
n = 6
h.part.quad([(0, 0.62, -4.4), (w, 0.62, -4.4), (w, 5.0, -4.4), (0, 5.0, -4.4)], paint("#bdb6a6"))
h.part.quad([(0, 0.6, 0.0), (w, 0.6, 0.0), (w, 0.6, -4.4), (0, 0.6, -4.4)], paint("#8e8a83"))
for k in range(4):
    h.box(0, k * 0.15, 1.1 - k * 0.32, w, (k + 1) * 0.15, 1.42 - k * 0.32, paint("#a29d94"), "db")
h.part.quad([(0, 5.0, -4.4), (w, 5.0, -4.4), (w, 5.0, 1.2), (0, 5.0, 1.2)], SOFFIT)
h.box(-0.5, 5.0, 0.9, w + 0.5, 5.7, 1.3, WHITE).box(-0.5, 5.55, -4.6, w + 0.5, 5.7, 0.9, WHITE, "d")
for k in range(n + 1):
    x = 0.4 + k * (w - 0.8) / n
    h.box(x - 0.36, 0.6, -0.4, x + 0.36, 5.0, 0.32, WHITE, "td")
    h.box(x - 0.42, 0.6, -0.46, x + 0.42, 1.6, 0.38, STONE_GREY, "d")
    h.part.quad([(x - 0.27, 2.6, 0.35), (x + 0.27, 2.6, 0.35), (x + 0.27, 4.7, 0.35), (x - 0.27, 4.7, 0.35)], GOLD)
    for j in range(6):
        h.part.quad([(x - 0.12, 2.8 + j * 0.33, 0.37), (x, 2.68 + j * 0.33, 0.37), (x + 0.12, 2.8 + j * 0.33, 0.37), (x, 2.92 + j * 0.33, 0.37)], GOLD_DARK)
for k in range(n):
    x = 0.4 + (k + 0.5) * (w - 0.8) / n
    arch(h, x, 0.65, 1.0, 3.6, -4.38, "glass", WHITE, 0.16)

# The minaret: eight-sided, in four steps with dark eaves, 27 m high.
M = K["MINARET"]
f = free((M["x"], M["z"]))
eave = lambda y, r, inner: [(inner, y - 0.55), (r, y - 0.05), (r, y + 0.12), (inner, y + 0.5)]
turn = math.pi / 8
for profile, colour in (
    ([(2.3, 0), (2.3, 1.1)], STONE_GREY), ([(2.2, 1.1), (2.05, 6.5)], WHITE), (eave(6.9, 3.0, 2.05), BROWN), ([(1.62, 7.3), (1.5, 13.2)], WHITE), (eave(13.6, 2.35, 1.5), BROWN),
    ([(1.38, 14.0), (1.26, 19.6)], WHITE), (eave(20.2, 2.05, 1.26), BROWN), ([(1.55, 20.6), (1.55, 21.3), (1.45, 21.3), (1.45, 20.6)], WHITE), ([(0.98, 20.6), (0.95, 23.0)], WHITE), (eave(23.2, 1.6, 0.95), BROWN),
    ([(1.0, 23.6), (1.08, 24.1), (0.9, 24.8), (0.5, 25.4), (0.14, 25.8), (0.08, 26.4), (0.2, 26.7), (0.03, 27.0), (0.0, 27.9)], paint("#d9d6cd")),
):
    f.part.spin(profile, colour, sides=8, turn=turn)
for k in range(8):
    a = k * math.pi / 4
    n = (math.sin(a), math.cos(a))
    for y, r, wide, tall in ((3.4, 1.98, 0.22, 0.9), (8.4, 1.48, 0.19, 1.1), (11.2, 1.41, 0.19, 1.1), (15.0, 1.26, 0.17, 1.0), (17.5, 1.2, 0.17, 1.0), (21.2, 0.9, 0.2, 1.4)):
        if y == 3.0 and k % 2:
            continue
        d = r * 1.0
        p = (M["x"] + n[0] * d, M["z"] + n[1] * d)
        g = free(p, (p[0] + n[1], p[1] - n[0]))
        arch(g, 0, y, wide, tall, 0.0, paint("#3a3d3a"), paint("#7a4a30"), 0.07, 0.06)

# The stone wall round the corner carries the name; arches of dark ironwork look out of it.
word = {0: "word-masjid", 1: "word-jendral", 2: "word-ahmad", 3: "word-yani"}
points = [xy(p) for p in K["MOSQUE_WALLS"]["corner"]]
r = random.Random(3)
for i, (p, q) in enumerate(zip(points, points[1:])):
    h = free(p, q)
    w = h.long
    h.box(-0.05, 0, -0.3, w + 0.05, 2.5, 0.1, PALE_STONE, "d").box(-0.12, 2.5, -0.36, w + 0.12, 2.7, 0.2, ORANGE)
    for row in range(9):
        x = -0.05 - r.uniform(0, 0.4)
        while x < w:
            long = r.uniform(0.35, 0.75)
            a, b = max(-0.05, x + 0.02), min(w + 0.05, x + long - 0.02)
            if b - a > 0.1:
                h.box(a, row * 0.275 + 0.02, 0.1, b, row * 0.275 + 0.255, 0.1 + r.uniform(0.02, 0.07), paint(r.choice(("#d3cab7", "#c4bba7", "#ddd5c4", "#b9ae98"))), "b")
            x += long
    for k in range(2):
        arch(h, w * (0.27 + 0.46 * k), 0.75, 0.3, 1.25, 0.14, GRILLE, ORANGE, 0.14, 0.08)
    h.picture(word[i], 0.15, 2.72, w - 0.1, 3.55, 0.05)


def grey_pier(h, x0, x1):
    h.box(x0, 0, -0.3, x1, 2.05, 0.18, STONE_GREY, "d").box(x0 - 0.08, 2.05, -0.38, x1 + 0.08, 2.22, 0.26, ORANGE)
    arch(h, (x0 + x1) / 2, 0.55, 0.32, 1.2, 0.18, GRILLE, ORANGE, 0.15, 0.08)
    for s in (-1, 1):
        x = (x0 + x1) / 2 + s * 0.68
        h.box(x - 0.06, 1.45, 0.18, x + 0.06, 1.7, 0.3, BLACK)


def ironwork(h, x0, x1, high=1.75, foot=0.45):
    h.box(x0, 0, -0.12, x1, foot, 0.08, STONE_GREY, "d")
    for y in (foot + 0.1, foot + (high - foot) / 2, high):
        h.box(x0, y - 0.02, -0.03, x1, y + 0.02, 0.01, "metal")
    n = max(1, round((x1 - x0) / 0.42))
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        m, lo, hi = (a + b) / 2, foot + 0.1, high
        for c, d in (((a, lo), (m, (lo + hi) / 2)), ((m, (lo + hi) / 2), (a, hi)), ((b, lo), (m, (lo + hi) / 2)), ((m, (lo + hi) / 2), (b, hi))):
            t = 0.022
            face = [(c[0] - t, c[1], 0.0), (c[0] + t, c[1], 0.0), (d[0] + t, d[1], 0.0), (d[0] - t, d[1], 0.0)]
            face = face if d[1] > c[1] else face[::-1]
            h.part.quad(face, "metal"), h.part.quad(face[::-1], "metal")


points = [xy(p) for p in K["MOSQUE_WALLS"]["yard"]]
h = free(*points)
grey_pier(h, 0, 2.0), ironwork(h, 2.0, h.long / 2 - 0.4), grey_pier(h, h.long / 2 - 0.4, h.long / 2 + 1.6), ironwork(h, h.long / 2 + 1.6, h.long)
points = [xy(p) for p in K["MOSQUE_WALLS"]["school"]]
for i, (p, q) in enumerate(zip(points, points[1:])):
    h = free(p, q)
    n = max(1, round(h.long / 4.6))
    for k in range(n):
        a, b = h.long * k / n, h.long * (k + 1) / n
        if i == 0 and k < 2:
            h.box(a, 0, -0.3, b, 2.05, 0.18, STONE_GREY, "d").box(a, 2.05, -0.38, b, 2.22, 0.26, ORANGE)
            for x in (a + 1.1, b - 1.1):
                arch(h, x, 0.55, 0.36, 1.25, 0.18, GRILLE, ORANGE, 0.15, 0.08)
        else:
            grey_pier(h, a, a + 2.0), ironwork(h, a + 2.0, b)
# The sliding gate, half open.
h = free(xy(K["MOSQUE_GATE"]["from"]), xy(K["MOSQUE_GATE"]["to"]))
grey_pier(h, -0.4, 1.0)
h.box(1.0, 0.1, -0.5, 4.8, 0.2, -0.42, WOOD).box(1.0, 1.75, -0.5, 4.8, 1.85, -0.42, WOOD)
for k in range(24):
    x = 1.0 + k * 3.8 / 23
    h.box(x - 0.02, 0.2, -0.48, x + 0.02, 1.75, -0.44, "metal", "td")

# ---- The school ----

BRICK = paint("#b98d66")
h = house("mosque-school", BRICK, 9.2, side=OFF)
w = h.long
h.blank(9.2).ledge(0.3, 0.3, WHITE, 9.2).parapet()
for x0, x1 in ((0.3, w * 0.24), (w * 0.8, w - 0.3)):
    # Terracotta panels with a pierced pattern.
    h.pierced(8.4, 0.56, paint("#c79a72"), paint("#8c5f3f"), 0.5, x0, x1, y=0.4, z=0.06)
for x in (w * 0.37, w * 0.66):
    arch(h, x, 0.0, 1.65, 8.3, 0.02, paint("#38414a"), WHITE, 0.32, 0.24)
    h.box(x - 1.6, 3.7, 0.2, x + 1.6, 3.9, 0.62, WHITE).box(x - 1.6, 4.72, 0.56, x + 1.6, 4.78, 0.62, "metal")
    for k in range(15):
        h.box(x - 1.55 + k * 0.22, 3.9, 0.58, x - 1.52 + k * 0.22, 4.72, 0.61, "metal", "td")
    for s in (-0.8, 0.8):
        h.box(x + s - 0.55, 0.1, 0.27, x + s + 0.55, 2.7, 0.3, "glass-black").box(x + s - 0.5, 4.2, 0.27, x + s + 0.5, 6.0, 0.3, "glass-black")

h = house("school-white", WHITE, 5.4, roof=RUST, rise=2.6)
h.blank(1.0, STONE_GREY).windows(4.4, 3, 1.5, 1.4, 1.5, None, "timber")
for i in (1, 3):
    f = side_of(h, i)
    f.blank(1.0, STONE_GREY).windows(4.4, 4, 1.5, 1.4, 1.5, None, "timber")
h = house("school-green", paint("#b8d6b0"), 7.6, roof=RUST, rise=2.2)
h.windows(3.6, 3, 1.8, 1.5, 1.2, None, WHITE).windows(4.0, 3, 1.8, 1.5, 1.1, None, WHITE)
f = side_of(h, 1)
f.windows(3.6, 4, 1.8, 1.5, 1.2, None, WHITE).windows(4.0, 4, 1.8, 1.5, 1.1, None, WHITE)

# ---- The bridge ----

for points in K["PARAPETS"]:
    p, q = xy(points[0]), xy(points[1])
    h = free(p, q)
    w = h.long
    h.box(0, 0.0, -0.09, w, 0.82, 0.09, WHITE, "d").box(-0.1, 0.82, -0.24, w + 0.1, 1.08, 0.24, COPING).box(-0.1, 1.08, -0.16, w + 0.1, 1.16, 0.16, COPING).box(0, 0, -0.14, w, 0.12, 0.14, COPING, "d")
    n = round(w / 4.4)
    for k in range(n + 1):
        x = k * w / n
        h.box(x - 0.2, 0, -0.27, x + 0.2, 1.24, 0.27, COPING, "d")
    m = n * 6
    back = free(q, p)
    for k in range(m):
        if k % 6 in (0, 5):
            continue
        x = (k + 0.5) * w / m
        for g, at in ((h, x), (back, w - x)):
            g.part.quad([(at + a, 0.24 + b, 0.1) for a, b in pointed(0.13, 0.42, 3)], paint("#262a26"))


def taper(h, x, z, a, y0, b, y1, colour):
    lo = [(x - a, y0, z - a), (x + a, y0, z - a), (x + a, y0, z + a), (x - a, y0, z + a)]
    hi = [(x - b, y1, z - b), (x + b, y1, z - b), (x + b, y1, z + b), (x - b, y1, z + b)]
    for i in range(4):
        j = (i + 1) % 4
        h.part.quad([lo[j], lo[i], hi[i], hi[j]], colour)
    h.part.quad(hi[::-1], colour)


CONCRETE = paint("#a5a59d")
for p in K["TOWERS"]:
    h = free(xy(p))
    h.part.spin([(0.82, 0), (0.82, 0.5), (0.66, 0.62), (0.66, 0.95), (0.74, 1.02), (0.56, 1.2), (0.5, 1.45), (0.0, 1.45)], COPING, sides=8, turn=turn)
    # Four legs that lean together, tied by blocks, with an iron crown for the lamp.
    for sx in (-1, 1):
        for sz in (-1, 1):
            at = lambda t: 0.3 - 0.17 * t
            for t0, t1 in ((0, 0.5), (0.5, 1)):
                y0, y1 = 1.45 + 4.4 * t0, 1.45 + 4.4 * t1
                c0, c1, k0, k1 = at(t0), at(t1), 0.085 - 0.03 * t0, 0.085 - 0.03 * t1
                lo = [(sx * c0 + a * k0, y0, sz * c0 + b * k0) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                hi = [(sx * c1 + a * k1, y1, sz * c1 + b * k1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                for i in range(4):
                    j = (i + 1) % 4
                    h.part.quad([lo[j], lo[i], hi[i], hi[j]], CONCRETE)
    for k in range(5):
        t = k / 4
        c = 0.3 - 0.17 * t + 0.07
        h.box(-c, 1.5 + 4.2 * t, -c, c, 1.5 + 4.2 * t + 0.26, c, CONCRETE)
    h.part.spin([(0.12, 5.9), (0.34, 6.25), (0.38, 6.5), (0.2, 6.85), (0.05, 7.0), (0.09, 7.12), (0.0, 7.5)], "metal", sides=6)
    h.part.spin([(0.36, 6.28), (0.4, 6.48), (0.3, 6.62)], "bulb", sides=6)

# ---- The district command ----

G = K["KODIM"]
h = house("kodim", MINT, 4.2, side=WHITE, roof=None)
w = h.long
h.blank(0.7, STONE_GREY).windows(3.5, 7, 1.5, 1.7, 0.7, None, MINT_DARK)
D = 12.0
over, ridge, top = 1.3, -D / 2, 9.4
for quad in ([(-over, 4.0, over), (w + over, 4.0, over), (w - 4.5, top, ridge), (4.5, top, ridge)], [(w + over, 4.0, -D - over), (-over, 4.0, -D - over), (4.5, top, ridge), (w - 4.5, top, ridge)],
             [(-over, 4.0, -D - over), (-over, 4.0, over), (4.5, top, ridge)], [(w + over, 4.0, over), (w + over, 4.0, -D - over), (w - 4.5, top, ridge)]):
    h.part.quad(quad, GREEN_ROOF)
for k in range(14):
    # Courses of tiles, so the slope is not one flat sheet.
    t = (k + 0.5) / 14
    y, z = 4.0 + (top - 4.0) * t, over + (ridge - over) * t
    a, b = -over + (4.5 + over) * t, w + over + (-4.5 - over) * t
    h.box(a, y, z - 0.02, b, y + 0.05, z + 0.06, paint("#3f6446"), "bd")
h.part.quad([(-over, 4.0, over), (-over, 4.0, -D - over), (w + over, 4.0, -D - over), (w + over, 4.0, over)][::-1], WHITE)
n = math.hypot(top - 4.0, over - ridge)
lift = lambda t: (4.0 + (top - 4.0) * t + 0.16 * (over - ridge) / n, over + (ridge - over) * t + 0.16 * (top - 4.0) / n)
(y0, z0), (y1, z1) = lift(0.3), lift(0.88)
PICTURES.append({"art": "roof-kodim", "size": [8.4, 4.2], "corners": [h.world(x, y, z) for x, y, z in ((w / 2 - 4.2, y0, z0), (w / 2 + 4.2, y0, z0), (w / 2 + 4.2, y1, z1), (w / 2 - 4.2, y1, z1))]})


def spears(h, x0, x1, foot=0.62, high=1.75, colour=None, tip=GOLD, base=None):
    h.box(x0, 0, -0.18, x1, foot, 0.18, base or STONE_GREY, "d")
    for y in (foot + 0.12, high - 0.22):
        h.box(x0, y - 0.02, -0.02, x1, y + 0.02, 0.02, colour or GRILLE)
    n = max(1, round((x1 - x0) / 0.17))
    for k in range(n):
        x = x0 + (x1 - x0) * (k + 0.5) / n
        h.box(x - 0.014, foot, -0.014, x + 0.014, high - 0.1, 0.014, colour or GRILLE, "td")
        if tip and k % 2 == 0:
            h.box(x - 0.024, high - 0.1, -0.02, x + 0.024, high + 0.02, 0.02, tip)
    m = max(1, round((x1 - x0) / 3.2))
    for k in range(m + 1):
        x = x0 + (x1 - x0) * k / m
        h.box(x - 0.07, foot, -0.07, x + 0.07, high + 0.12, 0.07, colour or GRILLE)


for part in ("left", "right"):
    points = [xy(p) for p in G[part]]
    for p, q in zip(points, points[1:]):
        h = free(p, q)
        spears(h, 0, h.long)
h = free(*(xy(p) for p in G["name"]))
w = h.long
h.box(-0.1, 0, -0.3, w + 0.1, 0.6, 0.22, STONE_GREY, "d").box(0, 0.6, -0.26, w, 2.15, 0.14, paint("#dfe0dc"), "d").box(-0.1, 2.15, -0.34, w + 0.1, 2.32, 0.24, paint("#4c5a51"))
h.picture("sign-kodim-wall", 0.12, 0.7, w - 0.12, 2.08, 0.15)
# A flagpole behind the name.
h.part.spin([(0.09, 0), (0.05, 11.5), (0.0, 11.6)], WHITE, w * 0.52, -1.6, 8)
for k, colour in ((0, paint("#c4161c")), (1, WHITE)):
    y = 11.2 - k * 0.6
    f = [(w * 0.52 + 0.05, y - 0.6, -1.6), (w * 0.52 + 0.5, y - 0.85, -1.5), (w * 0.52 + 0.62, y - 0.3, -1.52), (w * 0.52 + 0.05, y, -1.6)]
    h.part.quad(f, colour), h.part.quad(f[::-1], colour)
h = free(*(xy(p) for p in G["side"]))
h.box(0, 0, -0.18, h.long, 0.55, 0.2, STONE_GREY, "d").box(0, 0.55, -0.14, h.long, 1.75, 0.14, paint("#b9b2a5"), "d").picture("sign-rakyat", 0.5, 0.75, h.long - 0.4, 1.65, 0.15)
h = free(xy(G["gate"]["from"]), xy(G["gate"]["to"]))
w = h.long
for x in (0, w):
    h.box(x - 0.72, 0, -0.55, x + 0.72, 1.55, 0.55, STONE_GREY, "d").box(x - 0.62, 1.55, -0.45, x + 0.62, 3.9, 0.45, paint("#b3aa9b"), "d")
    for k in range(3):
        h.box(x - 0.66 - k * 0.07, 3.9 + k * 0.1, -0.49 - k * 0.07, x + 0.66 + k * 0.07, 4.0 + k * 0.1, 0.49 + k * 0.07, paint("#7d4a2f"))
    h.box(x - 0.3, 4.2, -0.3, x + 0.3, 4.6, 0.3, DARK)
    for z, flip in ((0.46, 1), (-0.46, -1)):
        # A round shield of timber slats.
        for k in range(9):
            a = -0.5 + k * 0.125
            tall = math.sqrt(max(0.02, 0.28 - a * a))
            h.box(x + a - 0.045, 2.75 - tall, min(z, z + 0.05 * flip), x + a + 0.045, 2.75 + tall, max(z, z + 0.05 * flip), paint("#8a5530"))
SLATE = paint("#5a6a74")
h.box(-1.5, 4.6, -0.7, w + 1.3, 5.25, 0.7, SLATE).box(-1.5, 4.52, -0.6, w + 1.3, 4.6, 0.6, paint("#6f3f25"))
h.picture("letters-kodim", 0.1, 5.25, w - 0.1, 6.0, 0.5)
# Iron leaves, folded back.
for x, s in ((0.72, 1), (w - 0.72, -1)):
    for k in range(8):
        h.box(x - 0.02, 0.1, -0.6 - k * 0.3, x + 0.02, 2.0, -0.57 - k * 0.3, GRILLE)
    h.box(x - 0.02, 0.1, -2.8, x + 0.02, 0.16, -0.55, GRILLE).box(x - 0.02, 1.95, -2.8, x + 0.02, 2.0, -0.55, GRILLE)

for points in K["RAILINGS"]:
    points = [xy(p) for p in points]
    for p, q in zip(points, points[1:]):
        h = free(p, q)
        spears(h, 0, h.long, 0.6, 1.65, PICKET, None, COPING)
        for x in (0, h.long):
            h.box(x - 0.3, 0, -0.3, x + 0.3, 1.9, 0.3, COPING, "d")

# Balusters under a rail, by the trees.
points = [xy(p) for p in K["BALUSTERS"]]
PALE_GREEN = paint("#8fae94")
for p, q in zip(points, points[1:]):
    h = free(p, q)
    h.box(0, 0, -0.14, h.long, 0.22, 0.14, PALE_GREEN, "d").box(0, 0.95, -0.12, h.long, 1.1, 0.12, PALE_GREEN)
    n = round(h.long / 0.34)
    for k in range(n):
        x = (k + 0.5) * h.long / n
        wide = 0.16 if k % 9 == 0 else 0.06
        h.box(x - wide, 0.22, -wide * 0.7, x + wide, 0.95 if wide < 0.1 else 1.2, wide * 0.7, PALE_GREEN, "d")

# ---- Between Kayutangan and the bridge ----

points = [xy(p) for p in K["TERRACE"]]
r = random.Random(23)
for p, q in zip(points, points[1:]):
    # A lawn behind a wall of basalt, with round bushes whose young leaves are red.
    h = free(p, q)
    w = h.long
    h.box(0, 0, -0.5, w, 1.25, 0.0, paint("#3a393b"), "d").box(-0.05, 1.25, -0.6, w + 0.05, 1.33, 0.06, paint("#4a494b"))
    h.part.quad([(0, 1.24, -0.55), (w, 1.24, -0.55), (w, 1.9, -4.2), (0, 1.9, -4.2)], paint("#5b7632"))
    for k in range(max(1, int(w / 5.5))):
        h.plant("bush", (k + 0.5) * 5.5 + r.uniform(-0.8, 0.8), 1.4, r.uniform(-2.4, -1.7), r.uniform(1.3, 1.75))
    for k in range(int(w / 0.8)):
        h.plant("tuft" if k % 3 else "shrub", k * 0.8 + r.uniform(0.1, 0.6), 1.2 if k % 3 else 1.25, -0.95, r.uniform(0.7, 1.1) * (1 if k % 3 else 0.5), plants.MIXED)
points = [xy(p) for p in K["MURAL_WALL"]][::-1]
at = 0
for p, q in zip(points, points[1:]):
    h = free(p, q)
    h.box(0, 0, -0.14, h.long, 3.0, 0.1, paint("#b3ab9b"), "d").box(-0.05, 3.0, -0.2, h.long + 0.05, 3.1, 0.16, paint("#8d8678"))
    n = max(1, round(h.long / 7))
    for k in range(n):
        h.picture(f"mural-k{at % 3}", h.long * k / n + 0.1, 0.08, h.long * (k + 1) / n - 0.1, 2.9, 0.12)
        at += 1
