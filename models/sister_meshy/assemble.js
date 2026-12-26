// node assemble.js PREFIX out.msh out.png : thins <PREFIX>{body,tanks,leg,weapon}.glb and joins them into one object; body and hose weights start from <PREFIX>{body,tanks}.glb.w.json (glb_pose.js), cells match atlas.ps1, which writes <PREFIX>atlas.png
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {MeshoptSimplifier} = require('../../tools/node_modules/meshoptimizer');
const [prefix, out, texture] = process.argv.slice(2);
const tool = fs.readFileSync('../../tools/g17tex.js', 'utf8'),
      readPng =
          new Function('require', tool.slice(0, tool.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return readPng;')(require);
const log = [], jobs = [];
const COUNT = {
    body : 10400,
    tanks : 3700,
    leg : 2100,
    weapon : 3400
};
const CELL = {
    body : [ 0, 0, .625, .625 ],
    tanks : [ .625, 0, .375, .5 ],
    weapon : [ 0, .625, .46875, .375 ],
    leg : [ .46875, .625, .25, .375 ]
};
// free strips of the atlas in pixels
const STRIPS = [ [ 1280, 1024, 768, 256 ], [ 1472, 1280, 576, 768 ] ], density = {};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
      mix = (a, b, t) => a.map((x, k) => x + (b[k] - x) * t), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const inCell = (part, u, v) => {
    const c = CELL[part];
    return [ c[0] + clamp(u, .003, .997) * c[2], c[1] + clamp(v, .003, .997) * c[3] ];
};
const glb = f => {
    const G = fs.readFileSync(f), n = G.readUInt32LE(12), J = JSON.parse(G.toString('utf8', 20, 20 + n)), base = 28 + n;
    const read = (i, w, C) => {
        const a = J.accessors[i], p = G.byteOffset + base + J.bufferViews[a.bufferView].byteOffset;
        return new C(G.buffer.slice(p, p + a.count * w * 4));
    };
    const P = read(0, 3, Float32Array), T = read(1, 2, Float32Array), I = read(2, 1, Uint32Array);
    return {
        P : Array.from({length : P.length / 3}, (_, i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]),
        T : Array.from({length : T.length / 2}, (_, i) => [T[i * 2], T[i * 2 + 1]]),
        F : Array.from({length : I.length / 3}, (_, i) => [I[i * 3], I[i * 3 + 1], I[i * 3 + 2]])
    };
};
const volume = (V, F) => {
    const q = V[F[0][0]].p;
    return F.reduce((s, t) => {
        const [x, y, z] = t.map(i => sub(V[i].p, q));
        return s + dot(x, cross(y, z));
    }, 0);
};
// integer weights summing to 100
const pack = W => {
    const m = new Map(), t = W.reduce((s, x) => s + x[1], 0);
    W.forEach(([ k, x ]) => m.set(k, (m.get(k) || 0) + x / t));
    const w = [...m ].map(([ k, x ]) => [k, Math.round(x * 100)]).filter(x => x[1] > 1);
    w.sort((x, y) => y[1] - x[1])[0][1] += 100 - w.reduce((s, x) => s + x[1], 0);
    return w;
};

const chunks = readChunks(fs.readFileSync('../orig/sister.msh')), at = chunks.findIndex(x => x.type === 4),
      B = parseObject(chunks[at].raw, chunks[at + 1].raw, chunks[at + 2].raw, chunks[at + 3].raw),
      sign = Math.sign(volume(B.verts, B.faces));

// closest point on the original trunk (no arms, head, legs or tanks) gives the weights of the habit
const TRUNK = new Set([ 4, 5, 20, 24, ...Array.from({length : 15}, (_, i) => 28 + i) ]),
      main = v => v.w.reduce((a, b) => b[1] > a[1] ? b : a)[0], id = new Map(), up = [];
const weld = v => {
    const k = v.p.map(x => x.toFixed(3)).join();
    if (!id.has(k)) {
        id.set(k, up.length);
        up.push(up.length);
    }
    return id.get(k);
};
const root = x => {
    while (up[x] !== x)
        x = up[x];
    return x;
};
B.faces.forEach(t => {
    const [a, b, c] = t.map(i => weld(B.verts[i]));
    up[root(a)] = root(b);
    up[root(b)] = root(c);
});
const hem = root(weld(B.verts.find(v => main(v) === 30))),
      habit = B.faces.filter(t => t.every(i => TRUNK.has(main(B.verts[i])) && root(weld(B.verts[i])) === hem))
                  .map(t => t.map(i => ({p : B.verts[i].p, w : B.verts[i].w})));
const onTriangle = (p, a, b, c) => {
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0)
        return [ 1, 0, 0 ];
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3)
        return [ 0, 1, 0 ];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0)
        return [ 1 - d1 / (d1 - d3), d1 / (d1 - d3), 0 ];
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6)
        return [ 0, 0, 1 ];
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0)
        return [ 1 - d2 / (d2 - d6), 0, d2 / (d2 - d6) ];
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
        const t = (d4 - d3) / (d4 - d3 + d5 - d6);
        return [ 0, 1 - t, t ];
    }
    const s = va + vb + vc;
    return [ va / s, vb / s, vc / s ];
};
const trunkWeights = p => {
    let best = 1e9, w = null;
    for (const t of habit) {
        const k = onTriangle(p, t[0].p, t[1].p, t[2].p),
              q = [ 0, 1, 2 ].map(e => k[0] * t[0].p[e] + k[1] * t[1].p[e] + k[2] * t[2].p[e]), d = dist(p, q);
        if (d < best) {
            best = d;
            w = t.flatMap((v, i) => v.w.map(([ b, x ]) => [b, x * k[i] / 100]));
        }
    }
    return {d : best, w};
};
// Thinning leaves triangles that reach over a neighbouring texture island and show it as a streak; they are found on a map of islands and baked anew.
const MAP = 1024;
const islands = M => {
    const up = M.P.map((_, i) => i), top = x => {
        while (up[x] !== x)
            x = up[x] = up[up[x]];
        return x;
    };
    M.F.forEach(([ a, b, c ]) => {
        up[top(a)] = top(b);
        up[top(b)] = top(c);
    });
    const map = new Int32Array(MAP * MAP).fill(-1), id = M.P.map((_, i) => top(i));
    M.F.forEach(t => {
        const q = t.map(i => M.T[i].map(x => x * MAP)),
              n = Math.ceil(Math.max(dist2(q[0], q[1]), dist2(q[1], q[2]), dist2(q[2], q[0])) * 1.5) + 1;
        for (let i = 0; i <= n; i++)
            for (let j = 0; j <= n - i; j++) {
                const a = i / n, b = j / n, c = 1 - a - b, x = Math.floor(q[0][0] * a + q[1][0] * b + q[2][0] * c),
                      y = Math.floor(q[0][1] * a + q[1][1] * b + q[2][1] * c);
                if (x >= 0 && y >= 0 && x < MAP && y < MAP)
                    map[y * MAP + x] = id[t[0]];
            }
    });
    return {map, id};
};
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const strays = (M, {map, id}, t) => {
    const q = t.map(i => M.T[i].map(x => x * MAP)),
          n = clamp(Math.ceil(Math.max(dist2(q[0], q[1]), dist2(q[1], q[2]), dist2(q[2], q[0])) / 2), 4, 40);
    let bad = 0, all = 0;
    for (let i = 1; i < n; i++)
        for (let j = 1; j < n - i; j++) {
            const a = i / n, b = j / n, c = 1 - a - b, x = Math.floor(q[0][0] * a + q[1][0] * b + q[2][0] * c),
                  y = Math.floor(q[0][1] * a + q[1][1] * b + q[2][1] * c);
            let own = false;
            for (let e = 0; e < 9 && !own; e++) {
                const X = x + e % 3 - 1, Y = y + (e / 3 | 0) - 1;
                own = X >= 0 && Y >= 0 && X < MAP && Y < MAP && map[Y * MAP + X] === id[t[0]];
            }
            all++;
            bad += !own;
        }
    return bad > 1 && bad / all > .03;
};
const thin = (M, triangles, part, extra = []) => {
    const P = Float32Array.from(M.P.flat()), T = Float32Array.from(M.T.flat()), I = Uint32Array.from(M.F.flat()),
          lock = new Uint8Array(M.P.length), map = islands(M);
    extra.forEach(i => lock[i] = 1);
    const [R] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, T, 2, [ .6, .6 ], lock, triangles * 3, .2),
          id = new Map(), keep = [], F = [], own = new Map();
    const use = x => {
        if (!id.has(x)) {
            id.set(x, keep.length);
            keep.push(x);
        }
        return id.get(x);
    };
    for (let i = 0; i < R.length; i += 3) {
        const t = [ R[i], R[i + 1], R[i + 2] ];
        if (!strays(M, map, t)) {
            F.push(t.map(use));
            continue;
        }
        const job = {q : t.map(i => M.P[i]), uv : t.map(() => [0, 0]), M, part};
        F.push(t.map((x, k) => {
            own.set(keep.length, job.uv[k]);
            keep.push(x);
            return keep.length - 1;
        }));
        jobs.push(job);
    }
    log.push(part + ' triangles over a foreign island ' + own.size / 3);
    let real = 0, flat = 0;
    for (const t of F) {
        const [a, b, c] = t.map(i => M.P[keep[i]]), [ d, e, f ] = t.map(i => inCell(part, ...M.T[keep[i]]));
        real += Math.hypot(...cross(sub(b, a), sub(c, a)));
        flat += Math.abs((e[0] - d[0]) * (f[1] - d[1]) - (e[1] - d[1]) * (f[0] - d[0]));
    }
    density[part] = Math.sqrt(flat / real) * 2048;
    const A = {P : keep.map(i => M.P[i]), T : keep.map(i => M.T[i]), F};
    A.uv = A.T.map((t, i) => own.get(i) || inCell(part, ...t));
    return A;
};
// closest triangle of the full mesh that faces the same way; flat arrays without garbage, because node crashes at random under a heavy collector
const surface = M => {
    const N = 94, n = M.F.length, tri = new Float64Array(n * 9), uvs = new Float64Array(n * 6), lo = [ 1e9, 1e9, 1e9 ],
          hi = [ -1e9, -1e9, -1e9 ], w = new Float64Array(3), out = new Float64Array(2);
    for (let f = 0; f < n; f++)
        for (let c = 0; c < 3; c++) {
            const p = M.P[M.F[f][c]], t = M.T[M.F[f][c]];
            for (let k = 0; k < 3; k++) {
                tri[f * 9 + c * 3 + k] = p[k];
                lo[k] = Math.min(lo[k], p[k]);
                hi[k] = Math.max(hi[k], p[k]);
            }
            uvs[f * 6 + c * 2] = t[0];
            uvs[f * 6 + c * 2 + 1] = t[1];
        }
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 90, start = new Int32Array(N * N * N + 1),
          cell = (x, k) => clamp(Math.floor((x - lo[k]) / size) + 1, 0, N - 1), a = new Int32Array(3),
          b = new Int32Array(3);
    let list = null;
    for (let pass = 0; pass < 2; pass++) {
        for (let f = 0; f < n; f++) {
            for (let k = 0; k < 3; k++) {
                const p = tri[f * 9 + k], q = tri[f * 9 + 3 + k], r = tri[f * 9 + 6 + k];
                a[k] = cell(Math.min(p, q, r), k);
                b[k] = cell(Math.max(p, q, r), k);
            }
            for (let x = a[0]; x <= b[0]; x++)
                for (let y = a[1]; y <= b[1]; y++)
                    for (let z = a[2]; z <= b[2]; z++) {
                        const c = (x * N + y) * N + z;
                        pass ? list[--start[c]] = f : start[c]++;
                    }
        }
        if (!pass) {
            for (let c = 0; c < N * N * N; c++)
                start[c + 1] += start[c];
            list = new Int32Array(start[N * N * N]);
        }
    }
    const set = (x, y, z) => {
        w[0] = x;
        w[1] = y;
        w[2] = z;
    };
    // same steps as onTriangle
    const weights = (px, py, pz, o) => {
        const ax = tri[o], ay = tri[o + 1], az = tri[o + 2], bx = tri[o + 3], by = tri[o + 4], bz = tri[o + 5],
              cx = tri[o + 6], cy = tri[o + 7], cz = tri[o + 8], ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax,
              vy = cy - ay, vz = cz - az, d1 = ux * (px - ax) + uy * (py - ay) + uz * (pz - az),
              d2 = vx * (px - ax) + vy * (py - ay) + vz * (pz - az);
        if (d1 <= 0 && d2 <= 0)
            return set(1, 0, 0);
        const d3 = ux * (px - bx) + uy * (py - by) + uz * (pz - bz),
              d4 = vx * (px - bx) + vy * (py - by) + vz * (pz - bz);
        if (d3 >= 0 && d4 <= d3)
            return set(0, 1, 0);
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0)
            return set(1 - d1 / (d1 - d3), d1 / (d1 - d3), 0);
        const d5 = ux * (px - cx) + uy * (py - cy) + uz * (pz - cz),
              d6 = vx * (px - cx) + vy * (py - cy) + vz * (pz - cz);
        if (d6 >= 0 && d5 <= d6)
            return set(0, 0, 1);
        const vb = d5 * d2 - d1 * d6;
        if (vb <= 0 && d2 >= 0 && d6 <= 0)
            return set(1 - d2 / (d2 - d6), 0, d2 / (d2 - d6));
        const va = d3 * d6 - d5 * d4;
        if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
            const t = (d4 - d3) / (d4 - d3 + d5 - d6);
            return set(0, 1 - t, t);
        }
        const s = va + vb + vc;
        set(va / s, vb / s, vc / s);
    };
    return (px, py, pz, normal) => {
        const x0 = cell(px, 0), y0 = cell(py, 1), z0 = cell(pz, 2);
        let best = 1e9;
        for (let r = 1; r < 12 && best > 1e8; r += 2)
            for (let x = Math.max(0, x0 - r); x <= Math.min(N - 1, x0 + r); x++)
                for (let y = Math.max(0, y0 - r); y <= Math.min(N - 1, y0 + r); y++)
                    for (let z = Math.max(0, z0 - r); z <= Math.min(N - 1, z0 + r); z++) {
                        const c = (x * N + y) * N + z;
                        for (let i = start[c]; i < start[c + 1]; i++) {
                            const f = list[i], o = f * 9, ux = tri[o + 3] - tri[o], uy = tri[o + 4] - tri[o + 1],
                                  uz = tri[o + 5] - tri[o + 2], vx = tri[o + 6] - tri[o], vy = tri[o + 7] - tri[o + 1],
                                  vz = tri[o + 8] - tri[o + 2],
                                  back = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] +
                                                     (ux * vy - uy * vx) * normal[2] <
                                                 0
                                             ? size * 3
                                             : 0;
                            if (back > best)
                                continue;
                            weights(px, py, pz, o);
                            const e = Math.hypot(px - w[0] * tri[o] - w[1] * tri[o + 3] - w[2] * tri[o + 6],
                                          py - w[0] * tri[o + 1] - w[1] * tri[o + 4] - w[2] * tri[o + 7],
                                          pz - w[0] * tri[o + 2] - w[1] * tri[o + 5] - w[2] * tri[o + 8]) +
                                      back;
                            if (e < best) {
                                best = e;
                                for (let k = 0; k < 2; k++)
                                    out[k] =
                                        w[0] * uvs[f * 6 + k] + w[1] * uvs[f * 6 + 2 + k] + w[2] * uvs[f * 6 + 4 + k];
                            }
                        }
                    }
        return out;
    };
};
// every stray triangle gets a patch baked from the full mesh, in the free strips of the atlas; the patch is filled past the edges, so mipmaps stay clean
const bake = file => {
    const png = readPng(prefix + 'atlas.png'), rgb = Buffer.from(png.rgb), W = png.w, PAD = 3, find = new Map();
    const src = png.rgb, paint = (u, v, to) => {
        const x = clamp(u * W - .5, 0, W - 1.001), y = clamp(v * W - .5, 0, W - 1.001), i = x | 0, j = y | 0, a = x - i,
              b = y - j, o = (j * W + i) * 3, q = o + W * 3;
        for (let k = 0; k < 3; k++)
            rgb[to + k] = Math.round((src[o + k] * (1 - a) + src[o + 3 + k] * a) * (1 - b) +
                                     (src[q + k] * (1 - a) + src[q + 3 + k] * a) * b);
    };
    jobs.forEach(j => {
        const l = [ 0, 1, 2 ].map(k => dist(j.q[k], j.q[(k + 1) % 3])), k = l.indexOf(Math.max(...l)),
              o = [ k, (k + 1) % 3, (k + 2) % 3 ], [ a, b, c ] = o.map(i => j.q[i]), x = sub(b, a).map(e => e / l[k]),
              d = sub(c, a), t = dot(d, x), y = sub(d, x.map(e => e * t)), h = Math.hypot(...y) || 1e-6;
        Object.assign(j, {o, a, x, y : y.map(e => e / h), w : l[k], h, t, k : density[j.part]});
    });
    let scale = 1.25, rest;
    do {
        scale *= .94;
        const strips = STRIPS.map(([ x, y, w, h ]) => ({x, y, w, h, cx : x, cy : y, row : 0}));
        rest = 0;
        for (const j of [...jobs].sort((p, q) => q.h * q.k - p.h * p.k)) {
            const w = Math.ceil(Math.max(2, j.w * j.k * scale)) + 2 * PAD,
                  h = Math.ceil(Math.max(2, j.h * j.k * scale)) + 2 * PAD;
            let done = false;
            for (const q of strips) {
                if (w > q.w)
                    continue;
                if (q.cx + w > q.x + q.w) {
                    q.cx = q.x;
                    q.cy += q.row;
                    q.row = 0;
                }
                if (q.cy + h > q.y + q.h)
                    continue;
                Object.assign(j, {X : q.cx, Y : q.cy, W : w, H : h});
                q.cx += w;
                q.row = Math.max(q.row, h);
                done = true;
                break;
            }
            rest += !done;
        }
    } while (rest);
    for (const j of jobs) {
        if (!find.has(j.M))
            find.set(j.M, surface(j.M));
        const iw = j.W - 2 * PAD, ih = j.H - 2 * PAD, n = cross(j.x, j.y), closest = find.get(j.M), cell = CELL[j.part],
              q = [ [ 0, 0 ], [ iw, 0 ], [ j.t / j.w * iw, ih ] ];
        // a, b, c keep the winding of the triangle, so x cross y is its normal
        q.forEach(([ u, v ], i) => {
            j.uv[j.o[i]][0] = (j.X + PAD + u) / W;
            j.uv[j.o[i]][1] = (j.Y + PAD + v) / W;
        });
        for (let y = 0; y < j.H; y++)
            for (let x = 0; x < j.W; x++) {
                const u = (x + .5 - PAD) / iw * j.w, v = (y + .5 - PAD) / ih * j.h,
                      t = closest(j.a[0] + j.x[0] * u + j.y[0] * v, j.a[1] + j.x[1] * u + j.y[1] * v,
                          j.a[2] + j.x[2] * u + j.y[2] * v, n);
                paint(cell[0] + t[0] * cell[2], cell[1] + t[1] * cell[3], ((j.Y + y) * W + j.X + x) * 3);
            }
    }
    fs.writeFileSync(file, require('../../tools/spr_lib.js').png({w : W, h : W, rgb, a : Buffer.alloc(W * W, 255)}));
    log.push('baked ' + jobs.length + ' patches, scale ' + scale.toFixed(2) + ', pixels per unit ' +
             JSON.stringify(density, (_, x) => x.toFixed ? +x.toFixed(1) : x));
};
// spreads vector values over the free vertices from the fixed ones around them
const diffuse = (values, free, faces, key, rounds) => {
    const near = new Map(), ids = values.map((_, i) => key(i));
    const link = (a, b) => {
        if (!near.has(a))
            near.set(a, new Set());
        near.get(a).add(b);
    };
    faces.forEach(t => {
        for (let k = 0; k < 3; k++) {
            link(ids[t[k]], ids[t[(k + 1) % 3]]);
            link(ids[t[(k + 1) % 3]], ids[t[k]]);
        }
    });
    let cur = new Map();
    values.forEach((v, i) => cur.set(ids[i], v));
    const loose = [...new Set(ids.filter((_, i) => free(i))) ];
    for (let r = 0; r < rounds; r++) {
        const next = new Map(cur);
        for (const i of loose) {
            const l = [...near.get(i) ], s = new Array(cur.get(i).length).fill(0);
            l.forEach(j => cur.get(j).forEach((x, k) => s[k] += x / l.length));
            next.set(i, s);
        }
        cur = next;
    }
    return ids.map(i => cur.get(i));
};
const segments = part => {
    const W = JSON.parse(fs.readFileSync(prefix + part + '.glb.w.json', 'utf8')),
          names = JSON.parse(fs.readFileSync('pose_' + part + '.json', 'utf8')).segs;
    return ([ u, v ]) => {
        const l = W[Math.fround(u).toFixed(5) + ',' + Math.fround(v).toFixed(5)];
        if (!l)
            throw Error(part + ': no weights at ' + u + ',' + v);
        return l.map(([ k, x ]) => [names[k], x]);
    };
};
const verts = [], faces = [];
const clothFrame = {
    x : -.8,
    z : -.7
};
const put = (name, V, F, sheet = false) => {
    const n = verts.length;
    if (!sheet && Math.sign(volume(V, F)) !== sign)
        F = F.map(t => [t[0], t[2], t[1]]);
    V.forEach(v => verts.push(v));
    F.forEach(t => faces.push(t.map(i => i + n)));
    log.push(name + ' ' + F.length);
};

