"""Sculpting by formula: soft shapes that melt together or carve into each other.

A Clay holds the distance to its surface at every point of a grid. Each stroke
adds or removes an egg or a limb, with `soft` metres of blending. Units are
metres; +Y is where the face looks.
"""
import bpy
import numpy as np
import openvdb


class Clay:
    def __init__(self, low, high, voxel):
        self.low, self.voxel = np.array(low, np.float32), voxel
        axes = [np.arange(a, b, voxel, dtype=np.float32) for a, b in zip(low, high)]
        self.axes = axes
        self.field = np.full([len(a) for a in axes], 1.0, np.float32)

    def _box(self, centre, reach):
        """Only the part of the grid a stroke can change, to save time."""
        slices, parts = [], []
        for axis, c, r in zip(self.axes, centre, reach):
            i, j = np.searchsorted(axis, (c - r, c + r))
            slices.append(slice(i, j))
            parts.append(axis[i:j])
        return tuple(slices), np.meshgrid(*parts, indexing="ij", sparse=True)

    def _apply(self, box, d, soft, carve):
        f = self.field[box]
        soft = max(soft, 1e-5)
        if carve:
            h = np.maximum(soft - np.abs(f + d), 0) / soft
            self.field[box] = np.maximum(f, -d) + h * h * soft / 4
        else:
            h = np.maximum(soft - np.abs(f - d), 0) / soft
            self.field[box] = np.minimum(f, d) - h * h * soft / 4

    def egg(self, at, size, soft=0.01, carve=False, turn=None):
        """`turn` is (axis, angle) with axis 0, 1 or 2."""
        at, size = np.array(at, np.float32), np.array(size, np.float32)
        box, (x, y, z) = self._box(at, np.full(3, size.max()) + soft + 0.03)
        p = [x - at[0], y - at[1], z - at[2]]
        if turn:
            axis, angle = turn
            i, j = [(1, 2), (2, 0), (0, 1)][axis]
            c, s = np.cos(angle), np.sin(angle)
            p[i], p[j] = p[i] * c + p[j] * s, p[j] * c - p[i] * s
        a = np.sqrt(sum((q / r) ** 2 for q, r in zip(p, size)))
        b = np.sqrt(sum((q / (r * r)) ** 2 for q, r in zip(p, size)))
        self._apply(box, a * (a - 1) / np.maximum(b, 1e-6), soft, carve)
        return self

    def limb(self, points, radii, soft=0.01, carve=False, flat=(1, 1, 1)):
        """A chain of tapered rods. `flat` squeezes its section along the axes."""
        points = [np.array(p, np.float32) for p in points]
        f = np.array(flat, np.float32)
        low, high = np.min(points, 0), np.max(points, 0)
        box, (x, y, z) = self._box((low + high) / 2, (high - low) / 2 + max(radii) * max(1, *(f)) + soft + 0.03)
        best = None
        for a, b, ra, rb in zip(points, points[1:], radii, radii[1:]):
            ba = b - a
            t = np.clip(((x - a[0]) * ba[0] + (y - a[1]) * ba[1] + (z - a[2]) * ba[2]) / max(ba @ ba, 1e-9), 0, 1)
            d = np.sqrt(sum(((q - a[k] - ba[k] * t) / f[k]) ** 2 for k, q in enumerate((x, y, z)))) - (ra + (rb - ra) * t)
            d *= f.min()
            best = d if best is None else np.minimum(best, d)
        self._apply(box, best, soft, carve)
        return self

    def both(self, stroke, at, *rest, **more):
        """The same stroke on the left and the right."""
        for s in (-1, 1):
            flip = lambda p: (p[0] * s, *p[1:])
            turn = more.get("turn")
            extra = {**more, "turn": (turn[0], turn[1] * (s if turn[0] != 0 else 1))} if turn else more
            getattr(self, stroke)([flip(p) for p in at] if stroke == "limb" else flip(at), *rest, **extra)
        return self

    def mesh(self, name):
        grid = openvdb.FloatGrid(1.0)
        grid.copyFromArray(self.field.astype(float))
        points, quads = grid.convertToQuads(0.0)
        points = np.asarray(points) * self.voxel + self.low
        me = bpy.data.meshes.new(name)
        me.from_pydata(points.tolist(), [], np.asarray(quads).tolist())
        me.update()
        # Outwards is where the distance grows.
        n = np.zeros(len(me.polygons) * 3)
        me.polygons.foreach_get("normal", n)
        c = np.zeros(len(me.polygons) * 3)
        me.polygons.foreach_get("center", c)
        at = np.clip(((c.reshape(-1, 3) + n.reshape(-1, 3) * self.voxel * 1.5 - self.low) / self.voxel).round().astype(int), 0, np.array(self.field.shape) - 1)
        if np.mean(self.field[tuple(at.T)] < 0) > 0.5:
            me.flip_normals()
        me.shade_smooth()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o


def spots(o):
    """Vertex positions as an array."""
    v = np.zeros(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get("co", v)
    return v.reshape(-1, 3)


def paint(o, name, colours):
    """Stores one colour per vertex, linear."""
    layer = o.data.color_attributes.new(name, "FLOAT_COLOR", "POINT")
    full = np.ones((len(o.data.vertices), 4), np.float32)
    full[:, : colours.shape[1]] = colours
    layer.data.foreach_set("color", full.ravel())
