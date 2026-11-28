# Renders the example pictures of material forms, categories and industries in Blender (decision of 2026-11-28:
# own renders instead of stock photos, so no licence conditions apply). One hall scene (concrete floor, room light, photo look), one function per motif.
#   /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 --python scripts/images/render.py -- public/images/renders [motif ...]
# Writes <out_dir>/<file>.jpg (800 × 600, the keys of src/components/ui/material-photo.tsx); all motifs ≈ 12 min on an M4 Pro (256 samples; KW_SAMPLES=40 for quick tests).
import bpy, bmesh, math, random, sys, os
from mathutils import Euler, Matrix, Vector

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = os.path.abspath(ARGS[0] if ARGS else "renders")
HDRI = os.path.join(os.path.dirname(bpy.app.binary_path), "..", "Resources", f"{bpy.app.version[0]}.{bpy.app.version[1]}", "datafiles", "studiolights", "world")

# ---------- scene, light, camera ----------
def reset(seed):
    random.seed(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind; prefs.get_devices()
            for d in prefs.devices: d.use = True
            s.cycles.device = "GPU"; break
        except TypeError:
            continue
    s.cycles.samples = 128; s.cycles.use_denoising = True; s.cycles.max_bounces = 8; s.cycles.transmission_bounces = 10
    s.render.resolution_x, s.render.resolution_y = 800, 600
    s.view_settings.view_transform = "AgX"
    try: s.view_settings.look = "AgX - Medium High Contrast"
    except TypeError: pass
    s.view_settings.exposure = -0.2
    s.cycles.samples = int(os.environ.get("KW_SAMPLES", 256)); s.cycles.denoising_prefilter = "ACCURATE"
    s.render.film_transparent = False; s.render.filter_size = 1.2   # a touch of lens softness, no razor CG edges
    w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True
    nt = w.node_tree; env = nt.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.path.join(HDRI, "interior.exr"))   # real room light instead of a studio sphere
    bg = nt.nodes["Background"]; bg.inputs["Strength"].default_value = 0.25
    nt.links.new(env.outputs["Color"], bg.inputs["Color"])
    return s

FS = 2.0  # scene units per metre of the current motif (set by studio); scales floor texture and dirt

