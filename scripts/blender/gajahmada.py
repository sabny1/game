# Jalan Gajah Mada behind the council: the old villa with stalls in its yard, the yellow
# house with its round porch, the city's low offices under corrugated roofs, food stalls,
# garden walls and the corner of Jalan Sultan Agung. Part of row.py, after kahuripan.py,
# whose spears() and free() it uses too. docs/gajahmada.md says what each photograph gave.
G = PLAN["gajahmada"]
RUN = {name: [xy(p) for p in points] for name, points in G["GAJAH_RUNS"].items()}
GREYWALL, ROUGH, YELLOW, OCHRE, PINK = paint("#cfcbc0"), paint("#4d4a47"), paint("#e3b53f"), paint("#d9a24a"), paint("#cf9a8a")
SHEET, SHEET_OLD, SHEET_DARK, RUSTY = "#a7a59c", "#8d8a80", "#6f6d66", "#7d6048"
PIER_GREEN, MESH_GREEN, PALE = paint("#2f4a3a"), paint("#3f8a5c"), paint("#d9d6cc")
FOOT, EARTH, CONCRETE_PAD, POST_GREY = paint("#8a8478"), paint("#6d6152"), paint("#8f8b82"), paint("#7f858a")


def local(h, p):
    """Where a corner of the plan is, seen from the house."""
    x, z = p[0] - h.a[0], p[1] - h.a[1]
    return h.c * x + h.s * z, -h.s * x + h.c * z


def size(h):
    at = [local(h, p) for p in h.points]
    return min(p[0] for p in at), min(p[1] for p in at), max(p[0] for p in at), max(p[1] for p in at)


def sheet(h, x0, x1, z0, y0, z1, y1, colour=SHEET, step=0.36, old=0):
    """A slope of corrugated sheet from its low edge (z0, y0) to its high one, seen from both sides."""
    r = random.Random(old or 5)
    n = max(2, round((x1 - x0) / step))
    fall = math.hypot(z1 - z0, y1 - y0) or 1
    ny, nz = abs(z1 - z0) / fall * 0.05, (y1 - y0) / fall * 0.05 * (1 if z0 > z1 else -1)
    patch = 1.0
    for k in range(n):
        if k % 3 == 0:
            patch = r.uniform(0.8, 1.06)
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        m = (a + b) / 2
        for p, q, lp, lq, tone in ((a, m, 0, 1, 1.0), (m, b, 1, 0, 0.8)):
            up = lambda x, y, z, l: (x, y + ny * l, z + nz * l)
            q4 = [up(p, y0, z0, lp), up(q, y0, z0, lq), up(q, y1, z1, lq), up(p, y1, z1, lp)]
            h.part.quad(q4 if z0 > z1 else q4[::-1], paint(shade(colour, tone * patch)))
    under = [(x0, y0 - 0.04, z0), (x1, y0 - 0.04, z0), (x1, y1 - 0.04, z1), (x0, y1 - 0.04, z1)]
    h.part.quad(under[::-1] if z0 > z1 else under, paint(SHEET_DARK))


def ground(points, colour, y=0.03):
    """Paved or trodden ground. Any simple outline that a fan can fill."""
    h = between((0.0, 0.0), (1.0, 0.0))
    h.name = "gm-ground"
    h.a = points[0]
    at = [local(h, p) for p in points]
    turn = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(at, at[1:] + at[:1]))
    corners = [(x, y, z) for x, z in at]
    h.part.quad(corners if turn < 0 else corners[::-1], colour)


def deeper(points, by):
    """The same line, so much further from the street."""
    out = []
    for i, p in enumerate(points):
        a, b = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
        d = math.hypot(b[0] - a[0], b[1] - a[1])
        out.append((p[0] + (b[1] - a[1]) / d * by, p[1] - (b[0] - a[0]) / d * by))
    return out


def yard(points, near, far, colour):
    ground(deeper(points, near) + deeper(points, far)[::-1], colour)


def street(p, q=None):
    return free(p, q, "gm-street")


def pieces(points):
    return [street(p, q) for p, q in zip(points, points[1:])]


def banner(h, art, x, wide, y0, y1, z=0.22):
    """Printed cloth tied to a fence, a little slack."""
    if x + wide <= h.long + 0.4:
        h.box(x - 0.02, y0 - 0.02, z - 0.02, x + wide + 0.02, y1 + 0.02, z, PALE).picture(art, x, y0, x + wide, y1, z)


def gable_front(h, x0, x1, y, rise, z, wall, roof, deep, over=0.5):
    """A gable that looks at the street, its ridge running back into the main roof."""
    m = (x0 + x1) / 2
    h.part.quad([(x0, y, z), (x1, y, z), (m, y + rise, z)], wall)
    lift = 0.12
    for s in (-1, 1):
        e = (x0 - over) if s < 0 else (x1 + over)
        low = y - over * rise / ((x1 - x0) / 2)
        q = [(e, low + lift, z + 0.45), (m, y + rise + lift, z + 0.45), (m, y + rise + lift, z - deep), (e, low + lift, z - deep)]
        h.part.quad(q[::-1] if s < 0 else q, roof)
        h.part.quad([(a, b - lift - 0.02, c) for a, b, c in (q if s < 0 else q[::-1])], WOOD)
        edge = [(e, low - 0.1, z + 0.46), (m, y + rise - 0.1, z + 0.46), (m, y + rise + lift, z + 0.46), (e, low + lift, z + 0.46)]
        h.part.quad(edge if s < 0 else edge[::-1], WOOD)


def ridge_tiles(h, p, q, colour=None):
    """A row of round tiles over a ridge that runs along x."""
    x0, x1, y, z = p[0], q[0], p[1], p[2]
    h.box(x0, y - 0.05, z - 0.14, x1, y + 0.12, z + 0.14, colour or paint("#54382b"))


# ---- The old villa, now a florist, a kitchen and a meeting place ----

