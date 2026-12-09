# A pair of pink round-brilliant stud earrings in rose gold, on a white pedestal in a blush studio:
# the same set and camera choreography as a jewellery "render visualisation" reel, built from scratch.
import bpy, bmesh, math, sys, json, os
import numpy as np
from mathutils import Vector, Matrix, Euler
from scipy.spatial import ConvexHull

ARGS = dict(a.split("=", 1) for a in sys.argv[1:] if "=" in a)
RES = int(ARGS.get("res", 540))            # width in pixels; height = 16/9 of it
SAMPLES = int(ARGS.get("samples", 64))
FRAMES = ARGS.get("frames", "1")
OUT = ARGS.get("out", "out")
FPS = 24

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.render.fps = FPS
sc.render.resolution_x = RES
sc.render.resolution_y = round(RES * 16 / 9)
sc.render.resolution_percentage = 100
sc.cycles.samples = SAMPLES
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = 0.02
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 16
sc.cycles.diffuse_bounces = 3
sc.cycles.glossy_bounces = 8
sc.cycles.transmission_bounces = 16
sc.cycles.transparent_max_bounces = 8
sc.cycles.caustics_reflective = False
sc.cycles.caustics_refractive = False
sc.cycles.sample_clamp_indirect = 12
sc.render.threads_mode = "AUTO"
try:
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
except Exception as e:
    print("colour management:", e)
sc.view_settings.exposure = float(ARGS.get("exposure", 0.0))


def mat(name, color, rough=0.5, metal=0.0, trans=0.0, ior=1.5, abbe=None, spec=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Transmission Weight"].default_value = trans
    p.inputs["IOR"].default_value = ior
    p.inputs["Specular IOR Level"].default_value = spec
    p.inputs["Coat Weight"].default_value = coat
    if abbe:
        p.inputs["Transmission Dispersion Scale"].default_value = 1.0
        p.inputs["Transmission Dispersion Abbe Number"].default_value = abbe
    return m


GEM = mat("pink moissanite", (1.0, 0.58, 0.68), rough=0.0, trans=1.0, ior=2.65, abbe=18)
_nt = GEM.node_tree
_va = _nt.nodes.new("ShaderNodeVolumeAbsorption")
_va.inputs["Color"].default_value = (1.0, 0.55, 0.68, 1)
_va.inputs["Density"].default_value = float(ARGS.get("density", 85))
_nt.links.new(_va.outputs[0], _nt.nodes["Material Output"].inputs["Volume"])
ROSE = mat("rose gold", (0.97, 0.66, 0.55), rough=0.13, metal=1.0)
PINK = mat("studio", (0.80, 0.60, 0.58), rough=0.85)
PROP = mat("props", (0.88, 0.73, 0.71), rough=0.75)
WHITE = mat("pedestal", (0.93, 0.85, 0.83), rough=0.55)


def obj_from(name, verts, faces, material, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    for p in me.polygons:
        p.use_smooth = smooth
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


# ---------------- the stone: a round brilliant, diameter 1 (scaled later) ----------------
def brilliant():
    pts = []
    for k in range(8):                                   # table
        a = math.radians(45 * k)
        pts.append((0.29 * math.cos(a), 0.29 * math.sin(a), 0.162))
    for k in range(8):                                   # crown: bezel / star break
        a = math.radians(22.5 + 45 * k)
        pts.append((0.43 * math.cos(a), 0.43 * math.sin(a), 0.090))
    for k in range(16):                                  # crown: upper-girdle break
        a = math.radians(11.25 + 22.5 * k)
        pts.append((0.485 * math.cos(a), 0.485 * math.sin(a), 0.040))
    for k in range(32):                                  # girdle
        a = math.radians(11.25 * k)
        for z in (0.015, -0.015):
            pts.append((0.5 * math.cos(a), 0.5 * math.sin(a), z))
    for k in range(16):                                  # pavilion: lower-girdle break
        a = math.radians(11.25 + 22.5 * k)
        pts.append((0.43 * math.cos(a), 0.43 * math.sin(a), -0.085))
    for k in range(8):                                   # pavilion mains
        a = math.radians(45 * k)
        pts.append((0.22 * math.cos(a), 0.22 * math.sin(a), -0.262))
    pts.append((0, 0, -0.446))                           # culet
    P = np.array(pts)
    h = ConvexHull(P)
    faces = []
    c = P.mean(0)
    for s in h.simplices:
        a, b, d = P[s]
        n = np.cross(b - a, d - a)
        faces.append(list(s) if np.dot(n, a - c) > 0 else [s[0], s[2], s[1]])
    return P, faces


def tube(name, path, radius, material, res=12):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(path) - 1)
    for i, p in enumerate(path):
        sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new(name, cu)
    ob.data.materials.append(material)
    sc.collection.objects.link(ob)
    return ob


def catmull(points, n=10):
    P = [np.array(points[0])] + [np.array(p) for p in points] + [np.array(points[-1])]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2])
    return [tuple(map(float, q)) for q in out]