def mat(name, color, rough=0.45, metal=0.0, trans=0.0, ior=1.45, sss=0.0, coat=0.0, noise=0.0, bump=0.0, scale=40, wear=1.0):
    """Principled material with the imperfections of real things: every object a slightly different shade, uneven
    roughness, micro bumps and dirt in crevices (wear=0 switches them off, e.g. for printed labels)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; L = nt.links.new
    color = tuple(c * 0.92 + sum(color) / 3 * 0.08 for c in color)   # real dyes are less saturated than render primaries
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal; b.inputs["Transmission Weight"].default_value = trans; b.inputs["IOR"].default_value = ior
    b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Coat Weight"].default_value = coat * 0.8
    col_out = None
    tex = nt.nodes.new("ShaderNodeTexNoise"); tex.inputs["Scale"].default_value = scale; tex.inputs["Detail"].default_value = 8
    if noise:
        mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
        mix.inputs["A"].default_value = (*color, 1); mix.inputs["B"].default_value = (*[c * 0.55 for c in color], 1)
        L(tex.outputs["Fac"], mix.inputs["Factor"]); col_out = mix.outputs["Result"]
    if wear:
        info = nt.nodes.new("ShaderNodeObjectInfo")
        hsv = nt.nodes.new("ShaderNodeHueSaturation")
        if col_out: L(col_out, hsv.inputs["Color"])
        else: hsv.inputs["Color"].default_value = (*color, 1)
        hue = nt.nodes.new("ShaderNodeMapRange"); L(info.outputs["Random"], hue.inputs["Value"])
        hue.inputs["To Min"].default_value = 0.49; hue.inputs["To Max"].default_value = 0.51; L(hue.outputs["Result"], hsv.inputs["Hue"])
        val = nt.nodes.new("ShaderNodeMapRange"); L(info.outputs["Random"], val.inputs["Value"])
        val.inputs["To Min"].default_value = 0.86; val.inputs["To Max"].default_value = 1.1; L(val.outputs["Result"], hsv.inputs["Value"])
        # dirt: darker in crevices and contact points (ambient occlusion within ~2 cm)
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion"); ao.inputs["Distance"].default_value = 0.02 * FS; ao.samples = 8
        dirt = nt.nodes.new("ShaderNodeMix"); dirt.data_type = "RGBA"; dirt.blend_type = "MULTIPLY"
        L(hsv.outputs["Color"], dirt.inputs["A"]); dirt.inputs["B"].default_value = (0.42, 0.39, 0.35, 1)
        inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0; L(ao.outputs["AO"], inv.inputs[1])
        amt = nt.nodes.new("ShaderNodeMath"); amt.operation = "MULTIPLY"; amt.inputs[1].default_value = 0.6 * (1 - trans * 0.8); L(inv.outputs[0], amt.inputs[0])
        L(amt.outputs[0], dirt.inputs["Factor"]); col_out = dirt.outputs["Result"]
        # uneven roughness (fingerprints, scuffs) and fine surface grain
        rn = nt.nodes.new("ShaderNodeTexNoise"); rn.inputs["Scale"].default_value = 3.0 / max(FS, 0.1) * 40; rn.inputs["Detail"].default_value = 6
        rr = nt.nodes.new("ShaderNodeMapRange"); L(rn.outputs["Fac"], rr.inputs["Value"])
        rr.inputs["From Min"].default_value = 0.3; rr.inputs["From Max"].default_value = 0.7
        rr.inputs["To Min"].default_value = max(0.0, rough * 0.7); rr.inputs["To Max"].default_value = min(1.0, rough * 1.35 + 0.05)
        L(rr.outputs["Result"], b.inputs["Roughness"])
    if col_out: L(col_out, b.inputs["Base Color"])
    if bump or wear:
        bn = nt.nodes.new("ShaderNodeBump"); bn.inputs["Strength"].default_value = bump if bump else 0.04 * wear
        if not bump: bn.inputs["Distance"].default_value = 0.02
        L(tex.outputs["Fac"], bn.inputs["Height"]); L(bn.outputs["Normal"], b.inputs["Normal"])
    return m

def concrete_floor(tint, fs):
    """Industrial concrete floor: blotchy cement, fine aggregate, darker stains, saw-cut joints every 3 m (texture in metres)."""
    m = bpy.data.materials.new("floor"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; L = nt.links.new
    tc = nt.nodes.new("ShaderNodeTexCoord"); mp = nt.nodes.new("ShaderNodeMapping"); L(tc.outputs["Object"], mp.inputs["Vector"])
    mp.inputs["Scale"].default_value = (1 / fs, 1 / fs, 1 / fs); mp.inputs["Location"].default_value = (1.45, 1.2, 0)  # joints off the subject
    v = mp.outputs["Vector"]
    def noise(scale, detail=6, rough=0.55):
        n = nt.nodes.new("ShaderNodeTexNoise"); L(v, n.inputs["Vector"]); n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail; n.inputs["Roughness"].default_value = rough; return n.outputs["Fac"]
    def ramp(fac, a, bcol, lo, hi):
        r = nt.nodes.new("ShaderNodeMapRange"); L(fac, r.inputs["Value"]); r.inputs["From Min"].default_value = lo; r.inputs["From Max"].default_value = hi
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; L(r.outputs["Result"], mx.inputs["Factor"])
        if isinstance(a, tuple): mx.inputs["A"].default_value = (*a, 1)
        else: L(a, mx.inputs["A"])
        mx.inputs["B"].default_value = (*bcol, 1); return mx.outputs["Result"], r.outputs["Result"]
    base = tuple(c * 0.42 for c in tint)
    c1, _ = ramp(noise(0.8), base, tuple(c * 0.68 for c in base), 0.32, 0.68)                 # large blotches
    c2, _ = ramp(noise(9, 4), c1, tuple(c * 1.2 for c in base), 0.45, 0.78)                   # trowel clouds
    vor = nt.nodes.new("ShaderNodeTexVoronoi"); L(v, vor.inputs["Vector"]); vor.inputs["Scale"].default_value = 260     # aggregate ~4 mm
    c3, _ = ramp(vor.outputs["Distance"], c2, tuple(c * 0.85 for c in base), 0.0, 0.35)
    stain, stain_f = ramp(noise(1.6, 8, 0.6), c3, tuple(c * 0.5 for c in base), 0.56, 0.7)       # oil / water stains
    brick = nt.nodes.new("ShaderNodeTexBrick"); L(v, brick.inputs["Vector"]); brick.offset = 0; brick.squash = 1
    brick.inputs["Scale"].default_value = 1; brick.inputs["Brick Width"].default_value = 3; brick.inputs["Row Height"].default_value = 3
    brick.inputs["Mortar Size"].default_value = 0.004; brick.inputs["Mortar Smooth"].default_value = 0.4
    brick.inputs["Color1"].default_value = (1, 1, 1, 1); brick.inputs["Color2"].default_value = (1, 1, 1, 1); brick.inputs["Mortar"].default_value = (0.35, 0.35, 0.35, 1)
    joint = nt.nodes.new("ShaderNodeMix"); joint.data_type = "RGBA"; joint.blend_type = "MULTIPLY"; joint.inputs["Factor"].default_value = 1
    L(stain, joint.inputs["A"]); L(brick.outputs["Color"], joint.inputs["B"]); L(joint.outputs["Result"], b.inputs["Base Color"])
    rr = nt.nodes.new("ShaderNodeMapRange"); L(stain_f, rr.inputs["Value"]); rr.inputs["To Min"].default_value = 0.82; rr.inputs["To Max"].default_value = 0.5
    L(rr.outputs["Result"], b.inputs["Roughness"])
    hb = nt.nodes.new("ShaderNodeMath"); hb.operation = "ADD"; L(noise(420, 4), hb.inputs[0]); L(vor.outputs["Distance"], hb.inputs[1])
    bn = nt.nodes.new("ShaderNodeBump"); bn.inputs["Strength"].default_value = 0.25; bn.inputs["Distance"].default_value = 0.002 * fs
    L(hb.outputs[0], bn.inputs["Height"]); L(bn.outputs["Normal"], b.inputs["Normal"])
    return m

def wave_mat(name, color, rough=0.75, scale=3, distortion=8, dark=0.7, kind="BANDS", bump=0.3):
    """Wood grain, corrugated board, fabric weave: wave texture drives colour and bump."""
    m = mat(name, color, rough=rough); nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = kind; wv.inputs["Scale"].default_value = scale
    wv.inputs["Distortion"].default_value = distortion; wv.inputs["Detail"].default_value = 4
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*color, 1); mix.inputs["B"].default_value = (*[c * dark for c in color], 1)
    nt.links.new(wv.outputs["Fac"], mix.inputs["Factor"]); nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    bn = nt.nodes.new("ShaderNodeBump"); bn.inputs["Strength"].default_value = bump
    nt.links.new(wv.outputs["Fac"], bn.inputs["Height"]); nt.links.new(bn.outputs["Normal"], b.inputs["Normal"])
    return m

def studio(target=(0, 0, 0.5), dist=9.0, elev=32, azim=-28, lens=70, fstop=3.2, floor=(0.62, 0.6, 0.56), key=1400, world=None, fs=2.0):
    """fs = scene units per metre (pellets ≈ 35, a bale ≈ 2): scales the concrete floor and the dirt."""
    global FS; FS = fs
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, 0))
    bpy.context.object.data.materials.append(concrete_floor(floor, fs))
    fstop = max(fstop * 1.6, 4.0)   # deep focus: shallow focus on whole scenes reads as a miniature
    if world is not None: bpy.context.scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = world * 3
    t = Vector(target); e, a = math.radians(elev), math.radians(azim)
    loc = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.scene.collection.objects.link(cam)
    cam.location = loc; cam.rotation_euler = (t - loc).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens; cam.data.dof.use_dof = fstop > 0; cam.data.dof.focus_distance = (t - loc).length; cam.data.dof.aperture_fstop = max(fstop, 0.1)
    bpy.context.scene.camera = cam
    for name, pos, power, size in (("key", (-7, -4, 9), key * 1.3, 3.5), ("fill", (8, -5, 4), key * 0.06, 9), ("rim", (3, 9, 6), key * 0.25, 6)):
        l = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA")); bpy.context.scene.collection.objects.link(l)
        l.data.energy = power; l.data.size = size; l.location = Vector(pos) + Vector((target[0], target[1], 0))
        l.rotation_euler = (Vector(target) - l.location).to_track_quat("-Z", "Y").to_euler()

def link(obj): bpy.context.scene.collection.objects.link(obj); return obj

def mesh_obj(name, bm, material=None, smooth=False, bevel=0.0, segs=2):
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=segs, affect="EDGES", profile=0.5, clamp_overlap=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    if material: o.data.materials.append(material)
    return o

def cylinder(name, r, h, seg=16, bevel=0.0, material=None, smooth=True, r2=None):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    return mesh_obj(name, bm, material, smooth, bevel)

def box(name, sx, sy, sz, bevel=0.0, material=None, segs=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    return mesh_obj(name, bm, material, False, bevel, segs)

def tray(name, sx, sy, sz, wall, material=None, bevel=0.01):
    """Open box (crate, tray, housing): five walls of thickness wall."""
    bm = bmesh.new()
    for (cx, cy, cz, dx, dy, dz) in ((0, 0, wall / 2, sx, sy, wall), (0, sy / 2 - wall / 2, sz / 2, sx, wall, sz), (0, -sy / 2 + wall / 2, sz / 2, sx, wall, sz),
                                     (sx / 2 - wall / 2, 0, sz / 2, wall, sy, sz), (-sx / 2 + wall / 2, 0, sz / 2, wall, sy, sz)):
        r = bmesh.ops.create_cube(bm, size=1); vs = r["verts"]
        bmesh.ops.scale(bm, vec=(dx, dy, dz), verts=vs); bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=vs)
    return mesh_obj(name, bm, material, False, bevel)

def shard(name, r, thick, material=None, sides=None, bend=0.0, bevel=0.3):
    sides = sides or random.randint(4, 7); bm = bmesh.new()
    pts = sorted(random.uniform(0, 2 * math.pi) for _ in range(sides))
    vs = [bm.verts.new((math.cos(t) * r * random.uniform(0.55, 1.1), math.sin(t) * r * random.uniform(0.55, 1.1), 0)) for t in pts]
    f = bm.faces.new(vs); ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    if bend:
        for v in bm.verts: v.co.z += bend * (v.co.x ** 2) / max(r, 1e-3)
    return mesh_obj(name, bm, material, False, thick * bevel)

def rock(name, r, material=None, flat=1.0):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    for v in bm.verts: v.co *= random.uniform(0.75, 1.15); v.co.z *= flat
    bmesh.ops.scale(bm, vec=(random.uniform(0.8, 1.3), random.uniform(0.8, 1.2), random.uniform(0.6, 1.0)), verts=bm.verts)
    return mesh_obj(name, bm, material, True)

def heap(make, n, radius, height, sigma=None, jitter=0.3, tilt=None, center=(0, 0), base=0.0):
    """Scatter n objects on a mound, denser and higher in the middle; tilt (deg) keeps flat parts lying flat."""
    sigma = sigma or radius * 0.45
    for i in range(n):
        while True:
            x, y = random.gauss(0, sigma), random.gauss(0, sigma)
            if x * x + y * y < radius * radius: break
        top = height * math.exp(-(x * x + y * y) / (2 * sigma * sigma))
        z = max(0.0, top - random.random() ** 2 * top * jitter)
        o = link(make(i)); o.location = (x + center[0], y + center[1], z + base)
        o.scale = tuple(c * random.uniform(0.82, 1.18) for c in o.scale)   # no two pieces alike
        if tilt is None:
            o.rotation_euler = Euler([random.uniform(0, 2 * math.pi) for _ in range(3)])
        else:
            # lie roughly along the mound surface: slope plus random tilt
            slope = math.atan2(height * (x * x + y * y) ** 0.5 / sigma ** 2 * math.exp(-(x * x + y * y) / (2 * sigma * sigma)), 1)
            o.rotation_euler = Euler((random.uniform(-1, 1) * math.radians(tilt) + slope * 0.6, random.uniform(-1, 1) * math.radians(tilt), random.uniform(0, 2 * math.pi)))
            o.rotation_euler.rotate_axis("Z", 0)

def place(o, loc, rot=(0, 0, 0)):
    link(o); o.location = loc; o.rotation_euler = rot; return o

def group(parts, loc, rz=0.0):
    """Move a list of objects (built around the origin) to loc and turn them by rz."""
    for p in parts:
        p.location.rotate(Euler((0, 0, rz))); p.rotation_euler.z += rz; p.location += Vector(loc)

def pick(seq): return random.choice(seq)

def jit(o, amt):
    """Nudge every vertex a little: no two moulded or cut pieces are geometrically perfect."""
    for v in o.data.vertices: v.co += Vector([random.uniform(-amt, amt) for _ in range(3)])
    return o

# ---------- motifs: plastics ----------
def bead(name, r, flat, material=None):
    """Lens-shaped pellet (underwater pelletising): flattened sphere."""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r)
    bmesh.ops.scale(bm, vec=(1, 1, flat), verts=bm.verts)
    return mesh_obj(name, bm, material, True)

def granulate():
    """Three heaps of plastic granulate, each with its own pellet shape, size and colour:
    blue cylinders (strand pelletising), milky lens beads (underwater), dark green cubes (dicer)."""
    reset(1); studio(target=(-0.2, -0.15, 0.4), dist=11.5, elev=36, lens=58, fstop=4.0, fs=35)
    blue = [mat("p1", (0.012, 0.13, 0.42), rough=0.28, sss=0.25, coat=0.4), mat("p2", (0.016, 0.16, 0.48), rough=0.32, sss=0.25, coat=0.4)]
    milky = [mat("n1", (0.86, 0.86, 0.82), rough=0.22, trans=0.35, sss=0.5, coat=0.3), mat("n2", (0.8, 0.81, 0.78), rough=0.26, trans=0.3, sss=0.5, coat=0.3)]
    green = [mat("g1", (0.03, 0.16, 0.08), rough=0.35, coat=0.3), mat("g2", (0.04, 0.2, 0.1), rough=0.4, coat=0.3)]
    cyl = [jit(cylinder(f"pel{k}", 0.07, random.uniform(0.09, 0.13), seg=18, bevel=0.012, material=blue[k % 2]), 0.006) for k in range(8)]
    lens = [jit(bead(f"bead{k}", 0.055, random.uniform(0.55, 0.7), milky[k % 2]), 0.005) for k in range(8)]
    cube = [jit(box(f"cube{k}", 0.13, random.uniform(0.11, 0.14), 0.1, bevel=0.018, material=green[k % 2]), 0.008) for k in range(8)]
    heap(lambda i: pick(cyl).copy(), 3200, 1.8, 1.2, jitter=0.15, center=(-1.5, 1.2))   # large, back left
    heap(lambda i: pick(cube).copy(), 1300, 1.4, 0.85, jitter=0.15, center=(1.9, 1.0))    # medium, right
    heap(lambda i: pick(lens).copy(), 1700, 1.15, 0.6, jitter=0.15, center=(0.1, -1.4))  # small, front

def regrind():
    reset(2); studio(target=(0, 0.3, 0.45), dist=8.0, elev=36, lens=85, fstop=2.4, fs=20)
    cols = [(0.82, 0.82, 0.8), (0.75, 0.78, 0.8), (0.1, 0.28, 0.55), (0.25, 0.5, 0.72), (0.55, 0.6, 0.62), (0.12, 0.35, 0.22)]
    mats = [mat(f"f{i}", c, rough=0.5, sss=0.3, noise=0.1) for i, c in enumerate(cols)]
    weights = [0, 0, 0, 1, 1, 2, 3, 4, 5]
    heap(lambda i: shard(f"fl{i}", random.uniform(0.07, 0.16), 0.02, mats[pick(weights)], bend=random.uniform(-0.12, 0.12)), 5200, 3.4, 1.2, jitter=0.15, tilt=35)

def pet():
    """Recycled PET flakes (clear and light blue bottle flakes, a few label and cap bits), close-up for the brand card
    (start page, login, register): 1216 × 656."""
    s = reset(16); s.render.resolution_x, s.render.resolution_y = 1216, 656
    studio(target=(0, 0.2, 0.75), dist=5.2, elev=40, lens=85, fstop=2.0, floor=(0.82, 0.84, 0.84), key=1600, fs=20)
    clear = [mat("pc1", (0.93, 0.97, 0.98), rough=0.08, trans=0.92, ior=1.57), mat("pc2", (0.88, 0.95, 0.97), rough=0.14, trans=0.85, ior=1.57)]
    blue = [mat("pb1", (0.55, 0.78, 0.93), rough=0.1, trans=0.8, ior=1.57), mat("pb2", (0.42, 0.68, 0.88), rough=0.12, trans=0.75, ior=1.57)]
    green = mat("pg", (0.45, 0.76, 0.55), rough=0.12, trans=0.75, ior=1.57)
    bits = [mat("lab_w", (0.9, 0.9, 0.88), rough=0.5)]  # a few white label bits
    def make(i):
        r = random.random()
        m = pick(clear) if r < 0.62 else pick(blue) if r < 0.93 else green if r < 0.985 else pick(bits)
        return shard(f"pf{i}", random.uniform(0.07, 0.14), 0.012, m, bend=random.uniform(-0.3, 0.3), bevel=0.2)
    heap(make, 4600, 3.2, 1.4, jitter=0.15, tilt=45)

def sheet():
    reset(4); studio(target=(0.2, -0.3, 0.3), dist=10.5, elev=20, azim=-38, lens=70, fstop=4, fs=1.8)
    ms = [mat("pvc", (0.86, 0.86, 0.84), rough=0.35), mat("grey", (0.45, 0.47, 0.5), rough=0.4),
          mat("pc", (0.75, 0.88, 0.95), rough=0.06, trans=0.95, ior=1.58), mat("blk", (0.04, 0.04, 0.045), rough=0.45), mat("blue", (0.12, 0.3, 0.55), rough=0.3)]
    z = 0
    for k, m in enumerate([1, 0, 3, 0, 4, 2, 0, 1, 2, 0, 4, 0, 3, 2, 0]):
        t = 0.06 if m != 2 else 0.08; b = place(box(f"s{k}", 3.6, 2.4, t, 0.008, ms[m]), (random.uniform(-0.08, 0.08), random.uniform(-0.08, 0.08), z + t / 2), (0, 0, math.radians(random.uniform(-3, 3))))
        z += t
    for k in range(4):
        w = random.uniform(0.25, 0.6)
        place(box(f"o{k}", 2.2, w, 0.06, 0.006, ms[pick([0, 1, 2])]), (random.uniform(-1, 1.5), -2.1 - k * 0.15, 0.03 + k * 0.061), (0, 0, math.radians(random.uniform(-25, 25))))

def film():
    reset(5); studio(target=(0, 0, 0.7), dist=8.5, elev=26, azim=-30, lens=70, fstop=3.2, fs=2)
    fm = mat("film", (0.9, 0.95, 0.97), rough=0.12, trans=0.85, ior=1.5)
    core = mat("core", (0.5, 0.36, 0.22), rough=0.8, noise=0.2, bump=0.1)
    dark = mat("in", (0.08, 0.06, 0.04), rough=0.9)
    for (x, y, rz, r) in ((0, 0, 0.15, 0.85), (-1.4, 2.2, -0.35, 0.8)):
        place(cylinder("roll", r, 3.2, seg=64, bevel=0.03, material=fm), (x, y, r), (0, math.pi / 2, rz))
        place(cylinder("core", 0.28, 3.32, seg=40, material=core), (x, y, r), (0, math.pi / 2, rz))
        for sgn in (-1, 1):
            d = Vector((math.cos(rz), math.sin(rz), 0)) * 1.665 * sgn
            place(cylinder("hole", 0.2, 0.02, seg=32, material=dark), (x + d.x, y + d.y, r), (0, math.pi / 2, rz))
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=60, y_segments=40, size=1.6)
    for v in bm.verts:
        v.co.y = (v.co.y + 1.6) * 0.95; v.co.z = 0.012 + 0.05 * math.sin(v.co.x * 6 + v.co.y * 2) * min(1, v.co.y)
    o = mesh_obj("tail", bm, fm, True); place(o, (0.35, -0.75, 0), (0, 0, 0.15 + math.pi))
    o.modifiers.new("sol", "SOLIDIFY").thickness = 0.004

def gear(name, r, teeth, thick, material):
    bm = bmesh.new(); pts = []
    for k in range(teeth):
        a = 2 * math.pi * k / teeth; d = 2 * math.pi / teeth
        for (f, rr) in ((0.0, 0.82), (0.18, 1.0), (0.5, 1.0), (0.68, 0.82)):
            pts.append((math.cos(a + f * d) * r * rr, math.sin(a + f * d) * r * rr))
    f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in pts]); ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in ext["geom"] if isinstance(v, bmesh.types.BMVert)])
    hub = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=r * 0.35, radius2=r * 0.35, depth=thick * 1.8)
    bmesh.ops.translate(bm, vec=(0, 0, thick / 2), verts=hub["verts"])
    return mesh_obj(name, bm, material, False, thick * 0.08)

def housing(name, sx, sy, sz, wall, material):
    bm = bmesh.new()
    for (cx, cy, cz, dx, dy, dz) in ((0, 0, wall / 2, sx, sy, wall), (0, sy / 2 - wall / 2, sz / 2, sx, wall, sz), (0, -sy / 2 + wall / 2, sz / 2, sx, wall, sz),
                                     (sx / 2 - wall / 2, 0, sz / 2, wall, sy, sz), (-sx / 2 + wall / 2, 0, sz / 2, wall, sy, sz)):
        r = bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(dx, dy, dz), verts=r["verts"]); bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=r["verts"])
    for (bx, by) in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        r = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.05, radius2=0.045, depth=sz * 0.85)
        bmesh.ops.translate(bm, vec=(bx * (sx / 2 - 0.09), by * (sy / 2 - 0.09), sz * 0.43), verts=r["verts"])
    return mesh_obj(name, bm, material, False, wall * 0.3)

def component():
    """Injection-moulded parts (gears, housing halves with screw bosses, caps) in a small load carrier."""
    reset(6); studio(target=(0.2, 0, 0.55), dist=8.8, elev=38, azim=-26, lens=70, fstop=3.4, floor=(0.7, 0.69, 0.66), fs=6.5)
    crate = mat("crate", (0.07, 0.22, 0.48), rough=0.5, bump=0.04)
    pom = mat("pom", (0.9, 0.89, 0.85), rough=0.35, sss=0.2); black = mat("pa", (0.05, 0.05, 0.055), rough=0.4, coat=0.2)
    grey = mat("abs", (0.55, 0.57, 0.58), rough=0.42); orange = mat("cap", (0.85, 0.38, 0.06), rough=0.35)
    place(tray("crate", 4.0, 3.0, 0.95, 0.07, crate, 0.03), (0, 0, 0))
    for k in range(4):  # ribs of the load carrier
        place(box(f"rib{k}", 0.05, 3.06, 0.8, 0.01, crate), (-1.5 + k, 0, 0.47))
    parts = [gear("g1", 0.32, 18, 0.1, pom), gear("g2", 0.22, 14, 0.09, black), gear("g3", 0.4, 24, 0.08, pom),
             housing("h1", 0.9, 0.6, 0.28, 0.035, grey), housing("h2", 0.7, 0.5, 0.22, 0.03, black),
             cylinder("c1", 0.14, 0.11, seg=32, bevel=0.012, material=orange), cylinder("c2", 0.12, 0.09, seg=32, bevel=0.01, material=pom)]
    weights = [0, 0, 1, 1, 2, 3, 3, 4, 5, 6]
    for i in range(150):
        o = link(parts[pick(weights)].copy()); o.location = (random.uniform(-1.6, 1.6), random.uniform(-1.1, 1.1), 0.12 + random.random() ** 0.7 * 0.75)
        o.rotation_euler = (random.uniform(-0.9, 0.9), random.uniform(-0.9, 0.9), random.uniform(0, 2 * math.pi))
    for (k, x, y, rx) in ((0, 2.7, -1.0, 0), (3, 2.9, 0.4, 0), (2, 1.6, -2.15, 0), (5, 2.2, -1.9, 0), (6, 2.55, -2.25, 0), (1, 0.6, -2.2, 0)):
        o = link(parts[k].copy()); o.location = (x, y, 0.0 if k != 3 else 0.0); o.rotation_euler = (rx, 0, random.uniform(0, math.pi))

def mixed():
    reset(7); studio(target=(0, 0.3, 0.5), dist=8.0, elev=34, lens=85, fstop=2.4, fs=15)
    cols = [(0.8, 0.8, 0.78), (0.1, 0.28, 0.6), (0.6, 0.08, 0.06), (0.04, 0.04, 0.04), (0.12, 0.42, 0.2), (0.85, 0.65, 0.12), (0.5, 0.55, 0.6)]
    mats = [mat(f"m{i}", c, rough=0.45, sss=0.15) for i, c in enumerate(cols)]
    film_m = mat("film", (0.9, 0.93, 0.95), rough=0.2, trans=0.7)
    caps = [cylinder(f"c{i}", 0.13, 0.1, seg=24, bevel=0.012, material=mats[i]) for i in range(len(cols))]
    pel = [cylinder(f"p{i}", 0.06, 0.09, seg=14, bevel=0.01, material=mats[i]) for i in range(len(cols))]
    def make(i):
        r = random.random()
        if r < 0.45: return shard(f"s{i}", random.uniform(0.1, 0.24), 0.025, pick(mats), bend=random.uniform(-0.2, 0.2))
        if r < 0.6: return shard(f"f{i}", random.uniform(0.25, 0.45), 0.006, film_m, bend=random.uniform(-0.4, 0.4))
        if r < 0.75: return pick(caps).copy()
        return pick(pel).copy()
    heap(make, 3600, 3.4, 1.3, jitter=0.2, tilt=50)

def bottle(name, material):
    bm = bmesh.new()
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.17, radius2=0.17, depth=0.55); bmesh.ops.translate(bm, vec=(0, 0, 0.275), verts=r["verts"])
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.17, radius2=0.06, depth=0.18); bmesh.ops.translate(bm, vec=(0, 0, 0.64), verts=r["verts"])
    r = bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.055, radius2=0.055, depth=0.09); bmesh.ops.translate(bm, vec=(0, 0, 0.77), verts=r["verts"])
    for v in bm.verts:
        v.co.x *= random.uniform(0.9, 1.25); v.co.y *= random.uniform(0.2, 0.35); v.co.z -= 0.4
        v.co.x += 0.06 * math.sin(v.co.z * 7 + random.random())
    bmesh.ops.scale(bm, vec=(0.6, 0.6, 0.6), verts=bm.verts)
    return mesh_obj(name, bm, material, True)

def bale(cx, cy, rz, mats, wire, core, piece=None, density=75, cz=0.0):
    """Pressed bale: core block, its faces covered with pieces (bottles by default, flat pieces with piece=...), wire straps."""
    sx, sy, sz = 2.2, 1.5, 1.5; parts = [box("core", sx - 0.08, sy - 0.08, sz - 0.08, 0, core)]
    parts[0].location = (0, 0, sz / 2)
    bottles = [bottle(f"b{k}", mats[k % len(mats)]) for k in range(10)] if piece is None else None
    faces = [((1, 0, 0), sy, sz), ((-1, 0, 0), sy, sz), ((0, 1, 0), sx, sz), ((0, -1, 0), sx, sz), ((0, 0, 1), sx, sy)]
    for (n, a, b) in faces:
        nv = Vector(n)
        for _ in range(int(a * b * density)):
            u, v = random.uniform(-a / 2 + 0.08, a / 2 - 0.08), random.uniform(-b / 2 + 0.08, b / 2 - 0.08)
            if n[0]: p = Vector((n[0] * (sx / 2 - 0.04), u, v + sz / 2))
            elif n[1]: p = Vector((u, n[1] * (sy / 2 - 0.04), v + sz / 2))
            else: p = Vector((u, v, sz - 0.04))
            ref = Vector((0, 0, 1)) if not n[2] else Vector((1, 0, 0))
            t = ref.cross(nv).normalized(); t2 = nv.cross(t)
            ang = random.uniform(0, 2 * math.pi); zt = (t * math.cos(ang) + t2 * math.sin(ang)).normalized()
            yt = (nv + Vector([random.uniform(-0.25, 0.25) for _ in range(3)])).normalized(); xt = yt.cross(zt).normalized(); yt = zt.cross(xt)
            if piece is None:
                o = pick(bottles).copy(); o.matrix_world = Matrix.Translation(p) @ Matrix((xt, yt, zt)).transposed().to_4x4()
            else:  # flat piece: its thickness (local Z) along the face normal, slightly tilted
                o = piece(); o.matrix_world = Matrix.Translation(p + nv * random.uniform(0, 0.05)) @ Matrix((zt, yt.cross(zt), yt)).transposed().to_4x4()
            parts.append(o)
    for xx in (-0.7, 0, 0.7):
        for (dx, dy, dz, lx, ly, lz) in ((0, sy / 2 + 0.06, sz / 2, 0.025, 0.025, sz + 0.12), (0, -sy / 2 - 0.06, sz / 2, 0.025, 0.025, sz + 0.12),
                                         (0, 0, sz + 0.06, 0.025, sy + 0.12, 0.025)):
            w = box("wire", lx, ly, lz, 0, wire); w.location = (xx + dx, dy, dz); parts.append(w)
    for o in parts: link(o)
    bpy.context.view_layer.update()
    rot = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rz, 4, "Z")
    for o in parts: o.matrix_world = rot @ o.matrix_world

def bales():
    reset(8); studio(target=(0.5, 0.6, 0.8), dist=8.6, elev=20, azim=-32, lens=60, fstop=4, fs=2)
    mats = [mat("clear", (0.75, 0.88, 0.95), rough=0.15, trans=0.6), mat("blue", (0.25, 0.5, 0.8), rough=0.2, trans=0.4),
            mat("green", (0.2, 0.55, 0.3), rough=0.2, trans=0.4), mat("white", (0.85, 0.86, 0.86), rough=0.4), mat("label", (0.7, 0.12, 0.1), rough=0.5)]
    wire = mat("wire", (0.6, 0.6, 0.62), rough=0.3, metal=1); core = mat("core", (0.3, 0.42, 0.5), rough=0.5, noise=0.6, scale=12)
    bale(-0.4, 0, math.radians(8), mats, wire, core); bale(1.9, 1.9, math.radians(-6), mats, wire, core)

# ---------- motifs: categories ----------
def metals():
    """Sorted scrap as a dealer keeps it: aluminium profile offcuts, copper wire coils with pipe ends, stacked steel sheet offcuts."""
    reset(9); studio(target=(0.0, 0.45, 0.35), dist=8.4, elev=30, azim=-14, lens=50, fstop=4.5, floor=(0.72, 0.71, 0.68), fs=1.4)
    alu = [mat("alu", (0.8, 0.81, 0.83), rough=0.28, metal=1, noise=0.1, bump=0.03), mat("alu2", (0.72, 0.73, 0.75), rough=0.38, metal=1)]
    copper = [mat("cu", (0.86, 0.46, 0.26), rough=0.22, metal=1), mat("cu2", (0.72, 0.36, 0.2), rough=0.35, metal=1, noise=0.2)]
    steel = [mat("st", (0.5, 0.51, 0.53), rough=0.4, metal=1, noise=0.25, bump=0.04), mat("st2", (0.42, 0.42, 0.43), rough=0.5, metal=1, noise=0.3),
             mat("rust", (0.36, 0.17, 0.08), rough=0.85, metal=0.3, noise=0.45, bump=0.2)]
    def profile(name, length, w, h, t, material):
        """U profile (base and two flanges) along local X."""
        bm = bmesh.new()
        for (cy, cz, dy, dz) in ((0, t / 2, w, t), (w / 2 - t / 2, h / 2, t, h), (-w / 2 + t / 2, h / 2, t, h)):
            r = bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(length, dy, dz), verts=r["verts"]); bmesh.ops.translate(bm, vec=(0, cy, cz), verts=r["verts"])
        return mesh_obj(name, bm, material, False, t * 0.2)
    profiles = [profile(f"u{k}", random.uniform(0.5, 1.1), random.choice((0.12, 0.16)), random.choice((0.06, 0.1)), 0.012, alu[k % 2]) for k in range(6)]
    angles = [box(f"l{k}", random.uniform(0.5, 1.0), 0.1, 0.012, 0.004, alu[k % 2]) for k in range(3)]
    heap(lambda i: (pick(profiles) if random.random() < 0.75 else pick(angles)).copy(), 300, 1.25, 0.8, jitter=0.2, center=(-2.05, 1.1))
    for c, (x, y, z, rx) in enumerate(((-0.2, -0.3, 0, 0), (0.55, 0.35, 0, 0), (0.1, 0.1, 0.17, 0.12), (-0.6, 0.55, 0, 0))):
        for k in range(7):  # coil: rings of wire laid on top of each other
            bpy.ops.mesh.primitive_torus_add(major_radius=0.36 + random.uniform(-0.01, 0.01), minor_radius=0.022, major_segments=64, minor_segments=10,
                                             location=(x + random.uniform(-0.015, 0.015), y + random.uniform(-0.015, 0.015), z + 0.022 + k * 0.04), rotation=(rx, 0, 0))
            o = bpy.context.object; o.data.materials.append(copper[c % 2]); bpy.ops.object.shade_smooth()
        for k in range(5):  # thicker inner layer
            bpy.ops.mesh.primitive_torus_add(major_radius=0.28, minor_radius=0.03, major_segments=64, minor_segments=10, location=(x, y, z + 0.03 + k * 0.05), rotation=(rx, 0, 0))
            o = bpy.context.object; o.data.materials.append(copper[(c + 1) % 2]); bpy.ops.object.shade_smooth()
    pipe = mat("pipe", (0.8, 0.42, 0.24), rough=0.3, metal=1)
    for k in range(6):
        place(cylinder(f"p{k}", 0.05, random.uniform(0.5, 0.9), seg=24, material=pipe), (random.uniform(-0.5, 0.6), random.uniform(-1.3, -0.9), 0.05 + (k // 3) * 0.1),
              (0, math.pi / 2, math.radians(random.uniform(-25, 25))))
    z = 0
    for k in range(16):  # sheet offcuts, stacked a little askew
        t = random.uniform(0.02, 0.035); sx, sy = random.uniform(1.1, 1.5), random.uniform(0.8, 1.1)
        place(box(f"sh{k}", sx, sy, t, 0.004, steel[2] if k in (3, 8) else pick(steel[:2])), (2.05 + random.uniform(-0.1, 0.1), 0.95 + random.uniform(-0.1, 0.1), z + t / 2),
              (0, 0, math.radians(random.uniform(-12, 12)))); z += t

def wood():
    reset(3); studio(target=(0.9, 0.5, 0.9), dist=7.6, elev=20, azim=-35, lens=60, fstop=4, fs=1.75)
    ms = [wave_mat("w1", (0.62, 0.43, 0.25)), wave_mat("w2", (0.55, 0.38, 0.22)), wave_mat("w3", (0.7, 0.52, 0.32)), wave_mat("w4", (0.48, 0.34, 0.2), dark=0.6)]
    for k in range(6): pallet((random.uniform(-0.05, 0.05), random.uniform(-0.05, 0.05), k * 0.315), math.radians(random.uniform(-3, 3)), ms)
    for k in range(3): pallet((2.6, 1.6, k * 0.315), math.radians(82 + random.uniform(-3, 3)), ms)

def pallet(loc, rz, ms, scale=1.0):
    parts = []
    for yy in (-0.6, 0, 0.6):
        for xx in (-0.95, 0, 0.95):
            b = box("blk", 0.22, 0.25, 0.16, 0.01, pick(ms)); b.location = (xx, yy, 0.12); parts.append(b)
        b = box("str", 2.1, 0.25, 0.04, 0.005, pick(ms)); b.location = (0, yy, 0.02); parts.append(b)
    for xx in (-0.95, 0, 0.95):
        b = box("cross", 0.25, 1.45, 0.04, 0.005, pick(ms)); b.location = (xx, 0, 0.22); parts.append(b)
    for k in range(7):
        b = box("top", 0.24 if k in (0, 3, 6) else 0.17, 1.45, 0.035, 0.004, pick(ms)); b.location = (-0.97 + k * 0.323, 0, 0.258); parts.append(b)
    for p in parts:
        p.location *= scale; p.scale = (scale, scale, scale); link(p)
    group(parts, loc, rz); return parts

def paper():
    """Pressed bales of used cardboard (one on a pallet), as traded by paper recyclers."""
    reset(10); studio(target=(0.6, 0.5, 0.95), dist=9.2, elev=20, azim=-32, lens=60, fstop=4, fs=2)
    kraft = [wave_mat(f"k{i}", c, rough=0.85, scale=60, distortion=0, dark=0.82, bump=0.2) for i, c in enumerate(((0.55, 0.37, 0.2), (0.62, 0.44, 0.25), (0.48, 0.33, 0.18), (0.66, 0.5, 0.32)))]
    printed = [mat("pw", (0.86, 0.85, 0.8), rough=0.7), mat("pr", (0.62, 0.12, 0.08), rough=0.6), mat("pb", (0.12, 0.25, 0.5), rough=0.6)]
    wire = mat("wire", (0.6, 0.6, 0.62), rough=0.3, metal=1); core = mat("core", (0.42, 0.29, 0.16), rough=0.9, noise=0.6, scale=12)
    def piece():
        m = pick(kraft) if random.random() < 0.86 else pick(printed)
        return shard("cb", random.uniform(0.18, 0.34), 0.025, m, sides=random.randint(4, 6), bend=random.uniform(-0.15, 0.15), bevel=0.1)
    pw = [wave_mat(f"w{i}", c) for i, c in enumerate(((0.62, 0.43, 0.25), (0.55, 0.38, 0.22)))]
    pallet((-0.4, 0, 0), math.radians(8), pw, scale=1.12)
    bale(-0.4, 0, math.radians(8), None, wire, core, piece=piece, density=38, cz=0.3)
    bale(2.2, 2.1, math.radians(-5), None, wire, core, piece=piece, density=38)

def glass():
    """Cullet sorted by colour – clear, green, amber – in three heaps."""
    reset(11); studio(target=(-0.3, 0.55, 0.3), dist=11.8, elev=30, azim=-12, lens=58, fstop=4.5, floor=(0.8, 0.79, 0.76), key=1700, fs=8)
    for (col, cx, cy, n) in (((0.92, 0.97, 0.96), -2.5, 1.2, 900), ((0.16, 0.48, 0.2), 0.1, 0.4, 900), ((0.5, 0.24, 0.05), 2.6, 1.3, 900)):
        ms = [mat(f"g{cx}{k}", tuple(c * f for c in col), rough=r, trans=1, ior=1.52) for k, (f, r) in enumerate(((1.0, 0.03), (0.85, 0.08)))]
        heap(lambda i: shard(f"g{i}", random.uniform(0.07, 0.17), 0.05, pick(ms), sides=random.randint(3, 6), bend=random.uniform(-0.2, 0.2), bevel=0.06),
             n, 1.4, 0.75, jitter=0.15, tilt=60, center=(cx, cy))

def ring_mat(name, color):
    """Wound layers on the end face: rings around the roll axis (object coordinates, centred)."""
    m = mat(name, color, rough=0.95); nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord"); wv = nt.nodes.new("ShaderNodeTexWave"); wv.wave_type = "RINGS"
    wv.inputs["Scale"].default_value = 9; wv.inputs["Distortion"].default_value = 1.2; wv.inputs["Detail"].default_value = 2
    nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*color, 1); mix.inputs["B"].default_value = (*[c * 0.5 for c in color], 1)
    nt.links.new(wv.outputs["Fac"], mix.inputs["Factor"]); nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    bn = nt.nodes.new("ShaderNodeBump"); bn.inputs["Strength"].default_value = 0.5
    nt.links.new(wv.outputs["Fac"], bn.inputs["Height"]); nt.links.new(bn.outputs["Normal"], b.inputs["Normal"])
    return m

def textiles():
    """Bolts of fabric stacked 3-2-1, seen from the wound ends – textile offcuts and surplus stock."""
    reset(12); studio(target=(0.0, 0.0, 0.6), dist=7.6, elev=18, azim=-58, lens=62, fstop=3.5, fs=1.5)
    cols = [(0.08, 0.16, 0.34), (0.45, 0.45, 0.46), (0.62, 0.54, 0.42), (0.22, 0.3, 0.18), (0.38, 0.07, 0.1), (0.04, 0.04, 0.045)]
    side = [mat(f"t{i}", c, rough=0.97, noise=0.12, bump=0.35, scale=260) for i, c in enumerate(cols)]
    ends = [ring_mat(f"e{i}", c) for i, c in enumerate(cols)]
    core = mat("core", (0.55, 0.4, 0.24), rough=0.8); hole = mat("hole", (0.03, 0.025, 0.02), rough=0.9)
    L, r = 2.4, 0.32
    def roll(x, y, z, k):
        place(cylinder("roll", r, L, seg=72, bevel=0.015, material=side[k]), (x, y, z), (0, math.pi / 2, 0))
        for sgn in (-1, 1):
            place(cylinder("end", r * 0.99, 0.004, seg=72, material=ends[k]), (x + sgn * (L / 2 + 0.001), y, z), (0, math.pi / 2, 0))
            place(cylinder("core", 0.075, 0.03, seg=32, material=core), (x + sgn * (L / 2 + 0.012), y, z), (0, math.pi / 2, 0))
            place(cylinder("hole", 0.05, 0.032, seg=24, material=hole), (x + sgn * (L / 2 + 0.013), y, z), (0, math.pi / 2, 0))
    k = 0
    for row, n in enumerate((3, 2, 1)):
        for i in range(n):
            roll(random.uniform(-0.06, 0.06), (i - (n - 1) / 2) * 2 * r * 1.01, r + row * r * 1.72, k % len(cols)); k += 1
    roll(0.2, 1.75, r, 5)

def chunk(name, r, material):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
    for v in bm.verts: v.co *= random.uniform(0.7, 1.2)
    bmesh.ops.scale(bm, vec=(random.uniform(0.8, 1.4), random.uniform(0.7, 1.1), random.uniform(0.5, 0.85)), verts=bm.verts)
    return mesh_obj(name, bm, material, False, r * 0.05, 1)

def minerals():
    """Recycled construction aggregate: angular crushed concrete with brick and a few asphalt pieces."""
    reset(13); studio(target=(0, 0.3, 0.5), dist=8.5, elev=32, lens=80, fstop=3.0, floor=(0.66, 0.64, 0.6), fs=5)
    conc = [mat(f"c{i}", c, rough=0.95, noise=0.55, bump=0.5, scale=30) for i, c in enumerate(((0.42, 0.41, 0.38), (0.36, 0.35, 0.33), (0.47, 0.45, 0.41), (0.31, 0.3, 0.28)))]
    brick = [mat(f"b{i}", c, rough=0.95, noise=0.4, bump=0.4, scale=24) for i, c in enumerate(((0.36, 0.14, 0.08), (0.42, 0.2, 0.12)))]
    asphalt = mat("asp", (0.07, 0.07, 0.07), rough=0.9, noise=0.4, bump=0.5, scale=40)
    base = [chunk(f"ck{k}", 0.15, conc[k % 4]) for k in range(16)] + [chunk(f"br{k}", 0.13, brick[k % 2]) for k in range(6)] + [chunk(f"as{k}", 0.12, asphalt) for k in range(2)]
    weights = list(range(16)) * 4 + list(range(16, 22)) + [22, 23]
    def make(i):
        o = base[pick(weights)].copy(); s = random.uniform(0.45, 1.5); o.scale = (s, s, s); return o
    heap(make, 2800, 3.4, 1.3, jitter=0.15)

def surplus():
    reset(14); studio(target=(0.9, 0.3, 0.85), dist=8.0, elev=20, azim=-32, lens=55, fstop=4, fs=1.75)
    wood_m = [wave_mat("w1", (0.62, 0.45, 0.27)), wave_mat("w2", (0.56, 0.4, 0.24))]
    kraft = [mat(f"k{i}", c, rough=0.8, noise=0.15, bump=0.05) for i, c in enumerate(((0.58, 0.4, 0.22), (0.62, 0.44, 0.25)))]
    tape = mat("tape", (0.7, 0.55, 0.3), rough=0.25); label = mat("label", (0.93, 0.93, 0.9), rough=0.6)
    crate_m = mat("crate", (0.12, 0.3, 0.5), rough=0.5); crate_g = mat("crateg", (0.35, 0.38, 0.4), rough=0.5)
    pallet((0, 0, 0), math.radians(-4), wood_m)
    for lz in range(3):
        for ix in range(3):
            for iy in range(2):
                x, y, z = -0.7 + ix * 0.7, -0.36 + iy * 0.72, 0.28 + lz * 0.5 + 0.25
                parts = [box("bx", 0.68, 0.7, 0.48, 0.01, pick(kraft)), box("tp", 0.12, 0.702, 0.482, 0, tape), box("lb", 0.3, 0.2, 0.005, 0, label)]
                parts[2].location = (0.12, -0.1, 0.24)
                for p in parts: link(p)
                group(parts, (x, y, z), math.radians(-4))
    for k in range(4):
        o = place(tray("cr", 1.2, 0.8, 0.42, 0.04, crate_m if k % 2 == 0 else crate_g, 0.015), (2.4, 1.2 if k < 3 else -0.2, (k if k < 3 else 0) * 0.42), (0, 0, math.radians(84 + random.uniform(-3, 3))))

def board(ms, loc, rot):
    mask, chip, gold, cap1, cap2, silver = ms; parts = []
    b = box("pcb", 1.4, 0.95, 0.03, 0.004, mask); parts.append(b)
    for _ in range(random.randint(3, 6)):
        s = random.uniform(0.12, 0.3); c = box("chip", s, s * random.uniform(0.6, 1), 0.04, 0.004, chip); c.location = (random.uniform(-0.5, 0.5), random.uniform(-0.3, 0.3), 0.035); parts.append(c)
    for _ in range(random.randint(4, 9)):
        c = cylinder("cap", 0.035, 0.12, seg=16, material=pick([cap1, cap2])); c.location = (random.uniform(-0.6, 0.6), random.uniform(-0.38, 0.38), 0.075); parts.append(c)
    for k in range(14):
        g = box("pad", 0.045, 0.1, 0.004, 0, gold); g.location = (-0.42 + k * 0.065, -0.44, 0.017); parts.append(g)
    s = box("conn", 0.3, 0.15, 0.12, 0.005, silver); s.location = (0.5, 0.3, 0.075); parts.append(s)
    empty = bpy.data.objects.new("e", None); link(empty); empty.location = loc; empty.rotation_euler = rot
    for p in parts: link(p); p.parent = empty

def electronics():
    reset(15); studio(target=(0, 0.2, 0.35), dist=7.5, elev=40, lens=75, fstop=2.8, fs=10)
    ms = (mat("mask", (0.03, 0.28, 0.12), rough=0.3, coat=0.6, noise=0.2), mat("chip", (0.03, 0.03, 0.035), rough=0.45), mat("gold", (0.9, 0.7, 0.3), rough=0.2, metal=1),
          mat("c1", (0.08, 0.15, 0.4), rough=0.3), mat("c2", (0.04, 0.04, 0.04), rough=0.3), mat("ag", (0.75, 0.75, 0.77), rough=0.3, metal=1))
    blue = mat("mask2", (0.04, 0.12, 0.32), rough=0.3, coat=0.6)
    for k in range(22):
        r = 1.7 * random.random() ** 0.6; a = random.uniform(0, 2 * math.pi)
        x, y = r * math.cos(a), r * math.sin(a); z = 0.05 + 0.06 * k * (1 - r / 2.2)
        m = ms if k % 5 else (blue,) + ms[1:]
        board(m, (x, y, z), (math.radians(random.uniform(-12, 12)), math.radians(random.uniform(-12, 12)), random.uniform(0, 2 * math.pi)))

# ---------- industries: real scenes on a hall floor (2026-11-28: replaced the toy dioramas) ----------
# Scale of all five: fs = 1.75 units per metre, a Euro pallet (1.2 m) is 2.1 units long.
def kraft_mats():
    return [mat(f"k{i}", c, rough=0.85, noise=0.18, bump=0.06, scale=30) for i, c in enumerate(((0.55, 0.37, 0.2), (0.6, 0.42, 0.24), (0.5, 0.34, 0.19)))]

def pallet_woods():
    return [wave_mat(f"pw{i}", c) for i, c in enumerate(((0.62, 0.45, 0.27), (0.56, 0.4, 0.24), (0.66, 0.5, 0.32), (0.5, 0.37, 0.24)))]

def floor_line(x, y, length, rz, width=0.09):
    """Yellow hall marking, worn."""
    paint = mat("paint", (0.82, 0.62, 0.06), rough=0.65, noise=0.35, scale=6)
    place(box("mark", length, width, 0.003, 0, paint), (x, y, 0.0015), (0, 0, rz))

def carton(sx, sy, sz, kraft, tape, label=None):
    """Taped shipping carton around the origin."""
    parts = [box("bx", sx, sy, sz, 0.008, pick(kraft)), box("tp", 0.09, sy + 0.004, 0.003, 0, tape)]
    parts[1].location = (0, 0, sz / 2 + 0.001)
    for sgn in (-1, 1):
        t = box("tps", 0.09, 0.003, sz * 0.32, 0, tape); t.location = (0, sgn * (sy / 2 + 0.0015), sz * 0.34); parts.append(t)
    if label:
        lb = box("lb", 0.2, 0.003, 0.13, 0, label); lb.location = (sx * 0.22, -sy / 2 - 0.002, 0.02); parts.append(lb)
    return parts

def wrapped_pallet(x, y, rz, kraft, tape, label, film, woods, layers=3, z0=0.0):
    """Euro pallet of cartons, stretch-wrapped."""
    parts = pallet((0, 0, 0), 0, woods); top = 0.276
    for lz in range(layers):
        for ix in range(3):
            for iy in range(2):
                ps = carton(0.68 + random.uniform(-0.01, 0.01), 0.7, 0.46, kraft, tape, label if iy == 0 and random.random() < 0.6 else None)
                for q in ps: q.location += Vector((-0.7 + ix * 0.7, -0.36 + iy * 0.72, top + 0.23 + lz * 0.465)); link(q)
                parts += ps
    h = layers * 0.465
    w = box("wrap", 2.15, 1.49, h - 0.06, 0.04, film); w.location = (0, 0, top + h / 2 + 0.01); link(w); parts.append(w)
    group(parts, (x, y, z0), rz)

def pallet_jack(x, y, rz):
    red = mat("jack", (0.62, 0.07, 0.04), rough=0.4, coat=0.3); rubber = mat("rub", (0.03, 0.03, 0.03), rough=0.85)
    parts = []
    for sgn in (-1, 1):
        f = box("fork", 2.0, 0.16, 0.07, 0.012, red); f.location = (0, sgn * 0.27, 0.06); parts.append(f)
        w = cylinder("roll", 0.04, 0.08, seg=16, material=rubber); w.location = (-0.9, sgn * 0.27, 0.04); w.rotation_euler = (math.pi / 2, 0, 0); parts.append(w)
    b = box("body", 0.32, 0.72, 0.3, 0.04, red); b.location = (1.12, 0, 0.18); parts.append(b)
    wh = cylinder("steer", 0.1, 0.12, seg=24, material=rubber); wh.location = (1.18, 0, 0.1); wh.rotation_euler = (math.pi / 2, 0, 0); parts.append(wh)
    hd = cylinder("handle", 0.025, 1.2, seg=12, material=red); hd.location = (1.36, 0, 0.86); hd.rotation_euler = (0, math.radians(20), 0); parts.append(hd)
    gr = cylinder("grip", 0.03, 0.42, seg=12, material=rubber); gr.location = (1.56, 0, 1.43); gr.rotation_euler = (math.pi / 2, 0, 0); parts.append(gr)
    for q in parts: link(q)
    group(parts, (x, y, 0), rz)

def klt(name, material, label):
    """Small load carrier 600 × 400 × 280 mm: open box, outer ribs, label holder."""
    parts = [tray(name, 1.05, 0.7, 0.49, 0.03, material, 0.012)]
    for k in range(5):
        r = box("rib", 0.025, 0.74, 0.44, 0.005, material); r.location = (-0.42 + k * 0.21, 0, 0.24); parts.append(r)
    lb = box("lab", 0.26, 0.004, 0.14, 0, label); lb.location = (0.2, -0.372, 0.3); parts.append(lb)
    return parts

def manufacturing():
    """Producer: injection-moulded parts leave the line in stacked small load carriers on a pallet."""
    reset(21); studio(target=(0.4, 0.4, 0.75), dist=10.0, elev=27, azim=-34, lens=50, fstop=4, fs=1.75)
    blue = mat("klt", (0.06, 0.2, 0.45), rough=0.55); grey = mat("kltg", (0.3, 0.32, 0.34), rough=0.55)
    label = mat("label", (0.93, 0.93, 0.9), rough=0.6, wear=0); woods = pallet_woods()
    pom = mat("pom", (0.9, 0.89, 0.85), rough=0.35, sss=0.2); black = mat("pa", (0.05, 0.05, 0.055), rough=0.4, coat=0.2)
    parts_lib = [gear("g1", 0.12, 18, 0.04, pom), gear("g2", 0.09, 14, 0.035, black), housing("h1", 0.3, 0.2, 0.1, 0.014, black), gear("g3", 0.15, 24, 0.035, pom)]
    pal = pallet((0, 0, 0), 0, woods); stack = list(pal)
    for lz in range(3):
        for ix in range(2):
            for iy in range(2):
                ps = klt("k", blue if (lz + ix + iy) % 4 else grey, label)
                for q in ps: q.location += Vector((-0.53 + ix * 1.06, -0.36 + iy * 0.72, 0.276 + lz * 0.5)); link(q)
                stack += ps
    group(stack, (-0.9, 0.9, 0), math.radians(6))
    front = klt("kf", blue, label)
    for q in front: link(q)
    group(front, (1.75, -0.55, 0), math.radians(-14))
    for i in range(70):   # parts filling the front carrier
        o = link(pick(parts_lib).copy()); d = Vector((random.uniform(-0.4, 0.4), random.uniform(-0.25, 0.25), 0)); d.rotate(Euler((0, 0, math.radians(-14))))
        o.location = Vector((1.75, -0.55, 0.05 + random.random() ** 0.6 * 0.4)) + d
        o.rotation_euler = (random.uniform(-0.8, 0.8), random.uniform(-0.8, 0.8), random.uniform(0, 2 * math.pi))
    floor_line(0, -1.75, 14, math.radians(2))

def big_bag(x, y, rz, cloth, fill, h=1.65, w=1.55):
    """FIBC big bag (woven PP, ~90 cm): sides bulge under the load, rim sags between the lifting loops, flakes on top."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=14, use_grid_fill=True); bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > 0.9], context="FACES")
    for v in bm.verts:
        x0, y0, z0 = v.co
        s = 1 + 0.15 * (1 - (2 * z0) ** 2) * (1 - 0.6 * (2 * abs(x0)) ** 8 * (2 * abs(y0)) ** 8)
        sag = 0.12 * (1 - (2 * abs(x0)) ** 2 * (2 * abs(y0)) ** 2) * (z0 + 0.5) ** 6
        v.co.x = x0 * w * s + random.uniform(-0.006, 0.006); v.co.y = y0 * w * s + random.uniform(-0.006, 0.006)
        v.co.z = max(0.0, (z0 + 0.5) * h - sag + random.uniform(-0.004, 0.004))
    o = mesh_obj("bag", bm, cloth, True)
    o.modifiers.new("sol", "SOLIDIFY").thickness = 0.012
    sub = o.modifiers.new("sub", "SUBSURF"); sub.levels = sub.render_levels = 1
    link(o); o.location = (x, y, 0); o.rotation_euler.z = rz
    for cx_, cy_ in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.13, minor_radius=0.02, major_segments=24, minor_segments=8, rotation=(math.pi / 2, 0, math.atan2(cy_, cx_) + math.pi / 2 + rz))
        lp = bpy.context.object; lp.data.materials.append(cloth)
        q = Vector((cx_ * w * 0.49, cy_ * w * 0.49, h + 0.08)); q.rotate(Euler((0, 0, rz))); lp.location = q + Vector((x, y, 0))
    heap(lambda i: shard(f"bf{i}", random.uniform(0.04, 0.075), 0.01, pick(fill), bend=random.uniform(-0.12, 0.12)), 1100, w * 0.42, 0.22,
         jitter=0.2, tilt=35, center=(x, y), base=h - 0.2)

