"""Kompi, mascotte de COMPOSTE PLUS, modélisée et rendue avec Blender (pip install bpy).
Usage : python kompi.py DOSSIER [pose ...] [--taille 640] [--echantillons 96]"""
import math, os, sys
import bpy
from mathutils import Vector

def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (1,)
SPHERE, TUBE = (48, 28), (10, 24)   # finesse des formes, réduite pour l'export web
_mats = {}
def mat(h, rough=.38, coat=.25, sss=.06, emit=0):
    k = (h, rough, coat, sss, emit)
    if k in _mats: return _mats[k]
    m = bpy.data.materials.new(h); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(h); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .2
    b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.2, .1, .06)
    if emit: b.inputs['Emission Color'].default_value = rgb(h); b.inputs['Emission Strength'].default_value = emit
    _mats[k] = m; return m
def finish(o, m, sub=0):
    o.data.materials.clear(); o.data.materials.append(m)
    if hasattr(o.data, 'polygons'):
        for p in o.data.polygons: p.use_smooth = True
    if sub: x = o.modifiers.new('s', 'SUBSURF'); x.levels = x.render_levels = sub
    o.parent = ROOT; return o
def ball(p, s, m, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=SPHERE[0], ring_count=SPHERE[1], location=p, rotation=rot); o = bpy.context.object; o.scale = s if isinstance(s, tuple) else (s,) * 3; return finish(o, m)
def tube(pts, r, m, taper=None):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = TUBE[0]; c.resolution_u = TUBE[1]; c.use_fill_caps = True
    s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = min(4, len(pts))
    for i, p in enumerate(pts): s.points[i].co = (*p, 1); s.points[i].radius = taper[i] if taper else 1
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(m); o.parent = ROOT
    for p in (pts[0], pts[-1]): ball(p, r * .995 * (1 if not taper else taper[0 if p is pts[0] else -1]), m)
    return o