// The Meshy habit is slit up to the waist and shows the flat top of the thighs; the original is closed there, so a dark layer runs just inside the cloth
const lining = (cloth, thighs) => {
    const N = 48, ROWS = [ 2.3, 1.2, 0, -1.2, -2.4, -3.4, -4.3 ], C = clothFrame, TAU = Math.PI * 2,
          polar = p => [Math.atan2(p[0] - C.x, p[2] - C.z), Math.hypot(p[0] - C.x, p[2] - C.z)];
    const radius = ROWS.map(y => {
        const level = P => P.filter(p => Math.abs(p[1] - y) < .5).map(polar),
              near = level(cloth).filter(q => q[1] > 3.6), leg = level(thighs), reach = (L, i, best, start) => {
                  const a = i / N * TAU;
                  return L.reduce(
                      (m, [ b, d ]) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < .14 ? best(m, d) : m,
                      start);
              };
        // a slit has no cloth, so it takes the closest direction that has some
        const filled = (r, empty, best) => r.map((x, i) => {
            for (let k = 1; x === empty && k < N / 2; k++)
                x = best(r[(i + k) % N], r[(i - k + N) % N]);
            return x;
        });
        const all = Array.from({length : N}, (_, i) => i),
              outer = filled(all.map(i => reach(near, i, Math.max, 0)), 0, Math.max);
        let r = filled(all.map(i => reach(near, i, Math.min, 99)), 99, Math.min);
        for (let k = 0; k < 2; k++)
            r = r.map((x, i) => Math.min(x, (r[(i + 1) % N] + 2 * x + r[(i + N - 1) % N]) / 4));
        // the cloth folds in where the thighs are, there the layer keeps clear of the skin instead
        return r.map((x, i) => Math.max(x - .15, Math.min(outer[i] - .1, reach(leg, i, Math.max, 0) + .9)));
    });
    // seen from inside, the closest point of the original jumps from one shred to another, so it is looked for along the radius
    const outward = p => {
        const [a, d] = polar(p);
        let best = {d : 1e9};
        for (let x = d - .5; x < 11; x += .25) {
            const t = trunkWeights([ C.x + Math.sin(a) * x, p[1], C.z + Math.cos(a) * x ]);
            if (t.d < best.d - 1e-6)
                best = t;
        }
        return best.w;
    };
    // the right thigh swings out through the slits, so the layer goes along with it on that side
    const RIGHT = Math.atan2(-3.75 - C.x, -.27 - C.z), follow = (a, y) => {
        const near = clamp(1.6 - Math.abs(Math.atan2(Math.sin(a - RIGHT), Math.cos(a - RIGHT))) / .75, 0, 1);
        return .8 * near * near * (3 - 2 * near) * clamp((1.5 - y) / 4, 0, 1);
    };
    const V = [], F = [], pingpong = (x, w) => {
        const t = ((x % (2 * w)) + 2 * w) % (2 * w);
        return t < w ? t : 2 * w - t;
    };
    // flat cloth under the Meshy skirt (raw x -.25..22, z -.25...-.02) as the texture
    const fit =
        (x, z) => [.3576 - .3407 * (x + .026) - .0558 * (z + .129), .5878 - .0559 * (x + .026) + .341 * (z + .129)];
    ROWS.forEach((y0, k) => {
        for (let i = 0; i <= N; i++) {
            const a = i / N * TAU, last = k === ROWS.length - 1, y = y0 + (last ? .55 * Math.sin(i * 1.9) : 0),
                  r = radius[k][i % N], p = [ C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r ];
            V.push({
                p,
                uv : inCell('body', ...fit(-.25 + pingpong(i / N * 2, .47), -.25 + pingpong((2.3 - y) / 20.66, .23))),
                w : pack([...outward(p).map(([ b, w ]) => [b, w * (1 - follow(a, y0))]), [ 2, follow(a, y0) ] ])
            });
            if (k && i) {
                const n = V.length - 1, u = n - N - 1;
                F.push([ u - 1, n - 1, n ], [ u - 1, n, u ]);
            }
        }
    });
    // the winding is chosen by one outward normal, an open sheet has no volume
    const [a, b, c] = F[0].map(i => V[i].p), out = dot(cross(sub(b, a), sub(c, a)), [ a[0] - C.x, 0, a[2] - C.z ]) > 0;
    put('lining', V, out === sign > 0 ? F : F.map(t => [t[0], t[2], t[1]]), true);
    const at = p => {
        const [a, d] = polar(p), i = Math.round(((a / TAU) + 1) * N) % N;
        let k = 0;
        while (k < ROWS.length - 2 && ROWS[k + 1] > p[1])
            k++;
        const t = clamp((ROWS[k] - p[1]) / (ROWS[k] - ROWS[k + 1]), 0, 1);
        return d - (radius[k][i] + (radius[k + 1][i] - radius[k][i]) * t);
    };
    return at;
};

