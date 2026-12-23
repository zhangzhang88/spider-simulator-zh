"""Bake indirect light and export the level. The sun stays live in the game, so
its direct contribution is left out of both the atlas and the probes."""
import sys, json, time, bpy, numpy as np
sys.path.insert(0, 'blender'); import world
from mathutils import Vector
SIZE, SAMPLES = (int(a) for a in sys.argv[sys.argv.index('--') + 1:][:2])
OUT = world.ROOT / 'public' / 'data'; OUT.mkdir(parents=True, exist_ok=True)
t0 = time.time(); say = lambda *a: print('##', round(time.time() - t0), *a, flush=True)
anchors = world.build(); world.cycles(SAMPLES); sc = bpy.context.scene
sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
WEIGHT = {'table': .85, 'prop': 1, 'back': .22, 'room': .11}
objs = [o for o in sc.objects if o.type == 'MESH' and o['tag'] in WEIGHT]
def select(items):
    bpy.ops.object.select_all(action='DESELECT')
    for o in items: o.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
for o in objs:
    me = o.data
    if len(me.uv_layers) > 1:
        for l in list(me.uv_layers)[1:]: me.uv_layers.remove(l)
    if me.uv_layers: me.uv_layers[0].name = 'UVMap'
    else: me.uv_layers.new(name='UVMap')
    me.uv_layers.new(name='lm'); me.uv_layers.active = me.uv_layers['lm']
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, 'f'); layer = me.uv_layers['lm']; layer.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    tri = np.array([t.loops for t in me.loop_triangles]); a, b, c = uv[tri[:, 0]], uv[tri[:, 1]], uv[tri[:, 2]]
    ua = np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2; wa = sum(p.area for p in me.polygons)
    uv *= (wa / max(ua, 1e-9)) ** .5 * WEIGHT[o['tag']]; layer.data.foreach_set('uv', uv.ravel())
select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=1.6 / SIZE, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
say('packed', len(objs))
image = bpy.data.images.new('atlas', SIZE, SIZE, float_buffer=True, alpha=False)
def aim(materials, img):
    made = []
    for m in materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; made.append((m, n))
    return made
copies = []
for o in objs:
    c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); copies.append(c)
select(copies); bpy.ops.object.join(); bakery = bpy.context.view_layer.objects.active; bakery.name = 'bakery'
for o in objs: o.hide_render = True
bakery.data.uv_layers.active = bakery.data.uv_layers['lm']
nodes = aim({s.material for s in bakery.material_slots}, image)
glow = bpy.data.materials['bulb']; strength = next(n for n in glow.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength']; lit = strength.default_value
background = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1]; sky = background.default_value
def passes(ob, img, margin):
    total = None
    for name, sun, kinds in (('sun bounce', True, {'INDIRECT'}), ('sky, lamps', False, {'DIRECT', 'INDIRECT'})):
        bpy.data.objects['sun'].hide_render = not sun; bpy.data.objects['house'].hide_render = sun
        strength.default_value = 0 if sun else lit; background.default_value = 0 if sun else sky
        select([ob]); assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter=kinds, margin=margin, use_clear=True)
        px = np.empty(img.size[0] * img.size[1] * 4, 'f'); img.pixels.foreach_get(px); total = px if total is None else total + px; say(name)
    return total.reshape(img.size[1], img.size[0], 4)[..., :3]
light = passes(bakery, image, 6); assert np.isfinite(light).all() and light.max() > .05
span = min(2.4, float(np.percentile(light.max(axis=2), 99.8))); say('atlas p50/p99.8/max', np.percentile(light, 50), span, light.max())
c = np.clip(light / span, 0, 1); srgb = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
out = bpy.data.images.new('out', SIZE, SIZE, alpha=False); out.colorspace_settings.name = 'Non-Color'
out.pixels.foreach_set(np.dstack([srgb, np.ones(srgb.shape[:2])]).astype('f').ravel()); out.filepath_raw = str(world.SRC / 'light.png'); out.file_format = 'PNG'; out.save()
for m, n in nodes: m.node_tree.nodes.remove(n)

# ---- six hemispheres at every probe
origin, spacing, counts = (-1.04, .012, -.6), (.08, .08, .08), (27, 12, 16)
axes = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)]
nx, ny, nz = counts; cols = 256; rows = (nx * ny * nz * 6 + cols - 1) // cols; verts, faces, uvs = [], [], []
corner = ((0, 0), (1, 0), (1, 1), (0, 1)); quads = []
for a in axes:
    n = Vector(a); u = n.orthogonal().normalized(); v = n.cross(u); quads.append([(n + u * (2 * i - 1) + v * (2 * j - 1)) * .001 for i, j in corner])
