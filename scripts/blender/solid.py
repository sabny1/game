"""Colours, flat-sided shapes and raised letters shared by the town's building scripts."""
import math

import bpy

from shapes import new_object, scene

COLOURS = {
    # name: colour, roughness, metalness
    "plaster": ((0.8, 0.8, 0.8), 0.9, 0),
    "metal": ((0.022, 0.024, 0.027), 0.42, 0.6),
    "timber": ((0.2, 0.095, 0.045), 0.6, 0),
    "glass": ((0.02, 0.025, 0.03), 0.05, 0),
    # Takes the colour of a shop's doors or a window's frames.
    "paint": ((0.16, 0.34, 0.27), 0.5, 0),
    # An open shop: the game shows shelves behind it.
    "room": ((0.05, 0.04, 0.03), 0.9, 0),
    "wall-white": ((0.86, 0.84, 0.78), 0.9, 0),
    "wall-cream": ((0.82, 0.68, 0.42), 0.9, 0),
    "wall-base": ((0.3, 0.29, 0.27), 0.9, 0),
    "roof-red": ((0.2, 0.05, 0.032), 0.8, 0),
    "roof-dark": ((0.075, 0.026, 0.024), 0.8, 0),
    "copper": ((0.24, 0.085, 0.04), 0.5, 0.25),
    "stone": ((0.06, 0.062, 0.066), 0.5, 0),
    "stone-light": ((0.27, 0.265, 0.25), 0.75, 0),
    "gold": ((0.6, 0.36, 0.09), 0.35, 0.8),
    "water": ((0.012, 0.024, 0.02), 0.06, 0),
    "leaf": ((0.055, 0.12, 0.03), 0.6, 0),
    "bloom": ((0.75, 0.32, 0.42), 0.6, 0),
    "trunk": ((0.36, 0.34, 0.3), 0.85, 0),
    "crownshaft": ((0.13, 0.22, 0.06), 0.45, 0),
    "frond": ((0.06, 0.115, 0.025), 0.55, 0),
    "letters": ((0.9, 0.9, 0.88), 0.5, 0),
    "letters-red": ((0.55, 0.035, 0.02), 0.5, 0),
    "mosque-green": ((0.16, 0.33, 0.24), 0.45, 0),
    "dome-tile": ((0.5, 0.62, 0.52), 0.35, 0),
    # City hall: warm lamps shine up its walls after dark.
    "wall-lit": ((0.83, 0.81, 0.75), 0.9, 0),
    "roof-tile": ((0.155, 0.056, 0.043), 0.8, 0),
    "wall-pink": ((0.74, 0.5, 0.42), 0.9, 0),
    "roof-slate": ((0.052, 0.036, 0.035), 0.75, 0),
    "door-red": ((0.2, 0.04, 0.025), 0.6, 0),
    "canopy-dark": ((0.05, 0.052, 0.055), 0.6, 0.2),
    # The city council: blue-grey piers and maroon shutters.
    "trim-blue": ((0.125, 0.15, 0.18), 0.85, 0),
    "shutter": ((0.075, 0.022, 0.018), 0.65, 0),
    # Schools, café and army hall around the Tugu.
    "school-green": ((0.028, 0.06, 0.05), 0.7, 0),
    "brick-red": ((0.24, 0.045, 0.035), 0.8, 0),
    "maroon": ((0.055, 0.022, 0.02), 0.75, 0),
    "roof-brown": ((0.115, 0.075, 0.058), 0.85, 0),
    "roof-tile-old": ((0.2, 0.095, 0.065), 0.85, 0),
    "roof-olive": ((0.42, 0.41, 0.2), 0.6, 0),
    "wall-olive": ((0.5, 0.46, 0.27), 0.85, 0),
    "wall-cream-pale": ((0.78, 0.74, 0.62), 0.9, 0),
    "fence-black": ((0.022, 0.022, 0.024), 0.75, 0),
    "fence-slate": ((0.06, 0.066, 0.08), 0.85, 0),
    "gate-blue": ((0.03, 0.17, 0.45), 0.5, 0),
    "sign-gold": ((0.62, 0.4, 0.06), 0.45, 0.2),
    "sign-pink": ((0.62, 0.05, 0.12), 0.5, 0),
    "sign-green": ((0.03, 0.26, 0.08), 0.5, 0),
    "marble": ((0.55, 0.52, 0.46), 0.4, 0),
    "army-green": ((0.035, 0.33, 0.19), 0.7, 0),
    "rubble": ((0.2, 0.185, 0.16), 0.95, 0),
    "timber-dark": ((0.04, 0.022, 0.014), 0.6, 0),
    "umbrella": ((0.035, 0.035, 0.04), 0.8, 0),
    "lamp-warm": ((1.0, 0.72, 0.36), 0.5, 0),
    "bulb": ((1.0, 0.72, 0.36), 0.5, 0),
    "yard": ((0.075, 0.075, 0.08), 0.95, 0),
}
for name, (colour, rough, metal) in COLOURS.items():
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal

# Game to Blender: (x, y, z) becomes (x, -z, y). Shapes are gathered as triples
# of (corner list, material) and become one object at the end.