def sphere(name, loc, r, material, scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=r)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.scale = scale
    sc.collection.objects.link(ob)
    return ob


def torus(name, z, R, r, material):
    bm = bmesh.new()
    me = bpy.data.meshes.new(name)
    verts = []
    N, M = 64, 12
    for i in range(N):
        a = 2 * math.pi * i / N
        for j in range(M):
            b = 2 * math.pi * j / M
            verts.append(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), z + r * math.sin(b)))
    faces = []
    for i in range(N):
        for j in range(M):
            faces.append([i * M + j, ((i + 1) % N) * M + j, ((i + 1) % N) * M + (j + 1) % M, i * M + (j + 1) % M])
    ob = obj_from(name, verts, faces, material, smooth=True)
    return ob


def earring(tag):
    """One stud, diameter 1, table toward +Z, post toward -Z; returns its root empty."""
    root = bpy.data.objects.new("earring" + tag, None)
    sc.collection.objects.link(root)
    P, F = brilliant()
    g = obj_from("stone" + tag, P, F, GEM)
    g.parent = root
    for k in range(4):
        a = math.radians(45 + 90 * k)
        rz = [(0.17, -0.37), (0.30, -0.25), (0.42, -0.14), (0.51, -0.04), (0.535, 0.03), (0.515, 0.085), (0.47, 0.112)]
        path = catmull([(r * math.cos(a), r * math.sin(a), z) for r, z in rz], 8)
        t = tube(f"prong{tag}{k}", path, 0.036, ROSE)
        t.parent = root
        tip = sphere(f"tip{tag}{k}", (0.468 * math.cos(a), 0.468 * math.sin(a), 0.113), 0.038, ROSE, (1, 1, 0.62))
        tip.parent = root
    torus("ring_hi" + tag, -0.115, 0.452, 0.03, ROSE).parent = root
    torus("ring_lo" + tag, -0.300, 0.255, 0.028, ROSE).parent = root
    post = tube("post" + tag, [(0, 0, -0.36), (0, 0, -1.45)], 0.045, ROSE)
    post.parent = root
    sphere("post_end" + tag, (0, 0, -1.45), 0.045, ROSE).parent = root
    return root


# ---------------- studio ----------------
def cyclorama():
    prof = [(-1.2, 0.0)]
    y0, R = 0.26, 0.16
    for i in range(0, 13):
        a = math.radians(-90 + 90 * i / 12)
        prof.append((y0 + R * math.cos(a), R + R * math.sin(a)))
    prof.append((y0 + R, 1.2))
    verts, faces = [], []
    xs = [-1.5, 1.5]
    for x in xs:
        for y, z in prof:
            verts.append((x, y, z))
    n = len(prof)
    for i in range(n - 1):
        faces.append([i, i + 1, n + i + 1, n + i])
    return obj_from("cyclorama", verts, faces, PINK, smooth=True)


def box(name, loc, size, material, bevel=0.002):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=6, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    sc.collection.objects.link(ob)
    return ob


