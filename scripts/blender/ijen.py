"""The other houses on the owner's photographs: all of Jalan Ijen, Museum Brawijaya, Semeru,
Tangkuban Perahu, Arjuno, Bromo and Terusan Ijen. avenue.py runs this file.

Places come from src/game/photo-houses.ts; docs/photo-checklist.md says which picture shows
which house. Most are villas put together by villa(); the rest have a function of their own.
"""
PHOTO = {h["name"]: h for h in PLAN["photo"]}
ORANGETILE, REDTILE, BROWNTILE, DARKTILE, PALETILE, MAROONTILE, PLUMTILE = tiles("#b8653f"), tiles("#9c4636"), tiles("#6d4a3b"), tiles("#3f3a38"), tiles("#8d857c"), tiles("#6b302c"), tiles("#5b3a40")
CREAM, BUTTER, COFFEE, FOG, SMOKE, CHARCOAL = paint("#e9dfc6"), paint("#e6d3a0"), paint("#7a5240"), paint("#c9c8c3"), paint("#8b8a86"), paint("#33353a")
TURQUOISE, LEAF, MINT, TAN, OLIVE, SKY = paint("#2f9c86"), paint("#3e7a4a"), paint("#a9d3a2"), paint("#b39a72"), paint("#8d8a5e"), paint("#7db7d8")
VIOLET, LILAC, PINKISH, TERRA = paint("#5b3a86"), paint("#a99bc0"), paint("#dba596"), paint("#b5563a")
LAWN, SETT, WATERBLUE = paint("#5f7a3a"), paint("#a39a8c"), paint("#2f63b5")


def two_pitch(s, x0, x1, z0, z1, y, rise, mat, over=1.2, kick=1.8, low=0.22):
    """The roof of old Javanese and Dutch houses: flat at the eaves, steep above."""
    k = min(x1 - x0, z1 - z0) / 2
    rings = [(-over, y), (kick, y + rise * low), (k * 0.98, y + rise)]
    for (g, a), (e, b) in zip(rings, rings[1:]):
        lo = [(x0 + g, a, z1 - g), (x1 - g, a, z1 - g), (x1 - g, a, z0 + g), (x0 + g, a, z0 + g)]
        hi = [(x0 + e, b, z1 - e), (x1 - e, b, z1 - e), (x1 - e, b, z0 + e), (x0 + e, b, z0 + e)]
        for i in range(4):
            s.quad([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], mat)
    s.box(x0 - over, y - 0.2, z0 - over, x1 + over, y, z1 + over, PURE, "t")


def ridge(s, x0, x1, z0, z1, y, rise, over, colour):
    """Capping tiles along the top of a hip roof and a knob at each end."""
    w, d, k = x1 - x0 + 2 * over, z1 - z0 + 2 * over, min(x1 - x0, z1 - z0) / 2 + over
    cx, cz, top = (x0 + x1) / 2, (z0 + z1) / 2, y + rise
    a, b = ((cx - w / 2 + k, cz), (cx + w / 2 - k, cz)) if w >= d else ((cx, cz - d / 2 + k), (cx, cz + d / 2 - k))
    s.box(min(a[0], b[0]) - 0.12, top - 0.1, min(a[1], b[1]) - 0.12, max(a[0], b[0]) + 0.12, top + 0.1, max(a[1], b[1]) + 0.12, colour)
    for x, z in (a, b):
        s.spin([(0.16, top), (0.2, top + 0.2), (0.0, top + 0.6)], colour, x, z, 6)


def roofing(s, kind, x0, x1, z0, z1, y, rise, mat, trim=PURE, wall=PURE, over=0.9):
    if kind == "hip":
        s.hip(x0, z0, x1, z1, y, rise, mat, over)
        s.box(x0 - over - 0.03, y - 0.24, z1 + over - 0.02, x1 + over + 0.03, y + 0.05, z1 + over + 0.1, trim)
        ridge(s, x0, x1, z0, z1, y, rise, over, mat)
    elif kind == "kick":
        two_pitch(s, x0, x1, z0, z1, y, rise, mat, over)
        s.box(x0 - over - 0.03, y - 0.22, z1 + over - 0.02, x1 + over + 0.03, y + 0.05, z1 + over + 0.1, trim)
    elif kind == "gable":
        gable(s, x0, x1, z0, z1, y, rise, mat, wall, over)
        barge(s, x0, x1, z1 + over + 0.04, y, rise, trim, over, 0.3)
    elif kind == "long":
        gable(s, x0, x1, z0, z1, y, rise, mat, wall, over, "x")
    elif kind == "flat":
        s.quad([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], GREYTILE)
        for a, b, c, d in ((x0 - 0.1, z1 - 0.2, x1 + 0.1, z1 + 0.1), (x0 - 0.1, z0 - 0.1, x1 + 0.1, z0 + 0.2), (x0 - 0.1, z0, x0 + 0.2, z1), (x1 - 0.2, z0, x1 + 0.1, z1)):
            s.box(a, y - 0.1, b, c, y + 0.55, d, trim)
    elif kind == "slab":
        s.box(x0 - over, y - 0.05, z0 - over, x1 + over, y + 0.3, z1 + over, trim)


def grille(h, x0, x1, y0, y1, z, colour, step=0.3):
    for k in range(max(1, int((x1 - x0) / step))):
        x = x0 + (k + 0.5) * (x1 - x0) / max(1, int((x1 - x0) / step))
        h.part.box(x - 0.02, y0, z, x + 0.02, y1, z + 0.04, colour, "tdb")


def boards(h, x0, x1, y0, y1, z, colour, step=0.26, wide=0.17, wavy=0.0):
    """Upright boards with gaps between them."""
    n = max(1, int((x1 - x0) / step))
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        h.part.box(x - wide / 2, y0, z - 0.02, x + wide / 2, y1 + wavy * math.sin(k * 0.6), z + 0.02, colour, "d")
    for y in (y0 + 0.2, y1 - 0.3):
        h.part.box(x0, y, z - 0.05, x1, y + 0.08, z - 0.02, colour)


def scroll(s, x, y, z, r, colour, way=1):
    ribbon(s, [(x + way * r * (1 - t * 0.09) * math.cos(t * 0.75), y + r * (1 - t * 0.09) * math.sin(t * 0.75)) for t in range(10)], z, 0.035, colour)


def gate_leaf(h, x0, x1, z, high, kind, colour):
    s, m = h.part, (x0 + x1) / 2
    if kind == "none":
        return
    if kind in ("solid", "wood", "panel"):
        s.box(x0, 0.08, z - 0.04, x1, high, z + 0.04, colour, "d")
        other = paint(shade(colour[1:], 0.72)) if colour.startswith("c#") else IRON
        n = max(2, int((x1 - x0) / (0.5 if kind == "wood" else 1.1)))
        for k in range(n + 1):
            x = x0 + (x1 - x0) * k / n
            s.box(max(x0, x - 0.03), 0.08, z + 0.04, min(x1, x + 0.03), high, z + 0.07, other, "bd")
        s.box(x0, high * 0.5, z + 0.04, x1, high * 0.5 + 0.06, z + 0.07, other, "b")
        return
    s.box(x0, 0.1, z - 0.03, x1, 0.18, z + 0.03, colour), s.box(x0, high - 0.1, z - 0.03, x1, high, z + 0.03, colour), s.box(m - 0.05, 0.1, z - 0.03, m + 0.05, high, z + 0.03, colour)
    if kind == "wavy":
        r = random.Random(5)
        for k in range(int((x1 - x0) / 0.3)):
            x = x0 + 0.15 + k * 0.3
            a = r.uniform(0.2, high * 0.5)
            s.box(x - 0.11, a, z - 0.02, x + 0.11, a + high * r.uniform(0.3, 0.45), z + 0.03, colour)
            s.box(x - 0.02, 0.1, z - 0.02, x + 0.02, high, z + 0.02, colour, "td")
        return
    grille(h, x0, x1, 0.15, high - 0.05, z - 0.02, colour, 0.2)
    if kind == "scroll":
        s.box(x0, 0.15, z - 0.05, x1, high - 0.1, z - 0.04, paint(shade(colour[1:], 0.8)))
        for k in range(int((x1 - x0) / 0.8)):
            for y in (0.6, 1.25):
                scroll(s, x0 + 0.4 + k * 0.8, y, z + 0.04, 0.28, paint("#c49a6c"), 1 if k % 2 else -1)


def front_fence(h, spec, seed=1):
    """What stands along the pavement: (kind, wall, bars, height, gate kind, gate colour)."""
    plot = PHOTO[h.name]
    z, w = plot["fence"], h.long
    if not z or not spec:
        return
    kind, wall, bars, high, gate, colour = spec
    g = [w * k for k in plot["gate"]] if plot["gate"] else [w / 2, w / 2]
    g = [max(0, g[0]), min(w, g[1])]
    s = h.part
    for x in g:
        s.box(x - 0.24, 0, z - 0.24, x + 0.24, high + 0.25, z + 0.24, wall, "d"), s.box(x - 0.31, high + 0.25, z - 0.31, x + 0.31, high + 0.37, z + 0.31, wall)
    gate_leaf(h, g[0] + 0.24, g[1] - 0.24, z, high, gate, colour)
    # The drive from the gate to the house, and to the kerb.
    s.quad([(g[0], 0.03, z), (g[1], 0.03, z), (g[1], 0.03, 0), (g[0], 0.03, 0)], SETT)
    s.quad([(g[0] - 0.2, 0.03, z + 4), (g[1] + 0.2, 0.03, z + 4), (g[1], 0.03, z), (g[0], 0.03, z)], SETT)
    for a, b in ((-1.2, g[0] - 0.24), (g[1] + 0.24, w + 1.2)):
        if b - a < 0.4:
            continue
        if kind == "rail":
            fence(h, a, b, z, 3.2, 0.55, high, wall, None)
            grille(h, a, b, 0.55, high, z - 0.02, bars, 0.22), s.box(a, high - 0.08, z - 0.03, b, high, z + 0.03, bars)
        elif kind == "iron":
            s.box(a, 0, z - 0.09, b, 0.25, z + 0.09, wall, "d"), grille(h, a, b, 0.25, high, z - 0.02, bars, 0.2), s.box(a, high - 0.16, z - 0.03, b, high - 0.1, z + 0.03, bars)
            for k in range(int((b - a) / 3) + 1):
                s.box(a + k * 3 - 0.05, 0, z - 0.05, a + k * 3 + 0.05, high + 0.1, z + 0.05, bars, "d")
        elif kind in ("boards", "wave"):
            s.box(a, 0, z - 0.1, b, 0.3, z + 0.1, wall, "d"), boards(h, a, b, 0.3, high, z, bars, wavy=0.12 if kind == "wave" else 0)
        elif kind == "hedge":
            s.box(a, 0, z - 0.1, b, 0.45, z + 0.1, wall, "d"), h.hedge(a, b, 0, z - 0.7, high)
        else:
            s.box(a, 0, z - 0.12, b, high, z + 0.12, wall, "d"), s.box(a, high, z - 0.17, b, high + 0.1, z + 0.17, bars or wall)
            n = max(1, int((b - a) / 1.5))
            for k in range(n):
                x, half = a + (k + 0.5) * (b - a) / n, (b - a) / n / 2
                if kind == "slots":
                    for e in (-0.45, 0, 0.45):
                        s.quad([(x + e - 0.08, 0.6, z + 0.125), (x + e + 0.08, 0.6, z + 0.125), (x + e + 0.08, high - 0.2, z + 0.125), (x + e - 0.08, high - 0.2, z + 0.125)], IRON)
                elif kind == "scallop":
                    s.quad([(x + half * 0.8 * math.cos(math.pi * i / 8), high + 0.1 + 0.35 * math.sin(math.pi * i / 8), z + 0.1) for i in range(9)], wall)
                    s.quad([(x + half * 0.8 * math.cos(math.pi * i / 8), high + 0.1 + 0.35 * math.sin(math.pi * i / 8), z - 0.1) for i in range(8, -1, -1)], wall)
                elif kind == "step":
                    for i in range(3):
                        s.box(x - half * (0.8 - i * 0.25), high + 0.1 + i * 0.16, z - 0.1, x + half * (0.8 - i * 0.25), high + 0.26 + i * 0.16, z + 0.1, wall, "d")
                    s.quad([(x - 0.35, 0.5, z + 0.125), (x + 0.35, 0.5, z + 0.125), (x + 0.35, high - 0.3, z + 0.125), (x - 0.35, high - 0.3, z + 0.125)], bars or SMOKE)
                elif kind == "arch":
                    arched(s, x, 0.5, half * 0.6, 0.7, z + 0.12, IRON, bars)
                elif kind == "stone":
                    s.box(x - half, 0, z + 0.12, x + half * (0.4 if k % 2 else 0.9), 0.35 + 0.2 * (k % 3), z + 0.17, STONE, "db")
    for x in (-1.2, w + 1.2):
        s.box(x - 0.1, 0, -0.5, x + 0.1, min(high, 1.5), z, wall if kind != "hedge" else FOG, "d")


def opening(h, x0, x1, y, high, n, frame, wide=1.3, tall=1.5, sill=0.85, wall=None, bars=1):
    if x1 - x0 < 0.3:
        return
    wide = min(wide, (x1 - x0) / n * 0.75)
    h.windows(high, n, wide, tall, sill, wall, frame, bars, (0.72,), x0=x0, x1=x1, y=y)


