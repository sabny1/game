"""Furniture and glass for the houses, shared by home.py and interiors.py. Directions as in rooms.py."""
import math

from rooms import UP, box, frame, pipe, plan, solid, spin  # noqa: E402


def block(x0, z0, x1, z1):
    """Something thin that stops people, such as closed glass."""
    plan["walls"].append([round(v, 3) for v in (x0, z0, x1, z1)])


def pane(a, b, y0, y1, c, along="x", bars=0, rails=(), shut=True):
    """Glass from floor to ceiling in thin black metal."""
    frame(a, b, y0, y1, c, along, bars, rails, "black", True, 0.045)
    if shut:
        block(*((a, c, b, c) if along == "x" else (c, a, c, b)))


def fence(points, y, high=1.0):
    """A glass balustrade with a slim steel rail."""
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        block(x0, z0, x1, z1)
        long = math.hypot(x1 - x0, z1 - z0)
        turn = math.atan2(-(z1 - z0), x1 - x0)
        box(long, high - 0.06, 0.014, (x0 + x1) / 2, y + 0.03, (z0 + z1) / 2, "pane", 0.002, turn)
        box(long, 0.03, 0.045, (x0 + x1) / 2, y + high - 0.03, (z0 + z1) / 2, "steel", 0.006, turn)
        for k in range(max(2, round(long / 1.5)) + 1):
            t = k / max(2, round(long / 1.5))
            box(0.04, 0.12, 0.05, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, "steel", 0.006, turn)


def cushion(w, h, d, x, y, z, m, turn=0.0, tilt=0.0):
    box(w, h, d, x, y, z, m, min(w, h, d) * 0.4, turn, tilt, 4)


def local(x, z, turn):
    c, s = math.cos(turn), math.sin(turn)
    return lambda u, v: (x + c * u + s * v, z - s * u + c * v)


def footprint(x, z, turn, w, d):
    c, s = abs(math.cos(turn)), abs(math.sin(turn))
    a, b = (w * c + d * s) / 2, (w * s + d * c) / 2
    solid(x - a, z - b, x + a, z + b)


def lounge(x, z, turn, sections, fabric="linen", base=UP, corner=0):
    """A low sofa of `sections` seats. Turn 0 faces +z. `corner` adds a chaise at one end."""
    at = local(x, z, turn)
    wide = 0.86
    whole = sections * wide

    def put(w, h, d, u, y, v, m, bevel=0.03, tilt=0.0):
        px, pz = at(u, v)
        box(w, h, d, px, base + y, pz, m, bevel, turn, tilt, 3)

    put(whole + 0.36, 0.16, 0.98, 0, 0.1, 0, "moss" if fabric == "sofa" else fabric, 0.04)
    for u in (-whole / 2 + 0.1, whole / 2 - 0.1):
        for v in (-0.36, 0.36):
            put(0.05, 0.1, 0.05, u, 0, v, "black", 0.006)
    put(whole + 0.36, 0.52, 0.2, 0, 0.22, -0.4, fabric, 0.07)
    for s in (-1, 1):
        if s != corner:
            put(0.2, 0.38, 0.98, s * (whole / 2 + 0.09), 0.2, 0, fabric, 0.07)
    for k in range(sections):
        u = (k - (sections - 1) / 2) * wide
        px, pz = at(u, 0.09)
        cushion(wide - 0.012, 0.2, 0.8, px, base + 0.25, pz, fabric, turn)
        px, pz = at(u, -0.24)
        cushion(wide - 0.04, 0.42, 0.2, px, base + 0.42, pz, fabric, turn, 0.2)
    footprint(x, z, turn, whole + 0.4, 1.0)
    if corner:
        u = corner * (whole / 2 - wide / 2)
        put(wide + 0.02, 0.16, 0.9, u, 0.1, 0.9, fabric, 0.04)
        px, pz = at(u, 0.92)
        cushion(wide - 0.012, 0.2, 0.9, px, base + 0.25, pz, fabric, turn)
        footprint(px, pz, turn, wide, 0.9)


def armchair(x, z, turn, m="moss", base=UP):
    at = local(x, z, turn)
    px, pz = at(0, 0)
    spin([(0.03, 0), (0.24, 0.012), (0.24, 0.02), (0.03, 0.035), (0.028, 0.26)], px, base, pz, "black", 26)
    box(0.72, 0.16, 0.7, px, base + 0.26, pz, m, 0.07, turn, 0, 4)
    cushion(0.58, 0.14, 0.58, *(lambda p: (p[0], base + 0.36, p[1]))(at(0, 0.05)), m, turn)
    for k in range(9):
        a = math.pi * (0.02 + 0.96 * k / 8)
        px, pz = at(math.cos(a) * 0.35, -math.sin(a) * 0.32 + 0.02)
        high = 0.3 + 0.2 * math.sin(a) ** 0.7
        box(0.17, high, 0.12, px, base + 0.36, pz, m, 0.055, turn - a + math.pi / 2, 0, 4)
    footprint(x, z, turn, 0.8, 0.8)


