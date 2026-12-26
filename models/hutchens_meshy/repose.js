// node repose.js in.glb out.glb spec.json [--tris 150000] : tools/glb_pose.js with one more field, "more":{"n":400,"segs":[..]} = extra smoothing between the named segments only, "less":{"n":8,"segs":[..]} = points that belong only to these segments stop being smoothed after n steps
'use strict';
const fs = require('fs'), {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer');
const av = process.argv.slice(2), [ inp, out, sf ] = av, S = JSON.parse(fs.readFileSync(sf, 'utf8')),
      TR = av.includes('--tris') ? +av[av.indexOf('--tris') + 1] : 150000;
const b = fs.readFileSync(inp), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)),
      B0 = 20 + jl + 8;
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type],
          C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
    if (v.byteStride && v.byteStride !== C.BYTES_PER_ELEMENT * n)
        throw Error('stride');
    const o = b.byteOffset + B0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(b.buffer.slice(o, o + a.count * n * C.BYTES_PER_ELEMENT));
};
const sub = (a, c) => a.map((x, k) => x - c[k]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2],
      cr = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]],
      len = a => Math.hypot(...a);
const cap = (p, a, c) => {
    const d = sub(c, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d)));
    return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t);
};
const M = S.segs.map(s => {
    const d0 = sub(s.from[1], s.from[0]), d1 = sub(s.to[1], s.to[0]), l0 = len(d0), l1 = len(d1),
          a = d0.map(x => x / l0), c = d1.map(x => x / l1), ax = cr(a, c), co = dot(a, c), th = S.scale * (s.th || 1),
          st = l1 / l0, tw = (s.twist || 0) * Math.PI / 180;
    console.log(s.name.padEnd(10), 'rozciagniecie', (st / S.scale).toFixed(2), 'obrot',
        (Math.acos(Math.max(-1, Math.min(1, co))) * 57.3).toFixed(0));
    return p => {
        const v = sub(p, s.from[0]), t = dot(v, a), q = v.map((x, k) => (x - a[k] * t) * th + a[k] * t * st),
              cx = cr(ax, q), d = dot(ax, q);
        let r = q.map((x, k) => x * co + cx[k] + ax[k] * d / (1 + co));
        if (tw) {
            const w = cr(c, r), e = dot(c, r), C = Math.cos(tw), Z = Math.sin(tw);
            r = r.map((x, k) => x * C + w[k] * Z + c[k] * e * (1 - C));
        }
        return r.map((x, k) => x + s.to[0][k]);
    };
});
(async () => {
    await MS.ready;
    const pr = j.meshes[0].primitives[0], P0 = acc(pr.attributes.POSITION), T0 = acc(pr.attributes.TEXCOORD_0),
          I0 = Uint32Array.from(acc(pr.indices));
    const [I] = MS.simplify(I0, P0, 3, TR * 3, .02, []);
    const mp = new Map(), src = [], F0 = new Uint32Array(I.length);
    I.forEach((x, i) => {
        if (!mp.has(x)) {
            mp.set(x, src.length);
            src.push(x);
        }
        F0[i] = mp.get(x);
    });
    let F = F0;
    const UO = src.map(() => 0);
    const w = new Map(), W = src.map(x => {
        const k = P0[x * 3] + ',' + P0[x * 3 + 1] + ',' + P0[x * 3 + 2];
        if (!w.has(k))
            w.set(k, w.size);
        return w.get(k);
    }),
          P = [];
    src.forEach((x, i) => P[W[i]] = [ P0[x * 3], P0[x * 3 + 1], P0[x * 3 + 2] ]);
    const m = S.segs.length, hard = p => {
        let bd = 1e9, q = 0;
        S.segs.forEach((s, k) => {
            if ((S.clone || []).some(c => c.to.includes(s.name)))
                return;
            let d = cap(p, ...s.from) / s.r;
            for (const e of s.extra || [])
                d = Math.min(d, cap(p, e[0], e[1]) / e[2]);
            if (d < bd) {
                bd = d;
                q = k;
            }
        });
        return q;
    }, LB = P.map(hard);
    for (const c of S.clone || []) {
        const id = c.from.map(x => S.segs.findIndex(s => s.name === x)),
              td = c.to.map(x => S.segs.findIndex(s => s.name === x)), nv = new Map(), nw = new Map(), add = [];
        const g = i => {
            if (nv.has(i))
                return nv.get(i);
            const w0 = W[i];
            if (!nw.has(w0)) {
                nw.set(w0, P.length);
                const p = P[w0];
                P.push([ 2 * c.mirror - p[0], p[1], p[2] ]);
                const z = id.indexOf(LB[w0]);
                LB.push(td[z < 0 ? 0 : z]);
            }
            const k = src.length;
            src.push(src[i]);
            W.push(nw.get(w0));
            UO.push(10);
            nv.set(i, k);
            return k;
        };
        for (let i = 0; i < F0.length; i += 3) {
            const t = [ F0[i], F0[i + 1], F0[i + 2] ];
            if (t.every(x => id.includes(LB[W[x]])))
                add.push(g(t[0]), g(t[2]), g(t[1]));
        }
        const q = new Uint32Array(F.length + add.length);
        q.set(F);
        q.set(add, F.length);
        F = q;
        console.log('odbicie', c.to.join('+'), add.length / 3, 'tr');
    }
    const n = P.length, N = Array.from({length : n}, () => new Set());
    for (let i = 0; i < F.length; i += 3)
        for (let k = 0; k < 3; k++) {
            const x = W[F[i + k]], y = W[F[i + (k + 1) % 3]];
            if (x !== y) {
                N[x].add(y);
                N[y].add(x);
            }
        }
    let A = new Float32Array(n * m);
    const cnt = new Array(m).fill(0), lab = new Uint8Array(n);
    P.forEach((p, i) => {
        const q = LB[i];
        A[i * m + q] = 1;
        cnt[q]++;
        lab[i] = q;
    });
    console.log(S.segs.map((s, k) => s.name + ':' + cnt[k]).join(' '));
    const NB = N.map(s => [...s]);
    const more = S.more || {n : 0, segs : []}, wide = S.segs.map(s => more.segs.includes(s.name)),
          base = S.smooth || 30;
    const less = S.less || {n : 0, segs : []}, fine = S.segs.map(s => less.segs.includes(s.name));
    let free = null, held = null;
    for (let it = 0; it < base + more.n; it++) {
        if (it === less.n)
            held = P.map((_, i) => fine.reduce((s, ok, k) => s + (ok ? A[i * m + k] : 0), 0) > .98);
        if (it === base)
            free = P.map((_, i) => wide.every((ok, k) => ok || A[i * m + k] < .01));
        const Q = new Float32Array(n * m);
        for (let i = 0; i < n; i++) {
            const e = NB[i];
            if (!e.length || free && !free[i] || held && held[i]) {
                for (let k = 0; k < m; k++)
                    Q[i * m + k] = A[i * m + k];
                continue;
            }
            for (const y of e)
                for (let k = 0; k < m; k++)
                    Q[i * m + k] += A[y * m + k] * .5 / e.length;
            for (let k = 0; k < m; k++)
                Q[i * m + k] += A[i * m + k] * .5;
        }
        A = Q;
    }
    const R = P.map((p, i) => {
        const r = [ 0, 0, 0 ];
        for (let k = 0; k < m; k++) {
            const x = A[i * m + k];
            if (x < 1e-4)
                continue;
            const q = M[k](p);
            for (let c = 0; c < 3; c++)
                r[c] += q[c] * x;
        }
        return r;
    });
    const V = new Float32Array(src.length * 3), T = new Float32Array(src.length * 2);
    src.forEach((x, i) => {
        V.set(R[W[i]], i * 3);
        T[i * 2] = T0[x * 2] + UO[i];
        T[i * 2 + 1] = T0[x * 2 + 1];
    });
    const near = {};
    src.forEach((x, i) => {
        const l = [];
        for (let k = 0; k < m; k++)
            if (A[W[i] * m + k] > .02)
                l.push(k);
        near[Math.fround(T0[x * 2] + UO[i]).toFixed(5) + ',' + Math.fround(T0[x * 2 + 1]).toFixed(5)] = l;
    });
    fs.writeFileSync(out + '.seg.json', JSON.stringify(near));
    if (S.weights) {
        const q = {};
        src.forEach((x, i) => {
            const l = [];
            for (let k = 0; k < m; k++) {
                const e = A[W[i] * m + k];
                if (e > .01)
                    l.push([ k, +e.toFixed(3) ]);
            }
            q[Math.fround(T0[x * 2] + UO[i]).toFixed(5) + ',' + Math.fround(T0[x * 2 + 1]).toFixed(5)] = l;
        });
        fs.writeFileSync(out + '.w.json', JSON.stringify(q));
    }
    const bi = v => Buffer.from(v.buffer, v.byteOffset, v.byteLength), iv = j.bufferViews[j.images[0].bufferView],
          img = b.subarray(B0 + (iv.byteOffset || 0), B0 + (iv.byteOffset || 0) + iv.byteLength),
          parts = [ bi(V), bi(T), bi(F), img ], views = [];
    let o = 0;
    const bin = [];
    for (const q of parts) {
        views.push({buffer : 0, byteOffset : o, byteLength : q.length});
        const z = (4 - q.length % 4) % 4;
        bin.push(q, Buffer.alloc(z));
        o += q.length + z;
    }
    const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
    R.forEach(r => r.forEach((x, k) => {
        lo[k] = Math.min(lo[k], x);
        hi[k] = Math.max(hi[k], x);
    }));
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
            {bufferView : 0, componentType : 5126, count : src.length, type : 'VEC3', min : lo, max : hi},
            {bufferView : 1, componentType : 5126, count : src.length, type : 'VEC2'},
            {bufferView : 2, componentType : 5125, count : F.length, type : 'SCALAR'}
        ]
    };
    let js = Buffer.from(JSON.stringify(J));
    js = Buffer.concat([ js, Buffer.alloc((4 - js.length % 4) % 4, 32) ]);
    const BN = Buffer.concat(bin), h = Buffer.alloc(20);
    h.write('glTF', 0, 'latin1');
    h.writeUInt32LE(2, 4);
    h.writeUInt32LE(28 + js.length + BN.length, 8);
    h.writeUInt32LE(js.length, 12);
    h.write('JSON', 16, 'latin1');
    const h2 = Buffer.alloc(8);
    h2.writeUInt32LE(BN.length, 0);
    h2.write('BIN\0', 4, 'latin1');
    fs.writeFileSync(out, Buffer.concat([ h, js, h2, BN ]));
    console.log('tr', F.length / 3, 'bbox', lo.map(x => x.toFixed(1)).join(), hi.map(x => x.toFixed(1)).join());
})();
