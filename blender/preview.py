import sys, bpy, math; sys.path.insert(0, 'blender'); import world
from mathutils import Vector
world.build(); world.cycles(64); sc = bpy.context.scene
print('tris', sum(len(p.vertices) - 2 for o in sc.objects if o.type == 'MESH' for p in o.data.polygons), 'objects', len(sc.objects))
shots = [((.0, -1.25, .62), (0, .1, .06), 30), ((-.30, -.42, .035), (0, .1, .09), 22), ((.30, -.02, .02), (-.1, .2, .05), 20), ((0, 0, 2.6), (0, 0.01, 0), 45)]
sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = 0
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
for i, (a, b, f) in enumerate(shots):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); c.lens = f; c.clip_start = .001
    o.location = a; o.rotation_euler = (Vector(b) - Vector(a)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = o
    if i == 3: bpy.data.objects['ceiling'].hide_render = True
    sc.render.filepath = str(world.SRC / f'preview{i}.png'); bpy.ops.render.render(write_still=True)