def low_table(x, z, w, d, high=0.34, base=UP, top="marble"):
    box(w, 0.035, d, x, base + high - 0.035, z, top, 0.012)
    for u in (-1, 1):
        box(0.03, high - 0.035, d * 0.78, x + u * w * 0.4, base, z, "black", 0.006)
    solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2)


def rug(x, z, w, d, m, base=UP):
    box(w, 0.014, d, x, base, z, m, 0.005)


def floor_lamp(x, z, base=UP):
    spin([(0.15, 0), (0.15, 0.02), (0.012, 0.03)], x, base, z, "black", 24)
    pipe([(x, base, z), (x, base + 1.5, z), (x + 0.1, base + 1.72, z), (x + 0.42, base + 1.74, z)], 0.011, "black", 8)
    spin([(0.15, 0), (0.13, 0.1), (0.04, 0.17), (0.012, 0.19)], x + 0.44, base + 1.52, z, "black", 24)
    spin([(0.05, 0), (0.06, 0.05), (0.03, 0.09)], x + 0.44, base + 1.53, z, "bulb", 14)


def picture(x, y, z, w, h, along, paint, edge="black"):
    """A canvas on the wall. `along` is the axis it runs along."""
    a, b = (w, 0.03) if along == "x" else (0.03, w)
    box(a, h, b, x, y, z, edge, 0.004)
    s = 1 if (z < 0 if along == "x" else x < 0) else -1
    if along == "x":
        box(w - 0.05, h - 0.05, 0.012, x, y + 0.025, z + s * 0.014, paint, 0.002)
    else:
        box(0.012, h - 0.05, w - 0.05, x + s * 0.014, y + 0.025, z, paint, 0.002)


def chair(x, z, turn, m="linen", base=UP, high=0.46):
    at = local(x, z, turn)

    def put(w, h, d, u, y, v, paint, bevel=0.01, tilt=0.0):
        px, pz = at(u, v)
        box(w, h, d, px, base + y, pz, paint, bevel, turn, tilt)

    for u in (-0.2, 0.2):
        for v in (-0.19, 0.19):
            put(0.03, high - 0.04, 0.03, u, 0, v, "black", 0.004)
    put(0.48, 0.07, 0.48, 0, high - 0.05, 0, m, 0.03)
    put(0.46, 0.34, 0.06, 0, high + 0.08, -0.22, m, 0.028, 0.16)
    for u in (-0.2, 0.2):
        put(0.025, 0.2, 0.025, u, high - 0.02, -0.21, "black", 0.004, 0.1)
    footprint(x, z, turn, 0.46, 0.46)


def bed(x, z, turn, wide, cover, base=UP, head="moss"):
    at = local(x, z, turn)

    def put(w, h, d, u, y, v, m, bevel=0.02, tilt=0.0, soft=2):
        px, pz = at(u, v)
        box(w, h, d, px, base + y, pz, m, bevel, turn, tilt, soft)

    put(wide + 0.2, 0.16, 2.2, 0, 0.12, 0, "teak-dark", 0.012)
    put(wide - 0.2, 0.12, 1.9, 0, 0, 0, "black", 0.004)
    put(wide + 0.9, 1.05, 0.1, 0, 0.05, -1.14, "teak", 0.012)
    for k in range(4):
        put(wide / 4 - 0.02, 0.62, 0.1, (k - 1.5) * wide / 4, 0.42, -1.07, head, 0.045, 0, 4)
    put(wide, 0.26, 2.04, 0, 0.28, 0, "white", 0.09, 0, 4)
    put(wide + 0.1, 0.1, 1.42, 0, 0.47, 0.34, cover, 0.045, 0, 4)
    for u in (-1, 1):
        put(0.05, 0.3, 1.4, u * (wide / 2 + 0.03), 0.22, 0.34, cover, 0.02)
        put(wide * 0.44, 0.18, 0.46, u * wide * 0.24, 0.5, -0.7, "white", 0.08, 0.4, 4)
        put(wide * 0.36, 0.16, 0.4, u * wide * 0.22, 0.52, -0.46, head, 0.07, 0.5, 4)
        # Night tables with a lamp each.
        put(0.46, 0.34, 0.4, u * (wide / 2 + 0.38), 0.14, -0.88, "teak", 0.01)
        px, pz = at(u * (wide / 2 + 0.38), -0.9)
        spin([(0.07, 0), (0.07, 0.012), (0.012, 0.02), (0.012, 0.22)], px, base + 0.48, pz, "brass", 18)
        spin([(0.11, 0.2), (0.08, 0.38), (0.076, 0.38), (0.104, 0.2)], px, base + 0.48, pz, "bulb", 24)
    put(wide + 0.1, 0.03, 0.55, 0, 0.565, 0.72, "batik", 0.012)
    footprint(x, z, turn, wide + 1.2, 2.3)