for z in range(nz):
    for y in range(ny):
        for x in range(nx):
            p = Vector((origin[0] + x * spacing[0], -(origin[2] + z * spacing[2]), origin[1] + y * spacing[1]))
            for q in quads:
                r, k = divmod(len(faces), cols); f = len(verts); verts += [p + w for w in q]; faces.append((f, f + 1, f + 2, f + 3)); uvs += [((k + i) / cols, (r + j) / rows) for i, j in corner]
me = bpy.data.meshes.new('probes'); me.from_pydata(verts, [], faces); me.uv_layers.new().data.foreach_set('uv', np.asarray(uvs, 'f').ravel())
ob = bpy.data.objects.new('probes', me); sc.collection.objects.link(ob); white = bpy.data.materials.new('probe'); white.use_nodes = True; me.materials.append(white)
for ch in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter'): setattr(ob, 'visible_' + ch, False)
faces_img = bpy.data.images.new('faces', cols * 2, rows * 2, float_buffer=True, alpha=False); aim([white], faces_img); sc.cycles.samples = 256
rgb = passes(ob, faces_img, 0).reshape(rows, 2, cols, 2, 3).mean(axis=(1, 3)).reshape(-1, 3)[:len(faces)].reshape(nz, ny, nx, 6, 3)
# Probes buried inside a cake see nothing. Fill them from their neighbours.
dead = rgb.max(axis=(3, 4)) < np.percentile(rgb.max(axis=(3, 4)), 50) * .08; say('buried probes', int(dead.sum()), 'of', dead.size)
for _ in range(8):
    if not dead.any(): break
    acc = np.zeros_like(rgb); cnt = np.zeros(dead.shape)
    for ax in range(3):
        for s in (-1, 1):
            ok = np.roll(~dead, s, ax); edge = [slice(None)] * 3; edge[ax] = 0 if s == 1 else -1; ok[tuple(edge)] = False
            acc += np.roll(rgb, s, ax) * ok[..., None, None]; cnt += ok
    fix = dead & (cnt > 0); rgb[fix] = acc[fix] / cnt[fix][:, None, None]; dead &= ~fix
rgb = rgb.reshape(-1, 6, 3); W = np.array([.2126, .7152, .0722]); lum = rgb @ W; delta = rgb[:, ::2] - rgb[:, 1::2]; d = lum[:, ::2] - lum[:, 1::2]
amp = np.linalg.norm(d, axis=1, keepdims=True); unit = d / np.maximum(amp, 1e-6); color = (delta * unit[:, :, None]).sum(axis=1); ambient = np.minimum(rgb[:, ::2], rgb[:, 1::2]).mean(axis=(1, 2))
rng = float(max(amp.max() / 2, color.max() / 2, ambient.max()))
packed = np.concatenate([np.c_[unit * .5 + .5, amp / 2 / rng], np.c_[color / 2 / rng, ambient / rng]]); np.rint(np.clip(packed, 0, 1) * 255).astype('uint8').tofile(OUT / 'probes.bin')
json.dump({'probes': {'origin': origin, 'spacing': spacing, 'counts': counts, 'range': rng}, 'lightRange': span, 'sun': [world.to_sun.x, world.to_sun.z, -world.to_sun.y], 'sunEnergy': world.SUN_ENERGY, 'skyYaw': world.SKY_YAW, 'skyStrength': world.SKY_STRENGTH, 'bulbs': anchors}, open(OUT / 'level.json', 'w'))

# ---- export
bpy.data.objects.remove(bakery); bpy.data.objects.remove(ob)
for o in objs: o.hide_render = False; o.data.uv_layers.active_index = 0; o.data.uv_layers['UVMap'].active_render = True
for key, name in (('cable', 'cables'), ('drop', 'cables2'), ('cap', 'caps'), ('bulb', 'bulbs')):
    group = [o for o in sc.objects if o.type == 'MESH' and o['tag'] == 'light' and o.name.split('.')[0].split(' ')[0] == key]; select(group); bpy.ops.object.join(); bpy.context.view_layer.objects.active.name = name
for o in sc.objects:
    if o.type == 'MESH': o.name = o['tag'] + ':' + o.name
select([o for o in sc.objects if o.type == 'MESH'])
bpy.ops.export_scene.gltf(filepath=str(world.SRC / 'world.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_animations=False, export_image_format='AUTO', export_extras=False)
say('done')
