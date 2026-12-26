"""Students of Malang, one at a time: sculpted, dressed by a cloth simulation, then
baked onto a light model with a colour map and a surface map.

    blender -b --factory-startup -P scripts/blender/students.py -- raka dress photo
    blender -b --factory-startup -P scripts/blender/students.py -- raka bake

Clothes start as wide tubes around the body and fall into place, so their folds
are real ones. The game swings legs from the hip and arms from the shoulder; how
much each spot follows is stored in a second set of texture coordinates.
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
from clay import Clay, paint, spots  # noqa: E402
from face import CHIN, SKINS, make_head, noise, smooth  # noqa: E402

OUT = "assets/build/students"
INK, CREAM = (0.022, 0.022, 0.025), (0.55, 0.50, 0.41)
scene = bpy.context.scene
start = time.time()


def log(*words):
    print("step", f"{time.time() - start:.0f}s", *words, flush=True)


def use_gpu():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
        except TypeError:
            continue
        cards = [d for d in prefs.devices if d.type == kind]
        if cards:
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            return


scene.render.engine = "CYCLES"
use_gpu()


def only(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    return o


def apply(o):
    only(o)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def merge(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objects) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    o.name = o.data.name = name
    return o


def keep(o, wanted):
    """Cuts a closed shape open: only faces whose middle is `wanted` stay."""
    me = o.data
    c = np.zeros(len(me.polygons) * 3)
    me.polygons.foreach_get("center", c)
    drop = ~wanted(*c.reshape(-1, 3).T)
    import bmesh

    b = bmesh.new()
    b.from_mesh(me)
    b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.faces[i] for i in np.nonzero(drop)[0]], context="FACES")
    # Loose crumbs would fall forever.
    seen, best = set(), []
    for v in b.verts:
        if v in seen:
            continue
        island, open_ = [], [v]
        seen.add(v)
        while open_:
            q = open_.pop()
            island.append(q)
            for e in q.link_edges:
                w = e.other_vert(q)
                if w not in seen:
                    seen.add(w)
                    open_.append(w)
        if len(island) > len(best):
            best = island
    inside = set(best)
    bmesh.ops.delete(b, geom=[v for v in b.verts if v not in inside], context="VERTS")
    # Even out the staircase left at the hems.
    rim = [v for v in b.verts if any(e.is_boundary for e in v.link_edges)]
    for _ in range(24):
        spot = {v: sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary), Vector()) / max(1, sum(e.is_boundary for e in v.link_edges)) for v in rim}
        for v, p in spot.items():
            v.co = v.co.lerp(p, 0.5)
    b.to_mesh(me)
    b.free()
    me.update()
    return o


# ---- Body ----

SHOULDER, ELBOW, WRIST = (0.172, -0.018, 1.372), (0.226, -0.040, 1.105), (0.243, 0.012, 0.868)


def make_body(female):
    """Never seen: something for the clothes to rest on."""
    k = 0.92 if female else 1.0
    c = Clay((-0.36, -0.22, 0.0), (0.36, 0.26, 1.5), 0.007)
    c.egg((0, -0.012, 1.235), (0.150 * k, 0.103 * k, 0.175), 0.02)
    c.limb([(-0.150 * k, -0.02, 1.378), (0, -0.03, 1.405), (0.150 * k, -0.02, 1.378)], [0.050, 0.055, 0.050], 0.05)
    c.egg((0, -0.008, 1.06), (0.128 * k, 0.092, 0.14), 0.05)
    c.egg((0, -0.012, 0.935), (0.158, 0.110, 0.105), 0.05)
    c.both("egg", (0.070, -0.070, 0.90), (0.078, 0.062, 0.085), 0.04)
    if female:
        c.both("egg", (0.062, 0.070, 1.245), (0.056, 0.044, 0.055), 0.03)
    c.both("limb", [(0.088, -0.005, 0.90), (0.096, 0.008, 0.50), (0.099, -0.022, 0.09)], [0.084, 0.055, 0.040], 0.03)
    c.both("limb", [(0.097, -0.030, 0.38), (0.099, -0.045, 0.30)], [0.045, 0.040], 0.04)
    c.both("limb", [SHOULDER, ELBOW, WRIST], [0.047 * k, 0.038 * k, 0.027 * k], 0.02)
    return c.mesh("body")


def make_arms(skin, female):
    """Forearms and relaxed hands, both cut from one clay arm."""
    k = 0.86 if female else 1.0
    c = Clay((0.13, -0.11, 0.66), (0.33, 0.12, 1.42), 0.0019)
    c.limb([SHOULDER, ELBOW], [0.045 * k, 0.037 * k], 0.01)
    c.limb([ELBOW, (0.232, -0.026, 1.03), (0.240, 0.000, 0.92), WRIST], [0.036 * k, 0.040 * k, 0.029 * k, 0.0245 * k], 0.02, flat=(0.92, 1, 1))
    c.egg((0.232, -0.068, 1.108), (0.014, 0.013, 0.020), 0.02)
    x, y, z = WRIST
    # The palm looks at the thigh; thumb in front.
    c.limb([(x, y, z), (x + 0.001, y + 0.010, z - 0.045), (x - 0.002, y + 0.014, z - 0.080)], [0.022 * k, 0.030 * k, 0.031 * k], 0.014, flat=(0.52, 1.25, 1))
    c.egg((x - 0.008, y + 0.030, z - 0.036), (0.013 * k, 0.017 * k, 0.030), 0.012)
    c.egg((x - 0.008, y - 0.010, z - 0.050), (0.011 * k, 0.014 * k, 0.030), 0.012)
    for i, (fy, long, curl) in enumerate(((0.043, 0.072, 0.7), (0.023, 0.080, 0.9), (0.003, 0.075, 1.05), (-0.015, 0.060, 1.2))):
        a = np.array((x - 0.001, y + fy, z - 0.088 + abs(i - 1.3) * 0.004))
        pts, d = [a], 0.10 + curl * 0.10
        for share, bend in ((0.45, 0.36), (0.31, 0.34), (0.24, 0.2)):
            pts.append(pts[-1] + long * share * np.array((-math.sin(d), 0.05 - i * 0.03, -math.cos(d))))
            d += bend * curl
        r = 0.0088 * k * (0.86 if i == 3 else 1)
        c.limb(pts, [r * 1.08, r, r * 0.92, r * 0.74], 0.0045)
        c.egg(pts[1], (r * 1.08, r * 1.08, r * 1.1), 0.004)
        c.egg(pts[0] + (0.004, 0, 0.004), (0.0085, 0.0085, 0.010), 0.008)
    c.limb([(x - 0.004, y + 0.032, z - 0.022), (x - 0.012, y + 0.053, z - 0.052), (x - 0.018, y + 0.058, z - 0.080), (x - 0.022, y + 0.055, z - 0.102)], [0.0135 * k, 0.0115 * k, 0.0100 * k, 0.0078 * k], 0.010)
    arm = c.mesh("arm")
    p = spots(arm)
    base = np.array(SKINS[skin])
    tone = np.tile(base, (len(p), 1)) * (1 + 0.06 * noise(p, 0.03, 4) + 0.05 * noise(p, 0.005, 5) + 0.04 * noise(p, 0.002, 6))[:, None]
    joints = smooth(0.795, 0.775, p[:, 2])[:, None] * 0.35
    tone = tone * (1 - joints) + base * np.array((1.05, 0.76, 0.68)) * joints
    other = arm.copy()
    other.data = arm.data.copy()
    scene.collection.objects.link(other)
    q = p.copy()
    q[:, 0] *= -1
    other.data.vertices.foreach_set("co", q.ravel())
    other.data.flip_normals()
    for o in (arm, other):
        paint(o, "tone", tone.astype(np.float32))
    return merge("arms", [arm, other])


def make_shoes(upper, sole=(0.62, 0.59, 0.52), accent=None):
    """Low canvas sneakers with a rubber toe cap and laces."""
    c = Clay((0.03, -0.12, -0.01), (0.18, 0.22, 0.15), 0.0021)
    x = 0.099
    for at, wide in ((-0.055, 0.034), (-0.01, 0.036), (0.05, 0.043), (0.10, 0.048), (0.140, 0.042)):
        c.egg((x + 0.004 * (at > 0.04), at, 0.016), (wide, 0.052, 0.0165), 0.012)
    c.egg((x, 0.05, -0.012), (0.09, 0.3, 0.0125), 0.002, carve=True)
    c.limb([(x, -0.058, 0.050), (x, -0.010, 0.054), (x + 0.002, 0.060, 0.044), (x + 0.006, 0.128, 0.034)], [0.034, 0.037, 0.036, 0.031], 0.018, flat=(1, 1, 0.92))
    c.limb([(x, -0.050, 0.060), (x, -0.036, 0.100)], [0.034, 0.036], 0.02)
    c.egg((x, -0.030, 0.118), (0.030, 0.038, 0.022), 0.004, carve=True)
    c.limb([(x + 0.001, 0.018, 0.108), (x + 0.002, 0.060, 0.083), (x + 0.003, 0.098, 0.066)], [0.015, 0.016, 0.014], 0.006, flat=(1.1, 1, 0.45))
    for k in range(5):
        t = k / 4
        cy, cz = 0.028 + t * 0.066, 0.104 - t * 0.036
        c.limb([(x - 0.018, cy + 0.004, cz - 0.006), (x + 0.002, cy, cz + 0.003), (x + 0.021, cy + 0.004, cz - 0.006)], [0.0026, 0.0029, 0.0026], 0.001)
    shoe = c.mesh("shoe")
    p = spots(shoe)
    grain = (1 + 0.08 * noise(p, 0.004, 3) + 0.06 * noise(p, 0.0015, 4))[:, None]
    tone = np.tile(np.array(upper), (len(p), 1)) * grain
    y, z = p[:, 1], p[:, 2]
    laces = (np.abs(p[:, 0] - x - 0.002) < 0.021) & (y > 0.02) & (y < 0.102) & (np.sin((y - 0.028) / 0.0165 * math.tau + math.pi / 2) > 0.1) & (z > 0.055 - (y - 0.1) * 0.55)
    rubber = (z < 0.0285) | ((y > 0.143) & (z < 0.056))
    tone[laces] = np.array((0.72, 0.70, 0.64))
    tone[rubber] = (np.array(sole) * grain)[rubber]
    band = (np.abs(z - 0.0215) < 0.0016) & (y < 0.15)
    tone[band] = accent or upper
    # Dust from the street.
    dirt = smooth(0.03, 0.0, z)[:, None] * 0.35
    tone = tone * (1 - dirt) + np.array((0.16, 0.12, 0.08)) * dirt
    other = shoe.copy()
    other.data = shoe.data.copy()
    scene.collection.objects.link(other)
    q = p.copy()
    q[:, 0] *= -1
    other.data.vertices.foreach_set("co", q.ravel())
    other.data.flip_normals()
    for o in (shoe, other):
        paint(o, "tone", tone.astype(np.float32))
    return merge("shoes", [shoe, other])


def make_legs(skin):
    """Bare shins under shorts, with socks."""
    c = Clay((0.02, -0.12, 0.05), (0.19, 0.12, 0.66), 0.0032)
    c.limb([(0.100, 0.0, 0.64), (0.099, 0.010, 0.50), (0.099, -0.010, 0.36), (0.099, -0.024, 0.20), (0.099, -0.028, 0.07)], [0.064, 0.050, 0.047, 0.036, 0.033], 0.02)
    c.egg((0.099, 0.044, 0.49), (0.030, 0.020, 0.036), 0.02)
    c.egg((0.100, -0.045, 0.35), (0.038, 0.034, 0.095), 0.03)
    leg = c.mesh("leg")
    p = spots(leg)
    base = np.array(SKINS[skin])
    tone = np.tile(base, (len(p), 1)) * (1 + 0.06 * noise(p, 0.03, 4) + 0.05 * noise(p, 0.006, 5))[:, None]
    sock = p[:, 2] < 0.155 + 0.002 * noise(p, 0.01, 2)
    tone[sock] = (np.array((0.60, 0.58, 0.53)) * (1 + 0.10 * np.sin(p[:, 2] * 1600))[:, None])[sock]
    other = leg.copy()
    other.data = leg.data.copy()
    scene.collection.objects.link(other)
    q = p.copy()
    q[:, 0] *= -1
    other.data.vertices.foreach_set("co", q.ravel())
    other.data.flip_normals()
    for o in (leg, other):
        paint(o, "tone", tone.astype(np.float32))
    return merge("legs", [leg, other])


# ---- Clothes ----

def drape(o, pinned, frames=46, stiff=8.0, bend=0.25, grow=0.0, mass=0.25, gap=0.0035, soft=2):
    """Lets the cloth fall on everything that collides."""
    rest = spots(o)
    layer = o.data.attributes.new("rest", "FLOAT_VECTOR", "POINT")
    layer.data.foreach_set("vector", rest.ravel())
    group = o.vertex_groups.new(name="pin")
    for i in np.nonzero(pinned(*rest.T))[0]:
        group.add([int(i)], 1.0, "REPLACE")
    m = o.modifiers.new("cloth", "CLOTH")
    s = m.settings
    s.quality, s.mass, s.air_damping = 5, mass, 1.5
    s.tension_stiffness = s.compression_stiffness = stiff
    s.shear_stiffness, s.bending_stiffness = stiff * 0.4, bend
    s.tension_damping = s.compression_damping = s.shear_damping = 6
    s.vertex_group_mass = "pin"
    s.shrink_min = -grow
    m.collision_settings.distance_min = gap
    m.collision_settings.collision_quality = 2
    m.collision_settings.use_self_collision = True
    m.collision_settings.self_distance_min = gap
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
        if f in (5, frames // 2):
            log("frame", f, "of", frames, len(o.data.vertices), "points")
    fallen = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    old, o.data = o.data, fallen
    bpy.data.meshes.remove(old)
    scene.frame_set(1)
    o.data.shade_smooth()
    even = o.modifiers.new("s", "SMOOTH")
    even.factor, even.iterations = 0.4, soft
    fine = o.modifiers.new("f", "SUBSURF")
    fine.levels = 1
    return apply(o)


def collide(o, friction=12.0, thick=0.004, triangles=5000):
    """A coarse, unseen twin does the bumping: that is many times faster."""
    twin = o.copy()
    twin.data = o.data.copy()
    scene.collection.objects.link(twin)
    twin.data.calc_loop_triangles()
    if len(twin.data.loop_triangles) > triangles:
        d = twin.modifiers.new("d", "DECIMATE")
        d.ratio = triangles / len(twin.data.loop_triangles)
        apply(twin)
    twin.name, o = "twin", twin
    m = o.modifiers.new("hit", "COLLISION")
    o.collision.thickness_outer = thick
    o.collision.cloth_friction = friction
    return m


def beside_arm(z):
    """How far from the middle the gap between a hanging arm and the chest is."""
    return np.interp(z, (0.62, 0.868, 1.10, 1.165), (0.214, 0.2085, 0.180, 0.160))


def make_top(length=0.80, wide=1.0, sleeve=0.80, neck=0.077, long=False, flare=0.0, set_in=False):
    """`set_in` keeps wide long sleeves apart from the chest, as sewn ones are."""
    c = Clay((-0.42, -0.30, min(0.6, length - 0.1)), (0.42, 0.30, 1.5), 0.0105)
    c.limb([(0, -0.012, 1.31), (0, -0.008, 1.10), (0, -0.004, min(0.70, length - 0.05))], [0.168 * wide, 0.176 * wide, 0.180 * wide + flare], 0.03, flat=(1.16, 0.80, 1))
    c.limb([(-0.165, -0.020, 1.372), (-0.06, -0.034, 1.418), (0.06, -0.034, 1.418), (0.165, -0.020, 1.372)], [0.066, 0.064, 0.064, 0.066], 0.05)
    if set_in:
        gap = [(float(beside_arm(z)), 0, z) for z in (1.165, 1.10, 0.868, 0.62)]
        c.both("limb", [(x + 0.1, y, z) for x, y, z in gap], [0.1] * 4, 0.004, carve=True, flat=(1, 3, 1))
    a, b = np.array((0.150, -0.018, 1.372)), np.array((0.262, -0.040, 1.02))
    along = (b - a) / np.linalg.norm(b - a)
    end = np.linalg.norm(b - a) * sleeve
    if long:
        c.both("limb", [tuple(a), ELBOW, (WRIST[0], WRIST[1], WRIST[2] - 0.05)], [0.074, 0.066, 0.056], 0.012 if set_in else 0.03)
        if set_in:
            c.both("limb", gap, [0.0095] * 4, 0.001, carve=True, flat=(1, 20, 1))
    else:
        c.both("limb", [tuple(a), tuple(a + along * end)], [0.076, 0.098], 0.02)
    o = c.mesh("top")

    def wanted(x, y, z):
        far = (np.abs(x) - a[0]) * along[0] + (y - a[1]) * along[1] + (z - a[2]) * along[2]
        in_sleeve = (np.abs(x) - 0.208) * 0.95 + (z - 1.10) * 0.30 > 0
        if long:
            far, in_sleeve = 0.0, (np.abs(x) > (beside_arm(z) if set_in else 0.19)) & (z < 1.0)
            cut = in_sleeve & (z < WRIST[2] + 0.012)
        else:
            cut = in_sleeve & (far > end)
        hole = (x / neck) ** 2 + ((y + 0.012) / (neck * 0.98)) ** 2 < 1
        return (z > length) & ~cut & ~(hole & (z > 1.36))

    return keep(o, wanted)


def make_trousers(wide=1.0, length=0.035, skirt=False):
    c = Clay((-0.36, -0.28, -0.03), (0.36, 0.30, 1.08), 0.0105)
    c.limb([(0, -0.012, 1.06), (0, -0.012, 0.96), (0, -0.014, 0.90)], [0.136, 0.150, 0.158], 0.02, flat=(1.08, 0.80, 1))
    if skirt:
        c.limb([(0, -0.014, 0.90), (0, -0.006, 0.50), (0, 0.0, 0.0)], [0.162, 0.205, 0.245], 0.03, flat=(1.06, 0.86, 1))
        return keep(c.mesh("bottom"), lambda x, y, z: (z > max(length, 0.09)) & (z < 0.995))
    c.both("limb", [(0.090, -0.010, 0.89), (0.118, 0.004, 0.50), (0.128, 0.010, -0.02)], [0.108 * wide, 0.112 * wide, 0.124 * wide], 0.03, flat=(0.92, 1.05, 1))
    return keep(c.mesh("bottom"), lambda x, y, z: (z > length) & (z < 0.995))


# ---- Things worn over the clothes ----

def make_scarf():
    """A long hijab: around the face, over the shoulders and down the chest."""
    c = Clay((-0.30, -0.27, 1.02), (0.30, 0.27, 1.78), 0.0092)
    c.egg((0, -0.018, CHIN + 0.132), (0.092, 0.110, 0.102), 0.01)
    c.limb([(0, -0.012, CHIN + 0.10), (0, -0.016, CHIN), (0, -0.016, 1.415)], [0.090, 0.086, 0.118], 0.04, flat=(1, 1, 1))
    c.limb([(0, -0.014, 1.405), (0, -0.004, 1.29), (0, 0.004, 1.10)], [0.146, 0.178, 0.186], 0.05, flat=(1.16, 0.84, 1))
    # The clay face looks out of an opening that runs under the chin.
    face = lambda x, y, z: ((x / 0.067) ** 2 + ((z - CHIN - 0.088) / 0.097) ** 2 < 1) & (y > 0.0)
    hem = lambda x, y: 1.185 + 0.75 * np.clip(np.abs(x) - 0.05, 0, 1) + 0.05 * (y < 0)
    return even_edges(keep(c.mesh("scarf"), lambda x, y, z: ~face(x, y, z) & (z > hem(x, y))))


def make_apron():
    c = Clay((-0.30, -0.10, 0.40), (0.30, 0.30, 1.40), 0.0105)
    c.limb([(0, 0.0, 1.36), (0, 0.004, 1.10), (0, 0.006, 0.45)], [0.186, 0.196, 0.205], 0.03, flat=(1.12, 0.86, 1))
    bib = lambda z: np.where(z > 1.02, 0.115 + 0.10 * np.clip((1.10 - z) / 0.08, 0, 1), 0.205)
    return keep(c.mesh("apron"), lambda x, y, z: (y > 0.03) & (z > 0.50) & (z < 1.31) & (np.abs(x) < bib(z)))


def make_tote(colour=(0.52, 0.46, 0.35)):
    """Hangs from the right shoulder, under the arm."""
    c = Clay((-0.34, -0.36, 0.62), (-0.08, 0.14, 1.48), 0.0036)
    c.egg((-0.232, -0.130, 0.86), (0.042, 0.165, 0.175), 0.01)
    c.limb([(-0.230, -0.275, 1.00), (-0.230, -0.275, 0.72), (-0.232, 0.010, 0.70), (-0.232, 0.018, 1.00)], [0.013, 0.017, 0.017, 0.013], 0.05)
    c.limb([(-0.230, -0.27, 1.005), (-0.230, -0.13, 0.985), (-0.230, 0.015, 1.005)], [0.016, 0.020, 0.016], 0.03)
    for shift in (-0.012, 0.012):
        c.limb([(-0.230 + shift, -0.215, 1.00), (-0.205 + shift * 0.6, -0.125, 1.25), (-0.150, -0.055, 1.436), (-0.150, 0.000, 1.432), (-0.205 + shift * 0.6, 0.035, 1.22), (-0.230 + shift, -0.045, 1.00)], [0.010] * 6, 0.004, flat=(0.45, 1, 1))
    o = c.mesh("tote")
    p = spots(o)
    grain = (1 + 0.10 * noise(p, 0.02, 7) + 0.08 * noise(p, 0.004, 8))[:, None]
    tone = np.array(colour)[None] * grain
    # A printed band, and handles that hands have darkened.
    band = (np.abs(p[:, 2] - 0.86) < 0.028) | (np.abs(p[:, 2] - 0.80) < 0.008)
    tone[band] = np.array((0.05, 0.05, 0.055)) * grain[band]
    tone[p[:, 2] > 1.03] *= 0.82
    paint(o, "tone", tone.astype(np.float32))
    return o


HATS = {"cap": 0.150, "bucket": 0.140, "peci": 0.158}


def even_edges(o, rounds=14):
    """Cloth is cut along clean lines: smooths every open edge along itself."""
    import bmesh

    b = bmesh.new()
    b.from_mesh(o.data)
    rim = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in b.verts if v.is_boundary}
    for _ in range(rounds):
        spots_ = {v: (near[0].co + near[1].co) / 2 for v, near in rim.items() if len(near) == 2}
        for v, co in spots_.items():
            v.co = v.co.lerp(co, 0.6)
    b.to_mesh(o.data)
    b.free()
    return o


def make_hat(kind="cap", colour=INK, accent=None):
    """Everything about a head is measured from the chin."""
    c = Clay((-0.18, -0.20, CHIN + 0.10), (0.18, 0.25, CHIN + 0.30), 0.0019)
    rim = CHIN + HATS[kind]
    if kind == "cap":
        c.egg((0, -0.018, rim), (0.089, 0.106, 0.096), 0.004)
        c.egg((0, -0.018, rim - 0.002), (0.084, 0.101, 0.090), 0.002, carve=True)
        # The peak bends down at its sides.
        for i in range(9):
            t = (i - 4) / 4
            c.limb([(t * 0.066, 0.060 - abs(t) * 0.02, rim + 0.006 - t * t * 0.014), (t * 0.060, 0.152 - t * t * 0.034, rim - 0.006 - t * t * 0.020)], [0.0085, 0.0070], 0.006, flat=(1.4, 1, 0.42))
        c.egg((0, -0.018, rim + 0.096), (0.007, 0.007, 0.004), 0.002)
    elif kind == "bucket":
        c.limb([(0, -0.018, rim), (0, -0.018, rim + 0.072)], [0.094, 0.082], 0.004, flat=(1, 1.16, 1))
        c.egg((0, -0.018, rim + 0.142), (0.16, 0.18, 0.052), 0.012, carve=True)
        for i in range(170):
            a = i / 170 * math.tau
            x, y = math.cos(a), math.sin(a)
            c.limb([(x * 0.090, y * 0.104 - 0.018, rim + 0.006), (x * 0.136, y * 0.150 - 0.018, rim - 0.030)], [0.0060, 0.0052], 0.004)
        c.limb([(0, -0.018, rim - 0.07), (0, -0.018, rim + 0.060)], [0.090, 0.076], 0.002, carve=True, flat=(1, 1.16, 1))
    else:
        c.limb([(0, -0.018, rim), (0, -0.018, rim + 0.055)], [0.086, 0.080], 0.004, flat=(1, 1.19, 1))
        c.egg((0, -0.018, rim + 0.140), (0.16, 0.18, 0.056), 0.004, carve=True)
        c.egg((0, -0.018, rim - 0.09), (0.16, 0.18, 0.09), 0.002, carve=True)
        c.limb([(0, -0.018, rim - 0.05), (0, -0.018, rim + 0.050)], [0.082, 0.076], 0.002, carve=True, flat=(1, 1.19, 1))
    o = keep(c.mesh("hat"), lambda x, y, z: (z > rim - 0.045) & ~((z < rim - 0.012) & (y < 0.028) & (kind == "cap")))
    even_edges(o, 20)
    p = spots(o)
    grain = (1 + 0.07 * noise(p, 0.004, 3) + 0.06 * noise(p, 0.0014, 4))[:, None]
    tone = np.tile(np.array(colour), (len(p), 1)) * grain
    turn = np.arctan2(p[:, 1] + 0.018, p[:, 0])
    if kind != "peci":
        # Seams between the panels, and stitches round the brim.
        seam = np.abs(np.sin(turn * 3)) < 0.03
        tone[seam & (p[:, 2] > rim)] *= 0.55
    if accent:
        patch = ((p[:, 0] / 0.026) ** 2 + ((p[:, 2] - rim - 0.040) / 0.017) ** 2 < 1) & (p[:, 1] > 0.04)
        tone[patch] = np.array(accent)
    paint(o, "tone", tone.astype(np.float32))
    return o


def trim(hair, height):
    """Cuts away hair that a hat covers."""
    p = spots(hair)
    keep_ = p[:, 2] < height + 0.02 * (p[:, 1] < 0.0)
    import bmesh

    b = bmesh.new()
    b.from_mesh(hair.data)
    b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.verts[i] for i in np.nonzero(~keep_)[0]], context="VERTS")
    b.to_mesh(hair.data)
    b.free()
    return hair


def make_specs(colour=(0.02, 0.02, 0.022), round_=True):
    c = Clay((-0.09, -0.04, CHIN + 0.075), (0.09, 0.125, CHIN + 0.145), 0.0011)
    z = CHIN + 0.1105
    for s in (-1, 1):
        ring = []
        for i in range(25):
            a = i / 24 * math.tau
            w, h = (0.0225, 0.0205) if round_ else (0.0250 - 0.002 * abs(math.sin(a)), 0.0165)
            x = s * 0.0325 + w * math.cos(a)
            ring.append((x, 0.1045 - 2.2 * x * x, z + h * math.sin(a)))
        c.limb(ring, [0.0015] * 25, 0.0005)
        c.limb([(s * 0.0555, 0.098, z + 0.005), (s * 0.0735, 0.070, z + 0.005), (s * 0.0795, -0.010, z + 0.002), (s * 0.0775, -0.028, z - 0.016)], [0.0017, 0.0016, 0.0015, 0.0013], 0.0005)
    c.limb([(-0.0105, 0.1035, z + 0.004), (0, 0.1055, z + 0.007), (0.0105, 0.1035, z + 0.004)], [0.0015] * 3, 0.0005)
    o = c.mesh("specs")
    paint(o, "tone", np.tile(np.array(colour, np.float32), (len(o.data.vertices), 1)))
    return o


def make_hood(colour=(0.80, 0.80, 0.80)):
    """The hood of a sweater, lying on the back in two folds, and its cords."""
    c = Clay((-0.20, -0.26, 1.16), (0.20, 0.16, 1.54), 0.0042)
    ring = [(0.036, 0.092, 1.360), (0.084, 0.050, 1.408), (0.104, -0.020, 1.440), (0.078, -0.090, 1.452), (0, -0.118, 1.452)]
    c.both("limb", ring, [0.013, 0.020, 0.025, 0.030, 0.034], 0.012, flat=(1, 1, 1.15))
    c.both("limb", [(0.110, -0.050, 1.420), (0.098, -0.104, 1.396), (0.055, -0.142, 1.366), (0, -0.156, 1.350)], [0.016, 0.026, 0.032, 0.034], 0.020, flat=(1, 0.8, 1.2))
    c.egg((0, -0.146, 1.305), (0.062, 0.022, 0.062), 0.030)
    # The opening, and the crease where one fold lies on the other.
    c.both("limb", [(0.070, -0.070, 1.485), (0, -0.096, 1.492)], [0.016, 0.022], 0.012, carve=True)
    c.both("limb", [(0.112, -0.100, 1.424), (0.062, -0.152, 1.412), (0, -0.170, 1.408)], [0.006, 0.009, 0.010], 0.010, carve=True)
    for s in (-1, 1):
        c.limb([(s * 0.034, 0.105, 1.360), (s * 0.038, 0.122, 1.28), (s * 0.036, 0.126, 1.215)], [0.0042, 0.0040, 0.0046], 0.002)
    o = c.mesh("hood")
    p = spots(o)
    paint(o, "tone", (np.tile(np.array(colour), (len(p), 1)) * (1 + 0.06 * noise(p, 0.01, 3))[:, None]).astype(np.float32))
    return o


def make_collar(cloth):
    """The folded collar of a shirt, sewn to the edge the neck hole has after the fall."""
    import bmesh
    from mathutils.bvhtree import BVHTree

    b = bmesh.new()
    b.from_mesh(cloth.data)
    rim = np.array([v.co[:] for v in b.verts if v.co.z > 1.32 and abs(v.co.x) < 0.13 and any(e.is_boundary for e in v.link_edges)])
    b.free()
    tree = BVHTree.FromObject(cloth, bpy.context.evaluated_depsgraph_get())
    middle = rim.mean(0)
    turn = np.arctan2(rim[:, 1] - middle[1], rim[:, 0] - middle[0])
    order = np.argsort(turn)
    turn, rim = turn[order], rim[order]
    # From one side of the throat around the back to the other.
    around = np.linspace(math.pi / 2 + 0.05, math.pi * 2.5 - 0.05, 61)
    points, faces = [], []
    for t in around:
        at = np.array([np.interp((t + math.pi) % math.tau - math.pi, turn, rim[:, k], period=math.tau) for k in range(3)])
        out = np.array((math.cos(t), math.sin(t), 0))
        front = max(0.0, math.sin(t)) ** 6
        wide = 0.040 + 0.030 * front
        rows = [at + out * 0.002 - (0, 0, 0.006), at + out * 0.003 + (0, 0, 0.020 - 0.008 * front), at + out * 0.010 + (0, 0, 0.022 - 0.008 * front)]
        for share in (0.55, 1.0):
            # The outer half follows the shoulders and the chest.
            guess = at + out * (0.008 + wide * share * (1 - 0.45 * front)) - np.array((0, 0, wide * share * (0.45 + 0.45 * front)))
            spot, normal, _, _ = tree.find_nearest(Vector(guess))
            normal = normal if normal.dot(Vector(out) + Vector((0, 0, 0.6))) > 0 else -normal
            rows.append(np.array(spot + normal * (0.007 if share < 1 else 0.004)))
        points += rows
    for i in range(len(around) - 1):
        for k in range(4):
            faces.append((i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5))
    me = bpy.data.meshes.new("collar")
    me.from_pydata([tuple(map(float, p)) for p in points], [], faces)
    o = bpy.data.objects.new("collar", me)
    scene.collection.objects.link(o)
    m = o.modifiers.new("even", "SMOOTH")
    m.factor, m.iterations = 0.35, 2
    m = o.modifiers.new("thick", "SOLIDIFY")
    m.thickness, m.offset = 0.0028, 0
    m = o.modifiers.new("fine", "SUBSURF")
    m.levels = 2
    apply(o)
    o.data.shade_smooth()
    layer = o.data.attributes.new("rest", "FLOAT_VECTOR", "POINT")
    layer.data.foreach_set("vector", spots(o).ravel())
    return o


def make_pack(colour=(0.03, 0.03, 0.034), accent=(0.16, 0.13, 0.09)):
    """A backpack: body, front pocket, zips and two straps."""
    c = Clay((-0.22, -0.36, 0.84), (0.22, 0.20, 1.50), 0.0040)
    c.limb([(0, -0.185, 1.29), (0, -0.195, 1.12), (0, -0.190, 0.97)], [0.092, 0.108, 0.104], 0.03, flat=(1.34, 0.72, 0.72))
    c.limb([(0, -0.268, 1.13), (0, -0.272, 1.00)], [0.072, 0.078], 0.012, flat=(1.35, 0.42, 0.7))
    c.limb([(-0.03, -0.185, 1.365), (0, -0.190, 1.400), (0.03, -0.185, 1.365)], [0.007] * 3, 0.004)
    for s in (-1, 1):
        c.limb([(s * 0.070, -0.130, 1.330), (s * 0.092, -0.075, 1.425), (s * 0.100, -0.010, 1.448), (s * 0.106, 0.065, 1.390), (s * 0.118, 0.098, 1.270), (s * 0.140, 0.075, 1.130), (s * 0.150, -0.030, 1.045), (s * 0.115, -0.135, 1.000)], [0.017, 0.019, 0.019, 0.018, 0.017, 0.011, 0.010, 0.011], 0.006, flat=(1, 0.62, 0.62))
    o = c.mesh("pack")
    p = spots(o)
    tone = np.tile(np.array(colour), (len(p), 1)) * (1 + 0.10 * noise(p, 0.006, 3) + 0.08 * noise(p, 0.002, 4))[:, None]
    back = p[:, 1] < -0.13
    zip_ = back & ((np.abs(p[:, 2] - 1.185 + 0.4 * p[:, 0] ** 2) < 0.0045) | (np.abs(p[:, 2] - 1.300 + 1.6 * p[:, 0] ** 2) < 0.0045))
    tone[zip_] = np.array(accent)
    patch = back & (np.abs(p[:, 0]) < 0.030) & (np.abs(p[:, 2] - 1.075) < 0.018) & (p[:, 1] < -0.27)
    tone[patch] = np.array(accent)
    paint(o, "tone", tone.astype(np.float32))
    return o


# ---- Hair ----

def make_hair(clay, style, colour, seed=3):
    """Locks that grow from the scalp and slide over the skull."""
    random = np.random.default_rng(seed)
    low, voxel, field = clay.low, clay.voxel, clay.field

    def depth(p):
        """Distance to the skin, and the way out of it."""
        at = np.clip((p - low) / voxel, 1, np.array(field.shape) - 2.01).astype(int)
        i, j, k = at.T
        g = np.stack([field[i + 1, j, k] - field[i - 1, j, k], field[i, j + 1, k] - field[i, j - 1, k], field[i, j, k + 1] - field[i, j, k - 1]], 1)
        return field[i, j, k], g / np.maximum(np.linalg.norm(g, axis=1), 1e-6)[:, None]

    count = style["count"]
    d = random.normal(size=(count * 6, 3))
    d /= np.linalg.norm(d, axis=1)[:, None]
    p = np.array((0, -0.014, 0.135)) + d * 0.062
    for _ in range(12):
        far, out = depth(p)
        p = p - out * far[:, None]
    x, y, z = p.T
    front = 0.183 - 0.30 * np.abs(x) - 5.0 * np.clip(np.abs(x) - 0.040, 0, 1) ** 1.5
    ok = np.where(y > 0.0, z > front, z > style.get("nape", 0.045) + 0.55 * np.clip(y + 0.03, 0, 1))
    ok &= ~((np.abs(x) > 0.066) & (y > -0.034) & (z < 0.132))
    p = p[ok][:count]
    roots = p.copy()
    steps = 16
    long = style["length"](p) * random.uniform(0.82, 1.12, len(p))
    path = [p]
    _, out = depth(p)
    clump = np.stack([noise(roots, 0.022, 20 + i) for i in range(3)], 1)
    way = style["comb"](p) + clump * style.get("wild", 0.3) + out * style.get("lift", 0.5)
    way /= np.linalg.norm(way, axis=1)[:, None]
    for i in range(steps - 1):
        way = way + np.array((0, 0, -1)) * style.get("fall", 0.12) + clump * style.get("curl", 0.0) * math.sin(i * 0.9)
        if style["comb"] is swept:
            # Every lock follows the skull towards the knot.
            _, out = depth(p)
            way = np.array((0, -0.112, 0.140)) - p
            left = np.linalg.norm(way, axis=1)
            way -= out * np.minimum(np.sum(way * out, 1), 0)[:, None]
            long = np.where(left < 0.012, 0, 1.45 * np.linalg.norm(roots - np.array((0, -0.112, 0.140)), axis=1))
        way /= np.maximum(np.linalg.norm(way, axis=1), 1e-6)[:, None]
        p = p + way * (long / (steps - 1))[:, None]
        far, out = depth(p)
        inside = np.minimum(far - style.get("body", 0.006) * min(1, i / 3), 0)
        p = p - out * inside[:, None]
        way = way + out * np.clip(-np.sum(way * out, 1), 0, 1)[:, None] * (inside < 0)[:, None]
        path.append(p)
    path = np.stack(path, 1)  # lock, step, xyz
    tangent = np.gradient(path, axis=1)
    tangent /= np.maximum(np.linalg.norm(tangent, axis=2), 1e-6)[..., None]
    side = np.cross(tangent, np.array((0.3, 0.2, 0.93)))
    side /= np.maximum(np.linalg.norm(side, axis=2), 1e-6)[..., None]
    up = np.cross(side, tangent)
    t = np.linspace(0, 1, steps)
    r = style.get("thick", 0.0016) * (0.55 + 0.6 * np.sin(np.clip(t * 1.6, 0, 1) * math.pi / 2)) * (1 - t ** 2.6) + 0.00015
    ring = [(1.5, 0), (0, 0.6), (-1.5, 0), (0, -0.6)]
    v = np.stack([path + side * (a * r)[None, :, None] + up * (b * r)[None, :, None] for a, b in ring], 2).reshape(-1, 3)
    n = len(path)
    base = (np.arange(n)[:, None] * steps + np.arange(steps - 1)[None, :]).ravel() * 4
    faces = np.concatenate([np.stack([base + k, base + (k + 1) % 4, base + 4 + (k + 1) % 4, base + 4 + k], 1) for k in range(4)])
    me = bpy.data.meshes.new("hair")
    me.from_pydata(v.tolist(), [], faces.tolist())
    me.update()
    me.shade_smooth()
    o = bpy.data.objects.new("hair", me)
    scene.collection.objects.link(o)
    shade = np.repeat(random.uniform(0.6, 1.5, n) * (1 + 0.25 * clump[:, 0]), steps * 4) * np.tile(np.repeat(0.5 + 0.7 * t, 4), n)
    paint(o, "tone", (np.array(colour)[None] * shade[:, None]).astype(np.float32))
    o.location.z = CHIN
    if style.get("comb") is swept:
        # Everything ends in a knot at the back of the head.
        knot = Clay((-0.05, -0.17, CHIN + 0.09), (0.05, -0.06, CHIN + 0.19), 0.0016)
        for i in range(5):
            a = i / 5 * math.tau
            knot.limb([(0.018 * math.cos(a + k * 0.7), -0.118 - 0.012 * math.sin(k * 0.8), CHIN + 0.140 + 0.018 * math.sin(a + k * 0.7)) for k in range(6)], [0.010] * 6, 0.0015)
        ball = knot.mesh("knot")
        q = spots(ball)
        paint(ball, "tone", (np.array(colour)[None] * (1 + 0.5 * noise(q * np.array((1, 1, 3)), 0.006, 5))[:, None]).astype(np.float32))
        return merge("hair", [o, ball])
    return merge("hair", [o])


def curtain(p):
    """Parted in the middle and pushed to the sides."""
    s = np.sign(p[:, 0] + 0.004)
    front = smooth(-0.02, 0.05, p[:, 1])
    # At the back it falls straight down and closes over the neck.
    return np.stack([s * 0.9 * front + 2.5 * p[:, 0] * (1 - front), 0.55 * front - 0.35 * (1 - front), 0.25 * front - 0.9 * (1 - front)], 1)


def crop(p):
    """Short and messy, combed forward."""
    return np.stack([p[:, 0] * 5, np.where(p[:, 1] > -0.05, 0.9, -0.3), np.full(len(p), 0.15)], 1)


def parted(p):
    """Combed over from a parting on the left."""
    return np.stack([np.where(p[:, 0] > 0.028, 0.6, -1.0), np.full(len(p), 0.10), 0.22 - 4 * np.abs(p[:, 0]) * (np.abs(p[:, 0]) > 0.05)], 1)


def swept(p):
    """Pulled back into a knot."""
    return np.stack([-p[:, 0] * 3, np.full(len(p), -1.0), 0.6 - 5 * np.clip(p[:, 2] - 0.14, 0, 1)], 1)


HAIR = {
    "mullet": dict(count=5200, comb=curtain, length=lambda p: 0.075 + 0.055 * smooth(0.0, -0.09, p[:, 1]) - 0.03 * smooth(0.13, 0.09, p[:, 2]) * (p[:, 1] > -0.05), wild=0.42, lift=0.45, fall=0.17, body=0.005, nape=0.030),
    "waves": dict(count=5600, comb=curtain, length=lambda p: 0.095 + 0.060 * smooth(0.0, -0.09, p[:, 1]), wild=0.55, lift=0.6, fall=0.15, body=0.005, nape=0.028, curl=0.32),
    "crop": dict(count=5200, comb=crop, length=lambda p: 0.016 + 0.036 * smooth(0.13, 0.19, p[:, 2]), wild=0.5, lift=0.45, fall=0.05, body=0.003, thick=0.0014),
    "curls": dict(count=5200, comb=crop, length=lambda p: 0.035 + 0.045 * smooth(0.12, 0.19, p[:, 2]), wild=0.9, lift=0.8, fall=0.06, body=0.004, curl=0.75),
    "long": dict(count=5200, comb=curtain, length=lambda p: 0.27 + 0.05 * smooth(0.0, -0.09, p[:, 1]), wild=0.16, lift=0.10, fall=0.42, body=0.005, nape=0.02, thick=0.0021, curl=0.05),
    "buzz": dict(count=6500, comb=crop, length=lambda p: 0.007 + 0.010 * smooth(0.13, 0.19, p[:, 2]), wild=0.35, lift=0.6, fall=0.03, body=0.002, thick=0.0012),
    "side": dict(count=5600, comb=parted, length=lambda p: 0.017 + 0.036 * smooth(0.12, 0.19, p[:, 2]), wild=0.28, lift=0.32, fall=0.12, body=0.003, thick=0.0015),
    "bun": dict(count=5600, comb=swept, length=lambda p: 0.075 + 0.045 * smooth(0.02, 0.09, p[:, 1]), wild=0.08, lift=0.05, fall=0.02, body=0.003, thick=0.0019, nape=0.035),
    "bob": dict(count=5200, comb=curtain, length=lambda p: np.full(len(p), 0.165), wild=0.16, lift=0.12, fall=0.40, body=0.005, nape=0.02, thick=0.0019),
}


# ---- Materials for baking ----

def cloth_material(name, colour, kind="jersey", tint=0.0, image=None, box=None, rough=0.9, hem=0.8):
    """Colour and weave of a fabric, laid out on the shape it had before it fell."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links.new
    n.clear()
    out = n.new("ShaderNodeOutputMaterial")
    bsdf = n.new("ShaderNodeBsdfPrincipled")
    bsdf.name = "skin"
    bsdf.inputs["Roughness"].default_value = rough
    glow = n.new("ShaderNodeEmission")
    glow.name = "glow"
    rest = n.new("ShaderNodeAttribute")
    rest.attribute_name = "rest" if kind != "tone" else "tone"
    ao = n.new("ShaderNodeAttribute")
    ao.attribute_name = "shade"

    def math_node(op, a, b=0.0, c=0.0):
        q = n.new("ShaderNodeMath")
        q.operation = op
        for i, value in enumerate((a, b, c)):
            if isinstance(value, (int, float)):
                q.inputs[i].default_value = value
            else:
                link(value, q.inputs[i])
        return q.outputs[0]

    def mix(a, b, f):
        q = n.new("ShaderNodeMix")
        q.data_type = "RGBA"
        for slot, value in (("A", a), ("B", b)):
            socket = next(s for s in q.inputs if s.name == slot and s.type == "RGBA")
            if isinstance(value, tuple):
                socket.default_value = (*value, 1)
            else:
                link(value, socket)
        if isinstance(f, (int, float)):
            q.inputs[0].default_value = f
        else:
            link(f, q.inputs[0])
        return next(s for s in q.outputs if s.type == "RGBA")

    mask = n.new("ShaderNodeValue")
    mask.outputs[0].default_value = tint
    mask = mask.outputs[0]
    if kind == "tone":
        colour_out = rest.outputs["Color"]
    else:
        split = n.new("ShaderNodeSeparateXYZ")
        link(rest.outputs["Vector"], split.inputs[0])
        worn = n.new("ShaderNodeTexNoise")
        worn.inputs["Scale"].default_value = 9.0
        worn.inputs["Detail"].default_value = 6.0
        link(rest.outputs["Vector"], worn.inputs["Vector"])
        shade = math_node("MULTIPLY_ADD", worn.outputs[0], 0.5 if kind == "denim" else 0.16, 0.75 if kind == "denim" else 0.92)
        colour_out = mix((0, 0, 0), colour, shade)
        colour_out.node.clamp_factor = False
        if kind == "denim":
            # Faded on the thighs, as jeans that are worn a lot.
            fade = n.new("ShaderNodeMapRange")
            link(split.outputs[2], fade.inputs[0])
            fade.inputs[1].default_value, fade.inputs[2].default_value = 0.35, 0.75
            front = n.new("ShaderNodeMapRange")
            link(split.outputs[1], front.inputs[0])
            front.inputs[1].default_value, front.inputs[2].default_value = 0.02, 0.10
            amount = math_node("MULTIPLY", math_node("MULTIPLY", fade.outputs[0], front.outputs[0]), 0.45)
            colour_out = mix(colour_out, tuple(min(1, c * 2.2 + 0.05) for c in colour), amount)
        if kind == "stripes":
            wave = math_node("GREATER_THAN", math_node("FRACT", math_node("MULTIPLY", split.outputs[2], 1 / 0.062)), 0.62)
            colour_out = mix(colour_out, (0.60, 0.56, 0.47), wave)
            mask = math_node("MULTIPLY", mask, math_node("SUBTRACT", 1.0, wave))
        if kind in ("check", "overshirt"):
            for axis, size, strong in ((0, 0.085, 0.55), (2, 0.085, 0.55), (0, 0.0283, 0.18), (2, 0.0283, 0.18)):
                wave = math_node("GREATER_THAN", math_node("FRACT", math_node("MULTIPLY", split.outputs[axis], 1 / size)), 0.55 if strong > 0.3 else 0.86)
                colour_out = mix(colour_out, (0.012, 0.012, 0.014) if strong > 0.3 else (0.62, 0.55, 0.42), math_node("MULTIPLY", wave, strong))
        if kind == "vest":
            # A safety vest over a dark shirt: the sleeves stay dark, two bands shine.
            arm = math_node("GREATER_THAN", math_node("ABSOLUTE", split.outputs[0]), 0.185)
            low = math_node("LESS_THAN", split.outputs[2], 0.83)
            bands = math_node("LESS_THAN", math_node("ABSOLUTE", math_node("SUBTRACT", math_node("PINGPONG", math_node("SUBTRACT", split.outputs[2], 1.0), 0.13), 0.02)), 0.022)
            colour_out = mix(colour_out, (0.62, 0.63, 0.60), bands)
            colour_out = mix(colour_out, (0.030, 0.034, 0.045), math_node("MAXIMUM", arm, low))
        if kind in ("batik", "flower"):
            # Medallions with rings and dots, drawn by the distance to scattered points.
            petals = n.new("ShaderNodeTexVoronoi")
            petals.inputs["Scale"].default_value = 11.0 if kind == "batik" else 17.0
            petals.inputs["Randomness"].default_value = 0.25 if kind == "batik" else 0.85
            link(rest.outputs["Vector"], petals.inputs["Vector"])
            d = petals.outputs["Distance"]
            rings = math_node("GREATER_THAN", math_node("SINE", math_node("MULTIPLY", d, 34.0 if kind == "batik" else 15.0)), 0.35)
            pale = (0.50, 0.36, 0.17) if kind == "batik" else (0.62, 0.55, 0.47)
            colour_out = mix(colour_out, pale, rings if kind == "batik" else math_node("LESS_THAN", d, 0.24))
            dots = n.new("ShaderNodeTexVoronoi")
            dots.inputs["Scale"].default_value = 62.0
            link(rest.outputs["Vector"], dots.inputs["Vector"])
            colour_out = mix(colour_out, (0.10, 0.032, 0.014) if kind == "batik" else (0.45, 0.20, 0.10), math_node("LESS_THAN", dots.outputs["Distance"], 0.22 if kind == "batik" else 0.10))
            if tint:
                mask = math_node("MULTIPLY", mask, math_node("SUBTRACT", 1.0, rings if kind == "batik" else math_node("LESS_THAN", d, 0.24)))
        if kind in ("tee", "sweater", "overshirt", "trousers"):
            # Sewn details, drawn where a tailor puts them on cloth that has not fallen yet.
            x, y, z = split.outputs
            across = math_node("ABSOLUTE", x)
            minus = lambda a, b: math_node("SUBTRACT", a, b)
            under = lambda a, b: math_node("LESS_THAN", a, b)
            both = lambda *all_: all_[0] if len(all_) == 1 else math_node("MULTIPLY", all_[0], both(*all_[1:]))
            either = lambda *all_: all_[0] if len(all_) == 1 else math_node("MAXIMUM", all_[0], either(*all_[1:]))
            thread = lambda d, half=0.0013: under(math_node("ABSOLUTE", d), half)
            between = lambda v, a, b: both(math_node("GREATER_THAN", v, a), under(v, b))
            ahead, behind = math_node("GREATER_THAN", y, 0.0), under(y, 0.0)
            frame = lambda x0, x1, z0, z1: either(
                both(either(thread(minus(across, x0)), thread(minus(across, x1))), between(z, z0, z1)),
                both(either(thread(minus(z, z0)), thread(minus(z, z1))), between(across, x0, x1)),
            )
            ribs = None
            if kind in ("tee", "sweater"):
                from_neck = math_node("SQRT", math_node("ADD", math_node("POWER", x, 2.0), math_node("POWER", math_node("ADD", y, 0.012), 2.0)))
                high = math_node("GREATER_THAN", z, 1.36)
                seams = both(thread(minus(from_neck, 0.101)), high)
                ribs = both(under(from_neck, 0.101), high)
            if kind == "tee":
                seams = either(seams, both(thread(minus(z, hem + 0.022)), under(across, 0.21)))
            if kind == "sweater":
                turn = math_node("SINE", math_node("MULTIPLY", math_node("ARCTAN2", y, x), 90.0))
                cuff = math_node("SINE", math_node("MULTIPLY", math_node("ARCTAN2", math_node("ADD", y, -0.006), minus(across, 0.243)), 26.0))
                low, wrist = both(under(z, hem + 0.055), under(across, 0.215)), both(under(z, 0.935), math_node("GREATER_THAN", across, 0.200), math_node("GREATER_THAN", z, 0.5))
                # The pouch narrows to the top, where the hands go in.
                slope = math_node("MULTIPLY_ADD", minus(z, hem + 0.09), -0.55, 0.150)
                pouch = both(ahead, between(z, hem + 0.055, hem + 0.215), either(both(thread(minus(across, slope), 0.0022), math_node("GREATER_THAN", z, hem + 0.09)), both(thread(minus(z, hem + 0.213)), under(across, slope))))
                seams = either(seams, pouch, both(thread(minus(z, hem + 0.055)), under(across, 0.215)))
                ribs = either(ribs, both(low, math_node("GREATER_THAN", turn, 0.2)), both(wrist, math_node("GREATER_THAN", cuff, 0.2)))
            if kind == "overshirt":
                seams = either(both(ahead, frame(0.052, 0.150, 1.120, 1.245)), both(ahead, thread(minus(z, 1.205)), between(across, 0.052, 0.150)), both(thread(minus(z, hem + 0.018)), under(across, 0.21)))
            if kind == "trousers":
                slant = math_node("MULTIPLY_ADD", minus(z, 0.97), -0.42, 0.105)
                seams = either(
                    both(thread(minus(y, -0.012)), math_node("GREATER_THAN", across, 0.125)),
                    both(ahead, thread(minus(across, slant)), between(z, 0.845, 0.955)),
                    both(ahead, thread(minus(x, 0.026)), between(z, 0.86, 0.955)),
                    both(behind, frame(0.045, 0.135, 0.775, 0.900)),
                    thread(minus(z, 0.955)), thread(minus(z, hem + 0.030)),
                )
            colour_out = mix(colour_out, (0.0, 0.0, 0.0), math_node("MULTIPLY", seams, 0.38))
            if ribs:
                colour_out = mix(colour_out, (0.0, 0.0, 0.0), math_node("MULTIPLY", ribs, 0.13))
        if kind in ("shirt", "batik", "flower", "overshirt"):
            # A row of buttons down the front, on a pressed strip.
            front = math_node("GREATER_THAN", split.outputs[1], 0.0)
            strip = math_node("LESS_THAN", math_node("ABSOLUTE", math_node("SUBTRACT", math_node("ABSOLUTE", split.outputs[0]), 0.016)), 0.0011)
            colour_out = mix(colour_out, (0.02, 0.02, 0.02), math_node("MULTIPLY", math_node("MULTIPLY", strip, front), 0.35))
            up = math_node("SUBTRACT", math_node("FRACT", math_node("MULTIPLY", split.outputs[2], 1 / 0.085)), 0.5)
            far = math_node("ADD", math_node("POWER", split.outputs[0], 2.0), math_node("POWER", math_node("MULTIPLY", up, 0.085), 2.0))
            colour_out = mix(colour_out, (0.55, 0.52, 0.45), math_node("MULTIPLY", math_node("LESS_THAN", far, 0.0055**2), front))
        if image:
            # The print sits on the chest or the back of the shirt.
            x0, z0, width, back = box
            place = n.new("ShaderNodeCombineXYZ")
            link(math_node("MULTIPLY_ADD", split.outputs[0], (1 if back else -1) / width, 0.5 - x0 * (1 if back else -1) / width), place.inputs[0])
            link(math_node("MULTIPLY_ADD", split.outputs[2], 1 / width, 0.5 - z0 / width), place.inputs[1])
            picture = n.new("ShaderNodeTexImage")
            picture.image = bpy.data.images.load(os.path.abspath(f"{OUT}/{image}.png"))
            picture.extension = "CLIP"
            link(place.outputs[0], picture.inputs[0])
            facing = math_node("LESS_THAN" if back else "GREATER_THAN", split.outputs[1], 0.0)
            printed = math_node("MULTIPLY", picture.outputs[1], facing)
            colour_out = mix(colour_out, picture.outputs[0], printed)
            mask = math_node("MULTIPLY", mask, math_node("SUBTRACT", 1.0, printed))
        weave = n.new("ShaderNodeTexNoise")
        weave.inputs["Scale"].default_value = 420.0 if kind != "denim" else 300.0
        link(rest.outputs["Vector"], weave.inputs["Vector"])
        bump = n.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.35 if kind == "denim" else 0.2
        bump.inputs["Distance"].default_value = 0.0012
        link(weave.outputs[0], bump.inputs["Height"])
        link(bump.outputs[0], bsdf.inputs["Normal"])
    # Shade from the folds and from what is next to it.
    dim = n.new("ShaderNodeMapRange")
    link(ao.outputs["Fac"], dim.inputs[0])
    dim.inputs[3].default_value = 0.30
    dark = mix((0, 0, 0), colour_out, dim.outputs[0])
    link(dark, bsdf.inputs["Base Color"])
    link(bsdf.outputs[0], out.inputs[0])
    pack = n.new("ShaderNodeCombineColor")
    link(mask, pack.inputs[0])
    pack.inputs[1].default_value = rough
    pack.name, dark.node.name = "pack", "dark"
    if kind == "tone" and name == "head":
        bsdf.inputs["Subsurface Weight"].default_value = 0.2
        bsdf.inputs["Subsurface Radius"].default_value = (0.008, 0.003, 0.0015)
        bsdf.inputs["Subsurface Scale"].default_value = 1
    return m