def recycling():
    """Recycler: big bags of regrind ready for sale, a bale of collected bottles waiting for the shredder."""
    reset(22); studio(target=(0.3, 0.6, 0.8), dist=10.5, elev=26, azim=-30, lens=50, fstop=4, fs=1.75)
    cloth = mat("pp", (0.86, 0.86, 0.82), rough=0.75, bump=0.25, scale=220)
    blue = [mat(f"fb{i}", c, rough=0.45, sss=0.2) for i, c in enumerate(((0.12, 0.32, 0.62), (0.2, 0.45, 0.75), (0.08, 0.24, 0.5)))]
    mixed = [mat(f"fm{i}", c, rough=0.45, sss=0.2) for i, c in enumerate(((0.85, 0.85, 0.82), (0.2, 0.5, 0.3), (0.75, 0.78, 0.8), (0.12, 0.3, 0.55)))]
    big_bag(-1.4, 1.0, math.radians(5), cloth, blue); big_bag(0.45, 1.5, math.radians(-4), cloth, mixed)
    mats = [mat("clear", (0.75, 0.88, 0.95), rough=0.15, trans=0.6), mat("blue", (0.25, 0.5, 0.8), rough=0.2, trans=0.4),
            mat("green", (0.2, 0.55, 0.3), rough=0.2, trans=0.4), mat("white", (0.85, 0.86, 0.86), rough=0.4), mat("label", (0.7, 0.12, 0.1), rough=0.5)]
    wire = mat("wire", (0.6, 0.6, 0.62), rough=0.3, metal=1); core = mat("core", (0.3, 0.42, 0.5), rough=0.5, noise=0.6, scale=12)
    bale(2.6, -0.2, math.radians(-18), mats, wire, core)
    floor_line(0, -1.6, 14, math.radians(-1))