def cyl(name, loc, r, h, material, rot=(0, 0, 0), bevel=0.0015):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=96, radius1=r, radius2=r, depth=h)
    if bevel:
        edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-9 and len(e.link_faces) == 2
                 and any(len(f.verts) > 4 for f in e.link_faces)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=6, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = len(p.vertices) == 4
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    ob.rotation_euler = rot
    sc.collection.objects.link(ob)
    return ob


def arch(name, center, R, width, depth, yaw, material, a0=0, a1=180):
    """A thick standing arch: an annulus sector extruded along its local Y."""
    verts, faces = [], []
    N = 64
    ri, ro = R - width / 2, R + width / 2
    for i in range(N + 1):
        a = math.radians(a0 + (a1 - a0) * i / N)
        for r in (ri, ro):
            for y in (-depth / 2, depth / 2):
                verts.append((r * math.cos(a), y, r * math.sin(a)))
    # index: i*4 + (r*2 + y)
    def q(i, r, y): return i * 4 + r * 2 + y
    for i in range(N):
        faces.append([q(i, 0, 0), q(i + 1, 0, 0), q(i + 1, 0, 1), q(i, 0, 1)])   # inner
        faces.append([q(i, 1, 0), q(i, 1, 1), q(i + 1, 1, 1), q(i + 1, 1, 0)])   # outer
        faces.append([q(i, 0, 0), q(i, 1, 0), q(i + 1, 1, 0), q(i + 1, 0, 0)])   # front
        faces.append([q(i, 0, 1), q(i + 1, 0, 1), q(i + 1, 1, 1), q(i, 1, 1)])   # back
    faces.append([q(0, 0, 0), q(0, 0, 1), q(0, 1, 1), q(0, 1, 0)])
    faces.append([q(N, 0, 0), q(N, 1, 0), q(N, 1, 1), q(N, 0, 1)])
    ob = obj_from(name, verts, faces, material, smooth=False)
    bev = ob.modifiers.new("bevel", "BEVEL")
    bev.width = min(width, depth) * 0.18
    bev.segments = 5
    bev.limit_method = "ANGLE"
    ob.modifiers.new("ws", "WEIGHTED_NORMAL")
    ob.location = center
    ob.rotation_euler = (0, 0, math.radians(yaw))
    return ob


K = 0.62                                                  # the set, scaled to the studs
SET = bpy.data.objects.new("set", None)
sc.collection.objects.link(SET)
_before = set(bpy.data.objects)
cyclorama()
# the pedestal and its cap
TOP = 0.082
box("column", (0, 0, TOP / 2), (0.032, 0.032, TOP), WHITE, bevel=0.0025)
cyl("cap", (0, 0, TOP + 0.003), 0.0175, 0.006, WHITE)
SURF0 = TOP + 0.006
# sculptural props behind and around, like the reference set
arch("arch_back_left", (-0.065, 0.15, 0), 0.095, 0.036, 0.034, 8, PROP)
arch("arch_back_right", (0.115, 0.215, 0), 0.12, 0.04, 0.036, -28, PROP)
arch("arch_mid_right", (0.07, 0.07, 0.0), 0.055, 0.026, 0.028, 60, PROP, 0, 180)
box("slab_left", (-0.115, 0.03, 0.08), (0.026, 0.03, 0.16), PROP, bevel=0.006)
cyl("lying_cylinder", (-0.052, -0.055, 0.0165), 0.0165, 0.07, PROP, rot=(0, math.radians(90), math.radians(-18)))
cyl("short_column", (0.06, 0.0, 0.026), 0.019, 0.052, PROP)
for _o in set(bpy.data.objects) - _before:
    if _o.parent is None:
        _o.parent = SET
SET.scale = (K, K, K)
SURF = SURF0 * K

# ---------------- the pair, standing on the cap like the ring in the reference ----------------
D = 0.0092                                               # stone diameter, metres
turn = bpy.data.objects.new("turntable", None)
sc.collection.objects.link(turn)
turn.location = (0, 0, SURF)


