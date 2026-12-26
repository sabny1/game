"""Cuts the recordings in public/sounds out of the originals listed in docs/sounds.md.

python scripts/build-sounds.py <folder with the originals as .npy, 44100 Hz, mono>

An engine changes its revs all the time, so each stretch is first bent until its pitch stands
still. Then it can repeat without a seam, and the game plays it faster or slower.
"""
import sys, wave
import numpy as np

SRC, OUT, RATE, SEND = sys.argv[1], sys.argv[2], 44100, 32000


def track(a, low, high, hop=0.02, n=8192):
    """The pitch at every step: the one whose first harmonics together are loudest, without leaps."""
    window, grid = np.hanning(n), np.geomspace(low, high, 260)
    padded = np.pad(a, n // 2)
    score = []
    for at in range(0, len(a), int(hop * RATE)):
        loud = np.log(np.abs(np.fft.rfft(padded[at : at + n] * window, n * 4)) + 1e-4)
        bins = np.fft.rfftfreq(n * 4, 1 / RATE)
        score.append(sum(np.interp(grid * k, bins, loud) / k**0.4 for k in (1, 2, 3, 4)))
    score = np.array(score)
    best, came = score[0], []
    steps = np.arange(len(grid))
    cost = 0.02 * np.abs(steps[:, None] - steps[None])
    for row in score[1:]:
        whole = best[None] - cost
        came.append(whole.argmax(1))
        best = whole.max(1) + row
    path = [best.argmax()]
    for back in reversed(came):
        path.append(back[path[-1]])
    return grid[np.array(path[::-1])]


def loudness(a, size):
    """How loud it is around each sample, over `size` samples to either side."""
    total = np.concatenate([[0], np.cumsum(np.pad(a**2, size, "reflect"))])
    return np.sqrt(np.maximum(0, total[2 * size :][: len(a)] - total[: len(a)]) / (2 * size))


def steady(name, start, end, low, high):
    a = np.load(f"{SRC}/{name}.npy")[int(start * RATE) : int(end * RATE)].astype(float)
    pitch = track(a, low, high)
    pitch = np.convolve(np.pad(pitch, 4, "edge"), np.ones(9) / 9, "valid")
    middle = float(np.median(pitch))
    each = np.interp(np.arange(len(a)), np.arange(len(pitch)) * 0.02 * RATE, pitch)
    turned = np.concatenate([[0], np.cumsum(each / RATE)[:-1]])
    even = np.interp(np.arange(0, turned[-1], middle / SEND), turned, a)
    # Rumble of wind and of the hand holding the microphone.
    spectrum, f = np.fft.rfft(even), np.fft.rfftfreq(len(even), 1 / SEND)
    even = np.fft.irfft(spectrum * np.clip((f - 18) / 14, 0, 1), len(even))
    # An even loudness all the way.
    level = loudness(even, int(0.1 * SEND))
    even /= level + level.mean() * 0.2
    blend = int(0.18 * SEND)
    cycles = int((len(even) - blend) * middle / SEND / 4) * 4
    length = round(cycles * SEND / middle)
    out = even[:length].copy()
    t = np.linspace(0, np.pi / 2, blend)
    out[:blend] = out[:blend] * np.sin(t) + even[length : length + blend] * np.cos(t)
    return out / np.sqrt((out**2).mean()) * 0.16, middle, (pitch.min(), pitch.max())


def save(name, a):
    with wave.open(f"{OUT}/{name}.wav", "wb") as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(SEND)
        f.writeframes((np.tanh(a * 1.1) * 32000).astype("<i2").tobytes())


CUTS = {
    "exhaust-1": ("exhaust", 3.0, 6.6, 38, 60),
    "exhaust-2": ("exhaust", 11.7, 13.3, 50, 90),
    "exhaust-3": ("exhaust", 14.6, 17.6, 60, 130),
    "gunning-1": ("mini", 14.0, 16.3, 100, 200),
    "gunning-2": ("mini", 5.95, 7.45, 120, 215),
    "vee-1": ("v8", 60.0, 63.0, 30, 70),
    "bigbike-1": ("moto", 10.9, 12.4, 45, 110),
    "bigbike-2": ("moto", 12.4, 14.4, 90, 200),
    "moped-1": ("bike98", 76.0, 79.0, 15, 45),
    "moped-2": ("bike98", 50.0, 53.0, 20, 90),
}
# Stretches of talk without anybody shouting or laughing close to the microphone.
TALK = {"talk-few": ("cafe", 8.8, 30), "talk-many": ("flea", 62, 40)}


def talk(name, start, seconds):
    """Repeats after `seconds`, and goes on for half a second more: MP3 needs some slack."""
    blend = 2 * RATE
    a = np.load(f"{SRC}/{name}.npy")[int(start * RATE) :][: seconds * RATE + blend].astype(float)
    spectrum, f = np.fft.rfft(a), np.fft.rfftfreq(len(a), 1 / RATE)
    a = np.fft.irfft(spectrum * np.clip((f - 90) / 60, 0, 1), len(a))
    level = loudness(a, RATE // 2)
    a /= level + level.mean() * 0.5
    t = np.linspace(0, np.pi / 2, blend)
    out = a[: seconds * RATE].copy()
    out[:blend] = out[:blend] * np.sin(t) + a[seconds * RATE :] * np.cos(t)
    return np.concatenate([out, out[: RATE // 2]]) / np.sqrt((out**2).mean()) * 0.13


if __name__ == "__main__":
    for name, cut in TALK.items():
        np.save(f"{SRC}/{name}.npy", np.tanh(talk(*cut)).astype("float32"))
    for name, cut in CUTS.items():
        out, pitch, span = steady(*cut)
        save(name, out)
        print(f"{name:10} {pitch:6.1f} Hz, was {span[0]:.0f}-{span[1]:.0f}, {len(out) / SEND:.2f} s")