def wear(o, material):
    o.data.materials.clear()
    o.data.materials.append(material)
    return o


# ---- From clay to a light model ----

def lighten(high, triangles, solid=None):
    low = high.copy()
    low.data = high.data.copy()
    scene.collection.objects.link(low)
    if solid:
        m = low.modifiers.new("r", "REMESH")
        m.mode, m.voxel_size = "VOXEL", solid
        s = low.modifiers.new("s", "SMOOTH")
        s.factor, s.iterations = 0.5, 4
        apply(low)
    low.data.calc_loop_triangles()
    d = low.modifiers.new("d", "DECIMATE")
    d.ratio = min(1, triangles / len(low.data.loop_triangles))
    apply(low)
    low.data.shade_smooth()
    for name in [a.name for a in low.data.attributes if a.name in ("tone", "rest", "shade")]:
        low.data.attributes.remove(low.data.attributes[name])
    return low


def above(low, height):
    """Removes everything higher than `height`."""
    import bmesh

    b = bmesh.new()
    b.from_mesh(low.data)
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z > height], context="FACES")
    b.to_mesh(low.data)
    b.free()


def unwrap(low, share):
    """`share` is how much more of the picture this part gets for its size."""
    only(low)
    while low.data.uv_layers:
        low.data.uv_layers.remove(low.data.uv_layers[0])
    low.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.0, area_weight=0.3, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    # Smart project scales each part to the unit square; bring them back to metres.
    uv = low.data.uv_layers[0].data
    c = np.zeros(len(uv) * 2)
    uv.foreach_get("uv", c)
    c = c.reshape(-1, 2)
    low.data.calc_loop_triangles()
    tri = np.array([t.loops[:] for t in low.data.loop_triangles])
    a, b, d = c[tri[:, 0]], c[tri[:, 1]], c[tri[:, 2]]
    flat = np.abs((b[:, 0] - a[:, 0]) * (d[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (d[:, 0] - a[:, 0])).sum() / 2
    real = sum(t.area for t in low.data.loop_triangles)
    uv.foreach_set("uv", (c * math.sqrt(real / flat) * share * 0.3).ravel())


def follow(low, arm, leg):
    """How much each vertex swings with the arm and with the leg."""
    p = spots(low)
    loops = np.zeros(len(low.data.loops), int)
    low.data.loops.foreach_get("vertex_index", loops)
    layer = low.data.uv_layers.new(name="rig")
    values = np.stack([arm(*p.T), 1 - leg(*p.T)], 1).astype(np.float32)
    layer.data.foreach_set("uv", values[loops].ravel())
    low.data.uv_layers.active = low.data.uv_layers[0]


NONE = lambda x, y, z: np.zeros(len(x))
LEG = lambda x, y, z: 1 - smooth(0.74, 0.97, z)


def sleeve(x, y, z):
    """Cloth on the upper arm, fading out at the shoulder."""
    line = 0.150 + np.clip(1.372 - z, -0.1, 0.4) * 0.17
    return smooth(-0.01, 0.055, np.abs(x) - line) * (z > 0.95)


def bake(parts, name, size):
    """Every part is baked from its own clay, onto one picture."""
    pictures = {}
    for kind in ("colour", "normal", "pack"):
        image = bpy.data.images.new(kind, size, size, float_buffer=True, alpha=False)
        image.colorspace_settings.name = "Non-Color"
        pictures[kind] = image
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = False
    for low, _, _ in parts:
        m = bpy.data.materials.new("target")
        m.use_nodes = True
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        m.node_tree.nodes.active = node
        wear(low, m)
    for kind, image in pictures.items():
        scene.cycles.samples = 4 if kind == "normal" else 8
        for low, high, reach in parts:
            low.data.materials[0].node_tree.nodes.active.image = image
            for slot in high.material_slots:
                tree = slot.material.node_tree
                out = next(q for q in tree.nodes if q.type == "OUTPUT_MATERIAL")
                if kind == "normal":
                    tree.links.new(tree.nodes["skin"].outputs[0], out.inputs[0])
                else:
                    source = tree.nodes["pack"] if kind == "pack" else tree.nodes["dark"]
                    tree.links.new(next(s for s in source.outputs if s.type == "RGBA"), tree.nodes["glow"].inputs[0])
                    tree.links.new(tree.nodes["glow"].outputs[0], out.inputs[0])
            only(low)
            high.select_set(True)
            bpy.context.view_layer.objects.active = low
            scene.render.bake.cage_extrusion = reach
            scene.render.bake.max_ray_distance = reach * 2.2
            bpy.ops.object.bake(type="NORMAL" if kind == "normal" else "EMIT")
        log("baked", kind)
    grab = lambda k: np.array(pictures[k].pixels[:], np.float32).reshape(size, size, 4)
    colour, normal, pack = grab("colour"), grab("normal"), grab("pack")
    linear = np.clip(colour[..., :3], 0, 1)
    picture = np.ones((size, size, 4), np.float32)
    picture[..., :3] = np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)
    surface = np.ones((size, size, 4), np.float32)
    surface[..., :2] = normal[..., :2]
    surface[..., 2] = pack[..., 1]
    tint = np.ones((size, size, 4), np.float32)
    tint[..., :3] = pack[..., :1]
    for kind, pixels in (("colour", picture), ("surface", surface), ("tint", tint)):
        image = bpy.data.images.new(f"{name}-{kind}", size, size, alpha=False)
        image.colorspace_settings.name = "Non-Color"
        image.pixels.foreach_set(pixels.ravel())
        image.filepath_raw = os.path.abspath(f"{OUT}/{name}-{kind}.png")
        image.file_format = "PNG"
        image.save()


# ---- Who is who ----

STUDENTS = {
    "raka": dict(
        head=dict(skin="warm", beard=0.3),
        hair=("mullet", (0.020, 0.013, 0.010)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, image="print-code", box=(0, 1.19, 0.30, False)),
        bottom=dict(colour=(0.10, 0.14, 0.22), kind="denim"),
        shoes=dict(upper=INK),
    ),
    "bima": dict(
        head=dict(skin="tan", beard=0.75, jaw=1.06, nose=1.1, wide=1.02),
        hair=("curls", (0.016, 0.011, 0.009)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, kind="check", cut=dict(length=0.77, wide=1.04, sleeve=0.92)),
        bottom=dict(colour=(0.035, 0.036, 0.040), kind="denim", cut=dict(wide=1.06)),
        shoes=dict(upper=(0.42, 0.39, 0.33), accent=(0.05, 0.10, 0.07)),
    ),
    "dito": dict(
        head=dict(skin="light", jaw=0.96, lips=0.95),
        hair=("crop", (0.024, 0.016, 0.012)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, kind="stripes", cut=dict(length=0.82, sleeve=0.84)),
        bottom=dict(colour=(0.27, 0.215, 0.135), kind="twill", cut=dict(wide=1.02)),
        shoes=dict(upper=(0.045, 0.075, 0.055)),
        tote={},
    ),
    "nadia": dict(
        head=dict(skin="light", female=True, jaw=0.9, lips=1.08, nose=0.9),
        hair=("long", (0.030, 0.018, 0.012)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, image="print-night", box=(0, 1.17, 0.27, False), cut=dict(length=0.84, wide=0.95)),
        bottom=dict(colour=(0.050, 0.050, 0.055), kind="twill", cut=dict(wide=0.96)),
        shoes=dict(upper=(0.55, 0.53, 0.48), accent=(0.35, 0.05, 0.04)),
    ),
    "sari": dict(
        head=dict(skin="warm", female=True, jaw=0.94, lips=1.0, nose=0.95),
        scarf=dict(colour=(0.40, 0.335, 0.26)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, cut=dict(length=0.74, long=True)),
        bottom=dict(colour=(0.16, 0.21, 0.30), kind="denim", cut=dict(wide=0.98)),
        shoes=dict(upper=(0.50, 0.47, 0.41)),
        tote=dict(colour=(0.06, 0.075, 0.06)),
    ),
    "kiki": dict(
        head=dict(skin="tan", female=True, jaw=0.95, lips=1.12, nose=1.0),
        hair=("bob", (0.020, 0.012, 0.009)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, cut=dict(length=0.88, long=True, wide=0.98)),
        bottom=dict(colour=CREAM, kind="twill"),
        shoes=dict(upper=INK),
    ),
    # The second lot: work clothes, school, prayers, the office.
    "joko": dict(
        head=dict(skin="tan", beard=0.7, jaw=1.08, nose=1.14, wide=1.04),
        hair=("buzz", (0.018, 0.013, 0.011)),
        hat=dict(kind="cap", colour=(0.030, 0.045, 0.090), accent=(0.55, 0.50, 0.40)),
        top=dict(colour=(0.72, 0.16, 0.018), kind="vest", cut=dict(length=0.82, wide=1.0)),
        bottom=dict(colour=(0.035, 0.035, 0.04), kind="twill", cut=dict(wide=0.84)),
        shoes=dict(upper=(0.04, 0.035, 0.03), sole=(0.03, 0.028, 0.026)),
    ),
    "ahmad": dict(
        head=dict(skin="warm", beard=0.9, jaw=1.0, nose=1.05),
        hair=("buzz", (0.018, 0.013, 0.011)),
        hat=dict(kind="peci", colour=(0.012, 0.012, 0.014)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, kind="shirt", cut=dict(length=0.70, wide=0.98, long=True)),
        bottom=dict(colour=(0.060, 0.105, 0.085), kind="check", cut=dict(skirt=True)),
        shoes=dict(upper=(0.045, 0.030, 0.020), sole=(0.03, 0.025, 0.02)),
    ),
    "putri": dict(
        head=dict(skin="light", female=True, jaw=0.90, lips=0.98, nose=0.9),
        scarf=dict(colour=(0.66, 0.66, 0.65)),
        top=dict(colour=(0.66, 0.66, 0.65), kind="shirt", cut=dict(length=0.78, long=True, wide=0.96)),
        bottom=dict(colour=(0.150, 0.155, 0.170), kind="twill", cut=dict(skirt=True)),
        shoes=dict(upper=INK),
        pack=dict(colour=(0.045, 0.060, 0.115)),
    ),
    "rangga": dict(
        head=dict(skin="warm", jaw=0.94, nose=1.0, lips=1.05),
        hair=("side", (0.018, 0.012, 0.010)),
        top=dict(colour=(0.66, 0.66, 0.65), kind="shirt", cut=dict(length=0.84, wide=0.96, sleeve=0.72)),
        bottom=dict(colour=(0.150, 0.155, 0.170), kind="twill", cut=dict(wide=0.86)),
        shoes=dict(upper=INK),
        pack=dict(colour=(0.030, 0.030, 0.034), accent=(0.42, 0.06, 0.03)),
    ),
    "dewi": dict(
        head=dict(skin="light", female=True, jaw=0.96, lips=1.12, wide=0.98),
        hair=("bob", (0.040, 0.022, 0.014)),
        specs=dict(),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, kind="shirt", cut=dict(length=0.84, long=True, wide=0.92)),
        bottom=dict(colour=(0.032, 0.032, 0.038), kind="twill", cut=dict(wide=0.82)),
        shoes=dict(upper=(0.035, 0.022, 0.018), sole=(0.03, 0.025, 0.02)),
        tote=dict(colour=(0.115, 0.055, 0.030)),
    ),
    "eko": dict(
        head=dict(skin="tan", beard=0.35, jaw=0.98, lips=1.1, nose=1.05),
        hair=("waves", (0.022, 0.014, 0.010)),
        hat=dict(kind="bucket", colour=(0.27, 0.235, 0.160)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, image="print-code", box=(0, 1.17, 0.30, False), cut=dict(length=0.74, wide=1.12, sleeve=1.0)),
        bottom=dict(colour=(0.045, 0.047, 0.040), kind="twill", cut=dict(wide=1.10, length=0.47)),
        legs=True,
        shoes=dict(upper=(0.52, 0.50, 0.45), accent=(0.03, 0.09, 0.20)),
    ),
    "lina": dict(
        head=dict(skin="warm", female=True, jaw=0.92, lips=1.05, nose=0.95, wide=1.02),
        hair=("long", (0.060, 0.030, 0.016)),
        specs=dict(colour=(0.20, 0.12, 0.05)),
        hood=True,
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, cut=dict(length=0.80, long=True, wide=1.08)),
        bottom=dict(colour=(0.22, 0.27, 0.36), kind="denim", cut=dict(wide=1.05)),
        shoes=dict(upper=(0.55, 0.53, 0.48), accent=(0.35, 0.05, 0.04)),
    ),
    "tono": dict(
        head=dict(skin="tan", beard=0.45, jaw=1.06, nose=1.10, wide=1.05),
        hair=("side", (0.110, 0.100, 0.095)),
        specs=dict(round_=False),
        top=dict(colour=(0.115, 0.045, 0.018), kind="batik", cut=dict(length=0.78, wide=1.02, sleeve=0.84)),
        bottom=dict(colour=(0.030, 0.028, 0.030), kind="twill", cut=dict(wide=0.86)),
        shoes=dict(upper=(0.030, 0.018, 0.012), sole=(0.025, 0.02, 0.018)),
    ),
    "wati": dict(
        head=dict(skin="warm", female=True, wide=1.05, jaw=1.05, nose=1.05),
        hair=("bun", (0.055, 0.048, 0.045)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, kind="flower", cut=dict(length=0.72, long=True, wide=1.02, flare=0.01)),
        bottom=dict(colour=(0.075, 0.040, 0.026), kind="batik", cut=dict(skirt=True)),
        shoes=dict(upper=(0.06, 0.03, 0.02), sole=(0.03, 0.025, 0.02)),
        tote=dict(colour=(0.33, 0.045, 0.035)),
    ),
    "yusuf": dict(
        head=dict(skin="warm", beard=0.6, jaw=1.03, wide=0.98),
        hair=("buzz", (0.016, 0.011, 0.009)),
        top=dict(colour=(0.115, 0.165, 0.255), kind="denim", cut=dict(length=0.88, long=True, wide=1.06)),
        bottom=dict(colour=(0.34, 0.29, 0.20), kind="twill", cut=dict(wide=1.08)),
        shoes=dict(upper=INK, accent=(0.5, 0.48, 0.42)),
        pack=dict(colour=(0.095, 0.105, 0.060)),
    ),
    # You.
    "player": dict(
        head=dict(skin="warm", beard=0.1, jaw=0.96, nose=0.95, lips=1.03),
        hair=("waves", (0.034, 0.020, 0.013)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, image="print-night", box=(0, 1.17, 0.30, False), cut=dict(length=0.76, wide=1.10, sleeve=0.98)),
        bottom=dict(colour=(0.150, 0.100, 0.062), kind="twill", cut=dict(wide=1.03, length=0.030)),
        shoes=dict(upper=(0.55, 0.53, 0.48), accent=(0.02, 0.02, 0.022)),
    ),
    # Two neighbours, and the one behind the bar.
    "slamet": dict(
        head=dict(skin="tan", beard=0.55, jaw=1.05, nose=1.12, wide=1.03),
        hair=("crop", (0.16, 0.15, 0.14)),
        top=dict(colour=(0.80, 0.80, 0.80), tint=1.0, kind="check", cut=dict(length=0.80, wide=0.97, long=True)),
        bottom=dict(colour=(0.045, 0.042, 0.045), kind="twill", cut=dict(wide=0.80)),
        shoes=dict(upper=(0.045, 0.028, 0.018), sole=(0.03, 0.025, 0.02)),
    ),
    "yati": dict(
        head=dict(skin="warm", female=True, wide=1.03, jaw=1.02),
        scarf=dict(colour=(0.80, 0.80, 0.80), tint=1.0),
        top=dict(colour=(0.15, 0.055, 0.060), cut=dict(length=0.52, long=True, wide=1.0, flare=0.02)),
        bottom=dict(colour=(0.040, 0.034, 0.042), kind="twill", cut=dict(skirt=True)),
        shoes=dict(upper=INK, sole=(0.03, 0.028, 0.026)),
    ),
    "barista": dict(
        head=dict(skin="warm", beard=0.25, jaw=0.98),
        hair=("mullet", (0.022, 0.014, 0.010)),
        top=dict(colour=(0.62, 0.58, 0.50), cut=dict(length=0.84, wide=0.94)),
        bottom=dict(colour=(0.040, 0.040, 0.045), kind="twill", cut=dict(wide=0.9)),
        shoes=dict(upper=INK),
        apron=dict(colour=(0.10, 0.052, 0.030), kind="twill"),
    ),
}