def logistics():
    """Logistics: stretch-wrapped carton pallets in the outbound zone, a hand pallet truck, a stack of empty pallets."""
    reset(23); studio(target=(0.2, 0.7, 0.85), dist=11.0, elev=24, azim=-32, lens=50, fstop=4, fs=1.75)
    kraft = kraft_mats(); tape = mat("tape", (0.72, 0.56, 0.32), rough=0.25, wear=0); label = mat("label", (0.93, 0.93, 0.9), rough=0.6, wear=0)
    film = mat("film", (0.92, 0.95, 0.97), rough=0.08, bump=0.3, scale=5, wear=0); woods = pallet_woods()
    film.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.22   # thin film: sheen and wrinkles, cartons show through
    wrapped_pallet(-1.3, 0.8, math.radians(3), kraft, tape, label, film, woods, layers=3)
    wrapped_pallet(1.1, 1.0, math.radians(-2), kraft, tape, label, film, woods, layers=2)
    pallet_jack(1.6, -0.9, math.radians(168))
    for k in range(5): pallet((3.6 + random.uniform(-0.04, 0.04), 2.6, k * 0.276), math.radians(88 + random.uniform(-3, 3)), woods)
    floor_line(0, -1.9, 16, math.radians(1)); floor_line(-3.0, 0.5, 6, math.radians(91))

