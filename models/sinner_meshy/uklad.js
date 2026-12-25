// node uklad.js in.glb texture.png OUT_PREFIX : detaches the arms (the original ones hinge further forward and swing up to 166 degrees), closes both sides with skin and deepens the slot around the toothed disc; writes OUT_PREFIX_{cialo,rekaL,rekaP}.glb in units of frame 476
'use strict';
const fs = require('fs');
const [inp, texF, out] = process.argv.slice(2);
const b = fs.readFileSync(inp), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const S = 12.6, OFF = [ 0, -2.6, -2.6 ];
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type],
          C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType],
          o = b.byteOffset + B0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(b.buffer.slice(o, o + a.count * n * C.BYTES_PER_ELEMENT));
};
const ts = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const tex = new Function('require',
    ts.slice(0, ts.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require)(texF);
const sub = (a, c) => a.map((x, k) => x - c[k]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2],
      cr = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]],
      un =
          a => {
              const l = Math.hypot(...a) || 1;
              return a.map(x => x / l);
          },
      av = L => [0, 1, 2].map(k => L.reduce((s, p) => s + p[k], 0) / L.length),
      dist = (a, c) => Math.hypot(...sub(a, c));
const pr = j.meshes[0].primitives[0], P0 = acc(pr.attributes.POSITION), T0 = acc(pr.attributes.TEXCOORD_0),
      I0 = acc(pr.indices);

const id = new Map(), Q = [], W = new Uint32Array(P0.length / 3);
for (let i = 0; i < W.length; i++) {
    const p = [ P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2] ], k = p.join();
    if (!id.has(k)) {
        id.set(k, Q.length);
        Q.push(p.map((x, e) => x * S + OFF[e]));
    }
    W[i] = id.get(k);
}
const n = Q.length, F = [], NB = Array.from({length : n}, () => []), Nn = Array.from({length : n}, () => [0, 0, 0]);
for (let i = 0; i < I0.length; i += 3) {
    const t = [ I0[i], I0[i + 1], I0[i + 2] ], w = t.map(x => W[x]);
    if (w[0] === w[1] || w[1] === w[2] || w[0] === w[2])
        continue;
    F.push(t);
    const c = cr(sub(Q[w[1]], Q[w[0]]), sub(Q[w[2]], Q[w[0]]));
    for (let k = 0; k < 3; k++) {
        NB[w[k]].push(w[(k + 1) % 3]);
        NB[w[(k + 1) % 3]].push(w[k]);
        for (let e = 0; e < 3; e++)
            Nn[w[k]][e] += c[e];
    }
}

// everything beyond a plane across the root of the upper arm
const ROOT = [ 3.3, -3.65, 1.9 ], ELBOW = [ 5.1, -4.8, 1.6 ], DIR = un(sub(ELBOW, ROOT));
const arm = p => {
    const q = sub([ Math.abs(p[0]), p[1], p[2] ], ROOT), d = dot(q, DIR);
    return d > 0 && (q[0] > 1.1 || (p[1] < -5.5 && q[0] > 0) || Math.hypot(...q.map((x, k) => x - DIR[k] * d)) < 1.15);
};
const own = new Int8Array(n).fill(-1);
[ELBOW, [ -ELBOW[0], ELBOW[1], ELBOW[2] ]].forEach((seed, r) => {
    let q = 0, bd = 1e9, c = 1;
    Q.forEach((p, i) => {
        const e = dist(p, seed);
        if (e < bd) {
            bd = e;
            q = i;
        }
    });
    const T = [ q ];
    own[q] = r;
    while (T.length)
        for (const y of NB[T.pop()])
            if (own[y] < 0 && arm(Q[y])) {
                own[y] = r;
                T.push(y);
                c++;
            }
    console.log('reka', r, 'punktow', c);
});
const side = F.map(t => {
    const o = t.map(x => own[W[x]]);
    return o[0] >= 0 && o[0] === o[1] && o[1] === o[2] ? o[0] : -1;
});
// the trunk is cut at the shoulder, the arm itself a bit further out, where it is round and closes with a clean dome
const CUT = .45, sideA = side.map((o, i) => o < 0 || F[i].some(x => {
    const p = Q[W[x]];
    return dot(sub([ Math.abs(p[0]), p[1], p[2] ], ROOT), DIR) < CUT;
})
                                                ? -1
                                                : o);
