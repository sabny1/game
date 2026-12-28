# Props of "The Night Job": Pak Darmo's engine on its trolley, the box with the switch, the shutter of the
# warehouse and a torch. All made here from simple shapes. blender -b -P scripts/blender/night.py
import bpy, bmesh, math, os
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

def mat(name, rgb, metal, rough, glow=0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    if glow: b.inputs["Emission Color"].default_value = (*rgb, 1); b.inputs["Emission Strength"].default_value = glow
    return m
ALU = mat("alu", (.56, .56, .55), .92, .4); IRON = mat("iron", (.085, .08, .078), .75, .5); STEEL = mat("steel", (.72, .72, .73), 1, .2)
RED = mat("red", (.34, .022, .015), .25, .36); RUBBER = mat("rubber", (.012, .012, .013), 0, .62); BRASS = mat("brass", (.6, .4, .14), .95, .28)
RUST = mat("rust", (.2, .085, .04), .55, .62); ORANGE = mat("orange", (.72, .2, .02), .1, .45); GREY = mat("grey", (.3, .32, .32), .55, .42)
BLUE = mat("blue", (.012, .03, .42), .5, .38); BLACK = mat("black", (.004, .004, .005), 0, .9); YELLOW = mat("yellow", (.85, .55, .02), 0, .5); LAMP = mat("lamp", (1, .86, .6), 0, .3, 9)

class Part:
    """One object with several materials."""
    def __init__(self, name): self.name, self.bm, self.mats = name, bmesh.new(), []
    def _in(self, geom_faces, m):
        if m not in self.mats: self.mats.append(m)
        for f in geom_faces: f.material_index = self.mats.index(m); f.smooth = True
    def _add(self, src, m, T):
        me = bpy.data.meshes.new("t"); src.to_mesh(me); src.free(); me.transform(T)
        n = len(self.bm.faces); self.bm.from_mesh(me); bpy.data.meshes.remove(me)
        self.bm.faces.ensure_lookup_table(); self._in(self.bm.faces[n:], m)
    def box(self, m, c, s, bevel=.006, rot=(0, 0, 0), seg=2):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=s, verts=b.verts)
        if bevel: bmesh.ops.bevel(b, geom=b.edges[:], offset=min(bevel, min(s) * .45), segments=seg, profile=.5, affect="EDGES")
        self._add(b, m, Matrix.Translation(c) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X"))
    def cyl(self, m, a, b_, r, r2=None, n=20, bevel=.003):
        a, b_ = Vector(a), Vector(b_); d = b_ - a; b = bmesh.new()
        bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
        if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if len(e.link_faces) == 2 and any(len(f.verts) > 4 for f in e.link_faces)], offset=min(bevel, r * .3), segments=1, affect="EDGES")
        self._add(b, m, Matrix.Translation((a + b_) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4())
    def tube(self, m, pts, r, n=12, steps=6, r2=None):
        P = [Vector(p) for p in pts]; line = []
        for i in range(len(P) - 1):
            p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            for k in range(steps):
                t = k / steps; line.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
        line.append(P[-1]); b = bmesh.new(); rings = []; up = Vector((0, 0, 1))
        for i, p in enumerate(line):
            d = (line[min(i + 1, len(line) - 1)] - line[max(0, i - 1)]).normalized(); s = d.cross(up)
            if s.length < .1: s = d.cross(Vector((0, 1, 0)))
            s.normalize(); u = s.cross(d); rr = r + ((r2 or r) - r) * i / (len(line) - 1)
            rings.append([b.verts.new(p + (s * math.cos(a) + u * math.sin(a)) * rr) for a in [2 * math.pi * k / n for k in range(n)]])
        for A, B in zip(rings, rings[1:]):
            for k in range(n): b.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
        b.faces.new(rings[0][::-1]); b.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(b, faces=b.faces[:]); self._add(b, m, Matrix())
    def text(self, m, s, size, T, deep=.0015):
        c = bpy.data.curves.new("x", "FONT"); c.body = s; c.size = size; c.extrude = deep; c.align_x = "CENTER"; c.align_y = "CENTER"; c.resolution_u = 2
        o = bpy.data.objects.new("x", c); bpy.context.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(T); n = len(self.bm.faces); self.bm.from_mesh(me); self.bm.faces.ensure_lookup_table(); self._in(self.bm.faces[n:], m)
        for f in self.bm.faces[n:]: f.smooth = False
        bpy.data.objects.remove(o)
    def done(self, at=(0, 0, 0)):
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(m)
        o = bpy.data.objects.new(self.name, me); o.location = at; bpy.context.collection.objects.link(o)
        w = o.modifiers.new("n", "WEIGHTED_NORMAL"); w.keep_sharp = True; me.set_sharp_from_angle(angle=.7)
        return o

# ---- The engine. In Blender: x along the crankshaft, -y intake side, z up; its feet stand at z = .3 on the trolley ----
e = Part("engine"); Z = .3
e.box(IRON, (0, 0, Z + .2), (.5, .2, .24), .012)                       # block
for i in range(9): e.box(IRON, (-.2 + i * .05, 0, Z + .19), (.012, .222, .17), .004)
e.box(IRON, (0, 0, Z + .085), (.52, .25, .03), .006)                   # flange over the sump
e.box(ALU, (0, 0, Z + .035), (.46, .2, .09), .02)                      # sump
for i in range(8): e.box(ALU, (-.19 + i * .054, 0, Z + .03), (.008, .216, .07), .002)
e.box(ALU, (0, 0, Z + .365), (.51, .23, .1), .01)                      # head
e.box(STEEL, (0, 0, Z + .318), (.515, .234, .006), 0)                  # gasket
for s in (-1, 1):
    e.box(RED, (0, s * .068, Z + .445), (.5, .098, .072), .022, seg=4)  # cam covers
    for i in range(5): e.box(RED, (-.0 + (i - 2) * .078, s * .068, Z + .483), (.05, .006, .006), .002)
    for i in range(6):
        for q in (-1, 1): e.cyl(STEEL, (-.21 + i * .084, s * .068 + q * .052, Z + .412), (-.21 + i * .084, s * .068 + q * .052, Z + .424), .0075, n=6, bevel=0)
e.cyl(BRASS, (.16, -.068, Z + .48), (.16, -.068, Z + .505), .026, n=24); e.cyl(BRASS, (.16, -.068, Z + .505), (.16, -.068, Z + .512), .014, n=6)
for i in range(4):                                                      # plugs, leads, runners, headers
    x = -.18 + i * .12
    e.cyl(RUBBER, (x, 0, Z + .41), (x, 0, Z + .47), .012); e.tube(RUBBER, [(x, 0, Z + .465), (x + .01, .004, Z + .51), (.1 + i * .02, .02 + .012 * i, Z + .53 - .008 * i), (.27, .05 + .01 * i, Z + .47 - .01 * i), (.3, .07, Z + .4)], .0055, n=8)
    e.tube(ALU, [(x, -.11, Z + .37), (x, -.17, Z + .385), (x, -.23, Z + .43), (x, -.25, Z + .47)], .025, n=16)
    e.cyl(STEEL, (x, -.25, Z + .465), (x, -.257, Z + .525), .026, .041, n=24, bevel=0); e.cyl(ALU, (x, -.108, Z + .37), (x, -.122, Z + .372), .036, n=20)
    e.tube(RUST, [(x, .11, Z + .36), (x + .005, .17, Z + .355), (x * .75 - .02, .215, Z + .28), (x * .35 - .07, .22, Z + .18), (-.1, .2, Z + .08)], .021, n=14); e.box(RUST, (x, .118, Z + .36), (.07, .012, .06), .004)
e.tube(RUST, [(-.1, .2, Z + .1), (-.12, .2, Z + .03), (-.2, .2, Z - .0), (-.3, .19, Z - .01)], .034, n=16)
e.box(ALU, (.275, 0, Z + .23), (.04, .24, .4), .014)                   # timing cover, pulleys, belt
for (y, z, r) in ((0, .1, .07), (-.11, .27, .042), (.1, .3, .052)):
    e.cyl(IRON, (.295, y, Z + z), (.33, y, Z + z), r, n=32); e.cyl(STEEL, (.33, y, Z + z), (.336, y, Z + z), r * .5, n=24); e.cyl(STEEL, (.336, y, Z + z), (.348, y, Z + z), .012, n=6, bevel=0)
belt = [(0, .1, .074), (-.11, .27, .046), (.1, .3, .056)]
pts = []
for (y, z, r), arc in zip(belt, ((-155, -5), (-215, -285 + 0), (100, -20))):
    for k in range(7): a = math.radians(arc[0] + (arc[1] - arc[0]) * k / 6); pts.append((.313, y + math.cos(a) * r, Z + z + math.sin(a) * r))
# Round the outside, anticlockwise, whatever order the arcs came in.
cy, cz = sum(p[1] for p in pts) / len(pts), sum(p[2] for p in pts) / len(pts); pts.sort(key=lambda p: math.atan2(p[2] - cz, p[1] - cy)); pts.append(pts[0])
e.tube(RUBBER, pts, .008, n=6, steps=2)
e.cyl(STEEL, (-.25, 0, Z + .13), (-.285, 0, Z + .13), .135, n=48); e.cyl(IRON, (-.285, 0, Z + .13), (-.3, 0, Z + .13), .08, n=32)   # flywheel
for i in range(8): a = i * math.pi / 4; e.cyl(STEEL, (-.3, math.cos(a) * .06, Z + .13 + math.sin(a) * .06), (-.308, math.cos(a) * .06, Z + .13 + math.sin(a) * .06), .008, n=6, bevel=0)
e.cyl(ORANGE, (.08, -.1, Z + .14), (.08, -.2, Z + .12), .038, n=28); e.cyl(IRON, (.08, -.2, Z + .12), (.08, -.206, Z + .119), .03, n=12)  # oil filter
e.cyl(IRON, (-.2, -.15, Z + .13), (-.05, -.15, Z + .13), .036, n=24); e.cyl(STEEL, (-.2, -.15, Z + .185), (-.1, -.15, Z + .185), .018, n=16)  # starter
e.cyl(RUBBER, (.29, .075, Z + .39), (.335, .075, Z + .42), .034, .03, n=20)                                                          # distributor
e.tube(RUBBER, [(.25, -.1, Z + .4), (.31, -.16, Z + .4), (.3, -.2, Z + .3), (.24, -.17, Z + .16)], .018, n=12)
for x in (-.15, .15): e.tube(STEEL, [(x, 0, Z + .47), (x, 0, Z + .505), (x + .022, 0, Z + .53), (x + .02, 0, Z + .56), (x - .012, 0, Z + .565), (x - .02, 0, Z + .54)], .006, n=8)
# The number that decides the story, on a plate on the intake side of the block.
e.box(BRASS, (-.13, -.1165, Z + .265), (.125, .005, .042), .002); e.text(BLACK, "PD 0417", .029, Matrix.Translation((-.13, -.1192, Z + .265)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
# Trolley
for s in (-1, 1):
    e.box(YELLOW, (0, s * .19, .2), (.8, .04, .04), .006); e.box(YELLOW, (s * .36, 0, .2), (.04, .42, .04), .006); e.box(IRON, (s * .19, 0, .245), (.05, .3, .05), .006)
    for q in (-1, 1):
        e.cyl(RUBBER, (s * .35, q * .19 - .022, .075), (s * .35, q * .19 + .022, .075), .075, n=28, bevel=.01); e.cyl(STEEL, (s * .35, q * .19 - .026, .075), (s * .35, q * .19 + .026, .075), .035, n=20)
        for w in (-1, 1): e.box(STEEL, (s * .35, q * .19 + w * .032, .115), (.035, .005, .13), .001)
e.tube(YELLOW, [(-.38, -.17, .2), (-.5, -.17, .4), (-.62, -.17, .86), (-.64, -.1, .92), (-.64, .1, .92), (-.62, .17, .86), (-.5, .17, .4), (-.38, .17, .2)], .016, n=12)
e.done()

# ---- The box with the switch: front looks to -y, its middle at the origin ----
b = Part("panel")
b.box(GREY, (0, .09, 0), (.62, .18, .92), .012); b.box(BLACK, (0, -.001, 0), (.54, .006, .84), 0)
b.box(GREY, (-.56, -.16, 0), (.6, .02, .9), .008, rot=(0, 0, 1.05 - math.pi / 2 + .5))
for i in range(4): b.box(IRON, (-.15 + i * .1, -.02, .22), (.07, .05, .16), .006); b.box(ORANGE, (-.15 + i * .1, -.05, .24), (.02, .02, .05), .003)
for i in range(3): b.tube(RUBBER, [(-.18 + i * .16, .0, -.43), (-.18 + i * .16, -.03, -.3), (-.12 + i * .12, -.03, -.2)], .014, n=10); b.box(BRASS, (-.12 + i * .12, -.012, -.12), (.03, .015, .12), .003)
b.box(STEEL, (.0, -.015, .02), (.32, .02, .05), .004)
for x in (-.2, .2): b.cyl(GREY, (x, .09, .46), (x, .09, 2.2), .024, n=16); b.cyl(GREY, (x, .09, -.46), (x, .09, -1.35), .03, n=16)
v = [(-.76, -.31, .1), (-.55, -.31, .1), (-.655, -.31, .28)]
b.done()
l = Part("lever")                                                       # turns round x, at its own origin
l.box(IRON, (-.13, 0, .1), (.022, .022, .22), .005); l.box(IRON, (.13, 0, .1), (.022, .022, .22), .005); l.cyl(ORANGE, (-.17, 0, .215), (.17, 0, .215), .021, n=20); l.cyl(STEEL, (-.15, 0, 0), (.15, 0, 0), .014, n=16)
l.done()

# ---- A shutter of slats, 2.94 wide and 2.6 high, hanging down from the origin, and its rail ----
s = Part("shutter"); n = 26
for i in range(n): z = -2.6 + (i + .5) * 2.6 / n; s.cyl(BLUE, (-1.47, .012, z), (1.47, .012, z), .056, n=10, bevel=0)
s.box(STEEL, (0, -.01, -2.6), (2.96, .06, .07), .008); s.box(BLACK, (0, -.045, -2.45), (.12, .02, .03), .005)
o = s.done(); o.scale = (1, .55, 1)
# ---- A torch, along -y ----
t = Part("torch"); t.cyl(IRON, (0, .1, 0), (0, -.04, 0), .017, n=20); t.cyl(IRON, (0, -.04, 0), (0, -.075, 0), .018, .03, n=24); t.cyl(LAMP, (0, -.073, 0), (0, -.077, 0), .026, n=24, bevel=0); t.done()

for ob in bpy.data.objects: ob.select_set(True)
out = os.path.join(ROOT, "public", "models", "night.glb")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_yup=True, export_texcoords=False, export_materials="EXPORT")
print("SIZE", os.path.getsize(out) // 1024, "KB", sum(len(ob.data.polygons) for ob in bpy.data.objects if ob.type == "MESH"))

if os.environ.get("LOOK"):
    sc = bpy.context.scene
    for ob in bpy.data.objects: ob.hide_render = ob.name != "engine"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.05, .06, .1, 1)
    for loc, e_, c, sz in (((1.2, -1.6, 1.8), 60, (1, .8, .6), .6), ((-1.6, -.6, 1.2), 30, (.4, .6, 1), .8), ((.3, 1.8, 1.4), 40, (1, .5, .4), .5)):
        L = bpy.data.lights.new("l", "AREA"); L.energy = e_; L.color = c; L.size = sz; ob = bpy.data.objects.new("l", L); ob.location = loc; ob.rotation_euler = (Vector((0, 0, .5)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(ob)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 45
    sc.render.engine = "BLENDER_EEVEE"; sc.render.resolution_x, sc.render.resolution_y = 800, 600
    for i, loc in enumerate(((.95, -1.35, 1.05), (-.95, 1.3, 1.0))):
        cam.location = loc; cam.rotation_euler = (Vector((0, 0, .5)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.render.filepath = f"{os.environ['LOOK']}/engine{i}.png"; bpy.ops.render.render(write_still=True)
