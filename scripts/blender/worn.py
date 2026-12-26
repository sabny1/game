"""What years of use leave on a shophouse: coolers, pipes, wires, meters, tanks and aerials,
and what stands inside an open shop. row.py calls these for every house, so a front that was
only walls and windows gets the small things the street photographs are full of.
"""
import math
import random


def seeded(name, salt=0):
    return random.Random(sum(ord(c) * (k + 7) for k, c in enumerate(name)) * 31 + salt)


def free(h, x0, y0, x1, y1, gap=0.08):
    """Is this part of the front bare wall?"""
    return x0 > 0.12 and x1 < h.long - 0.12 and not any(x0 - gap < b and x1 + gap > a and y0 - gap < d and y1 + gap > c for a, c, b, d in h.taken)


def disc(shape, x, y, z, r, colour, n=14):
    shape.quad([(x + r * math.cos(2 * math.pi * k / n), y + r * math.sin(2 * math.pi * k / n), z) for k in range(n)], colour)


def pipe(shape, points, r, colour, n=6):
    """A pipe through points on the front."""
    for (ax, ay, az), (bx, by, bz) in zip(points, points[1:]):
        dx, dy, dz = bx - ax, by - ay, bz - az
        long = math.sqrt(dx * dx + dy * dy + dz * dz) or 1
        d = (dx / long, dy / long, dz / long)
        side = (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)
        u = (d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0])
        m = math.sqrt(sum(v * v for v in u))
        u = tuple(v / m for v in u)
        w = (d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0])
        ring = lambda p, k: tuple(p[i] + r * (math.cos(2 * math.pi * k / n) * u[i] + math.sin(2 * math.pi * k / n) * w[i]) for i in range(3))
        for k in range(n):
            shape.quad([ring((ax, ay, az), k), ring((ax, ay, az), k + 1), ring((bx, by, bz), k + 1), ring((bx, by, bz), k)][::-1], colour)


def cooler(h, x, y, paint, tone):
    """The outdoor half of an air conditioner on its two brackets."""
    p = h.part
    body, dark, grille = paint(tone), paint("#26282a"), paint("#8d908e")
    p.box(x, y, 0.1, x + 0.84, y + 0.58, 0.4, body)
    disc(p, x + 0.33, y + 0.29, 0.403, 0.23, dark)
    for k in range(5):
        a = math.pi * k / 5
        cx, cy, c, s = x + 0.33, y + 0.29, math.cos(a), math.sin(a)
        p.quad([(cx - 0.23 * c - 0.006 * s, cy - 0.23 * s + 0.006 * c, 0.41), (cx - 0.23 * c + 0.006 * s, cy - 0.23 * s - 0.006 * c, 0.41), (cx + 0.23 * c + 0.006 * s, cy + 0.23 * s - 0.006 * c, 0.41), (cx + 0.23 * c - 0.006 * s, cy + 0.23 * s + 0.006 * c, 0.41)], grille)
    disc(p, x + 0.33, y + 0.29, 0.413, 0.06, body, 8)
    for k in range(5):
        p.box(x + 0.62, y + 0.1 + k * 0.085, 0.4, x + 0.78, y + 0.13 + k * 0.085, 0.408, grille, "blrtd")
    for bx in (x + 0.12, x + 0.68):
        p.box(bx, y - 0.05, 0, bx + 0.04, y, 0.42, dark, "b")
        p.quad([(bx + 0.02, y - 0.4, 0.01), (bx + 0.05, y - 0.4, 0.01), (bx + 0.05, y - 0.05, 0.36), (bx + 0.02, y - 0.05, 0.36)], dark)
    h.taken.append((x, y - 0.4, x + 0.84, y + 0.6))
    return x + 0.8, y + 0.12


