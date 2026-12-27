"""The start of Jalan Slamet Riyadi, both sides, after K38 to K76. avenue.py runs this file.

One side is a long worn shopping row; across from it an unfinished building stands behind a
hoarding of green iron. Names on signs and what is painted on the walls are our own.
"""
GRIT, SOOT, PALEWALL, CONCRETE = paint("#bfc0ba"), paint("#7f807c"), paint("#e9e7e0"), paint("#a5a299")
TIN, TIN2, INDIGO, SEA, SEA2 = paint("#5f7d45"), paint("#4c6838"), paint("#2f3f86"), paint("#4f8f7a", 0.08, 0.2), paint("#6bab95", 0.08, 0.2)
CARTON = [paint(c) for c in ("#a98256", "#94703f", "#b99263", "#9d7a50", "#b08a5e", "#d3cdbf", "#6d7f78", "#8d5a44")]


def ribbon(s, points, z, wide, colour):
    """A stroke of paint on a wall."""
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        long = math.hypot(bx - ax, by - ay) or 1
        nx, ny = -(by - ay) / long * wide / 2, (bx - ax) / long * wide / 2
        ex, ey = (bx - ax) / long * wide * 0.3, (by - ay) / long * wide * 0.3
        s.quad([(ax - ex - nx, ay - ey - ny, z), (bx + ex - nx, by + ey - ny, z), (bx + ex + nx, by + ey + ny, z), (ax - ex + nx, ay - ey + ny, z)], colour)


def graffiti(s, x0, x1, y0, y1, z, r, fill=None, line=None):
    """Swollen shapes like letters that say nothing, filled and drawn round."""
    fill = fill or r.choice(("#5fb7c4", "#d97aa0", "#d6d3cb", "#7f8f9a", "#8f6ab0"))
    line = paint(line or "#22252b")
    fill = paint(fill) if fill != "none" else None
    high, x = y1 - y0, x0
    k = 0
    while x < x1 - high * 0.35:
        w = high * r.uniform(0.55, 0.8)
        cx, cy, n, turn = x + w / 2, (y0 + y1) / 2 + r.uniform(-0.06, 0.06) * high, 18, r.uniform(0, 6)
        ring = []
        for j in range(n):
            a = 2 * math.pi * j / n
            q = 0.43 + 0.075 * math.sin(3 * a + turn) + 0.03 * math.sin(5 * a - turn)
            ring.append((cx + math.cos(a) * w * q * 1.25, cy + math.sin(a) * high * q * 1.05))
        if fill:
            s.quad([(a, b, z + k * 0.0015) for a, b in ring], fill)
        ribbon(s, ring + ring[:1], z + 0.004 + k * 0.0015, high * 0.06, line)
        # A paler shine along the upper left.
        if fill and high > 0.7:
            arc = [(cx + (px - cx) * 0.72, cy + (py - cy) * 0.72) for px, py in ring[6:11]]
            ribbon(s, arc, z + 0.004 + k * 0.0015, high * 0.045, PURE)
        # A stroke or a loop inside each.
        a, b = r.uniform(-0.15, 0.1), r.uniform(-0.1, 0.15)
        ribbon(s, [(cx + a * w, cy - high * 0.22), (cx + b * w, cy + high * 0.05), (cx + (a + 0.18) * w, cy + high * 0.24)], z + 0.005 + k * 0.0015, high * 0.05, line)
        x += w * 0.86
        k += 1


def cartons(s, x0, x1, z0, z1, r, tall=1.5):
    """Goods stacked in front of a shop."""
    x = x0
    while x < x1 - 0.3:
        w, d = r.uniform(0.28, 0.5), r.uniform(0.3, 0.42)
        y, top = 0.0, r.uniform(0.5, tall)
        while y < top:
            e = r.uniform(0.18, 0.32)
            z = z0 + r.uniform(0, max(0.01, z1 - z0 - d))
            s.box(x, y, z, x + w, y + e, z + d, r.choice(CARTON), "d")
            y += e
        x += w + r.uniform(0.03, 0.4)


def old_complex():
    """K45 to K58. Green glass and white bands at the far end; towards the corner grey and stained,
    dark windows, writing on the wall, a tall louvred fin; then the drum of the corner shop."""
    h = house("old-complex", GRIT, 3.6, side=GRIT, roof=None)
    s, w = h.part, h.long
    r = random.Random(5)
    n = 13
    step = w / n
    TRIM, STAIN = paint("#9a9d9f"), paint("#98978f")
    kinds = ["open", "green", "open", "green", "open", "pale", "open", "tagged", "open", "dark", "open", "open", "green"]
    for k in range(n):
        a, b, kind = k * step, (k + 1) * step, kinds[k]
        if kind == "open":
            h.open(3.3, 1, GRIT, a, b, 0)
            cartons(s, a + 0.7, b - 1.3, 0.35, 1.1, r, 1.6 if k % 4 == 0 else 1.1)
            # Bags and buckets hang from the lintel; a cabinet of glass by the door.
            for j in range(9):
                x, low = a + 0.55 + j * (step - 1.2) / 9, 2.2 + r.uniform(0, 0.4)
                s.box(x, low, 0.2, x + r.uniform(0.12, 0.24), low + r.uniform(0.25, 0.4), 0.3, r.choice(CARTON))
                s.box(x + 0.08, low + 0.2, 0.24, x + 0.09, 2.95, 0.25, IRON, "td")
            s.box(b - 1.25, 0, 0.3, b - 0.45, 0.45, 0.8, GREY, "d"), s.box(b - 1.25, 0.45, 0.3, b - 0.45, 1.25, 0.8, "glass-shop"), s.box(b - 1.28, 1.25, 0.28, b - 0.42, 1.3, 0.82, STEEL)
        elif kind == "green":
            h.folding(3.3, 1, "#2f8068", GRIT, a, b, 0)
        elif kind == "tagged":
            h.blank(3.3, GRIT, a, b, 0)
            graffiti(s, a + 0.5, b - 0.5, 0.4, 2.0, 0.03, r, "#c9c7c0")
            graffiti(s, a + 0.8, b - 0.9, 2.1, 2.9, 0.03, r, "none")
        else:
            h.shutters(3.3, 1, "#c9cdca" if kind == "pale" else "#b0b5b2", GRIT, a, b, 0)
            graffiti(s, a + 0.9, b - 1.0, 0.7, 1.7, 0.1, r, "none", "#3b4a57")
        s.box(max(0, a - 0.26), 0, 0, a + 0.26, 3.5, 0.32, PALEWALL if k < 6 else GRIT, "bd")
    s.box(w - 0.3, 0, 0, w, 3.5, 0.32, GRIT, "bd")
    s.box(0, 3.28, -0.3, w, 3.8, 0, GRIT, "d")
    # A thick canopy, its lip broken and stained.
    s.box(0, 3.4, 0, w, 3.75, 2.1, GRIT, "b")
    for k in range(int(w / 1.6)):
        x = k * 1.6
        s.box(x, 3.36 + r.uniform(-0.05, 0.03), 2.02, x + 1.6, 3.98 + r.uniform(-0.04, 0.05), 2.16, r.choice((GRIT, STAIN, GRIT, PALEWALL)), "lr")
    split_at = 6 * step
    # White bands and slanting green panes.
    y0, y1, z0, z1 = 4.45, 7.0, 0.62, -0.05
    at = lambda y: z0 + (z1 - z0) * (y - y0) / (y1 - y0)
    s.box(0, 3.75, -0.1, split_at, 4.47, 0.7, PALEWALL, "b")
    for k in range(6):
        a, b = k * step + 0.5, (k + 1) * step - 0.45
        s.quad([(a - 0.6, y0, z0 - 0.05), (b + 0.6, y0, z0 - 0.05), (b + 0.6, y1, z1 - 0.05), (a - 0.6, y1, z1 - 0.05)], TRIM)
        cuts = [a, a + (b - a) * 0.3, a + (b - a) * 0.68, b]
        for i in range(3):
            for t0, t1 in ((y0, y0 + 0.75), (y0 + 0.84, y1)):
                mat = "glass" if (k * 5 + i) % 7 == 0 else (SEA, SEA2)[(k + i) % 2]
                s.quad([(cuts[i] + 0.04, t0, at(t0)), (cuts[i + 1] - 0.04, t0, at(t0)), (cuts[i + 1] - 0.04, t1, at(t1)), (cuts[i] + 0.04, t1, at(t1))], mat)
        for x in (b + 0.12, b + 0.45):
            s.box(x, 4.4, -0.1, x + 0.2, y1, z0 + 0.12, PALEWALL, "b")
    s.quad([(0, 6.9, 0.95), (split_at, 6.9, 0.95), (split_at, 7.7, 0.1), (0, 7.7, 0.1)], TRIM), s.quad([(split_at, 6.9, 0.95), (0, 6.9, 0.95), (0, 6.9, -0.1), (split_at, 6.9, -0.1)], STAIN)
    s.box(0, 7.6, -0.6, split_at, 9.1, 0.05, PALEWALL, "d"), s.box(0, 9.1, -0.7, split_at, 9.28, 0.2, TRIM)
    # The grey half: wide dark windows deep in the wall, some boarded, ribs between.
    h.windows(3.1, 7, step * 0.74, 1.35, 1.0, GRIT, IRON, 3, (0.55,), x0=split_at, x1=w, y=3.75)
    for k in range(6, n):
        b = (k + 1) * step
        for j in range(3):
            s.box(b - 0.42 + j * 0.24, 4.6, 0, b - 0.3 + j * 0.24, 6.3, 0.09, PALEWALL, "b")
        if k in (8, 11):
            a = k * step + step * 0.13
            for j in range(9):
                s.box(a, 4.8 + j * 0.15, 0.02, a + step * 0.74, 4.9 + j * 0.15, 0.07, REDBROWN, "b")
    s.box(split_at, 6.75, 0, w, 7.0, 0.75, GRIT, "b"), s.box(split_at, 6.85, -0.6, w, 9.2, 0.05, GRIT, "d"), s.box(split_at, 9.2, -0.7, w, 9.42, 0.22, STAIN)
    for a, b, tone in ((split_at + 1.5, split_at + 9.5, "#4f8fa0"), (split_at + 11.5, split_at + 18, "none")):
        graffiti(s, a, b, 7.2, 8.8, 0.07, r, tone, "#33566b")
    for k in range(int(w / 0.9)):
        x, long = r.uniform(0.2, w - 0.5), r.uniform(0.3, 1.5)
        top = 9.1 if x < split_at else 9.2
        s.quad([(x, top - long, 0.065), (x + 0.1, top - long, 0.065), (x + 0.3, top, 0.065), (x, top, 0.065)], STAIN if x < split_at else SOOT)
    # The block under the fin, and the fin itself: a slab with a ladder of louvres.
    a, b = w - 2 * step - 0.6, w - 0.4 * step
    s.box(a, 6.4, -0.6, b, 10.2, 0.5, GRIT, "d"), s.box(a - 0.2, 10.2, -0.8, b + 0.2, 10.5, 0.75, STAIN)
    graffiti(s, a + 3.4, b - 0.5, 7.2, 9.3, 0.52, r, "#c4c3bd"), graffiti(s, a + 0.7, a + 2.9, 7.3, 9.6, 0.52, r, "none")
    for j in range(3):
        s.box(a + 0.8 + j * 1.3, 8.9, 0.5, a + 0.95 + j * 1.3, 10.1, 0.54, SOOT, "b")
    f0 = a + 0.7
    s.box(f0, 10.5, -1.6, f0 + 0.9, 17.6, 0.0, PALEWALL, "d"), s.box(f0 + 0.9, 10.5, -1.6, f0 + 2.5, 17.6, -1.3, PALEWALL, "d"), s.box(f0 - 0.25, 17.6, -1.9, f0 + 2.9, 18.0, 0.35, PALEWALL)
    s.box(f0 + 0.9, 10.5, -1.3, f0 + 2.3, 17.6, -0.25, SOOT, "d")
    for j in range(24):
        s.box(f0 + 0.9, 10.7 + j * 0.28, -0.25, f0 + 2.35, 10.8 + j * 0.28, -0.12, STAIN, "b")
    s.box(f0 + 2.6, 10.5, -1.7, f0 + 3.6, 13.2, -0.7, PALEWALL, "d")
    # A blue board and a string of bunting over the shop beneath.
    s.box(a + 0.8, 3.95, 2.1, b - 0.6, 5.5, 2.2, paint("#2c5fae"), ""), words(h, "KURSUS SETIR", 0.62, (a + b) / 2 + 0.1, 4.45, 2.24, PURE)
    for j in range(int((b - a - 1) / 0.55)):
        x = a + 0.8 + j * 0.55
        s.quad([(x, 3.9, 2.24), (x + 0.12, 3.5, 2.24), (x + 0.42, 3.5, 2.24), (x + 0.55, 3.9, 2.24)], PURE if j % 2 else RED)
    s.box(4.1 * step, 3.95, 2.1, 4.95 * step, 5.0, 2.18, PURE), words(h, "TOKO JAYA", 0.5, 4.52 * step, 4.25, 2.2, DARK)
    s.box(8.05 * step, 3.98, 2.1, 8.95 * step, 4.7, 2.18, YELLOW), words(h, "GROSIR", 0.42, 8.5 * step, 4.17, 2.2, RED)
    s.box(0, 9.2, -0.7, w, 9.9, -0.3, GRIT, "d"), s.box(0, 3.5, -12.9, w, 9.6, -0.6, GRIT, "df")
    h.taken.append((0, 0, w, 18))
    # Lanterns: a half round foot, a drum with slits, a ledge, a cap and a mast.
    for k in (0, 2, 4, 6, 8, 10):
        x, z, c = max(0.9, k * step), -0.1, PALEWALL if k < 6 else GRIT
        s.spin([(0.0, 7.7), (0.55, 8.1), (0.85, 8.7), (0.85, 9.2)], c, x, z, 14)
        s.spin([(1.0, 9.2), (1.0, 9.36), (0.7, 9.36), (0.7, 11.0), (1.02, 11.0), (1.02, 11.16), (0.8, 11.3), (0.8, 11.5), (0.0, 11.95)], c, x, z, 14)
        for j in range(10):
            t = 2 * math.pi * j / 10
            cx, cz, u = x + 0.715 * math.sin(t), z + 0.715 * math.cos(t), (math.cos(t) * 0.11, -math.sin(t) * 0.11)
            s.quad([(cx - u[0], 9.55, cz - u[1]), (cx + u[0], 9.55, cz + u[1]), (cx + u[0], 10.85, cz + u[1]), (cx - u[0], 10.85, cz - u[1])], IRON)
        s.box(x - 0.035, 11.9, z - 0.035, x + 0.035, 14.8, z + 0.035, IRON)


