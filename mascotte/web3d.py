"""Exporte Kompi en 3D temps réel pour la page d'accueil : python web3d.py kompi.glb
Chaque partie animée (bras, yeux, plante…) devient un objet nommé, avec son propre pivot. Les couches du corps sont colorées par web/src/kompi3d.ts."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
import kompi as D

D.SPHERE, D.TUBE = (20, 12), (3, 5); D.STAGE = 4; D.scene(64, 1)
S = bpy.context.scene
def everything(): return [o for o in bpy.data.objects if o.type in ('MESH', 'CURVE') and o.name not in KEEP]
KEEP = {o.name for o in bpy.data.objects}
def centre(o):
    bpy.context.view_layer.update(); return sum((o.matrix_world @ Vector(c) for c in o.bound_box), Vector()) / 8
def group(name, objs, pivot=(0, 0, 0)):
    """Convertit en maillage, fusionne et place le pivot."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.convert(target='MESH')
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    n = len(o.data.polygons)
    if n > 900 and name != 'corps': m = o.modifiers.new('d', 'DECIMATE'); m.ratio = max(.28, 700 / n); bpy.ops.object.modifier_apply(modifier='d')
    S.cursor.location = pivot; bpy.ops.object.origin_set(type='ORIGIN_CURSOR'); o.name = name; KEEP.add(o.name); return o
def drop(objs):
    for o in objs: bpy.data.objects.remove(o)

D.body(4); parts = everything(); corps = max(parts, key=lambda o: o.dimensions.x)
rest = [o for o in parts if o is not corps]; pebbles = [o for o in rest if centre(o).z > -.6]; food = [o for o in rest if o not in pebbles]
c = group('corps', [corps]); m = c.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 9000 / max(1, len(c.data.polygons) * 2)); bpy.ops.object.modifier_apply(modifier='d')
group('dechets', food, (0, -.45, -1)); group('cailloux', pebbles, (0, -.45, -.5))
D.sprout(2); group('bourgeon', everything(), (0, 0, 1.24))
D.sprout(4); p = everything(); fleur = [o for o in p if o.parent is D.ROOT and centre(o).y < -.05 and centre(o).z > 1.5]; group('fleur', fleur, (0, -.1, 1.76)); group('plante', everything(), (0, 0, 1.24))
D.face('yeux'); p = everything(); joues = [o for o in p if abs(centre(o).x) > .6]; yeux = [o for o in p if o not in joues and centre(o).z > .05]; bouche = [o for o in p if o not in joues and o not in yeux]
group('yeux', yeux, (0, -.5, .2)); group('joues', joues); group('bouche', bouche, (0, -.5, -.04))
D.face('clin'); p = everything(); y = [o for o in p if abs(centre(o).x) < .6 and centre(o).z > .1]; drop([o for o in p if o not in y]); group('clin', y, (0, -.5, .2))
D.face('dort'); p = everything(); j = [o for o in p if abs(centre(o).x) > .6]; drop(j); p = [o for o in p if o not in j]; y = [o for o in p if centre(o).z > .02]; b = [o for o in p if o not in y]; group('dort', y, (0, -.5, .1)); group('petite_bouche', b, (0, -.5, -.06))
for s, n in ((-1, 'bras_g'), (1, 'bras_d')): D.arm(s, 'bas'); group(n, everything(), (s * 1.16, 0, .06))
D.legs(''); group('jambes', everything(), (0, 0, -1.2))
# Déchets organiques qui flottent autour de lui
D.ball((0, 0, 0), (.3, .29, .28), D.mat('#d9382f', .2, .6)); D.tube([(0, 0, .24), (.02, 0, .36), (.08, 0, .44)], .03, D.mat('#3b2413')); group('pomme', everything())
D.SEEN.clear(); D.leaf((0, 0, -.35), .24, .75, 0, 0, '#a4d23f', '#6a9a22'); group('feuille', everything())
D.ball((0, 0, 0), (.21, .21, .28), D.mat('#fbf1da', .5, .1)); group('oeuf', everything())
bpy.ops.mesh.primitive_cone_add(vertices=28, radius1=.17, radius2=.03, depth=.7); D.finish(bpy.context.object, D.mat('#ef7a24', .4, .3)); D.ball((0, 0, -.35), (.17, .17, .07), D.mat('#ef7a24', .4, .3))
for x in (-.07, 0, .07): D.tube([(0, 0, -.36), (x, 0, -.5), (x * 2, 0, -.62)], .03, D.mat('#5d9a2c'))
group('carotte', everything())
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects: o.select_set(o.type == 'MESH' and o.name in KEEP and not o.is_shadow_catcher)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(sys.argv[1]), use_selection=True, export_apply=True, export_texcoords=False, export_yup=True)
print({o.name: len(o.data.polygons) for o in bpy.context.selected_objects})