def onto(o, cloth, near, gap):
    """Lays the parts of `o` that `near` picks on the cloth below them."""
    from mathutils.bvhtree import BVHTree

    tree = BVHTree.FromObject(cloth, bpy.context.evaluated_depsgraph_get())
    p = spots(o)
    hold = near(p)
    # Straps move as a whole: push by how deep their underside sits, not corner by corner.
    push = np.zeros_like(p)
    for i in np.nonzero(hold > 0)[0]:
        spot, normal, _, away = tree.find_nearest(Vector(p[i]))
        if spot is None or away > 0.09:
            continue
        inside = (Vector(p[i]) - spot).dot(normal)
        push[i] = np.array(normal) * (gap - inside if inside < gap else 0)
    edges = np.zeros(len(o.data.edges) * 2, int)
    o.data.edges.foreach_get("vertices", edges)
    a, b = edges.reshape(-1, 2).T
    size = lambda v: np.linalg.norm(v, axis=1)
    for _ in range(14):
        # The deepest neighbour decides, so that the strap keeps its thickness.
        for i, j in ((a, b), (b, a)):
            more = size(push[j]) * 0.97 > size(push[i])
            push[i[more]] = push[j[more]] * 0.97
    p = p + push * hold[:, None]
    o.data.vertices.foreach_set("co", p.astype(np.float32).ravel())
    o.data.update()
    m = o.modifiers.new("even", "SMOOTH")
    m.factor, m.iterations = 0.4, 3
    return apply(o)


