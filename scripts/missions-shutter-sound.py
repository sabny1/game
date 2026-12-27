# The rolling shutter of scene 1, made from the way the door moves there (no recording is used):
#   python missions-shutter-sound.py out.wav
# The sound begins together with the scene. Needs numpy and scipy.
import sys, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

RATE, LONG, HIGH, SLAT = 24000, 6.0, 2.94, 0.075
rng = np.random.default_rng(7)
t = np.arange(int(RATE * LONG)) / RATE

# As the scene moves it: catalog.ts has the pulls, tuning.ts the spring.
at, speed, goal, where = 0.2, 0.0, 0.2, []
for k in range(int(LONG * 240)):
    for when, to in ((0.55, 0.29), (2.0, 0.56), (3.05, 1.0)):
        if k / 240 >= when: goal = to
    w, dt = 2 / 0.5, 1 / 240
    e, off = np.exp(-w * dt), at - goal
    j = (speed + w * off) * dt
    speed, at = (speed - w * j) * e, goal + (off + j) * e
    where.append(at * HIGH)
door = np.interp(t, np.arange(len(where)) / 240, where)
fast = np.abs(np.gradient(door, 1 / RATE))

band = lambda x, a, b: sosfilt(butter(2, [a, b], "bandpass", fs=RATE, output="sos"), x)
out = np.zeros(len(t) + RATE)
def put(when, sound, loud):
    i = int(when * RATE)
    n = min(len(sound), len(out) - i)
    out[i:i + n] += sound[:n] * loud

def clack(size=1.0):
    """A thin steel slat knocks in its rail."""
    n = int(RATE * 0.12)
    u = np.arange(n) / RATE
    ring = sum(a * np.sin(2 * np.pi * f * size * rng.uniform(0.96, 1.04) * u + rng.uniform(0, 6)) * np.exp(-u / d)
               for f, a, d in ((310, 0.8, 0.022), (540, 0.9, 0.02), (905, 0.7, 0.016), (1480, 0.5, 0.012), (2350, 0.35, 0.009), (3700, 0.2, 0.006)))
    snap = band(rng.standard_normal(n), 900, 5200) * np.exp(-u / 0.004)
    return ring * 0.5 + snap * 0.7
def thud(pitch, long):
    n = int(RATE * long * 5)
    u = np.arange(n) / RATE
    return np.sin(2 * np.pi * pitch * u * (1 + 0.25 * np.exp(-u / 0.02))) * np.exp(-u / long) + 0.5 * band(rng.standard_normal(n), 120, 700) * np.exp(-u / (long * 0.5))

# Every slat that goes past knocks on the left and, a little later, on the right.
for k in range(int(door[0] / SLAT) + 1, int(door[-1] / SLAT) + 1):
    i = int(np.searchsorted(door, k * SLAT))
    if i >= len(t): break
    much = min(1.0, (fast[i] / 1.6) ** 0.6)
    for late in (0, rng.uniform(0.006, 0.02)):
        put(t[i] + late, clack(rng.uniform(0.85, 1.15)), much * rng.uniform(0.25, 0.6))
# The curtain rumbles as a whole and scrapes along the rust.
rolls = np.clip(fast / 1.7, 0, 1.2)
shake = 0.7 + 0.3 * np.sin(2 * np.pi * door / SLAT)
out[:len(t)] += band(rng.standard_normal(len(t)), 90, 420) * rolls ** 0.8 * shake * 0.9
out[:len(t)] += band(rng.standard_normal(len(t)), 1300, 3800) * rolls * shake * 0.16
# It is stuck: each pull begins with a jerk, and the first two squeal.
for when, loud in ((0.56, 0.9), (2.01, 1.0), (3.06, 0.8)):
    put(when, thud(105, 0.05), loud)
    for k in range(4): put(when + 0.02 + k * 0.035 + rng.uniform(0, 0.012), clack(0.8), 0.45 * loud * 0.75 ** k)
for when, long, a, b in ((0.66, 0.3, 780, 1050), (2.1, 0.42, 700, 1180)):
    u = np.arange(int(RATE * long)) / RATE
    pitch = a + (b - a) * (u / long) + 35 * np.interp(u, np.linspace(0, long, 14), rng.standard_normal(14))
    phase = 2 * np.pi * np.cumsum(pitch) / RATE
    put(when, (np.sin(phase) + 0.5 * np.sin(2 * phase) + 0.25 * np.sin(3 * phase)) * np.sin(np.pi * u / long) ** 1.5 * (0.7 + 0.3 * np.sin(2 * np.pi * 38 * u)), 0.13)
# Then it is all the way up, and shivers for a moment.
top = t[np.searchsorted(door, 0.972 * HIGH)]
put(top, thud(82, 0.09), 0.8)
for k in range(6): put(top + 0.01 + k * 0.05 + rng.uniform(0, 0.02), clack(0.75), 0.4 * 0.7 ** k)

# The hall behind it.
u = np.arange(int(RATE * 0.55)) / RATE
hall = band(rng.standard_normal(len(u)), 150, 3000) * np.exp(-u / 0.12)
wet = fftconvolve(out, hall / np.sqrt((hall ** 2).sum()))[:len(out)]
out = (out + 0.3 * wet)[:len(t)]
# Softer as soon as Pak Darmo begins to talk.
out *= np.interp(t, [0, 3.05, 3.3, LONG], [1, 1, 0.5, 0.5]) * np.interp(t, [0, LONG - 0.5, LONG], [1, 1, 0])
out = np.tanh(out / np.abs(out).max() * 1.6)
out *= 0.5 / np.abs(out).max()
with wave.open(sys.argv[1], "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
    f.writeframes((out * 32767).astype("<i2").tobytes())
part = lambda a, b: float(np.sqrt((out[int(a * RATE):int(b * RATE)] ** 2).mean()))
print("top at %.2f" % top, "loud", {f"{a}-{b}": round(part(a, b), 3) for a, b in ((0.5, 1.0), (2, 2.6), (3.05, 3.3), (3.3, 3.8), (3.8, 4.6), (4.8, 5.8))}, "peak", float(np.abs(out).max()))