def solid(outline, depth, m, p, rot=(0, 0, 0), bevel=.03):
    """Forme plane (x, z) épaissie et adoucie."""
    c = bpy.data.curves.new('f', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = depth; c.bevel_depth = bevel; c.bevel_resolution = 6
    s = c.splines.new('POLY'); s.points.add(len(outline) - 1); s.use_cyclic_u = True
    for i, (x, z) in enumerate(outline): s.points[i].co = (x, z, 0, 1)
    o = bpy.data.objects.new('f', c); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (math.pi / 2 + rot[0], rot[1], rot[2]); c.materials.append(m); o.parent = ROOT; return o

LAYERS = {1: ('#cfe3d2',) * 3, 2: ('#7cc596', '#7cc596', '#f0a63a'), 3: ('#38a86b', '#6d4424', '#f0a63a'), 4: ('#1c9c60', '#6d4424', '#f0a63a')}
def body(stage):
    parts = []
    for sx, sz in ((.66, 1.32), (1.32, .66)):
        bpy.ops.mesh.primitive_cube_add(size=2); o = bpy.context.object; o.scale = (sx, .52, sz); bpy.ops.object.transform_apply(scale=True)
        b = o.modifiers.new('b', 'BEVEL'); b.width = .32; b.segments = 10; bpy.ops.object.modifier_apply(modifier='b'); parts.append(o)
    a, b = parts; bpy.context.view_layer.objects.active = a
    x = a.modifiers.new('u', 'BOOLEAN'); x.operation = 'UNION'; x.object = b; bpy.ops.object.modifier_apply(modifier='u'); bpy.data.objects.remove(b)
    r = a.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .035; s = a.modifiers.new('l', 'SMOOTH'); s.factor = .5; s.iterations = 26
    top, mid, low = (rgb(c) for c in LAYERS[stage]); m = bpy.data.materials.new('corps'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; p = n['Principled BSDF']
    p.inputs['Coat Weight'].default_value = .3; p.inputs['Coat Roughness'].default_value = .2; p.inputs['Subsurface Weight'].default_value = .06; p.inputs['Subsurface Radius'].default_value = (.2, .15, .08)
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sep.inputs[0])
    def cut(level, amp, freq, phase):   # 1 au-dessus d'une limite ondulée
        w = n.new('ShaderNodeMath'); w.operation = 'MULTIPLY_ADD'; l.new(sep.outputs['X'], w.inputs[0]); w.inputs[1].default_value = freq; w.inputs[2].default_value = phase
        q = n.new('ShaderNodeMath'); q.operation = 'SINE'; l.new(w.outputs[0], q.inputs[0]); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; l.new(q.outputs[0], k.inputs[0]); k.inputs[1].default_value = amp; k.inputs[2].default_value = level
        d = n.new('ShaderNodeMath'); d.operation = 'SUBTRACT'; l.new(sep.outputs['Z'], d.inputs[0]); l.new(k.outputs[0], d.inputs[1]); g = n.new('ShaderNodeMapRange'); l.new(d.outputs[0], g.inputs[0]); g.inputs[1].default_value = -.006; g.inputs[2].default_value = .006; return g.outputs[0]
    def mix(f, lo, hi):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; l.new(f, x.inputs[0])
        for i, v in ((6, lo), (7, hi)):
            if isinstance(v, tuple): x.inputs[i].default_value = v
            else: l.new(v, x.inputs[i])
        return x.outputs[2]
    earth = mid
    if stage >= 3:
        no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9; l.new(tc.outputs['Object'], no.inputs[0]); f = n.new('ShaderNodeMapRange'); l.new(no.outputs[0], f.inputs[0]); f.inputs[1].default_value = .42; f.inputs[2].default_value = .62; earth = mix(f.outputs[0], rgb('#573419'), rgb('#7d5330'))
    c2 = cut(-.26, .05, 4.2, .6); c1 = cut(-.70, .045, 5.0, 2.0)
    l.new(mix(c2, mix(c1, low, earth), top), p.inputs['Base Color'])
    if stage >= 3:   # la terre est mate, le reste est satiné
        band = n.new('ShaderNodeMath'); band.operation = 'SUBTRACT'; l.new(c1, band.inputs[0]); l.new(c2, band.inputs[1]); ro = n.new('ShaderNodeMapRange'); l.new(band.outputs[0], ro.inputs[0]); ro.inputs[3].default_value = .36; ro.inputs[4].default_value = .8; l.new(ro.outputs[0], p.inputs['Roughness'])
    else: p.inputs['Roughness'].default_value = .38
    finish(a, m)
    if stage >= 2:
        F = -.5
        ball((-.3, F, -.93), (.155, .13, .15), mat('#d9382f', .2, .6)); tube([(-.3, F - .05, -.8), (-.29, F - .08, -.74), (-.24, F - .09, -.71)], .018, mat('#3b2413'))
        solid(leafline(.17, .3), .012, mat('#8cc63f'), (.0, F - .03, -1.14), (0, 0, 0), .014)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=(.3, F - .01, -.9)); e = bpy.context.object; e.scale = (.14, .1, .15); finish(e, mat('#fbf1da', .5, .1))
        bpy.ops.mesh.primitive_torus_add(location=(.27, F, -1.17), major_radius=.085, minor_radius=.036, rotation=(math.pi / 2, 0, 0)); finish(bpy.context.object, mat('#ef7a24', .35, .4)); ball((.27, F, -1.17), (.07, .03, .07), mat('#f7a04b'))
        tube([(-.4, F + .03, -1.17), (-.3, F - .02, -1.13), (-.2, F, -1.18)], .032, mat('#fff0b8'))
    if stage >= 3:
        for x, z, s, c in ((-1.02, -.44, .035, '#c08a55'), (-.62, -.52, .045, '#a8784a'), (-.16, -.44, .032, '#d6a873'), (.2, -.55, .04, '#c08a55'), (.66, -.46, .046, '#a8784a'), (1.0, -.5, .034, '#d6a873')): ball((x, -.5, z), s, mat(c, .6, 0))

