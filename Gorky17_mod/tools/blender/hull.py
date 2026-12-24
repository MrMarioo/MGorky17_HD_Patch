# blender -b --python hull.py -- in.json out.json [maxEdge=0.5] [minNy=0.15] : otoczka wypukla punktow, zostaje wierzch (normalne w gore), podzielony na drobne trojkaty
import bpy,bmesh,json,sys
a=sys.argv[sys.argv.index('--')+1:];src,dst=a[0],a[1];ME=float(a[2]) if len(a)>2 else 0.5;NY=float(a[3]) if len(a)>3 else 0.15
P=json.load(open(src))['P'];bm=bmesh.new();vs=[bm.verts.new(p) for p in P]
r=bmesh.ops.convex_hull(bm,input=vs,use_existing_faces=False)
for g in r['geom_interior']+r['geom_unused']:
    if isinstance(g,bmesh.types.BMVert) and g.is_valid and not g.link_faces:bm.verts.remove(g)
bm.verts.ensure_lookup_table();bm.normal_update()
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.normal_update()
bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.normal.y<NY],context='FACES')
bmesh.ops.triangulate(bm,faces=list(bm.faces))
for it in range(10):
    long=[e for e in bm.edges if e.calc_length()>ME]
    if not long:break
    bmesh.ops.subdivide_edges(bm,edges=long,cuts=1,use_grid_fill=False);bmesh.ops.triangulate(bm,faces=list(bm.faces))
bm.verts.index_update();bm.normal_update()
json.dump({'V':[list(v.co) for v in bm.verts],'F':[[v.index for v in f.verts] for f in bm.faces]},open(dst,'w'))
print('OTOCZKA punkty',len(bm.verts),'trojkaty',len(bm.faces))