def dress(h, paint, busy=1.0):
    """Hangs things on whatever bare wall a front has left."""
    r = seeded(h.name, int(h.a[0] * 10))
    p, top = h.part, h.y
    if top < 3 or h.long < 1.5:
        return
    pale = ["#d9d8d0", "#cfccc0", "#c3c4bf", "#dddcd6"]
    # Coolers hang in rows where rooms are, so try beside and below windows first.
    want = 0 if top < 5 else round(r.uniform(0.35, 1.0) * busy * h.long / 4.2 * max(1, (top - 3.4) / 3.6))
    spots = [(x * 0.35 + 0.2, y) for x in range(int(h.long / 0.35)) for y in [3.75 + 0.45 * k for k in range(int(max(0, top - 4.7) / 0.45) + 1)]]
    r.shuffle(spots)
    rows = []
    for x, y in spots:
        if want <= 0:
            break
        level = min(rows, key=lambda v: abs(v - y), default=None)
        if level is not None and 0.01 < abs(level - y) < 1.6:
            continue
        if free(h, x, y - 0.42, x + 0.86, y + 0.6):
            ex, ey = cooler(h, x, y, paint, r.choice(pale))
            low = y - r.uniform(0.5, 1.4)
            if free(h, ex + 0.06, low, ex + 0.16, ey - 0.02, 0):
                pipe(p, [(ex, ey, 0.12), (ex + 0.11, ey - 0.05, 0.05), (ex + 0.11, low, 0.05)], 0.018, paint("#cfcdc4"), 5)
            rows.append(y)
            want -= 1
    # Rain runs down from the roof along one edge.
    for x in r.sample((0.16, h.long - 0.16), 2):
        if r.random() < 0.8 * busy:
            tone = paint(r.choice(("#8f918e", "#c9c6bb", "#6e6f6c", h.tone or "#c9c6bb")))
            stop = next((y for y in (0.15, 3.9, 4.6) if not any(a < x + 0.05 and b > x - 0.05 and d > y and c < top - 0.3 for a, c, b, d in h.taken)), None)
            if stop is not None:
                pipe(p, [(x, top - 0.25, 0.02), (x, top - 0.45, 0.09), (x, stop + 0.12, 0.09), (x, stop, 0.2)], 0.045, tone, 7)
                for k in range(int((top - stop) / 1.8)):
                    p.box(x - 0.065, stop + 0.6 + k * 1.8, 0, x + 0.065, stop + 0.64 + k * 1.8, 0.145, tone, "b")
                h.taken.append((x - 0.08, stop, x + 0.08, top))
            break
    # The feed from the pole: a bundle along the wall and a drop to the meter.
    black = paint("#17181a")
    for y in (3.62, 3.95, 4.3, 7.0):
        if y < top - 0.3 and r.random() < 0.85 * busy:
            n = max(2, round(h.long / 2.2))
            for strand in range(r.choice((1, 2, 3))):
                sag = r.uniform(0.03, 0.13)
                line = [(h.long * k / (n * 3), y - strand * 0.035 - sag * math.sin(math.pi * (k % 3) / 3), 0.06 + 0.02 * strand) for k in range(n * 3 + 1)]
                pipe(p, line, 0.012, black, 4)
            if free(h, h.long * 0.5, y + 0.05, h.long * 0.5 + 0.2, y + 0.4):
                p.box(h.long * 0.5, y + 0.05, 0, h.long * 0.5 + 0.18, y + 0.3, 0.09, paint("#3b3d3f"), "b")
            break
    # A vent or two, high up.
    for _ in range(4):
        x, y = r.uniform(0.3, max(0.4, h.long - 0.8)), r.uniform(max(3.9, top - 2.2), max(4.0, top - 0.6))
        if r.random() < 0.5 * busy and free(h, x, y, x + 0.42, y + 0.24, 0.15):
            p.box(x, y, 0, x + 0.42, y + 0.24, 0.03, paint("#a8a59b"), "b")
            for k in range(4):
                p.box(x + 0.03, y + 0.03 + k * 0.055, 0.03, x + 0.39, y + 0.055 + k * 0.055, 0.045, black, "blrtd")
            h.taken.append((x, y, x + 0.42, y + 0.24))


def roof_things(h, paint):
    """A tank on its stand, an aerial, a hatch. They show above the parapet from across the street."""
    r = seeded(h.name, 5)
    p = h.part
    if h.long < 3.6:
        return
    base, black = h.high - 0.35, paint("#2b2d2f")
    x, z = r.uniform(1.0, h.long - 1.6), -r.uniform(2.6, 4.2)
    if r.random() < 0.6:
        tone = paint(r.choice(("#c8763c", "#3f6f96", "#b9bcbd", "#c8763c")))
        leg = r.uniform(0.7, 1.7)
        for dx, dz in ((-0.42, -0.42), (0.42, -0.42), (0.42, 0.42), (-0.42, 0.42)):
            p.box(x + dx - 0.03, base, z + dz - 0.03, x + dx + 0.03, base + leg, z + dz + 0.03, black, "td")
        p.box(x - 0.5, base + leg - 0.06, z - 0.5, x + 0.5, base + leg, z + 0.5, black)
        rings = [(0.44, 0), (0.46, 0.1), (0.44, 0.38), (0.46, 0.42), (0.44, 0.72), (0.46, 0.76), (0.44, 0.98), (0.3, 1.16), (0.12, 1.22), (0.0, 1.22)]
        p.spin([(rr, base + leg + y) for rr, y in rings], tone, x, z, 14)
    if r.random() < 0.75:
        x2, z2, high = r.uniform(0.6, h.long - 0.8), -r.uniform(1.2, 3), r.uniform(1.6, 3.0)
        pipe(p, [(x2, base, z2), (x2, base + high, z2)], 0.018, paint("#9a9d9e"), 5)
        turn = r.uniform(-0.5, 0.5)
        c, s = math.cos(turn), math.sin(turn)
        pipe(p, [(x2 - 0.5 * c, base + high - 0.1, z2 - 0.5 * s), (x2 + 0.5 * c, base + high - 0.1, z2 + 0.5 * s)], 0.012, paint("#9a9d9e"), 4)
        for k in range(7):
            t, half = -0.46 + k * 0.15, 0.28 - k * 0.022
            pipe(p, [(x2 + t * c - half * s, base + high - 0.1, z2 + t * s + half * c), (x2 + t * c + half * s, base + high - 0.1, z2 + t * s - half * c)], 0.007, paint("#b9bcbd"), 3)
    if h.long > 7 and r.random() < 0.6:
        x3 = 0.4 if x > h.long / 2 else h.long - 3.0
        p.box(x3, base, -6.4, x3 + 2.5, base + 2.4, -3.9, paint("#a7a196"), "d")
        p.box(x3 - 0.12, base + 2.4, -6.5, x3 + 2.62, base + 2.52, -3.7, paint("#8d887e"))
        p.box(x3 + 0.8, base, -3.9, x3 + 1.6, base + 1.95, -3.87, paint("#6b5a48"), "b")