def leafline(w, h, n=24):
    a = [(w * math.sin(math.pi * t) ** .85 * (1 - .25 * t), h * t) for t in (i / n for i in range(n + 1))]
    return a + [(-x, z) for x, z in reversed(a[1:-1])]
def leaf(p, w, h, tilt, turn, color, vein):
    n, k = 22, 8; v, f = [], []
    for i in range(n + 1):
        t = i / n; half = w * (math.sin(math.pi * min(t, .999)) ** .8) * (1 - .22 * t) + .002
        for j in range(-k, k + 1): s = j / k; v.append((s * half, .22 * h * t * t - .10 * abs(s) * w - .02, h * t))
    r = 2 * k + 1
    for i in range(n):
        for j in range(2 * k): a = i * r + j; f.append((a, a + 1, a + r + 1, a + r))
    me = bpy.data.meshes.new('leaf'); me.from_pydata(v, [], f); o = bpy.data.objects.new('leaf', me); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (0, tilt, turn); finish(o, mat(color, .35, .35, .1))
    x = o.modifiers.new('e', 'SOLIDIFY'); x.thickness = .035; x.offset = 0; y = o.modifiers.new('s', 'SUBSURF'); y.levels = y.render_levels = 1
    c = tube([(0, .22 * h * t * t - .045, h * t) for t in (.02, .3, .6, .93)], .016, mat(vein), [1.2, 1, .8, .4]); kids = [c] + [b for b in ROOT.children if b.name.startswith('Sphere') and b not in SEEN]
    for q in kids: SEEN.add(q); q.parent = o
SEEN = set()
def sprout(stage):
    if stage < 2: return
    g = mat('#147a4c'); z = 1.28; h, w = {2: (.14, 0), 3: (.3, .75), 4: (.42, 1.08)}[stage]
    tube([(0, 0, z - .05), (.015, 0, z + h * .5), (-.01, 0, z + h)], .06, g)
    if stage == 2: ball((-.01, 0, z + h + .04), (.1, .1, .12), mat('#9ccf3f')); return
    SEEN.update(ROOT.children)
    leaf((-.03, .03, z + h - .03), .25 * w, .78 * w, math.radians(-54), .12, '#a4d23f', '#6a9a22'); leaf((.03, .03, z + h - .03), .29 * w, .92 * w, math.radians(52), -.12, '#1a8a56', '#8fd0a4')
    if stage == 4:
        for i in range(5): a = math.radians(90 + 72 * i); ball((math.cos(a) * .125, -.1, z + h + .06 + math.sin(a) * .125), (.095, .05, .095), mat('#ffffff', .45, .1, .15))
        ball((0, -.15, z + h + .06), (.075, .05, .075), mat('#f3b52f', .5))

def face(mood):
    F = -.5; ink = mat('#0d0907', .12, .35, 0); shine = mat('#ffffff', .3, 0, 0, 1.6)
    for s in (-1, 1):
        x = s * .345
        if mood == 'dort': tube([(x - .19, F - .02, .16), (x - .1, F - .045, .08), (x + .1, F - .045, .08), (x + .19, F - .02, .16)], .03, ink)
        elif mood in ('clin', 'rire'): tube([(x - .19, F - .02, .13), (x - .1, F - .045, .29), (x + .1, F - .045, .29), (x + .19, F - .02, .13)], .037, ink)
        else:
            ball((x, F, .2), (.195, .1, .235), ink); ball((x + .06, F - .092, .295), (.062, .02, .068), shine); ball((x - .065, F - .092, .105), (.027, .014, .029), shine)
        ball((s * .74, F + .005, -.015), (.13, .035, .08), mat('#f0957c' if mood != 'dort' else '#e9b9a6', .6, 0, .2))
    if mood == 'dort': tube([(-.075, F - .02, -.05), (0, F - .04, -.085), (.075, F - .02, -.05)], .022, ink); return
    big = 1.18 if mood == 'rire' else 1
    half = [(-.23 * big, 0)] + [(-.23 * big * math.cos(math.pi * t / 20), -.23 * big * math.sin(math.pi * t / 20)) for t in range(1, 20)] + [(.23 * big, 0)]
    solid(half, .012, mat('#5a1712', .4, .3), (0, F - .005, -.04), bevel=.022); ball((0, F - .035, -.04 - .165 * big), (.12 * big, .024, .055 * big), mat('#f0857a', .35, .4, .2))