class Shape:
    def __init__(self):
        self.verts, self.faces, self.materials = [], [], []

    def quad(self, corners, material):
        """Corners run anticlockwise as seen from the front."""
        at = len(self.verts)
        self.verts += [(x, -z, y) for x, y, z in corners]
        self.faces.append(tuple(range(at, at + len(corners))))
        self.materials.append(material)

    def box(self, x0, y0, z0, x1, y1, z1, material, skip=""):
        p = lambda i: ((x0, x1)[i & 1], (y0, y1)[i >> 1 & 1], (z0, z1)[i >> 2 & 1])
        for key, side in {"f": (4, 5, 7, 6), "b": (1, 0, 2, 3), "l": (0, 4, 6, 2), "r": (5, 1, 3, 7), "t": (6, 7, 3, 2), "d": (0, 1, 5, 4)}.items():
            if key not in skip:
                self.quad([p(i) for i in side], material)

    def wall(self, x0, y0, x1, y1, z, openings, material, depth=0.2, back=False):
        """A flat wall with rectangular holes and the thickness around each hole."""
        turn = -1 if back else 1
        xs = sorted({x0, x1, *(v for o in openings for v in (o[0], o[2]))})
        ys = sorted({y0, y1, *(v for o in openings for v in (o[1], o[3]))})
        for a, b in zip(xs, xs[1:]):
            for c, d in zip(ys, ys[1:]):
                mx, my = (a + b) / 2, (c + d) / 2
                if any(o[0] < mx < o[2] and o[1] < my < o[3] for o in openings):
                    continue
                corners = [(a, c, z), (b, c, z), (b, d, z), (a, d, z)]
                self.quad(corners[::turn], material)
        for a, c, b, d in openings:
            e = z - depth * turn
            for side in ([(a, c, e), (a, c, z), (a, d, z), (a, d, e)][::-1], [(b, c, z), (b, c, e), (b, d, e), (b, d, z)][::-1],
                         [(a, c, e), (b, c, e), (b, c, z), (a, c, z)][::-1], [(a, d, z), (b, d, z), (b, d, e), (a, d, e)][::-1]):
                self.quad(side[::turn], material)

    def window(self, x0, y0, x1, y1, z, bars=(), rails=(), frame="metal", width=0.06, proud=0.05):
        """Glass with a frame. `bars` and `rails` are positions of inner members."""
        self.quad([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], "glass")
        for x in (x0 + width / 2, x1 - width / 2, *bars):
            self.box(x - width / 2, y0, z, x + width / 2, y1, z + proud, frame, "b")
        for y in (y0 + width / 2, y1 - width / 2, *rails):
            self.box(x0, y - width / 2, z, x1, y + width / 2, z + proud * 0.92, frame, "b")

    def hip(self, x0, z0, x1, z1, y, height, material, over=0.8, ridge=None):
        """A tiled roof that slopes to all four sides."""
        x0, z0, x1, z1 = x0 - over, z0 - over, x1 + over, z1 + over
        w, d = x1 - x0, z1 - z0
        inset = min(w, d) / 2 if ridge is None else ridge
        cx, cz, top = (x0 + x1) / 2, (z0 + z1) / 2, y + height
        if w >= d:
            a, b = (x0 + inset, top, cz), (x1 - inset, top, cz)
            self.quad([(x0, y, z1), (x1, y, z1), b, a], material)
            self.quad([(x1, y, z0), (x0, y, z0), a, b], material)
            self.quad([(x0, y, z0), (x0, y, z1), a], material)
            self.quad([(x1, y, z1), (x1, y, z0), b], material)
        else:
            a, b = (cx, top, z0 + inset), (cx, top, z1 - inset)
            self.quad([(x0, y, z0), (x0, y, z1), b, a], material)
            self.quad([(x1, y, z1), (x1, y, z0), a, b], material)
            self.quad([(x0, y, z1), (x1, y, z1), b], material)
            self.quad([(x1, y, z0), (x0, y, z0), a], material)
        self.box(x0, y - 0.22, z0, x1, y, z1, "wall-white" if material.startswith("roof") else material, "t")

    def spin(self, profile, material, x=0, z=0, sides=24, turn=0):
        """Rings of (radius, height) around a vertical axis."""
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            for k in range(sides):
                a, b = (2 * math.pi * (k + o) / sides + turn for o in (0, 1))
                p = lambda r, y, t: (x + r * math.sin(t), y, z + r * math.cos(t))
                ring = [p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a)]
                if r0 < 1e-4:
                    ring = ring[1:]
                elif r1 < 1e-4:
                    ring = ring[:3]
                self.quad(ring, material)

    def object(self, name, smooth=False, angle=30):
        return new_object(name, self.verts, self.faces, self.materials, smooth, angle)


def lettering(text, size, at, lean=0.0, material="letters", swell=0.0, facing=0.0, spacing=1.0):
    """Raised letters at a place in the game, looking the way `facing` says."""
    curve = bpy.data.curves.new("text", "FONT")
    curve.body, curve.size, curve.align_x, curve.extrude = text, size, "CENTER", 0.05
    curve.offset, curve.space_line, curve.resolution_u = swell, spacing, 4
    o = bpy.data.objects.new("text", curve)
    scene.collection.objects.link(o)
    o.location = (at[0], -at[2], at[1])
    o.rotation_euler = (math.pi / 2 + lean, 0, facing)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    o.data.materials.append(bpy.data.materials[material])
    return o