const body = () => {
    const full = glb(prefix + 'body.glb'), M = thin(full, COUNT.body, 'body'), S = segments('body'),
          T = M.P.map(trunkWeights), BONES = [...TRUNK ],
          inside = i => T[i].d > .9 && M.P[i][1] > 1.5 && M.P[i][1] < 2.4,
          dense = T.map(t => BONES.map(b => t.w.reduce((s, x) => s + (x[0] === b ? x[1] : 0), 0))),
          even = diffuse(dense, inside, M.F, i => M.P[i].map(x => x.toFixed(4)).join(), 300);
    log.push('ceiling vertices ' + M.P.filter((_, i) => inside(i)).length);
    put('body', M.P.map((p, i) => {
        const w = [];
        for (const [s, x] of S(M.T[i]))
            if (s.name === 'trunk')
                even[i].forEach((y, k) => y > 0 && w.push([ BONES[k], x * y ]));
            else
                w.push([ s.bones[0], x ]);
        return {p, uv : M.uv[i], w : pack(w)};
    }),
        M.F);
    return full.P;
};

const tanks = () => {
    const G = glb(prefix + 'tanks.glb'), S = segments('tanks'), net = new Map();
    // the hoses bend and the bottles are round, so both keep a regular net of points
    G.P.forEach((p, i) => {
        const hose = S(G.T[i]).some(([ q ]) => q.name !== 'frame'), step = hose ? 1.7 : 3.2;
        if (hose || p[1] > 25)
            net.set(hose + p.map(x => Math.floor(x / step)).join(), i);
    });
    const M = thin(G, COUNT.tanks, 'tanks', [...net.values() ]), H = JSON.parse(fs.readFileSync('hoses.json', 'utf8'));
    // every original ring sits on one bone, so the weight runs linearly between the rings
    const along = (h, p) => {
        const R = h.rings, B = [ h.root, 0, 1, 2, 3, 4, 4 ].map((b, i) => i ? h.bone + b : b);
        let best = 1e9, w = null;
        for (let i = 0; i < R.length - 1; i++) {
            const d = sub(R[i + 1], R[i]), t = clamp(dot(sub(p, R[i]), d) / dot(d, d), 0, 1),
                  e = dist(p, mix(R[i], R[i + 1], t));
            if (e < best) {
                best = e;
                w = [ [ B[i], 1 - t ], [ B[i + 1], t ] ];
            }
        }
        return w;
    };
    put('tanks', M.P.map((p, i) => {
        const w = [];
        for (const [s, x] of S(M.T[i]))
            if (s.name === 'frame')
                w.push([ 8, x ]);
            else
                along(H[s.name[5] === 'L' ? 0 : 1], p).forEach(([ b, y ]) => w.push([ b, x * y ]));
        return {p, uv : M.uv[i], w : pack(w)};
    }),
        M.F);
};