def arm(side, pose):
    c = mat({1: '#a9c9b1', 2: '#5dad7c'}.get(STAGE, '#12794a')); h = mat({1: '#cfe3d2', 2: '#8fd3a8'}.get(STAGE, '#2fb377')); s = side
    P = {'bas': [(1.16, 0, .06), (1.46, -.02, .04), (1.62, -.05, -.14), (1.6, -.08, -.38)], 'haut': [(1.16, 0, .06), (1.48, -.03, .04), (1.7, -.06, .26), (1.68, -.08, .58)], 'joie': [(1.12, 0, .16), (1.44, -.02, .26), (1.64, -.05, .56), (1.6, -.08, .94)], 'porte': [(1.16, -.1, -.05), (1.44, -.38, -.4), (1.2, -.86, -.8), (.74, -1.04, -.84)]}[pose]
    pts = [(s * x, y, z) for x, y, z in P]; tube(pts, .115, c, [1.05, 1, .95, .9]); x, y, z = pts[-1]; ball((x, y, z + (.05 if pose != 'bas' else -.05)), .185, h)
def legs(pose):
    for s in (-1, 1):
        if pose == 'saut': tube([(s * .3, 0, -1.2), (s * .36, .02, -1.45), (s * .42, .1, -1.6)], .125, mat('#54341b')); ball((s * .44, .0, -1.7), (.23, .31, .13), mat('#0e2f22', .32, .3), (.5, s * -.25, 0))
        else: tube([(s * .3, 0, -1.2), (s * .3, 0, -1.5)], .125, mat('#54341b')); ball((s * .33, -.1, -1.6), (.24, .33, .13), mat('#0e2f22', .32, .3))
def bucket():
    y, z = -1.14, -.98; bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=.42, radius2=.56, depth=.72, location=(0, y, z)); o = bpy.context.object; b = o.modifiers.new('b', 'BEVEL'); b.width = .05; b.segments = 5; finish(o, mat('#c9843f', .5, .2))
    for dz, r in ((.33, .56), (0, .5)): bpy.ops.mesh.primitive_torus_add(location=(0, y, z + dz), major_radius=r, minor_radius=.05, major_segments=72); finish(bpy.context.object, mat('#9a5d25', .5, .2))
    ball((0, y, z + .33), (.52, .52, .16), mat('#54341b', .9, 0, 0)); ball((-.26, y - .2, z + .5), .2, mat('#d9382f', .2, .6)); tube([(-.26, y - .2, z + .68), (-.22, y - .2, z + .8)], .02, mat('#3b2413'))
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=.13, radius2=.03, depth=.5, location=(.24, y - .12, z + .5), rotation=(.25, .5, 0)); finish(bpy.context.object, mat('#ef7a24', .4, .3)); ball((.05, y + .1, z + .52), (.17, .15, .15), mat('#fbf1da', .5, .1)); SEEN.update(ROOT.children); leaf((.02, y - .32, z + .36), .14, .42, -.1, 0, '#8cc63f', '#5d8a1c')
def zzz():
    for x, z, s in ((1.3, 1.0, .34), (1.62, 1.42, .25), (1.86, 1.76, .17)):
        o = s; solid([(-o / 2, o / 2), (o / 2, o / 2), (o / 2, o * .3), (-o * .2, -o * .3), (o / 2, -o * .3), (o / 2, -o / 2), (-o / 2, -o / 2), (-o / 2, -o * .3), (o * .2, o * .3), (-o / 2, o * .3)], .02, mat('#147a4c'), (x, -.1, z), bevel=.012)