def make(name, draft=False):
    """Every part as clay, in the order it is put on."""
    who = STUDENTS[name]
    female = who["head"].get("female", False)
    skin = who["head"]["skin"]
    clays = {}
    clays["head"], eyes, clay = make_head(**who["head"], voxel=0.0018 if draft else 0.0011)
    clays["eyes"] = merge("eyes", eyes)
    body = make_body(female)
    clays["arms"] = make_arms(skin, female)
    clays["shoes"] = make_shoes(**who["shoes"])
    if "hair" in who:
        style, colour = who["hair"]
        clays["hair"] = make_hair(clay, HAIR[style], colour)
        if "hat" in who:
            clays["hair"] = trim(clays["hair"], CHIN + HATS[who["hat"]["kind"]] + {"cap": -0.010, "bucket": -0.034, "peci": 0.0}[who["hat"]["kind"]])
    if "hat" in who:
        clays["hat"] = make_hat(**who["hat"])
    if "specs" in who:
        clays["specs"] = make_specs(**who["specs"])
    if "legs" in who:
        clays["legs"] = make_legs(skin)
    if "tote" in who:
        clays["tote"] = make_tote(**who["tote"])
    log("skin and hair")

    bpy.ops.mesh.primitive_plane_add(size=4)
    collide(bpy.context.object)
    collide(body)
    collide(clays["shoes"])
    scene.gravity = (0, 0, -9.81)
    cut = lambda part: who[part].pop("cut", {})
    skirt = who["bottom"].get("cut", {}).get("skirt", False)
    clays["bottom"] = drape(make_trousers(**cut("bottom")), lambda x, y, z: z > 0.955, grow=0.0 if skirt else 0.035, bend=0.5, mass=0.35)
    log("bottom")
    collide(clays["bottom"], 6)
    collide(clays["arms"], 6)
    clays["top"] = drape(make_top(**cut("top")), lambda x, y, z: (z > 1.405) & (np.abs(x) < 0.10), grow=0.012)
    log("top")
    if "hood" in who:
        clays["hood"] = onto(make_hood(), clays["top"], lambda p: smooth(1.36, 1.30, p[:, 2]) * (p[:, 1] > 0), 0.003)
    if "collar" in who:
        clays["collar"] = make_collar(clays["top"])
    if "pack" in who:
        clays["pack"] = onto(make_pack(**who["pack"]), clays["top"], lambda p: smooth(-0.13, -0.09, p[:, 1]), 0.004)
    if "tote" in who:
        # The handles lie on the sleeve, not inside it.
        me = clays["tote"].data
        p = spots(clays["tote"])
        up = smooth(1.02, 1.12, p[:, 2])
        p[:, 0] -= 0.034 * up * (1 - smooth(1.36, 1.44, p[:, 2]))
        p[:, 2] += 0.022 * smooth(1.30, 1.42, p[:, 2])
        me.vertices.foreach_set("co", p.astype(np.float32).ravel())
        me.update()
    if "scarf" in who:
        collide(clays["top"], 10)
        collide(clays["head"], 10)
        clays["scarf"] = drape(make_scarf(), lambda x, y, z: (z > CHIN + 0.02) & ((y > 0.02) | (z > CHIN + 0.17)), frames=30, bend=3.0, mass=0.25, soft=10)
        # Pulled close around the head, looser from the throat down.
        near = clays["scarf"].vertex_groups.new(name="near")
        for i, z in enumerate(spots(clays["scarf"])[:, 2]):
            hold = min(1.0, max(0.0, (z - CHIN + 0.03) / 0.05)) * 0.9
            if hold > 0:
                near.add([i], hold, "REPLACE")
        m = clays["scarf"].modifiers.new("near", "SHRINKWRAP")
        m.target, m.wrap_mode, m.offset, m.vertex_group = clays["head"], "ABOVE_SURFACE", 0.010, "near"
        m = clays["scarf"].modifiers.new("even", "SMOOTH")
        m.factor, m.iterations = 0.4, 6
        clays["scarf"] = apply(clays["scarf"])
        log("scarf")
    if "apron" in who:
        collide(clays["top"], 10)
        clays["apron"] = drape(make_apron(), lambda x, y, z: (z > 1.285) | ((np.abs(z - 1.0) < 0.03) & (np.abs(x) > 0.17)), frames=30, bend=0.8, mass=0.4)
        log("apron")

    for part, rough in (("head", 0.50), ("eyes", 0.12), ("arms", 0.55), ("shoes", 0.8), ("hair", 0.55), ("tote", 0.9), ("hat", 0.85), ("specs", 0.3), ("hood", 0.9), ("pack", 0.75), ("legs", 0.55)):
        if part in clays:
            wear(clays[part], cloth_material(part, None, "tone", tint=1.0 if part == "hood" else 0.0, rough=rough))
    for part in ("bottom", "top", "scarf", "apron"):
        if part in clays:
            wear(clays[part], cloth_material(part, **who[part]))
    if "collar" in clays:
        wear(clays["collar"], cloth_material("collar", **{**who["top"], "kind": "check"}))
    for o in list(scene.objects):
        if o not in clays.values():
            bpy.data.objects.remove(o)

    # Shade where parts meet, kept in the clay's own vertices.
    scene.cycles.samples = 16
    scene.render.bake.target = "VERTEX_COLORS"
    scene.render.bake.use_selected_to_active = False
    scene.world = bpy.data.worlds.new("w")
    scene.world.light_settings.distance = 0.12
    for o in clays.values():
        layer = o.data.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
        o.data.color_attributes.active_color = layer
        only(o)
        bpy.ops.object.bake(type="AO")
    scene.render.bake.target = "IMAGE_TEXTURES"
    log("shade")
    for part, o in clays.items():
        o.name = part
    return clays


