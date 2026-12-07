"""
HOOPS BATTLE — intro « Cinéma » (Blender 5.x, EEVEE)

Un terrain extérieur de nuit, comme celui de l'Édition I (béton gris, lignes blanches,
raquette rouge). Trois projecteurs s'allument, un ballon rebondit vers la caméra et
saute par-dessus l'objectif. Le titre est posé ensuite en HTML (net, traduisible).

Usage :
  blender -b -P blender/intro_cinema.py -- --tex <dossier textures> --out <dossier frames>
          [--aspect land|port] [--res 1920x1080] [--samples 64] [--frames 10,34,92] [--save scene.blend]

  --frames : rend seulement ces images (tests). Sans --frames : toute l'animation (120 images, 30 i/s).
  --resume : reprend une animation coupée (les images déjà présentes ne sont pas refaites ;
             supprimer d'abord la dernière, souvent à moitié écrite).
"""
import math
import os
import sys
import time

import bpy

# ---------------------------------------------------------------- arguments
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default

TEX = arg('--tex', os.path.join(os.path.dirname(__file__), 'tex'))
OUT = arg('--out', os.path.join(os.path.dirname(__file__), 'frames'))
ASPECT = arg('--aspect', 'land')
RES = arg('--res', '1920x1080' if ASPECT == 'land' else '1080x1920')
SAMPLES = int(arg('--samples', '64'))
FRAMES = arg('--frames')
SAVE = arg('--save')
FPS = 30
END = 120
G = 9.81  # vraie gravité : avec une gravité ralentie, le ballon « flottait » comme un ballon de baudruche

# ---------------------------------------------------------------- scène vide
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, END
scene.render.fps = FPS
prefs = bpy.context.preferences.edit


def try_set(obj, attr, value):
    try:
        setattr(obj, attr, value)
        return True
    except Exception as e:  # API qui bouge selon les versions
        print(f'[intro] {type(obj).__name__}.{attr} ignoré ({e})')
        return False


# ---------------------------------------------------------------- outils matériaux
def new_mat(name):
    m = bpy.data.materials.new(name)
    try_set(m, 'use_nodes', True)
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return m, nt, out


def node(nt, kind, **props):
    n = nt.nodes.new(kind)
    for k, v in props.items():
        try_set(n, k, v)
    return n


def sock(sockets, name, kind=None):
    for s in sockets:
        if s.name == name and (kind is None or s.type == kind):
            return s
    raise KeyError(name)


def link(nt, a, b):
    nt.links.new(a, b)


