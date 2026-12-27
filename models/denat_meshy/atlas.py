# blender -b --factory-startup --python atlas.py -- low.mb out.uv : unwraps the game mesh; out.uv = f32 u, v for every corner of every triangle, v counted from the top; the face, the hands and the wounds get more texture, hidden surfaces less
import heapq
import sys
import bpy
import numpy as np

source, target = sys.argv[sys.argv.index("--") + 1:]
data = open(source, "rb").read()
nv, nt = [int(v) for v in np.frombuffer(data, "<u4", 2)]
points = np.frombuffer(data, "<f4", nv * 3, 8).reshape(-1, 3).astype(float)
faces = np.frombuffer(data, "<u4", nt * 3, 8 + nv * 20).reshape(-1, 3).astype(int)
visible = np.frombuffer(open(source + ".seen", "rb").read(), "u1")
corners = points[faces]
turned = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]) / 2
areas = np.linalg.norm(turned, axis=1)
middles = corners.mean(axis=1)


def zone(face):
    """parts that must not share a piece, so that every piece can have its own scale"""
    x, y, z = middles[face]
    if z < -14.2:
        return 1
    if x < -12.9 or x > 14.1:
        return 2
    return 0


def pieces(part, flatness, small):
    """joins neighbouring triangles as long as the piece stays a disc that can be laid flat; part = faces that may be joined"""
    normal = [turned[f].copy() for f in range(nt)]
    area = [float(a) for a in areas]
    verts = [set(f) for f in faces.tolist()]
    members = [[f] for f in range(nt)]
    kind = [zone(f) for f in range(nt)]
    inside = np.zeros(nt, bool)
    inside[part] = True
    around = [{} for _ in range(nt)]
    owner, version = {}, [0] * nt
    for f in part:
        a, b, c = faces[f].tolist()
        for edge in ((a, b), (b, c), (c, a)):
            key = (min(edge), max(edge))
            if key not in owner:
                owner[key] = f
                continue
            g = owner[key]
            length = float(np.linalg.norm(points[edge[0]] - points[edge[1]]))
            for p, q in ((f, g), (g, f)):
                n, l = around[p].get(q, (0, 0.0))
                around[p][q] = (n + 1, l + length)
    heap = []

    def offer(a, b):
        both = area[a] + area[b]
        flat = float(np.linalg.norm(normal[a] + normal[b])) / (both or 1)
        if kind[a] != kind[b] or (flat < flatness and both > small):
            return
        bent = both * (1 - flat)
        cost = (bent + 0.0004) / (around[a][b][1] + 1e-6)
        heapq.heappush(heap, (cost, min(a, b), max(a, b), version[a], version[b]))

    for f in part:
        for g in around[f]:
            if f < g:
                offer(f, g)
    alive = [True] * nt
    while heap:
        cost, a, b, va, vb = heapq.heappop(heap)
        low, high = (va, vb)
        if not alive[a] or not alive[b] or version[a] != low or version[b] != high:
            continue
        if len(verts[a] & verts[b]) - around[a][b][0] != 1:
            continue
        if len(members[a]) < len(members[b]):
            a, b = b, a
        members[a] += members[b]
        verts[a] |= verts[b]
        normal[a] += normal[b]
        area[a] += area[b]
        alive[b] = False
        version[a] += 1
        del around[a][b]
        for c, (n, l) in around[b].items():
            if c == a:
                continue
            m, k = around[a].get(c, (0, 0.0))
            around[a][c] = around[c][a] = (n + m, l + k)
            around[c].pop(b)
        for c in around[a]:
            offer(a, c)
    return [members[f] for f in part if alive[f]]


def share(face):
    x, y, z = middles[face]
    if not visible[face]:
        return 0.35
    if z < -14.2:
        return 2.1 if y > 1.7 and z > -20.2 else 1.1
    if x < -12.9 or x > 14.1:
        return 1.7
    if z > 14:
        return 1.25
    if abs(x) < 4.2 and -11.5 < z < -1 and y > 4:
        return 1.3
    return 1.0


