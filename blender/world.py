"""Build the breakfast table. Blender is x right, y toward the window, z up,
in metres with the table top at z = 0. Three.js (x,y,z) is Blender (x,-z,y)."""
import bpy, bmesh, math, json, random
from pathlib import Path
from mathutils import Vector, Matrix, Euler

ROOT = Path.cwd(); SRC = ROOT / 'assets-src'
SUN_ELEVATION, SUN_AZIMUTH = math.radians(27), math.radians(24)   # azimuth: left of straight out the window
SUN_ENERGY = 14.0
to_sun = Vector((-math.sin(SUN_AZIMUTH) * math.cos(SUN_ELEVATION), math.cos(SUN_AZIMUTH) * math.cos(SUN_ELEVATION), math.sin(SUN_ELEVATION)))
random.seed(4)

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    lib = {}

    def principled(m): return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')

    def load(name):
        """Import once. Returns {part name: (mesh, matrix)}."""
        if name in lib: return lib[name]
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(SRC / 'models' / name / 'model.glb'))
        bpy.context.view_layer.update()
        new = [o for o in bpy.data.objects if o not in before]
        lib[name] = {o.name: (o.data, o.matrix_world.copy()) for o in new if o.type == 'MESH'}
        for o in new: bpy.data.objects.remove(o)
        return lib[name]

    def put(name, at, rot=0, parts=None, tilt=(0, 0), scale=1, tag='prop', label=None, drop=True):
        """Join the chosen parts, centre on the floor and place."""
        source = load(name)
        chosen = [v for k, v in source.items() if parts is None or any(p == k.split('.')[0] or p == k for p in parts)]
        assert chosen, (name, list(source))
        objs = []
        for mesh, mat in chosen:
            o = bpy.data.objects.new(label or name, mesh.copy()); o.data.transform(mat); sc.collection.objects.link(o); objs.append(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        # Clock glass is a blended pane. Take it out so the dial reads.
        glass = [i for i, m in enumerate(o.data.materials) if m and 'glass' in m.name.lower()]
        if glass:
            bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in glass], context='FACES'); bm.to_mesh(o.data); bm.free()
        vs = [v.co for v in o.data.vertices]
        lo = Vector(map(min, zip(*vs))); hi = Vector(map(max, zip(*vs)))
        o.data.transform(Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
        turn = Matrix.Rotation(math.radians(rot), 4, 'Z') @ Euler((math.radians(tilt[0]), math.radians(tilt[1]), 0)).to_matrix().to_4x4()
        o.data.transform(turn @ Matrix.Scale(scale, 4))
        if drop:
            low = min(v.co.z for v in o.data.vertices)
            o.data.transform(Matrix.Translation((0, 0, -low)))
        o.data.transform(Matrix.Translation(at))
        o['tag'] = tag
        return o

    def material(name, color=(.8, .8, .8), rough=.6, tex=None, metal=0, emit=None):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = principled(m); nt = m.node_tree
        b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
        if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
        if tex:
            d = SRC / 'tex' / tex
            def img(f, data):
                n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(str(d / f), check_existing=True)
                if data: n.image.colorspace_settings.name = 'Non-Color'
                return n
            nt.links.new(img('Diffuse.jpg', False).outputs[0], b.inputs['Base Color'])
            sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(img('arm.jpg', True).outputs[0], sep.inputs[0])
            nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
            nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img('nor_gl.jpg', True).outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
        return m

    def box(name, lo, hi, mat, tile=None, bevel=0, tag='room'):
        me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = Vector([lo[i] + (v.co[i] + .5) * (hi[i] - lo[i]) for i in range(3)])
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=4, profile=.6, affect='EDGES')
        uv = bm.loops.layers.uv.new('UVMap'); s = tile or 1
        for f in bm.faces:
            n = f.normal; a = max(range(3), key=lambda i: abs(n[i])); u, w = [(1, 2), (0, 2), (0, 1)][a]
            for l in f.loops: l[uv].uv = (l.vert.co[u] / s, l.vert.co[w] / s)
            f.smooth = bool(bevel)
        bm.to_mesh(me); bm.free(); me.materials.append(mat)
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o['tag'] = tag
        return o

    # ---------------------------------------------------------------- room
    wood = material('table wood', tex='wood_table_worn'); plaster = material('plaster', tex='yellow_plaster')
    floor = material('floor', tex='oak_veneer_01'); paint = material('window paint', (.83, .81, .76), .45)
    box('table', (-.86, -.48, -.035), (.86, .48, 0), wood, tile=.55, bevel=.004, tag='table')
    for x in (-.76, .76):
        for y in (-.39, .39): box('leg', (x - .035, y - .035, -.76), (x + .035, y + .035, -.036), wood, tile=1.35, bevel=.003)
    W, B, F, L, H = 1.75, 1.02, -2.3, -.76, 1.7   # half width, window wall, far wall, floor, ceiling
    wx0, wx1, wz0, wz1 = -1.02, .92, -.02, 1.22      # window opening
    box('floor', (-W, F, L - .05), (W, B, L), floor, tile=1.83)
    box('ceiling', (-W, F, H), (W, B, H + .05), paint)
    box('wall left', (-W - .05, F, L), (-W, B, H), plaster, tile=2); box('wall right', (W, F, L), (W + .05, B, H), plaster, tile=2)
    box('wall far', (-W, F - .05, L), (W, F, H), plaster, tile=2)
    for n, a, b in [('a', (-W, L), (wx0, H)), ('b', (wx1, L), (W, H)), ('c', (wx0, L), (wx1, wz0)), ('d', (wx0, wz1), (wx1, H))]:
        box('wall window ' + n, (a[0], B, a[1]), (b[0], B + .16, b[1]), plaster, tile=2)
    box('sill', (wx0 - .05, B - .07, wz0 - .03), (wx1 + .05, B + .14, wz0), paint, bevel=.004)
    y0, y1 = B + .05, B + .085
    for x in (wx0 + .02, (wx0 + wx1) / 2 - .33, (wx0 + wx1) / 2 + .33, wx1 - .02): box('stile', (x - .02, y0, wz0), (x + .02, y1, wz1), paint, bevel=.003)
    for z in (wz0 + .02, .66, wz1 - .02): box('rail', (wx0, y0 + .002, z - .016), (wx1, y1 - .002, z + .016), paint, bevel=.003)

    # curtains
    linen = material('linen', (.86, .80, .70), .9)
    for side, x0, x1 in (('l', wx0 - .16, wx0 + .17), ('r', wx1 - .17, wx1 + .16)):
        me = bpy.data.meshes.new('curtain'); bm = bmesh.new(); nx, nz = 90, 24; grid = []
        for j in range(nz + 1):
            z = -.62 + j / nz * 2.02; row = []
            for i in range(nx + 1):
                t = i / nx; fold = math.sin(t * 31 + math.sin(j * .3) * .3) * .02 * (1.15 - .4 * j / nz) + math.sin(t * 12.3) * .009
                row.append(bm.verts.new((x0 + t * (x1 - x0), B - .095 + fold, z)))
            grid.append(row)
        uv = bm.loops.layers.uv.new('UVMap')
        for j in range(nz):
            for i in range(nx):
                f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])); f.smooth = True
                for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[uv].uv = (a / nx, b / nz)
        bm.to_mesh(me); bm.free(); me.materials.append(linen)
        o = bpy.data.objects.new('curtain ' + side, me); sc.collection.objects.link(o); o['tag'] = 'room'

    # ---------------------------------------------------------------- breakfast
    put('wooden_cutting_board', (-.03, .1, 0), 8)
    put('carrot_cake', (-.07, .1, .0385), 20)
    books = ['book_encyclopedia_set_01_book%02d' % i for i in (1, 13, 15, 17, 14)]
    z = 0
    for i, b in enumerate(books):
        o = put('book_encyclopedia_set_01', (-.61 + .008 * math.sin(i * 2.3), .2 + .006 * math.cos(i * 1.7), z), [4, -9, 12, -3, 17][i], [b], tilt=(0, 90), label='book')
        z = max(v.co.z for v in o.data.vertices)
    put('alarm_clock_01', (-.6, .21, z - .0005), 24)
    T = 'tea_set_01_'
    put('tea_set_01', (.40, .17, 0), -38, [T + 'teapot_01', T + 'teapot_01_lid'], label='teapot')
    put('tea_set_01', (.205, -.13, 0), 0, [T + 'saucer_circular_03'], label='saucer'); put('tea_set_01', (.205, -.13, .0075), 215, [T + 'cup_small_01'], label='cup')
    put('tea_set_01', (-.40, -.30, 0), 0, [T + 'saucer_circular_04'], label='saucer'); put('tea_set_01', (-.40, -.30, .0075), 40, [T + 'cup_small_02'], label='cup')
    put('tea_set_01', (.40, -.05, 0), 80, [T + 'sugar_cup_01', T + 'sugar_cup_01_lid'], label='sugar')
    put('tea_set_01', (-.07, -.32, 0), 12, [T + 'plate_large_square_01'], label='plate')
    put('croissant', (-.075, -.315, .012), 28)
    put('wicker_basket_01', (.62, -.26, 0), 14)
    for at, r, t in (((.56, -.30, .018), 70, (0, 8)), ((.67, -.25, .02), 100, (6, 0)), ((.615, -.24, .068), 24, (0, -9))): put('croissant', at, r, tilt=t, drop=False)
    put('brass_candleholders', (.17, .375, 0), 12, ['brass_candleholder_02'], label='candles')
    put('brass_candleholders', (-.30, .37, 0), 0, ['brass_candleholder_01'], label='candle')
    put('ceramic_vase_02', (.73, .32, 0), 30)
    put('wooden_bowl_01', (-.68, -.2, 0), 60)
    for at, r, t, n in (((-.73, -.17, .035), 30, (14, 5), 'food_apple_01'), ((-.65, -.26, .034), 120, (-20, 8), 'food_apple_01'), ((-.625, -.155, .036), 0, (12, 30), 'food_pomegranate_01'), ((-.69, -.2, .098), 77, (24, -14), 'food_kiwi_01')): put(n, at, r, tilt=t, drop=False)
    put('food_apple_01', (-.235, -.17, 0), 200); put('lemon', (.045, -.12, 0), 35, tilt=(90, 0)); put('lemon', (.33, -.34, 0), 160, tilt=(84, 0))
    put('food_kiwi_01', (.28, -.40, 0), 70, tilt=(90, 0)); put('food_pomegranate_01', (-.27, .19, 0), 15)
    put('jug_01', (.60, .06, 0), 150); put('wooden_spoon', (.10, -.24, 0), 62)
    put('potted_plant_04', (.44, .985, -.02), 0, tag='back'); put('vintage_electric_kettle', (-.62, .985, -.02), 200, tag='back')
    # things on the walls, always out of focus
    put('painted_wooden_shelves', (-1.52, -.4, .12), 90, tag='back'); put('wall_clock', (1.735, -.35, .75), -90, tag='back', drop=False)
    put('pot_enamel_01', (-1.5, -.4, 1.13), 30, tag='back'); put('brass_pan_01', (1.71, -1.0, .55), 0, tilt=(90, 90), tag='back', drop=False)

    # ---------------------------------------------------------------- fairy lights
    cable = material('cable', (.03, .045, .03), .6); cap = material('cap', (.55, .36, .14), .35, metal=1)
    glow = material('bulb', (1, .8, .5), .2, emit=((1, .52, .18), 9))
    anchors = []
    def tube(pts, r, mat, name, tag, sides=8):
        me = bpy.data.meshes.new(name); bm = bmesh.new(); rings = []
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = d.cross(Vector((0, 0, 1)));
            a = (a if a.length > .01 else Vector((1, 0, 0))).normalized(); b = d.cross(a)
            rings.append([bm.verts.new(p + (a * math.cos(k * math.tau / sides) + b * math.sin(k * math.tau / sides)) * r) for k in range(sides)])
        uv = bm.loops.layers.uv.new('UVMap')
        for i in range(len(rings) - 1):
            for k in range(sides):
                f = bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k])); f.smooth = True
                for l in f.loops: l[uv].uv = (0, 0)
        bm.normal_update(); bm.to_mesh(me); bm.free(); me.materials.append(mat)
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o['tag'] = tag; return o
    for s, (yl, yr, zl, sag, off) in enumerate(((-.30, -.10, .78, .30, .0), (.12, .02, .84, .33, .5), (.30, .42, .80, .27, .25))):
        f = lambda t: Vector((-1.74 + t * 3.48, yl + (yr - yl) * t + .03 * math.sin(t * 9 + s), zl + .02 * s - sag * 4 * t * (1 - t) * (1 + .05 * math.sin(t * 14))))
        tube([f(i / 120) for i in range(121)], .0016, cable, 'cable %d' % s, 'light')
        for i in range(3, 17):
            p = f((i + off) / 19.5); top = p - Vector((0, 0, .001)); low = top - Vector((0, 0, .018 + .006 * math.sin(i * 5 + s)))
            tube([top, low], .0012, cable, 'drop', 'light', 6); tube([low, low - Vector((0, 0, .011))], .0055, cap, 'cap', 'light', 14)
            me = bpy.data.meshes.new('bulb'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=22, v_segments=16, radius=.0125)
            for v in bm.verts:
                v.co.z *= 1.12
                if v.co.z > 0: k = 1 - .45 * (v.co.z / .014) ** 2; v.co.x *= k; v.co.y *= k
                v.co += low - Vector((0, 0, .0205))
            for q in bm.faces: q.smooth = True
            bm.loops.layers.uv.new('UVMap'); bm.to_mesh(me); bm.free(); me.materials.append(glow)
            o = bpy.data.objects.new('bulb', me); sc.collection.objects.link(o); o['tag'] = 'light'
            if abs(p.x) < 1.05: anchors.append([round(c, 5) for c in (low.x, low.z - .0335, -low.y)])

    # ---------------------------------------------------------------- light
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = SUN_ENERGY; sun.color = (1, .80, .56); sun.angle = math.radians(.6)
    so = bpy.data.objects.new('sun', sun); so.rotation_euler = to_sun.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(so)
    w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; nt = w.node_tree
    env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(str(SRC / 'sky' / 'garden_nook_4k.hdr'))
    mapping = nt.nodes.new('ShaderNodeMapping'); coord = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(coord.outputs['Generated'], mapping.inputs[0]); nt.links.new(mapping.outputs[0], env.inputs[0])
    mapping.inputs['Rotation'].default_value = (0, 0, SKY_YAW)
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); nt.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = SKY_STRENGTH
    # daylight from the rest of the house, behind the camera
    fill = bpy.data.lights.new('house', 'AREA'); fill.energy = 34; fill.size = 1.6; fill.color = (.86, .92, 1)
    fo = bpy.data.objects.new('house', fill); fo.location = (.5, -2.1, 1.1); fo.rotation_euler = (math.radians(74), 0, math.radians(8)); sc.collection.objects.link(fo)
    return anchors
SKY_YAW, SKY_STRENGTH = 0.0, 2.6

def cycles(samples):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type = 'METAL'; p.get_devices()
        for d in p.devices: d.use = d.type == 'METAL'
        sc.cycles.device = 'GPU'
    except TypeError as e: print('CPU fallback', e)
    sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 6