def math_node(nt, op, a=None, b=None):
    n = node(nt, 'ShaderNodeMath', operation=op)
    for i, v in enumerate((a, b)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            link(nt, v, n.inputs[i])
    return n.outputs[0]


def mix_color(nt, fac, a, b):
    n = node(nt, 'ShaderNodeMix', data_type='RGBA')
    for s, v in ((sock(n.inputs, 'Factor', 'VALUE'), fac), (sock(n.inputs, 'A', 'RGBA'), a), (sock(n.inputs, 'B', 'RGBA'), b)):
        if isinstance(v, (tuple, list)):
            s.default_value = v if len(v) == 4 else (*v, 1)
        elif isinstance(v, (int, float)):
            s.default_value = v
        else:
            link(nt, v, s)
    return sock(n.outputs, 'Result', 'RGBA')


def principled(nt, **inputs):
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    for k, v in inputs.items():
        s = b.inputs[k]
        if isinstance(v, (int, float, tuple, list)):
            s.default_value = v if not isinstance(v, (tuple, list)) or len(v) != 3 else (*v, 1)
        else:
            link(nt, v, s)
    return b


def emission_mat(name, color, strength):
    m, nt, out = new_mat(name)
    e = node(nt, 'ShaderNodeEmission')
    e.inputs['Color'].default_value = (*color, 1)
    e.inputs['Strength'].default_value = strength
    link(nt, e.outputs[0], out.inputs['Surface'])
    return m, e


def flat_mat(name, color, rough=0.6, metal=0.0):
    m, nt, out = new_mat(name)
    b = principled(nt, **{'Base Color': color, 'Roughness': rough, 'Metallic': metal})
    link(nt, b.outputs[0], out.inputs['Surface'])
    return m


def vdot(nt, a, vec):
    """Produit scalaire d'une sortie vecteur avec un vecteur constant."""
    n = node(nt, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    link(nt, a, n.inputs[0])
    n.inputs[1].default_value = tuple(vec)
    return sock(n.outputs, 'Value')


def print_mat(name, image_path, rough=0.5, glow=0.0):
    """Impression (vinyle) avec transparence : logos sur la planche, panneau LED (glow > 0)."""
    m, nt, out = new_mat(name)
    ti = node(nt, 'ShaderNodeTexImage')
    ti.image = bpy.data.images.load(image_path)
    ti.interpolation = 'Cubic'
    bsdf = principled(nt, **{'Roughness': rough})
    link(nt, ti.outputs['Color'], bsdf.inputs['Base Color'])
    if glow:
        link(nt, ti.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = glow
    tr = node(nt, 'ShaderNodeBsdfTransparent')
    ms = node(nt, 'ShaderNodeMixShader')
    link(nt, ti.outputs['Alpha'], ms.inputs['Fac'])
    link(nt, tr.outputs[0], ms.inputs[1])
    link(nt, bsdf.outputs[0], ms.inputs[2])
    link(nt, ms.outputs[0], out.inputs['Surface'])
    try_set(m, 'surface_render_method', 'DITHERED')
    return m


def add(obj_op, name, mat=None, **kw):
    obj_op(**kw)
    o = bpy.context.active_object
    o.name = name
    if mat:
        o.data.materials.append(mat)
    return o


# ---------------------------------------------------------------- monde : ciel de nuit, lueur de la ville
world = bpy.data.worlds.new('Nuit')
scene.world = world
try_set(world, 'use_nodes', True)
wn = world.node_tree
for n in list(wn.nodes):
    wn.nodes.remove(n)
wout = wn.nodes.new('ShaderNodeOutputWorld')
bg = wn.nodes.new('ShaderNodeBackground')
tc = wn.nodes.new('ShaderNodeTexCoord')
sep = wn.nodes.new('ShaderNodeSeparateXYZ')
wn.links.new(tc.outputs['Generated'], sep.inputs[0])
mr = wn.nodes.new('ShaderNodeMapRange')
mr.inputs['From Min'].default_value = -0.02
mr.inputs['From Max'].default_value = 0.35
wn.links.new(sep.outputs['Z'], mr.inputs['Value'])
ramp = wn.nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (0.055, 0.028, 0.02, 1)   # lueur orangée de la ville
ramp.color_ramp.elements[1].color = (0.0025, 0.004, 0.012, 1)  # nuit bleu marine
wn.links.new(mr.outputs[0], ramp.inputs['Fac'])
wn.links.new(ramp.outputs['Color'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = 1.0
wn.links.new(bg.outputs[0], wout.inputs['Surface'])

# ---------------------------------------------------------------- sol : béton + marquages + flaques
court_img = bpy.data.images.load(os.path.join(TEX, 'court.png'))
m_floor, nt, out = new_mat('Beton')
tc = node(nt, 'ShaderNodeTexCoord')
meters = node(nt, 'ShaderNodeMapping')
meters.inputs['Scale'].default_value = (24, 36, 1)
link(nt, tc.outputs['Object'], meters.inputs['Vector'])
M = meters.outputs[0]
noise_big = node(nt, 'ShaderNodeTexNoise')
noise_big.inputs['Scale'].default_value = 0.35
noise_big.inputs['Detail'].default_value = 4
link(nt, M, noise_big.inputs['Vector'])
noise_fine = node(nt, 'ShaderNodeTexNoise')
noise_fine.inputs['Scale'].default_value = 9
noise_fine.inputs['Detail'].default_value = 8
link(nt, M, noise_fine.inputs['Vector'])
concrete = mix_color(nt, noise_fine.outputs['Fac'], (0.085, 0.085, 0.09), (0.16, 0.16, 0.165))
concrete = mix_color(nt, math_node(nt, 'MULTIPLY', noise_big.outputs['Fac'], 0.5), concrete, (0.05, 0.05, 0.055))
img = node(nt, 'ShaderNodeTexImage')
img.image = court_img
img.interpolation = 'Cubic'
link(nt, tc.outputs['UV'], img.inputs['Vector'])
base = mix_color(nt, img.outputs['Alpha'], concrete, img.outputs['Color'])
# flaques : rugosité basse par endroits → reflets des projecteurs
puddle = node(nt, 'ShaderNodeTexNoise')
puddle.inputs['Scale'].default_value = 0.16
puddle.inputs['Detail'].default_value = 3
link(nt, M, puddle.inputs['Vector'])
pr = node(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
link(nt, puddle.outputs['Fac'], pr.inputs['Value'])
pr.inputs['From Min'].default_value = 0.40
pr.inputs['From Max'].default_value = 0.56
pr.inputs['To Min'].default_value = 0.62
pr.inputs['To Max'].default_value = 0.07
rough = math_node(nt, 'ADD', pr.outputs[0], math_node(nt, 'MULTIPLY', noise_fine.outputs['Fac'], 0.12))
bump = node(nt, 'ShaderNodeBump')
bump.inputs['Strength'].default_value = 0.12
link(nt, noise_fine.outputs['Fac'], bump.inputs['Height'])
fb = principled(nt, **{'Base Color': base, 'Roughness': rough, 'Normal': bump.outputs[0]})
link(nt, fb.outputs[0], out.inputs['Surface'])
floor = add(bpy.ops.mesh.primitive_plane_add, 'Sol', m_floor, size=1)
floor.scale = (24, 36, 1)
# au-delà du terrain : sol sombre
ground = add(bpy.ops.mesh.primitive_plane_add, 'SolLoin', flat_mat('Terre', (0.02, 0.02, 0.022), 0.85), size=1, location=(0, 0, -0.01))
ground.scale = (200, 200, 1)

# ---------------------------------------------------------------- bâches noires autour du terrain (comme sur les photos)
tarp = flat_mat('Bache', (0.012, 0.013, 0.015), 0.45)
for (x, y, sx, sy) in [(0, 18.2, 24, 0.05), (-12.2, 4, 0.05, 28), (12.2, 4, 0.05, 28)]:
    o = add(bpy.ops.mesh.primitive_cube_add, 'Bache', tarp, size=1, location=(x, y, 1.2))
    o.scale = (sx, sy, 2.4)

# panneau LED HOOPS BATTLE sur la bâche du fond (lumineux : il se lit à travers la brume)
led = add(bpy.ops.mesh.primitive_plane_add, 'PanneauLED', print_mat('LED', os.path.join(TEX, 'banner.png'), 0.4, float(arg('--led', '2.2'))),
          size=1, location=(0, 18.15, 1.25), rotation=(math.radians(90), 0, 0))
led.scale = (23, 1.1, 1)

# ---------------------------------------------------------------- arbres et palmiers en silhouette
tree_img = bpy.data.images.load(os.path.join(TEX, 'treeline.png'))
m_tree, nt, out = new_mat('Arbres')
ti = node(nt, 'ShaderNodeTexImage')
ti.image = tree_img
tb = principled(nt, **{'Base Color': (0.004, 0.005, 0.006), 'Roughness': 0.9})
tr = node(nt, 'ShaderNodeBsdfTransparent')
ms = node(nt, 'ShaderNodeMixShader')
link(nt, ti.outputs['Alpha'], ms.inputs['Fac'])
link(nt, tr.outputs[0], ms.inputs[1])
link(nt, tb.outputs[0], ms.inputs[2])
link(nt, ms.outputs[0], out.inputs['Surface'])
try_set(m_tree, 'surface_render_method', 'DITHERED')
for (y, w, h, z0, rot) in [(34, 90, 22, -2, 0), (46, 140, 30, -4, 0)]:
    t = add(bpy.ops.mesh.primitive_plane_add, 'Arbres', m_tree, size=1, location=(0, y, z0 + h / 2), rotation=(math.radians(90), 0, 0))
    t.scale = (w, h, 1)

# ---------------------------------------------------------------- lumières de la ville (bokeh au loin)
import random
random.seed(11)
for i in range(70):
    col = random.choice([(1.0, 0.55, 0.2), (1.0, 0.75, 0.45), (0.9, 0.9, 1.0), (1.0, 0.3, 0.25), (0.5, 0.7, 1.0)])
    m, _ = emission_mat(f'Ville{i}', col, random.uniform(3, 14))
    x = random.uniform(-45, 45)
    y = random.uniform(30, 70)
    z = random.uniform(0.6, 7)
    add(bpy.ops.mesh.primitive_uv_sphere_add, 'Ville', m, radius=random.uniform(0.06, 0.16), location=(x, y, z), segments=8, ring_count=6)

# ---------------------------------------------------------------- panier (au fond)
BASKET_Y = 14 - 1.575
steel = flat_mat('Acier', (0.03, 0.03, 0.035), 0.35, 0.8)
pole = add(bpy.ops.mesh.primitive_cylinder_add, 'Poteau', steel, radius=0.11, depth=3.6, location=(0, 15.4, 1.8))
arm = add(bpy.ops.mesh.primitive_cube_add, 'Bras', steel, size=1, location=(0, 14.3, 3.35))
arm.scale = (0.12, 2.2, 0.12)
board_m, nt, out = new_mat('Planche')
bt = principled(nt, **{'Base Color': (0.75, 0.75, 0.74), 'Roughness': 0.35})
link(nt, bt.outputs[0], out.inputs['Surface'])
board = add(bpy.ops.mesh.primitive_cube_add, 'Planche', board_m, size=1, location=(0, 13.2, 2.9 + 0.525))
board.scale = (1.8, 0.04, 1.05)
red_line = flat_mat('Cadre', (0.6, 0.06, 0.07), 0.4)
for (x, z, sx, sz) in [(0, 3.425 + 0.49, 1.74, 0.05), (0, 3.425 - 0.49, 1.74, 0.05), (-0.85, 3.425, 0.05, 1.0), (0.85, 3.425, 0.05, 1.0),
                       (0, 3.05 + 0.45, 0.59, 0.05), (0, 3.05 + 0.025, 0.59, 0.05), (-0.27, 3.05 + 0.24, 0.05, 0.45), (0.27, 3.05 + 0.24, 0.05, 0.45)]:
    o = add(bpy.ops.mesh.primitive_cube_add, 'Cadre', red_line, size=1, location=(x, 13.175, z))
    o.scale = (sx, 0.01, sz)
board_logo = add(bpy.ops.mesh.primitive_plane_add, 'LogoPlanche', print_mat('LogoPlanche', os.path.join(TEX, 'logo.png'), 0.45),
                 size=1, location=(0, 13.168, 3.705), rotation=(math.radians(90), 0, 0))
board_logo.scale = (0.46, 0.35, 1)
rim_m = flat_mat('Cercle', (0.75, 0.16, 0.03), 0.35, 0.6)
rim = add(bpy.ops.mesh.primitive_torus_add, 'Cercle', rim_m, major_radius=0.235, minor_radius=0.011, location=(0, BASKET_Y, 3.05))
net_m = flat_mat('Filet', (0.85, 0.85, 0.82), 0.8)
net = add(bpy.ops.mesh.primitive_cone_add, 'Filet', net_m, vertices=14, radius1=0.235, radius2=0.15, depth=0.42, end_fill_type='NOTHING', location=(0, BASKET_Y, 3.05 - 0.21), rotation=(math.radians(180), 0, 0))
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.subdivide(number_cuts=3)
bpy.ops.object.mode_set(mode='OBJECT')
wf = net.modifiers.new('fil', 'WIREFRAME')
wf.thickness = 0.008

# ---------------------------------------------------------------- projecteurs : mâts + têtes émissives + spots
LIGHTS = [  # position de la tête, cible, image d'allumage
    ((-8.5, 19.0, 9.5), (-1.2, 8.0, 0), 10),
    ((8.5, 19.0, 9.5), (1.2, 8.0, 0), 18),
    ((0.0, 23.0, 12.5), (0, 11.0, 0), 26),
]
WARM = (1.0, 0.86, 0.7)
ENERGY = [float(v) for v in arg('--energy', '9000,9000,12000').split(',')]
spots = []
heads = []


def fcurves_of(idblock):
    """Courbes d'animation d'un ID (API « slotted actions » de Blender 4.4+ ou ancienne API)."""
    ad = idblock.animation_data
    if not ad or not ad.action:
        return []
    act = ad.action
    try:
        return list(act.fcurves)
    except Exception:
        pass
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                out += list(cb.fcurves)
    return out


def set_interp(idblock, interp):
    for fc in fcurves_of(idblock):
        for kp in fc.keyframe_points:
            kp.interpolation = interp


def keyframe_flicker(target, path, frame_on, value, setter, owner):
    """Allumage d'un projecteur : clignote 4 images puis reste allumé."""
    seq = [(1, 0.0), (frame_on - 1, 0.0), (frame_on, 1.0), (frame_on + 1, 0.12), (frame_on + 2, 1.0), (frame_on + 3, 0.5), (frame_on + 4, 1.0)]
    for f, k in seq:
        setter(value * k)
        target.keyframe_insert(path, frame=f)
    set_interp(owner, 'CONSTANT')


for i, (pos, tgt, f_on) in enumerate(LIGHTS):
    x, y, z = pos
    mast = add(bpy.ops.mesh.primitive_cylinder_add, f'Mat{i}', steel, radius=0.12, depth=z, location=(x, y + 0.4, z / 2))
    head_body = add(bpy.ops.mesh.primitive_cube_add, f'Tete{i}', steel, size=1, location=(x, y, z))
    head_body.scale = (2.0, 0.25, 1.0)
    hm, em = emission_mat(f'Lampe{i}', WARM, 0.0)
    for cx in (-0.62, 0.0, 0.62):
        for cz in (-0.24, 0.24):
            lamp = add(bpy.ops.mesh.primitive_plane_add, f'Lampe{i}', hm, size=0.46, location=(x + cx, y - 0.14, z + cz), rotation=(math.radians(90), 0, 0))
    keyframe_flicker(em.inputs['Strength'], 'default_value', f_on, 28.0, lambda v, s=em.inputs['Strength']: setattr(s, 'default_value', v), hm.node_tree)
    heads.append(head_body)

    ld = bpy.data.lights.new(f'Spot{i}', 'SPOT')
    ld.color = WARM
    ld.spot_size = math.radians(58)
    ld.spot_blend = 0.6
    try_set(ld, 'shadow_soft_size', 0.6)
    try_set(ld, 'volume_factor', 1.0)
    lo = bpy.data.objects.new(f'Spot{i}', ld)
    scene.collection.objects.link(lo)
    lo.location = (x, y - 0.3, z - 0.1)
    d = (tgt[0] - x, tgt[1] - y, tgt[2] - z)
    # oriente le spot (axe -Z) vers la cible
    import mathutils
    lo.rotation_euler = mathutils.Vector(d).to_track_quat('-Z', 'Y').to_euler()
    keyframe_flicker(ld, 'energy', f_on, ENERGY[i], lambda v, l=ld: setattr(l, 'energy', v), ld)
    spots.append(lo)

# 4e projecteur, derrière la caméra (hors champ) : éclaire le ballon et le sol de face
back = bpy.data.lights.new('Contre', 'SPOT')
back.color = WARM
back.spot_size = math.radians(70)
back.spot_blend = 0.7
try_set(back, 'shadow_soft_size', 0.8)
try_set(back, 'volume_factor', 0.6)
bo = bpy.data.objects.new('Contre', back)
scene.collection.objects.link(bo)
bo.location = (-7.0, -6.0, 9.0)
import mathutils
bo.rotation_euler = mathutils.Vector((7.0, 14.0, -9.0)).to_track_quat('-Z', 'Y').to_euler()
keyframe_flicker(back, 'energy', 30, float(arg('--back', '5000')), lambda v, l=back: setattr(l, 'energy', v), back)

# lumière d'appoint très faible (on devine le terrain avant l'allumage)
fill = bpy.data.lights.new('Lune', 'SUN')
fill.energy = 0.025
fill.color = (0.55, 0.65, 1.0)
fo = bpy.data.objects.new('Lune', fill)
scene.collection.objects.link(fo)
fo.rotation_euler = (math.radians(55), 0, math.radians(30))

# ---------------------------------------------------------------- brume (faisceaux visibles)
m_fog, nt, out = new_mat('Brume')
pv = node(nt, 'ShaderNodeVolumePrincipled')
pv.inputs['Density'].default_value = float(arg('--fog', '0.0045'))
pv.inputs['Anisotropy'].default_value = 0.68
pv.inputs['Color'].default_value = (0.9, 0.9, 0.95, 1)
link(nt, pv.outputs[0], out.inputs['Volume'])
fog = add(bpy.ops.mesh.primitive_cube_add, 'Brume', m_fog, size=1, location=(0, 6, 7))
fog.scale = (40, 40, 14)

# ---------------------------------------------------------------- ballon
R = 0.12
m_ball, nt, out = new_mat('Ballon')
tc = node(nt, 'ShaderNodeTexCoord')
# le motif (coutures + logo) tourne avec ce nœud : réglé plus bas pour que le logo
# soit face à la caméra, à l'endroit, quand le ballon s'arrête
ball_map = node(nt, 'ShaderNodeMapping', vector_type='POINT')
link(nt, tc.outputs['Object'], ball_map.inputs['Vector'])
PCOORD = ball_map.outputs[0]
sx = node(nt, 'ShaderNodeSeparateXYZ')
link(nt, PCOORD, sx.inputs[0])
X, Y, Z = sx.outputs['X'], sx.outputs['Y'], sx.outputs['Z']
s1 = math_node(nt, 'ABSOLUTE', Z)
s2 = math_node(nt, 'ABSOLUTE', X)
curve = math_node(nt, 'ADD', math_node(nt, 'MULTIPLY', math_node(nt, 'SUBTRACT', math_node(nt, 'MULTIPLY', X, X), math_node(nt, 'MULTIPLY', Z, Z)), 0.28), 0.64)
s3 = math_node(nt, 'ABSOLUTE', math_node(nt, 'SUBTRACT', math_node(nt, 'ABSOLUTE', Y), curve))
seam = math_node(nt, 'MINIMUM', math_node(nt, 'MINIMUM', s1, s2), s3)
sm = node(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
link(nt, seam, sm.inputs['Value'])
sm.inputs['From Min'].default_value = 0.014
sm.inputs['From Max'].default_value = 0.026
sm.inputs['To Min'].default_value = 1.0
sm.inputs['To Max'].default_value = 0.0
seam_mask = sm.outputs[0]
vor = node(nt, 'ShaderNodeTexVoronoi', feature='F1')
vor.inputs['Scale'].default_value = 95
link(nt, tc.outputs['Object'], vor.inputs['Vector'])
nz = node(nt, 'ShaderNodeTexNoise')
nz.inputs['Scale'].default_value = 6
link(nt, tc.outputs['Object'], nz.inputs['Vector'])
leather = mix_color(nt, nz.outputs['Fac'], (0.48, 0.12, 0.025), (0.62, 0.17, 0.035))
color = mix_color(nt, seam_mask, leather, (0.012, 0.01, 0.01))
# logo imprimé au centre de deux panneaux opposés (comme sur un vrai ballon), projection « à plat » sur la sphère
PANEL = (0.7071, 0.0, 0.7071)      # centre du panneau principal, dans le repère du motif
P_UP = (0.0, 1.0, 0.0)
P_RIGHT = (0.7071, 0.0, -0.7071)   # P_RIGHT × P_UP = PANEL
HALF = 0.56                        # demi-largeur du logo (radians, ≈ 32°)
logo_img = bpy.data.images.load(os.path.join(TEX, 'logo.png'))
LOGO_AR = logo_img.size[0] / logo_img.size[1]
def arc_coord(dotv, half):
    c = math_node(nt, 'MINIMUM', math_node(nt, 'MAXIMUM', dotv, -0.999), 0.999)
    return math_node(nt, 'ADD', math_node(nt, 'DIVIDE', math_node(nt, 'ARCSINE', c), 2 * half), 0.5)
def logo_layer(panel, up, right):
    lu = arc_coord(vdot(nt, PCOORD, right), HALF)
    lv = arc_coord(vdot(nt, PCOORD, up), HALF / LOGO_AR)
    cxyz = node(nt, 'ShaderNodeCombineXYZ')
    link(nt, lu, cxyz.inputs['X'])
    link(nt, lv, cxyz.inputs['Y'])
    tex = node(nt, 'ShaderNodeTexImage', extension='CLIP')
    tex.image = logo_img
    tex.interpolation = 'Cubic'
    link(nt, cxyz.outputs[0], tex.inputs['Vector'])
    front = math_node(nt, 'GREATER_THAN', vdot(nt, PCOORD, panel), 0.2)
    alpha = math_node(nt, 'MULTIPLY', math_node(nt, 'MULTIPLY', tex.outputs['Alpha'], front), 0.96)
    # encre posée sur le cuir : on garde un peu du grain du cuir
    return alpha, mix_color(nt, 0.1, tex.outputs['Color'], leather)
logo_a, ink = logo_layer(PANEL, P_UP, P_RIGHT)
logo_b, ink_b = logo_layer(tuple(-v for v in PANEL), P_UP, tuple(-v for v in P_RIGHT))
color = mix_color(nt, logo_a, color, ink)
color = mix_color(nt, logo_b, color, ink_b)
seam_mask = math_node(nt, 'MULTIPLY', seam_mask, math_node(nt, 'SUBTRACT', 1.0, math_node(nt, 'MAXIMUM', logo_a, logo_b)))
height = math_node(nt, 'SUBTRACT', math_node(nt, 'MULTIPLY', vor.outputs['Distance'], 0.35), seam_mask)
bb = node(nt, 'ShaderNodeBump')
bb.inputs['Strength'].default_value = 0.45
bb.inputs['Distance'].default_value = 0.02
link(nt, height, bb.inputs['Height'])
bsdf = principled(nt, **{'Base Color': color, 'Roughness': 0.52, 'Normal': bb.outputs[0]})
try_set(bsdf.inputs['Specular IOR Level'], 'default_value', 0.45)
link(nt, bsdf.outputs[0], out.inputs['Surface'])
ball = add(bpy.ops.mesh.primitive_uv_sphere_add, 'Ballon', m_ball, radius=1, segments=64, ring_count=32)
bpy.ops.object.shade_smooth()
ball.scale = (R, R, R)

# trajectoire : le ballon tombe du panier dans le noir, rebondit vers la caméra
# en rebonds de plus en plus courts, puis roule et s'arrête au premier plan.
F_B1, F_REST = 34, 112            # premier rebond, arrêt
Y_B1, Y_REST = 12.65, 4.95        # positions (m) correspondantes
# rebonds physiques : chacun dure E fois le précédent (coefficient de restitution d'un vrai ballon ≈ 0,7–0,75),
# jusqu'à ce qu'il soit trop petit pour se voir ; ensuite le ballon roule.
E = 0.70
DURS = [24.0]
while DURS[-1] * E >= 3.0:
    DURS.append(DURS[-1] * E)
EXP = 1.6                         # décélération (ease-out)
VY0 = (Y_B1 - Y_REST) * EXP / ((F_REST - F_B1) / FPS)  # vitesse au 1er rebond (m/s)
V_IN = G * DURS[0] / FPS / 2 / E  # vitesse verticale à l'impact du 1er rebond (cohérente avec le rebond)


def ball_y(f):
    if f < F_B1:
        return Y_B1 + VY0 * (F_B1 - f) / FPS
    u = min(1.0, (f - F_B1) / (F_REST - F_B1))
    return Y_B1 - (Y_B1 - Y_REST) * (1 - (1 - u) ** EXP)


def ball_state(f):
    """Position (x, y, z) du ballon à l'image f (temps continu)."""
    y = ball_y(f)
    x = 0.12 - 0.7 * max(0.0, (y - 4.6) / 12.0)
    if f < F_B1:
        tau = (F_B1 - f) / FPS
        return x, y, R + V_IN * tau - (G / 2) * tau * tau
    t0 = F_B1
    for d in DURS:
        if f < t0 + d:
            T = d / FPS
            v = G * T / 2
            tt = (f - t0) / FPS
            return x, y, R + v * tt - (G / 2) * tt * tt
        t0 += d
    return x, y, R


bounce_frames = [F_B1]
for d in DURS:
    bounce_frames.append(bounce_frames[-1] + d)
prefs.keyframe_new_interpolation_type = 'LINEAR'
for f in range(1, END + 1):
    x, y, z = ball_state(f)
    near = min(abs(f - bf) for bf in bounce_frames[:3])
    ball.location = (x, y, max(z, R * (0.92 if near < 0.5 else 1.0)))
    ball.keyframe_insert('location', frame=f)
    # rotation : le ballon roule sur un axe fixe, perpendiculaire à sa course (plus de tangage),
    # à 80 % du roulement parfait (un ballon qui rebondit glisse un peu) ; il s'arrête avec lui
    roll = (Y_B1 + 6.0 - y) / R * 0.8
    ball.rotation_euler = (-roll, 0.0, 0.06)
    ball.keyframe_insert('rotation_euler', frame=f)
    near = min(abs(f - bf) for bf in bounce_frames[:3])
    sq = 0.92 if near < 0.5 else (0.975 if near < 1.2 else 1.0)
    ball.scale = (R * (2 - sq) ** 0.5, R * (2 - sq) ** 0.5, R * sq)
    ball.keyframe_insert('scale', frame=f)

# ---------------------------------------------------------------- caméra (au ras du sol)
cam_d = bpy.data.cameras.new('Camera')
cam = bpy.data.objects.new('Camera', cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam_d.lens = 20 if ASPECT == 'land' else 15
cam_d.sensor_width = 36
cam_d.clip_start = 0.02
cam_d.clip_end = 400
aim = bpy.data.objects.new('Visee', None)
scene.collection.objects.link(aim)
tt = cam.constraints.new('TRACK_TO')
tt.target = aim
tt.track_axis = 'TRACK_NEGATIVE_Z'
tt.up_axis = 'UP_Y'
for f, cy, cz, az in [(1, 3.3, 0.12, 3.0), (70, 3.55, 0.14, 2.9), (END, 3.85, 0.2, 1.75)]:
    cam.location = (0.3, cy, cz)
    cam.keyframe_insert('location', frame=f)
    aim.location = (0.0, 12.4, az if ASPECT == 'land' else az + 1.9)
    aim.keyframe_insert('location', frame=f)
for idb in (cam, aim):
    for fc in fcurves_of(idb):
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            try:
                kp.easing = 'EASE_IN_OUT'
            except Exception:
                pass

# mise au point : sur le ballon (le panier et les projecteurs deviennent un bokeh à la fin)
focus = bpy.data.objects.new('Focus', None)
scene.collection.objects.link(focus)
for f in range(1, END + 1):
    x, y, z = ball_state(f)
    focus.location = (x, y, z)
    focus.keyframe_insert('location', frame=f)
cam_d.dof.use_dof = True
cam_d.dof.focus_object = focus
cam_d.dof.aperture_fstop = 1.2

# ---------------------------------------------------------------- logo du ballon face caméra à l'arrêt
from mathutils import Matrix, Vector
scene.frame_set(END)
bpy.context.view_layer.update()
rest_rot = ball.matrix_world.to_3x3().normalized()
cam_rot = cam.matrix_world.to_3x3().normalized()
inv = rest_rot.inverted()
d_l = (inv @ (cam.matrix_world.translation - ball.matrix_world.translation)).normalized()
r_l = inv @ (cam_rot @ Vector((1, 0, 0)))
r_l = (r_l - d_l * r_l.dot(d_l)).normalized()
u_l = d_l.cross(r_l).normalized()
F_view = Matrix((r_l, u_l, d_l)).transposed()           # colonnes : droite, haut, vers la caméra
F_pat = Matrix((Vector(P_RIGHT), Vector(P_UP), Vector(PANEL))).transposed()
M = F_pat @ F_view.transposed()
ball_map.inputs['Rotation'].default_value = M.to_euler('XYZ')

# --dump fichier.json : où se trouve le ballon à la dernière image (pour le ballon 3D temps réel du site)
DUMP = arg('--dump')
if DUMP:
    import json
    from bpy_extras.object_utils import world_to_camera_view
    w0, h0 = (int(v) for v in RES.split('x'))
    scene.render.resolution_x, scene.render.resolution_y = w0, h0
    c = ball.matrix_world.translation.copy()
    right = cam.matrix_world.to_3x3() @ Vector((1, 0, 0))
    up = cam.matrix_world.to_3x3() @ Vector((0, 1, 0))
    p0 = world_to_camera_view(scene, cam, c)
    pr = world_to_camera_view(scene, cam, c + right.normalized() * R)
    pt = world_to_camera_view(scene, cam, c + up.normalized() * R)
    pg = world_to_camera_view(scene, cam, Vector((c.x, c.y, 0.0)))
    data = {
        'aspect': ASPECT, 'width': w0, 'height': h0,
        # coordonnées en fraction de l'image, origine en haut à gauche
        'x': p0.x, 'y': 1 - p0.y,
        'rx': abs(pr.x - p0.x), 'ry': abs(pt.y - p0.y),
        'groundY': 1 - pg.y,
        'distance': (cam.matrix_world.translation - c).length,
    }
    # le cercle du panier (pour viser depuis l'accueil) : centre, bords gauche/droite, avant/arrière
    rc = Vector((0.0, BASKET_Y, 3.05))
    q = {k: world_to_camera_view(scene, cam, v) for k, v in {
        'c': rc, 'l': rc + Vector((-0.235, 0, 0)), 'r': rc + Vector((0.235, 0, 0)),
        'f': rc + Vector((0, -0.235, 0)), 'b': rc + Vector((0, 0.235, 0)), 'n': rc + Vector((0, 0, -0.42)),
    }.items()}
    data['rim'] = {
        'x': q['c'].x, 'y': 1 - q['c'].y, 'left': q['l'].x, 'right': q['r'].x,
        'front': 1 - q['f'].y, 'back': 1 - q['b'].y, 'netBottom': 1 - q['n'].y,
        'distance': (cam.matrix_world.translation - rc).length,
    }
    with open(DUMP, 'w') as fh:
        json.dump(data, fh, indent=2)
    print('[intro] dump', data)
    if '--dump-only' in argv:
        sys.exit(0)

# --noball : la même scène sans le ballon (fond de l'accueil, le ballon y est en 3D temps réel)
if '--noball' in argv:
    ball.hide_render = True
scene.frame_set(1)

# ---------------------------------------------------------------- rendu
scene.render.engine = 'BLENDER_EEVEE'
ee = scene.eevee
try_set(ee, 'taa_render_samples', SAMPLES)
try_set(ee, 'use_raytracing', False)
try_set(ee, 'volumetric_tile_size', arg('--tile', '8'))
try_set(ee, 'volumetric_samples', 64)
try_set(ee, 'volumetric_start', 0.05)
try_set(ee, 'volumetric_end', 70)
try_set(ee, 'volumetric_shadow_samples', 32)
try_set(ee, 'use_volumetric_shadows', True)
try_set(ee, 'use_shadows', True)
try_set(ee, 'shadow_ray_count', 1)
try_set(ee, 'shadow_step_count', 8)
try_set(ee, 'use_gtao', True)
scene.render.use_motion_blur = True
try_set(scene.render, 'motion_blur_shutter', 0.45)
try_set(ee, 'motion_blur_steps', 2)
try_set(scene.view_settings, 'view_transform', 'AgX')
if not try_set(scene.view_settings, 'look', 'AgX - Punchy'):
    try_set(scene.view_settings, 'look', 'Punchy')
scene.view_settings.exposure = float(arg('--exposure', '0'))

w, h = (int(v) for v in RES.split('x'))
scene.render.resolution_x, scene.render.resolution_y = w, h
scene.render.resolution_percentage = 100
try_set(scene.render.image_settings, 'media_type', 'IMAGE')
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 15
os.makedirs(OUT, exist_ok=True)
scene.render.filepath = os.path.join(OUT, '')

if SAVE:
    bpy.ops.wm.save_as_mainfile(filepath=SAVE)

if FRAMES:
    for f in [int(v) for v in FRAMES.split(',')]:
        scene.frame_set(f)
        scene.render.filepath = os.path.join(OUT, f'test_{f:04d}.png')
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        print(f'[intro] image {f} OK ({time.time() - t0:.1f} s)')
else:
    # --resume : garde les images déjà rendues (reprise après une coupure)
    if '--resume' in argv:
        scene.render.use_overwrite = False
    bpy.ops.render.render(animation=True)
print('[intro] terminé')