const loops = (side, r) => {
    const E = new Map(), nx = new Map(), R = [];
    F.forEach((t, i) => {
        if (side[i] === r)
            for (let k = 0; k < 3; k++)
                E.set(W[t[k]] * n + W[t[(k + 1) % 3]], [ W[t[k]], W[t[(k + 1) % 3]] ]);
    });
    for (const [, [ a, c ]] of E)
        if (!E.has(c * n + a))
            nx.set(a, c);
    while (nx.size) {
        let a = nx.keys().next().value;
        const L = [];
        while (nx.has(a)) {
            L.push(a);
            const c = nx.get(a);
            nx.delete(a);
            a = c;
        }
        if (L.length > 2)
            R.push(L);
    }
    return R.sort((x, y) => y.length - x.length);
};
const lp = [ side, sideA ].map(a => [0, 1].map(r => loops(a, r)));
lp.flat().forEach((L, r) => {
    console.log('petle', r, L.map(l => l.length + ':' + av(l.map(x => Q[x])).map(v => v.toFixed(1)).join()).join(' '));
    for (const l of L)
        for (let it = 0; it < 40; it++) {
            const q = l.map((x, k) => av([ Q[l[(k + l.length - 1) % l.length]], Q[x], Q[l[(k + 1) % l.length]] ]));
            l.forEach((x, k) => Q[x] = q[k]);
        }
});

const mesh = () => ({P : [], T : [], I : [], m : new Map()}), put = (M, p, u) => {
    M.P.push(...p);
    M.T.push(...u);
    return M.P.length / 3 - 1;
}, vtx = (M, i) => {
    if (!M.m.has(i))
        M.m.set(i, put(M, Q[W[i]], [ T0[i * 2], T0[i * 2 + 1] ]));
    return M.m.get(i);
};
// closes the top of an arm with a dome that repeats the skin just below the cut, mirrored, so the muscle stripes run on
const skinCap = (M, L, dir, dome, flip) => {
    const N = M.P.length / 3, up = [...Array(N).keys() ], root = i => {
        while (up[i] !== i)
            i = up[i] = up[up[i]];
        return i;
    };
    for (let i = 0; i < M.I.length; i += 3) {
        up[root(M.I[i])] = root(M.I[i + 1]);
        up[root(M.I[i + 1])] = root(M.I[i + 2]);
    }
    const C = av(L.map(x => Q[x])), R = L.reduce((s, x) => s + dist(Q[x], C), 0) / L.length, K = 10, near = [];
    for (let i = 0; i < N; i++) {
        const p = M.P.slice(i * 3, i * 3 + 3);
        if (dist(p, C) < R * 3.2)
            near.push({p, i, g : root(i)});
    }
    const size = new Map();
    near.forEach(q => size.set(q.g, (size.get(q.g) || 0) + 1));
    const big = near.filter(q => size.get(q.g) > 40);
    const closest = (p, l, m) => {
        const best = [];
        for (const q of l) {
            const e = Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]);
            if (best.length === m && e >= best[m - 1][0])
                continue;
            let i = best.length;
            while (i && best[i - 1][0] > e)
                i--;
            best.splice(i, 0, [ e, q ]);
            best.length = Math.min(best.length, m);
        }
        return best;
    };
    const at = (c, k) => {
        const e = k / K * Math.PI / 2, v = sub(Q[L[c]], C), h = dot(v, dir), f = Math.cos(e);
        return C.map((x, q) => x + (v[q] - dir[q] * h) * f + dir[q] * (h * f + R * dome * Math.sin(e)));
    };
    const below = (c, k) => sub(Q[L[c]], dir.map(x => x * k / K * R * 1.3));
    const isl = new Map(big.map(q => [q.g, []])), made = new Map();
    big.forEach(q => isl.get(q.g).push(q));
    const vert = (c, k, g) => {
        const key = c + ',' + k + ',' + g;
        if (!made.has(key)) {
            const l = closest(below(c, k), isl.get(g), 4), w = l.map(x => 1 / (x[0] + 1e-7)),
                  t = w.reduce((x, y) => x + y);
            made.set(
                key, put(M, at(c, k), [ 0, 1 ].map(q => l.reduce((x, y, n) => x + M.T[y[1].i * 2 + q] * w[n], 0) / t)));
        }
        return made.get(key);
    };
    for (let k = 0; k < K; k++)
        for (let c = 0; c < L.length; c++) {
            const e = (c + 1) % L.length, g = closest(av([ below(c, k), below(e, k + 1) ]), big, 1)[0][1].g;
            for (const q of [[ [ e, k ], [ c, k ], [ c, k + 1 ] ], [ [ e, k ], [ c, k + 1 ], [ e, k + 1 ] ]])
                M.I.push(...(flip ? [ q[0], q[2], q[1] ] : q).map(x => vert(...x, g)));
        }
    console.log('nasada ze skora', C.map(x => x.toFixed(2)).join(), 'promien', R.toFixed(2), 'wyspy', isl.size);
};
const save = (M, f) => {
    const bi = v => Buffer.from(v.buffer, v.byteOffset, v.byteLength), iv = j.bufferViews[j.images[0].bufferView],
          img = b.subarray(B0 + (iv.byteOffset || 0), B0 + (iv.byteOffset || 0) + iv.byteLength), views = [], bin = [];
    let o = 0;
    for (const q of [bi(Float32Array.from(M.P)), bi(Float32Array.from(M.T)), bi(Uint32Array.from(M.I)), img]) {
        const z = (4 - q.length % 4) % 4;
        views.push({buffer : 0, byteOffset : o, byteLength : q.length});
        bin.push(q, Buffer.alloc(z));
        o += q.length + z;
    }
    const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
    M.P.forEach((x, i) => {
        lo[i % 3] = Math.min(lo[i % 3], x);
        hi[i % 3] = Math.max(hi[i % 3], x);
    });
    const J = {
        asset : {version : '2.0'},
        scene : 0,
        scenes : [ {nodes : [ 0 ]} ],
        nodes : [ {mesh : 0} ],
        meshes : [ {primitives : [ {attributes : {POSITION : 0, TEXCOORD_0 : 1}, indices : 2, material : 0} ]} ],
        materials : [ {pbrMetallicRoughness : {baseColorTexture : {index : 0}}} ],
        textures : [ {source : 0} ],
        images : [ {bufferView : 3, mimeType : j.images[0].mimeType} ],
        bufferViews : views,
        buffers : [ {byteLength : o} ],
        accessors : [
            {bufferView : 0, componentType : 5126, count : M.P.length / 3, type : 'VEC3', min : lo, max : hi},
            {bufferView : 1, componentType : 5126, count : M.T.length / 2, type : 'VEC2'},
            {bufferView : 2, componentType : 5125, count : M.I.length, type : 'SCALAR'}
        ]
    };
    let js = Buffer.from(JSON.stringify(J));
    js = Buffer.concat([ js, Buffer.alloc((4 - js.length % 4) % 4, 32) ]);
    const BN = Buffer.concat(bin), h = Buffer.alloc(20), h2 = Buffer.alloc(8);
    h.write('glTF', 0, 'latin1');
    h.writeUInt32LE(2, 4);
    h.writeUInt32LE(28 + js.length + BN.length, 8);
    h.writeUInt32LE(js.length, 12);
    h.write('JSON', 16, 'latin1');
    h2.writeUInt32LE(BN.length, 0);
    h2.write('BIN\0', 4, 'latin1');
    fs.writeFileSync(f, Buffer.concat([ h, js, h2, BN ]));
    console.log(f.split('/').pop(), 'tr', M.I.length / 3, 'zakres', lo.map(x => x.toFixed(2)).join(),
        hi.map(x => x.toFixed(2)).join());
};