def place(root, x, yaw):
    """Stand the stud on the cap: the stone faces the camera, leaning back on its post."""
    root.scale = (D, D, D)
    # find the tilt where the lowest point of the stone/setting and the post's end rest on the surface
    bpy.context.view_layer.update()
    best = None
    for tilt in np.linspace(5, 40, 141):
        th = math.radians(90 - tilt)
        Rm = Matrix.Rotation(th, 4, "X")
        lows = []
        for ch in root.children:
            if ch.type not in ("MESH", "CURVE"):
                continue
            me = ch.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
            pts = [Rm @ (ch.matrix_local @ v.co) for v in me.vertices]
            ch.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
            if ch.name.startswith("post"):
                lows.append(("post", min(p.z for p in pts)))
            else:
                lows.append(("front", min(p.z for p in pts)))
        fz = min(z for k, z in lows if k == "front")
        pz = min(z for k, z in lows if k == "post")
        if best is None or abs(fz - pz) < best[0]:
            best = (abs(fz - pz), tilt, min(fz, pz))
    _, tilt, low = best
    root.rotation_euler = Euler((math.radians(90 - tilt), 0, math.radians(yaw)), "XYZ")
    root.location = (x, 0.0015, -low * D)
    root.parent = turn
    return tilt


tL = place(earring("L"), -0.0068, 9)
tR = place(earring("R"), 0.0068, -9)
print("tilt", round(tL, 1), round(tR, 1))
CENTER = Vector((0, 0, SURF + D * 0.48))

# ---------------- light ----------------
w = bpy.data.worlds.new("world")
w.use_nodes = True
bg = w.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.86, 0.74, 0.74, 1)
bg.inputs["Strength"].default_value = 0.12 * float(ARGS.get("light", 1.0))
sc.world = w


def area(name, loc, size, power, target=(0, 0, 0.09), color=(1, 0.97, 0.94)):
    l = bpy.data.lights.new(name, "AREA")
    l.shape = "DISK"
    l.size = size
    l.energy = power
    l.color = color
    ob = bpy.data.objects.new(name, l)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(ob)
    return ob


LP = float(ARGS.get("light", 1.0))
area("key", (-0.35, -0.32, 0.55), 0.5, 7 * LP)
area("fill", (0.42, -0.25, 0.22), 0.35, 2.2 * LP)
area("rim", (0.05, 0.45, 0.4), 0.4, 3 * LP)