def furnish(h, a, c, b, d, z, room, shade, back, k):
    """Fills an open shop between x = a and b, back to z."""
    p, r = h.part, seeded(h.name, k * 13 + 3)
    kind = "café" if h.trade == "food" else h.trade or r.choice(("shelves", "café", "rails"))
    wood, dark = room("#5a4030"), room("#201c1a")
    wide = b - a
    if kind == "shelves":
        for side in range(3):
            y = c + 0.45 + side * 0.55
            p.box(a + 0.15, y - 0.04, z + 0.02, b - 0.15, y, z + 0.42, wood, "b")
            x = a + 0.2
            while x < b - 0.4:
                w, high = r.uniform(0.12, 0.34), r.uniform(0.16, 0.42)
                if r.random() < 0.85:
                    p.box(x, y, z + 0.06, x + w, y + high, z + r.uniform(0.28, 0.38), room(r.choice(GOODS)), "bd")
                x += w + r.uniform(0.01, 0.06)
    elif kind == "rails":
        for x0, x1, zz in ((a + 0.25, b - 0.25, z + 0.5), (a + 0.4, a + wide * 0.6, z + 1.5)):
            pipe(p, [(x0, c + 1.7, zz), (x1, c + 1.7, zz)], 0.015, room("#8f8f8c"), 4)
            x = x0 + 0.05
            while x < x1 - 0.1:
                w = r.uniform(0.05, 0.1)
                p.box(x, c + 1.7 - r.uniform(0.7, 1.0), zz - 0.2, x + w, c + 1.66, zz + 0.2, room(r.choice(CLOTH)), "d")
                x += w + 0.015
    else:
        p.box(a + wide * 0.12, c, z + 0.7, a + wide * 0.62, c + 1.02, z + 1.2, wood, "db")
        p.box(a + wide * 0.1, c + 1.02, z + 0.66, a + wide * 0.64, c + 1.07, z + 1.24, room("#a08a6c"), "d")
        for q in range(3):
            x = a + wide * (0.14 + q * 0.27)
            p.box(x, c + 1.5, z + 0.01, x + wide * 0.22, c + 2.3, z + 0.05, dark, "b")
            for n in range(5):
                p.box(x + 0.05, c + 2.14 - n * 0.13, z + 0.05, x + wide * r.uniform(0.1, 0.19), c + 2.18 - n * 0.13, z + 0.055, room("#d8cfb8"), "blrtd")
        if wide > 2:
            for q in range(max(1, int(wide / 1.9))):
                x, zz = a + 0.9 + q * 1.8, -0.75
                p.box(x - 0.33, c + 0.71, zz - 0.33, x + 0.33, c + 0.75, zz + 0.33, room("#7d5a3e"))
                p.box(x - 0.03, c, zz - 0.03, x + 0.03, c + 0.71, zz + 0.03, dark, "td")
                for s in (-1, 1):
                    p.box(x + s * 0.55 - 0.17, c + 0.42, zz - 0.17, x + s * 0.55 + 0.17, c + 0.46, zz + 0.17, wood)
                    p.box(x + s * 0.71 - 0.02, c + 0.46, zz - 0.17, x + s * 0.71 + 0.02, c + 0.88, zz + 0.17, wood)
                    for lx, lz in ((-0.15, -0.15), (0.15, -0.15), (-0.15, 0.15), (0.15, 0.15)):
                        p.box(x + s * 0.55 + lx - 0.015, c, zz + lz - 0.015, x + s * 0.55 + lx + 0.015, c + 0.42, zz + lz + 0.015, dark, "td")


GOODS = ("#8a6a48", "#a89878", "#6d7a66", "#8f4a38", "#c2b48e", "#56677a", "#b08a3e", "#77706a", "#a9a59a", "#4f5b50")
CLOTH = ("#3a3f4a", "#b9b0a0", "#7a4a3c", "#56614f", "#8a8f96", "#2a2a2c", "#a88b5e", "#6b3436", "#d2ccbe")
