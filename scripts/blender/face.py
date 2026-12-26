"""Heads for the students: sculpted with clay.py and coloured like skin."""
import math

import bpy
import numpy as np
from clay import Clay, paint, spots

CHIN = 1.475
SKINS = {
    # base, as albedo in linear light
    "light": (0.50, 0.29, 0.19),
    "warm": (0.40, 0.215, 0.13),
    "tan": (0.30, 0.15, 0.085),
}


def noise(p, size, seed=0):
    """Smooth random hills between -1 and 1."""
    q = p / size + seed * 17.3
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    total = np.zeros(len(p))
    for k in range(8):
        o = np.array([(k >> b) & 1 for b in range(3)])
        c = i + o
        h = np.sin(c[:, 0] * 127.1 + c[:, 1] * 311.7 + c[:, 2] * 74.7) * 43758.5453
        w = np.prod(np.where(o == 1, f, 1 - f), axis=1)
        total += (h - np.floor(h)) * w
    return total * 2 - 1


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


EYE = (0.0315, 0.0665, 0.1115)
EYE_SIZE = 0.0122


def make_head(skin="warm", female=False, wide=1.0, jaw=1.0, nose=1.0, lips=1.0, beard=0.0, eyes=1.0, cheeks=0.0, smile=0.0, voxel=0.0011):
    """Skin and eyeballs. Heights are above the chin; the crown is at 0.225.
    `eyes` opens the lids wider, `cheeks` (0 to 1) fills the hollow below the cheekbones,
    `smile` (0 to 1) lifts the corners of the mouth."""
    lift = 0.0030 * smile
    g = 0.94 if female else 1.0
    c = Clay((-0.13, -0.135, -0.13), (0.13, 0.125, 0.235), voxel)
    # Skull and the planes of the face.
    c.egg((0, -0.018, 0.146), (0.0745 * wide, 0.0925, 0.079), 0.01)
    c.egg((0, 0.022, 0.146), (0.062 * wide, 0.063, 0.062), 0.03)
    c.egg((0, 0.022, 0.082), (0.0595 * wide, 0.058, 0.066), 0.03)
    c.both("egg", (0.050 * wide, 0.034, 0.090), (0.0175, 0.026, 0.0135), 0.024, turn=(2, 0.5))
    c.both("limb", [(0.058 * wide * g, -0.012, 0.074), (0.0525 * wide * jaw * g, -0.004, 0.044), (0.030 * jaw * g, 0.045, 0.014), (0.0, 0.0605, 0.010)], [0.012, 0.0135, 0.0125, 0.0135], 0.03)
    c.egg((0, 0.060, 0.0105), (0.0195 * jaw * g, 0.0155, 0.0125), 0.014)
    c.egg((0, 0.040, 0.040), (0.040 * g, 0.041, 0.030), 0.024)
    if cheeks:
        c.both("egg", (0.0385 * wide * g, 0.040, 0.058), (0.0165 + 0.004 * cheeks, 0.0235, 0.020), 0.020 + 0.012 * cheeks)
    # Brow, temples and eye sockets.
    c.limb([(-0.047 * wide, 0.052, 0.131), (-0.024, 0.0765, 0.1325), (0, 0.0785, 0.1305), (0.024, 0.0765, 0.1325), (0.047 * wide, 0.052, 0.131)], [0.0065, 0.0075, 0.007, 0.0075, 0.0065], 0.018 if not female else 0.03)
    c.both("egg", (0.0325, 0.0885, 0.1125), (0.0195, 0.0155, 0.0115), 0.015, carve=True)
    c.both("egg", (0.0165, 0.0905, 0.1105), (0.0065, 0.011, 0.010), 0.010, carve=True)
    # Nose.
    c.limb([(0, 0.0735, 0.123), (0, 0.0835, 0.104), (0, 0.0945, 0.0835)], [0.0062, 0.0066 * nose, 0.0088 * nose], 0.014)
    c.egg((0, 0.0955, 0.0790), (0.0100 * nose, 0.0095, 0.0082), 0.006)
    c.both("egg", (0.0118 * nose, 0.0860, 0.0762), (0.0072, 0.0098, 0.0068), 0.006)
    c.both("egg", (0.0064 * nose, 0.0930, 0.0697), (0.0033, 0.0052, 0.0028), 0.0025, carve=True, turn=(2, 0.4))
    # Mouth: a muzzle, two lips, the line between them and the groove above.
    c.egg((0, 0.066, 0.046), (0.0265, 0.0175, 0.019), 0.016)
    c.egg((0, 0.0880, 0.0625), (0.0030, 0.0050, 0.0068), 0.004, carve=True)
    z, w = 0.0475, 0.0235 * (0.95 if female else 1.0)
    c.limb([(-w, 0.0715, z + 0.0030 + lift), (-0.0075, 0.0822, z + 0.0048 * lips), (0, 0.0826, z + 0.0036 * lips), (0.0075, 0.0822, z + 0.0048 * lips), (w, 0.0715, z + 0.0030 + lift)], [0.0018, 0.0040 * lips, 0.0038 * lips, 0.0040 * lips, 0.0018], 0.005)
    c.limb([(-w * 0.9, 0.0715, z + 0.0010 + lift), (-0.008, 0.0800, z - 0.0055 * lips), (0.008, 0.0800, z - 0.0055 * lips), (w * 0.9, 0.0715, z + 0.0010 + lift)], [0.0018, 0.0050 * lips, 0.0050 * lips, 0.0018], 0.005)
    c.limb([(-w * 1.03, 0.0735, z + 0.0014 + lift), (-0.010, 0.0866, z + 0.0004), (0, 0.0880, z - 0.0006), (0.010, 0.0866, z + 0.0004), (w * 1.03, 0.0735, z + 0.0014 + lift)], [0.0003, 0.0009, 0.0010, 0.0009, 0.0003], 0.0025, carve=True)
    c.egg((0, 0.0830, 0.0315), (0.015, 0.0055, 0.0042), 0.010, carve=True)
    # Lids wrap the eyeball, then the opening is cut between two arcs.
    for s in (-1, 1):
        ex, ey, ez = EYE[0] * s, EYE[1], EYE[2]
        c.egg((ex, ey, ez), (EYE_SIZE + 0.0020,) * 3, 0.0065)
        # Fold above the upper lid.
        c.limb([(ex - 0.0135, ey + 0.0100, ez + 0.0046), (ex, ey + 0.0142, ez + 0.0086), (ex + 0.0135, ey + 0.0090, ez + 0.0050)], [0.0006, 0.0009, 0.0006], 0.0028, carve=True)
        box, (x, y, h) = c._box((ex, ey + 0.012, ez), (0.0175, 0.014, 0.0095))
        t = (x - ex) * s / 0.0142
        tall = (0.0053 if female else 0.0046) * eyes
        up = tall * np.clip(1 - np.abs(t + 0.08) ** 2.3, 0, 1) + 0.0010 * t
        down = -0.0040 * np.clip(1 - np.abs(t - 0.1) ** 2.2, 0, 1) + 0.0010 * t
        hole = np.maximum(h - ez - up, down - (h - ez))
        hole = np.maximum(hole, np.abs(t) * 0.0142 - 0.0142)
        depth = EYE_SIZE - 0.0006 - np.sqrt((x - ex) ** 2 + (y - ey) ** 2 + (h - ez) ** 2)
        hole = np.maximum(hole, np.maximum(depth, ey - y))
        f = c.field[box]
        k = 0.0009
        blend = np.maximum(k - np.abs(f + hole), 0) / k
        c.field[box] = np.maximum(f, -hole) + blend * blend * k / 4
    # Ears: a bowl with a rolled rim, tilted back and leaning on the skull.
    for s in (-1, 1):
        x = 0.0715 * wide * s
        rim = [(x + dx * s, dy - 0.014, dz + 0.097) for dx, dy, dz in ((0.001, 0.010, 0.006), (0.004, 0.012, 0.018), (0.008, 0.003, 0.0285), (0.0115, -0.010, 0.0265), (0.012, -0.016, 0.012), (0.0095, -0.013, -0.006), (0.005, -0.002, -0.021), (0.002, 0.006, -0.026))]
        c.egg((x + 0.003 * s, -0.015, 0.099), (0.0075, 0.0145, 0.0260), 0.007, turn=(2, 0.42 * s))
        c.egg((x + 0.0085 * s, -0.0145, 0.099), (0.0060, 0.0095, 0.0180), 0.003, carve=True, turn=(2, 0.42 * s))
        c.limb(rim, [0.0022, 0.0027, 0.0030, 0.0030, 0.0028, 0.0026, 0.0042, 0.0045], 0.003)
        c.limb([(x + 0.006 * s, -0.008, 0.113), (x + 0.0085 * s, -0.020, 0.106), (x + 0.0075 * s, -0.021, 0.092), (x + 0.005 * s, -0.011, 0.083)], [0.0018, 0.0021, 0.0021, 0.0018], 0.003)
        c.egg((x + 0.003 * s, -0.003, 0.0955), (0.0036, 0.0034, 0.0050), 0.003)
    # Neck with the two cords that run to the collar bones.
    n = 0.86 if female else 1.0
    c.limb([(0, -0.030, 0.055), (0, -0.036, -0.02), (0, -0.045, -0.13)], [0.052 * n, 0.053 * n, 0.060 * n], 0.022)
    c.both("limb", [(0.050 * n, -0.034, 0.045), (0.034 * n, -0.004, -0.03), (0.016, 0.004, -0.09)], [0.009, 0.0085, 0.007], 0.026)
    if not female:
        c.egg((0, 0.0145, -0.026), (0.0085, 0.0065, 0.0115), 0.016)
    # Shoulders and collar bones, as far as a wide neckline shows them.
    c.both("limb", [(0.02, -0.055, -0.03), (0.075, -0.045, -0.075), (0.16, -0.025, -0.11)], [0.040 * n, 0.036, 0.040], 0.04)
    c.egg((0, -0.020, -0.135), (0.13, 0.062, 0.060), 0.03)
    c.both("limb", [(0.014, 0.028, -0.092), (0.06, 0.030, -0.086), (0.13, 0.000, -0.076)], [0.006, 0.0055, 0.006], 0.014)

    o = c.mesh("head")
    soft = o.modifiers.new("s", "SMOOTH")
    soft.factor, soft.iterations = 0.5, 2
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.modifier_apply(modifier="s")

    # ---- Colour ----
    p = spots(o)
    x, y, z = p.T
    a = np.abs(x)
    base = np.array(SKINS[skin])
    tone = np.tile(base, (len(p), 1)) * (1 + 0.05 * noise(p, 0.03, 1) + 0.045 * noise(p, 0.006, 2) + 0.04 * noise(p, 0.0018, 3))[:, None]

    def tint(mask, colour, strength):
        nonlocal tone
        m = (np.clip(mask, 0, 1) * strength)[:, None]
        tone = tone * (1 - m) + np.array(colour) * m

    def patch(at, size):
        d = np.sqrt((((np.stack([a, y, z], 1) - np.array(at)) / np.array(size)) ** 2).sum(1))
        return 1 - smooth(0.35, 1.0, d)

    flush = base * np.array((1.12, 0.74, 0.66))
    tint(patch((0.042, 0.05, 0.078), (0.032, 0.04, 0.03)), flush, 0.42)
    tint(patch((0.0, 0.1, 0.079), (0.018, 0.02, 0.016)), flush, 0.5)
    tint(smooth(0.066, 0.078, a) * (y < 0.01), flush, 0.55)
    tint(patch((0.0, 0.07, 0.012), (0.025, 0.02, 0.014)), flush, 0.25)
    # Thin, darker skin around the eyes.
    tint(patch((0.030, 0.085, 0.104), (0.021, 0.02, 0.009)), base * np.array((0.70, 0.55, 0.52)), 0.55)
    tint(patch((0.0315, 0.083, 0.1185), (0.019, 0.02, 0.0075)), base * np.array((0.72, 0.58, 0.55)), 0.45)
    # Lashes along both lids.
    ex = (a - EYE[0]) / 0.0142
    tall = (0.0053 if female else 0.0046) * eyes
    up = EYE[2] + tall * np.clip(1 - np.abs(ex + 0.08) ** 2.3, 0, 1) + 0.0010 * ex
    down = EYE[2] - 0.0040 * np.clip(1 - np.abs(ex - 0.1) ** 2.2, 0, 1) + 0.0010 * ex
    near = (np.abs(ex) < 1.12) & (y > 0.06)
    tint(near * np.exp(-(((z - up) / (0.0011 if female else 0.0008)) ** 2)), (0.012, 0.008, 0.006), 0.95)
    tint(near * np.exp(-(((z - down) / 0.0006) ** 2)), (0.05, 0.022, 0.016), 0.6)
    # Lips, a little uneven at the border.
    lw = 0.0240 * (0.95 if female else 1.0)
    t = np.clip(a / lw, 0, 1)
    # The corners turn up a little.
    top = 0.0475 + (0.0020 + lift) * t ** 2 + lips * (0.0085 * (1 - t ** 1.7) - 0.0016 * np.exp(-((a / 0.0035) ** 2)))
    low = 0.0475 + (0.0020 + lift) * t ** 2 - lips * 0.0108 * (1 - t ** 2.2)
    edge = noise(p, 0.002, 5) * 0.0005
    mouth = smooth(-0.0009, 0.0007, np.minimum(top - z, z - low) + edge) * (a < lw) * (y > 0.06)
    lip = base * (np.array((1.0, 0.50, 0.48)) if female else np.array((0.86, 0.58, 0.55)))
    tint(mouth, lip * (1 + 0.12 * noise(p * np.array((1, 0.2, 0.2)), 0.0011, 6))[:, None], 0.85)
    tint((a < lw * 1.02) * (y > 0.066) * np.exp(-(((z - 0.0475 - lift * t ** 2) / 0.0009) ** 2)), base * 0.16, 0.75)
    # Eyebrows drawn hair by hair.
    s = (a - 0.0125) / 0.036
    arch = 0.1275 + 0.0052 * np.sin(np.clip(s, 0, 1) * 2.35) + (0.0012 if female else 0)
    thick = (0.0028 if female else 0.0040) * (0.55 + 0.6 * np.clip(1 - s, 0, 1)) * smooth(-0.04, 0.08, s) * (1 - smooth(0.8, 1.06, s))
    across = (z - arch) / np.maximum(thick, 1e-5)
    hairs = 0.62 + 0.38 * np.sin((a * 0.8 + (z - arch) * -0.55) * 5200 + noise(p, 0.003, 8) * 2.5)
    tint(np.exp(-(across ** 2) * 1.1) * hairs * (y > 0.04) * (np.abs(across) < 3), (0.018, 0.012, 0.010), 0.92)
    # Shaved beard and the scalp under the hair.
    if beard:
        area = smooth(0.062, 0.045, z + 0.10 * np.clip(a - 0.03, 0, 1) * -1.6) * smooth(-0.03, 0.0, z) * smooth(-0.012, 0.02, y) * (1 - mouth)
        area = np.maximum(area, (np.abs(z - 0.0605) < 0.006) * (a < 0.021) * (y > 0.07) * 1.0)
        tint(area * (0.75 + 0.5 * noise(p, 0.0012, 9)), base * np.array((0.30, 0.32, 0.36)), beard)
    line = 0.178 - 0.35 * np.clip(a - 0.035, 0, 1) - 6.0 * np.clip(a - 0.045, 0, 1) ** 1.6 * 2
    scalp = smooth(-0.004, 0.006, z - line + noise(p, 0.004, 10) * 0.002) * (y > 0.0) + (y <= 0.0) * smooth(0.055, 0.075, z + 0.10 * np.clip(-y, 0, 1)) * (1 - smooth(0.0735 * wide, 0.0765 * wide, a) * (z < 0.13))
    tint(scalp, (0.022, 0.016, 0.014), 0.86)
    paint(o, "tone", tone.astype(np.float32))

    balls = []
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=48, radius=EYE_SIZE, location=(0, 0, 0))
        e = bpy.context.object
        q = spots(e)
        # Looks forward, a touch towards the other eye.
        look = np.array((-0.035 * side, 0.998, -0.02))
        r = np.degrees(np.arccos(np.clip(q @ look / EYE_SIZE, -1, 1)))
        spin = np.arctan2(q[:, 2], q[:, 0])
        white = np.array((0.60, 0.55, 0.50)) * (1 - 0.45 * smooth(28, 62, r))[:, None]
        white = white * np.stack([np.ones(len(q)), 1 - 0.22 * smooth(30, 60, r), 1 - 0.25 * smooth(30, 60, r)], 1)
        iris = np.array((0.075, 0.030, 0.012)) * (0.75 + 0.35 * np.sin(spin * 37) * np.sin(spin * 11) + 0.4 * smooth(12, 24, r))[:, None]
        ring = smooth(24.5, 28.5, r)[:, None]
        iris = iris * (1 - 0.8 * smooth(21, 26, r))[:, None]
        tone_e = iris * (1 - ring) + white * ring
        tone_e = tone_e * smooth(9.5, 11.5, r)[:, None] + 0.002
        paint(e, "tone", tone_e.astype(np.float32))
        bpy.ops.object.shade_smooth()
        e.location = (EYE[0] * side, EYE[1], EYE[2])
        balls.append(e)
    for e in [o, *balls]:
        e.location.z += CHIN
    return o, balls, c