# clay: triangles, share of the picture, bake reach, solid remesh
LIGHT = {
    "head": (2200, 2.6, 0.004, None),
    "eyes": (240, 3.0, 0.002, None),
    "arms": (1000, 1.2, 0.004, None),
    "shoes": (700, 1.0, 0.005, None),
    "hair": (1900, 1.5, 0.012, 0.0042),
    "bottom": (1700, 1.0, 0.010, None),
    "top": (1800, 1.25, 0.010, None),
    "scarf": (1300, 1.4, 0.008, None),
    "tote": (450, 1.0, 0.006, None),
    "apron": (500, 1.0, 0.008, None),
    "hat": (700, 1.2, 0.006, None),
    "specs": (420, 1.0, 0.003, None),
    "hood": (520, 1.1, 0.008, None),
    "collar": (520, 1.2, 0.005, None),
    "pack": (900, 1.0, 0.008, None),
    "legs": (420, 1.0, 0.005, None),
}


def light_model(name, clays, size, rack=False):
    """`rack` also saves the clothes without the person, to hang up."""
    who = STUDENTS[name]
    # The arm that holds a bag hardly swings.
    holds = "tote" in who
    hang = lambda x: np.where((x < 0) & holds, 0.15, 1.0)
    sway = 0.4 if who["bottom"].get("cut", {}).get("skirt") else 1.0
    swings = {
        "arms": (lambda x, y, z: hang(x), NONE),
        "top": (lambda x, y, z: sleeve(x, y, z) * hang(x), (lambda x, y, z: 0.4 * LEG(x, y, z)) if sway < 1 else NONE),
        "shoes": (NONE, lambda x, y, z: np.full(len(x), sway)),
        "bottom": (NONE, lambda x, y, z: LEG(x, y, z) * sway),
        "legs": (NONE, lambda x, y, z: np.ones(len(x))),
        "apron": (NONE, lambda x, y, z: LEG(x, y, z) * 0.3),
    }
    parts = []
    for part, high in clays.items():
        triangles, share, reach, solid = LIGHT[part]
        low = lighten(high, triangles, solid)
        if part == "arms":
            # Skin deep inside a sleeve would only poke through it on a swing.
            cut = who["top"].get("cut", {})
            above(low, 0.95 if cut.get("long") else 1.372 - 0.335 * cut.get("sleeve", 0.80) + 0.055)
        unwrap(low, share)
        parts.append((low, high, reach))
        follow(low, *swings.get(part, (NONE, NONE)))
    # All parts share one picture.
    bpy.ops.object.select_all(action="DESELECT")
    for low, _, _ in parts:
        low.select_set(True)
    bpy.context.view_layer.objects.active = parts[0][0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    log("light parts")
    bake(parts, name, size)
    save = lambda label: bpy.ops.export_scene.gltf(filepath=os.path.abspath(f"{OUT}/{label}.glb"), export_format="GLB", use_selection=True, export_materials="NONE", export_vertex_color="NONE")
    if rack:
        pieces = []
        for (low, _, _), part in zip(parts, clays):
            if part != "arms":
                piece = low.copy()
                piece.data = low.data.copy()
                scene.collection.objects.link(piece)
                pieces.append(piece)
        only(merge(f"{name}-rack", pieces))
        save(f"{name}-rack")
    low = merge(name, [p[0] for p in parts])
    low.data.calc_loop_triangles()
    print("model", name, len(low.data.loop_triangles))
    only(low)
    save(name)
    return low


def show(name, objects, views, size=(1500, 1100)):
    """A photo of the clay before it is made light."""
    for o in scene.objects:
        o.hide_render = o not in objects and o.type == "MESH"
    scene.cycles.samples, scene.cycles.use_denoising = 40, True
    world = scene.world
    world.use_nodes = True
    env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.abspath("assets/source/polyhaven/belfast_sunset_puresky/belfast_sunset_puresky.hdr"))
    world.node_tree.links.new(env.outputs[0], world.node_tree.nodes["Background"].inputs[0])
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy, sun.data.angle, sun.data.color = 2.4, 0.05, (1, 0.9, 0.78)
    sun.rotation_euler = (math.radians(-48), 0, math.radians(35))
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=30)
    ground = bpy.data.materials.new("ground")
    ground.use_nodes = True
    ground.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.16, 0.165, 1)
    bpy.context.object.data.materials.append(ground)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.view_settings.view_transform = "AgX"
    for view, (eye, target, lens) in views.items():
        cam.location, cam.data.lens = eye, lens
        cam.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.abspath(f"{OUT}/{name}-{view}.png")
        bpy.ops.render.render(write_still=True)
        log("photo", view)


VIEWS = {
    "front": ((-0.9, 3.9, 1.25), (0, 0, 0.86), 62),
    "back": ((1.6, -3.6, 1.35), (0, 0, 0.86), 62),
    "face": ((-0.42, 1.25, 1.60), (0, 0, 1.55), 70),
}
if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :]
    draft = "draft" in args
    for student in [a for a in args if a in STUDENTS]:
        # Dressing is the slow part, so photos and baking start from what it saved.
        dressed = os.path.abspath(f"{OUT}/{student}.blend")
        if "dress" in args:
            make(student, draft)
            bpy.ops.wm.save_as_mainfile(filepath=dressed)
        else:
            bpy.ops.wm.open_mainfile(filepath=dressed)
            scene = bpy.context.scene
            use_gpu()
        clays = {n: scene.objects[n] for n in LIGHT if n in scene.objects}
        if "photo" in args:
            show(student, list(clays.values()), VIEWS, (700, 1000))
        elif "bake" in args:
            light_model(student, clays, 1024)
    log("done")
