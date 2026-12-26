"""The people on the motorbikes: posed on the seat, dressed by a cloth simulation.

    blender -b --factory-startup -P scripts/blender/riders.py -- [name …]

Each outfit is a loose tube around a body in riding position that falls into its
folds. Helmets are cut like car bodies. The seat, grips and pegs come from motos.py.
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import students  # noqa: E402  (resets the scene, so it comes first)
from clay import Clay, spots  # noqa: E402
from face import CHIN, make_head  # noqa: E402
import shapes  # noqa: E402
from carbody import Skin, copy, rounded  # noqa: E402
from motokit import box, cable, hull, patch, spin, tube  # noqa: E402
from shapes import export, join  # noqa: E402

students.scene = shapes.scene
from students import HAIR, apply, collide, drape, keep, make_hair  # noqa: E402

V = lambda *p: np.array(p, float)


def reach(a, b, l0, l1, way):
    """Where the elbow or knee goes when a limb spans a to b, bent towards `way`."""
    a, b, way = np.array(a, float), np.array(b, float), np.array(way, float)
    d = b - a
    long = min(np.linalg.norm(d), (l0 + l1) * 0.995)
    d /= np.linalg.norm(d)
    b = a + d * long
    t = (l0**2 - l1**2 + long**2) / (2 * long)
    h = math.sqrt(max(l0**2 - t**2, 0))
    way = way - d * (way @ d)
    way /= np.linalg.norm(way)
    return a + d * t + way * h, b


class Pose:
    def __init__(self, seat, hands, feet, lean=0.05, hold=None, wide=0.0, **_):
        y, z = seat
        self.hip = V(0, y, z + 0.095)
        d = V(0, math.sin(lean + 0.04), math.cos(lean + 0.04))
        # The back is a curve, more so when leaning far.
        self.waist = self.hip + V(0, -0.01, 0) + V(0, math.sin(lean * 0.6), math.cos(lean * 0.6)) * 0.18
        self.chest = self.waist + d * 0.22
        self.neck = self.chest + V(0, math.sin(lean * 1.15 + 0.1), math.cos(lean * 1.15 + 0.1)) * 0.17
        self.head = self.neck + V(0, 0.045 + 0.05 * lean, 0.085)
        self.look = -0.12 * lean
        sh = self.chest + (self.neck - self.chest) * 0.5
        self.arms, self.legs = [], []
        for s in (-1, 1):
            shoulder = sh + V(s * 0.172, 0.0, 0.01)
            hand = V(s * hands[0], hands[1] - 0.012, hands[2] + 0.02)
            wrist = hand + V(s * -0.005, -0.075, 0.012)
            elbow, wrist = reach(shoulder, wrist, 0.285, 0.255, (s * 0.75, -0.35, -0.75))
            self.arms.append((s, shoulder, elbow, wrist, hand))
            hip = self.hip + V(s * 0.09, 0.0, -0.012)
            ankle = V(s * feet[0], feet[1] - 0.05, feet[2] + 0.085)
            knee, ankle = reach(hip, ankle, 0.425, 0.415, (s * (0.18 + wide), 0.8, 0.62))
            self.legs.append((s, hip, knee, ankle, V(s * feet[0], feet[1], feet[2])))


def bounds(points, pad):
    p = np.array(points)
    return tuple(p.min(0) - pad), tuple(p.max(0) + pad)


def body(p):
    pts = [p.hip, p.neck, *[q for a in p.arms for q in a[1:]], *[q for l in p.legs for q in l[1:]]]
    c = Clay(*bounds(pts, 0.2), 0.0085)
    trunk(c, p, 0.0, 1.0)
    for s, shoulder, elbow, wrist, hand in p.arms:
        c.limb([shoulder, elbow, wrist, hand], [0.050, 0.039, 0.028, 0.034], 0.03)
    for s, hip, knee, ankle, foot in p.legs:
        c.limb([hip, (hip + knee) / 2 + V(0, 0, 0.005), knee, (knee + ankle) / 2 + V(0, -0.018, 0), ankle], [0.092, 0.076, 0.056, 0.053, 0.042], 0.03)
    return c.mesh("body")


def trunk(c, p, more, k):
    way = p.neck - p.hip
    c.limb([p.hip, p.waist, p.chest, p.chest + (p.neck - p.chest) * 0.45], [0.118 * k + more, 0.108 * k + more, 0.122 * k + more, 0.085 * k + more], 0.05, flat=(1.36, 0.95, 1))
    top = p.chest + (p.neck - p.chest) * 0.55
    c.limb([p.arms[0][1], top + V(0, -0.015, 0.02), p.arms[1][1]], [0.056 + more, 0.062 + more, 0.056 + more], 0.05)
    c.limb([p.chest, p.neck], [0.06 + more, 0.056 + more], 0.03)


def jacket(p, loose=0.016, puff=0.012, zip_=True):
    pts = [p.hip, p.neck, *[q for a in p.arms for q in a[1:4]]]
    c = Clay(*bounds(pts, 0.24), 0.0095)
    trunk(c, p, loose, 1.0)
    c.limb([p.hip + V(0, 0, -0.02), p.waist], [0.128 + loose, 0.115 + loose], 0.04, flat=(1.34, 1.02, 1))
    for s, shoulder, elbow, wrist, hand in p.arms:
        c.limb([shoulder, (shoulder + elbow) / 2, elbow, (elbow + wrist) / 2, wrist + (hand - wrist) * 0.3], [0.066 + loose * 0.7, 0.062 + loose, 0.056 + loose, 0.050 + loose * 0.8, 0.037 + loose * 0.3], 0.035)
    o = c.mesh("jacket")
    way = (p.waist - p.hip) / np.linalg.norm(p.waist - p.hip)
    up = (p.neck - p.chest) / np.linalg.norm(p.neck - p.chest)

    def wanted(x, y, z):
        q = np.stack([x, y, z], 1)
        ok = (q - p.hip) @ way > -0.025
        # A round hole for the neck; the shoulders stay covered.
        t = (q - p.neck) @ up
        away = np.linalg.norm(q - p.neck - t[:, None] * up, axis=1)
        ok &= ~((t > -0.075) & (away < 0.074))
        for s, shoulder, elbow, wrist, hand in p.arms:
            d = (hand - wrist) / np.linalg.norm(hand - wrist)
            ok &= ~(((q - wrist) @ d > 0.002) & (np.linalg.norm(q - wrist, axis=1) < 0.13))
        return ok

    return keep(o, wanted)


def trousers(p, wide=0.018):
    pts = [p.hip, *[q for l in p.legs for q in l[1:]]]
    c = Clay(*bounds(pts, 0.22), 0.0095)
    c.limb([p.hip + V(0, 0, 0.09), p.hip + V(0, 0, -0.005)], [0.122, 0.128], 0.03, flat=(1.3, 0.98, 1))
    for s, hip, knee, ankle, foot in p.legs:
        c.limb([hip, (hip + knee) / 2, knee, (knee + ankle) / 2, ankle + V(0, 0, -0.03)], [0.103 + wide * 0.3, 0.090 + wide * 0.7, 0.072 + wide, 0.070 + wide * 1.2, 0.068 + wide * 1.4], 0.035)
    o = c.mesh("trousers")
    floor = {s: ankle for s, hip, knee, ankle, foot in p.legs}

    def wanted(x, y, z):
        cut = np.where(x < 0, floor[-1][2], floor[1][2]) - 0.028
        return (z > cut) & (z < p.hip[2] + 0.075)

    return keep(o, wanted)


def dyed(o, material, triangles):
    o.data.calc_loop_triangles()
    d = o.modifiers.new("d", "DECIMATE")
    d.ratio = min(1, triangles / len(o.data.loop_triangles))
    apply(o)
    for a in [a.name for a in o.data.attributes if a.name in ("tone", "rest", "shade")] if material != "tone" else []:
        o.data.attributes.remove(o.data.attributes[a])
    o.data.materials.clear()
    if material == "tone" and "tone" not in bpy.data.materials:
        m = bpy.data.materials.new("tone")
        m.use_nodes = True
        n = m.node_tree.nodes.new("ShaderNodeVertexColor")
        n.layer_name = "tone"
        m.node_tree.links.new(n.outputs[0], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
        m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.55
    o.data.materials.append(bpy.data.materials[material])
    o.data.shade_smooth()
    return o


def thick(o, by=0.003):
    """Hems have an edge, so openings do not look like paper."""
    m = o.modifiers.new("t", "SOLIDIFY")
    m.thickness, m.offset = by, -1
    m.use_rim_only = True
    return apply(o)


def hands(p, gloves=None):
    """Fingers closed around the grips."""
    parts = []
    for s, shoulder, elbow, wrist, hand in p.arms:
        c = Clay(*bounds([hand, wrist], 0.09), 0.0024)
        h = hand + V(0, 0, -0.002)
        c.limb([wrist, h + V(0, -0.035, 0.012), h + V(0, 0.0, 0.016)], [0.027, 0.032, 0.026], 0.02, flat=(1.3, 1, 0.75))
        for k in range(4):
            x = s * (-0.033 + k * 0.0215)
            r = 0.0098 - 0.0006 * k
            c.limb([h + V(x, 0.0, 0.018), h + V(x * 1.02, 0.026, 0.008), h + V(x * 1.02, 0.027, -0.016), h + V(x, 0.006, -0.028)], [r * 1.1, r, r * 0.96, r * 0.85], 0.004)
        c.limb([h + V(-s * 0.038, -0.03, 0.004), h + V(-s * 0.052, -0.004, -0.008), h + V(-s * 0.045, 0.016, -0.022)], [0.0135, 0.0115, 0.0095], 0.008)
        if gloves:
            c.limb([wrist + (elbow - wrist) * 0.12, wrist], [0.034, 0.031], 0.01)
        parts.append(dyed(c.mesh("hand"), gloves or "skin", 1100))
        if gloves:
            parts.append(box((0.07, 0.03, 0.016), tuple(h + V(0, 0.002, 0.030)), "trim", 0.007, segments=2))
    return parts


def shoes(p, upper="trim", sole="paint-white"):
    parts = []
    for s, hip, knee, ankle, foot in p.legs:
        c = Clay(*bounds([foot, ankle], 0.2), 0.0032)
        f = foot + V(0, 0.02, 0.0)
        c.limb([f + V(0, -0.105, 0.05), f + V(0, -0.03, 0.052), f + V(s * 0.004, 0.055, 0.043), f + V(s * 0.008, 0.125, 0.034)], [0.035, 0.038, 0.037, 0.030], 0.02)
        c.limb([f + V(0, -0.09, 0.06), ankle + V(0, -0.012, 0.03)], [0.036, 0.038], 0.02)
        c.egg(f + V(0, 0.02, -0.045), (0.2, 0.3, 0.055), 0.002, carve=True)
        parts.append(dyed(c.mesh("shoe"), upper, 900))
        c = Clay(*bounds([foot, ankle], 0.2), 0.0032)
        for y, w in ((-0.105, 0.036), (-0.05, 0.037), (0.01, 0.041), (0.06, 0.045), (0.115, 0.041)):
            c.egg(f + V(s * 0.004 * (y > 0), y, 0.012), (w, 0.055, 0.0165), 0.012)
        c.egg(f + V(0, 0.0, -0.02), (0.2, 0.4, 0.022), 0.002, carve=True)
        parts.append(dyed(c.mesh("sole"), sole, 500))
        for k in range(4):
            q = f + V(s * 0.002, 0.018 + k * 0.021, 0.089 - k * 0.0075)
            parts.append(tube([q + V(-0.02, 0.004, -0.008), q, q + V(0.02, 0.004, -0.008)], [0.0028] * 3, sole, None, 6))
    return parts


# ---- Helmets ----

# Along the length: (y, top, bottom, half width), measured from the middle of the head.
FULL = [(-0.146, 0.050, -0.045, 0.045), (-0.130, 0.098, -0.095, 0.092), (-0.085, 0.137, -0.122, 0.122), (-0.02, 0.152, -0.128, 0.133), (0.045, 0.143, -0.137, 0.131), (0.095, 0.112, -0.143, 0.116), (0.130, 0.066, -0.137, 0.088), (0.150, 0.008, -0.112, 0.046)]
OPEN = [(-0.140, 0.050, -0.040, 0.045), (-0.124, 0.096, -0.082, 0.092), (-0.08, 0.133, -0.105, 0.120), (-0.02, 0.147, -0.108, 0.129), (0.045, 0.138, -0.098, 0.127), (0.090, 0.108, -0.06, 0.112), (0.120, 0.070, 0.0, 0.080), (0.134, 0.052, 0.022, 0.04)]


def helmet(p, kind="full", paint="gloss", stripe=None, visor="glass", skin="warm", female=False, hair=None, scarf=None):
    parts = []
    st = []
    for y, top, low, w in FULL if kind == "full" else OPEN:
        h = top - low
        st.append((y, [(0, top), (w * 0.52, top - h * 0.055), (w * 0.9, top - h * 0.25), (w, top - h * 0.5), (w * 0.95, low + h * 0.2), (w * 0.72, low), (0, low)]))
    shell = hull(st, paint, {5: 0.75}, levels=3)
    skin_ = Skin(shell)
    if kind == "full":
        eye = rounded([(-0.113, -0.036), (-0.06, -0.047), (0.06, -0.047), (0.113, -0.036), (0.125, 0.048), (0.075, 0.066), (-0.075, 0.066), (-0.125, 0.048)], 0.018, 4)
        line = rounded([(-0.117, -0.041), (-0.062, -0.052), (0.062, -0.052), (0.117, -0.041), (0.130, 0.051), (0.078, 0.071), (-0.078, 0.071), (-0.130, 0.051)], 0.02, 4)
        skin_.open("y", line, 0.012, 0.3, "seal")
        skin_.fill("y", eye, 0.016, 0.3, visor, -0.0015)
        if stripe:
            for a, b in ((0.018, 0.034), (0.042, 0.05)):
                skin_.fill("x", [(-0.16, a - 0.02), (0.012, a + 0.02), (0.012, b + 0.02), (-0.16, b - 0.02)], 0.03, 0.2, stripe, -0.0008, mirror=True)
            skin_.fill("x", [(0.02, -0.075), (0.14, -0.085), (0.14, -0.1), (0.02, -0.1)], 0.03, 0.2, stripe, -0.0008, mirror=True)
        for s in (-1, 1):
            skin_.open("y", rounded([(s * 0.012, -0.095), (s * 0.05, -0.092), (s * 0.047, -0.078), (s * 0.012, -0.08)][:: s], 0.004, 2), 0.06, 0.3, "seal")
    else:
        # Cut away in front of the ears; a peak and a clear visor pushed up.
        skin_.open("x", rounded([(0.028, -0.16), (0.03, -0.03), (0.06, 0.045), (0.2, 0.06), (0.2, -0.16)], 0.03, 4), -0.2, 0.2, "seal")
        if stripe:
            skin_.fill("x", [(-0.16, 0.02), (0.05, 0.075), (0.05, 0.095), (-0.16, 0.045)], 0.03, 0.2, stripe, -0.0008, mirror=True)
    parts += skin_.finish()
    if kind == "full":
        for s in (-1, 1):
            parts.append(spin([(0.017, 0), (0.017, 0.003), (0.012, 0.0055), (0.0005, 0.0055)], (s * 0.1285, 0.02, 0.012), (s, 0, 0), "trim", 18))
            parts.append(box((0.02, 0.05, 0.007), (s * 0.045, 0.05, 0.1335), "trim", 0.0033, (-0.24, 0, 0)))
        parts.append(tube([(0.0, -0.13, -0.09), (0.085, -0.075, -0.122), (0.095, 0.03, -0.133), (0.05, 0.12, -0.137), (0, 0.137, -0.133), (-0.05, 0.12, -0.137), (-0.095, 0.03, -0.133), (-0.085, -0.075, -0.122), (0.0, -0.13, -0.09)], [0.0065] * 9, "rubber", None, 8))
    else:
        parts += patch([[(0, 0.125, 0.062), (0.06, 0.112, 0.06), (0.108, 0.07, 0.052)], [(0, 0.165, 0.058), (0.055, 0.150, 0.055), (0.10, 0.095, 0.046)], [(0, 0.196, 0.044), (0.04, 0.185, 0.042), (0.075, 0.13, 0.038)]], stripe or paint, 0.003, sym=True)
        for s in (-1, 1):
            parts.append(spin([(0.012, 0), (0.012, 0.004), (0.0005, 0.005)], (s * 0.124, 0.03, 0.028), (s, 0, 0), "trim", 16))
            parts.append(tube([(s * 0.112, 0.012, -0.06), (s * 0.078, 0.035, -0.118), (0, 0.045, -0.142)], [0.006] * 3, "trim", [0.35] * 3, 8))
    whole = [join("helmet", parts)]
    whole[0].location = tuple(p.head)
    whole[0].rotation_euler = (p.look, 0, 0)
    if kind != "full":
        head, eyes, clay = make_head(skin, female, voxel=0.0017)
        o = students.merge("head", [head, *eyes])
        # Nothing under the helmet is seen.
        o = keep_face(o)
        o.location = tuple(p.head - V(0, 0.012, CHIN + 0.108))
        whole.append(dyed(o, "tone", 5200))
        if scarf:
            # Tucked under the chin and into the collar.
            at = p.head + V(0, -0.012, -0.1)
            whole.append(spin([(0.079, 0.035), (0.086, 0.0), (0.083, -0.03), (0.09, -0.06), (0.105, -0.095), (0.112, -0.125), (0.09, -0.13)], at, (0, -0.12, 1), scarf, 26))
        if hair:
            h = make_hair(clay, HAIR[hair[0]], hair[1])
            h.location = tuple(p.head - V(0, 0.012, CHIN + 0.108))
            bpy.context.view_layer.update()
            v = spots(h)
            import bmesh

            b = bmesh.new()
            b.from_mesh(h.data)
            bmesh.ops.delete(b, geom=[q for q in b.verts if q.co.z > CHIN + 0.06], context="VERTS")
            b.to_mesh(h.data)
            b.free()
            whole.append(dyed(h, "hair", 1800))
    else:
        whole.append(tube([tuple(p.neck - V(0, 0, 0.04)), tuple(p.head + V(0, -0.02, -0.08))], [0.056, 0.055], "skin", None, 16))
    return whole


def keep_face(o):
    import bmesh

    b = bmesh.new()
    b.from_mesh(o.data)
    gone = [v for v in b.verts if v.co.z > CHIN + 0.175 or (v.co.y < -0.045 and v.co.z > CHIN + 0.05) or v.co.z < CHIN - 0.10 or abs(v.co.x) > 0.1]
    bmesh.ops.delete(b, geom=gone, context="VERTS")
    for v in b.verts:
        low = CHIN - 0.02 - v.co.z
        if low > 0:
            k = min(1.0, 0.05 / max(math.hypot(v.co.x, v.co.y + 0.036), 1e-6))
            v.co.x, v.co.y = v.co.x * k, -0.036 + (v.co.y + 0.036) * k
    b.to_mesh(o.data)
    b.free()
    return o


def backpack(p, material="canvas"):
    back = p.chest + V(0, -0.20, -0.03)
    c = Clay(*bounds([back], 0.3), 0.0065)
    c.limb([back + V(0, 0, 0.13), back + V(0, -0.015, -0.12)], [0.095, 0.105], 0.03, flat=(1.4, 0.72, 1))
    c.limb([back + V(0, -0.075, 0.0), back + V(0, -0.082, -0.11)], [0.06, 0.068], 0.012, flat=(1.5, 0.6, 1))
    c.limb([back + V(-0.1, -0.078, 0.045), back + V(0.1, -0.078, 0.045)], [0.007, 0.007], 0.006)
    parts = [dyed(c.mesh("bag"), material, 1500)]
    for s in (-1, 1):
        top = p.chest + (p.neck - p.chest) * 0.75
        parts.append(patch_strap([back + V(s * 0.07, 0.09, 0.15), top + V(s * 0.095, -0.03, 0.062), top + V(s * 0.105, 0.075, 0.015), p.chest + V(s * 0.115, 0.145, -0.03), p.waist + V(s * 0.155, 0.09, 0.05), p.waist + V(s * 0.15, -0.06, 0.02)], 0.019, "trim"))
    parts.append(tube([tuple(back + V(-0.02, 0.0, 0.215)), tuple(back + V(0, -0.005, 0.245)), tuple(back + V(0.02, 0.0, 0.215))], [0.006] * 3, "trim", None, 8))
    return parts


def patch_strap(points, r, material):
    return tube([tuple(q) for q in points], [r] * len(points), material, [0.28] * len(points), 10)


def person(pose, top, legs, head, bag=None, shoe=("trim", "paint-white"), gloves=None, loose=0.016, wide=0.018, stripe=None, frames=22):
    p = Pose(**pose)
    flesh = body(p)
    collide(flesh, triangles=6000)
    shapes.scene.gravity = (0, 0, -9.81)
    hem = p.hip[2] + 0.045
    ankles = [l[3] for l in p.legs]
    low = drape(trousers(p, wide), lambda x, y, z: z > hem, frames=frames, grow=0.02, bend=0.35, mass=0.35)
    collide(low, 6)
    way = (p.waist - p.hip) / np.linalg.norm(p.waist - p.hip)
    up = (p.neck - p.chest) / np.linalg.norm(p.neck - p.chest)

    def held(x, y, z):
        q = np.stack([x, y, z], 1)
        t = (q - p.neck) @ up
        on = (t > -0.10) & (np.linalg.norm(q - p.neck - t[:, None] * up, axis=1) < 0.092)
        on |= ((q - p.hip) @ way < -0.012) & (np.abs(x) < 0.25)
        for s, shoulder, elbow, wrist, hand in p.arms:
            on |= np.linalg.norm(q - wrist, axis=1) < 0.042
        return on

    coat = drape(jacket(p, loose), held, frames=frames, grow=0.03, bend=0.5, mass=0.3)
    parts = [dyed(thick(low), legs, 3400), dyed(thick(coat), top, 4600)]
    for o in list(bpy.data.objects):
        if o.name.startswith("twin") or o is flesh:
            bpy.data.objects.remove(o)
    # Collar, zip, hem band and cuffs.
    n = p.neck
    parts.append(spin([(0.092, -0.075), (0.088, -0.05), (0.079, -0.015), (0.075, 0.012), (0.069, 0.012), (0.071, -0.04)], n, up, stripe or top, 26))
    for s, shoulder, elbow, wrist, hand in p.arms:
        d = (hand - wrist) / np.linalg.norm(hand - wrist)
        parts.append(spin([(0.034, -0.022), (0.038, -0.02), (0.037, 0.012), (0.031, 0.013)], wrist, d, stripe or top, 18))
    parts += hands(p, gloves) + shoes(p, *shoe) + helmet(p, **head)
    if bag:
        parts += backpack(p, bag)
    return parts, p


HAIRY = ("mullet", (0.020, 0.013, 0.010))
WHO = {
    "roadster": dict(top="trim", legs="canvas", loose=0.024, wide=0.04, shoe=("cream", "trim"), head=dict(kind="open", paint="gloss", stripe="gold", hair=("mullet", (0.034, 0.020, 0.013)))),
    # The seat of the bike each one sits on, and what they wear.
    "sport": dict(top="gloss", legs="trim", gloves="trim", loose=0.006, wide=0.002, stripe="accent", head=dict(kind="full", paint="paint-white", stripe="accent")),
    "cafe": dict(top="leather", legs="denim", gloves="leather", loose=0.012, wide=0.008, shoe=("leather", "rubber"), head=dict(kind="open", paint="cream-gloss", stripe="saddle", hair=HAIRY)),
    "bobber": dict(top="leather", legs="denim", loose=0.016, wide=0.02, shoe=("leather", "rubber"), head=dict(kind="open", paint="paint-black", hair=HAIRY)),
    "chopper": dict(top="denim", legs="trim", loose=0.018, wide=0.02, shoe=("leather", "rubber"), head=dict(kind="open", paint="gloss", stripe="gold", hair=HAIRY)),
    "naked": dict(top="trim", legs="denim", gloves="trim", loose=0.012, wide=0.012, bag="canvas", head=dict(kind="full", paint="paint-black", stripe="accent")),
    "trail": dict(top="canvas", legs="olive", gloves="trim", loose=0.014, wide=0.02, head=dict(kind="full", paint="paint-white", stripe="blue-paint")),
    "bebek": dict(top="saddle", legs="trousers", loose=0.018, wide=0.02, shoe=("leather", "rubber"), head=dict(kind="open", paint="paint-white", skin="tan")),
    "matic": dict(top="denim", legs="cream", loose=0.026, wide=0.04, bag="olive", head=dict(kind="open", paint="paint-black", hair=HAIRY)),
    "matic-ojol": dict(top="green", legs="trim", loose=0.02, wide=0.015, stripe="trim", head=dict(kind="full", paint="green-paint", stripe="paint-black")),
    "matic-pillion": dict(top="cream", legs="denim", loose=0.024, wide=0.03, head=dict(kind="open", paint="green-paint", skin="light", female=True, scarf="saddle")),
    "maxi": dict(top="trim", legs="trousers", loose=0.018, wide=0.018, stripe="canvas", head=dict(kind="full", paint="paint-black", stripe="blue-paint")),
    "retro": dict(top="olive", legs="cream", loose=0.026, wide=0.042, head=dict(kind="open", paint="cream-gloss", stripe="saddle", skin="light", hair=HAIRY)),
}


if __name__ == "__main__":
    import json

    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for name in args or WHO:
        bike, _, part = name.partition("-")
        with open(f"assets/build/vehicles/poses/{bike}.json") as f:
            pose = json.load(f)
        if part == "pillion":
            y, z = pose["pillion"]
            f = pose.get("pillion_feet", (0.18, y + 0.35, 0.34))
            pose = dict(seat=(y, z), hands=(0.15, y + 0.33, z + 0.17), feet=f, lean=0.03, wide=0.45)
        parts, _ = person(pose, **WHO[name])
        export([join(f"rider-{name}", parts)], f"assets/build/vehicles/rider-{name}.glb")