const body = mesh();
F.forEach((t, i) => {
    if (side[i] < 0)
        body.I.push(...t.map(x => vtx(body, x)));
});
[1, -1].forEach((s, r) => {
    const LB = lp[0][r][0], L = lp[1][r][0], C = av(L.map(x => Q[x])), M = mesh(), dir = un(L.reduce((e, x, k) => {
        const c = cr(sub(Q[x], C), sub(Q[L[(k + 1) % L.length]], C));
        return e.map((v, q) => v + c[q]);
    }, [ 0, 0, 0 ])), up = dot(dir, [ s * DIR[0], DIR[1], DIR[2] ]) < 0 ? dir : dir.map(x => -x);
    F.forEach((t, i) => {
        if (sideA[i] === r)
            M.I.push(...t.map(x => vtx(M, x)));
    });
    skinCap(M, L, up, 1);
    skinCap(body, LB, up.map(x => -x), .25, true);
    save(M, out + (r ? '_rekaP.glb' : '_rekaL.glb'));
});
// slot: skin inside the circle of the disc moves out to its rim, the walls stay
const DISC = {
    c : [ .2, -1.63, 6.27 ],
    ry : 4.5,
    rz : 4,
    flat : .62,
    edge : .95
};
let moved = 0, deep = 0;
for (let i = 0; i < body.P.length; i += 3) {
    const x = Math.abs(body.P[i] - DISC.c[0]), y = (body.P[i + 1] - DISC.c[1]) / DISC.ry,
          z = (body.P[i + 2] - DISC.c[2]) / DISC.rz, l = Math.hypot(y, z),
          e = Math.max(0, Math.min(1, (DISC.edge - x) / (DISC.edge - DISC.flat))),
          f = Math.max(0, Math.min(1, (6.4 - body.P[i + 2]) / .8)), w = e * e * (3 - 2 * e) * f;
    if (l >= 1 || !w)
        continue;
    const k = 1 + (1 / l - 1) * w;
    body.P[i + 1] = DISC.c[1] + y * k * DISC.ry;
    body.P[i + 2] = DISC.c[2] + z * k * DISC.rz;
    moved++;
    deep = Math.max(deep, (k - 1) * Math.hypot(y * DISC.ry, z * DISC.rz));
}
console.log('szczelina: punktow', moved, 'najglebiej', deep.toFixed(2));
save(body, out + '_cialo.glb');