def corner_drum():
    """K40, K41, K45, K46: cream plaster bowed round the corner, a ribbon of dusty panes, a canopy with
    a row of small teeth, shelves full of jars behind dark glass over a yellow band and a red brick foot."""
    CREAM, SILL, DUST = paint("#ddd4c3"), paint("#c9bfae"), [paint(c, 0.25) for c in ("#6f7577", "#7c8182", "#5f6668", "#878a88")]
    BRICKS = [paint(c) for c in ("#8f3f33", "#9b493a", "#83392e")]
    JARS = [room(c) for c in ("#8e3a2c", "#b4532f", "#3f6b43", "#c79a45", "#7a4a2c", "#d8cfb4", "#a23b3a", "#51708a", "#c7c2b0", "#5e7f4a")]
    BOARD, HOLLOW, METAL = room("#8b8f8d"), room("#2c2a28"), [paint("#cfc9ba"), paint("#b7b1a2")]
    h = house("drum-corner", CREAM, 0.6, side=CREAM, roof=None)
    s, w = h.part, h.long
    r = random.Random(9)
    n, out = 24, 3.0
    line = [(w * k / n, out * math.sin(math.pi * k / n) ** 0.8) for k in range(n + 1)]
    # The way out at every joint, so that ledges run round without gaps.
    ways = []
    for k in range(n + 1):
        p, q = line[max(0, k - 1)], line[min(n, k + 1)]
        L = math.hypot(q[0] - p[0], q[1] - p[1])
        ways.append((-(q[1] - p[1]) / L, (q[0] - p[0]) / L))
    at = lambda k, o: (line[k][0] + ways[k][0] * o, line[k][1] + ways[k][1] * o)

    def ledge(y0, y1, reach, top, front=None, inner=0.0):
        for k in range(n):
            a, b, c, d = at(k, reach), at(k + 1, reach), at(k + 1, inner), at(k, inner)
            s.quad([(a[0], y1, a[1]), (b[0], y1, b[1]), (c[0], y1, c[1]), (d[0], y1, d[1])], top)
            s.quad([(b[0], y0, b[1]), (a[0], y0, a[1]), (d[0], y0, d[1]), (c[0], y0, c[1])], SILL)
            s.quad([(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1])], front or top)

    stock = [[r.choice(JARS) for _ in range(9)] for _ in range(5)]
    for k in range(n):
        put = plane(s, line[k], line[k + 1])
        L = put.long
        shop = 3 <= k < n - 3
        if shop:
            # A foot of red brick in courses, the yellow band, then the window with its shelves.
            for j in range(5):
                put(0, L, j * 0.1, j * 0.1 + 0.095, 0.05 - (j % 2) * 0.004, BRICKS[(j + k) % 3])
            put(0, L, 0.5, 0.94, 0.09, YELLOW), put(0, L, 0.94, 3.05, -0.34, HOLLOW)
            for j in range(5):
                y = 1.0 + j * 0.4
                put(0, L, y - 0.025, y, -0.1, BOARD)
                x = 0.02
                while x < L - 0.05:
                    jar = stock[j][int((k * L + x) / 0.75) % 9]
                    e, t = 0.085, 0.2 + 0.05 * ((j + int((k * L + x) / 0.75)) % 3)
                    if r.random() < 0.94:
                        put(x, x + e, y, y + t, -0.16, jar), put(x + 0.015, x + e - 0.015, y + t, y + t + 0.035, -0.17, BOARD)
                    x += e + 0.018
            if k % 4 == 3:
                put(0, 0.06, 0.94, 3.05, 0.0, STEEL)
            if k in (7, 14):
                # Posters stuck to the glass.
                put(0.06, L - 0.05, 1.3, 2.9, -0.04, paint("#b9d3cf")), put(0.12, L - 0.12, 2.45, 2.75, -0.03, paint("#2f5f9a")), put(0.12, L - 0.2, 1.5, 2.2, -0.03, paint("#e4ddc6"))
        else:
            # Folding doors of pale metal at both ends.
            m = max(4, int(L / 0.11))
            for i in range(m):
                put(i * L / m, (i + 1) * L / m, 0.05, 3.05, 0.0 if i % 2 else 0.05, METAL[i % 2])
        put(0, L, 3.05, 3.3, 0.0, SILL), put(0, L, 3.55, 4.75, 0, CREAM)
        # Dusty panes, three by three, thin cream bars, set back in the wall.
        put(0, L, 4.75, 4.86, 0, SILL), put(0, L, 6.35, 6.6, 0, CREAM)
        for i in range(2):
            for j in range(3):
                put(i * L / 2, (i + 1) * L / 2, 4.86 + j * 0.497, 4.86 + (j + 1) * 0.497, -0.12, "glass" if r.random() < 0.2 else r.choice(DUST))
        for j in range(1, 3):
            put(0, L, 4.84 + j * 0.497, 4.87 + j * 0.497, -0.09, CREAM)
        put(0, 0.05 if k % 3 else 0.13, 4.86, 6.35, -0.05, CREAM), put(L / 2 - 0.012, L / 2 + 0.012, 4.86, 6.35, -0.09, CREAM)
        put(0, L, 6.6, 9.1, 0, CREAM), put(0, L, 9.1, 9.22, 0.05, SILL), put(0, L, 9.22, 9.6, 0.02, CREAM)
        p, q = line[k], line[k + 1]
        s.quad([(p[0], 9.7, p[1]), (q[0], 9.7, q[1]), (q[0], 9.7, -13.9), (p[0], 9.7, -13.9)], SOOT)
        # Small teeth stand along the edge of the canopy.
        for i in range(max(3, int(L / 0.2))):
            u = (i + 0.5) / max(3, int(L / 0.2))
            a, b = at(k, 1.42), at(k + 1, 1.42)
            x, z = a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u
            s.box(x - 0.05, 3.56, z - 0.05, x + 0.05, 3.68, z + 0.05, SILL, "bd")
    ledge(3.3, 3.55, 1.5, CREAM), ledge(3.2, 3.3, 1.2, SILL), ledge(6.42, 6.56, 0.8, CREAM), ledge(9.55, 9.75, 0.2, SILL)
    # The name in red, letter by letter round the curve, and black words on the yellow band.
    def around(text, size, y, first, step, o, ink):
        for i, ch in enumerate(text):
            x = first + i * step
            k = min(n - 1, max(0, int(x / w * n)))
            u = x / w * n - k
            a, b = at(k, o), at(k + 1, o)
            if ch != " ":
                f = between_local(h, a, b)
                words(f, ch, size, f.long * u, y, 0.0, ink)
    around("TOKO RIA", 0.86, 3.78, w * 0.33, 0.86, 0.04, RED), around("PUSAT OLEH OLEH", 0.36, 0.56, w * 0.3, 0.52, 0.12, BLACK)
    s.box(0, 0, -13.9, w, 9.7, 0, CREAM, "ftd")
    # Lanterns with pierced drums at both ends, spotlights on thin arms.
    for x, z in ((w - 0.2, 0.3), (0.2, 0.3)):
        s.spin([(0.0, 8.0), (0.45, 8.3), (0.72, 8.9), (0.72, 9.75), (0.95, 9.75), (0.95, 9.92), (0.62, 9.92), (0.62, 10.9), (0.92, 10.9), (0.92, 11.06), (0, 11.3)], CREAM, x, z, 16)
        for j in range(12):
            t = 2 * math.pi * j / 12
            cx, cz, ux, uz = x + 0.63 * math.sin(t), z + 0.63 * math.cos(t), math.cos(t) * 0.05, -math.sin(t) * 0.05
            for y in (10.05, 10.32, 10.59):
                s.quad([(cx - ux, y, cz - uz), (cx + ux, y, cz + uz), (cx + ux, y + 0.18, cz + uz), (cx - ux, y + 0.18, cz - uz)], SOOT)
    for k in (5, 11, 17):
        a, b = at(k, 0), at(k, 1.3)
        worn.pipe(s, [(a[0], 7.1, a[1]), (b[0], 7.25, b[1])], 0.022, IRON, 4), s.box(b[0] - 0.16, 7.2, b[1] - 0.1, b[0] + 0.16, 7.36, b[1] + 0.14, IRON)
    # Rain has run down the plaster.
    for _ in range(46):
        k = r.randrange(n)
        put = plane(s, line[k], line[k + 1])
        x, top, long = r.uniform(0, put.long - 0.1), r.choice((9.1, 9.1, 4.74, 6.42)), r.uniform(0.25, 1.3)
        put(x, x + r.uniform(0.03, 0.1), max(3.6, top - long), top, 0.006, SILL)
    # Posts in black and cream along the kerb.
    for k in range(1, n, 2):
        x, z = at(k, 2.3)
        for j in range(4):
            s.spin([(0.075, j * 0.2), (0.075, j * 0.2 + 0.2)] + ([(0, 0.82)] if j == 3 else []), IRON if j % 2 == 0 else BEIGE, x, z, 8)


def between_local(h, p, q):
    """A strip of a house's own front, between two of its places."""
    (ax, _, az), (bx, _, bz) = h.world(p[0], 0, p[1]), h.world(q[0], 0, q[1])
    f = between((ax, az), (bx, bz), h.name)
    f.points = h.points
    f.turned_from = h
    return f


def building_site():
    """K42 to K56: green iron sheets along the road, painted over; behind them bare columns, weeds, trees."""
    g = PLAN["hoarding"]
    a, b = xy(g[0]), xy(g[1])
    h = between(a, b, "site")
    s, w = h.part, h.long
    r = random.Random(17)
    x, k = 0.0, 0
    while x < w - 0.05:
        e = min(w, x + r.uniform(2.0, 3.0))
        high, tone, lean = r.uniform(1.95, 2.35), r.choice((TIN, TIN, TIN2, paint("#6f8a50"), paint("#7a7b5c"))), r.uniform(-0.03, 0.05)
        if k in (5, 13):
            # A gap patched with masonry.
            s.box(x, 0, -0.12, e, high - 0.1, 0.06, PALEWALL, "d")
        else:
            m = int((e - x) / 0.19)
            dull = {TIN: TIN2}.get(tone, paint("#5a6a42"))
            for j in range(m):
                u, v = x + (e - x) * j / m, x + (e - x) * (j + 1) / m
                mid = (u + v) / 2
                for p, q, za, zb, tone_ in ((u, mid, 0, 0.075, tone), (mid, v, 0.075, 0, dull)):
                    s.quad([(p, 0.03, za), (q, 0.03, zb), (q, high, zb + lean), (p, high, za + lean)], tone_), s.quad([(q, 0.03, zb - 0.01), (p, 0.03, za - 0.01), (p, high, za + lean - 0.01), (q, high, zb + lean - 0.01)], TIN2)
            for _ in range(r.randint(2, 6)):
                c, tall = r.uniform(x + 0.1, e - 0.3), r.uniform(0.15, 0.7)
                y = r.choice((0.04, 0.04, high - tall))
                s.quad([(c, y, 0.079 + max(0, lean)), (c + r.uniform(0.1, 0.35), y, 0.079 + max(0, lean)), (c + 0.12, y + tall, 0.079 + max(0, lean)), (c, y + tall * 0.8, 0.079 + max(0, lean))], r.choice((REDBROWN, paint("#7a5236"))))
        if r.random() < 0.8:
            graffiti(s, x + 0.1, e - 0.05, 0.45, 1.75, 0.075 + max(0, lean), r, r.choice(("#5fb7c4", "#d97aa0", "#d6d3cb", "none", "#c9c7c0")))
        s.box(x - 0.05, 0, -0.16, x + 0.05, high + 0.25, -0.06, REDBROWN, "d")
        x, k = e, k + 1
    # Columns of an unfinished building, with their iron; a few beams tie them.
    tops = {}
    for i in range(7):
        for j in range(4):
            cx, cz, high = 4 + i * 7.6, -7 - j * 7.4, r.uniform(3.2, 7.6) if r.random() < 0.85 else 1.2
            tops[i, j] = high
            s.box(cx - 0.24, 0, cz - 0.24, cx + 0.24, high, cz + 0.24, CONCRETE, "d")
            for dx in (-0.16, 0.16):
                for dz in (-0.16, 0.16):
                    s.box(cx + dx - 0.02, high, cz + dz - 0.02, cx + dx + 0.02, high + r.uniform(0.6, 1.5), cz + dz + 0.02, REDBROWN, "d")
    for (i, j), high in tops.items():
        for di, dj in ((1, 0), (0, 1)):
            other = tops.get((i + di, j + dj), 0)
            if min(high, other) > 3.9 and r.random() < 0.6:
                x0, z0 = 4 + i * 7.6, -7 - j * 7.4
                x1, z1 = x0 + di * 7.6, z0 - dj * 7.4
                s.box(min(x0, x1) - 0.16, 3.3, min(z0, z1) - 0.16, max(x0, x1) + 0.16, 3.75, max(z0, z1) + 0.16, CONCRETE)
    # A sagging shed roof of rusty sheets, sand, blocks, and what grows when nobody works.
    s.quad([(8, 2.7, -5), (20, 2.5, -5), (20, 3.3, -11), (8, 3.4, -11)], REDBROWN), s.quad([(20, 2.45, -5), (8, 2.65, -5), (8, 3.35, -11), (20, 3.25, -11)], SOOT)
    for x in (8.2, 14, 19.8):
        s.box(x - 0.08, 0, -5.2, x + 0.08, 2.6, -5.04, REDBROWN, "d")
    for x, z, size in ((26, -5, 1.8), (41, -13, 2.4), (33, -20, 1.6)):
        s.spin([(size, 0), (size * 0.7, 0.5), (size * 0.25, 1.0), (0, 1.1)], paint("#a08f72"), x, z, 9)
    for _ in range(46):
        h.plant(r.choice(("shrub", "bush", "croton", "shrub")), r.uniform(1, w - 1), 0, r.uniform(-30, -1.2), r.uniform(0.7, 1.7), plants.GREEN)
    # Rubble on the verge.
    for _ in range(26):
        x, z, e = r.uniform(0, w), r.uniform(0.3, 1.0), r.uniform(0.08, 0.24)
        s.box(x, 0, z, x + e * 1.4, e, z + e, r.choice((CONCRETE, PALEWALL, REDBROWN)), "d")
    # White kiosks where the hoarding begins.
    for k, spot in enumerate(PLAN["kiosks"]):
        c = standing(xy(spot), spot["facing"], "site")
        c.box(-1.7, 0, -2.4, 1.7, 2.5, 0, PURE, "d").box(-2.0, 2.5, -2.6, 2.0, 2.68, 1.1, GRIT)
        c.box(-1.3, 0.95, 0, 1.3, 2.1, 0.03, IRON, "b").box(-1.5, 0.82, 0, 1.5, 0.95, 0.4, PURE, "b")
        c.box(-1.7, 2.1, 0.02, 1.7, 2.5, 0.08, (RED, DEEPBLUE, GREEN, ORANGE)[k % 4], "b")


