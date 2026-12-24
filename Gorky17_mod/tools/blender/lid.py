# blender -b --python lid.py -- in.json out.json [dome=1.2] [maxEdge=0.6] : usuwa trojkaty rynny, zamyka dziure, dzieli, wygladza (brzeg nieruchomy), wypycha w gore
import bpy,bmesh,json,sys,math
a=sys.argv[sys.argv.index('--')+1:];src,dst=a[0],a[1];DOME=float(a[2]) if len(a)>2 else 1.2;ME=float(a[3]) if len(a)>3 else 0.6
d=json.load(open(src));bm=bmesh.new();OL=bm.verts.layers.int.new('oid');FL=bm.faces.layers.int.new('lid')
V=[bm.verts.new(p) for p in d['P']]
for i,v in enumerate(V):v[OL]=i+1
F=[]
for f in d['F']:
    try:F.append(bm.faces.new([V[i] for i in f]))
    except ValueError:F.append(None)
dead=set(F[i] for i in d['D'] if F[i] is not None)
bnd=[e for f in dead for e in f.edges if any(g not in dead for g in e.link_faces)]
bmesh.ops.delete(bm,geom=list(dead),context='FACES_ONLY')
bnd=list({e for e in bnd if e.is_valid and e.is_boundary})
r=bmesh.ops.holes_fill(bm,edges=bnd,sides=100000)
for f in r['faces']:f[FL]=1
lid=lambda:[f for f in bm.faces if f[FL]==1]
bmesh.ops.triangulate(bm,faces=lid(),quad_method='BEAUTY',ngon_method='BEAUTY')
for it in range(8):
    long=[e for e in {e for f in lid() for e in f.edges} if e.calc_length()>ME and all(g[FL]==1 for g in e.link_faces)]
    if not long:break
    r=bmesh.ops.subdivide_edges(bm,edges=long,cuts=1,use_grid_fill=False)
    for g in r['geom_inner']+r['geom_split']:
        if isinstance(g,bmesh.types.BMVert):g[OL]=0
    bmesh.ops.triangulate(bm,faces=[f for f in lid() if len(f.verts)>3],quad_method='BEAUTY',ngon_method='BEAUTY')
    bmesh.ops.beautify_fill(bm,faces=lid(),edges=[e for e in {e for f in lid() for e in f.edges} if all(g[FL]==1 for g in e.link_faces)])
nv=[v for v in bm.verts if v[OL]==0]
for it in range(400):
    np={v:sum((e.other_vert(v).co for e in v.link_edges),v.co*0)/len(v.link_edges) for v in nv if v.link_edges}
    for v,c in np.items():v.co=c
dist={};q=[]
for v in nv:
    if any(e.other_vert(v)[OL]>0 for e in v.link_edges):dist[v]=1;q.append(v)
while q:
    v=q.pop(0)
    for e in v.link_edges:
        w=e.other_vert(v)
        if w[OL]==0 and w not in dist:dist[w]=dist[v]+1;q.append(w)
mx=max(list(dist.values()) or [1])
for v in nv:v.co.y+=DOME*math.sqrt(dist.get(v,1)/mx)
nid={v:len(d['P'])+i for i,v in enumerate(nv)}
LF=[[nid[v] if v[OL]==0 else v[OL]-1 for v in f.verts] for f in lid()]
json.dump({'NP':[list(v.co) for v in nv],'LF':LF},open(dst,'w'))
print('KAPSEL nowe punkty',len(nv),'trojkaty',len(LF),'dziur',len(bnd))