const legs = () => {
    const M = thin(glb(prefix + 'leg.glb'), COUNT.leg, 'leg'), SCALE = 12.72;
    const slim = q => {
        const y = q[1] * SCALE - 10.72, s = 1 - .17 * clamp((y + 6) / 6, 0, 1) - .2 * clamp((y + .8) / 2.2, 0, 1);
        return [ q[0] * s, q[1], q[2] * s ];
    };
    // the Meshy hoof is one unit too long in front and its sole is flat, the original one rises towards the back
    const boot = ([ x, y, z ]) => {
        const t = clamp((-17 - y) / 1.5, 0, 1), short = z + t * (-3.82 + (z + 3.82) * .86 - z);
        return [ x, y + t * .8 * clamp((2.3 - short) / 6.1, 0, 1), short ];
    };
    return [
        [ 'left leg', 0, p => [p[0] * SCALE + 2.8, p[1] * SCALE - 10.72, p[2] * SCALE - .27] ],
        [ 'right leg', 2, p => [-p[0] * SCALE - 3.75, p[1] * SCALE - 10.5, p[2] * SCALE - .27] ]
    ].map(([ name, bone, place ]) => ({name, bone, F : M.F, uv : M.uv, P : M.P.map(q => boot(place(slim(q))))}));
};
const addLegs = (L, overLining) => {
    const KNEE = [ -8.5, 1.7 ];
    L.forEach(({name, bone, P, uv, F}) => {
        put(name, P.map((p, i) => {
            const t = clamp((KNEE[0] + KNEE[1] - p[1]) / (2 * KNEE[1]), 0, 1), s = t * t * (3 - 2 * t);
            return {p, uv : uv[i], w : pack([ [ bone, 1 - s ], [ bone + 1, s ] ])};
        }),
            F);
        const high = P.filter(p => p[1] > -3.4);
        log.push('  through the lining ' + high.filter(p => overLining(p) > 0).length + ' of ' + high.length +
                 ', most ' + Math.max(...high.map(overLining)).toFixed(2));
    });
};

