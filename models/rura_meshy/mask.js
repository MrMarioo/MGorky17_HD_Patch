// Pixels of a w x h texture covered by the triangles of the objects accepted by keep(object, face)
exports.used = (objects, w, h, keep = () => true) => {
    const m = new Uint8Array(w * h);
    objects.forEach((o, n) => o.faces.forEach(f => {
        if (!keep(n, f.map(i => o.verts[i])))
            return;
        const [p, q, r] = f.map(i => [o.verts[i].uv[0] * w, o.verts[i].uv[1] * h]);
        const D = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
        if (Math.abs(D) < 1e-9)
            return;
        const x1 = Math.min(w - 1, Math.max(p[0], q[0], r[0])), y1 = Math.min(h - 1, Math.max(p[1], q[1], r[1]));
        for (let y = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1]))); y <= y1; y++)
            for (let x = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0]))); x <= x1; x++) {
                const u = ((q[1] - r[1]) * (x + .5 - r[0]) + (r[0] - q[0]) * (y + .5 - r[1])) / D;
                const v = ((r[1] - p[1]) * (x + .5 - r[0]) + (p[0] - r[0]) * (y + .5 - r[1])) / D;
                if (u >= 0 && v >= 0 && u + v <= 1)
                    m[y * w + x] = 1;
            }
    }));
    return m;
};