def glint(name, loc, size, strength):
    """Small bright panels seen only in the stones' reflections: the fire and the sparkle."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size / 2)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    e = nt.nodes.new("ShaderNodeEmission")
    e.inputs["Strength"].default_value = strength
    o = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(e.outputs[0], o.inputs[0])
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    d = CENTER - Vector(loc)
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    ob.visible_camera = False
    ob.visible_diffuse = False
    ob.visible_shadow = False
    sc.collection.objects.link(ob)
    return ob


for i, (x, y, z, s) in enumerate([(-0.09, -0.22, 0.26, 0.03), (0.11, -0.2, 0.2, 0.025), (0.0, -0.28, 0.32, 0.035),
                                  (0.06, -0.15, 0.06, 0.02), (-0.13, -0.12, 0.12, 0.02), (0.15, -0.05, 0.3, 0.03),
                                  (-0.03, -0.3, 0.1, 0.02), (0.2, -0.25, 0.12, 0.02)]):
    glint(f"glint{i}", (x, y, z), s, float(ARGS.get("glint", 40)))

# ---------------- cameras and the timeline ----------------
TOTAL = int(ARGS.get("total", 372))
sc.frame_start, sc.frame_end = 1, TOTAL


def camera(name):
    cd = bpy.data.cameras.new(name)
    cd.sensor_fit = "VERTICAL"
    cd.sensor_height = 36
    cd.clip_start = 0.002
    cd.dof.use_dof = True
    ob = bpy.data.objects.new(name, cd)
    sc.collection.objects.link(ob)
    return ob


def keycam(cam, f, pos, look, lens, fstop, focus=None):
    cam.location = pos
    d = Vector(look) - Vector(pos)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    cam.data.dof.aperture_fstop = fstop
    cam.data.dof.focus_distance = (Vector(focus or look) - Vector(pos)).length
    for path in ("location", "rotation_euler"):
        cam.keyframe_insert(path, frame=f)
    cam.data.keyframe_insert("lens", frame=f)
    cam.data.dof.keyframe_insert("aperture_fstop", frame=f)
    cam.data.dof.keyframe_insert("focus_distance", frame=f)


def orbit(yaw, elev, dist, look=None):
    look = look or CENTER
    a, e = math.radians(yaw), math.radians(elev)
    return (look.x + dist * math.sin(a), look.y - dist * math.cos(a) * math.cos(e), look.z + dist * math.sin(e))


C = CENTER
SH = [  # name, first frame, last frame
    ("wide_in", 1, 84), ("close_orbit", 85, 168), ("macro", 169, 252), ("pull_back", 253, 312), ("wide_out", 313, TOTAL)]
cams = {}
for name, f0, f1 in SH:
    cams[name] = cam = camera(name)
    m = sc.timeline_markers.new(name, frame=f0)
    m.camera = cam
    look_low = Vector((0, 0, SURF - 0.012))
    if name == "wide_in":
        keycam(cam, f0, orbit(-6, 5, 0.215, look_low), look_low, 50, 5.6, C)
        keycam(cam, f1, orbit(-2, 5, 0.18, look_low), look_low, 50, 5.6, C)
    elif name == "close_orbit":
        keycam(cam, f0, orbit(-24, 13, 0.13, C + Vector((0, 0, -0.0015))), C + Vector((0, 0, -0.0015)), 85, 8.0, C)
        keycam(cam, f1, orbit(8, 9, 0.115, C + Vector((0, 0, -0.0015))), C + Vector((0, 0, -0.0015)), 85, 8.0, C)
    elif name == "macro":
        S0 = C + Vector((-0.0068 - 0.0032, 0, 0.0004)); S1 = C + Vector((-0.0068 + 0.0034, 0, 0.0006))
        keycam(cam, f0, orbit(-26, 14, 0.031, S0), S0, 100, 28, S0)
        keycam(cam, f1, orbit(16, 8, 0.030, S1), S1, 100, 28, S1)
    elif name == "pull_back":
        keycam(cam, f0, orbit(14, 8, 0.075), C, 85, 8.0)
        keycam(cam, f1, orbit(4, 6, 0.18, look_low), look_low, 50, 5.6, C)
    else:
        keycam(cam, f0, orbit(4, 6, 0.18, look_low), look_low, 50, 5.6, C)
        keycam(cam, f1, orbit(10, 6, 0.19, look_low), look_low, 50, 5.6, C)
    for fc in list(cam.animation_data.action.fcurves) if cam.animation_data and cam.animation_data.action and hasattr(cam.animation_data.action, "fcurves") else []:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
sc.camera = cams["wide_in"]

# the turntable turns slowly the whole time, like the ring
turn.rotation_euler = (0, 0, math.radians(-22))
turn.keyframe_insert("rotation_euler", frame=1)
turn.rotation_euler = (0, 0, math.radians(22))
turn.keyframe_insert("rotation_euler", frame=TOTAL)

# ---------------- render ----------------
os.makedirs(OUT, exist_ok=True)
sc.render.image_settings.file_format = "JPEG"
sc.render.image_settings.quality = 95
frames = []
for part in FRAMES.split(","):
    if "-" in part:
        a, b = part.split("-")
        frames += list(range(int(a), int(b) + 1))
    else:
        frames.append(int(part))
import time
for f in frames:
    sc.frame_set(f)
    # the marker's camera for this frame
    cur = None
    for name, f0, f1 in SH:
        if f0 <= f <= f1:
            cur = cams[name]
    sc.camera = cur
    t = time.time()
    sc.render.filepath = os.path.join(OUT, f"f{f:04d}.jpg")
    bpy.ops.render.render(write_still=True)
    print(f"frame {f} {cur.name} {time.time() - t:.1f}s", flush=True)
