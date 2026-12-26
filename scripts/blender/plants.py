"""Plants for the houses: only where they stand. The game draws them with real leaves.

The models (shrub, hedge, bush, croton, tuft) are in gardens.py. row.py and ring.py each
write a list, which src/game/plants.ts reads.
"""
import json
import math
import random

GREEN = ["#5d7a2a", "#48661f", "#6d8a2c"]
MIXED = GREEN + ["#8d8a35", "#7a4a2c", "#5a6f25"]
PALE = ["#9aa052", "#a9a75c", "#868f45"]
_list = []
_r = random.Random(41)


def plant(thing, x, y, z, size=1.0, tones=GREEN, facing=None):
    """Game coordinates; y is the height above the pavement."""
    _list.append({"thing": thing, "x": round(x, 2), "z": round(z, 2), "lift": round(y, 2), "size": round(size, 2), "facing": round(_r.uniform(0, 6.28) if facing is None else facing, 3), "tint": _r.choice(tones)})


def row(p, q, y, high, tones=GREEN):
    """A clipped hedge from p to q."""
    long, size = math.hypot(q[0] - p[0], q[1] - p[1]), high / 0.47
    n = max(1, round(long / (size * 0.96)))
    for k in range(n):
        t = (k + 0.5) / n
        plant("hedge", p[0] + (q[0] - p[0]) * t, y, p[1] + (q[1] - p[1]) * t, size, tones[:1] * 3 + tones, math.atan2(-(q[1] - p[1]), q[0] - p[0]) + (math.pi if k % 2 else 0))


def write(path):
    json.dump(_list, open(path, "w"))