def flat_area(t):
    a, b = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    return (a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]) / 2


def unwrap(groups):
    piece = np.zeros(nt, int)
    for i, group in enumerate(groups):
        piece[group] = i
    sides = {}
    for f, (a, b, c) in enumerate(faces.tolist()):
        for edge in ((a, b), (b, c), (c, a)):
            sides.setdefault((min(edge), max(edge)), set()).add(piece[f])
    for edge in mesh.edges:
        edge.use_seam = len(sides[tuple(sorted(edge.vertices))]) > 1
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.001)
    bpy.ops.object.mode_set(mode="OBJECT")
    flat = np.empty(nt * 6, "<f4")
    mesh.uv_layers.active.data.foreach_get("uv", flat)
    return flat.reshape(-1, 3, 2).astype(float)


def folded(t):
    """a piece that covers itself, or has triangles laid on their back or squeezed to a line"""
    area = flat_area(t)
    if area.sum() <= 0 or area.min() <= 1e-9 * area.sum():
        return True
    low, size = t.min(axis=(0, 1)), max(np.ptp(t[:, :, 0]), np.ptp(t[:, :, 1]))
    grid, count = 160, 0
    used = np.zeros((grid, grid), bool)
    for (ax, ay), (bx, by), (cx, cy) in (t - low) / size * grid:
        x0, x1 = int(np.ceil(min(ax, bx, cx) - 0.5)), int(np.floor(max(ax, bx, cx) - 0.5))
        y0, y1 = int(np.ceil(min(ay, by, cy) - 0.5)), int(np.floor(max(ay, by, cy) - 0.5))
        if x1 < x0 or y1 < y0:
            continue
        x, y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        p = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / d
        q = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / d
        hit = (p > 1e-6) & (q > 1e-6) & (p + q < 1 - 1e-6)
        now = used[y0:y1 + 1, x0:x1 + 1]
        count += int((now & hit).sum())
        now |= hit
    return count > 2


mesh = bpy.data.meshes.new("body")
mesh.from_pydata(points.tolist(), [], faces.tolist())
body = bpy.data.objects.new("body", mesh)
bpy.context.collection.objects.link(body)
bpy.context.view_layer.objects.active = body
body.select_set(True)
mesh.uv_layers.new(name="uv")
groups = pieces(range(nt), 0.74, 0.35)
uv = unwrap(groups)
for flatness, small in ((0.86, 0.1), (0.93, 0.03), (0.97, 0.0), (1.1, 0.0)):
    wrong = [group for group in groups if folded(uv[group])]
    print("kawalki", len(groups), "zalozone na siebie", len(wrong))
    if not wrong:
        break
    names = {id(group) for group in wrong}
    groups = [group for group in groups if id(group) not in names]
    for group in wrong:
        groups += pieces(sorted(group), flatness, small)
    uv = unwrap(groups)
layer = mesh.uv_layers.active.data

for group in groups:
    size = sum(share(f) * areas[f] for f in group) / sum(areas[f] for f in group)
    now = np.abs(flat_area(uv[group])).sum()
    scale = size * np.sqrt(areas[group].sum() / now) * 0.01 if now > 0 else 0
    uv[group] = (uv[group] - uv[group].reshape(-1, 2).mean(axis=0)) * scale
layer.foreach_set("uv", uv.astype("f4").ravel())
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=0.0022, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")
uv = np.empty(nt * 6, "<f4")
mesh.uv_layers.active.data.foreach_get("uv", uv)
uv = uv.reshape(-1, 3, 2)
area = flat_area(uv.astype(float))
print("kawalki", len(groups), "zajete", round(float(np.abs(area).sum()), 3), "odwrocone", int((area < 0).sum()), "z", nt,
      "zakres", uv.min(), uv.max())
uv[:, :, 1] = 1 - uv[:, :, 1]
np.clip(uv, 0.0005, 0.9995).astype("<f4").tofile(target)
