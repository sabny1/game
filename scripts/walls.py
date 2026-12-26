"""Painted plaster, 2048 pixels for 2.4 metres, made from noise. Nothing is downloaded.

    blender -b --factory-startup -P scripts/walls.py && node scripts/build-walls.mjs

coat.raw   red: how the paint has faded, green: how soon it flakes or cracks, blue: fine grain
relief.raw the surface as a normal map
Both repeat without a seam: all noise is made on a ring.
"""
import os

import numpy as np

SIZE, METRES = 2048, 2.4
OUT = "assets/build/walls"
rng = np.random.default_rng(41)
fy = np.fft.fftfreq(SIZE)[:, None] * SIZE / METRES
fx = np.fft.rfftfreq(SIZE)[None, :] * SIZE / METRES
FREQUENCY = np.hypot(fx, fy)


def noise(shape):
    """Noise whose waves per metre follow `shape`; mean 0, deviation 1."""
    waves = np.fft.rfft2(rng.standard_normal((SIZE, SIZE))) * shape
    waves[0, 0] = 0
    out = np.fft.irfft2(waves, (SIZE, SIZE))
    return (out / out.std()).astype(np.float32)


def band(low, high, power=1.0):
    f = np.maximum(FREQUENCY, 1e-6)
    return np.exp(-((low / f) ** 2) * 0.5) * np.exp(-((f / high) ** 2) * 0.5) / f ** power


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bend(image, dx, dy):
    """Moves every pixel by some metres, around the ring."""
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    k = SIZE / METRES
    return image[(y + (dy * k).astype(int)) % SIZE, (x + (dx * k).astype(int)) % SIZE]


def cracks(points, wide):
    """Edges between cells around random points."""
    spots = rng.uniform(0, SIZE, (points, 2))
    first, second = np.full((SIZE, SIZE), 1e9, np.float32), np.full((SIZE, SIZE), 1e9, np.float32)
    y, x = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    for sy, sx in spots:
        dy, dx = np.abs(y - sy), np.abs(x - sx)
        d = np.hypot(np.minimum(dy, SIZE - dy), np.minimum(dx, SIZE - dx))
        second = np.where(d < first, first, np.minimum(second, d))
        first = np.minimum(first, d)
    return 1 - step(0, wide, second - first)


clouds = noise(band(0.4, 6, 1.4))
patches = noise(band(1.2, 60, 1.35))
grain = noise(band(220, 420, 0.0))
stipple = noise(band(70, 190, 0.3))
sand = np.maximum(0, noise(band(150, 420, 0.0)) - 1.6)
# A roller leaves faint upright bands; a trowel left low swells under the paint.
roller = noise(np.exp(-((fx / 9) ** 2) * 0.5) * np.exp(-((fy / 0.7) ** 2) * 0.5) * (np.abs(fx) > 0.4))
swell = noise(band(1.2, 9, 1.0))
arcs = noise(np.exp(-(((fx + fy * 0.4) / 60) ** 2) * 0.5) * np.exp(-(((fy - fx * 0.4) / 5) ** 2) * 0.5) * (FREQUENCY > 3))
wander_x, wander_y = noise(band(2, 40, 1.4)) * 0.028, noise(band(2, 40, 1.4)) * 0.028
crack = bend(cracks(17, 3.6), wander_x, wander_y) * step(-0.1, 0.9, noise(band(0.5, 3, 1.0)))
hair = bend(cracks(120, 2.2), wander_y * 0.5, wander_x * 0.5) * step(0.9, 1.7, noise(band(0.6, 3, 1.0)))

# Paint lifts in ragged islands; where `flake` is high it goes first.
flake = np.clip(0.5 + patches * 0.17, 0, 1)
damage = np.maximum(flake * 0.86, np.maximum(crack, hair * 0.92))
fade = 0.5 + clouds * 0.085 + roller * 0.028 + arcs * 0.016 + patches * 0.02
fine = 0.5 + grain * 0.09 + stipple * 0.09 - sand * 0.06

lifted = step(0.70, 0.735, flake)
height = swell * 0.55 + arcs * 0.05 + stipple * 0.035 + grain * 0.016 + sand * 0.05 - crack * 0.5 - hair * 0.22 - lifted * 0.35
k = SIZE / METRES / 1000  # heights are in millimetres
dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * k
dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * k
normal = np.stack([-dx, dy, np.full_like(dx, 0.55)], -1)
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
os.makedirs(OUT, exist_ok=True)
(np.clip(np.stack([fade, damage, fine], -1), 0, 1) * 255).astype(np.uint8).tofile(f"{OUT}/coat.raw")
((normal * 0.5 + 0.5) * 255).round().astype(np.uint8).tofile(f"{OUT}/relief.raw")
print("walls", {n: (round(float(v.mean()), 3), round(float(v.std()), 3)) for n, v in (("fade", fade), ("damage", damage), ("fine", fine), ("nx", normal[..., 0]))})
