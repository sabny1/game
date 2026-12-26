"""Bengkel Kolektif ("Bengkel Roda Teduh") — Malang 1970s family workshop.

Run headless:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P scripts/blender/missions-bengkel.py -- preview

Coordinate convention:
  Game: +x right, +y up, +z front (towards street). Origin (0,0,0) at front wall center on ground.
  Blender: (x, y, z) = (x_game, -z_game, y_game), so front faces -Y, building goes +Y (0..9m),
  front yard goes -Y (0..-5.5m), up is +Z.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["preview"]
OUT_DIR = os.path.abspath("assets/build/missions")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(hex_str):
    h = hex_str.lstrip("#")
    vals = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in vals)


MATS = {}


def get_mat(name, hex_col, rough=0.85, metal=0.0, emit=0.0, emit_col=None, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    col = srgb_to_linear(hex_col)
    bsdf.inputs["Base Color"].default_value = (*col, alpha)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit > 0.0:
        ec = srgb_to_linear(emit_col or hex_col)
        bsdf.inputs["Emission Color"].default_value = (*ec, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
    MATS[name] = m
    return m


def init_materials():
    # Colours from our Malang city palette
    get_mat("wall_cream", "#ecd59a", 0.88, 0.0)
    get_mat("wall_cream_aged", "#cfcbc0", 0.90, 0.0)
    get_mat("wall_dado_green", "#2f4a3a", 0.84, 0.0)
    get_mat("wall_dado_grey", "#8d8a80", 0.88, 0.0)
    get_mat("wall_side", "#b8b3a6", 0.92, 0.0)
    get_mat("wall_inside", "#d9d2bf", 0.90, 0.0)
    get_mat("concrete", "#8d8a82", 0.86, 0.0)
    get_mat("concrete_stain", "#5c5952", 0.78, 0.0)
    get_mat("oil_stain", "#262523", 0.25, 0.0)
    get_mat("iron", "#23262a", 0.45, 0.75)
    get_mat("zinc_a", "#a7a59c", 0.50, 0.65)
    get_mat("zinc_b", "#8d8a80", 0.55, 0.60)
    get_mat("zinc_rust", "#7d6048", 0.72, 0.35)
    get_mat("wood_a", "#5a3a26", 0.75, 0.0)
    get_mat("wood_b", "#6d4a30", 0.72, 0.0)
    get_mat("shutter_blue", "#687a86", 0.58, 0.45)
    get_mat("shutter_rust", "#6e5340", 0.78, 0.30)
    get_mat("glass_nako", "#2d3c40", 0.12, 0.0, alpha=0.65)
    get_mat("lift_blue", "#225588", 0.38, 0.55)
    get_mat("tool_red", "#9e2a22", 0.36, 0.45)
    get_mat("rubber", "#1c1d1f", 0.88, 0.0)
    get_mat("aluminum", "#9ea2a6", 0.35, 0.85)
    get_mat("tank_orange", "#c8763c", 0.45, 0.0)
    get_mat("tarp", "#3a4d5c", 0.85, 0.0)
    get_mat("cardboard", "#8e7350", 0.90, 0.0)
    get_mat("plastic_chair", "#386b4c", 0.42, 0.0)
    get_mat("thermos", "#b5483a", 0.30, 0.20)
    get_mat("sign_paint", "#253b2f", 0.85, 0.0)
    get_mat("sign_red", "#8c2620", 0.82, 0.0)
    get_mat("foliage", "#395e33", 0.82, 0.0)
    get_mat("clay_pot", "#9a5638", 0.85, 0.0)
    # Emissive / glow materials
    get_mat("glow_warm", "#ffdfa6", 0.25, 0.0, emit=8.0, emit_col="#ffd28a")
    get_mat("glow_tube", "#fff5e4", 0.20, 0.0, emit=6.5, emit_col="#fff0d4")
    get_mat("glow_race", "#ff2a22", 0.20, 0.0, emit=12.0, emit_col="#ff2a1e")
    get_mat("glow_restore", "#ffae2b", 0.20, 0.0, emit=10.0, emit_col="#ffb236")
    get_mat("glow_daily", "#26d4b8", 0.20, 0.0, emit=10.0, emit_col="#20e0c0")
    get_mat("car_red", "#6b1116", 0.22, 0.35)


# ---- Geometry helpers (in GAME coordinates: x right, y up, z front) ----

def g2b(x, y, z):
    """Game (x, y, z) -> Blender (x, -z, y)."""
    return Vector((x, -z, y))


class Builder:
    """Collects beveled solids and builds one clean mesh object."""

    def __init__(self, name, pivot=(0.0, 0.0, 0.0)):
        self.name = name
        self.pivot = Vector(g2b(*pivot))
        self.bm = bmesh.new()
        self.mat_list = []

    def _mat_idx(self, mat_name):
        if mat_name not in self.mat_list:
            self.mat_list.append(mat_name)
        return self.mat_list.index(mat_name)

    def box(self, x0, y0, z0, x1, y1, z1, mat, bevel=0.008, rot=None):
        """Box in game coordinates: x in [x0,x1], y up in [y0,y1], z front in [z0,z1]."""
        cx, cy, cz = (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2
        sx, sy, sz = abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)
        if sx < 1e-4 or sy < 1e-4 or sz < 1e-4:
            return
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0)
        # In Blender: X=sx, Y=sz, Z=sy
        bmesh.ops.scale(tmp, vec=(sx, sz, sy), verts=tmp.verts)
        if bevel > 0.0:
            lim = min(sx, sy, sz) * 0.42
            b = min(bevel, lim)
            if b > 0.001:
                bmesh.ops.bevel(tmp, geom=list(tmp.edges), offset=b, segments=1, affect="EDGES", profile=0.5)
        if rot is not None:
            bmesh.ops.rotate(tmp, cent=(0, 0, 0), matrix=rot, verts=tmp.verts)
        pos = g2b(cx, cy, cz) - self.pivot
        bmesh.ops.translate(tmp, vec=pos, verts=tmp.verts)
        mi = self._mat_idx(mat)
        for f in tmp.faces:
            f.material_index = mi
        self._merge(tmp)
        tmp.free()

    def cylinder(self, p0, p1, r, mat, segs=12):
        """Cylinder between two game-space points."""
        a = g2b(*p0) - self.pivot
        b = g2b(*p1) - self.pivot
        d = b - a
        length = d.length
        if length < 1e-4:
            return
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, cap_tris=False, segments=segs, radius1=r, radius2=r, depth=length)
        rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()
        bmesh.ops.rotate(tmp, cent=(0, 0, 0), matrix=rot, verts=tmp.verts)
        bmesh.ops.translate(tmp, vec=(a + b) * 0.5, verts=tmp.verts)
        mi = self._mat_idx(mat)
        for f in tmp.faces:
            f.material_index = mi
        self._merge(tmp)
        tmp.free()

    def corrugated(self, x0, x1, y_front, z_front, y_back, z_back, mats=("zinc_a", "zinc_b", "zinc_rust"), step=0.16, seed=7):
        """Corrugated zinc roof/canopy sheet with patched panels of different age."""
        rng = random.Random(seed)
        n = max(4, round((x1 - x0) / step))
        mi_list = [self._mat_idx(m) for m in mats]
        panel_mat = mi_list[0]
        # Build ridge/valley profile
        for k in range(n):
            if k % 6 == 0:
                panel_mat = rng.choices(mi_list, weights=[0.5, 0.35, 0.15])[0]
            xa = x0 + (x1 - x0) * k / n
            xb = x0 + (x1 - x0) * (k + 1) / n
            xm = (xa + xb) * 0.5
            h = 0.032
            pts = [
                (xa, y_front, z_front), (xm, y_front + h, z_front), (xb, y_front, z_front),
                (xa, y_back, z_back), (xm, y_back + h, z_back), (xb, y_back, z_back),
            ]
            vs = [self.bm.verts.new(g2b(*p) - self.pivot) for p in pts]
            # Top two slopes
            for quad in ((vs[0], vs[1], vs[4], vs[3]), (vs[1], vs[2], vs[5], vs[4])):
                f = self.bm.faces.new(quad)
                f.material_index = panel_mat
            # Underside thickness (0.015m)
            vs_d = [self.bm.verts.new(g2b(p[0], p[1] - 0.016, p[2]) - self.pivot) for p in pts]
            for quad in ((vs_d[3], vs_d[4], vs_d[1], vs_d[0]), (vs_d[4], vs_d[5], vs_d[2], vs_d[1])):
                f = self.bm.faces.new(quad)
                f.material_index = self._mat_idx("zinc_b")

    def _merge(self, other):
        vmap = {}
        for v in other.verts:
            vmap[v.index] = self.bm.verts.new(v.co)
        for f in other.faces:
            try:
                nf = self.bm.faces.new([vmap[v.index] for v in f.verts])
                nf.material_index = f.material_index
            except ValueError:
                pass

    def build(self, collection):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mn in self.mat_list:
            mesh.materials.append(MATS[mn])
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(38))
        obj = bpy.data.objects.new(self.name, mesh)
        obj.location = self.pivot
        collection.objects.link(obj)
        return obj


def build_workshop():
    col = bpy.context.scene.collection

    # Dimensions (game coords: x in [-5.5, 5.5], z in [-9.0, 0.0], front yard z in [0.0, 5.5])
    W_HALF = 5.5
    D = 9.0
    T = 0.22       # wall thickness
    H_WALL = 4.65  # side/front parapet height
    H_PEAK = 5.15  # stepped low gunungan center height
    DADO = 0.90

    # Openings on front wall (z in [-T, 0]):
    # Door A: x in [-5.0, -1.7] (3.3 m), y in [0.04, 3.05]
    # Door B: x in [-1.2, 2.1]  (3.3 m), y in [0.04, 3.05]
    # Nako window: x in [2.65, 3.85] (1.2 m), y in [1.10, 2.35]
    # Small timber door: x in [4.25, 5.15] (0.9 m), y in [0.04, 2.18]
    DA0, DA1 = -5.0, -1.7
    DB0, DB1 = -1.2, 2.1
    WK0, WK1 = 2.65, 3.85
    PD0, PD1 = 4.25, 5.15

    # ==================== 1. SHELL ====================
    sh = Builder("shell")

    # Inside concrete floor (slightly raised 4 cm above yard)
    sh.box(-W_HALF, 0.0, -D, W_HALF, 0.04, 0.0, "concrete", bevel=0.006)
    # Oil stain under Bay A lift & Bay B work area
    sh.box(-4.2, 0.041, -6.2, -2.2, 0.046, -2.5, "oil_stain", bevel=0.002)
    sh.box(-0.6, 0.041, -5.5, 1.5, 0.046, -2.8, "concrete_stain", bevel=0.002)

    # Front yard (concrete slab z: 0.0 .. 5.2, plus covered gutter z: 5.2 .. 5.65)
    sh.box(-W_HALF - 0.1, -0.02, 0.0, W_HALF + 0.1, 0.02, 5.20, "concrete", bevel=0.006)
    # Yard cracks / oil stains / repair patches
    sh.box(-0.4, 0.021, 1.1, 1.8, 0.025, 3.8, "concrete_stain", bevel=0.002)
    sh.box(-4.0, 0.021, 0.6, -2.3, 0.025, 2.4, "oil_stain", bevel=0.002)
    # Covered gutter along street edge (z: 5.2 .. 5.65)
    sh.box(-W_HALF - 0.1, -0.04, 5.20, W_HALF + 0.1, 0.025, 5.65, "concrete_stain", bevel=0.006)
    # Steel grate slots in gutter
    for gx in (-4.4, -2.6, 0.2, 2.8, 4.4):
        sh.box(gx, 0.024, 5.26, gx + 0.9, 0.032, 5.58, "iron", bevel=0.003)

    # Front wall pillars (with green dado on bottom 0.90m, cream plaster above)
    pillars = [
        (-W_HALF, DA0),
        (DA1, DB0),
        (DB1, WK0),
        (WK1, PD0),
        (PD1, W_HALF),
    ]
    for px0, px1 in pillars:
        sh.box(px0, 0.0, -T, px1, DADO, 0.0, "wall_dado_green", bevel=0.008)
        sh.box(px0, DADO, -T, px1, 3.15, 0.0, "wall_cream", bevel=0.008)

    # Under nako window
    sh.box(WK0, 0.0, -T, WK1, DADO, 0.0, "wall_dado_green", bevel=0.008)
    sh.box(WK0, DADO, -T, WK1, 1.10, 0.0, "wall_cream", bevel=0.008)
    # Concrete window sill
    sh.box(WK0 - 0.06, 1.04, -T, WK1 + 0.06, 1.11, 0.08, "concrete", bevel=0.006)
    # Above nako window & wooden door up to 3.15m
    sh.box(WK0, 2.35, -T, WK1, 3.15, 0.0, "wall_cream", bevel=0.008)
    sh.box(PD0, 2.18, -T, PD1, 3.15, 0.0, "wall_cream", bevel=0.008)

    # Front lintel & upper facade band (3.15 .. H_WALL) with roster cutouts
    sh.box(-W_HALF, 3.15, -T, W_HALF, 3.45, 0.0, "wall_cream", bevel=0.008)
    # Roster row band (y: 3.45 .. 3.72) — pierced concrete ventilation blocks
    sh.box(-W_HALF, 3.45, -T, W_HALF, 3.72, -0.04, "wall_cream_aged", bevel=0.006)
    roster_zones = [(-4.8, -1.9), (-1.0, 1.9), (2.7, 5.1)]
    for rz0, rz1 in roster_zones:
        n_r = int((rz1 - rz0) / 0.24)
        for i in range(n_r):
            rx = rz0 + i * 0.24
            # Frame of each roster block
            sh.box(rx, 3.47, -0.05, rx + 0.21, 3.70, 0.015, "wall_cream_aged", bevel=0.004)
            sh.box(rx + 0.04, 3.51, -0.05, rx + 0.17, 3.66, 0.022, "iron", bevel=0.002)

    # Upper fascia (signage wall y: 3.72 .. H_WALL)
    sh.box(-W_HALF, 3.72, -T, W_HALF, H_WALL, 0.0, "wall_cream", bevel=0.01)

    # Stepped low gunungan (typical 1970s Malang roadside facade hiding the roof)
    sh.box(-3.6, H_WALL, -T, 3.6, H_WALL + 0.26, 0.0, "wall_cream", bevel=0.01)
    sh.box(-2.1, H_WALL + 0.26, -T, 2.1, H_PEAK, 0.0, "wall_cream", bevel=0.01)
    # Concrete coping / capping stones on every step
    sh.box(-W_HALF - 0.04, H_WALL, -T - 0.04, -3.56, H_WALL + 0.07, 0.06, "concrete", bevel=0.006)
    sh.box(3.56, H_WALL, -T - 0.04, W_HALF + 0.04, H_WALL + 0.07, 0.06, "concrete", bevel=0.006)
    sh.box(-3.64, H_WALL + 0.26, -T - 0.04, -2.06, H_WALL + 0.33, 0.06, "concrete", bevel=0.006)
    sh.box(2.06, H_WALL + 0.26, -T - 0.04, 3.64, H_WALL + 0.33, 0.06, "concrete", bevel=0.006)
    sh.box(-2.15, H_PEAK, -T - 0.04, 2.15, H_PEAK + 0.08, 0.07, "concrete", bevel=0.006)

    # Thin concrete cornice (lis beton) at y = 3.76 and sunshade slab (dak beton) at y = 3.22
    sh.box(-W_HALF - 0.04, 3.73, 0.0, W_HALF + 0.04, 3.81, 0.16, "concrete", bevel=0.006)
    # Dak beton pelindung matahari across Door B, nako, and wooden door (x: -1.35 .. +5.4)
    sh.box(-1.35, 3.16, 0.0, W_HALF + 0.02, 3.30, 0.78, "concrete", bevel=0.008)
    # Water drip lip under dak
    sh.box(-1.35, 3.12, 0.72, W_HALF + 0.02, 3.16, 0.78, "concrete_stain", bevel=0.004)

    # Hand-painted signboard band on upper facade (placeholder geometry for "BENGKEL RODA TEDUH")
    sh.box(-3.9, 3.92, 0.0, 3.9, 4.52, 0.02, "wall_cream_aged", bevel=0.003)
    sh.box(-3.86, 3.95, 0.02, 3.86, 3.99, 0.028, "sign_red", bevel=0.002)
    sh.box(-3.86, 4.46, 0.02, 3.86, 4.50, 0.028, "sign_red", bevel=0.002)

    # Side walls & back wall (plain aged plaster outside, cream inside)
    # Left wall (x = -5.5..-5.28), sloping roof from y=4.35 front down to y=3.65 back
    sh.box(-W_HALF, 0.0, -D, -W_HALF + T, DADO, -T, "wall_dado_grey", bevel=0.008)
    sh.box(-W_HALF, DADO, -D, -W_HALF + T, 4.35, -T, "wall_side", bevel=0.008)
    # Right wall
    sh.box(W_HALF - T, 0.0, -D, W_HALF, DADO, -T, "wall_dado_grey", bevel=0.008)
    sh.box(W_HALF - T, DADO, -D, W_HALF, 4.35, -T, "wall_side", bevel=0.008)
    # Back wall
    sh.box(-W_HALF, 0.0, -D, W_HALF, DADO, -D + T, "wall_dado_grey", bevel=0.008)
    sh.box(-W_HALF, DADO, -D, W_HALF, 3.80, -D + T, "wall_side", bevel=0.008)

    # Roof steel angle-iron trusses (rangka baja siku) visible inside
    for tz in (-1.6, -4.2, -6.8):
        y_r = 4.20 - (-tz / D) * 0.55
        sh.box(-W_HALF + T, y_r - 0.10, tz - 0.04, W_HALF - T, y_r, tz + 0.04, "iron", bevel=0.004)
        # Diagonal web bars
        for tx in (-3.6, -1.2, 1.2, 3.6):
            sh.cylinder((tx, y_r - 0.10, tz), (tx + 0.8, y_r + 0.12, tz), 0.018, "iron", 6)

    # Main corrugated zinc roof sloping front (y=4.35, z=-0.22) to back (y=3.70, z=-9.25)
    sh.corrugated(-W_HALF - 0.08, W_HALF + 0.08, 4.35, -0.22, 3.70, -9.25, step=0.18, seed=1974)

    # Gutter (talang) along back & left rain downspout pipe
    sh.box(-W_HALF - 0.14, 3.62, -9.36, W_HALF + 0.14, 3.74, -9.22, "zinc_b", bevel=0.005)
    sh.cylinder((-W_HALF - 0.06, 3.66, -9.28), (-W_HALF - 0.06, 0.18, -9.28), 0.045, "zinc_b", 8)
    # Front-left vertical rain pipe draining dak/canopy
    sh.cylinder((-W_HALF - 0.05, 3.80, -0.10), (-W_HALF - 0.05, 0.16, -0.10), 0.04, "zinc_b", 8)
    for clamp_y in (0.9, 2.1, 3.3):
        sh.box(-W_HALF - 0.10, clamp_y, -0.14, -W_HALF, clamp_y + 0.04, -0.06, "iron", bevel=0.003)

    # Front corrugated zinc canopy in front of Door A (x: -5.35..-1.45, z: 0.0..2.65)
    sh.corrugated(-5.35, -1.45, 2.75, 2.65, 3.22, 0.0, step=0.16, seed=42)
    # Thin steel canopy posts & rafters
    for px in (-5.25, -1.55):
        sh.cylinder((px, 0.02, 2.48), (px, 2.76, 2.48), 0.036, "iron", 8)
        sh.box(px - 0.05, 0.02, 2.43, px + 0.05, 0.16, 2.53, "concrete", bevel=0.005)
        sh.cylinder((px, 2.76, 2.48), (px, 3.20, 0.0), 0.028, "iron", 6)
    sh.cylinder((-5.30, 2.75, 2.48), (-1.50, 2.75, 2.48), 0.028, "iron", 6)

    # Small concrete deck & orange water tank (toren air) on rear-right roof corner
    sh.box(2.7, 3.80, -8.8, 5.2, 4.02, -6.5, "concrete", bevel=0.008)
    for dx, dz in ((3.4, -8.1), (4.5, -8.1), (4.5, -7.1), (3.4, -7.1)):
        sh.cylinder((dx, 4.02, dz), (dx, 4.95, dz), 0.028, "iron", 6)
    sh.box(3.35, 4.90, -8.15, 4.55, 4.98, -7.05, "iron", bevel=0.005)
    # Water tank body + ribs + lid
    sh.cylinder((3.95, 4.98, -7.6), (3.95, 6.08, -7.6), 0.48, "tank_orange", 16)
    sh.cylinder((3.95, 6.08, -7.6), (3.95, 6.24, -7.6), 0.28, "tank_orange", 14)
    sh.cylinder((3.95, 6.24, -7.6), (3.95, 6.32, -7.6), 0.16, "iron", 12)

    # Right side wall utilities: electric meter box + conduit + incoming wires
    sh.box(W_HALF, 1.65, -2.4, W_HALF + 0.14, 2.05, -2.05, "wall_cream_aged", bevel=0.005)
    sh.box(W_HALF + 0.13, 1.82, -2.32, W_HALF + 0.15, 1.98, -2.14, "iron", bevel=0.002)
    sh.cylinder((W_HALF + 0.05, 2.05, -2.22), (W_HALF + 0.05, 4.25, -2.22), 0.014, "iron", 6)
    sh.cylinder((W_HALF + 0.05, 4.25, -2.22), (W_HALF + 0.05, 4.18, -0.30), 0.012, "iron", 6)

    # Nako louvre window (x: WK0..WK1, y: 1.10..2.35)
    sh.box(WK0, 1.10, -T + 0.02, WK0 + 0.06, 2.35, -0.04, "wood_a", bevel=0.005)
    sh.box(WK1 - 0.06, 1.10, -T + 0.02, WK1, 2.35, -0.04, "wood_a", bevel=0.005)
    sh.box(WK0, 2.29, -T + 0.02, WK1, 2.35, -0.04, "wood_a", bevel=0.005)
    sh.box(WK0, 1.10, -T + 0.02, WK1, 1.16, -0.04, "wood_a", bevel=0.005)
    # Tilted glass blades (nako)
    tilt = Euler((math.radians(-22), 0, 0)).to_matrix()
    for k in range(8):
        ny = 1.22 + k * 0.135
        sh.box(WK0 + 0.07, ny, -0.15, WK1 - 0.07, ny + 0.11, -0.135, "glass_nako", bevel=0.002, rot=tilt)
    # Thin iron security bars
    for bx in (WK0 + 0.30, WK0 + 0.60, WK0 + 0.90):
        sh.cylinder((bx, 1.16, -0.07), (bx, 2.29, -0.07), 0.008, "iron", 6)

    # Small wooden side door (x: PD0..PD1, y: 0.04..2.18)
    sh.box(PD0, 0.04, -T + 0.02, PD0 + 0.06, 2.18, -0.03, "wood_a", bevel=0.005)
    sh.box(PD1 - 0.06, 0.04, -T + 0.02, PD1, 2.18, -0.03, "wood_a", bevel=0.005)
    sh.box(PD0, 2.12, -T + 0.02, PD1, 2.18, -0.03, "wood_a", bevel=0.005)
    # Recessed wooden door leaf + panels + brass handle
    sh.box(PD0 + 0.06, 0.05, -0.16, PD1 - 0.06, 2.12, -0.11, "wood_b", bevel=0.005)
    sh.box(PD0 + 0.15, 0.22, -0.11, PD1 - 0.15, 0.96, -0.095, "wood_a", bevel=0.004)
    sh.box(PD0 + 0.15, 1.12, -0.11, PD1 - 0.15, 1.94, -0.095, "wood_a", bevel=0.004)
    sh.box(PD0 + 0.14, 1.00, -0.10, PD0 + 0.22, 1.08, -0.05, "iron", bevel=0.004)

    # Rolling door guide rails & top hood boxes
    for d0, d1 in ((DA0, DA1), (DB0, DB1)):
        sh.box(d0 - 0.02, 2.86, -0.24, d1 + 0.02, 3.16, -0.02, "shutter_blue", bevel=0.006)
        sh.box(d0, 0.04, -0.20, d0 + 0.055, 2.86, -0.11, "iron", bevel=0.004)
        sh.box(d1 - 0.055, 0.04, -0.20, d1, 2.86, -0.11, "iron", bevel=0.004)

    shell_obj = sh.build(col)

    # Painted hand-lettered wall sign (Blender text converted to mesh on front wall)
    def add_wall_text(txt, size, gx, gy, gz, mat_name):
        curve = bpy.data.curves.new("sign_txt", "FONT")
        curve.body = txt
        curve.size = size
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        curve.extrude = 0.004
        tobj = bpy.data.objects.new("sign_txt", curve)
        col.objects.link(tobj)
        tobj.location = g2b(gx, gy, gz)
        tobj.rotation_euler = (math.pi / 2, 0.0, 0.0)
        bpy.ops.object.select_all(action="DESELECT")
        tobj.select_set(True)
        bpy.context.view_layer.objects.active = tobj
        bpy.ops.object.convert(target="MESH")
        tobj = bpy.context.object
        tobj.data.materials.append(MATS[mat_name])
        return tobj

    t1 = add_wall_text("BENGKEL RODA TEDUH", 0.44, 0.0, 4.29, 0.028, "sign_paint")
    t2 = add_wall_text("SERVIS  •  MESIN  •  KAKI-KAKI", 0.16, 0.0, 4.06, 0.028, "sign_red")
    # Join wall text into shell
    bpy.ops.object.select_all(action="DESELECT")
    shell_obj.select_set(True)
    t1.select_set(True)
    t2.select_set(True)
    bpy.context.view_layer.objects.active = shell_obj
    bpy.ops.object.join()

    # ==================== 2. DOOR-A & DOOR-B (pivot at top y=2.88) ====================
    def build_door(name, d0, d1):
        cx = (d0 + d1) * 0.5
        b = Builder(name, pivot=(cx, 2.88, -0.155))
        slats = 24
        h_total = 2.84
        for k in range(slats):
            y1 = 2.88 - k * (h_total / slats)
            y0 = 2.88 - (k + 1) * (h_total / slats) + 0.006
            mat = "shutter_rust" if k >= slats - 3 else "shutter_blue"
            b.box(d0 + 0.04, y0, -0.175, d1 - 0.04, y1, -0.135, mat, bevel=0.004)
        # Heavy bottom bar + pull handles
        b.box(d0 + 0.03, 0.04, -0.185, d1 - 0.03, 0.11, -0.125, "iron", bevel=0.005)
        b.box(cx - 0.18, 0.22, -0.14, cx + 0.18, 0.26, -0.09, "iron", bevel=0.004)
        return b.build(col)

    door_a = build_door("door-a", DA0, DA1)
    door_b = build_door("door-b", DB0, DB1)

    # ==================== 3. INSIDE (always present) ====================
    ins = Builder("inside")

    # Two-post blue hydraulic car lift in Bay A (centered x=-3.35, z=-4.5)
    lx = -3.35
    for sx in (-1.32, 1.32):
        px = lx + sx
        ins.box(px - 0.12, 0.04, -4.66, px + 0.12, 2.95, -4.34, "lift_blue", bevel=0.008)
        ins.box(px - 0.22, 0.04, -4.76, px + 0.22, 0.10, -4.24, "iron", bevel=0.006)
        # Swing arms
        ins.box(px - sx * 0.05, 0.18, -4.55, px - sx * 0.75, 0.28, -4.45, "iron", bevel=0.006)
        ins.box(px - sx * 0.05, 0.18, -4.40, px - sx * 0.65, 0.28, -3.95, "iron", bevel=0.006)
    # Top crossbar
    ins.box(lx - 1.36, 2.86, -4.58, lx + 1.36, 2.98, -4.42, "lift_blue", bevel=0.006)

    # Wooden workbench at back wall (x: -1.6 .. +1.6, z: -8.7 .. -7.9)
    ins.box(-1.6, 0.84, -8.72, 1.6, 0.90, -7.88, "wood_b", bevel=0.008)
    ins.box(-1.5, 0.26, -8.62, 1.5, 0.30, -7.98, "wood_a", bevel=0.006)
    for wx in (-1.52, -0.04, 1.44):
        for wz in (-8.66, -7.96):
            ins.box(wx, 0.04, wz, wx + 0.08, 0.84, wz + 0.08, "wood_a", bevel=0.005)
    # Tool pegboard with wrenches above workbench
    ins.box(-1.45, 1.15, -8.76, 1.25, 2.05, -8.70, "wood_a", bevel=0.006)
    for k in range(9):
        kx = -1.25 + k * 0.26
        kh = 0.22 + (k % 3) * 0.08
        ins.box(kx, 1.50 - kh * 0.4, -8.70, kx + 0.035, 1.50 + kh * 0.6, -8.67, "aluminum", bevel=0.003)
    # Wall calendar (unbranded)
    ins.box(1.55, 1.35, -8.76, 2.05, 2.00, -8.73, "wall_cream_aged", bevel=0.003)
    ins.box(1.58, 1.72, -8.73, 2.02, 1.97, -8.72, "sign_red", bevel=0.002)

    # Red rolling tool chest (left of workbench, x: -3.2 .. -2.1)
    ins.box(-3.1, 0.14, -8.65, -2.15, 1.18, -8.05, "tool_red", bevel=0.01)
    for dy in (0.28, 0.46, 0.64, 0.82, 1.00):
        ins.box(-3.04, dy, -8.05, -2.21, dy + 0.03, -8.01, "aluminum", bevel=0.004)
    for cx in (-3.0, -2.25):
        for cz in (-8.55, -8.15):
            ins.cylinder((cx, 0.04, cz), (cx, 0.14, cz), 0.045, "rubber", 8)

    # Air compressor (back-left corner, x: -4.8 .. -3.8)
    ins.cylinder((-4.75, 0.42, -8.3), (-3.75, 0.42, -8.3), 0.22, "lift_blue", 14)
    ins.box(-4.60, 0.04, -8.46, -3.90, 0.22, -8.14, "iron", bevel=0.006)
    ins.box(-4.48, 0.62, -8.42, -4.02, 0.88, -8.18, "iron", bevel=0.008)

    # Engine on stand (x: 2.3, z: -7.5)
    ins.box(2.05, 0.04, -7.85, 2.55, 0.10, -7.15, "tool_red", bevel=0.006)
    ins.box(2.24, 0.10, -7.78, 2.36, 0.92, -7.66, "tool_red", bevel=0.006)
    ins.box(2.05, 0.72, -7.65, 2.55, 1.18, -7.22, "aluminum", bevel=0.01)
    ins.box(2.10, 1.18, -7.60, 2.50, 1.30, -7.28, "iron", bevel=0.008)

    # Tyre rack along right wall (x: 4.55 .. 5.20, z: -6.5 .. -3.5)
    ins.box(4.58, 0.04, -6.4, 4.64, 1.95, -6.34, "iron", bevel=0.004)
    ins.box(4.58, 0.04, -3.6, 4.64, 1.95, -3.54, "iron", bevel=0.004)
    ins.box(5.16, 0.04, -6.4, 5.22, 1.95, -6.34, "iron", bevel=0.004)
    ins.box(5.16, 0.04, -3.6, 5.22, 1.95, -3.54, "iron", bevel=0.004)
    for ry in (0.72, 1.48):
        ins.box(4.58, ry, -6.4, 4.64, ry + 0.05, -3.54, "iron", bevel=0.004)
        ins.box(5.16, ry, -6.4, 5.22, ry + 0.05, -3.54, "iron", bevel=0.004)
        for tz in (-6.0, -5.5, -5.0, -4.5, -4.0):
            ins.cylinder((4.62, ry + 0.32, tz), (5.16, ry + 0.32, tz), 0.28, "rubber", 12)

    # Wall fan on right wall
    ins.cylinder((5.22, 2.45, -2.5), (4.96, 2.38, -2.5), 0.04, "iron", 8)
    ins.cylinder((4.94, 2.38, -2.5), (4.86, 2.36, -2.5), 0.24, "iron", 14)

    # Plastic chair + small table + coffee thermos near right door
    for cx, cz in ((3.6, -2.2), (4.3, -1.6)):
        ins.box(cx - 0.22, 0.43, cz - 0.22, cx + 0.22, 0.47, cz + 0.22, "plastic_chair", bevel=0.008)
        ins.box(cx - 0.22, 0.47, cz - 0.22, cx + 0.22, 0.86, cz - 0.17, "plastic_chair", bevel=0.008)
        for lx2 in (-0.19, 0.16):
            for lz2 in (-0.19, 0.16):
                ins.box(cx + lx2, 0.04, cz + lz2, cx + lx2 + 0.035, 0.44, cz + lz2 + 0.035, "plastic_chair", bevel=0.003)
    # Small coffee table + thermos
    ins.box(3.7, 0.56, -1.5, 4.35, 0.60, -1.0, "wood_b", bevel=0.006)
    for tx in (3.74, 4.27):
        for tz in (-1.46, -1.04):
            ins.box(tx, 0.04, tz, tx + 0.04, 0.56, tz + 0.04, "wood_a", bevel=0.004)
    ins.cylinder((4.02, 0.60, -1.25), (4.02, 0.88, -1.25), 0.055, "thermos", 12)
    ins.cylinder((4.02, 0.88, -1.25), (4.02, 0.93, -1.25), 0.045, "wall_cream_aged", 10)

    # Ceiling fluorescent lamp fixtures (bodies in inside, glowing tubes in glow-inside)
    for fx in (-3.2, 0.4, 3.6):
        for fz in (-2.5, -6.2):
            ins.box(fx - 0.65, 3.62, fz - 0.06, fx + 0.65, 3.68, fz + 0.06, "aluminum", bevel=0.004)

    inside_obj = ins.build(col)

    # ==================== 4. BEFORE (closed/dark state props) ====================
    bef = Builder("before")
    # Cardboard boxes stacked inside bay B & yard corner
    bef.box(-0.7, 0.04, -2.1, -0.1, 0.54, -1.5, "cardboard", bevel=0.008)
    bef.box(-0.55, 0.54, -2.0, -0.15, 0.92, -1.6, "cardboard", bevel=0.008)
    bef.box(-4.6, 0.02, 0.3, -3.9, 0.48, 0.9, "cardboard", bevel=0.008)
    # Covered tarp mound over stalled project in bay A
    bef.box(-4.2, 0.04, -5.8, -2.5, 1.15, -2.8, "tarp", bevel=0.14)
    # "TUTUP" board hanging on Door B
    bef.box(0.05, 1.35, -0.09, 0.85, 1.72, -0.05, "wood_a", bevel=0.006)
    bef.box(0.10, 1.40, -0.05, 0.80, 1.67, -0.042, "wall_cream_aged", bevel=0.003)
    before_obj = bef.build(col)

    # ==================== 5. AFTER (revived workshop props) ====================
    aft = Builder("after")
    # Potted plants flanking front pillars
    for px in (-5.1, 2.35, 5.25):
        aft.cylinder((px, 0.02, 0.45), (px, 0.40, 0.45), 0.20, "clay_pot", 12)
        aft.cylinder((px, 0.42, 0.45), (px, 0.95, 0.45), 0.28, "foliage", 10)
    # Guest bench in front under dak
    aft.box(2.55, 0.42, 0.25, 3.95, 0.46, 0.68, "wood_b", bevel=0.006)
    for bx in (2.68, 3.82):
        aft.box(bx, 0.02, 0.28, bx + 0.05, 0.42, 0.65, "iron", bevel=0.004)
    # Extra stocked shelves along left wall
    aft.box(-5.20, 0.04, -3.2, -4.68, 1.85, -1.2, "iron", bevel=0.006)
    for sy in (0.45, 0.95, 1.45):
        aft.box(-5.18, sy, -3.15, -4.70, sy + 0.04, -1.25, "wood_a", bevel=0.004)
        for k in range(5):
            aft.box(-5.10, sy + 0.04, -3.0 + k * 0.36, -4.78, sy + 0.28, -2.74 + k * 0.36, "tool_red" if k % 2 else "lift_blue", bevel=0.006)
    after_obj = aft.build(col)

    # ==================== 6. THREE STYLE DECORATIONS (race / restore / daily) ====================
    def build_style(name, mat_glow, prop_fn):
        b = Builder(name)
        prop_fn(b)
        obj = b.build(col)
        g = Builder(f"glow-{name}")
        # Simple clean neon bar under cornice & inside bay header (no brand logos)
        g.cylinder((-4.9, 3.70, 0.09), (-1.8, 3.70, 0.09), 0.024, mat_glow, 8)
        g.cylinder((-1.1, 3.70, 0.09), (2.0, 3.70, 0.09), 0.024, mat_glow, 8)
        g.cylinder((-3.2, 3.40, -8.68), (1.2, 3.40, -8.68), 0.024, mat_glow, 8)
        g_obj = g.build(col)
        return obj, g_obj

    race_obj, glow_race = build_style(
        "race", "glow_race",
        lambda b: (
            # Stack of slick tyres & jack stands outside bay A
            b.cylinder((-4.7, 0.02, 1.4), (-4.7, 0.78, 1.4), 0.30, "rubber", 14),
            b.box(-4.2, 0.02, 1.2, -3.7, 0.36, 1.6, "tool_red", bevel=0.008),
        ),
    )
    restore_obj, glow_restore = build_style(
        "restore", "glow_restore",
        lambda b: (
            # Classic wooden parts crate & vintage oil drum
            b.box(-4.9, 0.02, 1.1, -4.1, 0.56, 1.7, "wood_b", bevel=0.008),
            b.cylinder((-3.7, 0.02, 1.35), (-3.7, 0.88, 1.35), 0.28, "wall_dado_green", 14),
        ),
    )
    daily_obj, glow_daily = build_style(
        "daily", "glow_daily",
        lambda b: (
            # Portable worklight tripod & clean tool trolley
            b.box(-4.8, 0.02, 1.1, -4.1, 0.82, 1.6, "aluminum", bevel=0.008),
            b.cylinder((-3.7, 0.02, 1.3), (-3.7, 1.55, 1.3), 0.025, "iron", 8),
        ),
    )

    # ==================== 7. GLOW-INSIDE ====================
    gi = Builder("glow-inside")
    for fx in (-3.2, 0.4, 3.6):
        for fz in (-2.5, -6.2):
            gi.cylinder((fx - 0.58, 3.59, fz), (fx + 0.58, 3.59, fz), 0.022, "glow_tube", 8)
    # Warm outdoor porch bulb under dak
    gi.cylinder((4.7, 2.65, 0.14), (4.7, 2.55, 0.14), 0.055, "glow_warm", 10)
    glow_inside = gi.build(col)

    # ==================== 8. FAR LOD (<4k tris) ====================
    far = Builder("far")
    far.box(-W_HALF, 0.0, -D, W_HALF, H_WALL, 0.0, "wall_cream", bevel=0.0)
    far.box(-W_HALF, 0.0, -D, W_HALF, DADO, 0.02, "wall_dado_green", bevel=0.0)
    far.box(-2.6, H_WALL, -0.3, 2.6, H_PEAK, 0.0, "wall_cream", bevel=0.0)
    far.box(-5.3, 2.75, 0.0, -1.5, 3.15, 2.6, "zinc_a", bevel=0.0)
    far.box(-W_HALF, 0.0, 0.0, W_HALF, 0.03, 5.5, "concrete", bevel=0.0)
    far_obj = far.build(col)
    far_obj.hide_render = True
    far_obj.hide_viewport = True

    return {
        "shell": shell_obj,
        "door_a": door_a,
        "door_b": door_b,
        "inside": inside_obj,
        "before": before_obj,
        "after": after_obj,
        "race": race_obj,
        "restore": restore_obj,
        "daily": daily_obj,
        "glow_inside": glow_inside,
        "glow_race": glow_race,
        "glow_restore": glow_restore,
        "glow_daily": glow_daily,
        "far": far_obj,
    }


def add_preview_context():
    """Ground, road asphalt, simple neighbour building & placeholder coupe for preview only (not exported)."""
    col = bpy.data.collections.new("PreviewContext")
    bpy.context.scene.collection.children.link(col)
    ctx = Builder("context_env")
    # Sidewalk & wide asphalt road in front (z: 5.65 .. 22.0)
    ctx.box(-30, -0.02, 5.65, 30, 0.04, 7.6, "concrete", bevel=0.005)
    ctx.box(-30, -0.15, 7.6, 30, -0.10, 22.0, "oil_stain", bevel=0.0)
    ctx.box(-30, -0.02, -25.0, 30, 0.0, 5.65, "wall_dado_grey", bevel=0.0)
    # Neighbour shophouse to the right (x: 6.2 .. 15.0) to check Malang street proportion
    ctx.box(6.4, 0.0, -9.0, 14.5, 4.4, 0.0, "wall_cream_aged", bevel=0.01)
    ctx.box(6.4, 0.0, 0.0, 14.5, 0.85, 0.04, "wall_dado_grey", bevel=0.006)
    ctx.box(6.2, 3.2, 0.0, 14.7, 3.35, 0.7, "concrete", bevel=0.008)
    # Simple placeholder coupe silhouette parked in front yard (z: 1.5 .. 4.3, x: 0.6)
    ctx.box(-0.35, 0.25, 1.35, 1.55, 0.92, 4.65, "car_red", bevel=0.08)
    ctx.box(-0.22, 0.90, 2.05, 1.42, 1.34, 3.75, "car_red", bevel=0.08)
    for wx in (-0.30, 1.50):
        for wz in (2.05, 4.05):
            ctx.cylinder((wx - 0.1, 0.34, wz), (wx + 0.1, 0.34, wz), 0.34, "rubber", 14)
    obj = ctx.build(col)

    # Human scale figure (~1.72m) for eye-level & storyboard reference
    def make_person(name, gx, gy, gz, yaw_deg, shirt_mat, sitting=False):
        p = Builder(name, pivot=(gx, gy, gz))
        if sitting:
            p.box(-0.18, 0.45, -0.14, 0.18, 0.92, 0.12, shirt_mat, bevel=0.04)
            p.box(-0.16, 0.42, 0.10, 0.16, 0.56, 0.44, "iron", bevel=0.03)
            p.cylinder((-0.10, 0.04, 0.40), (-0.10, 0.46, 0.40), 0.06, "iron", 8)
            p.cylinder((0.10, 0.04, 0.40), (0.10, 0.46, 0.40), 0.06, "iron", 8)
            p.cylinder((0, 0.94, 0.0), (0, 1.18, 0.0), 0.10, "wood_b", 12)
        else:
            p.cylinder((-0.10, 0.04, 0.0), (-0.10, 0.92, 0.0), 0.07, "iron", 8)
            p.cylinder((0.10, 0.04, 0.0), (0.10, 0.92, 0.0), 0.07, "iron", 8)
            p.box(-0.20, 0.90, -0.11, 0.20, 1.44, 0.11, shirt_mat, bevel=0.05)
            p.cylinder((-0.24, 0.84, 0.0), (-0.22, 1.38, 0.0), 0.05, shirt_mat, 8)
            p.cylinder((0.24, 0.84, 0.0), (0.22, 1.38, 0.0), 0.05, shirt_mat, 8)
            p.cylinder((0, 1.46, 0.0), (0, 1.72, 0.0), 0.10, "wood_b", 12)
        po = p.build(col)
        po.rotation_euler = (0, 0, math.radians(yaw_deg))
        return po

    p_owner = make_person("ref_owner", -2.9, 0.04, -1.8, 10, "wall_dado_grey", sitting=True)
    p_mech = make_person("ref_mech", 0.5, 0.04, -3.2, -15, "lift_blue", sitting=False)
    p_player = make_person("ref_player", -2.1, 0.02, 3.8, 170, "wall_cream_aged", sitting=False)
    return col, obj, p_owner, p_mech, p_player


def set_state(parts, state="after", style="race"):
    is_before = state == "before"
    # Rolling door A: half-closed in before (scale Z=0.52), rolled up in after (scale Z=0.08)
    parts["door_a"].scale = (1.0, 1.0, 0.54 if is_before else 0.08)
    parts["door_b"].scale = (1.0, 1.0, 1.0 if is_before else 0.08)

    for k in ("before",):
        parts[k].hide_render = parts[k].hide_viewport = not is_before
    for k in ("after", "glow_inside"):
        parts[k].hide_render = parts[k].hide_viewport = is_before
    for s in ("race", "restore", "daily"):
        show = (not is_before) and (style == s)
        parts[s].hide_render = parts[s].hide_viewport = not show
        parts[f"glow_{s}"].hide_render = parts[f"glow_{s}"].hide_viewport = not show


def setup_render(night=False, samples=20, res=(1280, 720)):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 4
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"

    world = bpy.data.worlds.get("W") or bpy.data.worlds.new("W")
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes.clear()
    bg = world.node_tree.nodes.new("ShaderNodeBackground")
    out = world.node_tree.nodes.new("ShaderNodeOutputWorld")
    hdr_path = os.path.abspath("assets/source/polyhaven/belfast_sunset_puresky/belfast_sunset_puresky.hdr")
    if night:
        bg.inputs["Color"].default_value = (0.015, 0.018, 0.042, 1.0)
        bg.inputs["Strength"].default_value = 0.45
    elif os.path.exists(hdr_path):
        env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
        env.image = bpy.data.images.load(hdr_path)
        world.node_tree.links.new(env.outputs[0], bg.inputs[0])
        bg.inputs["Strength"].default_value = 0.85
    else:
        bg.inputs["Color"].default_value = (0.45, 0.52, 0.65, 1.0)
        bg.inputs["Strength"].default_value = 1.0
    world.node_tree.links.new(bg.outputs[0], out.inputs[0])

    # Remove old preview lights
    for o in list(bpy.data.objects):
        if o.type == "LIGHT":
            bpy.data.objects.remove(o, do_unlink=True)

    if not night:
        sun_d = bpy.data.lights.new("sun", "SUN")
        sun_d.energy = 3.2
        sun_d.color = (1.0, 0.90, 0.76)
        sun = bpy.data.objects.new("sun", sun_d)
        sc.collection.objects.link(sun)
        sun.rotation_euler = (math.radians(52), math.radians(15), math.radians(-35))
    else:
        # One subtle warm indoor fill & one neon point light (no shadow) for night preview
        l1 = bpy.data.lights.new("indoor_fill", "POINT")
        l1.energy = 650.0
        l1.color = (1.0, 0.78, 0.48)
        l1.shadow_soft_size = 0.6
        o1 = bpy.data.objects.new("indoor_fill", l1)
        sc.collection.objects.link(o1)
        o1.location = g2b(-0.5, 3.1, -3.5)

        l2 = bpy.data.lights.new("neon_fill", "POINT")
        l2.energy = 260.0
        l2.color = (1.0, 0.22, 0.16)
        l2.shadow_soft_size = 0.5
        o2 = bpy.data.objects.new("neon_fill", l2)
        sc.collection.objects.link(o2)
        o2.location = g2b(-1.0, 3.5, 1.6)


def shoot(path, eye_game, target_game, lens=30):
    sc = bpy.context.scene
    cam = bpy.data.objects.get("PreviewCam")
    if not cam:
        cam = bpy.data.objects.new("PreviewCam", bpy.data.cameras.new("PreviewCam"))
        sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = lens
    cam.data.clip_start = 0.05
    eye = g2b(*eye_game)
    tgt = g2b(*target_game)
    cam.location = eye
    cam.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(OUT_DIR, path)
    bpy.ops.render.render(write_still=True)
    print("RENDERED:", sc.render.filepath)


def main():
    clear_scene()
    init_materials()
    parts = build_workshop()
    # Save clean workshop .blend before preview context
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT_DIR, "bengkel.blend"))

    # Print triangle counts
    total_near = 0
    for name, obj in parts.items():
        obj.data.calc_loop_triangles()
        tris = len(obj.data.loop_triangles)
        if name != "far":
            total_near += tris
        print(f"PART {name}: {tris} tris")
    print(f"TOTAL NEAR TRIS: {total_near}")

    if "preview" in ARGS:
        _, _, p_owner, p_mech, p_player = add_preview_context()
        # 1. Front elevation (day/afternoon, open)
        set_state(parts, "after", "race")
        p_owner.hide_render = True
        p_mech.hide_render = False
        p_player.hide_render = True
        setup_render(night=False, samples=16, res=(1152, 648))
        shoot("preview-front.png", (0.0, 2.3, 17.5), (0.0, 2.2, 0.0), lens=32)

        # 2. Three-quarter oblique view (day/afternoon, open)
        shoot("preview-34.png", (10.5, 4.4, 15.0), (-0.5, 2.0, -1.5), lens=28)

        # 3. Eye-level from across the street (1.65m height)
        shoot("preview-eye.png", (-4.8, 1.65, 14.2), (0.6, 2.0, -0.5), lens=28)

        # 4. Night BEFORE (dark, half-closed, owner sitting)
        set_state(parts, "before", "race")
        p_owner.hide_render = False
        p_mech.hide_render = True
        p_player.hide_render = False
        setup_render(night=True, samples=16, res=(1152, 648))
        # Turn down indoor/neon fill lights for dark BEFORE state
        bpy.data.objects["indoor_fill"].data.energy = 35.0
        bpy.data.objects["neon_fill"].data.energy = 0.0
        shoot("preview-before-night.png", (-3.8, 1.55, 11.8), (-1.2, 1.9, -0.5), lens=28)

        # 5. Night AFTER (revived, warm inside + red race neon)
        set_state(parts, "after", "race")
        p_owner.hide_render = True
        p_mech.hide_render = False
        p_player.hide_render = True
        bpy.data.objects["indoor_fill"].data.energy = 750.0
        bpy.data.objects["neon_fill"].data.energy = 300.0
        shoot("preview-after-night.png", (-3.8, 1.55, 11.8), (-0.5, 2.0, -1.0), lens=28)

        # 6. Storyboard frames (low-res 640x360, 10 samples each, super fast!)
        # Scene 1: First arrival (BEFORE, dusk/night)
        set_state(parts, "before", "race")
        p_owner.hide_render = False
        p_mech.hide_render = True
        p_player.hide_render = False
        setup_render(night=True, samples=10, res=(640, 360))
        bpy.data.objects["indoor_fill"].data.energy = 45.0
        bpy.data.objects["neon_fill"].data.energy = 0.0
        # S1-1: Low wide establishing across street (24mm)
        shoot("sb-s1-1.png", (-5.5, 1.15, 13.5), (-1.5, 2.1, 0.0), lens=24)
        # S1-2: Medium on half-closed shutter & owner sitting inside (42mm)
        shoot("sb-s1-2.png", (-2.2, 1.25, 4.4), (-3.1, 1.1, -1.8), lens=42)
        # S1-3: Over-the-shoulder from behind player looking at owner (50mm)
        shoot("sb-s1-3.png", (-1.5, 1.58, 5.2), (-2.9, 1.25, -1.6), lens=50)
        # S1-4: Side 3/4 as owner lifts door slightly, warm sliver of bay (38mm)
        parts["door_a"].scale = (1.0, 1.0, 0.36)
        bpy.data.objects["indoor_fill"].data.energy = 110.0
        shoot("sb-s1-4.png", (-4.8, 1.45, 3.6), (-2.8, 1.5, -1.5), lens=38)

        # Scene 5: Workshop comes alive (AFTER, night)
        set_state(parts, "after", "race")
        p_owner.hide_render = True
        p_mech.hide_render = False
        p_player.hide_render = True
        setup_render(night=True, samples=10, res=(640, 360))
        # S5-1: Dark interior, first fluorescent tube flickers on (28mm)
        parts["door_a"].scale = (1.0, 1.0, 0.85)
        parts["door_b"].scale = (1.0, 1.0, 0.85)
        bpy.data.objects["indoor_fill"].data.energy = 180.0
        bpy.data.objects["neon_fill"].data.energy = 0.0
        shoot("sb-s5-1.png", (3.8, 1.65, -2.2), (-1.5, 1.8, -5.5), lens=28)
        # S5-2: Both rolling doors rolling up from outside low angle (26mm)
        parts["door_a"].scale = (1.0, 1.0, 0.25)
        parts["door_b"].scale = (1.0, 1.0, 0.25)
        bpy.data.objects["indoor_fill"].data.energy = 550.0
        shoot("sb-s5-2.png", (-0.8, 0.95, 7.2), (-0.8, 2.2, 0.0), lens=26)
        # S5-3: Neon lights up along cornice + coupe in yard (35mm)
        parts["door_a"].scale = (1.0, 1.0, 0.08)
        parts["door_b"].scale = (1.0, 1.0, 0.08)
        bpy.data.objects["indoor_fill"].data.energy = 750.0
        bpy.data.objects["neon_fill"].data.energy = 320.0
        shoot("sb-s5-3.png", (4.2, 1.35, 6.8), (-0.8, 2.1, 0.4), lens=35)
        # S5-4: Wide hero reveal from across street, crew at work (24mm)
        shoot("sb-s5-4.png", (-6.2, 1.65, 14.0), (0.0, 2.1, -0.5), lens=24)


if __name__ == "__main__":
    main()