def stair_office():
    """K63: a white front that folds in and out like a drawer, dark strips of glass, a blue winding stair."""
    WHITE_, SIDE = paint("#e8e8e4"), paint("#9b9b96")
    h = house("stair-office", WHITE_, 1.0, side=SIDE, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w, d = h.part, h.long, 17.0
    s.box(0, 0, -d, w, 11.6, -0.6, SIDE, "fd")
    # Ground: a wide folding door of pale iron.
    s.box(0, 0, -0.6, w, 3.9, 0, WHITE_, "bd"), s.quad([(3.6, 0.05, 0.02), (w - 0.7, 0.05, 0.02), (w - 0.7, 3.1, 0.02), (3.6, 3.1, 0.02)], paint("#d9d5c5"))
    for k in range(34):
        x = 3.6 + k * (w - 4.3) / 34
        s.box(x, 0.05, 0.02, x + 0.05, 3.1, 0.07, GRIT, "b")
    # Upper floors: white fascias that break forward in the middle, glass far behind.
    prof = [(0, 0.2), (w * 0.3, 0.2), (w * 0.38, 1.3), (w * 0.8, 1.3), (w * 0.88, 0.5), (w, 0.5)]
    for y0, y1, glass in ((3.9, 5.1, 6.5), (6.5, 8.2, 9.6), (9.6, 11.6, None)):
        for p, q in zip(prof, prof[1:]):
            put = plane(s, p, q)
            put(0, put.long, y0, y1, 0, WHITE_), put(0, put.long, y0 + 0.45, y0 + 0.5, 0.03, GRIT)
            for y, turn in ((y1, 1), (y0, -1)):
                s.quad([(p[0], y, p[1]), (q[0], y, q[1]), (q[0], y, -0.6), (p[0], y, -0.6)][::turn], WHITE_ if turn > 0 else GRIT)
        if glass:
            s.quad([(0, y1, -0.55), (w, y1, -0.55), (w, glass, -0.55), (0, glass, -0.55)], "glass")
            for k in range(9):
                s.box(k * w / 8.2, y1, -0.55, k * w / 8.2 + 0.07, glass, -0.48, IRON, "b")
    # The dark hood on the left, over the stair.
    s.quad([(-0.2, 7.9, 2.8), (w * 0.36, 7.4, 3.2), (w * 0.36, 8.0, 0), (-0.2, 8.6, 0)], SOOT), s.quad([(w * 0.36, 7.3, 3.2), (-0.2, 7.8, 2.8), (-0.2, 8.5, 0), (w * 0.36, 7.9, 0)], IRON)
    cx, cz, n = 1.7, 2.3, 26
    s.spin([(0.09, 0), (0.09, 6.2)], INDIGO, cx, cz, 8)
    for k in range(n):
        a, b, y = math.pi * 0.9 + k * 0.235, math.pi * 0.9 + (k + 1) * 0.235, 0.15 + k * 0.15
        p = lambda t, e: (cx + e * math.sin(t), cz + e * math.cos(t))
        (ax, az), (bx, bz) = p(a, 1.65), p(b, 1.65)
        s.quad([(cx, y, cz), (ax, y, az), (bx, y, bz)], SOOT), s.quad([(cx, y - 0.05, cz), (bx, y - 0.05, bz), (ax, y - 0.05, az)], SOOT)
        q = [(ax, y - 0.12, az), (bx, y + 0.03, bz), (bx, y + 1.13, bz), (ax, y + 0.98, az)]
        s.quad(q, INDIGO), s.quad([(x * 1.0, yy, z) for x, yy, z in q[::-1]], INDIGO)
    s.box(0.1, 3.9, 0.2, w * 0.38, 4.05, 3.2, SOOT), s.box(w * 0.3, 4.05, 3.1, w * 0.38, 5.1, 3.2, INDIGO, "d"), s.box(w * 0.37, 4.05, 0.2, w * 0.38 + 0.05, 5.1, 3.2, INDIGO, "d")
    # A low mesh fence on blue posts.
    for k in range(5):
        x = k * (w + 1.5) / 4 - 1
        s.box(x, 0, 5.2, x + 0.09, 1.15, 5.29, INDIGO, "d")
    s.box(-1, 1.06, 5.22, w + 0.5, 1.12, 5.27, INDIGO), s.box(-1, 0.15, 5.22, w + 0.5, 0.2, 5.27, INDIGO)
    for k in range(60):
        x = -1 + k * (w + 1.5) / 60
        s.box(x, 0.2, 5.24, x + 0.015, 1.06, 5.255, STEEL, "td")


def glass_wedge():
    """K64, K65: a sheet of mirror glass that leans back, a rusty green cap, torn canvas over iron shutters."""
    h = house("glass-wedge", SOOT, 1.0, side=SOOT, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w, d = h.part, h.long, 26.0
    CAP, CAP2, SKY = paint("#8aa98a"), paint("#6f8b6e"), [paint(c, 0.05, 0.4) for c in ("#8fa9b4", "#7c98a5", "#9bb2ba", "#6d8894")]
    r = random.Random(31)
    s.box(0, 0, -d, w, 13.6, -1.8, IRON, "fd")
    h.shutters(3.4, 4, "#5d5e60", SOOT, y=0)
    h.y = 0
    y0, y1, back = 4.0, 12.2, 1.7
    pt = lambda u, v, o=0.0: (w * (0.5 + (u - 0.5) * (1 - 0.1 * v)), y0 + (y1 - y0) * v, -back * v + o)
    for i in range(10):
        for j in range(4):
            u0, u1, v0, v1 = i / 10, (i + 1) / 10, j / 4, (j + 1) / 4
            s.quad([pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)], "glass" if r.random() < 0.35 else "glass-blue")
            s.quad([pt(u0 - 0.004, v0, 0.03), pt(u0 + 0.004, v0, 0.03), pt(u0 + 0.004, v1, 0.03), pt(u0 - 0.004, v1, 0.03)], IRON)
            s.quad([pt(u0, v0 - 0.006, 0.03), pt(u1, v0 - 0.006, 0.03), pt(u1, v0 + 0.006, 0.03), pt(u0, v0 + 0.006, 0.03)], IRON)
    for x, u, turn in ((0, 0, 1), (w, 1, -1)):
        q = [(x, y0, -back - 0.2), pt(u, 0), pt(u, 1), (x, y1, -back - 0.2)]
        s.quad(q[::turn], IRON)
    s.box(0.3, y1, -back - 0.6, w - 0.3, y1 + 1.4, -back + 0.35, CAP, ""), s.box(0.2, y1 + 1.4, -back - 0.7, w - 0.2, y1 + 1.55, -back + 0.45, CAP2)
    s.box(0, 3.3, 0, w, 4.0, 0.25, CAP2, "b"), s.quad([(w * 0.36, 2.95, 1.3), (w, 2.95, 1.3), (w, 4.0, 0.2), (w * 0.36, 4.0, 0.2)], CAP), s.quad([(w, 2.93, 1.3), (w * 0.36, 2.93, 1.3), (w * 0.36, 3.98, 0.2), (w, 3.98, 0.2)], SOOT)
    s.quad([(0.1, 2.7, 1.5), (w * 0.35, 3.0, 1.4), (w * 0.35, 3.9, 0.2), (0.1, 4.0, 0.2)], paint("#7d7252")), s.quad([(w * 0.35, 2.98, 1.4), (0.1, 2.68, 1.5), (0.1, 3.98, 0.2), (w * 0.35, 3.88, 0.2)], SOOT)
    # Its long flank is clad in black, with a pale mark (K60).
    f = side_of(h, 3)
    for k in range(9):
        for j in range(5):
            f.box(k * f.long / 9 + 0.05, 0.4 + j * 2.6, 0, (k + 1) * f.long / 9 - 0.05, 2.9 + j * 2.6, 0.05, DARK if (k + j) % 3 else IRON, "b")
    m = f.long * 0.62
    f.part.quad([(m - 1.4, 11.6, 0.1), (m, 9.4, 0.1), (m + 1.4, 11.6, 0.1), (m + 0.8, 11.6, 0.1), (m, 10.4, 0.1), (m - 0.8, 11.6, 0.1)], PURE)


def white_mansion():
    """K70: a temple front, two floors high, on fluted columns; black balcony, black sliding gate."""
    h = house("white-mansion", PURE, 8.6, side=PURE, roof=None)
    s, w, d = h.part, h.long, 22.0
    h.windows(4.2, 3, 2.6, 2.7, 0.5, PURE, IRON, 2, (0.75,), y=0), h.windows(4.4, 3, 2.3, 2.7, 0.5, PURE, IRON, 2, (0.75,), y=4.2)
    s.hip(0, -d, w, -0.5, 9.4, 3.0, GREYTILE, 0.3)
    a, b, z = w * 0.18, w * 0.82, 3.2
    for x in (a + 0.2, a + 2.0, b - 2.0, b - 0.2):
        s.box(x - 0.5, 0, z - 0.5, x + 0.5, 0.7, z + 0.5, PURE, "d")
        s.spin([(0.42, 0.7), (0.38, 1.0), (0.33, 7.4), (0.4, 7.6), (0.55, 8.0)], PURE, x, z, 14), s.box(x - 0.55, 8.0, z - 0.55, x + 0.55, 8.2, z + 0.55, PURE)
        for j in range(9):
            t = 2 * math.pi * j / 9
            s.box(x + 0.36 * math.sin(t) - 0.02, 1.1, z + 0.36 * math.cos(t) - 0.02, x + 0.36 * math.sin(t) + 0.02, 7.2, z + 0.36 * math.cos(t) + 0.02, GRIT, "td")
    s.box(-0.3, 8.2, -0.6, w + 0.3, 8.9, 0.4, PURE), s.box(-0.5, 8.9, -0.6, w + 0.5, 9.1, 0.7, PURE)
    s.box(a - 0.5, 8.2, 0, b + 0.5, 8.9, z + 0.6, PURE), s.box(a - 0.75, 8.9, 0, b + 0.75, 9.1, z + 0.9, PURE)
    m = (a + b) / 2
    s.quad([(a - 0.3, 9.1, z + 0.5), (b + 0.3, 9.1, z + 0.5), (m, 11.7, z + 0.5)], PURE)
    gable(s, a - 0.3, b + 0.3, -3, z + 0.5, 9.1, 2.6, GREYTILE, PURE, 0.45), barge(s, a - 0.3, b + 0.3, z + 0.97, 9.1, 2.6, PURE, 0.45, 0.4)
    # Leaves in low relief on the gable.
    for k in range(7):
        x, e = m + (k - 3) * 0.75, 0.95 - abs(k - 3) * 0.2
        s.quad([(x - 0.28, 9.45, z + 0.53), (x + 0.28, 9.45, z + 0.53), (x + 0.12, 9.45 + e, z + 0.53), (x, 9.6 + e, z + 0.53), (x - 0.12, 9.45 + e, z + 0.53)], GRIT)
    s.box(0, 4.0, 0, w, 4.3, 1.5, PURE, "b")
    for k in range(int(w / 0.42)):
        x = k * 0.42
        s.spin([(0.05, 4.3), (0.11, 4.55), (0.05, 4.85), (0.05, 5.15)], IRON, x + 0.2, 1.35, 6)
    s.box(0, 5.15, 1.25, w, 5.27, 1.47, IRON)
    s.box(-0.4, 0, 7.6, w + 0.4, 0.4, 7.8, SOOT, "d")
    for k in range(int(w / 0.34)):
        s.box(k * 0.34, 0.2, 7.62, k * 0.34 + 0.22, 2.3, 7.7, IRON, "d")
    for x in (-0.5, w * 0.36, w + 0.1):
        s.box(x, 0, 7.45, x + 0.5, 2.7, 7.95, SOOT, "d")
    s.box(-0.6, 2.7, 6.4, w * 0.4, 2.95, 8.4, IRON), s.box(-0.5, 2.95, 6.6, w * 0.38, 3.6, 8.2, DARK)


def arch_hotel():
    """K38 to K42: brown stone, one great arched window under curved letters, a pale terrace in front."""
    STONES = [paint(c) for c in ("#8d6f63", "#82655a", "#967a6d", "#775b51")]
    BLUEINK = paint("#2f6f9f")
    h = house("arch-hotel", STONES[0], 14.0, side=STONES[1], roof=None)
    h.part, h.body = Shape(), Shape()
    s, w, d = h.part, h.long, 22.0
    r = random.Random(12)
    s.box(0, 0, -d, w, 13.4, 0, STONES[0], "d")
    c, half = w * 0.44, 6.6
    # The bay: straight sides, a round head that rises over the roof.
    n, z, spring, rise = 18, 1.3, 9.6, 6.3
    top = [(c + half * math.cos(math.pi * k / n), spring + rise * math.sin(math.pi * k / n)) for k in range(n + 1)]
    s.quad([(c - half, 0, z), (c + half, 0, z)] + [(x, y, z) for x, y in top], STONES[1])
    for (ax, ay), (bx, by) in zip(top, top[1:]):
        s.quad([(ax, ay, z), (ax, ay, -5), (bx, by, -5), (bx, by, z)], STONES[3])
    for x, turn in ((c - half, 1), (c + half, -1)):
        s.quad([(x, 0, -1), (x, 0, z), (x, spring, z), (x, spring, -1)][::turn], STONES[3])
    s.quad([(c + half, 0, -5), (c - half, 0, -5)] + [(x, y, -5) for x, y in top[::-1]], STONES[1])
    # Courses of long stones, on the bay and on the walls beside it.
    for j in range(46):
        y = 0.3 + j * 0.34
        reach = half if y < spring else half * math.sqrt(max(0, 1 - ((y + 0.3 - spring) / rise) ** 2))
        for x0, x1, o in ((c - reach, c + reach, z + 0.02), (0, c - half, 0.02), (c + half, w, 0.02)):
            if o < 1 and y > 13:
                continue
            x = x0 + r.uniform(0, 0.8)
            while x < x1 - 0.3:
                e = min(x1, x + r.uniform(0.7, 1.7))
                if r.random() < 0.5:
                    s.quad([(x, y, o), (e, y, o), (e, y + 0.3, o), (x, y + 0.3, o)], r.choice(STONES))
                x = e + r.uniform(0.05, 1.0)
    # The window: white bars, five lights across, narrower as it rises.
    w0, g0, g1 = 3.7, 4.6, 9.9
    arch = [(c + w0 * math.cos(math.pi * k / n), g1 + w0 * 1.02 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    wide = [(c + (w0 + 0.35) * math.cos(math.pi * k / n), g1 + (w0 * 1.02 + 0.35) * math.sin(math.pi * k / n)) for k in range(n + 1)]
    s.quad([(c - w0 - 0.35, g0 - 0.35, z + 0.05), (c + w0 + 0.35, g0 - 0.35, z + 0.05)] + [(x, y, z + 0.05) for x, y in wide], PURE)
    s.quad([(c - w0, g0, z + 0.07), (c + w0, g0, z + 0.07)] + [(x, y, z + 0.07) for x, y in arch], "glass")
    for k in range(-4, 5):
        x = c + k * w0 / 5
        y = g1 + 1.02 * math.sqrt(max(0, w0 * w0 - (x - c) ** 2))
        e = 0.09 if k % 2 else 0.05
        s.box(x - e, g0, z + 0.07, x + e, y, z + 0.13, PURE, "b")
    for y in (6.0, 7.4, 8.8, 10.2, 11.6):
        e = w0 if y < g1 else math.sqrt(max(0.1, w0 * w0 - ((y - g1) / 1.02) ** 2))
        s.box(c - e, y - 0.06, z + 0.07, c + e, y + 0.06, z + 0.12, PURE, "b")
    # The name stands on the arch.
    text = "HOTEL GAPURA INDAH"
    for k, ch in enumerate(text):
        if ch == " ":
            continue
        a = math.pi * (0.82 - 0.64 * k / (len(text) - 1))
        x, y = c + (half + 0.1) * math.cos(a), spring + (rise + 0.25) * math.sin(a)
        words(h, ch, 1.05, x, y, z + 0.1, BLUEINK)
        s.box(x - 0.03, y - 0.4, z - 0.05, x + 0.03, y + 0.2, z + 0.02, STEEL)
    # Plain walls beside it carry slim windows; lift houses stand behind.
    for x0, x1, m in ((0.6, c - half - 0.5, 1), (c + half + 0.5, w - 0.6, 3)):
        for k in range(m):
            for y in (4.6, 7.4, 10.2):
                x = x0 + (k + 0.5) * (x1 - x0) / m
                s.box(x - 0.55, y - 0.1, 0, x + 0.55, y + 1.7, 0.1, PURE, "b"), s.quad([(x - 0.45, y, 0.12), (x + 0.45, y, 0.12), (x + 0.45, y + 1.6, 0.12), (x - 0.45, y + 1.6, 0.12)], "glass")
    for x in (1.5, w - 4.5):
        s.box(x, 13.4, -6, x + 2.6, 16.2, -3, STONES[2], "d")
    s.box(-0.1, 13.2, -d, w + 0.1, 13.6, 0.15, STONES[3])
    # The terrace: a long white slab on posts, straw screens under it, a white rail.
    s.box(-1.0, 3.2, 0, w + 1.0, 3.75, 6.6, PURE)
    for k in range(9):
        x = -0.7 + k * (w + 1.1) / 8
        s.box(x, 0, 6.0, x + 0.28, 3.2, 6.28, PURE, "d")
    for k in range(8):
        x = -0.4 + k * (w + 1.1) / 8
        s.box(x, 2.2, 6.1, x + (w + 1.1) / 8 - 0.3, 3.2, 6.16, BEIGE), s.box(x, 0, 6.05, x + (w + 1.1) / 8 - 0.3, 0.95, 6.2, PURE, "d")
        for j in range(5):
            s.box(x + 0.2 + j * 0.5, 2.0 - 0.1 * (j % 2), 6.17, x + 0.55 + j * 0.5, 2.5, 6.2, SAND, "b")
    s.quad([(0, 0.05, 0.05), (w, 0.05, 0.05), (w, 3.1, 0.05), (0, 3.1, 0.05)], "glass-shop")


def tower_office():
    """K20, K32, K36, K38, K39: a long white wing, two floors, red hipped roof, green awnings, one bowed end."""
    h = house("tower-office", PURE, 8.0, side=PURE, roof=None)
    s, w, d = h.part, h.long, 17.0
    REDROOF, AWN = tiles("#8c4a3a"), paint("#3f8f7c")
    a = w
    h.windows(4.0, 10, 2.6, 1.7, 1.1, PURE, AWN, 3, (0.6,), y=0, x1=a), h.windows(4.0, 10, 2.8, 1.7, 1.0, PURE, STEEL, 3, (0.6,), y=4.0, x1=a)
    s.hip(5, -d, a + 0.4, 0.7, 8.2, 3.8, REDROOF, 1.2)
    # The bowed end: ribbon windows and white bands bent round.
    line = [(7.4 - 7.6 * math.sin(math.pi / 2 * k / 8), 3.4 * math.cos(math.pi / 2 * k / 8) if k < 8 else 0.0) for k in range(8, -1, -1)]
    line = line + [(9.5, 3.4), (9.5, 0)]
    for p, q in zip(line, line[1:]):
        put = plane(s, p, q)
        for y0, y1, mat, o in ((0, 1.0, PURE, 0), (1.0, 2.8, "glass", -0.05), (2.8, 5.0, PURE, 0), (5.0, 6.8, "glass", -0.05), (6.8, 8.4, PURE, 0), (3.6, 3.85, AWN, 0.06)):
            put(0, put.long, y0, y1, o, mat)
        for y in (1.0, 5.0):
            put(0, 0.07, y, y + 1.8, 0.02, PURE)
    s.quad([(x, 8.4, z) for x, z in line[:-1]] + [(9.5, 8.4, -2), (-0.2, 8.4, -2)], REDROOF)
    for y, reach in ((2.95, 1.6), (6.95, 1.2)):
        s.quad([(10, y - 0.55, reach), (a - 0.6, y - 0.55, reach), (a - 0.6, y, 0), (10, y, 0)], AWN), s.quad([(a - 0.6, y - 0.57, reach), (10, y - 0.57, reach), (10, y - 0.02, 0), (a - 0.6, y - 0.02, 0)], TEAL)
    fence(h, 0, w, 7.4, 3.0, 0.3, 1.5, PURE, AWN, (w * 0.4, w * 0.5), None)
    garden(h, 1, w * 0.38, 4.6, 6.6, 2), garden(h, w * 0.52, w - 1, 3.0, 6.6, 9)
    # The corner block with its tower (K17, K20, K26, K28): three floors, small windows in threes, a thin roof that reaches out.
    h = house("tower-block", PURE, 11.0, side=PURE, roof=None)
    s, w, d = h.part, h.long, 26.0
    BLUEISH, TIMBER, SLAT = paint("#2f7f96"), paint("#4a3a32"), paint("#e4e1d8")
    t0, t1 = 0.0, 4.4
    for part, x0, x1, n in ((h, t1, h.long, 3), (side_of(h, 1), 0, d, 5), (side_of(h, 3), 0, d - 4.4, 5)):
        p = part.part
        part.windows(3.5, n, (x1 - x0) / n * 0.86, 1.9, 0.75, PURE, PURE, 6, (0.5,), x0=x0, x1=x1, y=0)
        for y, tall in ((3.9, 1.3), (6.7, 1.5)):
            part.windows(3.4 if y < 5 else 3.6, n, min(2.5, (x1 - x0) / n * 0.62), tall, 0.9 if y > 5 else 0.6, PURE, TIMBER, 2, (0.7,), x0=x0, x1=x1, y=y - 0.4)
            for k in range(n):
                m = x0 + (k + 0.5) * (x1 - x0) / n
                p.box(m - 1.5, y + 2.15, 0, m + 1.5, y + 2.27, 0.45, PURE, "b")
                for j in range(3):
                    p.box(m - 1.1 + j * 0.78, y + 2.45, 0, m - 0.48 + j * 0.78, y + 2.78, 0.02, TIMBER, "b")
        p.box(x0 - (0 if part is h else 0.2), 3.35, 0, x1, 3.55, 1.7, SLAT)
        for k in range(int((x1 - x0) / 0.5)):
            p.box(x0 + k * 0.5, 0.1, 0.06, x0 + k * 0.5 + 0.03, 2.9, 0.09, PURE, "bd")
    s.box(t1 + 1.6, 3.7, 1.0, t1 + 7.4, 4.7, 1.12, BLUEISH), words(h, "KANTOR LISTRIK KOTA", 0.4, t1 + 4.5, 4.03, 1.14, PURE)
    s.box(-1.0, 10.95, -d - 1.0, w + 1.0, 11.12, 1.2, PURE), s.hip(-0.8, -d - 0.8, w + 0.8, 1.0, 11.12, 1.9, tiles("#7f5a48"), 0.1)
    # Two smooth cheeks, a strip of vents between them, a clock-like badge, masts.
    s.box(t0, 0, -4.4, t1, 21.2, 1.1, PURE, "d"), s.box(t0 - 0.12, 21.2, -4.5, t1 + 0.12, 21.45, 1.25, PURE)
    m = (t0 + t1) / 2
    s.box(m - 0.45, 6.0, 1.1, m + 0.45, 20.4, 1.13, GRIT, "b")
    for j in range(26):
        s.box(m - 0.4, 6.2 + j * 0.53, 1.13, m + 0.4, 6.44 + j * 0.53, 1.18, "glass" if j % 4 == 1 else SOOT, "b")
    disc(s, m, 18.4, 1.2, 0.55, YELLOW), disc(s, m, 18.4, 1.21, 0.36, BLUEISH)
    for x, high in ((m, 27.5), (m + 0.9, 25.0)):
        worn.pipe(s, [(x, 21.4, -1.5), (x, high, -1.5)], 0.05, IRON, 5), worn.pipe(s, [(x - 0.7, high - 1.2, -1.5), (x + 0.7, high - 1.2, -1.5)], 0.03, IRON, 4)


def tile_row():
    """K17, K21 to K25: a very old row under one long tile roof; a line of small panes, stained doors, paint on all of it."""
    old_row("tile-row", 8, 33, 8.4)
    old_row("tile-row-end", 3, 34, 7.0)
    old_row("tile-row-west", 6, 35, 9.0)


def old_row(name, n, seed, d):
    OLDWALL, DIRT, MINT = paint("#cbbf9f"), paint("#8a8272"), paint("#86a99a")
    h = house(name, OLDWALL, 5.0, side=OLDWALL, roof=None)
    s, w = h.part, h.long
    r = random.Random(seed)
    step = w / n
    for k in range(n):
        a, b = k * step, (k + 1) * step
        if k == 1:
            h.open(3.2, 1, OLDWALL, a, b, 0)
        elif k in (4, 5):
            h.folding(3.2, 1, "#86a99a", OLDWALL, a, b, 0)
        elif k == 7:
            h.folding(3.2, 1, "#8d3a34", OLDWALL, a, b, 0)
        else:
            h.shutters(3.2, 1, "#a9a493", OLDWALL, a, b, 0)
        if k != 1:
            graffiti(s, a + 0.4, b - 0.4, 0.5, 1.8, 0.05, r, r.choice(("#c9c7c0", "none", "#8fb3a8")), r.choice(("#2a2d30", "#3a5f58")))
        s.box(a, 0, 0, a + 0.35, 4.9, 0.14, OLDWALL, "bd")
    s.box(0, 3.15, 0, w, 3.4, 0.9, DIRT, "b"), s.box(0, 3.4, -0.2, w, 5.0, 0, OLDWALL, "d")
    for k in range(int(w / 0.62)):
        x = k * 0.62 + 0.15
        s.quad([(x, 3.75, 0.02), (x + 0.45, 3.75, 0.02), (x + 0.45, 4.55, 0.02), (x, 4.55, 0.02)], "glass" if k % 5 else DIRT)
    for k in range(int(w / 0.8)):
        s.box(k * 0.8, 4.7, 0, k * 0.8 + 0.12, 5.0, 0.7, WOOD, "b")
    gable(s, 0, w, -d, 0.3, 5.0, 3.4, tiles("#6f5a48"), OLDWALL, 0.6, "x")
    for x in (0.1, w - 0.4):
        # Stepped ends that rise above the roof.
        for j in range(5):
            s.box(x, 4.8, -d / 2 - (5 - j) * d / 10, x + 0.3, 5.9 + j * 0.75, -d / 2 + (5 - j) * d / 10, OLDWALL, "d")


def corner_bank():
    """K29, K30: white and square, two floors of glass behind frames, a tall board on a blue post, a round clock in flowers."""
    h = house("corner-bank", PURE, 8.4, side=PURE, roof=None)
    s, w = h.part, h.long
    h.shopfront(3.9, 4, STEEL, PURE, y=0), h.windows(4.5, 5, w / 5 - 0.5, 2.7, 0.6, PURE, STEEL, 3, (0.7,), y=3.9)
    s.box(-0.3, 3.7, 0, w + 0.3, 4.3, 1.4, PURE), s.box(-0.2, 8.4, -12.2, w + 0.2, 8.8, 0.5, PURE), s.box(0, 8.3, -12, w, 8.4, 0, GRIT)
    s.box(w * 0.1, 0, 0, w * 0.1 + 0.8, 9.6, 1.0, PURE, "d"), s.box(w * 0.55, 0, 0, w * 0.55 + 0.8, 9.6, 1.0, PURE, "d"), s.box(w * 0.1, 9.0, 0.1, w * 0.55 + 0.8, 9.6, 0.9, PURE)
    s.box(w * 0.18, 3.75, 1.4, w * 0.5, 4.25, 1.45, DEEPBLUE, "b"), words(h, "BANK NIAGA RAYA", 0.34, w * 0.34, 3.86, 1.47, PURE)
    g = PLAN["totem"]
    h = standing(xy(g), g["facing"], "site")
    h.box(-0.3, 0, -0.3, 0.3, 6.2, 0.3, DEEPBLUE, "d").box(-2.0, 6.0, -0.3, 2.0, 14.5, 0.3, PURE).box(-1.9, 6.1, 0.3, 1.9, 9.6, 0.34, RED, "b").box(-1.9, 6.1, -0.34, 1.9, 9.6, -0.3, RED, "f")
    words(h, "RUANG", 0.75, 0, 8.4, 0.36, PURE), words(h, "IKLAN", 0.85, 0, 7.2, 0.36, PURE), words(h, "KOTA", 0.9, 0, 12.2, 0.34, IRON), words(h, "MALANG", 0.75, 0, 11.0, 0.34, RED)
    g = PLAN["clock"]
    h = standing(xy(g), 0, "site")
    s = h.part
    for k in range(20):
        t0, t1 = 2 * math.pi * k / 20, 2 * math.pi * (k + 1) / 20
        put = plane(s, (3.0 * math.cos(-t0), 3.0 * math.sin(-t0) * -1), (3.0 * math.cos(-t1), 3.0 * math.sin(-t1) * -1))
        mat = BLACK if k % 2 else PURE
        s.quad([(3.0 * math.sin(t0), 0, 3.0 * math.cos(t0)), (3.0 * math.sin(t1), 0, 3.0 * math.cos(t1)), (3.0 * math.sin(t1), 0.35, 3.0 * math.cos(t1)), (3.0 * math.sin(t0), 0.35, 3.0 * math.cos(t0))], mat)
    s.quad([(2.95 * math.sin(2 * math.pi * k / 20), 0.36, 2.95 * math.cos(2 * math.pi * k / 20)) for k in range(20)], HEDGE)
    r = random.Random(3)
    for k in range(22):
        t, e = r.uniform(0, 6.28), r.uniform(0.9, 2.6)
        h.plant(r.choice(("shrub", "croton", "bush")), e * math.sin(t), 0.35, e * math.cos(t), r.uniform(0.4, 0.75), plants.MIXED)
    # Four steel legs, a drum with a face on each side, two lamps on curved arms.
    for x in (-0.4, 0.4):
        for z in (-0.4, 0.4):
            worn.pipe(s, [(x * 1.7, 0.3, z * 1.7), (x, 3.4, z)], 0.06, STEEL, 5)
    s.box(-0.5, 3.4, -0.5, 0.5, 3.5, 0.5, STEEL), s.spin([(0, 3.5), (0.62, 3.6), (0.62, 4.5), (0, 4.7)], PURE, 0, 0, 14)
    disc(s, 0, 4.05, 0.64, 0.4, IRON), disc(s, 0, 4.05, 0.65, 0.35, PURE)
    worn.pipe(s, [(0, 4.6, 0), (0, 8.6, 0)], 0.09, STEEL, 6)
    for e in (-1, 1):
        worn.pipe(s, [(0, 8.4, 0), (e * 0.7, 9.2, 0), (e * 1.8, 9.5, 0)], 0.05, STEEL, 5), s.box(min(e * 1.7, e * 2.5), 9.42, -0.16, max(e * 1.7, e * 2.5), 9.56, 0.16, STEEL), s.box(min(e * 1.8, e * 2.4), 9.38, -0.12, max(e * 1.8, e * 2.4), 9.42, 0.12, "bulb")


def sofa_shop():
    """K72, K73: a box of dark ribbed iron over a showroom of sofas."""
    RIBS = paint("#3a2a2c")
    h = house("sofa-shop", RIBS, 1.0, side=RIBS, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w = h.part, h.long
    r = random.Random(4)
    s.box(0, 0, -14, w, 10.8, 0, RIBS, "d")
    for k in range(int(w / 0.32)):
        s.box(k * 0.32, 4.6, 0, k * 0.32 + 0.16, 10.8, 0.1, DARK, "bd")
    s.box(-0.1, 3.4, 0, w + 0.1, 4.7, 1.0, GRIT, "b"), words(h, "SOFA KENCANA", 0.66, w / 2, 3.72, 1.02, paint("#3f7fc0"))
    s.box(w * 0.2, 6.1, 0.1, w * 0.7, 7.2, 0.7, PURE)
    s.quad([(0.4, 0.2, 0.03), (w - 0.4, 0.2, 0.03), (w - 0.4, 3.2, 0.03), (0.4, 3.2, 0.03)], "glass-shop")
    for k in range(4):
        x = 0.7 + k * (w - 1.4) / 4
        s.box(x, 0.25, 0.05, x + 2.0, 0.7, 0.12, r.choice(CARTON), "b"), s.box(x, 0.7, 0.05, x + 2.0, 1.15, 0.09, r.choice(CARTON), "b"), s.box(x - 0.3, 0.2, 0.03, x - 0.22, 3.2, 0.14, PURE, "b")


def green_glass():
    """K73, K76: green panes that lean over the pavement on a steel frame; orange iron shutters below, brick piers."""
    BRICKY, EMBER = paint("#94573f"), paint("#c4512c")
    h = house("green-glass", GRIT, 1.0, side=paint("#7f8f86"), roof=None)
    h.part, h.body = Shape(), Shape()
    s, w = h.part, h.long
    r = random.Random(6)
    s.box(0, 0, -13, w, 9.6, 0, paint("#7f8f86"), "fd")
    h.folding(3.6, 4, "#c4512c", BRICKY, y=0)
    for k in range(5):
        x = min(w - 0.5, k * w / 4 - (0.25 if k else 0))
        s.box(x, 0, 0, x + 0.5, 3.6, 0.3, BRICKY, "bd")
    graffiti(s, w * 0.3, w * 0.46, 0.5, 2.4, 0.13, r, "none")
    y0, y1, o0, o1 = 3.7, 9.6, 0.7, 1.7
    for i in range(9):
        for j in range(4):
            v0, v1 = j / 4, (j + 1) / 4
            p = lambda x, v, e=0.0: (x, y0 + (y1 - y0) * v, o0 + (o1 - o0) * v + e)
            a, b = i * w / 9, (i + 1) * w / 9
            s.quad([p(a, v0), p(b, v0), p(b, v1), p(a, v1)], "glass" if r.random() < 0.12 else (SEA, SEA2)[(i * 3 + j) % 2])
            s.quad([p(a - 0.03, v0, 0.03), p(a + 0.03, v0, 0.03), p(a + 0.03, v1, 0.03), p(a - 0.03, v1, 0.03)], TEAL), s.quad([p(a, v0 - 0.006, 0.03), p(b, v0 - 0.006, 0.03), p(b, v0 + 0.006, 0.03), p(a, v0 + 0.006, 0.03)], TEAL)
    for x, turn in ((0, 1), (w, -1)):
        s.quad([(x, y0, 0), (x, y0, o0), (x, y1, o1), (x, y1, 0)][::turn], SEA)
    f = side_of(h, 3)
    for j in range(13):
        f.box(0, 0.05 + j * 0.24, 0, f.long, 0.24 + j * 0.24, 0.04, BRICKY, "b")
    f.box(0, 3.2, 0, f.long, 9.6, 0.05, PURE, "b"), f.box(f.long * 0.3, 3.4, 0.05, f.long * 0.95, 5.0, 0.12, paint("#cfe2ee"), "b")
    words(f, "KURSUS PIJAT REFLEKSI", 0.42, f.long * 0.62, 4.0, 0.13, DEEPBLUE), words(f, "BIOSKOP LAWAS", 0.6, f.long * 0.55, 6.6, 0.07, paint("#b98f86"))
    s.box(0, 3.5, 0, w, 3.72, o0 + 0.05, SOOT, "b"), s.box(-0.1, 9.6, -13, w + 0.1, 9.85, o1 + 0.1, TEAL)


def scallop_house():
    """K61, K66: a cream house under old tiles, a car port at one end; the wall in front dips in arcs filled with bars."""
    CREAM, OCHRE = paint("#e4d6ae"), paint("#c59a55")
    h = house("scallop-house", CREAM, 3.4, side=CREAM, roof=None)
    s, w = h.part, h.long
    h.blank(3.4, OCHRE, 0, 4.6, 0), h.windows(3.4, 3, 1.9, 1.5, 0.9, CREAM, REDBROWN, 3, (0.7,), x0=4.6, y=0)
    s.hip(-0.7, -11, w + 0.7, 0.8, 3.4, 3.3, tiles("#8b5a45"), 0.2)
    s.box(-0.2, 2.75, 0, 5.0, 2.95, 3.4, OCHRE), s.box(4.8, 0, 3.0, 5.0, 2.75, 3.2, CREAM, "d")
    s.quad([(0.4, 0.05, 0.03), (4.2, 0.05, 0.03), (4.2, 2.6, 0.03), (0.4, 2.6, 0.03)], paint("#6d4a34"))
    a, b = (xy(p) for p in PLAN["scallop"])
    f = between(a, b, "site")
    s, r, n = f.part, random.Random(2), max(1, round(f.long / 3.1))
    step = f.long / n
    for k in range(n + 1):
        x = k * step
        s.box(x - 0.2, 0, -0.2, x + 0.2, 1.85, 0.2, PURE, "d"), s.box(x - 0.26, 1.85, -0.26, x + 0.26, 1.97, 0.26, BEIGE)
    for k in range(n):
        x0, x1, m = k * step + 0.2, (k + 1) * step - 0.2, 12
        top = lambda x: 1.45 - 0.72 * math.sin(math.pi * (x - x0) / (x1 - x0))
        for i in range(m):
            p, q = x0 + (x1 - x0) * i / m, x0 + (x1 - x0) * (i + 1) / m
            for z, turn in ((0.1, 1), (-0.1, -1)):
                s.quad([(p, 0, z), (q, 0, z), (q, top(q), z), (p, top(p), z)][::turn], PURE if i % 5 else BEIGE)
            s.quad([(p, top(p), 0.1), (q, top(q), 0.1), (q, top(q), -0.1), (p, top(p), -0.1)], GRIT)
            for x in (p, (p + q) / 2):
                s.box(x - 0.012, top(x), -0.012, x + 0.012, 1.7, 0.012, STEEL, "td")
        s.box(x0, 1.68, -0.02, x1, 1.73, 0.02, STEEL)
    for k in range(int(f.long / 1.7)):
        f.plant(r.choice(("bush", "shrub", "croton")), 0.8 + k * 1.7, 0, r.uniform(-2.4, -0.8), r.uniform(0.7, 1.4), plants.GREEN)


def pink_cafe():
    """K60, K61, K67, K69: a dark low coffee place under sheets of zinc, behind pickets in pink and white."""
    h = house("pink-cafe", DARK, 3.0, side=SOOT, roof=None)
    s, w, r = h.part, h.long, random.Random(8)
    h.open(3.0, 3, REDBROWN, 0, w, 0)
    s.quad([(-0.4, 2.55, 4.4), (w + 0.4, 2.55, 4.4), (w + 0.4, 3.9, -8), (-0.4, 3.9, -8)], REDBROWN), s.quad([(w + 0.4, 2.5, 4.4), (-0.4, 2.5, 4.4), (-0.4, 3.85, -8), (w + 0.4, 3.85, -8)], SOOT)
    for k in range(int(w / 0.5)):
        s.quad([(k * 0.5, 2.57, 4.4), (k * 0.5 + 0.12, 2.57, 4.4), (k * 0.5 + 0.12, 3.92, -8), (k * 0.5, 3.92, -8)], paint("#7f4a38"))
    for k in range(4):
        x = k * (w - 0.12) / 3
        s.box(x, 0, 4.2, x + 0.12, 2.55, 4.32, REDBROWN, "d")
    # Tables of planks with stools; lamps on a string.
    for k in range(4):
        x, z = 1.1 + k * (w - 2.2) / 3, 1.6 + (k % 2) * 1.3
        s.box(x - 0.4, 0.68, z - 0.4, x + 0.4, 0.74, z + 0.4, SAND), s.box(x - 0.05, 0, z - 0.05, x + 0.05, 0.68, z + 0.05, IRON, "td")
        for e in (-0.75, 0.75):
            s.box(x + e - 0.17, 0, z - 0.17, x + e + 0.17, 0.44, z + 0.17, r.choice((RED, SAND, TEAL)), "d")
        s.box(x - 0.07, 2.2, 2.6, x + 0.07, 2.36, 2.74, "bulb")
    a, b = (xy(p) for p in PLAN["pickets"])
    f = between(a, b, "site")
    s, x, k = f.part, 0.0, 0
    ROSE, FADED = paint("#c98aa8"), paint("#ded6d4")
    while x < f.long - 0.1:
        high = 1.25 + r.uniform(-0.05, 0.05)
        q = [(x, 0.08, 0.03), (x + 0.12, 0.08, 0.03), (x + 0.12 + r.uniform(-0.02, 0.02), high, 0.03), (x + r.uniform(-0.02, 0.02), high, 0.03)]
        s.quad(q, ROSE if k % 2 else FADED), s.quad([(u, v, 0.0) for u, v, _ in q[::-1]], FADED if k % 2 else ROSE)
        x, k = x + 0.185, k + 1
    for y in (0.3, 0.95):
        s.box(0, y, -0.06, f.long, y + 0.07, 0, REDBROWN)
    words(f, "KOPI SENJA", 0.36, f.long * 0.42, 0.62, 0.06, YELLOW)


def showroom():
    """K71: long panes under a white slab, a tinted band above, a plain gable behind."""
    TINT, PLAIN = paint("#46606a", 0.1, 0.25), paint("#d8d8d3")
    h = house("showroom", PLAIN, 1.0, side=GRIT, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w = h.part, h.long
    s.box(0, 0, -14, w, 7.4, 0, PLAIN, "d"), gable(s, 0, w, -14, -0.4, 7.4, 2.0, GREYTILE, PLAIN)
    s.quad([(0.3, 0.3, 0.03), (w - 0.3, 0.3, 0.03), (w - 0.3, 3.2, 0.03), (0.3, 3.2, 0.03)], "glass-shop"), s.box(0, 0, 0, w, 0.3, 0.6, SOOT, "d")
    for k in range(6):
        x = 0.25 + k * (w - 0.6) / 5
        s.box(x, 0.3, 0, x + 0.1, 3.2, 0.12, PURE, "bd")
    s.box(w * 0.6, 0.3, 0.05, w * 0.6 + 0.14, 2.7, 0.2, paint("#2f63c0")), s.box(w * 0.6 + 1.7, 0.3, 0.05, w * 0.6 + 1.84, 2.7, 0.2, paint("#2f63c0")), s.box(w * 0.6, 2.6, 0.05, w * 0.6 + 1.84, 2.75, 0.2, paint("#2f63c0"))
    s.box(-0.1, 3.2, 0, w + 0.1, 4.0, 1.9, PURE)
    s.quad([(0.3, 4.2, 0.03), (w * 0.62, 4.2, 0.03), (w * 0.62, 6.6, 0.03), (0.3, 6.6, 0.03)], TINT)
    for k in range(7):
        x = 0.3 + k * (w * 0.62 - 0.3) / 6
        s.box(x, 4.2, 0.03, x + 0.05, 6.6, 0.09, IRON, "b")
    s.box(0.3, 5.0, 0.03, w * 0.62, 5.06, 0.09, IRON, "b"), s.box(0, 6.6, 0, w, 7.5, 0.7, PURE)
    s.quad([(w * 0.66, 4.1, 0.03), (w - 0.4, 4.1, 0.03), (w - 0.4, 6.5, 0.03), (w * 0.66, 6.5, 0.03)], "glass")
    for k in range(9):
        x = w * 0.63 + k * (w * 0.36) / 8
        s.box(x, 4.0, 1.78, x + 0.03, 4.95, 1.81, STEEL, "td")
    s.box(w * 0.63, 4.93, 1.76, w, 5.0, 1.83, STEEL)
    for k in range(int(w / 0.9)):
        h.plant("shrub", 0.5 + k * 0.9, 0.3, 0.35, 0.45, plants.GREEN)


def scroll_shop():
    """K75, K77: a pale panel with black curls, walls of split stone, a tall purple panel with vines in white."""
    LILAC, VIOLET = paint("#d9d3df"), paint("#7a3569")
    STONES = [paint(c) for c in ("#a59a84", "#93897a", "#b5ab95", "#857c6d")]
    h = house("scroll-shop", STONES[1], 1.0, side=STONES[1], roof=None)
    h.part, h.body = Shape(), Shape()
    s, w, r = h.part, h.long, random.Random(21)
    s.box(0, 0, -14, w, 7.6, 0, STONES[1], "d")
    y = 0.0
    while y < 7.5:
        x = 0.0
        while x < w:
            e = min(w, x + r.uniform(0.35, 1.0))
            s.box(x + 0.01, y + 0.01, 0, e - 0.01, min(7.6, y + 0.27), r.uniform(0.03, 0.09), r.choice(STONES), "bd")
            x = e
        y += 0.28
    p0, p1 = w * 0.07, w * 0.55
    s.box(p0, 3.5, 0, p1, 7.4, 0.28, LILAC, "b"), s.box(p0, 6.9, 0.28, p1, 7.4, 0.32, paint("#a99bb8"), "b")

    def curl(cx, cy, size, turn, wide, colour, z):
        line = [(cx + turn * size * (1 - i / 22) * math.cos(0.6 + i * 0.36), cy + size * (1 - i / 22) * math.sin(0.6 + i * 0.36)) for i in range(19)]
        ribbon(s, line, z, wide, colour)
    for cx, cy, size, turn in ((p0 + 1.0, 5.6, 0.75, 1), (p0 + 2.3, 5.9, 0.6, -1), (p0 + 3.3, 5.5, 0.8, 1), (p0 + 4.5, 5.9, 0.6, -1), (p0 + 1.7, 5.0, 0.4, -1), (p0 + 4.1, 4.9, 0.45, 1)):
        if cx + size < p1:
            curl(cx, cy, size, turn, 0.13, BLACK, 0.3)
    words(h, "STUDIO RONA", 0.42, (p0 + p1) / 2, 3.72, 0.3, IRON)
    v0, v1 = w * 0.68, w * 0.86
    s.box(v0, 0.5, 0, v1, 7.0, 0.16, VIOLET, "b")
    for k in range(3):
        x = v0 + (k + 0.5) * (v1 - v0) / 3
        ribbon(s, [(x + 0.12 * math.sin(i * 0.8 + k), 0.7 + i * 0.4) for i in range(15)], 0.17, 0.035, PURE)
        for i in range(7):
            curl(x + (0.16 if i % 2 else -0.16), 1.2 + i * 0.8, 0.15, 1 if i % 2 else -1, 0.03, PURE, 0.175)
    s.box(0, 3.1, 0, p1 + 0.4, 3.3, 1.3, PURE), s.quad([(p0, 0.3, 0.1), (p1, 0.3, 0.1), (p1, 3.0, 0.1), (p0, 3.0, 0.1)], "glass-shop")
    for k in range(5):
        x = p0 + k * (p1 - p0 - 0.1) / 4
        s.box(x, 0, 0.1, x + 0.1, 3.1, 0.18, STEEL, "bd")
    s.box(-0.05, 7.6, -14, w + 0.05, 7.75, 0.15, GRIT)


def lot_fence():
    """K72, K74: leaves of dark iron before an empty lot; and the gates beside it: an alley's (K70), a yard's (K64)."""
    a, b = (xy(p) for p in PLAN["lot"])
    h = between(a, b, "site")
    s, r = h.part, random.Random(3)
    n = max(1, round(h.long / 1.9))
    for k in range(n):
        x0, x1 = k * h.long / n, (k + 1) * h.long / n
        s.box(x0 + 0.02, 0.12, -0.04, x1 - 0.02, 2.0, 0.0, DARK, "")
        for j in range(9):
            x = x0 + 0.06 + j * (x1 - x0 - 0.12) / 8
            s.box(x - 0.015, 0.14, 0, x + 0.015, 1.98, 0.035, IRON, "bd")
        for y in (0.12, 1.94):
            s.box(x0, y, 0, x1, y + 0.07, 0.05, SOOT, "b")
        if k in (1, 4):
            s.box(x0 + 0.5, 1.2, 0.04, x1 - 0.5, 1.75, 0.055, PURE, "b"), disc(s, x0 + 0.8, 1.48, 0.06, 0.17, RED, 12), s.box(x0 + 1.05, 1.4, 0.055, x1 - 0.55, 1.6, 0.06, RED, "b")
    s.box(0, 0, 0.0, h.long, 0.12, 0.5, PALEWALL, "d")
    for _ in range(26):
        h.plant(r.choice(("shrub", "bush", "croton")), r.uniform(0.5, h.long - 0.5), 0, r.uniform(-11, -0.8), r.uniform(0.6, 1.5), plants.GREEN)
    g = PLAN["alley"]
    h = standing(xy(g), g["facing"], "site")
    s, half = h.part, g["width"] / 2
    for x in (-half, half):
        s.box(x - 0.3, 0, -0.3, x + 0.3, 3.4, 0.3, PURE, "d")
        for j in range(4):
            s.box(x - 0.32, 0.5 + j * 0.75, -0.32, x + 0.32, 0.85 + j * 0.75, 0.32, SOOT, "")
    s.box(-half - 0.4, 3.4, -0.45, half + 0.4, 3.65, 0.45, PURE), s.box(-half + 0.3, 2.9, -0.05, half - 0.3, 3.3, 0.05, SOOT), words(h, "GANG SATU", 0.26, 0, 2.98, 0.07, PURE)
    a, b = (xy(p) for p in PLAN["yard"])
    h = between(a, b, "site")
    s, w = h.part, h.long
    s.box(w - 1.1, 0, -0.5, w - 0.05, 3.3, 0.0, GRIT, "d"), graffiti(s, w - 1.05, w - 0.1, 1.2, 2.2, 0.01, r, "none", "#a8352c"), s.box(0.05, 0, -0.4, 0.45, 3.5, 0.0, SOOT, "d")
    s.quad([(0.45, 0.1, -0.2), (w - 1.1, 0.1, -0.2), (w - 1.1, 2.7, -0.2), (0.45, 2.7, -0.2)], DARK), s.quad([(w - 1.1, 0.1, -0.22), (0.45, 0.1, -0.22), (0.45, 2.7, -0.22), (w - 1.1, 2.7, -0.22)], DARK)
    for k in range(12):
        x = 0.5 + k * (w - 1.7) / 11
        s.box(x, 0.1, -0.2, x + 0.04, 2.7, -0.15, SOOT, "bd")
    for y in (3.3, 3.75):
        s.box(0.1, y, -0.25, w, y + 0.09, -0.13, REDBROWN)
    for k in range(int(w / 0.28)):
        worn.pipe(s, [(0.2 + k * 0.28 + 0.2 * math.sin(t * 0.9), 4.1 + 0.27 * math.cos(t * 0.9), -0.19 + 0.1 * math.sin(t * 0.45)) for t in range(8)], 0.012, STEEL, 3)


def balcony_house():
    """K77, K78: two floors with a swelling balcony, yellow scallops above, orange doors; a painted flank."""
    ROSE, LEMON, EMBER = paint("#c99a90"), paint("#d9b84a"), paint("#c4512c")
    h = house("balcony-house", PURE, 1.0, side=GRIT, roof=None)
    h.part, h.body = Shape(), Shape()
    s, w = h.part, h.long
    s.box(0, 0, -12, w, 8.2, 0, PURE, "d")
    m0, m1 = w * 0.3, w * 0.94
    # Ground: a shop with glass between two orange shutters, green shutters beside it.
    s.quad([(m0 + 1.2, 0.1, 0.03), (m1 - 1.2, 0.1, 0.03), (m1 - 1.2, 2.9, 0.03), (m0 + 1.2, 2.9, 0.03)], "glass-shop")
    for x0, x1, c in ((m0, m0 + 1.2, EMBER), (m1 - 1.2, m1, EMBER), (0.3, m0 - 0.3, TEAL)):
        s.box(x0, 0.05, 0, x1, 2.95, 0.1, c, "bd")
        for j in range(int((x1 - x0) / 0.15)):
            s.box(x0 + j * 0.15, 0.05, 0.1, x0 + j * 0.15 + 0.05, 2.95, 0.14, c, "bd")
    s.box(m0 + 1.3, 1.9, 0.05, m1 - 1.3, 2.6, 0.07, RED, "b")
    # Upstairs: arched doors behind the balcony, three casements on the left.
    for x in (m0 + 1.5, (m0 + m1) / 2, m1 - 1.5):
        arched(s, x, 4.1, 0.55, 2.6, 0, "glass", LEMON, 0.16)
    for k in range(2):
        x = 0.35 + k * (m0 - 0.5) / 2
        s.box(x, 4.7, 0, x + 1.0, 6.5, 0.08, DARK, "b"), s.quad([(x + 0.08, 4.8, 0.09), (x + 0.92, 4.8, 0.09), (x + 0.92, 6.4, 0.09), (x + 0.08, 6.4, 0.09)], "glass")
    n = 12
    bow = lambda k, out: (m0 + (m1 - m0) * k / n, out * (0.45 + 0.55 * math.sin(math.pi * k / n)))
    for y0, y1, out, tone in ((3.3, 3.75, 1.7, ROSE), (3.75, 3.95, 1.9, LEMON), (4.7, 4.85, 1.85, LEMON), (7.0, 7.35, 1.9, LEMON), (7.35, 7.55, 2.1, PURE), (8.35, 8.55, 1.75, LEMON)):
        for k in range(n):
            p, q = bow(k, out), bow(k + 1, out)
            s.quad([(p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), (p[0], y1, p[1])], tone)
            for y, turn in ((y1, 1), (y0, -1)):
                s.quad([(p[0], y, p[1]), (q[0], y, q[1]), (q[0], y, 0), (p[0], y, 0)][::turn], tone)
        for k, turn in ((0, -1), (n, 1)):
            p = bow(k, out)
            s.quad([(p[0], y0, p[1]), (p[0], y0, 0), (p[0], y1, 0), (p[0], y1, p[1])][::turn], tone)
    for k in range(n * 2 + 1):
        x, z = bow(k / 2, 1.78)
        s.spin([(0.05, 3.95), (0.1, 4.2), (0.05, 4.45), (0.05, 4.7)], ROSE, x, z, 6)
        x, z = bow(k / 2, 1.65)
        s.box(x - 0.1, 7.55, z - 0.08, x + 0.1, 8.35, z + 0.06, LEMON if k % 2 else PURE, "td")
    s.box(-0.05, 8.2, -12, w + 0.05, 8.5, 0.05, GRIT)
    f = side_of(h, 1)
    r = random.Random(14)
    graffiti(f.part, 1.0, 5.0, 1.0, 2.6, 0.05, r, "none", "#4a5560"), graffiti(f.part, 6.5, 9.2, 0.8, 3.0, 0.05, r, "#d9672f"), graffiti(f.part, 9.8, 11.4, 3.6, 5.0, 0.05, r, "none")
    # The yard between: a white back wall with an orange door, a small house under red tiles.
    h = house("court-house", PURE, 3.0, side=PURE, roof=None)
    s, w = h.part, h.long
    s.hip(w * 0.45, -6, w + 0.3, 0.5, 3.0, 2.0, tiles("#b0483a"), 0.3)
    s.box(0.5, 0.05, 0, 3.6, 2.5, 0.08, EMBER, "b"), h.windows(3.0, 1, 1.4, 1.3, 1.0, PURE, STEEL, 3, (0.7,), x0=w * 0.5, y=0)
    for x in (1.5, 2.55):
        s.box(x, 0.1, 0.08, x + 0.05, 2.5, 0.12, REDBROWN, "b")
    h.plant("bush", 4.4, 0, 0.5, 1.2, plants.GREEN)


for _name, _make in {"scallop-house": scallop_house, "pink-cafe": pink_cafe, "showroom": showroom, "scroll-shop": scroll_shop, "lot": lot_fence, "balcony-house": balcony_house}.items():
    MAKE[_name] = _make

def tiled_shed():
    """K85, K90: a long low wall full of paint and red cloth, brick showing through, one worn tile roof; a small terrace house at its end."""
    OLD, CLAY = paint("#d9d3c6"), paint("#a5654a")
    h = house("tiled-shed", OLD, 3.3, side=OLD, roof=None)
    s, w, d = h.part, h.long, 8.0
    r = random.Random(85)
    a = 3.4
    s.box(a, 0, -0.2, w, 3.3, 0, OLD, "d"), gable(s, a, w, -d, 0.4, 3.3, 2.4, tiles("#8d5a43"), OLD, 0.6, "x")
    for k in range(9):
        x, y = r.uniform(a, w - 1.6), r.uniform(0.05, 0.7)
        s.box(x, y, 0, x + r.uniform(0.5, 1.5), y + r.uniform(0.2, 0.55), 0.012, CLAY, "b")
    graffiti(s, a + 0.8, a + 5.2, 0.55, 2.1, 0.03, r, "#d6d3cb", "#26282c"), graffiti(s, a + 6.0, w - 0.5, 0.5, 2.0, 0.03, r, "none", "#26282c")
    x = a + 0.3
    while x < w - 1.5:
        e = min(w - 0.2, x + r.uniform(2.4, 3.4))
        s.quad([(x, 2.25, 0.16), (e, 2.3, 0.16), (e, 3.1, 0.07), (x, 3.12, 0.07)], RED), words(h, r.choice(("KOPI", "TEH POCI", "RASA ASLI")), 0.42, (x + e) / 2, 2.48, 0.18, YELLOW)
        x = e + 0.12
    # The terrace house: brown wood below, a cage of bars and a loggia above.
    s.box(0, 0, -6, a, 6.0, 0, SAND, "d"), s.box(0.4, 0, 0, a - 0.5, 2.4, 0.06, REDBROWN, "b"), s.box(-0.2, 2.7, 0, a + 0.1, 2.9, 1.1, SAND)
    s.box(0.4, 3.1, 0, a - 0.4, 5.2, 0.02, SOOT, "b")
    for k in range(9):
        s.box(0.4 + k * (a - 0.84) / 8, 3.1, 0.03, 0.44 + k * (a - 0.84) / 8, 5.2, 0.07, REDBROWN, "b")
    for k in range(12):
        s.box(-0.1 + k * a / 11, 6.0, 0.0, -0.06 + k * a / 11, 7.0, 0.04, CLAY)
    s.box(-0.1, 6.95, 0, a + 0.1, 7.02, 0.05, CLAY)


def oil_workshop():
    """K84, K90: a red shed hung with cloths, a board as long as the front, drums, tyres, a tall frame behind."""
    CLOTH = paint("#d2453a")
    h = house("oil-workshop", REDBROWN, 3.2, side=REDBROWN, roof=None)
    s, w, d = h.part, h.long, 9.0
    r = random.Random(84)
    h.open(3.0, 2, RED, 0, w * 0.62, 0), h.shutters(3.0, 1, "#a8382f", RED, w * 0.62, w, 0)
    s.quad([(-0.2, 3.3, -d), (w + 0.2, 3.3, -d), (w + 0.2, 3.0, 2.4), (-0.2, 3.0, 2.4)][::-1], TIN2), s.quad([(-0.2, 3.28, -d), (w + 0.2, 3.28, -d), (w + 0.2, 2.98, 2.4), (-0.2, 2.98, 2.4)], SOOT)
    for k in range(4):
        x = k * (w - 0.1) / 3
        s.box(x, 0, 2.25, x + 0.1, 3.0, 2.35, CLOTH)
    s.box(0, 3.05, 2.3, w, 4.7, 2.45, PURE), s.box(0.1, 3.15, 2.45, w * 0.46, 4.6, 2.47, CLOTH, "b"), s.box(w * 0.46, 3.15, 2.45, w - 0.1, 4.6, 2.47, paint("#b52f2a"), "b")
    words(h, "BENGKEL", 0.5, w * 0.23, 3.98, 2.49, PURE), words(h, "KARYA MOTOR", 0.5, w * 0.23, 3.36, 2.49, PURE), words(h, "OLI ASLI", 0.62, w * 0.73, 3.66, 2.49, PURE)
    x = 0.3
    while x < w - 1.4:
        e = x + r.uniform(1.6, 2.6)
        s.quad([(x, r.uniform(2.0, 2.3), 2.3), (e, r.uniform(2.0, 2.3), 2.3), (e, 2.95, 2.36), (x, 2.95, 2.36)], r.choice((RED, CLOTH, DEEPBLUE, YELLOW))), s.quad([(e, 2.2, 2.28), (x, 2.2, 2.28), (x, 2.95, 2.34), (e, 2.95, 2.34)], GRIT)
        x = e + 0.15
    for k in range(5):
        x = w * 0.66 + k * 0.72
        if x < w - 0.3:
            s.spin([(0, 0), (0.29, 0), (0.29, 0.86), (0, 0.86)], (DEEPBLUE, RED, IRON)[k % 3], x, 0.7, 12)
    for k in range(4):
        s.spin([(0.18, k * 0.2), (0.32, k * 0.2), (0.32, k * 0.2 + 0.18), (0.18, k * 0.2 + 0.18)], SOOT, w * 0.58, 1.4, 14)
    # The bare frame of a board, high on two legs.
    for x in (w - 2.6, w - 0.4):
        s.box(x, 3, -2, x + 0.16, 12.5, -1.84, IRON)
    for j in range(8):
        s.box(w - 2.7, 7.4 + j * 0.7, -1.9, w - 0.1, 7.46 + j * 0.7, -1.82, IRON)
    for j in range(5):
        s.box(w - 2.7 + j * 0.62, 7.4, -1.82, w - 2.64 + j * 0.62, 12.4, -1.76, IRON)


def raw_tower():
    """K84, K86, K91, K95: bare concrete on its sides, four floors, balconies in yellow and white at the front."""
    h = house("raw-tower", CONCRETE, 13.6, side=CONCRETE, roof=None)
    s, w = h.part, h.long
    LEM = paint("#d9c445")
    h.shutters(3.4, 3, "#8f9290", PALEWALL, y=0)
    for f in range(3):
        y = 3.4 + f * 3.4
        h.windows(3.4, 3, 2.2, 2.1, 0.5, PALEWALL, STEEL, 2, (0.7,), y=y)
        for k in range(3):
            x = 0.25 + k * w / 3
            s.box(x, y - 0.1, 0, x + w / 3 - 0.5, y + 0.05, 1.3, PURE), s.box(x, y + 0.05, 1.2, x + w / 3 - 0.5, y + 0.95, 1.3, LEM if (k + f) % 2 else PURE, "d")
    s.box(0, 3.4, 0, 0.3, 13.6, 1.4, LEM), s.box(w - 0.3, 3.4, 0, w, 13.6, 1.4, LEM), s.box(-0.05, 13.5, -15, w + 0.05, 13.9, 0.1, CONCRETE)
    # Seams of the pours, and water marks.
    for i, long in ((1, 18), (3, 18)):
        f = side_of(h, i)
        r = random.Random(i)
        for j in range(1, 5):
            f.box(0, j * 2.7, 0, f.long, j * 2.7 + 0.05, 0.02, SOOT, "b")
        for j in range(1, 5):
            f.box(j * f.long / 5, 0, 0, j * f.long / 5 + 0.06, 13.4, 0.02, GRIT, "b")
        for j in range(12):
            x, y = r.uniform(0.5, f.long - 0.8), r.uniform(4, 11)
            f.box(x, y, 0, x + r.uniform(0.08, 0.3), 13.5, 0.012, GRIT if j % 3 else SOOT, "b")


def blue_stall():
    """K91, K95, K96, K97: a blue wooden stall under corrugated white, an old gable with rays behind it;
    then a parapet of river stones with pots, and a long green wall with niches."""
    SKYBLUE, DEEP, RIVER = paint("#4f9fc0"), paint("#2f7596"), paint("#5b5a57")
    h = house("blue-stall", SKYBLUE, 2.6, side=SKYBLUE, roof=None)
    s, w = h.part, h.long
    r = random.Random(91)
    h.open(2.5, 2, SKYBLUE, 0.2, w * 0.62, 0), s.box(w * 0.62, 0, -0.1, w, 2.5, 0, SKYBLUE, "d"), s.box(w * 0.68, 0.9, 0, w - 0.5, 2.0, 0.03, SOOT, "b")
    for k in range(int(w / 0.3)):
        s.box(k * 0.3, 0, 0, k * 0.3 + 0.02, 0.95, 0.03, DEEP, "bd")
    s.box(0.2, 0.85, 0.05, w * 0.6, 0.95, 0.6, DEEP)
    for k in range(int(w / 0.25) + 1):
        x, up = k * 0.25 - 0.2, 0.05 * (k % 2)
        s.quad([(x, 2.45 + up, 2.0), (x + 0.25, 2.5 - up, 2.0), (x + 0.25, 3.3 - up, -3.2), (x, 3.25 + up, -3.2)], PURE if k % 7 else GRIT), s.quad([(x + 0.25, 2.48 - up, 2.0), (x, 2.43 + up, 2.0), (x, 3.23 + up, -3.2), (x + 0.25, 3.28 - up, -3.2)], GRIT)
    for x in (0, w / 2, w - 0.1):
        s.box(x, 0, 1.75, x + 0.09, 2.5, 1.84, DEEP)
    gable(s, w * 0.2, w, -8, -2.8, 3.1, 2.4, tiles("#6b5344"), paint("#8c7f70"), 0.5, "z")
    m = w * 0.6
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        ribbon(s, [(m + 0.3 * math.cos(a), 3.4 + 0.3 * math.sin(a)), (m + 2.2 * math.cos(a), 3.4 + 1.35 * math.sin(a))], -2.77, 0.09, PALEWALL)
    s.box(w * 0.05, 3.3, 0.6, w * 0.6, 4.1, 0.7, PURE), words(h, "WARUNG BU TIK", 0.36, w * 0.32, 3.56, 0.72, DEEPBLUE)
    # River stones set in pale mortar.
    a = -5.0
    s.box(a, 0, -0.35, -0.3, 0.85, 0, GRIT, "d"), s.box(a - 0.1, 0.85, -0.42, -0.2, 1.05, 0.08, PURE)
    x = a + 0.12
    while x < -0.55:
        for j in range(3):
            y, e = 0.14 + j * 0.26, r.uniform(0.1, 0.125)
            c = x + (j % 2) * 0.13 + e
            s.quad([(c + e * 1.15 * math.cos(q * math.pi / 3 + j), y + e * math.sin(q * math.pi / 3 + j), 0.015) for q in range(6)], RIVER)
        x += 0.28
    for x in (-4.4, -2.6, -0.9):
        s.spin([(0.12, 1.05), (0.24, 1.45), (0, 1.45)], IRON, x, -0.17, 10), h.plant("bush", x, 1.4, -0.17, 0.6, plants.GREEN)
    LEAF, LEAF2 = paint("#4f9a5c"), paint("#2f6f43")
    a, b = PLAN["greenwall"]
    h = between(xy(a), xy(b), "site")
    s = h.part
    s.box(0, 0, -0.18, h.long, 2.1, 0, LEAF, "d"), s.box(-0.05, 2.1, -0.25, h.long + 0.05, 2.24, 0.08, PURE), s.box(0, 0, 0, h.long, 0.35, 0.03, LEAF2, "b")
    for k in range(int(h.long / 1.3)):
        s.box(0.35 + k * 1.3, 1.15, 0, 1.05 + k * 1.3, 1.85, 0.02, LEAF2, "b")
    s.box(h.long * 0.3, 0, 0.1, h.long * 0.3 + 2.2, 2.0, 1.3, SEA, "d"), s.box(h.long * 0.3 + 0.1, 0.9, 1.3, h.long * 0.3 + 2.1, 1.8, 1.33, SOOT, "b"), s.box(h.long * 0.3 - 0.2, 2.0, 0, h.long * 0.3 + 2.4, 2.1, 1.7, TEAL)
    for x in (0.2, 5.4):
        s.box(x, 2.2, -0.8, x + 0.14, 5.4, -0.66, IRON)
    s.box(-0.2, 4.6, -0.85, 5.9, 8.2, -0.65, GRIT)


def play_school():
    """K94, K99: yellow over a blue foot, big square windows, a hipped roof in grey green, letters in many colours, an iron arch."""
    LEM, FOOT = paint("#e3bd3c"), paint("#3b6fb5")
    h = house("play-school", LEM, 3.3, side=LEM, roof=None)
    s, w, d = h.part, h.long, 14.0
    h.windows(3.3, 4, 1.9, 1.45, 1.15, LEM, PURE, 2, (0.6,), y=0)
    s.box(-0.02, 0, 0, w + 0.02, 0.85, 0.05, FOOT, "bd")
    s.hip(-0.6, -d - 0.4, w + 0.6, 0.9, 3.3, 3.2, tiles("#71766a"), 0.5)
    s.box(w * 0.2, 3.25, 0.95, w * 0.8, 4.15, 1.05, paint("#f0dc7a"))
    for k, c in enumerate("CERIA"):
        words(h, c, 0.6, w * 0.5 + (k - 2) * 0.78, 3.45, 1.07, (RED, DEEPBLUE, LEAFY, REDBROWN, INDIGO)[k])
    # The gate of the lane beside it.
    for x in (-1.2, -0.3):
        s.box(x, 0, 0.2, x + 0.1, 3.4, 0.3, IRON)
    h2 = side_of(h, 3)
    h2.box(0, 0, 0, h2.long, 0.85, 0.05, FOOT, "bd")


def lantern_house():
    """K100: a dark counter open to the street under a roof of red tiles, white paper lamps, tall grass, a grey stone with a name."""
    NIGHT = paint("#23211f")
    h = house("lantern-house", NIGHT, 3.4, side=NIGHT, roof=None)
    s, w, d = h.part, h.long, 12.0
    h.open(3.1, 2, NIGHT, 1.6, w, 0), s.box(0, 0, -0.1, 1.6, 3.3, 0, NIGHT, "d"), s.box(1.6, 0, 0, w, 1.0, 0.25, SOOT, "d")
    # Two slopes of tile over the front, posts under them, iron points along the wall behind.
    s.quad([(0.6, 2.75, 1.7), (w + 0.3, 2.75, 1.7), (w + 0.3, 4.1, 0), (0.6, 4.1, 0)], tiles("#a8452f")), s.quad([(w + 0.3, 2.7, 1.7), (0.6, 2.7, 1.7), (0.6, 4.05, 0), (w + 0.3, 4.05, 0)], REDBROWN)
    s.box(0.5, 4.0, -0.3, w + 0.4, 4.25, 0.1, tiles("#8d3a28")), s.box(0.6, 2.6, 1.6, w + 0.3, 2.78, 1.72, REDBROWN)
    for x in (0.7, w / 2, w + 0.05):
        s.box(x, 0, 1.5, x + 0.13, 2.7, 1.63, REDBROWN)
    for k in range(6):
        x = 1.5 + k * (w - 2.0) / 5
        s.spin([(0.1, 1.95), (0.17, 2.05), (0.17, 2.4), (0.1, 2.5)], "bulb" if k % 2 else PURE, x, 1.55, 10), worn.pipe(s, [(x, 2.5, 1.55), (x, 2.7, 1.55)], 0.012, IRON, 4)
    for k in range(int((w - 1.8) / 0.5)):
        h.plant("tuft", 1.9 + k * 0.5, 0, 0.75 + 0.15 * (k % 2), 0.95, plants.GREEN)
    s.box(0.2, 0, 0.9, 1.0, 2.9, 1.2, SOOT)
    for k, c in enumerate(("LAM", "PI", "ON")):
        words(h, c, 0.26, 0.6, 2.2 - k * 0.45, 1.22, PURE)
    for k in range(int(w / 0.3)):
        s.box(k * 0.3, 4.2, -0.5, k * 0.3 + 0.03, 5.0, -0.47, IRON)
    s.hip(0.5, -d, w - 0.3, -1.5, 3.4, 2.6, tiles("#8a5140"), 0.4)


def fin_corner():
    """K103 to K110: the corner of Bromo. Three floors of glass behind thin white fins under a roof that reaches out;
    on the other half folded white panels with a great blue board, blue shop signs below."""
    FIN, PLUM = paint("#e2e3df"), paint("#6d4b3a")
    h = house("fin-corner", PURE, 12.0, side=PURE, roof=None)
    s, w, d = h.part, h.long, 28.0
    half = w * 0.46
    def curtain(p, a, b):
        p.box(a, 4.0, -0.06, b, 11.2, 0, SOOT, "b")
        n = int((b - a) / 1.5)
        for k in range(n):
            x0, x1 = a + k * (b - a) / n, a + (k + 1) * (b - a) / n
            for j in range(3):
                p.quad([(x0, 4.1 + j * 2.35, 0.03), (x1, 4.1 + j * 2.35, 0.03), (x1, 6.35 + j * 2.35, 0.03), (x0, 6.35 + j * 2.35, 0.03)], "glass" if (k * 7 + j * 3) % 4 else "glass-blue")
        for k in range(int((b - a) / 0.62) + 1):
            x = a + k * 0.62
            p.box(x, 3.7, 0.05, x + 0.07, 11.6, 0.5, FIN, "bd")
        for j in range(4):
            p.box(a, 3.95 + j * 2.35, 0.02, b, 4.1 + j * 2.35, 0.3, FIN, "b")
        for k in range(int((b - a) / 1.5) + 1):
            p.box(a + k * 1.5, 11.6, -0.4, a + k * 1.5 + 0.18, 11.85, 1.6, PLUM)
    h.shopfront(3.7, 3, STEEL, PURE, x0=0, x1=half, y=0), h.shopfront(3.7, 3, STEEL, PURE, x0=half, x1=w, y=0)
    s.box(0, 3.7, -0.2, half, 12.0, 0, PURE, "d")
    for k in range(6):
        a, b = k * half / 6, (k + 1) * half / 6
        m = (a + b) / 2
        s.quad([(a, 3.6, 0.1), (m, 3.6, 0.9), (m, 6.0, 0.25), (a, 6.0, 0.05)], PURE), s.quad([(m, 3.6, 0.9), (b, 3.6, 0.1), (b, 6.0, 0.05), (m, 6.0, 0.25)], GRIT)
    s.box(0.4, 6.6, 0.1, half - 0.5, 14.0, 0.4, DEEPBLUE), s.box(0.4, 6.6, 0.4, half - 0.5, 8.0, 0.42, paint("#2c78c4"), "b")
    words(h, "KULIT SEHAT", 0.75, half / 2, 11.6, 0.42, PURE), words(h, "TIAP HARI", 0.75, half / 2, 10.5, 0.42, PURE), words(h, "KLINIK AYU", 0.6, half / 2, 7.05, 0.44, PURE), words(h, "KLINIK AYU", 0.42, half * 0.72, 6.15, 0.3, IRON)
    curtain(s, half, w)
    s.box(half + 0.4, 2.9, 0.1, w - 0.4, 3.7, 0.7, paint("#3f8fd0")), words(h, "KREDIT MITRA", 0.45, (half + w) / 2, 3.1, 0.72, PURE)
    f = side_of(h, 1)
    f.part.box(0, 0, 0, f.long, 3.7, 0.02, PURE, "b")
    f.shopfront(3.7, 7, STEEL, PURE, x0=0, x1=f.long, y=0), curtain(f.part, 0, f.long)
    s.box(half - 0.3, 11.85, -d - 0.3, w + 1.7, 12.15, 1.7, PURE), s.box(half, 12.15, -d, w, 13.0, -1.5, GRIT)
    # Red parasols of the men who watch the parked motorbikes.
    for k in range(3):
        x, z = 5.0 + k * 3.4, 2.7
        f.part.box(x - 0.03, 0, z - 0.03, x + 0.03, 2.4, z + 0.03, STEEL), f.part.spin([(1.35, 2.15), (0, 2.75)], CLOTHS[k % 2], x, z, 8), f.part.spin([(0, 2.72), (1.35, 2.12)], REDBROWN, x, z, 8)


def plastic_line():
    """K86, K91, K97, K101, K104: water-filled barriers end to end down the middle, orange with yellow and blue panels."""
    ORANGE, PANEL = paint("#d9562f"), (paint("#e0b63a"), paint("#3f7fb0"), paint("#4f9a5c"))
    k = 0
    for points in PLAN["plastic"]:
        for a, b in zip(points, points[1:]):
            h = between(xy(a), xy(b), "site")
            s, n = h.part, max(1, round(h.long / 1.25))
            for j in range(n):
                x0, x1 = j * h.long / n + 0.03, (j + 1) * h.long / n - 0.03
                for z0, z1, y0, y1 in ((-0.24, 0.24, 0, 0.28), (-0.15, 0.15, 0.28, 0.85)):
                    s.box(x0, y0, z0, x1, y1, z1, ORANGE, "d")
                for z, face in ((0.153, 1), (-0.153, -1)):
                    s.quad([(x0 + 0.14, 0.38, z), (x1 - 0.14, 0.38, z), (x1 - 0.14, 0.74, z), (x0 + 0.14, 0.74, z)][::face], PANEL[(k // 2) % 3])
                k += 1


CLOTHS, LEAFY = (paint("#c9524c"), paint("#d98a80")), paint("#3f8a4c")
for _name, _make in {"tiled-shed": tiled_shed, "oil-workshop": oil_workshop, "raw-tower": raw_tower, "blue-stall": blue_stall, "play-school": play_school, "lantern-house": lantern_house, "fin-corner": fin_corner, "plastic": plastic_line}.items():
    MAKE[_name] = _make

for _name, _make in {"old-complex": old_complex, "drum-corner": corner_drum, "site": building_site, "stair-office": stair_office, "glass-wedge": glass_wedge, "white-mansion": white_mansion,
                     "arch-hotel": arch_hotel, "tower-office": tower_office, "tile-row": tile_row, "corner-bank": corner_bank, "sofa-shop": sofa_shop, "green-glass": green_glass}.items():
    MAKE[_name] = _make