def villa(name, wall, roof, floors=1, trim=PURE, frame=WOOD, base=None, wing=None, porch=None, garage=None, balcony=None, top=None, sidewall=None, fence_=None, tall=3.6, rise=None, glass=None, vines=False, wide=1.4, seed=None):
    """A house behind its garden.
    roof: (kind, tiles). wing: (from, to, out, roof kind, storeys) steps forward. porch: (from, to, out, kind).
    garage: (from, to, colour). balcony: (from, to, rail). top: (from, to, roof kind) a smaller upper floor."""
    h = house(name, wall, tall * floors, side=sidewall or wall, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH[name]
    full, (kind, tile) = tall * floors, roof
    seed = seed or len(name)
    x_ = lambda k: w * k
    cut = sorted([(x_(a), x_(b)) for a, b in [v[:2] for v in (wing, garage) if v]])
    free, at = [], 0.0
    for a, b in cut + [(w, w)]:
        if a - at > 0.3:
            free.append((at, a))
        at = max(at, b)
    for a, b in free:
        door = porch and a - 0.1 <= x_((porch[0] + porch[1]) / 2) <= b + 0.1
        opening(h, a, b, 0, tall, max(1, round((b - a) / 2.6)), frame, 1.5 if door else wide, 2.35 if door else 1.6, 0.12 if door else 0.85)
        for f in range(1, floors):
            opening(h, a, b, tall * f, tall, max(1, round((b - a) / 2.9)), frame, wide, 1.5, 0.9)
    if garage:
        a, b = x_(garage[0]), x_(garage[1])
        h.blank(tall, x0=a, x1=b, y=0)
        s.box(a + 0.3, 0, 0, b - 0.3, 2.6, 0.05, garage[2], "db")
        for k in range(5):
            s.box(a + 0.3, 0.1 + k * 0.5, 0.05, b - 0.3, 0.16 + k * 0.5, 0.08, trim, "b")
        if floors > 1:
            opening(h, a, b, tall, tall, 1, frame, 2.2, 1.4, 1.0)
    if base:
        s.box(-0.03, 0, 0, w + 0.03, 0.75, 0.06, base, "db")
    for k in (1, 3):
        o = side_of(h, k)
        o.windows(tall, max(2, int(o.long / 4.5)), 1.2, 1.4, 0.95, wall, frame, 1, (0.72,), y=0)
        for f in range(1, floors):
            o.windows(tall, max(2, int(o.long / 4.5)), 1.2, 1.4, 0.95, wall, frame, 1, (0.72,), y=tall * f)
    if floors > 1:
        s.box(-0.05, tall - 0.12, 0, w + 0.05, tall + 0.1, 0.14, trim, "b")
    up = rise or min(w, d) * (0.36 if kind in ("hip", "long") else 0.52)
    if top:
        # A lower roof all round, and a smaller floor that stands above it.
        roofing(s, "hip", 0, w, -d, 0, full, 1.7, tile, trim, wall, 1.0)
        a, b = x_(top[0]), x_(top[1])
        s.box(a, full, -d + 2.5, b, full + 3.2, -2.2, wall, "d")
        n = max(1, round((b - a) / 3))
        for k in range(n):
            c = a + (k + 0.5) * (b - a) / n
            s.box(c - 0.75, full + 1.35, -2.2, c + 0.75, full + 2.7, -2.14, frame, "b"), s.quad([(c - 0.66, full + 1.43, -2.12), (c + 0.66, full + 1.43, -2.12), (c + 0.66, full + 2.62, -2.12), (c - 0.66, full + 2.62, -2.12)], "glass")
        roofing(s, top[2], a, b, -d + 2.5, -2.2, full + 3.2, (b - a) * 0.36, tile, trim, wall, 0.9)
    else:
        roofing(s, kind, 0, w, -d, 0, full, up, tile, trim, wall, 1.0 if kind != "flat" else 0)
    if wing:
        a, b, out, style, storeys = x_(wing[0]), x_(wing[1]), wing[2], wing[3], wing[4]
        t = tall * storeys + (0.25 if storeys == floors else 0)
        s.box(a, 0, 0, b, t, out, wall, "bdt")
        n = max(1, round((b - a) / 3.2))
        for f in range(storeys):
            for k in range(n):
                c, y, ww = a + (k + 0.5) * (b - a) / n, f * tall, min(1.9, (b - a) / n * 0.7)
                s.box(c - ww / 2 - 0.1, y + 0.8, out, c + ww / 2 + 0.1, y + 2.6, out + 0.06, trim if frame != trim else frame, "b")
                s.quad([(c - ww / 2, y + 0.9, out + 0.07), (c + ww / 2, y + 0.9, out + 0.07), (c + ww / 2, y + 2.5, out + 0.07), (c - ww / 2, y + 2.5, out + 0.07)], glass or "glass")
                for e in (-ww / 6, ww / 6):
                    s.box(c + e - 0.03, y + 0.9, out + 0.07, c + e + 0.03, y + 2.5, out + 0.1, frame, "b")
        if base:
            s.box(a - 0.03, 0, out, b + 0.03, 0.75, out + 0.05, base, "db")
        r = (b - a) * (0.55 if style in ("gable", "kick") else 0.36)
        roofing(s, style, a, b, -min(d * 0.55, 6), out, t, r, tile, trim, wall, 0.8)
        if style == "gable":
            for k in range(3):
                s.box((a + b) / 2 - 0.4 + k * 0.1, t + r * 0.32 + k * 0.22, out, (a + b) / 2 + 0.4 - k * 0.1, t + r * 0.32 + k * 0.22 + 0.1, out + 0.05, trim if trim != wall else SMOKE, "b")
    if porch:
        a, b, out, style = x_(porch[0]), x_(porch[1]), porch[2], porch[3]
        n = max(2, round((b - a) / 2.8) + 1)
        for k in range(n):
            x = a + (b - a) * k / (n - 1)
            if style == "round":
                s.spin([(0.24, 0), (0.24, 0.3), (0.17, 0.36), (0.15, 2.75), (0.24, 2.9)], trim, x, out - 0.3, 8)
            elif style == "lean":
                s.quad([(x - 0.35, 0, out + 0.3), (x + 0.35, 0, out + 0.3), (x + 0.22, 2.9, out - 0.4), (x - 0.22, 2.9, out - 0.4)], trim)
                s.box(x - 0.25, 0, out - 0.7, x + 0.25, 2.9, out - 0.4, trim, "d")
            else:
                s.box(x - 0.17, 0, out - 0.45, x + 0.17, 2.9, out - 0.1, trim, "d")
        if style in ("tile", "gable", "hip"):
            if style == "gable":
                gable(s, a, b, -0.5, out, 2.95, (b - a) * 0.3, tile, wall, 0.5), barge(s, a, b, out + 0.54, 2.95, (b - a) * 0.3, trim, 0.5, 0.28)
            else:
                s.quad([(a - 0.5, 2.8, out + 0.5), (b + 0.5, 2.8, out + 0.5), (b + 0.3, 3.5, 0), (a - 0.3, 3.5, 0)], tile)
                s.quad([(a - 0.5, 2.74, out + 0.5), (a - 0.3, 3.4, 0), (b + 0.3, 3.4, 0), (b + 0.5, 2.74, out + 0.5)], PURE)
                s.box(a - 0.5, 2.62, out + 0.46, b + 0.5, 2.84, out + 0.56, trim)
        else:
            s.box(a - 0.4, 2.9, 0, b + 0.4, 3.25, out + 0.3, trim)
        s.quad([(a - 0.3, 0.12, out), (b + 0.3, 0.12, out), (b + 0.3, 0.12, 0), (a - 0.3, 0.12, 0)], SETT)
        s.quad([(a - 0.3, 0, out), (b + 0.3, 0, out), (b + 0.3, 0.12, out), (a - 0.3, 0.12, out)], STONE)
    if balcony:
        a, b, rail, y = x_(balcony[0]), x_(balcony[1]), balcony[2], tall
        s.box(a, y - 0.2, 0, b, y + 0.02, 1.6, trim, "b")
        if rail == "solid":
            s.box(a, y, 1.45, b, y + 0.9, 1.6, wall)
            for x, e in ((a, 0.15), (b - 0.15, 0.15)):
                s.box(x, y, 0, x + e, y + 0.9, 1.6, wall)
        else:
            grille(h, a, b, y, y + 0.95, 1.52, rail, 0.18), s.box(a, y + 0.92, 1.5, b, y + 1.0, 1.6, rail)
        for x in (a + 0.15, b - 0.45):
            if not garage or x > x_(garage[1]) or x < x_(garage[0]):
                s.box(x, 0, 1.2, x + 0.3, y - 0.2, 1.5, trim, "d")
    if vines:
        for k in range(int(w / 1.1)):
            h.plant("bush", 0.5 + k * 1.1, 0.5 + (k % 3) * 0.9, 0.35, 1.0)
    front_fence(h, fence_, seed)
    f = PHOTO[name]["fence"]
    if f:
        g = PHOTO[name]["gate"] or (0.5, 0.5)
        for a, b, k in ((0, w * g[0] - 0.8, 1), (w * g[1] + 0.8, w, 2)):
            if b - a > 1.6:
                garden(h, a, b, f * 0.45, f - 0.9, seed + k)
    return h


PHOTO_DEPTH = {n: math.hypot(p["points"][3]["x"] - p["points"][0]["x"], p["points"][3]["z"] - p["points"][0]["z"]) for n, p in PHOTO.items()}

# kind of fence, wall, bars, height, kind of gate, colour of the gate
F = lambda kind, wall, bars, high, gate, colour: (kind, wall, bars, high, gate, colour)
VILLAS = {
    # ---- Jalan Ijen north of the church ----
    # J24, J28: white with black timbers under a brown gable, a low black and white wall.
    "tudor-bungalow": dict(wall=PURE, roof=("long", BROWNTILE), trim=IRON, frame=IRON, wing=(0.02, 0.42, 2.2, "gable", 1), base=IRON, porch=(0.5, 0.8, 1.8, "tile"), fence_=F("rail", PURE, IRON, 1.1, "bars", IRON)),
    # J27, J28: orange hips above a long stone wall, a gate of red wood.
    "wood-gate-villa": dict(wall=CREAM, roof=("hip", CLAY), trim=paint("#5b4a3c"), top=(0.55, 0.95, "hip"), porch=(0.1, 0.45, 2.4, "tile"), fence_=F("stone", paint("#a29a8a"), paint("#4d4a44"), 1.9, "wood", paint("#8a3f22"))),
    "puncak-corner": dict(wall=PURE, roof=("hip", CLAY), floors=2, trim=paint("#d9d2c2"), wing=(0.55, 1.0, 1.8, "gable", 2), balcony=(0.05, 0.5, "solid"), tall=3.3, fence_=F("wall", TERRA, paint("#d9cdb4"), 1.5, "bars", IRON)),
    # J34: a white rail fence under trees at the corner of Jalan Puncak.
    "white-rail-house": dict(wall=CREAM, roof=("hip", GREYTILE), porch=(0.3, 0.75, 2.2, "tile"), fence_=F("rail", PURE, PURE, 1.2, "bars", PURE)),
    "long-bungalow": dict(wall=PURE, roof=("hip", CLAY), garage=(0.04, 0.3, PURE), porch=(0.42, 0.9, 2.4, "post"), fence_=F("slots", FOG, IRON, 1.6, "panel", PURE)),
    "red-gate-house": dict(wall=CREAM, roof=("hip", BROWNTILE), wing=(0.06, 0.5, 2.0, "hip", 1), porch=(0.58, 0.95, 2.6, "tile"), fence_=F("rail", PURE, COFFEE, 1.6, "wood", paint("#7c3322"))),
    # J50, J54: two white gables with a cross on top and a long porch.
    "twin-gable-white": dict(wall=PURE, roof=("long", BROWNTILE), wing=(0.02, 0.36, 1.8, "gable", 1), porch=(0.4, 0.98, 2.6, "post"), frame=PURE, fence_=F("iron", PURE, IRON, 1.5, "bars", IRON)),
    # J54, J56: a white box on a glass floor with one rust-red panel.
    "cream-post-house": dict(wall=PURE, roof=("hip", BROWNTILE), porch=(0.1, 0.55, 2.4, "post"), wing=(0.62, 0.98, 1.8, "hip", 1), fence_=F("hedge", FOG, None, 1.6, "bars", IRON)),
    "green-fence-house": dict(wall=paint("#cfccc3"), roof=("hip", PALETILE), garage=(0.55, 0.8, SMOKE), porch=(0.05, 0.5, 2.8, "post"), rise=3.0, fence_=F("boards", FOG, LEAF, 1.7, "bars", IRON)),
    # J41: grey stone upstairs, dark timber below.
    "stone-modern": dict(wall=paint("#8d8578"), roof=("slab", GREYTILE), floors=2, trim=paint("#5d564c"), garage=(0.05, 0.35, WOOD), balcony=(0.4, 0.95, IRON), wide=2.2, tall=3.4, fence_=F("wall", paint("#6f675b"), IRON, 1.6, "wood", COFFEE)),
    "picket-hip": dict(wall=PURE, roof=("hip", CLAY), wing=(0.55, 0.95, 1.6, "hip", 1), fence_=F("boards", PURE, PURE, 1.4, "bars", PURE)),
    # J47, J49: very wide, brown, low, behind black iron.
    "brown-bungalow": dict(wall=paint("#7b5a48"), roof=("hip", BROWNTILE), base=paint("#4d3a30"), trim=paint("#cbbba4"), porch=(0.25, 0.95, 3.0, "post"), rise=3.6, fence_=F("iron", COFFEE, IRON, 1.8, "bars", IRON)),
    "grass-hip": dict(wall=PURE, roof=("hip", GREYTILE), wing=(0.6, 0.95, 1.8, "hip", 1), fence_=F("boards", IRON, IRON, 1.5, "bars", IRON)),
    # ---- Jalan Ijen south of the church ----
    # J97: a steep dark pyramid with one slope of glass.
    "wide-cream": dict(wall=CREAM, roof=("hip", BROWNTILE), porch=(0.3, 0.95, 3.0, "slab"), trim=paint("#e4dcc8"), rise=3.4, wide=2.6, fence_=F("slots", PURE, PURE, 1.2, "bars", COFFEE)),
    "grey-hip": dict(wall=PURE, roof=("hip", PALETILE), porch=(0.1, 0.6, 2.2, "slab"), garage=(0.68, 0.94, FOG), fence_=F("boards", paint("#76828c"), paint("#76828c"), 1.6, "bars", IRON)),
    "tree-wall-house": dict(wall=PURE, roof=("hip", PALETILE), frame=IRON, garage=(0.08, 0.36, IRON), porch=(0.45, 0.95, 2.2, "slab"), fence_=F("rail", PURE, IRON, 1.7, "panel", IRON)),
    # J133, J145: orange tiles above a white wall with black bars.
    "orange-cottage": dict(wall=PURE, roof=("hip", ORANGETILE), porch=(0.3, 0.85, 1.8, "tile"), fence_=F("rail", PURE, IRON, 1.6, "panel", IRON)),
    "screen-house": dict(wall=PURE, roof=("hip", ORANGETILE), garage=(0.66, 0.94, FOG), fence_=F("rail", PURE, IRON, 1.6, "bars", IRON)),
    "dark-grille-house": dict(wall=CREAM, roof=("hip", ORANGETILE), wing=(0.5, 0.95, 1.6, "hip", 1), fence_=F("iron", CREAM, IRON, 1.7, "bars", IRON)),
    # J175: a white wall of scallops, a black gate with waves.
    "scallop-gate-house": dict(wall=CREAM, roof=("hip", ORANGETILE), wing=(0.05, 0.38, 1.6, "hip", 1), porch=(0.42, 0.95, 2.2, "tile"), fence_=F("scallop", PURE, PURE, 1.1, "wavy", IRON)),
    "old-white-low": dict(wall=PURE, roof=("hip", PALETILE), porch=(0.05, 0.95, 2.4, "post"), rise=2.8, fence_=F("iron", STONE, IRON, 1.4, "bars", IRON)),
    "brown-long-house": dict(wall=paint("#8a6a50"), roof=("hip", BROWNTILE), frame=PURE, base=COFFEE, fence_=F("rail", CREAM, SMOKE, 1.3, "bars", IRON)),
    # J195, J199: two white floors, eaves that turn up, a small red tower.
    # J119: white, one orange gable, a white tower with a hat behind it.
    "grey-fence-hips": dict(wall=paint("#d8d4ca"), roof=("hip", DARKTILE), wing=(0.02, 0.36, 2.0, "hip", 1), porch=(0.64, 0.98, 2.4, "tile"), trim=paint("#4b4744"), fence_=F("boards", SMOKE, paint("#8e8a84"), 1.6, "bars", IRON)),
    "creeper-house": dict(wall=PURE, roof=("flat", GREYTILE), floors=2, balcony=(0.3, 0.7, PURE), vines=True, fence_=F("hedge", FOG, None, 2.6, "bars", IRON)),
    # J158: white and new, two floors, orange tiles, a gate of black boards.
    "dempo-villa": dict(wall=PURE, roof=("kick", ORANGETILE), floors=2, frame=IRON, balcony=(0.05, 0.95, IRON), garage=(0.32, 0.58, paint("#b5a487")), rise=4.4, fence_=F("hedge", PURE, None, 1.8, "wavy", IRON)),
    # J156: orange roofs in layers over pink walls.
    "dempo-orange": dict(wall=paint("#d9b3a0"), roof=("kick", ORANGETILE), porch=(0.2, 0.8, 1.8, "tile"), fence_=F("iron", STONE, IRON, 1.3, "bars", IRON)),
    "dempo-bungalow": dict(wall=CREAM, roof=("hip", REDTILE), porch=(0.1, 0.9, 2.4, "post"), rise=3.0, fence_=F("rail", PURE, SMOKE, 1.4, "bars", IRON)),
    # J171, J173: a pale green gable with two ribs, dark green iron.
    "mint-gable": dict(wall=MINT, roof=("hip", BROWNTILE), wing=(0.42, 0.9, 1.8, "gable", 1), trim=PURE, fence_=F("iron", SMOKE, paint("#1f4a38"), 1.7, "panel", paint("#1f3a30"))),
    "cream-tall": dict(wall=paint("#ece4cf"), roof=("flat", GREYTILE), floors=3, trim=REDTILE, frame=PURE, balcony=(0.2, 0.8, IRON), tall=3.3, fence_=F("arch", BUTTER, MAROON, 1.7, "bars", IRON)),
    # J193: cream, four leaning pillars under a wide brown roof, everything behind hedges.
    "slant-pillar-house": dict(wall=paint("#eedca6"), roof=("hip", BROWNTILE), porch=(0.22, 0.78, 2.6, "lean"), trim=paint("#e8e0cd"), rise=4.6, fence_=F("hedge", CREAM, None, 1.4, "panel", COFFEE)),
    "cream-orange-villa": dict(wall=CREAM, roof=("hip", ORANGETILE), floors=2, balcony=(0.1, 0.9, "solid"), wing=(0.6, 0.98, 2.0, "hip", 2), garage=(0.08, 0.36, COFFEE), tall=3.3, fence_=F("rail", CREAM, IRON, 1.6, "bars", IRON)),
    "orange-hip": dict(wall=CREAM, roof=("kick", ORANGETILE), porch=(0.2, 0.8, 2.0, "tile"), rise=5.0, fence_=F("hedge", CREAM, None, 1.3, "bars", IRON)),
    # J398, J401: two cream floors under several big roofs.
    "balcony-cream": dict(wall=CREAM, roof=("hip", BROWNTILE), floors=2, wing=(0.0, 0.4, 2.2, "gable", 2), balcony=(0.45, 0.95, WOOD), tall=3.4, fence_=F("rail", CREAM, COFFEE, 1.5, "bars", COFFEE)),
    "maroon-long": dict(wall=PURE, roof=("hip", MAROONTILE), porch=(0.3, 0.66, 2.2, "post"), wing=(0.02, 0.28, 1.6, "hip", 1), base=paint("#7d6d62"), fence_=F("rail", PURE, IRON, 1.5, "bars", IRON)),
    # J409: a white wall in steps like a carved frieze.
    "stepped-wall-house": dict(wall=PURE, roof=("hip", GREYTILE), porch=(0.2, 0.7, 2.2, "round"), fence_=F("step", PURE, paint("#9fb0b8"), 1.1, "scroll", paint("#b9bcbc"))),
    "blue-fence-house": dict(wall=PURE, roof=("hip", DARKTILE), wing=(0.5, 0.95, 2.0, "hip", 1), fence_=F("iron", WATERBLUE, paint("#3b7fc0"), 1.4, "panel", paint("#3b7fc0"))),
    "hedge-bungalow": dict(wall=PURE, roof=("hip", MAROONTILE), wing=(0.05, 0.4, 1.6, "gable", 1), fence_=F("hedge", PURE, None, 1.7, "panel", COFFEE)),
    # J402, J404: a white wall with slots all along it.
    "slot-wall-house": dict(wall=PURE, roof=("hip", BROWNTILE), porch=(0.4, 0.95, 2.4, "slab"), wing=(0.02, 0.32, 1.6, "gable", 1), fence_=F("slots", PURE, PURE, 1.7, "bars", COFFEE)),
    # J404, J408: Javanese roofs in two pitches over an arch and a railing of terracotta.
    "red-hips": dict(wall=CREAM, roof=("kick", REDTILE), wing=(0.55, 0.98, 1.8, "kick", 1), fence_=F("rail", CREAM, COFFEE, 1.4, "bars", COFFEE)),
    # J413: a tall gable over an arched porch.
    "porch-gable": dict(wall=paint("#e2cfa4"), roof=("long", ORANGETILE), porch=(0.08, 0.5, 3.0, "gable"), wing=(0.6, 0.98, 1.4, "gable", 1), fence_=F("rail", CREAM, IRON, 1.3, "bars", IRON)),
    "white-box-modern": dict(wall=PURE, roof=("flat", GREYTILE), floors=2, frame=IRON, wing=(0.45, 0.95, 2.4, "flat", 2), garage=(0.05, 0.4, SMOKE), wide=2.4, fence_=F("wall", PURE, SMOKE, 1.4, "panel", SMOKE)),
    # ---- Around the junction with Semeru ----
    "ochre-villa": dict(wall=paint("#d9b36a"), roof=("hip", CLAY), porch=(0.45, 0.95, 2.0, "tile"), fence_=F("rail", CREAM, IRON, 1.4, "bars", IRON)),
    "green-gate-hip": dict(wall=PURE, roof=("hip", CLAY), fence_=F("rail", PURE, LEAF, 1.5, "panel", LEAF)),
    "lawu-cream": dict(wall=BUTTER, roof=("hip", BROWNTILE), porch=(0.1, 0.6, 1.8, "tile"), fence_=F("rail", BUTTER, IRON, 1.4, "bars", IRON)),
    "lawu-green-gable": dict(wall=PURE, roof=("long", CLAY), wing=(0.05, 0.38, 1.8, "gable", 1), trim=LEAF, frame=LEAF, fence_=F("rail", PURE, LEAF, 1.4, "bars", LEAF)),
    # ---- Jalan Semeru ----
    "court-bungalow": dict(wall=PURE, roof=("kick", ORANGETILE), garage=(0.3, 0.7, BUTTER), fence_=F("wall", FOG, SMOKE, 1.8, "none", IRON)),
    "red-gable-house": dict(wall=PURE, roof=("long", REDTILE), wing=(0.5, 0.98, 1.6, "gable", 1), fence_=F("iron", STONE, IRON, 1.5, "bars", IRON)),
    # J268: silver and violet steel between white posts.
    "wide-eave-house": dict(wall=CREAM, roof=("hip", BROWNTILE), floors=2, rise=3.2, tall=3.2, fence_=F("boards", PURE, LILAC, 1.9, "panel", paint("#8d8fc4"))),
    # J276, J278: cream stone in two floors, balconies with plants, plum tiles.
    "corner-bungalow": dict(wall=paint("#b99a6a"), roof=("hip", BROWNTILE), porch=(0.1, 0.9, 1.4, "post"), fence_=F("wall", PURE, FOG, 1.5, "wood", COFFEE)),
    "brown-gate-house": dict(wall=PURE, roof=("hip", PALETILE), fence_=F("slots", PURE, MAROON, 1.5, "wood", TERRA)),
    # J295: low and long with one red band under the eaves.
    "red-band-house": dict(wall=CREAM, roof=("hip", ORANGETILE), trim=paint("#a3392e"), porch=(0.02, 0.98, 1.4, "slab"), fence_=F("iron", CREAM, CREAM, 1.4, "bars", CREAM)),
    "brown-iron-house": dict(wall=paint("#c9b79b"), roof=("hip", BROWNTILE), frame=COFFEE, porch=(0.1, 0.9, 1.6, "post"), fence_=F("iron", COFFEE, COFFEE, 1.6, "bars", COFFEE)),
    # ---- Tangkuban Perahu and Bromo ----
    "orange-low": dict(wall=CREAM, roof=("kick", ORANGETILE), porch=(0.3, 0.7, 1.8, "tile"), fence_=F("wall", SKY, PURE, 1.4, "bars", IRON)),
    "green-post-house": dict(wall=CREAM, roof=("kick", ORANGETILE), trim=paint("#1f6b5c"), frame=paint("#1f6b5c"), porch=(0.05, 0.55, 2.4, "tile"), fence_=F("iron", paint("#1f4a40"), paint("#1f4a40"), 1.5, "bars", paint("#1f4a40"))),
    "corner-cottage": dict(wall=paint("#e8c690"), roof=("kick", ORANGETILE), wing=(0.1, 0.5, 1.6, "hip", 1), fence_=F("iron", STONE, IRON, 1.4, "bars", IRON)),
    "black-cream-bungalow": dict(wall=CREAM, roof=("hip", DARKTILE), wing=(0.4, 0.95, 1.6, "hip", 1), base=IRON, frame=IRON, fence_=F("wall", IRON, SMOKE, 1.2, "bars", IRON)),
    "small-red-hip": dict(wall=PURE, roof=("kick", REDTILE), fence_=F("boards", STONE, COFFEE, 1.4, "bars", IRON)),
    "dark-fence-house": dict(wall=CREAM, roof=("kick", BROWNTILE), porch=(0.2, 0.8, 1.8, "tile"), fence_=F("rail", STONE, IRON, 1.5, "bars", IRON)),
    "brown-pair": dict(wall=paint("#d5c5a8"), roof=("hip", BROWNTILE), wing=(0.02, 0.4, 1.6, "hip", 1), base=COFFEE, fence_=F("rail", COFFEE, PINKISH, 1.6, "bars", COFFEE)),
    "orange-gable": dict(wall=CREAM, roof=("kick", ORANGETILE), porch=(0.15, 0.85, 1.6, "tile"), fence_=F("wall", PURE, FOG, 1.3, "bars", LEAF)),
    # J: K174, K177: white and blue shutters, a dark blue fence.
    "blue-fence-villa": dict(wall=PURE, roof=("hip", CLAY), trim=paint("#6d93b8"), frame=paint("#6d93b8"), porch=(0.1, 0.6, 2.0, "tile"), fence_=F("boards", CHARCOAL, paint("#39465c"), 1.6, "bars", IRON)),
}
for _name, _spec in VILLAS.items():
    MAKE[_name] = (lambda n, k: lambda: villa(n, **k))(_name, _spec)


# ---- Museum Brawijaya ----

def wing_roof(s, x0, x1, z, y, deep, colour, lift=1.2):
    """A thin sheet that sags in the middle and turns up at both ends, on poles."""
    n = 10
    pts = [(x0 + (x1 - x0) * k / n, y + lift * (2 * k / n - 1) ** 2) for k in range(n + 1)]
    for (a, p), (b, q) in zip(pts, pts[1:]):
        s.quad([(a, p + 0.14, z + deep / 2), (b, q + 0.14, z + deep / 2), (b, q + 0.14, z - deep / 2), (a, p + 0.14, z - deep / 2)], colour)
        s.quad([(a, p, z - deep / 2), (b, q, z - deep / 2), (b, q, z + deep / 2), (a, p, z + deep / 2)], paint("#cfc7ad"))
        s.quad([(a, p, z + deep / 2), (b, q, z + deep / 2), (b, q + 0.14, z + deep / 2), (a, p + 0.14, z + deep / 2)], PURE)
        s.quad([(b, q, z - deep / 2), (a, p, z - deep / 2), (a, p + 0.14, z - deep / 2), (b, q + 0.14, z - deep / 2)], PURE)
    for k in (3, 7):
        x, top = pts[k]
        for e in (-deep * 0.3, deep * 0.3):
            s.box(x - 0.09, 0, z + e - 0.09, x + 0.09, top, z + e + 0.09, PURE, "d")


def arc_canopy(s, x0, x1, z0, z1, y, rise, colour, pole=SMOKE):
    """A bowed sheet over a relic, on thin poles."""
    n = 8
    pts = [(x0 + (x1 - x0) * k / n, y + rise * (1 - (2 * k / n - 1) ** 2)) for k in range(n + 1)]
    for (a, p), (b, q) in zip(pts, pts[1:]):
        s.quad([(a, p + 0.06, z1), (b, q + 0.06, z1), (b, q + 0.06, z0), (a, p + 0.06, z0)], colour)
        s.quad([(a, p, z0), (b, q, z0), (b, q, z1), (a, p, z1)], paint("#5d5148"))
    for x, h_ in ((x0 + 0.1, y), (x1 - 0.1, y)):
        for z in (z0 + 0.15, z1 - 0.15):
            s.box(x - 0.05, 0, z - 0.05, x + 0.05, h_ + 0.1, z + 0.05, pole, "d")
        s.box(x - 0.04, y - 0.06, z0, x + 0.04, y + 0.04, z1, pole)
    for z in (z0, z1):
        for (a, p), (b, q) in zip(pts, pts[1:]):
            s.quad([(a, p - 0.09, z + 0.01), (b, q - 0.09, z + 0.01), (b, q + 0.06, z + 0.01), (a, p + 0.06, z + 0.01)], pole)
            s.quad([(b, q - 0.09, z - 0.01), (a, p - 0.09, z - 0.01), (a, p + 0.06, z - 0.01), (b, q + 0.06, z - 0.01)], pole)


def wheel(s, x, z, r, wide, colour=IRON, hub=OLIVE):
    """A wheel that rolls along z, with its axle along x."""
    n = 14
    ring = [(r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        s.quad([(x - wide / 2, r + a, z + b), (x + wide / 2, r + a, z + b), (x + wide / 2, r + c, z + d), (x - wide / 2, r + c, z + d)][::-1], colour)
    for e in (1, -1):
        s.quad([(x + e * wide / 2, r + a, z + b) for a, b in ring[::-e]], colour)
        s.quad([(x + e * (wide / 2 + 0.01), r + a * 0.55, z + b * 0.55) for a, b in ring[::-e]], hub)


def barrel(s, p, q, r0, r1, colour, n=8):
    (x0, y0, z0), (x1, y1, z1) = p, q
    d = (x1 - x0, y1 - y0, z1 - z0)
    long = math.sqrt(sum(v * v for v in d))
    d = [v / long for v in d]
    u = (d[2], 0, -d[0])
    k = math.hypot(u[0], u[2]) or 1
    u = (u[0] / k, 0, u[2] / k)
    v = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
    ring = lambda c, r: [tuple(c[i] + r * (math.cos(2 * math.pi * j / n) * u[i] + math.sin(2 * math.pi * j / n) * v[i]) for i in range(3)) for j in range(n)]
    a, b = ring(p, r0), ring(q, r1)
    for j in range(n):
        s.quad([a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]], colour)
    s.quad(b, colour)


def field_gun(s, y=0.0, scale=1.0, colour=paint("#4f5444")):
    """An old gun on two wheels: trail, shield and a long barrel that points up."""
    for x in (-0.95, 0.95):
        wheel(s, x * scale, 0, 0.62 * scale, 0.24 * scale, CHARCOAL, colour)
    s.box(-0.9 * scale, 0.55 * scale, -0.08, 0.9 * scale, 0.72 * scale, 0.08, colour)
    s.box(-0.35 * scale, 0.6 * scale, -0.5 * scale, 0.35 * scale, 1.25 * scale, 0.45 * scale, colour)
    s.quad([(-0.85 * scale, 0.7 * scale, 0.3 * scale), (0.85 * scale, 0.7 * scale, 0.3 * scale), (0.7 * scale, 1.75 * scale, 0.1 * scale), (-0.7 * scale, 1.75 * scale, 0.1 * scale)], colour)
    s.quad([(0.85 * scale, 0.7 * scale, 0.29 * scale), (-0.85 * scale, 0.7 * scale, 0.29 * scale), (-0.7 * scale, 1.75 * scale, 0.09 * scale), (0.7 * scale, 1.75 * scale, 0.09 * scale)], colour)
    barrel(s, (0, 1.05 * scale, -0.6 * scale), (0, 2.3 * scale, 2.6 * scale), 0.13 * scale, 0.075 * scale, colour)
    for x in (-0.3, 0.3):
        barrel(s, (x * scale, 0.6 * scale, -0.2 * scale), (x * 3 * scale, 0.1, -2.4 * scale), 0.1 * scale, 0.07 * scale, colour, 6)


def tank(s, y, colour=paint("#3f4238")):
    """A light tank from the war years, seen from the street: tracks, sloped hull, round turret."""
    dark = paint("#24262a")
    for e in (-1, 1):
        x0, x1 = sorted((e * 1.05, e * 1.5))
        side = [(-2.5, 0.45), (-2.1, 0.06), (1.9, 0.06), (2.45, 0.5), (2.3, 0.86), (-2.35, 0.86)]
        for (a, b), (c, d) in zip(side, side[1:] + side[:1]):
            s.quad([(x0, y + b, a), (x1, y + b, a), (x1, y + d, c), (x0, y + d, c)], dark)
        for x, way in ((x1, 1), (x0, -1)):
            s.quad([(x, y + b, a) for a, b in side][::way], dark)
        out = x1 + 0.02 if e > 0 else x0 - 0.02
        for k in range(5):
            z = -1.7 + k * 0.85
            ring = [(out, y + 0.36 + 0.26 * math.cos(2 * math.pi * j / 10), z + 0.26 * math.sin(2 * math.pi * j / 10)) for j in range(10)]
            s.quad(ring[::-e], colour)
        s.box(x0 - 0.04, y + 0.86, -2.45, x1 + 0.04, y + 0.92, 2.5, colour)
        for k in range(16):
            s.box(x0, y + 0.02, -2.0 + k * 0.25, x1, y + 0.07, -1.9 + k * 0.25, colour, "t")
    s.box(-1.05, y + 0.35, -2.2, 1.05, y + 0.95, 2.0, colour)
    s.quad([(-1.05, y + 0.35, 2.4), (1.05, y + 0.35, 2.4), (1.05, y + 0.98, 1.7), (-1.05, y + 0.98, 1.7)], colour)
    s.box(-1.2, y + 0.92, -2.2, 1.2, y + 1.3, 1.2, colour)
    s.quad([(-1.2, y + 0.92, 1.9), (1.2, y + 0.92, 1.9), (1.2, y + 1.3, 1.2), (-1.2, y + 1.3, 1.2)], colour)
    s.spin([(0.88, y + 1.3), (0.84, y + 1.85), (0.5, y + 1.95), (0.0, y + 1.96)], colour, 0, -0.2, 12)
    s.spin([(0.3, y + 1.95), (0.28, y + 2.15), (0.0, y + 2.18)], colour, -0.25, -0.4, 8)
    s.box(-0.28, y + 1.42, 0.55, 0.28, y + 1.78, 0.85, colour), barrel(s, (0, y + 1.6, 0.8), (0, y + 1.72, 2.9), 0.075, 0.06, colour)
    for x in (-0.95, 0.95):
        s.spin([(0.0, y + 0.98), (0.1, y + 0.98), (0.1, y + 1.12), (0.0, y + 1.14)], PURE, x, 1.95, 8)


def pavilion(s, x, z, r=1.5):
    """A gatehouse with two roofs, one above the other, on black stone and red pillars."""
    s.box(x - r, 0, z - r, x + r, 0.7, z + r, IRON, "d"), s.box(x - r + 0.35, 0.7, z - r + 0.35, x + r - 0.35, 2.7, z + r - 0.35, CHARCOAL, "d")
    for a in (-1, 1):
        for b in (-1, 1):
            px, pz = x + a * (r - 0.25), z + b * (r - 0.25)
            s.box(px - 0.26, 0.7, pz - 0.26, px + 0.26, 1.15, pz + 0.26, TERRA, "d"), s.box(px - 0.17, 1.15, pz - 0.17, px + 0.17, 2.35, pz + 0.17, paint("#c9502e")), s.box(px - 0.24, 2.35, pz - 0.24, px + 0.24, 2.6, pz + 0.24, paint("#d8b15a"))
    for way, (p, q) in enumerate((((x - 0.5, z + r - 0.33), (x + 0.5, z + r - 0.33)), ((x + 0.5, z - r + 0.33), (x - 0.5, z - r + 0.33)))):
        s.quad([(p[0], 1.1, p[1]), (q[0], 1.1, q[1]), (q[0], 2.3, q[1]), (p[0], 2.3, p[1])], "glass")
    s.box(x - r - 0.1, 2.6, z - r - 0.1, x + r + 0.1, 2.8, z + r + 0.1, paint("#7a2f24"))
    s.hip(x - r, z - r, x + r, z + r, 2.8, 1.3, CLAY, 0.55)
    s.box(x - r * 0.52, 3.3, z - r * 0.52, x + r * 0.52, 4.05, z + r * 0.52, TERRA), s.hip(x - r * 0.52, z - r * 0.52, x + r * 0.52, z + r * 0.52, 4.05, 1.0, CLAY, 0.45)
    s.spin([(0.14, 4.95), (0.18, 5.15), (0.0, 5.5)], paint("#7a2f24"), x, z, 6)


def loop_fence(points, high, name):
    """Green iron hoops round a bed, over a low blue-grey wall."""
    for p, q in zip(points, points[1:]):
        h = between(p, q, name)
        s = h.part
        s.box(0, 0, -0.14, h.long, 0.32, 0.14, paint("#77889a"), "d"), s.box(0, high * 0.62, -0.02, h.long, high * 0.62 + 0.04, 0.02, TURQUOISE)
        n = max(1, int(h.long / 0.42))
        for k in range(n):
            x, e = (k + 0.5) * h.long / n, h.long / n * 0.36
            for a in (x - e, x + e - 0.03):
                s.box(a, 0.32, -0.02, a + 0.035, high, 0.02, TURQUOISE, "td")
            s.quad([(x - e, high, 0.02), (x + e, high, 0.02), (x + e * 0.6, high + 0.12, 0.02), (x - e * 0.6, high + 0.12, 0.02)], TURQUOISE), s.quad([(x + e, high, -0.02), (x - e, high, -0.02), (x - e * 0.6, high + 0.12, -0.02), (x + e * 0.6, high + 0.12, -0.02)], TURQUOISE)


def museum_fence(line_):
    for p, q in zip(line_, line_[1:]):
        h = between(p, q, "museum-fence")
        s, n = h.part, max(1, round(h.long / 3.6))
        for k in range(n + 1):
            x = k * h.long / n
            s.box(x - 0.32, 0, -0.32, x + 0.32, 2.2, 0.32, PURE, "d"), s.box(x - 0.42, 2.2, -0.42, x + 0.42, 2.36, 0.42, paint("#2f7a63")), s.box(x - 0.2, 2.36, -0.2, x + 0.2, 2.55, 0.2, PURE)
            for z in (0.33, -0.36):
                s.box(x - 0.2, 0.75, z, x + 0.2, 2.0, z + 0.03, paint("#8fc3ad"))
        for k in range(n):
            a, b = k * h.long / n + 0.32, (k + 1) * h.long / n - 0.32
            s.box(a, 0, -0.14, b, 0.75, 0.14, PURE, "d"), grille(h, a, b, 0.75, 2.0, -0.02, IRON, 0.17), s.box(a, 1.86, -0.03, b, 1.92, 0.03, IRON)
            for z in (0.15,):
                # Waves along the foot of the wall.
                m = max(2, int((b - a) / 0.55))
                for j in range(m):
                    x = a + (j + 0.5) * (b - a) / m
                    ribbon(s, [(x + 0.24 * (1 - t * 0.1) * math.cos(t * 0.9 + (0 if j % 2 else math.pi)), 0.4 + 0.2 * (1 - t * 0.1) * math.sin(t * 0.9 + (0 if j % 2 else math.pi))) for t in range(8)], z, 0.07, paint("#5d8f7f"))


def museum():
    GREENWHITE, BAND = paint("#e6ede4"), paint("#3f8f6a")
    h = house("museum", GREENWHITE, 6.2, side=GREENWHITE, roof=None)
    s, w, d = h.part, h.long, 46.0
    s.quad([(0, 6.2, 0), (w, 6.2, 0), (w, 6.2, -d), (0, 6.2, -d)], GREYTILE)
    # The long front: columns with blue glass between them, a deep green fascia on top.
    n, a, b = 14, w * 0.4, w * 0.58
    for x0, x1, m in ((0, a, 6), (b, w, 6)):
        h.curtain(3.6, m * 2, 2, "glass-blue", PURE, x0, x1, 0.75), s.box(x0, 0, 0, x1, 0.75, 0.12, PURE, "db")
        for k in range(m + 1):
            x = x0 + (x1 - x0) * k / m
            s.box(max(0, x - 0.25), 0, 0, min(w, x + 0.25), 4.5, 1.6, PURE, "b")
        s.box(x0, 4.35, 0, x1, 4.6, 2.2, PURE, "b")
    h.blank(1.85, y=4.35)
    s.box(-0.2, 5.0, 0, w + 0.2, 5.9, 1.2, BAND, "b"), s.box(-0.3, 5.9, 0, w + 0.3, 6.35, 1.5, PURE, "b"), s.box(-0.3, 5.96, -d, w + 0.3, 6.35, 0, PURE, "f")
    # The way in: wide steps, dark doors and a flat roof that comes forward on two walls.
    h.shopfront(4.35, 3, IRON, PURE, a, b, 0), s.box(a - 0.6, 4.2, 0, b + 0.6, 4.7, 6.0, PURE), s.box(a - 0.6, 4.7, 0, b + 0.6, 4.95, 6.2, BAND)
    for x in (a - 0.5, b - 0.1):
        s.box(x, 0, 0, x + 0.6, 4.2, 5.6, paint("#6e7c78"), "d")
    for k in range(3):
        s.box(a - 1 - k * 0.4, 0, 5.6, b + 1 + k * 0.4, 0.45 - k * 0.15, 6.4 + k * 0.45, STONE, "d")
    words(h, "MUSEUM BRAWIJAYA", 1.45, w * 0.49, 6.75, 0.6, RED)
    for k in range(9):
        x = w * 0.49 - 8 + k * 2
        s.box(x - 0.03, 6.3, 0.55, x + 0.03, 6.8, 0.6, RED)
    for k in (1, 3):
        o = side_of(h, k)
        o.windows(4.3, 8, 3.2, 1.8, 1.4, GREENWHITE, PURE, 3, (0.6,), y=0), o.part.box(0, 5.0, 0, o.long, 5.9, 0.3, BAND, "b")
    # Three sheets that float above the yard and the roof like wings.
    wing_roof(s, -3, 12, 5.0, 7.6, 5.5, OLIVE), wing_roof(s, 38, 55, 6.0, 7.2, 6, OLIVE), wing_roof(s, 16, 34, -7, 8.6, 7, OLIVE, 1.5)
    # The yard: grey setts, a flag, round beds, two old guns in the open.
    s.quad([(-1, 0.03, 26), (w + 2, 0.03, 26), (w + 2, 0.03, 0), (-1, 0.03, 0)], SETT)
    s.box(w * 0.3 - 0.05, 0, 12, w * 0.3 + 0.05, 11, 12.1, PURE), s.box(w * 0.3 + 0.05, 9.7, 12.03, w * 0.3 + 1.9, 10.3, 12.07, RED), s.box(w * 0.3 + 0.05, 9.1, 12.03, w * 0.3 + 1.9, 9.7, 12.07, PURE)
    s.box(w * 0.3 - 0.9, 0, 11.1, w * 0.3 + 0.9, 0.5, 13, STONE, "d")
    for x, z in ((6, 14), (15, 17), (42, 17), (48, 13)):
        s.spin([(2.0, 0), (2.0, 0.4), (1.8, 0.4), (0.0, 0.42)], PURE, x, z, 14)
        for k in range(6):
            h.plant(("croton", "tuft", "shrub")[k % 3], x + 1.1 * math.cos(k * 1.05), 0.4, z + 1.1 * math.sin(k * 1.05), 0.9, plants.MIXED)
    m = PLAN["museum"]
    for i, at_ in enumerate((h.world(20, 0, 9), h.world(35, 0, 10))):
        g = standing((at_[0], at_[2]), m["gun"]["facing"] + 0.3 * (1 if i else -1), "museum-gun")
        g.part.box(-1.6, 0, -2.6, 1.6, 0.25, 1.3, STONE, "d"), field_gun(g.part, 0, 1.0)
    museum_fence([xy(p) for p in m["fence"]])
    for line_ in m["sides"]:
        museum_fence([xy(p) for p in line_])
    for k, g in enumerate(m["gates"]):
        p = standing(xy(g), g["facing"], "museum-gate")
        for e in (-0.5, 0.5):
            pavilion(p.part, g["width"] * e, 0)
        p.part.quad([(-3, 0.035, 6), (3, 0.035, 6), (3, 0.035, -9), (-3, 0.035, -9)], SETT)
        # Black gates, folded back.
        for e in (-1, 1):
            for j in range(9):
                p.part.box(e * 2.9 - 0.02, 0.1, -1.5 - j * 0.3, e * 2.9 + 0.02, 2.0, -1.46 - j * 0.3, IRON)
            p.part.box(e * 2.9 - 0.03, 1.85, -4.0, e * 2.9 + 0.03, 1.95, -1.5, IRON), p.part.box(e * 2.9 - 0.03, 0.1, -4.0, e * 2.9 + 0.03, 0.2, -1.5, IRON)
    # The gun that stands outside, in its own small green pen under a brown sheet.
    g = standing(xy(m["gun"]), m["gun"]["facing"], "museum-gun")
    g.part.box(-1.7, 0, -1.4, 1.7, 0.35, 1.4, STONE, "d")
    keep, g.part = g.part, Shape()
    field_gun(g.part, 0, 0.92)
    for quad, mat in zip(g.part.faces, g.part.materials):
        keep.quad([(g.part.verts[i][0], g.part.verts[i][2] + 0.35, -g.part.verts[i][1]) for i in quad], mat)
    g.part = keep
    arc_canopy(g.part, -2.3, 2.3, -1.6, 1.7, 3.3, 0.75, paint("#6b4a3a"))
    for x0, z0, x1, z1 in ((-2.1, 1.6, 2.1, 1.6), (-2.1, -1.55, 2.1, -1.55)):
        grille(g, x0, x1, 0.1, 0.95, z0, TURQUOISE, 0.24), g.part.box(x0, 0.9, z0 - 0.02, x1, 0.96, z0 + 0.04, TURQUOISE)
    for x in (-2.1, 2.1):
        for j in range(13):
            g.part.box(x - 0.02, 0.1, -1.5 + j * 0.25, x + 0.02, 0.95, -1.46 + j * 0.25, TURQUOISE, "td")
        g.part.box(x - 0.02, 0.9, -1.55, x + 0.02, 0.96, 1.6, TURQUOISE)
    # The island in the junction.
    loop = [xy(p) for p in m["loop"]]
    loop_fence(loop, 0.95, "museum-island")
    isle = standing((0.0001, 0), 0, "museum-island")
    isle.a, isle.b = (loop[0][0], loop[0][1]), (loop[0][0] + 1, loop[0][1])
    isle.part.quad([(x - loop[0][0], 0.05, z - loop[0][1]) for x, z in loop[:-1]][::-1], LAWN)
    t = standing(xy(m["tank"]), m["tank"]["facing"], "museum-tank")
    t.part.box(-3.6, 0, -2.4, 3.6, 0.75, 2.4, STONE, "d"), t.part.box(-3.7, 0.75, -2.5, 3.7, 0.85, 2.5, RIM)
    flat = t.part
    turned, t.part = Shape(), flat
    tank(turned, 0.85)
    for quad, mat in zip(turned.faces, turned.materials):
        # It stands along the street, its gun to the left.
        t.part.quad([(-(-turned.verts[i][1]), turned.verts[i][2], turned.verts[i][0]) for i in quad], mat)
    arc_canopy(t.part, -3.9, 3.9, -2.4, 2.4, 4.4, 0.9, paint("#7d7f7e"))
    t.part.box(-1.0, 0.95, 2.52, 1.0, 1.5, 2.6, paint("#2f7a4f"))
    b_ = standing(xy(m["boat"]), m["boat"]["facing"], "museum-boat")
    s = b_.part
    for half, y0, y1, wide0, wide1, colour in ((2.6, 0.55, 1.05, 0.35, 0.95, paint("#e07a2c")), (2.2, 1.35, 1.85, 0.45, 0.85, PURE)):
        hull = lambda y, k, r: [(half * r * math.cos(math.pi * j / 6), y, k * math.sin(math.pi * j / 6)) for j in range(12)]
        lo, hi = hull(y0, wide0, 0.7), hull(y1, wide1, 1.0)
        for j in range(12):
            s.quad([lo[(j + 1) % 12], lo[j], hi[j], hi[(j + 1) % 12]], colour)
        s.quad(hi[::-1], paint("#8d5a34")), s.quad(lo, colour)
        if colour == PURE:
            for j in range(12):
                p, q = hi[j], hi[(j + 1) % 12]
                s.quad([(q[0] * 1.02, q[1] - 0.16, q[2] * 1.02), (p[0] * 1.02, p[1] - 0.16, p[2] * 1.02), (p[0] * 1.02, p[1], p[2] * 1.02), (q[0] * 1.02, q[1], q[2] * 1.02)], RED)
    s.box(-0.5, 0, -0.35, 0.5, 0.6, 0.35, paint("#c9682a"), "d"), s.box(-0.8, 1.0, -0.3, 0.8, 1.4, 0.3, STEEL), s.box(-0.4, 1.85, -0.3, 0.6, 2.3, 0.3, SMOKE)
    arc_canopy(s, -2.6, 2.6, -1.3, 1.3, 3.5, 0.12, paint("#8f9392"))
    k_ = standing(xy(m["flak"]), m["flak"]["facing"], "museum-gun")
    k_.part.box(-1.5, 0, -1.3, 1.5, 0.2, 1.3, STONE, "d"), field_gun(k_.part, 0, 0.7), arc_canopy(k_.part, -2.0, 2.0, -1.4, 1.4, 2.9, 0.12, paint("#8f9392"))
    # Beds in bands of colour, round the tank and along both sides.
    r = random.Random(12)
    tones = (["#c4672f", "#d98a3a", "#b8502c"], ["#8f2f3c", "#a8434a"], ["#6d8a2c", "#5d7a2a"], ["#a9a75c", "#c9b04a"])
    inside = lambda x, z: sum((p[1] > z) != (q[1] > z) and x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0] for p, q in zip(loop, loop[1:])) % 2
    solid = [xy(m["tank"]), xy(m["boat"]), xy(m["flak"])]
    for _ in range(420):
        x, z = r.uniform(-660, -607), r.uniform(1345, 1373)
        if not all(inside(x + a, z + c) for a in (-0.7, 0.7) for c in (-0.7, 0.7)) or any(math.hypot(x - u, z - v) < q for (u, v), q in zip(solid, (4.5, 2.4, 2.2))):
            continue
        plants.plant(r.choice(("croton", "tuft", "shrub", "bush")), x, 0.03, z, r.uniform(0.45, 0.8), tones[int((z + x * 0.42) * 0.55) % 4])
    lamp = standing((-622.6, 1366.2), 0, "museum-lamp")
    lamp.part.spin([(0.2, 0), (0.2, 0.7), (0.08, 0.9), (0.07, 6.4)], paint("#7ac06a"), 0, 0, 8), lamp.part.box(-0.05, 6.35, -0.05, 1.7, 6.45, 0.05, paint("#7ac06a")), lamp.part.box(1.1, 6.25, -0.12, 1.8, 6.36, 0.12, "bulb")
    for k, p in enumerate(m["tents"]):
        t = standing(xy(p), p["facing"], "museum-tent")
        for x in (-1.45, 1.45):
            for z in (-1.45, 1.45):
                t.part.box(x - 0.03, 0, z - 0.03, x + 0.03, 2.2, z + 0.03, STEEL, "d")
        t.part.spin([(2.12, 1.95), (2.12, 2.2), (0.9, 2.75), (0.0, 3.2)], paint("#b8383c"), 0, 0, 4, math.pi / 4)
        t.part.box(-1.1, 0, -0.4, 1.1, 0.85, 0.4, CREAM, "d")


# ---- Houses that need a hand of their own ----

def sign(h, text, x0, x1, y0, y1, z, board, ink=PURE, size=None):
    h.part.box(x0, y0, z - 0.1, x1, y1, z, board)
    size = size or min((y1 - y0) * 0.62, (x1 - x0) / max(1, len(text)) * 1.5)
    words(h, text, size, (x0 + x1) / 2, (y0 + y1) / 2 - size * 0.34, z + 0.02, ink)


def shop(name, wall, high, roof=("flat", GREYTILE), rise=2.4, trim=None):
    h = house(name, wall, high, side=wall, roof=None)
    roofing(h.part, roof[0], 0, h.long, -PHOTO_DEPTH[name], 0, high, rise, roof[1], trim or wall, wall, 0.7)
    return h


def panel_modern():
    h = shop("panel-modern", PURE, 7.0)
    s, w = h.part, h.long
    h.shopfront(3.4, 3, IRON, PURE, 0, w * 0.55, 0), h.blank(3.4, x0=w * 0.55, y=0), h.blank(3.6, y=3.4)
    s.box(w * 0.3, 3.3, 0, w + 0.4, 7.4, 2.2, PURE), s.box(w * 0.36, 3.7, 2.2, w * 0.62, 7.0, 2.26, paint("#a64b2e"), "b")
    s.quad([(w * 0.66, 4.0, 2.22), (w * 0.95, 4.0, 2.22), (w * 0.95, 6.5, 2.22), (w * 0.66, 6.5, 2.22)], "glass"), s.box(w * 0.8, 4.0, 2.22, w * 0.81, 6.5, 2.27, IRON)
    for x in (w * 0.34, w):
        s.box(x - 0.12, 0, 1.8, x + 0.12, 3.3, 2.05, IRON, "d")
    front_fence(h, F("iron", SMOKE, LEAF, 1.5, "bars", IRON)), garden(h, w * 0.45, w, 2.8, 4.2, 3)


def terrace_mansion():
    """J51: white, stepped back floor by floor like a temple, a low roof on top."""
    h = house("terrace-mansion", PURE, 4.0, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["terrace-mansion"]
    h.windows(4.0, 7, 1.5, 2.3, 0.6, PURE, PURE, 1, (0.75,), y=0)
    s.quad([(0, 4, 0), (w, 4, 0), (w, 4, -d), (0, 4, -d)], FOG)
    for k in (1, 3):
        side_of(h, k).windows(4.0, 4, 1.3, 1.9, 0.9, PURE, PURE, 1, (0.72,), y=0)
    for k in range(8):
        x = w * k / 7
        s.spin([(0.28, 0), (0.28, 0.4), (0.2, 0.5), (0.18, 3.5), (0.3, 3.75)], PURE, min(w - 0.2, max(0.2, x)), 1.6, 10)
    s.box(-0.3, 3.75, 0, w + 0.3, 4.15, 2.1, PURE)

    def rail(x0, x1, y, z):
        s.box(x0, y + 0.75, z - 0.1, x1, y + 0.9, z + 0.1, PURE)
        for k in range(int((x1 - x0) / 0.35)):
            s.spin([(0.06, y), (0.1, y + 0.3), (0.05, y + 0.75)], PURE, x0 + 0.17 + k * 0.35, z, 5)
    rail(0, w, 4.15, 1.9)
    s.box(2.5, 4, -d + 1, w - 2.5, 7.6, -2.2, PURE, "d"), s.box(2.2, 7.4, -d + 0.8, w - 2.2, 7.8, -1.6, PURE), rail(2.4, w - 2.4, 7.8, -1.8)
    for k in range(5):
        x = 4.6 + k * (w - 9.2) / 4
        arched(s, x, 4.5, 0.75, 2.5, -2.2, "glass", PURE)
    s.box(6, 7.8, -d + 3, w - 6, 10.6, -5, PURE, "d"), s.hip(6, -d + 3, w - 6, -5, 10.6, 2.2, GREYTILE, 1.0)
    for k in range(3):
        arched(s, w / 2 - 2.6 + k * 2.6, 8.1, 0.65, 2.0, -5, "glass", PURE)
    for x in (1, w * 0.3, w * 0.7, w - 1):
        h.plant("bush", x, 4.1, 1.2, 0.9)
    front_fence(h, F("hedge", PURE, None, 1.6, "bars", IRON)), garden(h, 1, w * 0.8, 3.5, 7.5, 8)


def pyramid_house():
    """J97: a very steep dark roof with one slope of glass, white low walls."""
    h = house("pyramid-house", CREAM, 3.2, side=CREAM, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["pyramid-house"]
    h.windows(3.2, 4, 2.0, 1.5, 0.9, CREAM, WOOD, 2, (0.7,), y=0)
    two_pitch(s, 0, w, -d, 0, 3.2, 8.2, DARKTILE, 1.3, 2.4, 0.16)
    # The glazed slope that faces the street.
    k, m = min(w, d) / 2, w / 2
    lift = lambda t: 3.2 + 8.2 * (0.16 + 0.84 * (t - 2.4) / (k * 0.98 - 2.4)) + 0.08
    q = [(4.2, lift(3), -3 + 0.06), (w - 4.2, lift(3), -3 + 0.06), (m + 0.5, lift(k * 0.9), -k * 0.9 + 0.06), (m - 0.5, lift(k * 0.9), -k * 0.9 + 0.06)]
    s.quad(q, "glass-blue")
    ribbon3 = lambda a, b: s.quad([a, (a[0] + 0.12, a[1], a[2]), (b[0] + 0.12, b[1], b[2]), b], PURE)
    for t in (0, 0.5, 1):
        ribbon3((q[0][0] + (q[1][0] - q[0][0]) * t - 0.06, q[0][1] + 0.04, q[0][2]), (q[3][0] + (q[2][0] - q[3][0]) * t - 0.06, q[3][1] + 0.04, q[3][2]))
    front_fence(h, F("hedge", STONE, None, 1.4, "wood", IRON)), garden(h, w * 0.3, w, 2, 4, 4)


def thatched_house():
    h = house("thatched-house", PURE, 3.0, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["thatched-house"]
    THATCH = tiles("#5a4632")
    h.open(3.0, 3, WOOD, 0, w * 0.6, 0), h.windows(3.0, 2, 1.4, 1.5, 0.9, PURE, WOOD, 1, (0.7,), x0=w * 0.6, y=0)
    two_pitch(s, 0, w * 0.62, -d, 0, 3.0, 5.8, THATCH, 1.3, 1.8, 0.2), s.hip(w * 0.6, -d, w, -0.5, 3.0, 2.6, DARKTILE, 0.8)
    front_fence(h, F("iron", CREAM, IRON, 1.5, "bars", IRON)), garden(h, 1, w * 0.55, 2.4, 5, 6)


def tower_villa():
    """J195, J199, J200: white, two floors, eaves that sweep up, a little red tower beside it."""
    h = house("tower-villa", PURE, 6.8, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["tower-villa"]
    h.windows(3.4, 5, 1.6, 2.2, 0.4, PURE, WOOD, 1, (0.75,), y=0), h.windows(3.4, 5, 1.6, 1.8, 0.8, PURE, WOOD, 1, (0.75,), y=3.4)
    for k in (1, 3):
        side_of(h, k).windows(3.4, 3, 1.3, 1.6, 0.9, PURE, WOOD, 1, (0.72,), y=0)
    s.box(-0.8, 3.2, 0, w + 0.4, 3.5, 2.2, PURE, "b"), s.box(-0.8, 3.5, 2.05, w + 0.4, 4.4, 2.2, PURE)
    for k in range(5):
        s.box(0.4 + k * (w - 1.2) / 4, 0, 1.7, 0.75 + k * (w - 1.2) / 4, 3.2, 2.05, PURE, "d")
    # The upswept roof: corners higher than the middle of each side.
    ROOF, k, y = PALETILE, min(w, d) / 2, 6.8
    out = 1.5
    c = [(-out, 0 + out), (w + out, out), (w + out, -d - out), (-out, -d - out)]
    e = [(k * 0.9, -k * 0.9), (w - k * 0.9, -k * 0.9), (w - k * 0.9, -d + k * 0.9), (k * 0.9, -d + k * 0.9)]
    for i in range(4):
        j = (i + 1) % 4
        n = 8
        for t in range(n):
            a, b = t / n, (t + 1) / n
            pt = lambda t: (c[i][0] + (c[j][0] - c[i][0]) * t, y + 0.75 * (2 * t - 1) ** 4, c[i][1] + (c[j][1] - c[i][1]) * t)
            up = lambda t: (e[i][0] + (e[j][0] - e[i][0]) * t, y + 3.0, e[i][1] + (e[j][1] - e[i][1]) * t)
            p, q = pt(a), pt(b)
            s.quad([p, q, up(b), up(a)], ROOF), s.quad([(p[0], p[1] - 0.25, p[2]), (q[0], q[1] - 0.25, q[2]), q, p], PURE)
    s.quad([(x, y - 0.02, z) for x, z in c][::-1], PURE)
    s.quad([(x, y + 3.0, z) for x, z in e], ROOF)
    x = w - 2.6
    s.box(x, 0, 0.4, x + 3.2, 8.4, 3.6, PURE, "d"), s.box(x + 0.4, 6.6, 3.6, x + 2.8, 7.9, 3.65, "glass")
    s.spin([(2.9, 8.4), (1.7, 9.4), (0.0, 12.4)], REDTILE, x + 1.6, 2.0, 4, math.pi / 4)
    front_fence(h, F("slots", PURE, PURE, 1.2, "bars", IRON)), garden(h, 1, w * 0.55, 3, 5, 7)


def portal_modern():
    """J102: a white portal, a black gate as wide as two cars, a thin black roof over it."""
    h = shop("portal-modern", PURE, 7.2, ("kick", DARKTILE), 5.0)
    s, w = h.part, h.long
    h.windows(3.6, 4, 2.0, 2.2, 0.5, PURE, IRON, 1, (0.75,), y=0), h.windows(3.6, 3, 3.0, 2.0, 0.7, PURE, IRON, 2, (), y=3.6)
    z = PHOTO["portal-modern"]["fence"]
    a, b = w * 0.25, w * 0.75
    for x in (a - 1.2, b):
        s.box(x, 0, z - 1.2, x + 1.2, 2.9, z + 0.3, PURE, "d")
    s.box(a - 2.4, 3.1, z - 2.2, b + 2.4, 3.25, z + 1.4, IRON), s.box(a - 1.6, 2.9, z - 0.8, a - 1.4, 3.1, z - 0.6, IRON)
    front_fence(h, F("rail", IRON, IRON, 1.5, "panel", CHARCOAL)), garden(h, 0, w * 0.2, 2, 4, 3), garden(h, w * 0.8, w, 2, 4, 5)


def concrete_fold():
    """J111, J119: a raw concrete roof that leans over a dark glass front."""
    h = house("concrete-fold", FOG, 9.0, side=FOG, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["concrete-fold"]
    RAW = paint("#a9a7a1")
    h.shopfront(3.6, 4, IRON, RAW, y=0), h.curtain(5.4, 8, 3, "glass", IRON, y=3.6)
    for k in (1, 3):
        side_of(h, k).windows(3.0, 3, 2.6, 1.6, 0.8, FOG, IRON, 2, (), y=5.2)
    # Two leaning slabs meet high up over the front.
    low, hi = (-1.5, 3.4, 3.2), (w * 0.62, 13.0, 1.6)
    for x0, y0, x1, y1 in ((-2.0, 2.8, w * 0.55, 13.2), (w * 0.55, 13.2, w + 1.6, 7.0)):
        nx, ny = -(y1 - y0), x1 - x0
        k = 0.45 / math.hypot(nx, ny)
        nx, ny = nx * k, ny * k
        s.quad([(x0, y0, 2.8), (x1, y1, 2.8), (x1 + nx, y1 + ny, 2.8), (x0 + nx, y0 + ny, 2.8)], RAW)
        s.quad([(x0 + nx, y0 + ny, 2.8), (x1 + nx, y1 + ny, 2.8), (x1 + nx, y1 + ny, -d), (x0 + nx, y0 + ny, -d)], RAW)
        s.quad([(x0, y0, -d), (x1, y1, -d), (x1, y1, 2.8), (x0, y0, 2.8)], paint("#8f8d88"))
        s.quad([(x1, y1, -d), (x0, y0, -d), (x0 + nx, y0 + ny, -d), (x1 + nx, y1 + ny, -d)], RAW)
    s.quad([(w * 0.33, 9, 0), (w * 0.93, 9, 0), (w * 0.55, 12.9, 0)], "glass"), s.quad([(w * 0.93, 9, -d), (w * 0.33, 9, -d), (w * 0.55, 12.9, -d)], FOG)
    s.quad([(0, 9.0, 0), (w * 0.33, 9.0, 0), (w * 0.33, 9.0, -d), (0, 9.0, -d)], RAW)
    front_fence(h, F("rail", paint("#5a5753"), IRON, 1.7, "bars", IRON)), garden(h, w * 0.35, w, 2.5, 5, 9)


def little_tower_house():
    h = villa("little-tower-house", PURE, ("kick", CLAY), wing=(0.5, 0.95, 2.0, "gable", 1), frame=WOOD, rise=4.0, fence_=F("rail", SMOKE, IRON, 1.7, "bars", IRON))
    s = h.part
    s.box(1.0, 0, -7, 6.0, 7.2, -3, PURE, "d"), s.box(0.8, 7.2, -7.2, 6.2, 7.5, -2.8, PURE)
    for x in (1.7, 3.8):
        s.box(x, 5.2, -3, x + 1.4, 6.6, -2.94, IRON), s.quad([(x + 0.1, 5.3, -2.92), (x + 1.3, 5.3, -2.92), (x + 1.3, 6.5, -2.92), (x + 0.1, 6.5, -2.92)], "glass")
    for x in (2.2, 4.8):
        for z in (-6.2, -3.8):
            s.box(x - 0.08, 7.5, z - 0.08, x + 0.08, 9.3, z + 0.08, WOOD)
    s.hip(2.2, -6.2, 4.8, -3.8, 9.3, 1.5, tiles("#a8823f"), 0.7)


def steep_gable():
    """J193, J197: one enormous white gable down to the ground floor, black lines, white pickets."""
    h = house("steep-gable", PURE, 3.1, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["steep-gable"]
    a, b = 0.4, w * 0.74
    h.windows(3.1, 3, 1.7, 1.6, 0.8, PURE, IRON, 2, (0.7,), x0=a, x1=b, y=0), h.shutters(3.1, 1, "#6b5a4c", PURE, b, w, 0), h.blank(3.1, x0=0, x1=a, y=0)
    gable(s, a, b, -d, 0.9, 3.1, 7.2, REDTILE, PURE, 1.1), barge(s, a, b, 2.04, 3.1, 7.2, PURE, 1.1, 0.55), barge(s, a + 0.5, b - 0.5, 0.98, 3.1, 6.6, IRON, 0, 0.12)
    m = (a + b) / 2
    s.box(m - 2.4, 4.3, 0.9, m + 2.4, 5.6, 0.95, IRON, "b")
    for k in range(6):
        s.quad([(m - 2.3 + k * 0.78, 4.4, 0.97), (m - 1.6 + k * 0.78, 4.4, 0.97), (m - 1.6 + k * 0.78, 5.5, 0.97), (m - 2.3 + k * 0.78, 5.5, 0.97)], "glass")
    s.box(m - 0.9, 6.7, 0.9, m + 0.9, 7.7, 0.95, IRON, "b")
    s.quad([(a, 2.7, 3.2), (m, 2.7, 3.2), (m, 3.9, 0.9), (a, 3.9, 0.9)], REDTILE), s.quad([(a, 2.65, 3.2), (a, 3.85, 0.9), (m, 3.85, 0.9), (m, 2.65, 3.2)], PURE)
    for x in (a + 0.2, m - 0.4):
        s.box(x, 0, 2.7, x + 0.2, 2.8, 2.9, IRON, "d")
    gable(s, b - 0.5, w, -d, 0, 3.1, 1.6, REDTILE, PURE, 0.6, "x")
    front_fence(h, F("wave", PURE, PURE, 1.6, "panel", PURE)), garden(h, w * 0.35, w, 2, 4, 5)


def joglo_two():
    """J404, J408: two cream floors, an arch, a terracotta railing, roofs in two pitches."""
    h = house("joglo-two", CREAM, 6.4, side=CREAM, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["joglo-two"]
    h.windows(3.2, 5, 1.4, 2.0, 0.5, CREAM, WOOD, 1, (0.75,), y=0), h.windows(3.2, 5, 1.4, 1.7, 0.8, CREAM, WOOD, 1, (0.75,), y=3.2)
    for k in (1, 3):
        side_of(h, k).windows(3.2, 3, 1.3, 1.6, 0.9, CREAM, WOOD, 1, (0.72,), y=3.2)
    s.quad([(-1.2, 2.9, 2.6), (w + 1.2, 2.9, 2.6), (w + 0.2, 3.9, 0), (-0.2, 3.9, 0)], CLAY), s.quad([(-1.2, 2.85, 2.6), (-0.2, 3.85, 0), (w + 0.2, 3.85, 0), (w + 1.2, 2.85, 2.6)], PURE)
    a, b = w * 0.32, w * 0.68
    s.box(a, 0, 0, b, 6.6, 2.8, CREAM, "bdt"), arched(s, (a + b) / 2, 0.1, 2.2, 3.0, 2.8, WOOD, PURE, 0.3), s.box(a, 3.5, 2.8, b, 4.3, 3.0, TERRA)
    for k in range(int((b - a) / 0.4)):
        s.box(a + 0.1 + k * 0.4, 3.6, 3.0, a + 0.28 + k * 0.4, 4.2, 3.06, PURE, "b")
    s.quad([(a + 0.6, 4.4, 2.82), (b - 0.6, 4.4, 2.82), (b - 0.6, 6.1, 2.82), (a + 0.6, 6.1, 2.82)], "glass")
    two_pitch(s, 0, w, -d, 0, 6.4, 5.4, CLAY, 1.2, 2.2, 0.2), two_pitch(s, a, b, -4, 2.8, 6.6, 3.8, CLAY, 0.9, 1.3, 0.22)
    front_fence(h, F("hedge", CREAM, None, 1.4, "bars", COFFEE)), garden(h, 0.5, w * 0.6, 3.5, 5, 5)


def maroon_office():
    """J430: a police post at the corner of Kawi: a maroon hip with small gables, a flag."""
    h = house("maroon-office", PURE, 3.8, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["maroon-office"]
    h.windows(3.8, 7, 1.5, 1.8, 0.8, PURE, WOOD, 1, (0.72,), y=0)
    roofing(s, "kick", 0, w, -d, 0, 3.8, 5.8, MAROONTILE, PURE, PURE, 1.2)
    a, b = w * 0.36, w * 0.64
    s.box(a, 3.4, 0, b, 3.8, 4.4, PURE), gable(s, a, b, -4, 4.4, 3.8, 3.2, MAROONTILE, PURE, 0.7), barge(s, a, b, 5.14, 3.8, 3.2, PURE, 0.7, 0.35)
    for x in (a + 0.1, b - 0.5):
        s.box(x, 0, 3.8, x + 0.4, 3.4, 4.2, paint("#7a5a4a"), "d")
    sign(h, "POS KOTA", a + 0.8, b - 0.8, 3.45, 3.78, 4.52, paint("#7c5a2a"))
    x = w * 0.8
    s.box(x - 0.05, 0, 5.9, x + 0.05, 8.5, 6.0, PURE), s.box(x + 0.05, 7.8, 5.93, x + 1.5, 8.3, 5.97, RED), s.box(x + 0.05, 7.3, 5.93, x + 1.5, 7.8, 5.97, PURE)
    front_fence(h, F("arch", PURE, BUTTER, 1.1, "none", IRON)), garden(h, 1, w * 0.36, 3, 6.5, 5), garden(h, w * 0.62, w, 3, 6.5, 6)


def warungs(name, items, deep_=0.0):
    """A row of small stalls: (width, wall, sign, board, kind)."""
    h = house(name, FOG, 2.9, side=paint("#a5998a"), roof=None)
    s, d = h.part, PHOTO_DEPTH[name]
    total, x = sum(i[0] for i in items), 0.0
    for k, (wide, wall, text, board, kind) in enumerate(items):
        a, b = x, x + wide * h.long / total
        high = 2.75 + (k % 3) * 0.12
        if kind == "open":
            h.open(high, max(1, round((b - a) / 3.5)), wall, a, b, 0)
        elif kind == "shut":
            h.folding(high, max(1, round((b - a) / 3)), wall[1:], wall, a, b, 0)
        else:
            h.windows(high, max(1, round((b - a) / 2.5)), 1.4, 1.1, 1.0, wall, SKY, 2, (0.5,), x0=a, x1=b, y=0)
        tin = tiles(("#8d7f70", "#a5a49e", "#7f6a58", "#9a6a4a")[k % 4])
        s.quad([(a - 0.05, high - 0.15, 1.7), (b + 0.05, high - 0.15, 1.7), (b + 0.05, high + 0.9, -d), (a - 0.05, high + 0.9, -d)], tin)
        s.quad([(a - 0.05, high - 0.19, 1.7), (a - 0.05, high + 0.86, -d), (b + 0.05, high + 0.86, -d), (b + 0.05, high - 0.19, 1.7)], PURE)
        for q in (a + 0.1, b - 0.16):
            s.box(q, 0, 1.5, q + 0.06, high - 0.1, 1.56, WOOD, "d")
        if text:
            sign(h, text, a + 0.3, b - 0.3, high - 0.75, high - 0.16, 1.78, board, PURE if board not in (YELLOW, PURE, BUTTER) else RED)
        if kind == "open":
            s.box(a + 0.5, 0, 0.5, b - 0.6, 0.85, 1.1, wall, "d")
        x = b
    return h


def terusan_school():
    """J420, J423: the pink and white school whose upper floor shows above the stalls."""
    h = shop("terusan-school", PURE, 7.4, ("long", CLAY), 3.0)
    s, w = h.part, h.long
    h.blank(3.7, paint("#e3b29a"), y=0), h.windows(3.7, 14, 1.8, 1.6, 0.9, PURE, PURE, 2, (0.6,), y=3.7), s.box(0, 3.6, 0, w, 3.85, 0.2, TERRA, "b"), s.box(0, 6.6, 0, w, 6.8, 0.15, TERRA, "b")


def terusan_row():
    """J422: narrow old shophouses, each with its own colour and roof."""
    h = house("terusan-row", FOG, 6.2, side=FOG, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["terusan-row"]
    roofing(s, "long", 0, w, -d, 0, 6.2, 2.6, BROWNTILE, FOG, FOG, 0.8)
    looks = [("#a8302c", "#e3ddcf", "WARUNG BU LELA"), ("#9fc4d8", "#8fb7cc", ""), ("#7d7468", "#cfc6b4", "KIOS SINAR"), ("#6a5a86", "#d9d3c4", ""), ("#5d6b58", "#c9c2b0", "BENGKEL JAYA"), ("#8a5a3a", "#e0d6bf", ""), ("#5a7fa8", "#d6d2c6", "TOKO MAKMUR"), ("#8d8478", "#bdb5a5", "")]
    for k, (door, wall, text) in enumerate(looks):
        a, b = w * k / 8, w * (k + 1) / 8
        (h.folding if k % 3 else h.shutters)(3.1, 1, door, paint(wall), a, b, 0)
        if k % 2:
            h.balcony(3.1, WOOD, 0.9, paint(wall), 2, a, b, 3.1)
        else:
            h.windows(3.1, 2, 1.2, 1.3, 0.9, paint(wall), WOOD, 1, (0.6,), x0=a, x1=b, y=3.1)
        s.quad([(a, 2.65, 1.6), (b, 2.65, 1.6), (b, 3.1, 0), (a, 3.1, 0)], tiles(("#7f6a58", "#8a8a86")[k % 2])), s.quad([(a, 2.6, 1.6), (a, 3.05, 0), (b, 3.05, 0), (b, 2.6, 1.6)], WOOD)
        if text:
            sign(h, text, a + 0.5, b - 0.5, 2.1, 2.62, 1.55, paint(door))


def semeru_awning():
    """J266: beige, two floors, wide windows, a violet banner under a long flat awning."""
    h = shop("semeru-awning", paint("#cda877"), 6.8)
    s, w = h.part, h.long
    h.windows(3.4, 3, 2.8, 1.6, 0.8, paint("#c98f62"), IRON, 3, (), y=0), h.windows(3.4, 3, 2.8, 1.5, 0.9, None, PURE, 3, (), y=3.4)
    s.box(-0.3, 3.1, 0, w + 0.3, 3.3, 4.2, SMOKE), sign(h, "RUMAH KAIN LAWAS", 0.4, w - 0.4, 2.45, 3.05, 4.2, VIOLET)
    for x in (0.2, w / 2, w - 0.35):
        s.box(x, 0, 3.8, x + 0.12, 3.1, 3.92, SMOKE, "d")


def barrel_house():
    h = house("barrel-house", PURE, 3.4, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["barrel-house"]
    h.shopfront(3.4, 2, IRON, PURE, 0, w * 0.55, 0), h.blank(3.4, x0=w * 0.55, y=0)
    n, m, r = 10, w * 0.32, w * 0.32
    arc = [(m + r * math.cos(math.pi * k / n), 3.4 + r * 0.8 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    for z, way in ((0, 1), (-d, -1)):
        s.quad([(x, y, z) for x, y in arc][::way], PURE)
    for (a, b), (c, e) in zip(arc, arc[1:]):
        s.quad([(a, b, 0.6), (a, b, -d), (c, e, -d), (c, e, 0.6)][::-1], TAN), s.quad([(a, b, 0.6), (c, e, 0.6), (c * 0.94 + m * 0.06, e - 0.3, 0.6), (a * 0.94 + m * 0.06, b - 0.3, 0.6)][::-1], IRON)
    s.quad([(w * 0.55, 3.4, 0), (w, 3.4, 0), (w, 3.4, -d), (w * 0.55, 3.4, -d)], GREYTILE)
    front_fence(h, F("boards", STONE, paint("#87908c"), 1.6, "none", IRON)), garden(h, w * 0.4, w, 1, 2.2, 3)


def orange_cafe():
    """J272: a white wall to the street, an orange roof behind it, umbrellas in front."""
    h = shop("orange-cafe", PURE, 3.6, ("kick", ORANGETILE), 4.6)
    s, w = h.part, h.long
    h.windows(3.6, 3, 1.8, 1.9, 0.6, PURE, WOOD, 1, (0.75,), y=0)
    front_fence(h, F("wall", PURE, FOG, 2.0, "none", IRON))
    for x, z in ((2, 5.2), (5, 5.8)):
        s.spin([(0.04, 0), (0.04, 2.5)], SMOKE, x, z, 6), s.spin([(1.5, 2.2), (0.0, 2.8)], PURE, x, z, 8), s.spin([(0.5, 0.72), (0.5, 0.78), (0.0, 0.78)], WOOD, x, z, 8)


def cream_balcony_villa():
    """J276, J278: a big cream house, balconies like trays with plants, roofs of plum tiles."""
    STONEY = paint("#d8c29a")
    h = house("cream-balcony-villa", STONEY, 7.6, side=STONEY, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["cream-balcony-villa"]
    h.windows(3.8, 3, 2.4, 2.2, 0.5, STONEY, WOOD, 3, (0.75,), x0=0, x1=w * 0.6, y=0), h.shutters(3.8, 1, "#7a4a30", STONEY, w * 0.6, w * 0.84, 0), h.blank(3.8, x0=w * 0.84, y=0), h.windows(3.8, 5, 2.0, 1.9, 0.8, STONEY, WOOD, 2, (0.75,), y=3.8)
    for k in (1, 3):
        o = side_of(h, k)
        o.windows(3.8, 4, 1.5, 1.8, 0.8, STONEY, WOOD, 1, (0.72,), y=0), o.windows(3.8, 4, 1.5, 1.8, 0.8, STONEY, WOOD, 1, (0.72,), y=3.8)
    for a, b, out in ((0.0, 0.55, 2.4), (0.56, 1.0, 1.7)):
        a, b = a * w, b * w
        s.box(a, 3.45, 0, b, 3.75, out, STONEY, "b"), s.box(a, 3.75, out - 0.3, b, 4.6, out, STONEY)
        for x in (a + 0.2, b - 0.8):
            s.box(x, 0, out - 0.8, x + 0.6, 3.45, out - 0.2, paint("#e3d3b0"), "d")
        for k in range(int((b - a) / 0.9)):
            h.plant("tuft" if k % 2 else "bush", a + 0.5 + k * 0.9, 4.45, out - 0.35, 0.5)
    roofing(s, "kick", 0, w, -d, 0, 7.6, 6.2, PLUMTILE, paint("#ead9b4"), STONEY, 1.7), roofing(s, "hip", w * 0.6, w, -4, 1.6, 7.6, 2.6, PLUMTILE, paint("#ead9b4"), STONEY, 1.2)
    front_fence(h, F("arch", paint("#6d4a34"), paint("#d8c29a"), 1.5, "wood", paint("#6e2f1f")))


def louver_house():
    """J280: pale green shutters above a white wall, blue and white shop colours beside it."""
    h = shop("louver-house", PURE, 5.8, ("long", BROWNTILE), 2.0)
    s, w = h.part, h.long
    h.shutters(2.9, 2, "#9db9a8", PURE, y=0), h.blank(2.9, y=2.9)
    for k in range(9):
        s.box(0.4, 3.3 + k * 0.24, 0, w - 0.4, 3.45 + k * 0.24, 0.09, paint("#b9d0c0"), "b")
    s.box(0, 2.75, 0, w, 2.95, 1.2, WATERBLUE)
    front_fence(h, F("rail", FOG, SMOKE, 1.2, "none", IRON))


def red_box_cafe():
    """J283: a café in a red wooden box with a yellow sign, a blue stall leaning on it."""
    h = shop("red-box-cafe", paint("#a8382a"), 3.0)
    s, w = h.part, h.long
    h.slats(3.0, paint("#a8382a"), paint("#7c261c"), 0.3, 0.24, 0, w * 0.62, 0, 0.05)
    s.box(0.8, 1.0, 0.05, w * 0.55, 2.1, 0.1, PURE)
    for k in range(4):
        x = 0.9 + k * (w * 0.55 - 1.0) / 4
        s.quad([(x, 1.08, 0.12), (x + (w * 0.55 - 1.4) / 4, 1.08, 0.12), (x + (w * 0.55 - 1.4) / 4, 2.02, 0.12), (x, 2.02, 0.12)], "glass-shop")
    h.open(3.0, 1, WATERBLUE, w * 0.62, w, 0)
    words(h, "KOPI SORE", 0.55, w * 0.3, 3.65, -0.1, YELLOW)
    s.quad([(w * 0.6, 2.6, 1.6), (w + 0.2, 2.6, 1.6), (w + 0.2, 3.2, 0), (w * 0.6, 3.2, 0)], WATERBLUE), s.quad([(w * 0.6, 2.56, 1.6), (w * 0.6, 3.16, 0), (w + 0.2, 3.16, 0), (w + 0.2, 2.56, 1.6)], PURE)


def gable_terrace():
    """J274, J279: a long brown gable with red letters, and a terrace on legs with hanging plants."""
    h = house("gable-terrace", PURE, 3.8, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["gable-terrace"]
    # Seen from the street the terrace is on the right, at the corner side.
    a = w * 0.6
    h.shopfront(3.8, 5, IRON, PURE, 0, a, 0), roofing(s, "hip", 0, a, -d, 0, 3.8, 4.2, BROWNTILE, IRON, PURE, 1.3)
    words(h, "KEDAI MARUTAMA", 0.85, a * 0.5, 4.35, 1.35, RED)
    h.windows(3.8, 3, 2.2, 2.2, 0.6, PURE, IRON, 2, (), x0=a, y=0)
    s.box(a, 3.8, -d, w, 7.0, -4.5, paint("#8a5c34"), "d")
    s.box(a - 0.5, 3.6, -5, w + 0.8, 3.95, 4.2, PURE)
    for x in (a, (a + w) / 2, w + 0.4):
        s.box(x - 0.1, 0, 3.7, x + 0.1, 7.0 - (x - a) * 0.0, 3.9, SMOKE, "d")
    s.quad([(a - 0.8, 6.6, 4.8), (w + 1.2, 7.9, 4.8), (w + 1.2, 7.9, -5), (a - 0.8, 6.6, -5)], SMOKE), s.quad([(a - 0.8, 6.5, 4.8), (a - 0.8, 6.5, -5), (w + 1.2, 7.8, -5), (w + 1.2, 7.8, 4.8)], TAN)
    s.box(a - 0.5, 4.9, 4.1, w + 0.8, 4.98, 4.2, STEEL), s.quad([(a - 0.5, 3.95, 4.15), (w + 0.8, 3.95, 4.15), (w + 0.8, 4.9, 4.15), (a - 0.5, 4.9, 4.15)], "glass-teal")
    for k in range(16):
        s.box(a + k * (w - a) / 16, 1.6 + 0.5 * math.sin(k * 1.7), 3.95, a + 0.04 + k * (w - a) / 16, 3.6, 3.99, HEDGE)
    for k in range(9):
        h.plant("tuft", a + 0.4 + k * (w - a) / 9, 3.7, 4.3, 0.6)
    x = w + 0.2
    s.box(-0.8, 0, 7.0, 0.4, 6.0, 7.4, IRON, "d"), words(h, "MARU", 0.4, -0.2, 4.6, 7.45, RED)


def mirror_pharmacy():
    """J281: brown glass in two floors, mirrors that jut out on top, red letters."""
    h = shop("mirror-pharmacy", paint("#4b3027"), 9.6)
    s, w = h.part, h.long
    h.shopfront(3.4, 3, paint("#4b3027"), paint("#5d3a2c"), y=0), h.curtain(3.2, 6, 2, "glass", paint("#4b3027"), y=3.4), h.blank(3.0, y=6.6)
    pts = [(-0.3, 0.2), (w * 0.2, 1.8), (w * 0.8, 1.8), (w + 0.3, 0.2)]
    for (a, z0), (b, z1) in zip(pts, pts[1:]):
        n = max(2, round(math.hypot(b - a, z1 - z0) / 1.4))
        for i in range(n):
            for j in range(2):
                p, q = (a + (b - a) * i / n, z0 + (z1 - z0) * i / n), (a + (b - a) * (i + 1) / n, z0 + (z1 - z0) * (i + 1) / n)
                s.quad([(p[0], 6.6 + j * 1.5, p[1]), (q[0], 6.6 + j * 1.5, q[1]), (q[0], 8.04 + j * 1.5, q[1]), (p[0], 8.04 + j * 1.5, p[1])], "glass-teal")
        s.quad([(a, 9.55, z0), (b, 9.55, z1), (b, 9.8, z1), (a, 9.8, z0)], PURE)
    s.quad([(x, 6.6, z) for x, z in pts][::-1], IRON), s.quad([(x, 9.8, z) for x, z in pts], FOG)
    words(h, "APOTIK SEHAT", 0.8, w / 2, 3.5, 0.2, RED), s.box(-0.2, 3.1, 0, w + 0.2, 3.3, 2.0, paint("#5d3a2c"))


def soto_stall():
    """J282: blue and grey corrugated iron with a yellow board all along the top."""
    h = shop("soto-stall", WATERBLUE, 3.6)
    s, w = h.part, h.long
    h.open(3.0, 2, WATERBLUE, y=0), h.ribbed(1.3, "#b9bdbf", y=3.0)
    sign(h, "SOTO AYAM PAK SLAMET", 0.3, w - 0.3, 3.2, 4.15, 0.2, YELLOW, RED), s.box(0, 2.7, 0, w, 3.0, 0.7, WATERBLUE)
    grille(h, 0.2, w * 0.62, 0.05, 1.1, 1.8, IRON, 0.2), s.box(0.2, 1.05, 1.76, w * 0.62, 1.12, 1.84, IRON)


def yellow_kiosk():
    h = shop("corner-kiosk", YELLOW, 2.5)
    s, w = h.part, h.long
    h.open(2.5, 1, YELLOW, y=0), s.box(-0.2, 2.45, -0.2, w + 0.2, 2.6, 1.0, paint("#2f7a4f")), s.box(0.2, 0, 0.1, w - 0.2, 0.95, 0.5, paint("#2f7a4f"), "d")


def raw_shop():
    """J288: raw concrete, never finished, a red shopfront with a red sign below."""
    RAW = paint("#8f8d86")
    h = shop("raw-shop", RAW, 7.4)
    s, w = h.part, h.long
    h.shopfront(3.4, 3, RED, RED, y=0), h.windows(4.0, 3, 2.4, 1.8, 0.9, RAW, IRON, 2, (), y=3.4)
    sign(h, "GEPREK MERAH", 0.2, w - 0.2, 3.3, 4.2, 0.5, RED), s.box(-0.4, 0, -PHOTO_DEPTH["raw-shop"], 0, 9.2, 0.5, paint("#a5a39c")), s.box(0, 7.2, 0, w, 7.6, 0.6, RAW)


def two_tone_garage():
    """J297: grey timber under a white awning, a black and white fence as long as the house."""
    h = shop("two-tone-garage", PURE, 3.6, ("gable", PALETILE), 3.6, PURE)
    s, w = h.part, h.long
    h.shutters(3.6, 2, "#8b7a68", PURE, 0, w * 0.66, 0), h.windows(3.6, 1, 2.4, 1.6, 0.9, paint("#b5623a"), PURE, 2, (), x0=w * 0.66, y=0), s.box(-0.5, 2.9, 0, w + 0.5, 3.15, 2.6, PURE)
    z = PHOTO["two-tone-garage"]["fence"]
    front_fence(h, F("wall", PURE, IRON, 0.5, "none", IRON))
    for k in range(int(w / 0.55)):
        x = 0.1 + k * 0.55
        s.box(x, 0.1, z - 0.03, x + 0.42, 0.85 + 0.3 * (k % 2), z + 0.03, PURE, "d"), s.box(x, 1.0 + 0.3 * (k % 2), z - 0.03, x + 0.42, 1.8, z + 0.03, PURE)
    s.box(-0.2, 0.05, z - 0.05, w + 0.2, 0.12, z - 0.03, IRON), s.box(-0.2, 1.75, z - 0.05, w + 0.2, 1.85, z - 0.03, IRON), s.box(-0.2, 0.9, z - 0.06, w + 0.2, 1.0, z - 0.03, IRON)


def red_canopy_resto():
    """J302: a dark gable, a red beam with letters, a big golden ball at the door."""
    h = shop("red-canopy-resto", paint("#5d4a42"), 3.8, ("kick", GREYTILE), 4.6, IRON)
    s, w = h.part, h.long
    h.shopfront(3.8, 3, IRON, paint("#5d4a42"), 0, w * 0.7, 0), h.blank(3.8, paint("#7a2a24"), x0=w * 0.7, y=0)
    s.box(-0.3, 3.0, 0.2, w * 0.78, 3.9, 4.6, paint("#a8302a")), words(h, "APEL MERAH", 0.75, w * 0.38, 4.0, 4.4, RED)
    for x in (0, w * 0.72):
        s.box(x, 0, 4.0, x + 0.35, 3.0, 4.4, paint("#a8302a"), "d")
    x, z, r = w * 0.86, 3.0, 1.15
    s.spin([(0.0, 0.1)] + [(r * math.sin(math.pi * k / 8), 0.1 + r - r * math.cos(math.pi * k / 8)) for k in range(1, 8)] + [(0.0, 0.1 + 2 * r)], COPPER, x, z, 14)


def grey_depot():
    """J303, J305: a red shop, then a grey eating house with one blue band along its roof."""
    h = shop("grey-depot", paint("#9a9c9c"), 3.8, ("long", BROWNTILE), 2.6)
    s, w = h.part, h.long
    h.shutters(3.8, 1, "#8f2a2a", paint("#8f2a2a"), 0, w * 0.28, 0), h.open(3.8, 3, paint("#9a9c9c"), w * 0.28, w, 0)
    sign(h, "KEDAI RAGIL", 0.1, w * 0.27, 3.0, 4.1, 0.6, paint("#a8302a")), s.box(w * 0.28, 3.4, 0, w, 4.0, 2.6, WATERBLUE), words(h, "DEPOT SEMERU INDAH", 0.5, w * 0.64, 3.5, 2.62, PURE)
    grille(h, w * 0.3, w * 0.98, 0.1, 1.4, 3.2, SMOKE, 0.16), s.box(w * 0.3, 1.36, 3.18, w * 0.98, 1.44, 3.26, SMOKE)


def blue_red_shops():
    """J305, J308: a blue shop, a red one, a green board above them."""
    h = shop("blue-red-shops", PURE, 4.8)
    s, w = h.part, h.long
    for k, (c, text) in enumerate((("#2f5fa8", "FOTO KILAT"), ("#d9d5ca", "ATK CEMARA"), ("#b8322c", "PULSA 24"))):
        a, b = w * k / 3, w * (k + 1) / 3
        (h.shopfront(3.0, 1, PURE, paint(c), a, b, 0) if k != 1 else h.shutters(3.0, 1, "#9a9c9b", paint(c), a, b, 0)), h.blank(1.8, paint(c), a, b, 3.0)
        sign(h, text, a + 0.3, b - 0.3, 3.3, 4.3, 0.14, paint(shade(c, 0.8)))
    s.box(-0.1, 2.85, 0, w + 0.1, 3.0, 1.8, SMOKE), sign(h, "TOKO HIJAU DAUN", 0.5, w * 0.6, 4.85, 5.8, 0.0, paint("#2f7a5a"))


def brick_resto():
    """J336, J341: a long low wall of brick under a tin eave with plants, a big timber gable."""
    BRICKWALL, BLACKWALL = paint("#a86a4c"), paint("#25282a")
    h = house("brick-resto", BRICKWALL, 3.9, side=BRICKWALL, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["brick-resto"]
    s.quad([(0, 3.85, 0), (w, 3.85, 0), (w, 3.85, -d), (0, 3.85, -d)], GREYTILE)
    a, b = w * 0.52, w * 0.72
    h.blank(3.9, y=0)
    for k in range(int(w / 1.15)):
        if not a - 0.6 < k * 1.15 < b:
            for j in range(3):
                s.box(0.05 + k * 1.15 + (j % 2) * 0.5, 2.75 + j * 0.36, 0, 0.9 + k * 1.15 + (j % 2) * 0.5, 2.79 + j * 0.36, 0.02, paint("#c98f70"), "b")
    for x0, x1 in ((0, a - 0.5), (b + 0.5, w)):
        s.box(x0, 0, 0, x1, 2.4, 0.06, BLACKWALL, "db"), s.quad([(x0, 2.35, 1.5), (x1, 2.35, 1.5), (x1, 2.7, 0), (x0, 2.7, 0)], RUST), s.quad([(x0, 2.32, 1.5), (x0, 2.66, 0), (x1, 2.66, 0), (x1, 2.32, 1.5)], WOOD)
        for k in range(int((x1 - x0) / 0.9)):
            h.plant(("bush", "croton", "tuft")[k % 3], x0 + 0.5 + k * 0.9, 0, 0.6, 0.8 + 0.3 * (k % 2))
        for k in range(int((x1 - x0) / 3)):
            disc(s, x0 + 1.5 + k * 3, 1.55, 0.09, 0.42, OLIVE, 10)
    s.box(a - 0.4, 0, 0, a + 0.2, 3.2, 3.2, WOOD, "d"), s.box(b - 0.2, 0, 0, b + 0.4, 3.2, 3.2, WOOD, "d"), gable(s, a - 0.4, b + 0.4, -1, 3.2, 3.2, 2.6, RUST, WOOD, 0.8), barge(s, a - 0.4, b + 0.4, 4.05, 3.2, 2.6, paint("#c98a4a"), 0.8, 0.35)
    s.quad([(a + 0.2, 0, 0.04), (b - 0.2, 0, 0.04), (b - 0.2, 2.7, 0.04), (a + 0.2, 2.7, 0.04)], paint("#3a5a7a")), s.box(a - 0.4, 2.7, 3.0, b + 0.4, 3.1, 3.3, paint("#c98a4a")), words(h, "AYAM KEMANGI", 0.46, (a + b) / 2, 2.76, 3.32, YELLOW)


def hexagon_hall():
    """J334: violet and silver panels round one big screen of hexagons."""
    h = shop("hexagon-hall", VIOLET, 9.4)
    s, w = h.part, h.long
    h.shutters(3.2, 4, "#4a4656", VIOLET, y=0), h.blank(6.2, y=3.2)
    for k in range(7):
        x = w * 0.62 + k * w * 0.38 / 7
        s.box(x, 3.4, 0, x + w * 0.38 / 7 - 0.12, 9.2, 0.1, FOG if k % 2 else LILAC, "b")
    x0, x1, y0, y1 = w * 0.05, w * 0.6, 4.2, 8.6
    s.box(x0, y0, 0, x1, y1, 0.3, PURE, "b"), s.box(x0 + 0.4, y0 + 0.4, 0.3, x1 - 0.4, y1 - 0.4, 0.32, CHARCOAL, "b")
    r = 0.72
    for i in range(6):
        for j in range(3):
            cx, cy = x0 + 1.2 + i * r * 1.52, y0 + 1.15 + j * r * 1.75 + (r * 0.87 if i % 2 else 0)
            if cx + r > x1 - 0.4 or cy + r * 0.8 > y1 - 0.3:
                continue
            ring = [(cx + r * 0.92 * math.cos(math.pi * k / 3), cy + r * 0.92 * math.sin(math.pi * k / 3)) for k in range(7)]
            ribbon(s, ring, 0.35, 0.09, PURE)
    words(h, "DIVA", 1.1, w * 0.8, 8.0, 0.15, PURE), s.box(-0.3, 9.3, -0.4, w + 0.3, 9.6, 0.4, VIOLET)


def beige_ruko():
    h = shop("beige-ruko", BUTTER, 10.4)
    s, w = h.part, h.long
    h.shutters(3.4, 2, "#a8977a", BUTTER, y=0)
    for k in range(2):
        h.balcony(3.5, PURE, 1.0, BUTTER, 3, y=3.4 + k * 3.5)
    for x in (0, w - 0.6):
        for k in range(14):
            s.box(x, 3.4 + k * 0.5, 0, x + 0.6, 3.65 + k * 0.5, 0.14, MAROON if k % 2 else PURE, "b")
    sign(h, "KOPERASI SEJAHTERA", 0.3, w - 0.3, 2.95, 4.0, 1.15, WATERBLUE), s.box(-0.1, 10.2, -0.2, w + 0.1, 10.7, 0.3, BUTTER)


def black_triangle():
    """J326, J328, J331: black steel and gold triangles over an open ground floor, a tall grey side."""
    h = house("black-triangle", CHARCOAL, 12.5, side=paint("#cfcdc7"), roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["black-triangle"]
    s.quad([(0, 12.4, 0), (w, 12.4, 0), (w, 12.4, -d), (0, 12.4, -d)], GREYTILE)
    h.open(3.6, 2, IRON, y=0, back="#3a3632"), h.curtain(3.0, 6, 1, "glass-teal", IRON, y=3.6)
    y0, y1, nx, ny = 6.6, 12.5, 6, 3
    tones = [paint("#c39a4a", 0.4, 0.3), "glass", paint("#8fa3a8", 0.3), "glass-teal", paint("#e0d6bd"), "glass"]
    for i in range(nx):
        for j in range(ny):
            a, b, c, e = w * i / nx, w * (i + 1) / nx, y0 + (y1 - y0) * j / ny, y0 + (y1 - y0) * (j + 1) / ny
            k = (i * 5 + j * 3) % 6
            if (i + j) % 2:
                s.quad([(a, c, 0.02), (b, c, 0.02), (b, e, 0.02)], tones[k]), s.quad([(a, c, 0.02), (b, e, 0.02), (a, e, 0.02)], tones[(k + 1) % 6]), ribbon(s, [(a, c), (b, e)], 0.05, 0.08, IRON)
            else:
                s.quad([(a, c, 0.02), (b, c, 0.02), (a, e, 0.02)], tones[k]), s.quad([(b, c, 0.02), (b, e, 0.02), (a, e, 0.02)], tones[(k + 1) % 6]), ribbon(s, [(b, c), (a, e)], 0.05, 0.08, IRON)
    for j in range(ny + 1):
        s.box(-0.1, y0 + (y1 - y0) * j / ny - 0.06, 0, w + 0.1, y0 + (y1 - y0) * j / ny + 0.06, 0.14, IRON, "b")
    for i in (0, 2, 4, 6):
        s.box(w * i / 6 - 0.07, 3.6, 0, w * i / 6 + 0.07, 12.6, 0.16, IRON, "b")
    s.box(-0.2, 3.3, 0, w + 0.2, 3.7, 2.4, IRON), words(h, "MANTRA", 1.1, w * 0.5, 4.5, 0.2, PURE)
    for z in range(5):
        s.box(-0.02, 9.5, -4 - z * 3.4, 0.0, 10.6, -2.6 - z * 3.4, IRON)


def clinic_lab():
    """J325: white panels, a blue band with a slogan, a deep dark ground floor."""
    PANEL = paint("#dfe4e4")
    h = shop("clinic-lab", PANEL, 9.0)
    s, w = h.part, h.long
    h.shopfront(3.6, 5, IRON, WATERBLUE, y=0), h.blank(5.4, y=3.6)
    s.box(0, 3.6, 0, w, 5.2, 0.5, DEEPBLUE, "b")
    for k in range(9):
        s.box(w * k / 8 - 0.02, 5.2, 0, w * k / 8 + 0.02, 9.0, 0.03, SMOKE, "b")
    s.box(0, 7.0, 0, w, 7.05, 0.03, SMOKE, "b"), words(h, "melayani sepenuh hati", 0.75, w * 0.42, 4.1, 0.55, PURE), words(h, "Laboratorium Klinik SETIA", 1.0, w * 0.45, 6.5, 0.08, GREEN)
    s.box(-0.1, 8.9, -0.3, w + 0.1, 9.3, 0.2, WATERBLUE), s.box(-5.0, 0, 2.6, -2.4, 2.8, 5.2, BUTTER, "d"), s.box(-5.3, 2.8, 2.3, -2.1, 3.1, 5.5, BUTTER), s.quad([(-4.6, 1.0, 5.22), (-2.8, 1.0, 5.22), (-2.8, 2.2, 5.22), (-4.6, 2.2, 5.22)], "glass")


def awning_diner():
    """J352, J355: white and low with striped awnings, a steep white gable at one end, plants in pots."""
    h = house("awning-diner", PURE, 4.4, side=PURE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["awning-diner"]
    s.quad([(0, 4.35, 0), (w, 4.35, 0), (w, 4.35, -d), (0, 4.35, -d)], GREYTILE)
    a = w * 0.3
    h.windows(4.4, 4, 2.4, 2.0, 0.8, PURE, IRON, 3, (0.7,), x0=a, y=0), h.shopfront(3.2, 1, IRON, PURE, 0, a, 0), h.blank(1.2, x0=0, x1=a, y=3.2)
    s.box(-0.15, 4.2, -d, w + 0.15, 4.75, 0.15, PURE), gable(s, 0, a, -d * 0.6, 0.6, 4.4, 5.4, GREYTILE, PURE, 0.4), barge(s, 0, a, 1.04, 4.4, 5.4, PURE, 0.4, 0.5), disc(s, a / 2, 6.2, 0.68, 0.7, RED)
    def awning(x0, x1, y):
        n = max(3, int((x1 - x0) / 0.35))
        for k in range(n):
            p, q = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
            c = PURE if k % 2 else CHARCOAL
            s.quad([(p, y - 0.7, 1.4), (q, y - 0.7, 1.4), (q, y, 0.02), (p, y, 0.02)], c), s.quad([(p, y - 0.95, 1.4), (q, y - 0.95, 1.4), (q, y - 0.7, 1.4), (p, y - 0.7, 1.4)], c)
            s.quad([(p, y - 0.72, 1.38), (p, y - 0.02, 0.02), (q, y - 0.02, 0.02), (q, y - 0.72, 1.38)], c)
    awning(0.3, a - 0.3, 3.4)
    step = (w - a) / 4
    for k in range(4):
        awning(a + k * step + 0.3, a + (k + 1) * step - 0.3, 3.5), s.box(a + k * step + 0.6, 0, 0.2, a + (k + 1) * step - 0.6, 0.5, 0.65, CHARCOAL, "d")
        for j in range(3):
            h.plant("shrub", a + k * step + 1.2 + j * 1.2, 0.45, 0.42, 0.55)
    for k in range(6):
        x = 2 + k * (w - 4) / 5
        s.spin([(0.3, 0), (0.4, 0.55), (0.0, 0.5)], CHARCOAL, x, 7.6, 8), h.plant("tuft", x, 0.5, 7.6, 0.7), s.box(x + 1.4, 0, 7.55, x + 1.46, 0.95, 7.61, IRON)


def blue_bank_tower():
    """J367: white, four floors, blue lines and a blue glass centre, cars in front."""
    h = shop("blue-bank-tower", PURE, 15.2)
    s, w = h.part, h.long
    h.shopfront(4.0, 3, WATERBLUE, PURE, y=0)
    for k in range(3):
        y = 4.0 + k * 3.7
        h.windows(3.7, 2, 1.8, 1.9, 0.9, PURE, WATERBLUE, 1, (), x0=0, x1=w * 0.32, y=y), h.curtain(3.7, 4, 2, "glass-blue", WATERBLUE, w * 0.32, w * 0.68, y), h.windows(3.7, 2, 1.8, 1.9, 0.9, PURE, WATERBLUE, 1, (), x0=w * 0.68, x1=w, y=y), s.box(-0.1, y - 0.15, 0, w + 0.1, y + 0.1, 0.3, SKY, "b")
    s.box(w * 0.28, 15.0, -3, w * 0.72, 16.6, 0.5, PURE), words(h, "BANK MANDALA", 1.0, w / 2, 15.3, 0.55, DEEPBLUE), s.box(w * 0.25, 3.6, 0, w * 0.75, 3.95, 3.2, WATERBLUE)
    for x in (w * 0.28, w * 0.7):
        s.box(x, 0, 2.7, x + 0.3, 3.6, 3.0, PURE, "d")
    x = w + 1.5
    s.box(x, 0, 6, x + 1.3, 6.2, 6.5, FOG, "d"), s.box(x + 0.1, 4.2, 6.5, x + 1.2, 5.8, 6.55, RED)


def covered_hall():
    """J366: a white hall behind parking under a bowed blue roof on steel."""
    h = shop("covered-hall", PURE, 5.4, ("long", PALETILE), 3.4)
    s, w = h.part, h.long
    h.windows(5.4, 6, 2.6, 2.8, 0.8, PURE, SMOKE, 3, (0.5,), y=0)
    n, blue = 10, paint("#27406e")
    line_ = [(k * 9 / n, 3.6 + 1.5 * math.sin(math.pi * (0.12 + 0.76 * k / n))) for k in range(n + 1)]
    for (z0, y0), (z1, y1) in zip(line_, line_[1:]):
        s.quad([(0.5, y0, z0), (0.5, y1, z1), (w - 0.5, y1, z1), (w - 0.5, y0, z0)], blue), s.quad([(0.5, y0 - 0.04, z0), (w - 0.5, y0 - 0.04, z0), (w - 0.5, y1 - 0.04, z1), (0.5, y1 - 0.04, z1)], blue)
        for k in range(6):
            x = 0.6 + k * (w - 1.3) / 5
            s.quad([(x + 0.1, y0 - 0.2, z0), (x + 0.1, y1 - 0.2, z1), (x + 0.1, y1, z1), (x + 0.1, y0, z0)], IRON), s.quad([(x, y0, z0), (x, y1, z1), (x, y1 - 0.2, z1), (x, y0 - 0.2, z0)], IRON)
    for k in range(6):
        x = 0.6 + k * (w - 1.3) / 5
        s.spin([(0.08, 0), (0.08, line_[-2][1])], IRON, x, 8.2, 6)


def purple_ruko():
    """J369: three violet shophouses."""
    h = shop("purple-ruko", paint("#6b4a78"), 7.4)
    s, w = h.part, h.long
    h.shutters(3.4, 3, "#4d4a55", paint("#6b4a78"), y=0)
    h.windows(4.0, 6, 1.5, 1.9, 0.9, paint("#7d5a8c"), PURE, 1, (0.7,), y=3.4)
    for k in range(4):
        s.box(max(0, w * k / 3 - 0.2), 0, 0, min(w, w * k / 3 + 0.2), 8.2, 0.35, paint("#4f3560"), "b")
    s.box(-0.1, 7.2, -0.3, w + 0.1, 7.7, 0.5, paint("#4f3560")), sign(h, "OPTIK CAHAYA", 0.6, w * 0.31, 3.0, 3.8, 0.7, PURE, DEEPBLUE), sign(h, "RUMAH AKSARA", w * 0.36, w * 0.64, 3.0, 3.8, 0.7, DEEPBLUE)


def arch_lattice_old():
    """J377: an old white block of four floors behind trees, pointed windows with lattice."""
    AGED = paint("#c9c4b4")
    h = shop("arch-lattice-old", AGED, 13.2)
    s, w = h.part, h.long
    h.shutters(3.4, 5, "#6d6a62", AGED, y=0), h.blank(9.8, y=3.4)
    for f in range(3):
        y = 3.7 + f * 3.2
        s.box(-0.1, y - 0.3, 0, w + 0.1, y - 0.08, 0.35, AGED, "b")
        for k in range(12):
            x = (k + 0.5) * w / 12
            arched(s, x, y + 0.15, 0.55, 2.4, 0, IRON, PURE, 0.12)
            for j in range(3):
                s.box(x - 0.55, y + 0.5 + j * 0.55, 0.08, x + 0.55, y + 0.56 + j * 0.55, 0.12, AGED, "b")
    s.box(-0.2, 13.0, -0.4, w + 0.2, 13.5, 0.5, AGED)


def bakso_red():
    """J373: a red shop with white letters, a jar on the roof and a flag."""
    h = shop("bakso-red", paint("#b8262a"), 3.6)
    s, w = h.part, h.long
    h.shutters(3.0, 2, "#d9d4c6", paint("#b8262a"), y=0), h.blank(2.6, paint("#b8262a"), 0, w, 3.0)
    s.box(-0.2, 2.8, 0, w + 0.2, 3.0, 1.6, paint("#8f1d20")), words(h, "BAKSO CAK TARNO", 0.62, w / 2, 4.6, 0.05, PURE), words(h, "BAKSO TARNO", 0.4, w / 2, 3.2, 0.05, PURE)
    s.spin([(0.5, 5.6), (0.55, 6.4), (0.35, 6.6), (0.4, 6.9), (0.0, 6.95)], RED, 1.0, -0.8, 10), s.quad([(0, 3.0, -0.2), (0, 5.6, -0.2), (w, 5.6, -0.2), (w, 3.0, -0.2)], paint("#8f1d20")), s.box(-0.0, 5.55, -0.2, w, 5.65, 0.02, paint("#8f1d20"))


def blue_warung():
    """J381, J382: sea-blue walls, red menu boards, old grey tiles."""
    h = shop("blue-warung", paint("#4f9cc0"), 2.9, ("hip", GREYTILE), 2.0, PURE)
    s, w = h.part, h.long
    h.open(2.9, 1, paint("#4f9cc0"), 0, w * 0.45, 0), h.blank(2.9, x0=w * 0.45, y=0), sign(h, "RAWON  SATE  GULE", w * 0.48, w - 0.1, 1.5, 2.4, 0.08, paint("#b8322c")), s.box(-0.2, 2.65, 0, w + 0.2, 2.8, 1.2, PURE)


def corrugated_hall():
    """J374, J379: maroon ribs to the street and a dark green side, vines on a frame beside the river."""
    h = shop("corrugated-hall", paint("#4a2a2c"), 9.0)
    s, w = h.part, h.long
    h.shopfront(3.0, 2, IRON, paint("#4a2a2c"), y=0), h.ribbed(6.0, "#5d3336", 0.45, y=3.0)
    sign(h, "BOLU KAMPUNG", w * 0.3, w * 0.62, 3.4, 7.2, 0.35, paint("#b8262a"), PURE, 0.32), disc(s, w * 0.46, 8.0, 0.37, 0.7, PURE), disc(s, w * 0.46, 8.0, 0.39, 0.5, paint("#c4672f"))
    for k in (1, 3):
        o = side_of(h, k)
        o.ribbed(9.0, "#2f4a38", 0.6, y=0)
        for j in range(2):
            o.part.box(o.long * (0.3 + j * 0.35), 4.6, 0.09, o.long * (0.3 + j * 0.35) + 1.6, 6.2, 0.14, PURE), o.part.quad([(o.long * (0.3 + j * 0.35) + 0.12, 4.72, 0.15), (o.long * (0.3 + j * 0.35) + 1.48, 4.72, 0.15), (o.long * (0.3 + j * 0.35) + 1.48, 6.08, 0.15), (o.long * (0.3 + j * 0.35) + 0.12, 6.08, 0.15)], "glass")


def tooth_clinic():
    """K108, K111: a white house behind a hedge, a black pillar with a white tooth."""
    h = villa("tooth-clinic", PURE, ("long", BROWNTILE), wing=(0.1, 0.5, 1.6, "gable", 1), frame=IRON, trim=PURE, fence_=F("iron", LEAF, paint("#2f5a44"), 1.3, "none", IRON))
    s, x, z = h.part, 1.0, 7.0
    s.box(x, 0, z, x + 1.5, 3.6, z + 0.4, IRON, "d")
    ribbon(s, [(x + 0.75 + 0.42 * a, 2.3 + 0.62 * b) for a, b in ((0, 0.75), (-0.6, 1), (-1, 0.6), (-0.85, 0), (-0.55, -1), (-0.2, -0.3), (0.2, -0.3), (0.55, -1), (0.85, 0), (1, 0.6), (0.6, 1), (0, 0.75))], z + 0.42, 0.09, PURE)
    words(h, "KLINIK GIGI", 0.2, x + 0.75, 1.2, z + 0.42, PURE)


def carved_gate_house():
    """K113, K114: two cream floors, eaves like wings, a brown gate full of curls."""
    h = villa("carved-gate-house", CREAM, ("hip", BROWNTILE), floors=2, balcony=(0.05, 0.6, "solid"), tall=3.4, frame=COFFEE, fence_=F("wall", CREAM, FOG, 2.0, "scroll", paint("#6e3b2c")))
    s, w, z = h.part, h.long, PHOTO["carved-gate-house"]["fence"]
    a, b = w * 0.1, w * 0.55
    n = 10
    for k in range(n):
        p, q = a - 0.4 + (b - a + 0.8) * k / n, a - 0.4 + (b - a + 0.8) * (k + 1) / n
        y = lambda x: 2.5 + 0.55 * math.sin(math.pi * (x - a + 0.4) / (b - a + 0.8))
        s.quad([(p, y(p), z + 0.4), (q, y(q), z + 0.4), (q, y(q) + 0.35, z + 0.4), (p, y(p) + 0.35, z + 0.4)], PURE), s.quad([(p, y(p) + 0.35, z + 0.4), (q, y(q) + 0.35, z + 0.4), (q, y(q) + 0.35, z - 0.4), (p, y(p) + 0.35, z - 0.4)], PURE)
        s.quad([(q, y(q), z - 0.4), (p, y(p), z - 0.4), (p, y(p) + 0.35, z - 0.4), (q, y(q) + 0.35, z - 0.4)], PURE), s.quad([(p, y(p), z - 0.4), (q, y(q), z - 0.4), (q, y(q), z + 0.4), (p, y(p), z + 0.4)], PURE)


def blue_red_shop():
    """K122: sky blue with a red band, three floors, an open drive."""
    h = shop("blue-red-shop", SKY, 10.0)
    s, w = h.part, h.long
    h.shopfront(3.2, 2, WATERBLUE, SKY, y=0), h.windows(3.4, 3, 1.8, 1.7, 0.8, SKY, PURE, 1, (0.6,), y=3.2), h.curtain(3.4, 4, 2, "glass-blue", PURE, y=6.6)
    sign(h, "LAPTOP PINTAR", -0.1, w + 0.1, 3.0, 3.9, 0.5, paint("#c8403c")), s.box(-0.3, 9.9, -0.3, w + 0.3, 10.2, 1.4, PURE)
    s.box(-0.8, 0, 6.2, -0.2, 2.2, 6.8, SKY, "d"), s.box(w + 0.2, 0, 6.2, w + 0.8, 2.2, 6.8, SKY, "d")


def white_gable_bungalow():
    """K125: a low white gable with a porch for the car and the number 58 at the gate."""
    h = villa("white-gable-bungalow", PURE, ("long", GREYTILE), wing=(0.25, 0.95, 1.6, "gable", 1), frame=SMOKE, fence_=F("iron", SMOKE, SMOKE, 1.0, "bars", SMOKE))
    s, w = h.part, h.long
    s.box(-0.5, 2.6, 0, w * 0.25, 2.85, 3.4, PURE), s.box(-0.4, 0, 3.0, -0.1, 2.6, 3.3, PURE, "d"), words(h, "58", 0.4, w * 0.2 - 0.5, 0.5, PHOTO["white-gable-bungalow"]["fence"] + 0.27, PURE)


def green_tall_house():
    """K146, K149: three floors in white and bright green, an iron stair, a small green gable."""
    BRIGHT = paint("#5fae4a")
    h = shop("green-tall-house", paint("#e3ede0"), 9.6, ("flat", GREYTILE), 0, BRIGHT)
    s, w = h.part, h.long
    h.open(3.2, 1, BRIGHT, w * 0.5, w, 0), h.windows(3.2, 1, 1.6, 1.4, 0.9, paint("#e3ede0"), BRIGHT, 2, (0.5,), x0=0, x1=w * 0.5, y=0)
    for k in range(2):
        h.balcony(3.2, BRIGHT, 1.0, paint("#e3ede0"), 3, y=3.2 + k * 3.2)
    for k in range(9):
        s.box(w - 0.2, 3.2 + k * 0.36, 1.1 + k * 0.28, w + 0.7, 3.24 + k * 0.36, 1.4 + k * 0.28, IRON)
    gable(s, 0, w * 0.5, 0, 2.6, 2.9, 1.6, REDTILE, PURE, 0.3), barge(s, 0, w * 0.5, 2.94, 2.9, 1.6, BRIGHT, 0.3, 0.25)
    for x in (0.1, w * 0.5 - 0.3):
        s.box(x, 0, 2.3, x + 0.2, 2.9, 2.5, BRIGHT, "d")
    front_fence(h, F("iron", BRIGHT, IRON, 1.2, "none", IRON))


def pink_letter_cafe():
    """K150: white and low, a gable with pink letters, warm wood round the doors."""
    h = shop("pink-letter-cafe", PURE, 3.8)
    s, w = h.part, h.long
    a = w * 0.52
    h.shopfront(3.8, 2, paint("#a86a3c"), PURE, 0, a, 0), h.windows(3.8, 3, 1.6, 2.0, 0.7, PURE, paint("#a86a3c"), 1, (0.75,), x0=a, y=0)
    gable(s, 0, a, -6, 0.8, 3.8, 2.4, GREYTILE, PURE, 0.5), barge(s, 0, a, 1.34, 3.8, 2.4, PURE, 0.5, 0.3), words(h, "SEKAR", 0.95, a * 0.55, 4.15, 0.88, paint("#c2407a")), disc(s, a * 0.18, 4.4, 0.86, 0.35, paint("#c2407a"), 8)
    s.box(a, 3.0, 0, w + 0.2, 3.25, 2.0, PURE), s.box(0, 0, 0.8, a, 0.18, 2.4, STONE, "d")


def white_workshop():
    """K141, K145: a plain white front with one huge grey folding door."""
    h = shop("white-workshop", PURE, 4.4)
    h.shutters(4.4, 1, "#a9aba8", PURE, y=0, head=1.2), h.part.box(-0.2, 4.3, -0.3, h.long + 0.2, 4.6, 0.9, FOG)


def beige_gate_house():
    h = villa("beige-gate-house", CREAM, ("hip", BROWNTILE), garage=(0.15, 0.85, SMOKE), rise=2.4, fence_=F("wall", CREAM, FOG, 1.8, "bars", TAN))
    h.part.box(-0.4, 2.75, 0, h.long + 0.4, 3.0, 5.6, CREAM)


def timber_pavilion():
    """K161, K163: a dark timber hall under tiles, open at the front, bamboo along the pavement."""
    h = house("timber-pavilion", WOOD, 3.2, side=COFFEE, roof=None)
    s, w, d = h.part, h.long, PHOTO_DEPTH["timber-pavilion"]
    h.open(3.2, 3, WOOD, 0, w * 0.68, 0, "#4a3a2c"), h.windows(3.2, 1, 1.6, 1.4, 0.9, PURE, WOOD, 2, (0.5,), x0=w * 0.68, y=0)
    two_pitch(s, 0, w * 0.7, -d, 0, 3.2, 3.6, BROWNTILE, 1.4, 1.8, 0.25), gable(s, w * 0.66, w, -d, 2.0, 3.0, 2.2, BROWNTILE, WOOD, 0.8), barge(s, w * 0.66, w, 2.84, 3.0, 2.2, WOOD, 0.8, 0.3)
    for x in (w * 0.69, w * 0.97):
        s.box(x - 0.12, 0, 1.6, x + 0.12, 3.0, 1.84, WOOD, "d")
    for k in range(int(w * 0.6 / 0.32)):
        s.spin([(0.045, 0), (0.045, 1.2 + 0.25 * math.sin(k * 1.9))], TAN, 0.3 + k * 0.32, 3.4, 5)


def lattice_resto():
    """K164, K165: cream with green glass below and a lattice of raw concrete above."""
    h = shop("lattice-resto", CREAM, 6.6)
    s, w = h.part, h.long
    h.shopfront(3.4, 4, paint("#5a7a4a"), CREAM, y=0), h.blank(3.2, paint("#6d5a48"), y=3.4)
    for k in range(6):
        s.box(-0.2, 3.7 + k * 0.6, 0.6, w + 0.2, 3.86 + k * 0.6, 0.85, paint("#8a6a52"))
    for k in range(17):
        s.box(w * k / 16 - 0.07, 3.6, 0.5, w * k / 16 + 0.07, 7.0, 0.75, paint("#a08468"))
    s.box(-0.3, 3.1, 0, w + 0.3, 3.4, 2.4, PURE), sign(h, "RM. LESTARI", 0.6, w * 0.4, 3.45, 4.2, 1.0, BUTTER, paint("#2f6a3f")), s.box(-1.0, 0, 5.0, w * 0.55, 0.9, 5.25, PURE, "d")


def mini_mart():
    """J1: a red and orange minimarket with a tall tower of signs."""
    h = shop("mini-mart", paint("#b8402f"), 4.6)
    s, w = h.part, h.long
    h.shopfront(3.4, 4, PURE, PURE, y=0), s.box(-0.1, 3.4, 0, w + 0.1, 4.7, 0.5, paint("#c8432f")), s.box(-0.1, 3.75, 0.5, w + 0.1, 4.0, 0.53, YELLOW), s.box(-0.1, 4.1, 0.5, w + 0.1, 4.3, 0.53, WATERBLUE), words(h, "WARGA MART", 0.6, w / 2, 3.62, 0.58, PURE)
    s.box(-2.2, 0, 1.6, 0.0, 9.0, 3.0, paint("#8a3a2f"), "d"), sign(h, "WARGA MART", -3.2, 1.0, 5.4, 6.8, 3.3, YELLOW, RED), sign(h, "24 JAM", -2.8, 0.6, 4.4, 5.2, 3.3, WATERBLUE)


def letter_shop():
    """J2: a grey box, open like a garage, yellow letters along the top."""
    h = shop("letter-shop", paint("#6d7378"), 5.2)
    s, w = h.part, h.long
    h.open(3.6, 1, paint("#565c61"), y=0, back="#8d8a84"), h.blank(1.6, y=3.6), s.box(-0.2, 3.5, 0, w + 0.2, 5.4, 0.8, paint("#6d7378")), words(h, "IJEN GARASI", 0.85, w / 2, 4.05, 0.84, YELLOW)


def terusan_arch():
    """J425, J426: a green arch between two pink towers with pointed hats."""
    g = PLAN["terusanArch"]
    h = standing(xy(g), g["facing"], "terusan-arch")
    s, half = h.part, g["width"] / 2
    for x in (-half, half):
        s.box(x - 1.0, 0, -1.0, x + 1.0, 4.4, 1.0, PINKISH, "d"), s.box(x - 1.25, 4.4, -1.25, x + 1.25, 4.75, 1.25, FOG), s.box(x - 0.75, 4.75, -0.75, x + 0.75, 5.7, 0.75, PINKISH), s.spin([(1.3, 5.7), (0.9, 6.3), (0.0, 7.3)], paint("#8a6a5a"), x, 0, 4, math.pi / 4)
        for k in range(5):
            s.box(x - 1.04, 0.5 + k * 0.8, -1.04, x + 1.04, 0.72 + k * 0.8, 1.04, paint("#c98a72"))
        arched(s, x, 0.1, 0.5, 2.5, 1.04, IRON, PURE)
    n = 12
    y = lambda t: 4.6 + 1.0 * math.sin(math.pi * t)
    for k in range(n):
        a, b = k / n, (k + 1) / n
        p, q = -half + g["width"] * a, -half + g["width"] * b
        s.quad([(p, y(a), 0.2), (q, y(b), 0.2), (q, y(b) + 0.9, 0.2), (p, y(a) + 0.9, 0.2)], OLIVE), s.quad([(q, y(b), -0.2), (p, y(a), -0.2), (p, y(a) + 0.9, -0.2), (q, y(b) + 0.9, -0.2)], OLIVE)
        s.quad([(p, y(a) + 0.9, 0.2), (q, y(b) + 0.9, 0.2), (q, y(b) + 0.9, -0.2), (p, y(a) + 0.9, -0.2)], PALEGREEN), s.quad([(p, y(a), -0.2), (q, y(b), -0.2), (q, y(b), 0.2), (p, y(a), 0.2)], OLIVE)
    words(h, "KAMPUNG TAMAN IJEN", 0.55, 0, 5.75, 0.22, PURE)


def arch_diner():
    """K128, K129: three wide arches of brick between columns, a green iron roof, a tin stall leaning on the end."""
    BRICK, IRONGREEN = paint("#8a5a44"), paint("#5f8f6c")
    h = shop("arch-diner", BRICK, 3.4, ("gable", IRONGREEN), 1.0, paint("#4a6b54"))
    s, w = h.part, h.long
    h.open(3.4, 1, BRICK, y=0)
    step = w * 0.72 / 3
    for k in range(4):
        s.box(k * step - 0.2, 0, 0.2, k * step + 0.2, 2.9, 0.6, paint("#a37a5c"), "d")
    for k in range(3):
        x0, r, n = (k + 0.5) * step, step / 2 - 0.2, 8
        top = [(x0 - r * math.cos(math.pi * i / n), 2.0 + 0.8 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        for (a, p), (b, q) in zip(top, top[1:]):
            s.quad([(a, p, 0.45), (b, q, 0.45), (b, 3.1, 0.45), (a, 3.1, 0.45)], BRICK)
    s.quad([(-0.3, 3.1, 0.05), (w * 0.74, 3.1, 0.05), (w * 0.74, 2.95, 1.1), (-0.3, 2.95, 1.1)], IRONGREEN), s.box(-0.3, 3.05, 0.4, w * 0.74, 3.5, 0.5, paint("#c9bfa8"))
    sign(h, "BAKSO KIDAL", 0.3, step * 1.4, 3.06, 3.5, 0.55, paint("#3f7a55"))
    # The stall: a counter under rusty tin.
    s.box(w * 0.78, 0, 0.3, w, 1.0, 1.5, paint("#b9b4a6"), "d"), s.quad([(w * 0.74, 2.3, 1.9), (w + 0.4, 2.3, 1.9), (w + 0.4, 2.75, 0), (w * 0.74, 2.75, 0)], paint("#8f7a68"))
    s.quad([(w + 0.4, 2.28, 1.9), (w * 0.74, 2.28, 1.9), (w * 0.74, 2.73, 0), (w + 0.4, 2.73, 0)], paint("#6b5a4d"))
    for x in (w * 0.76, w + 0.3):
        s.box(x - 0.04, 0, 1.75, x + 0.04, 2.35, 1.85, IRON, "d")


def box_cafe():
    """K130, K129: a café behind two small white gables, open to a paved yard."""
    h = shop("box-cafe", PURE, 3.0, ("gable", GREYTILE), 2.0, PURE)
    s, w = h.part, h.long
    h.open(3.0, 2, IRON, y=0)
    for a, b, z in ((0.2, w * 0.46, 2.0), (w * 0.5, w - 0.1, 2.6)):
        gable(s, a, b, -2.5, z, 2.9, 1.6, GREYTILE, PURE, 0.35), barge(s, a, b, z + 0.42, 2.9, 1.6, PURE, 0.35, 0.3)
        for x in (a + 0.1, b - 0.1):
            s.box(x - 0.09, 0, z - 0.2, x + 0.09, 2.9, z, PURE, "d")
    words(h, "KOTAK", 0.42, w * 0.24, 3.2, 2.06, IRON), disc(s, w * 0.75, 3.55, 2.68, 0.34, LEAF)
    s.box(w * 0.55, 0.42, 3.2, w * 0.9, 0.48, 3.6, COFFEE), s.box(w * 0.55, 0.75, 3.16, w * 0.9, 0.95, 3.2, COFFEE)
    for x in (w * 0.57, w * 0.88):
        s.box(x - 0.03, 0, 3.2, x + 0.03, 0.45, 3.6, IRON)


def river_arch():
    """J382, J383: letters of iron over the lane beside the river."""
    g = PLAN["riverArch"]
    h = standing(xy(g), g["facing"], "river-arch")
    s, half = h.part, g["width"] / 2
    GREENISH = paint("#4d7a72")
    for x in (-half, half):
        for z in (-0.4, 0.4):
            s.box(x - 0.05, 0, z - 0.05, x + 0.05, 3.1, z + 0.05, GREENISH, "d")
        s.box(x - 0.04, 3.05, -0.5, x + 0.04, 3.15, 0.5, GREENISH)
    for z in (-0.4, 0.4):
        s.box(-half, 3.05, z - 0.05, half, 3.18, z + 0.05, GREENISH)
    words(h, "KAMPUNG SEMARAK", 0.62, 0, 3.25, 0.4, GREENISH)


MAKE.update({
    "arch-diner": arch_diner, "box-cafe": box_cafe, "museum": museum, "panel-modern": panel_modern, "terrace-mansion": terrace_mansion, "pyramid-house": pyramid_house, "thatched-house": thatched_house, "tower-villa": tower_villa, "portal-modern": portal_modern,
    "concrete-fold": concrete_fold, "little-tower-house": little_tower_house, "steep-gable": steep_gable, "joglo-two": joglo_two, "maroon-office": maroon_office,
    "terusan-stalls": lambda: warungs("terusan-stalls", [(6, paint("#7a4a3a"), "GORENGAN", RED, "open"), (7, PURE, "ES CAMPUR", SKY, "wall"), (4.5, YELLOW, "KUPANG LONTONG", PURE, "shut"), (9, paint("#3f8f8a"), "WARUNG MBAK SRI", paint("#2f6a5a"), "open"), (6, CREAM, "PECEL", LEAF, "wall"), (6, paint("#6d8a5a"), "NASI RAMES", paint("#2f6a3f"), "open"), (7, FOG, "", PURE, "shut")]),
    "terusan-school": terusan_school, "terusan-row": terusan_row, "semeru-awning": semeru_awning, "barrel-house": barrel_house, "orange-cafe": orange_cafe, "cream-balcony-villa": cream_balcony_villa, "louver-house": louver_house,
    "red-box-cafe": red_box_cafe, "gable-terrace": gable_terrace, "mirror-pharmacy": mirror_pharmacy, "soto-stall": soto_stall, "corner-kiosk": yellow_kiosk, "raw-shop": raw_shop, "two-tone-garage": two_tone_garage,
    "red-canopy-resto": red_canopy_resto, "grey-depot": grey_depot, "blue-red-shops": blue_red_shops, "brick-resto": brick_resto, "hexagon-hall": hexagon_hall, "beige-ruko": beige_ruko, "black-triangle": black_triangle,
    "clinic-lab": clinic_lab, "awning-diner": awning_diner, "blue-bank-tower": blue_bank_tower, "covered-hall": covered_hall, "purple-ruko": purple_ruko, "arch-lattice-old": arch_lattice_old, "bakso-red": bakso_red,
    "blue-warung": blue_warung, "corrugated-hall": corrugated_hall, "tooth-clinic": tooth_clinic, "carved-gate-house": carved_gate_house, "blue-red-shop": blue_red_shop, "white-gable-bungalow": white_gable_bungalow,
    "stall-row": lambda: warungs("stall-row", [(4, paint("#8a7a68"), "", PURE, "open"), (4, paint("#33353a"), "KOPI JALANAN", IRON, "shut"), (3, paint("#b8d0d8"), "PULSA", RED, "wall"), (3, paint("#c9d8dc"), "MIE AYAM", RED, "open")]),
    "green-tall-house": green_tall_house, "pink-letter-cafe": pink_letter_cafe, "white-workshop": white_workshop, "beige-gate-house": beige_gate_house, "timber-pavilion": timber_pavilion, "lattice-resto": lattice_resto,
    "mini-mart": mini_mart, "letter-shop": letter_shop, "terusan-arch": terusan_arch, "river-arch": river_arch,
})
_lost = [n for n in PHOTO if n not in MAKE]
assert not _lost, _lost