def brick_pallet(x, y, rz, woods, bricks):
    parts = pallet((0, 0, 0), 0, woods)
    for lz in range(6):
        for ix in range(5):
            for iy in range(7):
                b = jit(box("brick", 0.42, 0.2, 0.124, 0.006, pick(bricks)), 0.003)
                b.location = (-0.85 + ix * 0.425 + random.uniform(-0.008, 0.008), -0.63 + iy * 0.21 + random.uniform(-0.008, 0.008), 0.276 + 0.062 + lz * 0.126)
                b.rotation_euler.z = random.uniform(-0.02, 0.02); link(b); parts.append(b)
    group(parts, (x, y, 0), rz)

def construction():
    """Construction: crushed rubble for reuse, a pallet of reclaimed bricks, a bundle of rebar on timbers."""
    reset(24); studio(target=(0.2, 0.6, 0.6), dist=11.0, elev=28, azim=-30, lens=50, fstop=4, floor=(0.6, 0.57, 0.52), fs=1.75)
    conc = [mat(f"c{i}", c, rough=0.95, noise=0.55, bump=0.5, scale=30) for i, c in enumerate(((0.42, 0.41, 0.38), (0.36, 0.35, 0.33), (0.47, 0.45, 0.41)))]
    brick = [mat(f"b{i}", c, rough=0.95, noise=0.4, bump=0.4, scale=24) for i, c in enumerate(((0.36, 0.14, 0.08), (0.42, 0.2, 0.12), (0.32, 0.12, 0.07)))]
    base = [chunk(f"ck{k}", 0.09, conc[k % 3]) for k in range(12)] + [chunk(f"br{k}", 0.08, brick[k % 3]) for k in range(5)]
    def make(i):
        o = pick(base).copy(); sc = random.uniform(0.4, 1.6); o.scale = (sc, sc, sc); return o
    heap(make, 1700, 1.7, 0.95, jitter=0.15, center=(-1.7, 0.9))
    brick_pallet(1.4, 1.5, math.radians(-8), pallet_woods(), brick)
    timber = wave_mat("tim", (0.55, 0.42, 0.28)); rust = mat("rust", (0.32, 0.15, 0.07), rough=0.85, metal=0.4, noise=0.5, bump=0.3, scale=60)
    for dx in (-1.2, 1.2): place(box("tim", 0.14, 1.0, 0.14, 0.01, timber), (0.6 + dx, -1.3, 0.07), (0, 0, math.radians(4)))
    for k in range(30):
        a, r = random.uniform(0, 2 * math.pi), 0.12 * random.random() ** 0.5
        place(cylinder(f"rb{k}", 0.011, random.uniform(3.9, 4.3), seg=8, material=rust),
              (0.6 + random.uniform(-0.05, 0.05), -1.3 + r * math.cos(a), 0.14 + 0.12 + r * math.sin(a)), (0, math.pi / 2 + random.uniform(-0.01, 0.01), math.radians(4)))