VILLA = paint("#ecd59a")
h = house("gm-villa", VILLA, 4.4, side=paint("#dcc58c"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.9, paint("#8d8a80")).windows(3.5, 7, 1.15, 1.7, 0.35, None, "timber", 1, (0.62,))
# A great roof of brown tiles, and two gables with a small hooded window each.
h.part.hip(x0, z0, x1, -0.2, 4.4, 5.6, TILE, 1.1, 7.6)
for a, b in ((w * 0.06, w * 0.4), (w * 0.56, w * 0.93)):
    gable_front(h, a, b, 4.4, 3.3, 0.35, VILLA, TILE, 6.5)
    m = (a + b) / 2
    h.box(a, 0, 0, b, 4.4, 0.35, VILLA, "bd")
    h.part.window(m - 0.75, 4.75, m + 0.75, 5.45, 0.37, bars=(m - 0.25, m + 0.25), rails=(), frame="timber")
    # The eyebrow over it.
    for k in range(6):
        t0, t1 = math.pi * k / 6, math.pi * (k + 1) / 6
        at = lambda t, r: (m - math.cos(t) * r * 1.25, 5.42 + math.sin(t) * r * 0.62)
        (ax, ay), (bx, by) = at(t0, 1), at(t1, 1)
        h.part.quad([(ax, ay, 0.95), (bx, by, 0.95), (bx, by + 0.03, 0.36), (ax, ay + 0.03, 0.36)], TILE)
        h.part.quad([(ax, ay - 0.05, 0.95), (bx, by - 0.05, 0.95), (bx, by, 0.95), (ax, ay, 0.95)], WOOD)
        h.part.quad([(ax, ay - 0.05, 0.36), (bx, by - 0.05, 0.36), (bx, by - 0.05, 0.95), (ax, ay - 0.05, 0.95)][::-1], WOOD)
    for k in range(3):
        c = a + (b - a) * (k + 0.5) / 3
        h.part.window(c - 0.55, 1.25, c + 0.55, 2.95, 0.37, bars=(c,), rails=(2.3,), frame="timber")
# Sheds of corrugated sheet against the front, on thin posts.
sheet(h, 0.4, w * 0.46, 4.3, 2.65, 0.3, 3.35, SHEET, old=3)
sheet(h, w * 0.5, w - 0.3, 3.7, 2.75, 0.3, 3.3, SHEET_OLD, old=8)
for k in range(8):
    x = 0.6 + k * (w - 1.2) / 7
    h.box(x - 0.04, 0, 3.5, x + 0.04, 2.8, 3.58, POST_GREY, "td")
h.picture("gm-melati", w * 0.13, 3.15, w * 0.37, 3.95, 0.45, WOOD).picture("gm-komunitas", w * 0.62, 3.2, w * 0.84, 3.9, 0.45, WOOD)
h.box(1.4, 0, 2.2, 4.6, 0.95, 2.9, paint("#6d4a2f"), "d").box(9.8, 0, 1.9, 12.4, 1.0, 2.6, paint("#b3402c"), "d")
for i, n in ((3, 3), (4, 5), (11, 2), (12, 4)):
    if i < len(h.points):
        f = side_of(h, i)
        if f.long > 4:
            f.blank(0.9, paint("#8d8a80")).windows(3.5, max(1, round(f.long / 3.6)), 1.1, 1.6, 0.35, None, "timber", 1)
        else:
            f.blank(4.4)

# ---- The stall at the council's drive: a white foot, dark bars, an old roof ----

p, q = RUN["stall"][0], RUN["stall"][-1]
h = street(p, q)
w = h.long
wall = paint("#e4e1d8")
h.box(0.2, 0, -0.12, w - 3.2, 0.95, 0.1, wall, "d").box(0.1, 0.95, -0.16, w - 3.2, 1.05, 0.16, PALE)
for k in range(int((w - 3.6) / 0.16)):
    h.box(0.34 + k * 0.16, 1.05, -0.02, 0.365 + k * 0.16, 2.2, 0.02, BLACK, "td")
h.box(0.2, 2.2, -0.05, w - 3.1, 2.28, 0.05, BLACK).box(0.2, 1.6, -0.02, w - 3.2, 1.64, 0.03, BLACK)
for x in (0.0, w - 3.2, w):
    h.box(x - 0.16, 0, -0.16, x + 0.16, 2.6, 0.16, PIER_GREEN, "d")
sheet(h, -0.4, w + 0.4, 0.9, 2.55, -4.2, 3.3, RUSTY, old=11)
h.part.quad([(0, 0, -4.1), (w, 0, -4.1), (w, 3.2, -4.1), (0, 3.2, -4.1)], room("#8f5a33"))
h.part.quad([(0, 0.02, 0), (w, 0.02, 0), (w, 0.02, -4.1), (0, 0.02, -4.1)], room("#77706a"))
for x, flip in ((0.05, 1), (w - 0.05, -1)):
    h.part.quad([(x, 0, -4.1), (x, 0, 0), (x, 2.6, 0), (x, 3.2, -4.1)][::flip], room("#a1784a"))
h.box(w - 2.9, 0, -2.2, w - 0.6, 1.0, -1.5, paint("#a5612c"), "d")
for k, colour in enumerate(("#d8b13a", "#4f8a3c", "#c4472c", "#e6ddc8", "#7a4a2c")):
    h.box(w - 2.75 + k * 0.42, 1.0, -2.05, w - 2.5 + k * 0.42, 1.28, -1.7, paint(colour), "d")
h.box(w - 2.0, 2.45, -1.8, w - 1.4, 2.5, -1.74, "bulb")
for k in range(3):
    # Stools and a small table on the pavement.
    x = w - 2.6 + k * 0.75
    h.box(x, 0.36, 0.5, x + 0.34, 0.42, 0.84, WOOD)
    for a in (0.02, 0.28):
        for b in (0.52, 0.78):
            h.box(x + a, 0, b, x + a + 0.04, 0.36, b + 0.04, WOOD, "td")
h.box(1.0, 2.3, 0.1, 6.0, 2.36, 0.14, WOOD).picture("gm-bakso", 1.0, 1.72, 5.4, 2.42, 0.16)

# ---- Fences and yards of the council's side ----

yard(RUN["villa"], 0.0, 7.5, CONCRETE_PAD)
yard(RUN["picket"], 0.1, 11.0, EARTH)
yard(RUN["mesh"], 0.1, 9.0, CONCRETE_PAD)
yard([RUN["picket"][-1], *RUN["banners"]], -0.3, 14.0, CONCRETE_PAD)
for name in ("villa", "mesh", "banners", "garden", "planter", "offices", "offices2", "stone", "stone2", "food", "food2"):
    # Trodden earth and old paving between the pavement and the fences.
    yard(RUN[name], -1.7, 0.1, EARTH if name in ("mesh", "garden", "planter", "offices2", "food2") else paint("#857d72"))
yard(RUN["picket"], -1.0, 0.1, EARTH)
# Both sides of the corner with Jalan Sultan Agung are paved, not planted.
c = RUN["corner"]
ground([c[0], (199.2, -146.2), (203.4, -152.4), (186, -150.4), (170, -148), (150, -145.9), (132, -144), *c[:0:-1]], CONCRETE_PAD)
b = RUN["brick"]
ground([(128, -152.4), (150, -154), (170, -156.4), (190, -159.5), (207, -162.2), (196, -170.5), *b[::-1]], EARTH)
arts = ["gm-tini", "gm-pagi", "gm-komunitas", "gm-melati", "gm-kue", "gm-ayam"]
at = 0
for h in pieces(RUN["villa"]):
    spears(h, 0, h.long, 0.55, 1.7, GRILLE, None, FOOT)
    x = 0.3
    while x < h.long - 1.6:
        wide = (1.5, 2.2, 2.6, 1.9)[at % 4]
        banner(h, arts[at % len(arts)], x, min(wide, h.long - x - 0.2), 0.62, 1.72)
        x += wide + 0.35
        at += 1
for h in pieces(RUN["mesh"]):
    # A stone foot, then green mesh between thin posts.
    h.box(0, 0, -0.2, h.long, 0.7, 0.2, ROUGH, "d").box(0, 0.7, -0.24, h.long, 0.78, 0.24, FOOT)
    n = max(1, round(h.long / 2.2))
    for k in range(n + 1):
        x = h.long * k / n
        h.box(x - 0.03, 0.78, -0.03, x + 0.03, 2.05, 0.03, MESH_GREEN, "td")
    for y in (0.82, 1.42, 2.02):
        h.box(0, y - 0.015, -0.015, h.long, y + 0.015, 0.015, MESH_GREEN)
    m = max(1, round(h.long / 0.2))
    for k in range(m):
        x = h.long * (k + 0.5) / m
        h.box(x - 0.008, 0.78, -0.008, x + 0.008, 2.02, 0.008, MESH_GREEN, "td")
h = street(RUN["mesh"][0], RUN["mesh"][1])
banner(h, "gm-kopi", 0.8, 3.0, 0.85, 1.98, 0.26)
for h in pieces(RUN["picket"]):
    h.box(0, 0, -0.14, h.long, 0.4, 0.14, FOOT, "d")
    for y in (0.62, 1.35):
        h.box(0, y - 0.04, -0.05, h.long, y + 0.04, 0.02, PICKET)
    n = max(1, round(h.long / 0.24))
    for k in range(n):
        x = h.long * (k + 0.5) / n
        h.box(x - 0.045, 0.4, 0.02, x + 0.045, 1.58, 0.05, PICKET, "bd")
    for x in (0, h.long):
        h.box(x - 0.17, 0, -0.17, x + 0.17, 1.8, 0.17, PIER_GREEN, "d")
at = 0
for h in pieces(RUN["banners"]):
    spears(h, 0, h.long, 0.5, 1.6, GRILLE, None, FOOT)
    x = 0.4
    while x < h.long - 1.8:
        banner(h, ("gm-teduh", "gm-tenda", "gm-soto", "gm-kue")[at % 4], x, min(2.6, h.long - x - 0.2), 0.6, 1.62)
        x += 3.0
        at += 1
    # A stall under sheet behind the fence.
    sheet(h, 0.2, h.long - 0.2, -0.6, 2.3, -4.6, 2.9, SHEET_OLD, old=21)
    for x in (0.4, h.long / 2, h.long - 0.4):
        for z in (-0.8, -4.4):
            h.box(x - 0.04, 0, z - 0.04, x + 0.04, 2.6, z + 0.04, POST_GREY, "td")
    h.box(1.0, 0.72, -3.2, 3.8, 0.78, -2.5, WOOD).box(1.0, 0.42, -2.2, 3.8, 0.47, -1.9, WOOD).box(1.1, 0, -2.95, 1.2, 0.72, -2.75, WOOD, "td").box(3.6, 0, -2.95, 3.7, 0.72, -2.75, WOOD, "td").box(1.2, 0, -2.1, 1.3, 0.42, -2.0, WOOD, "td").box(3.5, 0, -2.1, 3.6, 0.42, -2.0, WOOD, "td")


def slate_wall(h, x0, x1, high=1.95, colour="#55585a", seed=1):
    """A garden wall of grey stone slabs, no two alike."""
    r = random.Random(seed)
    h.box(x0, 0, -0.16, x1, high, 0.06, ROUGH, "d").box(x0 - 0.04, high, -0.22, x1 + 0.04, high + 0.09, 0.16, paint("#6f716f"))
    rows = round(high / 0.24)
    for j in range(rows):
        x = x0 - r.uniform(0, 0.4)
        while x < x1:
            long = r.uniform(0.3, 0.75)
            a, b = max(x0, x + 0.012), min(x1, x + long - 0.012)
            if b - a > 0.08:
                h.box(a, j * high / rows + 0.012, 0.06, b, (j + 1) * high / rows - 0.012, 0.08 + r.uniform(0, 0.035), paint(shade(colour, r.choice((0.82, 0.95, 1.08, 1.2)))), "b")
            x += long


def slat_gate(h, x0, x1, high=2.1, colour="#4a3022", gap=0.13):
    dark, pale = paint(colour), paint(shade(colour, 1.25))
    h.box(x0, 0.06, -0.06, x1, 0.14, 0.0, BLACK).box(x0, high - 0.12, -0.06, x1, high - 0.04, 0.0, BLACK)
    n = max(3, round((x1 - x0) / gap))
    for k in range(n):
        a = x0 + (x1 - x0) * k / n
        h.box(a + 0.015, 0.1, 0.0, a + (x1 - x0) / n - 0.015, high, 0.035, pale if k % 4 == 0 else dark, "b")


for i, h in enumerate(pieces(RUN["garden"])):
    n = max(1, round(h.long / 7))
    for k in range(n):
        a, b = h.long * k / n, h.long * (k + 1) / n
        if k % 2:
            slate_wall(h, a, a + 0.9, 2.0, seed=30 + k), slat_gate(h, a + 0.9, b - 0.9), slate_wall(h, b - 0.9, b, 2.0, seed=40 + k)
        else:
            slate_wall(h, a, b, 1.85, seed=i * 9 + k)
            h.hedge(a + 0.2, b - 0.2, 1.4, -0.75, 1.1, plants.GREEN)
    r = random.Random(60 + i)
    for k in range(int(h.long / 1.7)):
        h.plant(r.choice(("bush", "shrub", "croton")), k * 1.7 + r.uniform(0, 0.8), 0.1, r.uniform(-4.4, -1.6), r.uniform(0.9, 1.7), plants.MIXED)
for i, h in enumerate(pieces(RUN["planter"])):
    # The hotel's garden: a low planter, bamboo behind, benches before it.
    slate_wall(h, 0, h.long, 0.85, "#6c6a64", 70 + i)
    r = random.Random(80 + i)
    for k in range(int(h.long / 0.9)):
        h.plant("shrub" if k % 3 else "croton", k * 0.9 + r.uniform(0, 0.5), 0.55, -0.7, r.uniform(0.7, 1.15), plants.MIXED)
        if k % 2:
            h.plant("bush", k * 0.9, 0.2, r.uniform(-3.4, -1.9), r.uniform(1.4, 2.1), plants.GREEN)
    for x in range(3, int(h.long) - 2, 9):
        h.box(x, 0.4, 0.45, x + 1.7, 0.46, 0.9, WOOD).box(x, 0.62, 0.4, x + 1.7, 0.86, 0.44, WOOD)
        for a in (0.1, 1.5):
            h.box(x + a, 0, 0.42, x + a + 0.08, 0.62, 0.88, BLACK, "td")
for i, h in enumerate(pieces(RUN["corner"])):
    slate_wall(h, 0, h.long, 1.15, "#5b5a57", 90 + i)
    r = random.Random(100 + i)
    for k in range(int(h.long / 1.4)):
        h.plant(r.choice(("bush", "shrub", "bush", "croton")), k * 1.4 + r.uniform(0, 0.6), 0.1, r.uniform(-3.6, -0.9), r.uniform(1.0, 1.9), plants.MIXED)

# ---- The yellow house with its round porch ----

h = house("gm-yellow", YELLOW, 4.6, side=OCHRE, roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.7, paint("#a9803a")).windows(3.9, 8, 1.1, 1.8, 0.4, None, "wall-white", 1, (0.66,))
h.part.hip(x0, z0, x1, z1, 4.6, 3.3, RUST, 0.9)
a, b = w * 0.4, w * 0.62
m, d = (a + b) / 2, 2.6
h.box(a, 0, 0, b, 5.6, d, YELLOW, "bd").box(a - 0.15, 5.6, -0.2, b + 0.15, 5.85, d + 0.18, OCHRE)
arch(h, m, 0.0, 1.35, 4.5, d + 0.01, room("#5a3d1c"), paint("#f0cf70"), 0.26, 0.1)
for s in (-1, 1):
    arch(h, m + s * 2.35, 1.2, 0.42, 2.4, d + 0.01, "glass", paint("#f0cf70"), 0.14, 0.08)
gable_front(h, a, b, 5.85, 1.5, d, YELLOW, RUST, 4.0, 0.3)
h.picture("gm-kos", m - 1.5, 4.75, m + 1.5, 5.4, d + 0.06, WOOD)

h = house("gm-pink", PINK, 3.9, side=paint("#b98a7c"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.6, paint("#8f6a60")).windows(3.3, 6, 1.1, 1.5, 0.5, None, "timber", 1, (0.7,))
h.part.hip(x0, z0, x1, z1, 3.9, 3.4, RUST, 0.9)
h.box(w * 0.42, 0, 0.02, w * 0.52, 2.4, 0.06, WOOD, "b").canopy(1.8, 0.1, paint("#9c5b45"), 3.1, w * 0.3, w * 0.66)

# ---- The hotel in its garden ----

h = house("gm-hotel", WHITE, 7.4, side=OFF, roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.5, STONE_GREY).windows(3.4, 5, 1.6, 2.0, 0.4, None, "timber", 1, (0.75,)).windows(3.5, 5, 1.5, 1.7, 0.75, None, "timber", 1, (0.75,))
h.part.hip(x0, z0, x1, z1, 7.4, 4.6, RUST, 1.2, 6.5)
for i in (len(h.points) - 1, len(h.points) - 2):
    f = side_of(h, i)
    n = max(1, round(f.long / 3))
    f.blank(0.5, STONE_GREY).windows(3.4, n, 1.4, 2.0, 0.4, None, "timber", 1, (0.75,)).windows(3.5, n, 1.4, 1.7, 0.75, None, "timber", 1, (0.75,))
h.canopy(3.2, 0.2, WHITE, 3.75, w * 0.3, w * 0.7)
for x in (w * 0.32, w * 0.68):
    h.box(x - 0.16, 0, 2.7, x + 0.16, 3.75, 3.02, WHITE, "td")
h.picture("gm-wisma", w * 0.36, 3.98, w * 0.64, 4.5, 3.22, WHITE)

# ---- The city's offices: long and low, deep shade under corrugated roofs ----


def office(name, frame="#58707f", sign=None, high=3.5):
    h = house(name, GREYWALL, high, side=paint("#aaa69b"), roof=None)
    w = h.long
    x0, z0, x1, z1 = size(h)
    deep = -z0
    out, eave, top = 3.1, 2.95, high + 2.3
    h.blank(0.5, paint("#6b6c6a")).windows(high - 0.5, max(2, round(w / 2.4)), 1.6, 1.35, 0.55, None, paint(frame), 2, (0.7,))
    # Floor, posts and a beam in front.
    h.box(-0.1, 0, 0.02, w + 0.1, 0.16, out - 0.3, paint("#7f7b74"), "bd")
    n = max(2, round(w / 3.2))
    for k in range(n + 1):
        x = 0.2 + (w - 0.4) * k / n
        h.box(x - 0.15, 0.16, out - 0.75, x + 0.15, eave, out - 0.45, POST_GREY, "td").box(x - 0.2, 0.16, out - 0.8, x + 0.2, 0.85, out - 0.4, DARK, "d")
    h.box(-0.1, eave - 0.05, out - 0.7, w + 0.1, eave + 0.2, out - 0.5, POST_GREY)
    ridge = -deep / 2
    sheet(h, -0.6, w + 0.6, out + 0.35, eave + 0.05, ridge, top, SHEET_OLD, old=len(name) + round(w))
    sheet(h, -0.6, w + 0.6, z0 - 0.7, high - 0.1, ridge, top, SHEET_OLD, old=7 + round(w))
    h.box(-0.6, top - 0.02, ridge - 0.25, w + 0.6, top + 0.12, ridge + 0.25, paint("#86837a"))
    for x, flip in ((0.0, 1), (w, -1)):
        h.part.quad([(x, high - 0.2, z0), (x, high - 0.2, 0.0), (x, top - 0.06, ridge)][::flip], GREYWALL)
    if sign:
        h.box(w * 0.25, eave - 0.5, out - 0.42, w * 0.75, eave - 0.08, out - 0.38, BLACK).picture(sign, w * 0.25, eave - 0.5, w * 0.75, eave - 0.08, out - 0.37)
    return h


office("gm-office-b", sign="gm-taman"), office("gm-office-c"), office("gm-office-d", "#b9b48e"), office("gm-office-e", "#4d7fa6", "gm-loket")
h = house("gm-office-a", GREYWALL, 3.4, side=paint("#aaa69b"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
# Two sheds for the office's cars, open to the lane.
for a, c, b, d in h.bays(3.0, 3, POST_GREY, None, None, None, head=0.3):
    # Bare, for cars.
    z = -5.0
    h.part.quad([(a, c, z), (b, c, z), (b, d, z), (a, d, z)], paint("#4a4843"))
    h.part.quad([(a, d, 0), (a, d, z), (b, d, z), (b, d, 0)], paint("#35332f"))
    h.part.quad([(a, c, z), (a, d, z), (a, d, 0), (a, c, 0)][::-1], paint("#57544d")), h.part.quad([(b, c, 0), (b, d, 0), (b, d, z), (b, c, z)][::-1], paint("#57544d"))
    h.part.quad([(a, c, 0), (b, c, 0), (b, c, z), (a, c, z)], paint("#6b675f"))
h.up(3.0, None).blank(0.4)
h.part.hip(x0, z0 + 2, x1, 0.4, 3.4, 2.3, paint("#8d8a80"), 0.9)

courts = [xy(p) for p in ({"x": 141, "z": -33}, {"x": 146.4, "z": -38.6}, {"x": 156.6, "z": -53}, {"x": 161.6, "z": -62.4}, {"x": 157.2, "z": -66}, {"x": 150.5, "z": -56.6}, {"x": 141.8, "z": -46.2}, {"x": 134.4, "z": -39.4})]
ground(courts, CONCRETE_PAD)


def curly(h, x0, x1):
    """Black iron with gilded points; between the posts its top swings down and up."""
    foot = 0.45
    h.box(x0, 0, -0.12, x1, foot, 0.12, DARK, "d")
    n = max(2, round((x1 - x0) / 0.16))
    top = lambda t: 1.75 - 0.42 * math.sin(math.pi * t)
    for k in range(n + 1):
        t = k / n
        x = x0 + (x1 - x0) * t
        h.box(x - 0.013, foot, -0.013, x + 0.013, top(t), 0.013, GRILLE, "td").box(x - 0.022, top(t), -0.018, x + 0.022, top(t) + 0.13, 0.018, GOLD, "d")
        if k < n:
            a, b = x, x0 + (x1 - x0) * (k + 1) / n
            for drop in (0.14, 0.42):
                y, v = top(t) - drop, top((k + 1) / n) - drop
                q4 = [(a, y - 0.02, 0.016), (b, v - 0.02, 0.016), (b, v + 0.02, 0.016), (a, y + 0.02, 0.016)]
                h.part.quad(q4, GRILLE), h.part.quad([(p, y, -z) for p, y, z in q4[::-1]], GRILLE)
    m = max(1, round((x1 - x0) / 1.1))
    for k in range(m):
        # A ring in each field.
        c, r = x0 + (x1 - x0) * (k + 0.5) / m, 0.2
        for j in range(12):
            t0, t1 = math.pi * j / 6, math.pi * (j + 1) / 6
            q4 = [(c + r * math.cos(t0), 0.82 + r * math.sin(t0), 0.02), (c + r * math.cos(t1), 0.82 + r * math.sin(t1), 0.02), (c + (r - 0.03) * math.cos(t1), 0.82 + (r - 0.03) * math.sin(t1), 0.02), (c + (r - 0.03) * math.cos(t0), 0.82 + (r - 0.03) * math.sin(t0), 0.02)]
            h.part.quad(q4[::-1], GRILLE), h.part.quad(q4, GRILLE)


def dark_post(h, x, high=1.85):
    h.box(x - 0.24, 0, -0.24, x + 0.24, high, 0.24, DARK, "d").box(x - 0.31, high, -0.31, x + 0.31, high + 0.09, 0.31, BLACK).box(x - 0.2, high + 0.09, -0.2, x + 0.2, high + 0.18, 0.2, BLACK)


for name in ("offices", "offices2"):
    for h in pieces(RUN[name]):
        n = max(1, round(h.long / 3.4))
        for k in range(n):
            curly(h, h.long * k / n + 0.24, h.long * (k + 1) / n - 0.24)
        for k in range(n + 1):
            dark_post(h, h.long * k / n)
        r = random.Random(round(h.long * 10))
        for k in range(int(h.long / 1.3)):
            h.plant(r.choice(("shrub", "croton", "tuft", "shrub")), k * 1.3 + 0.5, 0, -0.65, r.uniform(0.6, 1.1), plants.MIXED)

# The guards' room at the corner of the city hall's garden: white, two roofs of brown tiles.
g = G["GAJAH_GUARD"]
c, s, r = math.cos(g["facing"]), math.sin(g["facing"]), g["half"]
place = lambda x, z: (g["x"] + x * c + z * s, g["z"] - x * s + z * c)
h = street(place(-r, r), place(r, r))
w = 2 * r
h.box(0, 0, -w, w, 2.75, 0, WHITE, "td").box(-0.06, 0, -w - 0.06, w + 0.06, 0.5, 0.06, STONE_GREY, "d")
h.part.window(0.5, 1.15, 1.7, 2.1, 0.02, bars=(1.1,), rails=(), frame="timber")
h.box(2.2, 0.1, 0.0, 3.0, 2.15, 0.05, WOOD, "b")
for x0, x1 in ((0.7, 1.5), (2.0, 2.8)):
    for x, flip in ((-0.02, 1), (w + 0.02, -1)):
        h.part.quad([(x, 1.15, -x1), (x, 1.15, -x0), (x, 2.1, -x0), (x, 2.1, -x1)][::flip], "glass")
h.part.hip(0, -w, w, 0, 2.75, 1.7, TILE, 0.95)
h.box(w * 0.26, 3.4, -w * 0.74, w * 0.74, 4.1, -w * 0.26, WOOD, "td")
h.part.hip(w * 0.24, -w * 0.76, w * 0.76, -w * 0.24, 4.05, 1.25, TILE, 0.55)
h.box(w / 2 - 0.1, 5.2, -w / 2 - 0.1, w / 2 + 0.1, 5.5, -w / 2 + 0.1, paint("#54382b"))

# ---- Food stalls in the old depot ----

BLUE, SKY = paint("#2f6fb0"), "#3f7fbf"
h = house("gm-depot", BLUE, 3.4, side=paint("#9a958a"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.open(3.0, 5, BLUE, back="#6f5a44", head=0.45).blank(0.4, BLUE)
sheet(h, -0.4, w + 0.4, 2.6, 2.7, -4.5, 3.9, SHEET_OLD, old=31)
for k in range(6):
    x = 0.1 + (w - 0.2) * k / 5
    h.box(x - 0.05, 0, 2.3, x + 0.05, 2.75, 2.4, BLUE, "td")
h.picture("gm-biru", w * 0.08, 2.45, w * 0.36, 2.95, 0.3, BLUE).picture("gm-nasi", w * 0.44, 2.45, w * 0.72, 2.95, 0.3, WOOD).picture("gm-es", w * 0.78, 2.45, w * 0.96, 2.95, 0.3, WHITE)
# Tables, and chairs turned over on them.
for k in range(4):
    x = 1.4 + k * 4.4
    h.box(x, 0.7, 0.7, x + 1.8, 0.76, 1.5, paint("#b9814c"))
    for a in (0.08, 1.62):
        for b in (0.78, 1.34):
            h.box(x + a, 0, b, x + a + 0.08, 0.7, b + 0.08, WOOD, "td")
    for a in (0.2, 1.05):
        h.box(x + a, 0.76, 0.85, x + a + 0.45, 0.82, 1.3, paint("#8d5a33"))
        for u in (0.02, 0.37):
            for v in (0.87, 1.22):
                h.box(x + a + u, 0.82, v, x + a + u + 0.05, 1.22, v + 0.05, paint("#8d5a33"), "td")
# Behind the stalls old halls under tiles.
h.part.hip(x0 + 0.5, z0 + 1, x1 - 0.5, -4.4, 3.4, 4.2, RUST, 0.6)
f = side_of(h, 4)
if f.long > 6:
    f.blank(0.6, STONE_GREY).windows(2.8, max(1, round(f.long / 3.6)), 1.2, 1.3, 0.5, None, "timber", 1)

h = house("gm-grey", OFF, 4.2, side=paint("#a29d92"), roof=None)
h.blank(1.0, STONE_GREY).windows(3.2, 2, 1.0, 1.2, 0.4, None, "timber", 1)
x0, z0, x1, z1 = size(h)
h.part.hip(x0, z0, x1, z1, 4.2, 1.8, RUST, 0.6)
h = house("gm-brown", CREAM, 4.0, side=paint("#b9ac88"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.6, STONE_GREY).windows(3.4, 3, 1.5, 1.6, 0.4, None, "timber", 2, (0.7,))
h.part.hip(x0, z0, x1, z1, 4.0, 3.2, TILE, 1.0)
h.canopy(2.6, 0.14, paint("#5d4334"), 2.9, w * 0.25, w * 0.75)
for x in (w * 0.27, w * 0.73):
    h.box(x - 0.13, 0, 2.2, x + 0.13, 2.9, 2.46, paint("#c49a55"), "td")


def crazy_wall(h, high=2.05, seed=3):
    """Black river stone, with pale joints between."""
    r = random.Random(seed)
    w = h.long
    h.box(0, 0, -0.18, w, high, 0.1, paint("#8c877c"), "d").box(-0.05, high, -0.24, w + 0.05, high + 0.1, 0.18, paint("#6d685f"))
    n, m = max(1, round(w / 0.42)), round(high / 0.4)
    push = {(i, j): (r.uniform(-0.12, 0.12) * (0 < i < n), r.uniform(-0.12, 0.12) * (0 < j < m)) for i in range(n + 1) for j in range(m + 1)}
    corner = lambda i, j: (w * i / n + push[i, j][0], high * j / m + push[i, j][1])
    for i in range(n):
        for j in range(m):
            cell = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]
            cx, cy = sum(p[0] for p in cell) / 4, sum(p[1] for p in cell) / 4
            h.part.quad([(cx + (x - cx) * 0.88, cy + (y - cy) * 0.88, 0.115) for x, y in cell], paint(r.choice(("#2b2a2b", "#38353a", "#454145", "#2f3136"))))


for i, name in enumerate(("stone", "stone2")):
    for h in pieces(RUN[name]):
        crazy_wall(h, seed=3 + i)
h = street(RUN["stone2"][-1], RUN["stone"][0])
slat_gate(h, 0.0, h.long, 1.95, "#4b3a30", 0.17)
banner(h, "gm-pagi", h.long * 0.36, 1.3, 1.0, 1.75, 0.08)
yard([RUN["food2"][0], RUN["food2"][-1], RUN["food"][0], RUN["food"][-1]], 0.0, 5.6, EARTH)
at = 0
for name in ("food", "food2"):
    for h in pieces(RUN[name]):
        spears(h, 0, h.long, 0.35, 1.45, paint("#d8d4c8"), None, FOOT)
        x = 0.2
        while x < h.long - 1.6:
            banner(h, ("gm-soto", "gm-ayam", "gm-es", "gm-nasi")[at % 4], x, min(2.0, h.long - x - 0.1), 0.42, 1.4)
            x += 2.3
            at += 1
RED = paint("#c32a2c")
for i, p in enumerate(G["GAJAH_TENTS"]):
    # A pointed tent, red and white, on four poles.
    c = xy(p)
    h = street((c[0] - 1.9, c[1]), (c[0] + 1.9, c[1]))
    m = h.long / 2
    ring = [(m - 1.9, -1.9), (m + 1.9, -1.9), (m + 1.9, 1.9), (m - 1.9, 1.9)]
    for k in range(4):
        a, b = ring[k], ring[(k + 1) % 4]
        for j in range(4):
            t0, t1 = j / 4, (j + 1) / 4
            on = lambda t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            colour = RED if j % 2 == i % 2 else WHITE
            p0, p1 = on(t0), on(t1)
            mid = lambda p, s, y: (m + (p[0] - m) * s, y, p[1] * s)
            for s0, y0, s1, y1 in ((1, 2.3, 0.45, 2.85), (0.45, 2.85, 0.04, 4.1)):
                q4 = [mid(p0, s0, y0), mid(p1, s0, y0), mid(p1, s1, y1), mid(p0, s1, y1)]
                h.part.quad(q4, colour), h.part.quad(q4[::-1], colour)
            q4 = [(p0[0], 1.95, p0[1]), (p1[0], 1.95, p1[1]), (p1[0], 2.3, p1[1]), (p0[0], 2.3, p0[1])]
            h.part.quad(q4, colour), h.part.quad(q4[::-1], colour)
    for x, z in ring:
        h.box(x - 0.03, 0, z - 0.03, x + 0.03, 2.3, z + 0.03, POST_GREY, "td")
    h.box(m - 1.3, 0.72, -0.4, m + 1.3, 0.78, 0.4, paint("#d9d3c4")).box(m - 1.2, 0, -0.05, m - 1.1, 0.72, 0.05, POST_GREY, "td").box(m + 1.1, 0, -0.05, m + 1.2, 0.72, 0.05, POST_GREY, "td")

# Two floors clad with sheet, the name of a hall for rent on a black board.
h = house("gm-sheet", paint("#a9adb0"), 7.2, side=paint("#8d8f8d"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.open(3.1, 4, POST_GREY, back="#4a3c30", head=0.5).ribbed(4.1, "#a5abad")
h.picture("gm-iklan", w * 0.12, 3.6, w * 0.6, 5.6, 0.14, BLACK).picture("gm-malam", w * 0.68, 3.7, w * 0.92, 5.2, 0.14, WOOD)
sheet(h, -0.3, w + 0.3, 0.7, 6.9, z0 + 0.5, 8.2, SHEET, old=51)
sheet(h, -0.2, w + 0.2, 2.4, 2.9, 0.1, 3.4, RUSTY, old=52)

# White concrete with deep balconies behind the green fence.
h = house("gm-white", WHITE, 10.6, side=OFF)
w = h.long
h.open(3.2, 3, None, back="#4c4a46", lit=False).balcony(3.6, "wall-white", 1.2, None, 3, solid=WHITE).balcony(3.6, "wall-white", 1.2, None, 3, solid=WHITE).blank(0.4).parapet()
for x in (0.2, w * 0.36, w * 0.68, w - 0.2):
    h.box(x - 0.16, 3.2, 0, x + 0.16, 10.4, 1.25, WHITE, "bd")

h = house("gm-balusters", WHITE, 6.8, side=OFF, roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.5, STONE_GREY).windows(2.9, 3, 1.4, 1.7, 0.5, None, "wall-white", 1).balcony(3.4, "wall-white", 1.4, None, 3, bars=False)
for k in range(int(w / 0.3)):
    h.part.spin([(0.05, 3.45), (0.09, 3.62), (0.05, 3.9), (0.07, 4.32)], WHITE, 0.15 + k * 0.3, 1.33, 6)
for x in (0.3, w / 2, w - 0.3):
    h.part.spin([(0.2, 0), (0.2, 0.3), (0.15, 0.35), (0.14, 3.0), (0.2, 3.1), (0.2, 3.3)], WHITE, x, 1.2, 10)
h.part.hip(x0, z0, x1, z1, 6.8, 2.6, RUST, 0.8)
h = house("gm-red", OFF, 6.4, side=paint("#b9b4a8"), roof=None)
x0, z0, x1, z1 = size(h)
h.blank(0.4, STONE_GREY).windows(2.9, 4, 1.3, 1.5, 0.7, None, "wall-white", 1).windows(3.1, 4, 1.3, 1.5, 0.8, None, "wall-white", 1)
h.part.hip(x0, z0, x1, z1, 6.4, 3.4, "roof-tile", 0.9)

CONIFER, BARS = paint("#6f9a86"), paint("#4f7f70")
for i, h in enumerate(pieces(RUN["green"])):
    # Pale green bars on a stone foot, with a cactus hedge and bushes behind.
    spears(h, 0, h.long, 0.45, 1.9, BARS, None, ROUGH)
    r = random.Random(120 + i)
    for k in range(int(h.long / 1.5)):
        h.plant(r.choice(("bush", "shrub", "croton")), k * 1.5 + 0.4, 0, r.uniform(-1.9, -0.8), r.uniform(0.9, 1.7), plants.MIXED)

# ---- Across Jalan Sultan Agung ----

BRICKGREY = "#77706a"
for i, h in enumerate(pieces(RUN["brick"])):
    slate_wall(h, 0, h.long, 1.9, BRICKGREY, 130 + i)
    r = random.Random(140 + i)
    for k in range(int(h.long / 1.6)):
        h.plant("bush", k * 1.6 + 0.4, 0.4, r.uniform(-1.8, -0.9), r.uniform(1.1, 1.9), plants.GREEN)
h = street(RUN["brick"][1], RUN["brick"][2])
h.box(h.long * 0.3, 0, 0.1, h.long * 0.3 + 0.14, 4.4, 0.24, BLACK, "d").box(h.long * 0.3 - 0.2, 3.2, 0.24, h.long * 0.3 + 1.2, 4.3, 0.34, paint("#1f4f9c")).picture("gm-klinik", h.long * 0.3 - 0.16, 3.24, h.long * 0.3 + 1.16, 4.26, 0.36)

h = house("gm-timber", paint("#3d2a20"), 3.4, side=paint("#c2bcae"), roof=None)
w = h.long
x0, z0, x1, z1 = size(h)
h.blank(0.5, STONE_GREY).windows(2.9, 4, 1.9, 2.2, 0.3, None, "timber", 2, (0.75,))
gable_front(h, -0.4, w + 0.4, 3.4, 4.2, 0.0, paint("#2f221b"), TILE, -z0 + 0.4, 0.9)
for k in range(6):
    # White boards across the gable.
    y = 3.7 + k * 0.62
    half_wide = (w / 2 + 0.4) * (1 - (y + 0.3 - 3.4) / 4.2)
    if half_wide > 0.4:
        h.box(w / 2 - half_wide, y, 0.02, w / 2 + half_wide, y + 0.2, 0.07, OFF, "b")
for k in range(9):
    h.plant("bush" if k % 2 else "croton", 0.6 + k * w / 9, 0, 4.6 + (k % 3) * 0.7, 1.5, plants.PALE)
h = house("gm-tiles", CREAM, 4.6, side=paint("#c2b894"), roof=None)
x0, z0, x1, z1 = size(h)
h.blank(0.6, STONE_GREY).windows(4.0, 3, 1.4, 1.7, 0.6, None, "wall-white", 1)
h.part.hip(x0, z0, x1, z1, 4.6, 4.4, RUST, 0.8)
for name, colour, tall in (("gm-long", OFF, 5.0), ("gm-end", paint("#d9c9a4"), 5.4)):
    h = house(name, colour, tall, roof=None)
    x0, z0, x1, z1 = size(h)
    h.blank(0.6, STONE_GREY).windows(tall - 0.6, 3, 1.5, 1.9, 0.7, None, "wall-white", 1)
    h.part.hip(x0, z0, x1, z1, tall, 3.6, RUST, 0.7)

# ---- Poles with coils of spare cable, wherever the lines cross ----

for i, p in enumerate(G["GAJAH_POLES"]):
    c = xy(p)
    r = random.Random(150 + i)
    h = street(c, (c[0] + 0.96, c[1] - 0.28))
    tall = [r.uniform(7.2, 8.6) for _ in range(4)]
    for k in range(3 if i in (2, 3) else 4):
        x, z = (k - 1.5) * 0.24, r.uniform(-0.16, 0.16)
        h.part.spin([(0.1 if k == 1 else 0.055, 0), (0.08 if k == 1 else 0.045, tall[k])], paint("#8f918d") if k == 1 else BLACK if k % 2 else paint("#5c4a3c"), x, z, 7)
    for k in range(3):
        cy, rr, z = 3.6 + k * 0.62, 0.36 - k * 0.04, 0.16 + 0.05 * k
        for lap in range(3):
            R = rr - lap * 0.03
            for j in range(14):
                t0, t1 = 2 * math.pi * j / 14, 2 * math.pi * (j + 1) / 14
                q4 = [(R * math.cos(t0), cy + R * math.sin(t0), z + lap * 0.012), (R * math.cos(t1), cy + R * math.sin(t1), z + lap * 0.012), ((R - 0.024) * math.cos(t1), cy + (R - 0.024) * math.sin(t1), z + lap * 0.012), ((R - 0.024) * math.cos(t0), cy + (R - 0.024) * math.sin(t0), z + lap * 0.012)]
                h.part.quad(q4[::-1], BLACK), h.part.quad(q4, BLACK)
    h.box(-0.3, 4.9, 0.1, 0.25, 5.35, 0.3, paint("#c9c7bd"))