const weapon = () => {
    // the Meshy barrel points to +x
    const M = thin(glb(prefix + 'weapon.glb'), COUNT.weapon, 'weapon'),
          Q = JSON.parse(fs.readFileSync('bron_uklad.json', 'utf8')), RIGID = [ [ 19, 100 ] ];
    const place = p => {
        const q = [ -p[2] * 9.5, p[1] * 11 + .2, p[0] * 9.16 ];
        return [ 0, 1, 2 ].map(k => Q.c[k] + q[0] * Q.x[k] + q[1] * Q.y[k] + q[2] * Q.z[k]);
    };
    put('weapon', M.P.map((p, i) => ({p : place(p), uv : M.uv[i], w : RIGID})), M.F);
    // a clean piece of the mottled skin of the underside
    const under =
        (x, z) => [.3851 + .2534 * (x + .248) - .028 * (z - .384), .2739 - .028 * (x + .248) - .2536 * (z - .384)];
    // Meshy left the back open and the barrel hollow right through: a plate with the mottled skin of the underside closes the back, a dark one the barrel
    const plate = (name, x, outline, uv, front) => {
        const V = outline.map(([ y, z ]) => ({p : place([ x, y, z ]), uv : inCell('weapon', ...uv(y, z)), w : RIGID})),
              F = outline.slice(2).map((_, i) => [0, i + 1, i + 2]),
              n = cross(sub(V[1].p, V[0].p), sub(V[2].p, V[0].p));
        put(name, V, (dot(n, Q.z) > 0 === front) === sign > 0 ? F : F.map(t => [t[0], t[2], t[1]]), true);
    };
    plate('back plate', -.915,
        [ [ .43, -.11 ], [ .43, .11 ], [ -.42, .305 ], [ -.55, .305 ], [ -.55, -.305 ], [ -.42, -.305 ] ],
        (y, z) => under(-.17 + y * .4, .2 + z * .6), false);
    const png = readPng(prefix + 'atlas.png');
    const shade = t0 => {
        const [u, v] = inCell('weapon', ...t0);
        let t = 0;
        for (let y = -4; y < 5; y++)
            for (let x = -4; x < 5; x++)
                for (let c = 0; c < 3; c++)
                    t += png.rgb[(clamp((v * png.h | 0) + y, 0, png.h - 1) * png.w +
                                     clamp((u * png.w | 0) + x, 0, png.w - 1)) *
                                     3 +
                                 c];
        return t / 243;
    };
    const dark = M.T.reduce((b, t) => {
        const x = shade(t);
        return x < b.x ? {x, t} : b;
    }, {x : 1e9});
    log.push('  darkest spot ' + dark.x.toFixed(0));
    plate('barrel end', .757,
        Array.from({length : 14}, (_, i) => [-.18 + .26 * Math.cos(i * Math.PI / 7), .145 * Math.sin(i * Math.PI / 7)]),
        () => dark.t, true);
};

(async () => {
    await MeshoptSimplifier.ready;
    MeshoptSimplifier.useExperimentalFeatures = true;
    const cloth = body().filter(p => p[1] < 3), L = legs();
    addLegs(L, lining(cloth, L.flatMap(l => l.P)));
    tanks();
    weapon();
    bake(texture);
    B.verts = verts;
    B.faces = faces;
    const raw = writeObject(B), used = {};
    for (let e = 0; e < 4; e++)
        chunks[at + e] = {type : chunks[at + e].type, raw : raw[chunks[at + e].type]};
    fs.writeFileSync(out, Buffer.concat(chunks.map(x => x.raw)));
    verts.forEach(v => v.w.forEach(([ b, x ]) => used[b] = (used[b] || 0) + x / 100));
    console.log(log.join('\n'));
    console.log('triangles ' + faces.length + ' vertices ' + verts.length + ' bad sums ' +
                verts.filter(v => v.w.reduce((s, x) => s + x[1], 0) !== 100).length);
    console.log('bones ' + Object.entries(used).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' '));
})();