def packaging():
    """Packaging: kraft paper reels, a pallet of flat corrugated blanks with straps, a few erected cartons."""
    reset(25); studio(target=(0.3, 0.6, 0.75), dist=10.5, elev=26, azim=-32, lens=50, fstop=4, fs=1.75)
    kraft = kraft_mats(); side = mat("reel", (0.58, 0.41, 0.24), rough=0.8, noise=0.12, bump=0.05, scale=20)
    end = ring_mat("reel_end", (0.6, 0.45, 0.28)); core = mat("core", (0.45, 0.32, 0.18), rough=0.85); hole = mat("hole", (0.03, 0.025, 0.02), rough=0.9)
    def reel(x, y, z, r, h, rot=(0, 0, 0)):
        emp = bpy.data.objects.new("reel", None); link(emp); emp.location = (x, y, z); emp.rotation_euler = rot
        parts = [cylinder("side", r, h, seg=72, bevel=0.01, material=side)]
        for sgn in (-1, 1):
            for (rr, t, m) in ((r * 0.995, 0.004, end), (0.1, 0.008, core), (0.07, 0.012, hole)):
                c = cylinder("e", rr, t, seg=48, material=m); c.location = (0, 0, sgn * (h / 2 + t / 2)); parts.append(c)
        for q in parts: link(q); q.parent = emp
    for (x, y) in ((-2.3, 1.6), (-1.15, 1.9), (-1.8, 0.6)): reel(x, y, 0.55, 0.52, 1.1)
    reel(-0.4, -0.6, 0.45, 0.45, 1.6, (0, math.pi / 2, math.radians(-12)))
    woods = pallet_woods(); parts = pallet((0, 0, 0), 0, woods); z = 0.276
    for k in range(60):
        t = 0.014; b = box("blank", 2.0 + random.uniform(-0.01, 0.01), 1.4 + random.uniform(-0.01, 0.01), t, 0.002, pick(kraft))
        b.location = (random.uniform(-0.012, 0.012), random.uniform(-0.012, 0.012), z + t / 2); b.rotation_euler.z = random.uniform(-0.006, 0.006); link(b); parts.append(b); z += t
    strap = mat("strap", (0.85, 0.85, 0.82), rough=0.4)
    for sx in (-0.55, 0.55):
        for (dy, dz, ly, lz) in ((0, z + 0.002, 1.43, 0.004), (0.716, (z + 0.276) / 2, 0.004, z - 0.276), (-0.716, (z + 0.276) / 2, 0.004, z - 0.276)):
            st = box("st", 0.03, ly, lz, 0, strap); st.location = (sx, dy, dz); link(st); parts.append(st)
    group(parts, (1.5, 1.3, 0), math.radians(-6))
    tape = mat("tape", (0.72, 0.56, 0.32), rough=0.25, wear=0)
    for (x, y, zz, rz) in ((1.0, -0.9, 0, 10), (1.75, -0.95, 0, -6), (1.4, -0.95, 0.46, 3)):
        ps = carton(0.66, 0.5, 0.46, kraft, tape)
        for q in ps: q.location.z += 0.23; link(q)
        group(ps, (x, y, zz), math.radians(rz))
    floor_line(0, -1.75, 14, math.radians(1))

