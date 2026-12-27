const fs = require('fs');

// Reads the only mesh of the GLB and returns first(origin, direction): nearest hit {d, u, v, island} of a ray, or null; island = piece of the texture.
module.exports = file => {
    const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl));
    const bin = 28 + jl;
    const read = i => {
        const a = j.accessors[i], view = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type];
        const C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
        const at = b.byteOffset + bin + (view.byteOffset || 0) + (a.byteOffset || 0);
        return new C(b.buffer.slice(at, at + a.count * n * C.BYTES_PER_ELEMENT));
    };
    const part = j.meshes[0].primitives[0], P = read(part.attributes.POSITION), T = read(part.attributes.TEXCOORD_0);
    const I = read(part.indices), N = I.length / 3, order = Uint32Array.from({length : N}, (_, i) => i);
    const up = Uint32Array.from({length : P.length / 3}, (_, i) => i), root = i => {
        while (up[i] !== i)
            i = up[i] = up[up[i]];
        return i;
    };
    for (let i = 0; i < I.length; i += 3) {
        up[root(I[i])] = root(I[i + 1]);
        up[root(I[i + 1])] = root(I[i + 2]);
    }
    const mid = [ 0, 1, 2 ].map(k => Float32Array.from({length : N},
                                    (_, i) => P[I[i * 3] * 3 + k] + P[I[i * 3 + 1] * 3 + k] + P[I[i * 3 + 2] * 3 + k]));
    const box = [], start = [], count = [], right = [];
    const build = (s, n) => {
        const id = start.length, lo = [ 9, 9, 9 ], hi = [ -9, -9, -9 ];
        for (let i = s; i < s + n; i++)
            for (let c = 0; c < 3; c++)
                for (let k = 0; k < 3; k++) {
                    const x = P[I[order[i] * 3 + c] * 3 + k];
                    lo[k] = Math.min(lo[k], x);
                    hi[k] = Math.max(hi[k], x);
                }
        box.push(...lo, ...hi);
        start.push(s);
        count.push(n);
        right.push(0);
        if (n <= 4)
            return id;
        const w = hi.map((x, k) => x - lo[k]), m = mid[w.indexOf(Math.max(...w))], h = n >> 1;
        order.subarray(s, s + n).sort((x, y) => m[x] - m[y] || x - y);
        count[id] = 0;
        build(s, h);
        right[id] = build(s + h, n - h);
        return id;
    };
    build(0, N);
    const B = Float32Array.from(box), stack = new Int32Array(128);
    const first = (o, d) => {
        const inv = d.map(x => 1 / (x || 1e-12));
        let best = Infinity, tri = -1, bu = 0, bv = 0, top = 1;
        stack[0] = 0;
        while (top) {
            const n = stack[--top], q = n * 6;
            let t0 = 0, t1 = best;
            for (let k = 0; k < 3; k++) {
                const x = (B[q + k] - 1e-6 - o[k]) * inv[k], y = (B[q + k + 3] + 1e-6 - o[k]) * inv[k];
                t0 = Math.max(t0, Math.min(x, y));
                t1 = Math.min(t1, Math.max(x, y));
            }
            if (t0 > t1)
                continue;
            if (!count[n]) {
                stack[top++] = right[n];
                stack[top++] = n + 1;
                continue;
            }
            for (let i = start[n]; i < start[n] + count[n]; i++) {
                const f = order[i] * 3, a = I[f] * 3, e = I[f + 1] * 3, g = I[f + 2] * 3;
                const e1x = P[e] - P[a], e1y = P[e + 1] - P[a + 1], e1z = P[e + 2] - P[a + 2];
                const e2x = P[g] - P[a], e2y = P[g + 1] - P[a + 1], e2z = P[g + 2] - P[a + 2];
                const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
                const det = e1x * px + e1y * py + e1z * pz;
                if (Math.abs(det) < 1e-14)
                    continue;
                const sx = o[0] - P[a], sy = o[1] - P[a + 1], sz = o[2] - P[a + 2];
                const u = (sx * px + sy * py + sz * pz) / det;
                if (u < -1e-6 || u > 1 + 1e-6)
                    continue;
                const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
                const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
                if (v < -1e-6 || u + v > 1 + 1e-6)
                    continue;
                const t = (e2x * qx + e2y * qy + e2z * qz) / det;
                if (t > 0 && t < best) {
                    best = t;
                    tri = f;
                    bu = u;
                    bv = v;
                }
            }
        }
        if (tri < 0)
            return null;
        const a = I[tri] * 2, e = I[tri + 1] * 2, g = I[tri + 2] * 2, w = 1 - bu - bv;
        return {
            d : best,
            island : root(I[tri]),
            u : w * T[a] + bu * T[e] + bv * T[g],
            v : w * T[a + 1] + bu * T[e + 1] + bv * T[g + 1]
        };
    };
    return first;
};
