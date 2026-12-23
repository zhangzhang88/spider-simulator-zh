"""Contact sheet: measure every model in metres and photograph it."""
import bpy, sys, math
from pathlib import Path
from mathutils import Vector
root=Path.cwd()/'assets-src'/'models'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
x=0; row=0
for i,d in enumerate(sorted(root.iterdir())):
    before=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(d/'model.glb'))
    new=[o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    ms=[o for o in new if o.type=='MESH']
    pts=[o.matrix_world@Vector(c) for o in ms for c in o.bound_box]
    lo=Vector(map(min,zip(*pts))); hi=Vector(map(max,zip(*pts)))
    print('##',d.name,'size cm',[round(v*100,1) for v in hi-lo],'tris',sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles)) for o in ms),'objs',len(ms),'min z',round(lo.z*100,1))
    if len(ms)>1:
        for o in ms:
            p=[o.matrix_world@Vector(c) for c in o.bound_box]; a=Vector(map(min,zip(*p))); b=Vector(map(max,zip(*p)))
            print('    ',o.name,[round(v*100,1) for v in b-a])
    s=1/max(hi-lo); piv=bpy.data.objects.new('p',None); sc.collection.objects.link(piv)
    for o in new:
        if o.parent is None: o.parent=piv
    c=(lo+hi)/2
    piv.scale=(s,)*3; piv.location=Vector(((i%6)*1.2,-(i//6)*1.35,0))-Vector((c.x,c.y,lo.z))*s
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co)
cam.type='ORTHO'; cam.ortho_scale=7.6
co.rotation_euler=(math.radians(50),0,0); co.location=Vector((3,-2.0,0.3))+co.rotation_euler.to_matrix()@Vector((0,0,20)); sc.camera=co
su=bpy.data.lights.new('s','SUN'); su.energy=4; so=bpy.data.objects.new('s',su); so.rotation_euler=(.7,.4,0); sc.collection.objects.link(so)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
next(n for n in w.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(.6,.65,.7,1)
sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=True
sc.render.resolution_x=1800; sc.render.resolution_y=1300; sc.render.filepath=str(root.parent/'sheet.png')
bpy.ops.render.render(write_still=True)