MOTIFS = {f.__name__: f for f in (pet, granulate, regrind, sheet, film, component, mixed, bales, metals, wood, paper, glass, textiles, minerals, surplus, electronics,
                                   manufacturing, recycling, logistics, construction, packaging)}

FILES = {"manufacturing": "producer", "recycling": "recycler", "pet": "pet-flakes"}  # the guide's two sides use these names

def photo_look(png, jpg, seed):
    """What a camera adds and a renderer does not: lateral chromatic aberration, vignetting, sensor grain."""
    import numpy as np
    img = bpy.data.images.load(png); w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); cx, cy = (w - 1) / 2, (h - 1) / 2
    def sample(ch, k):  # channel scaled by k around the centre, bilinear
        sx = np.clip(cx + (xx - cx) / k, 0, w - 1.001); sy = np.clip(cy + (yy - cy) / k, 0, h - 1.001)
        x0, y0 = sx.astype(int), sy.astype(int); fx, fy = sx - x0, sy - y0; c = a[..., ch]
        return (c[y0, x0] * (1 - fx) * (1 - fy) + c[y0, x0 + 1] * fx * (1 - fy) + c[y0 + 1, x0] * (1 - fx) * fy + c[y0 + 1, x0 + 1] * fx * fy)
    out = a.copy(); out[..., 0] = sample(0, 1.0012); out[..., 2] = sample(2, 0.9988)
    r = np.sqrt(((xx - cx) / cx) ** 2 + ((yy - cy) / cy) ** 2) / math.sqrt(2)
    out[..., :3] *= (1 - 0.22 * r ** 2.4)[..., None]
    rng = np.random.default_rng(seed); g = rng.normal(0, 1, (h, w)).astype(np.float32)
    g = (g + np.roll(g, 1, 0) + np.roll(g, 1, 1)) / 3   # grain slightly larger than one pixel
    lum = out[..., :3].mean(axis=2); out[..., :3] += (g * (0.022 * (1 - lum) + 0.008))[..., None]
    img.pixels[:] = np.clip(out, 0, 1).ravel()
    img.filepath_raw = jpg; img.file_format = "JPEG"; img.save(filepath=jpg, quality=88)
    bpy.data.images.remove(img)

def render(name):
    MOTIFS[name](); s = bpy.context.scene
    png = os.path.join(OUT, f".{name}.png"); s.render.filepath = png
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_depth = "16"
    bpy.ops.render.render(write_still=True)
    photo_look(png, os.path.join(OUT, f"{FILES.get(name, name)}.jpg"), sum(map(ord, name))); os.remove(png)
    print("rendered", name)

os.makedirs(OUT, exist_ok=True)
for name in (ARGS[1:] or list(MOTIFS)):
    render(name)