POSES = {   # étape, humeur, bras gauche, bras droit, jambes, accessoire
    'dodo': (1, 'dort', 'bas', 'bas', '', 'z'), 'eveil': (2, 'yeux', 'bas', 'bas', '', ''), 'eveil-clin': (2, 'clin', 'bas', 'bas', '', ''), 'germe': (3, 'yeux', 'bas', 'bas', '', ''), 'germe-clin': (3, 'clin', 'bas', 'bas', '', ''),
    'sourire': (4, 'yeux', 'bas', 'bas', '', ''), 'clin': (4, 'clin', 'bas', 'bas', '', ''), 'salut': (4, 'yeux', 'bas', 'haut', '', ''), 'saut': (4, 'rire', 'joie', 'joie', 'saut', ''), 'seau': (4, 'rire', 'porte', 'porte', '', 'seau')}

def scene(size, samples):
    global ROOT
    bpy.ops.wm.read_factory_settings(use_empty=True); _mats.clear(); SEEN.clear(); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.device = 'CPU'; s.cycles.max_bounces = 6
    s.render.resolution_x = s.render.resolution_y = size; s.render.film_transparent = True; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.93, 1, .95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .3
    for p, e, z, c in (((-2.6, -4.6, 7.4), 520, 3.4, (1, .97, .9)), ((5.5, -4.5, 2.2), 85, 4, (.9, 1, .95)), ((2.8, 4.5, 5.5), 420, 2.2, (1, 1, .9)), ((-5, 2.5, 3), 160, 2, (.95, 1, .85))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = z; l.color = c; o = bpy.data.objects.new('l', l); o.location = p; o.rotation_euler = (-Vector(p)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -1.73)); bpy.context.object.is_shadow_catcher = True
    c = bpy.data.cameras.new('c'); c.lens = 96; o = bpy.data.objects.new('c', c); o.location = (0, -13.2, 1.5); t = Vector((0, 0, .3)); o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o
    ROOT = bpy.data.objects.new('kompi', None); s.collection.objects.link(ROOT)

def soften(path):
    import numpy as np
    im = bpy.data.images.load(path); w, h = im.size; a = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
    x = np.linspace(-1, 1, w)[None, :]; y = np.linspace(-1, 1, h)[:, None]      # y vers le haut
    shadow = (a[..., :3].max(-1) < .02) & (a[..., 3] < .97) & (y < -.45); fade = np.clip(1.15 - np.hypot(x / .95, (y + .72) / .27), 0, 1)
    a[..., 3] = np.where((a[..., :3].max(-1) < .02) & (a[..., 3] < .3) & (y >= -.45), 0, a[..., 3])
    a[..., 3] = np.where(shadow, a[..., 3] * .75 * fade, a[..., 3]); im.pixels = a.ravel(); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)

def render(pose, out, size, samples):
    global STAGE
    STAGE, mood, al, ar, lg, extra = POSES[pose]; scene(size, samples); body(STAGE); sprout(STAGE); face(mood); arm(-1, al); arm(1, ar); legs(lg)
    if extra == 'seau': bucket()
    if extra == 'z': zzz()
    ROOT.rotation_euler = (0, math.radians(-4 if pose == 'salut' else 0), math.radians(13)); ROOT.location = (0, 0, .32 if pose == 'saut' else 0)
    if pose == 'saut': ROOT.scale = (.93,) * 3
    # L'ombre au sol est adoucie après le rendu, sans toucher au personnage.
    bpy.context.scene.render.filepath = os.path.join(out, pose + '.png'); bpy.ops.render.render(write_still=True); soften(bpy.context.scene.render.filepath)

if __name__ == '__main__':
    a = sys.argv[1:]; opt = lambda n, d: int(a.pop(a.index(n) + 1)) if n in a else d
    size, samples = opt('--taille', 640), opt('--echantillons', 96); a = [x for x in a if not x.startswith('--')]
    for p in a[1:] or POSES: render(p, os.path.abspath(a[0]), size, samples); print('rendu', p, flush=True)
