// node weapon2msh.js in.glb orig.msh out.msh [--tris 4000] [--rot K] [--squash x,y,z] [--scale S] [--move x,y,z] [--turn axis,deg] [--multi]
// Fits a rigid weapon to the original: tries 24 rotations, --rot K forces one from the printed list.
// --multi: original with several objects; the new mesh goes into the first, the others collapse to a point.
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js'),
      {MeshoptSimplifier : MS} = require('meshoptimizer');
const av = process.argv.slice(2), [ inp, of, out ] = av, arg = (k, d) => {
    const i = av.indexOf(k);
    return i >= 0 ? av[i + 1] : d;
}, TR = +arg('--tris', 4000);

function glb(file) {
    const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)),
          bin = 20 + jl + 8;
    const acc = i => {
        const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type],
              C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType],
              cs = C.BYTES_PER_ELEMENT;
        if (v.byteStride && v.byteStride !== cs * n)
            throw Error('stride');
        const o = bin + (v.byteOffset || 0) + (a.byteOffset || 0),
              s = b.buffer.slice(b.byteOffset + o, b.byteOffset + o + a.count * n * cs);
        const r = new C(s);
        return C === Uint16Array ? Uint32Array.from(r) : r;
    };
    if (j.meshes.length > 1 || j.meshes[0].primitives.length > 1)
        console.log('UWAGA: wiecej niz jedna siatka');
    const p = j.meshes[0].primitives[0];
    return {P : acc(p.attributes.POSITION), T : acc(p.attributes.TEXCOORD_0), I : acc(p.indices)};
}

let sd = 7;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
const sample = (T, n) => {
    const c = [];
    let s = 0;
    for (const [a, b, d] of T) {
        const u = b.map((x, k) => x - a[k]), v = d.map((x, k) => x - a[k]);
        s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
        c.push(s);
    }
    const o = [];
    for (let i = 0; i < n; i++) {
        const r = rnd() * s;
        let l = 0, h = c.length - 1;
        while (l < h) {
            const m = (l + h) >> 1;
            c[m] < r ? l = m + 1 : h = m;
        }
        let a = rnd(), b = rnd();
        if (a + b > 1) {
            a = 1 - a;
            b = 1 - b;
        }
        const t = T[l];
        o.push([ 0, 1, 2 ].map(k => t[0][k] + (t[1][k] - t[0][k]) * a + (t[2][k] - t[0][k]) * b));
    }
    return o;
};
const mul = (R, p) => R.map(r => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]),
      mm = (A, B) => A.map(r => [0, 1, 2].map(k => r[0] * B[0][k] + r[1] * B[1][k] + r[2] * B[2][k]));
const near = (p, Q) => {
    let b = 1e18, q = null;
    for (const c of Q) {
        const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2;
        if (d < b) {
            b = d;
            q = c;
        }
    }
    return [ q, b ];
};
const bb = P => {
    const l = [ 1e9, 1e9, 1e9 ], h = [ -1e9, -1e9, -1e9 ];
    for (const p of P)
        for (let k = 0; k < 3; k++) {
            if (p[k] < l[k])
                l[k] = p[k];
            if (p[k] > h[k])
                h[k] = p[k];
        }
    return [ l, h ];
};
const rodr = (ax, a) => {
    const [x, y, z] = ax, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
    return [
        [ t * x * x + c, t * x * y - s * z, t * x * z + s * y ],
        [ t * x * y + s * z, t * y * y + c, t * y * z - s * x ], [ t * x * z - s * y, t * y * z + s * x, t * z * z + c ]
    ];
};
(async () => {
    await MS.ready;
    const ch = readChunks(fs.readFileSync(of)), at = ch.findIndex(c => c.type === 4);
    const MULTI = av.includes('--multi'), ATS = ch.map((c, i) => c.type === 4 ? i : -1).filter(i => i >= 0);
    if (ATS.length !== 1 && !MULTI)
        throw Error('oryginal ma kilka obiektow (uzyj --multi)');
    const OS = ATS.map(j => parseObject(ch[j].raw, ch[j + 1].raw, ch[j + 2].raw, ch[j + 3].raw)),
          O = {verts : OS.flatMap(o => o.verts), faces : []};
    {
        let k = 0;
        for (const o of OS) {
            O.faces.push(...o.faces.map(f => f.map(i => i + k)));
            k += o.verts.length;
        }
    }
    const OT = O.faces.map(f => f.map(i => O.verts[i].p));
    const g = glb(inp);
    let [idx, err] = MS.simplify(g.I, g.P, 3, TR * 3, .05, []);
    if (idx.length > TR * 3 * 1.15)
        [idx, err] = MS.simplify(g.I, g.P, 3, TR * 3, .5, []);
    const mp = new Map(), NV = [], NF = [];
    for (let i = 0; i < idx.length; i += 3)
        NF.push([ 0, 1, 2 ].map(k => {
            const x = idx[i + k];
            if (!mp.has(x)) {
                mp.set(x, NV.length);
                NV.push(
                    {p : [ g.P[x * 3], g.P[x * 3 + 1], g.P[x * 3 + 2] ], uv : [ g.T[x * 2], g.T[x * 2 + 1] ], w : []});
            }
            return mp.get(x);
        }));
    const NT = NF.map(f => f.map(i => NV[i].p)), SO = sample(OT, 500), SN = sample(NT, 500), [ ol, oh ] = bb(OT.flat()),
          dO = Math.max(...oh.map((x, k) => x - ol[k]));
    const perms = [ [ 0, 1, 2 ], [ 0, 2, 1 ], [ 1, 0, 2 ], [ 1, 2, 0 ], [ 2, 0, 1 ], [ 2, 1, 0 ] ], C = [];
    for (const p of perms)
        for (let s = 0; s < 8; s++) {
            const R = p.map((c, r) => [0, 1, 2].map(k => k === c ? ((s >> r) & 1 ? -1 : 1) : 0));
            const d = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) -
                      R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) +
                      R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
            if (d > 0)
                C.push(R);
        }
    const fit = (R0, free) => {
        let R = R0;
        const Q0 = SN.map(p => mul(R, p)), [ l, h ] = bb(NV.map(v => mul(R, v.p)));
        let s = dO / Math.max(...h.map((x, k) => x - l[k])),
            t = [ 0, 1, 2 ].map(k => (ol[k] + oh[k]) / 2 - (l[k] + h[k]) / 2 * s), e = 0;
        for (let it = 0; it < 22; it++) {
            const Q = SN.map(p => mul(R, p).map((x, k) => x * s + t[k])), pr = [];
            e = 0;
            Q.forEach((q, i) => {
                const [c, d] = near(q, SO);
                pr.push([ SN[i], c ]);
                e += d;
            });
            SO.forEach(o => {
                let b = 1e18, m = 0;
                for (let i = 0; i < Q.length; i++) {
                    const q = Q[i], d = (q[0] - o[0]) ** 2 + (q[1] - o[1]) ** 2 + (q[2] - o[2]) ** 2;
                    if (d < b) {
                        b = d;
                        m = i;
                    }
                }
                pr.push([ SN[m], o ]);
                e += b;
            });
            const n = pr.length, ca = [ 0, 0, 0 ], cb = [ 0, 0, 0 ], A = pr.map(([ a, b ]) => [mul(R, a), b]);
            for (const [a, b] of A)
                for (let k = 0; k < 3; k++) {
                    ca[k] += a[k] / n;
                    cb[k] += b[k] / n;
                }
            if (free) {
                let H = [ [ 1e-6, 0, 0 ], [ 0, 1e-6, 0 ], [ 0, 0, 1e-6 ] ], r = [ 0, 0, 0 ];
                for (const [a, b] of A) {
                    const x = a.map((v, k) => (v - ca[k]) * s), y = b.map((v, k) => v - cb[k]),
                          c = [ x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0] ],
                          q = x[0] ** 2 + x[1] ** 2 + x[2] ** 2;
                    for (let i = 0; i < 3; i++) {
                        r[i] += c[i];
                        for (let j = 0; j < 3; j++)
                            H[i][j] += (i === j ? q : 0) - x[i] * x[j];
                    }
                }
                for (let i = 0; i < 3; i++) {
                    const p = H[i][i];
                    for (let j = 0; j < 3; j++)
                        if (j !== i) {
                            const f = H[j][i] / p;
                            for (let k = 0; k < 3; k++)
                                H[j][k] -= f * H[i][k];
                            r[j] -= f * r[i];
                        }
                }
                const w = r.map((x, i) => x / H[i][i]), a = Math.hypot(...w);
                if (a > 1e-6)
                    R = mm(rodr(w.map(x => x / a), Math.min(a, .08)), R);
            }
            let nu = 0, de = 0;
            const ca2 = [ 0, 0, 0 ];
            for (const [a] of pr) {
                const q = mul(R, a);
                for (let k = 0; k < 3; k++)
                    ca2[k] += q[k] / n;
            }
            for (const [a, b] of pr) {
                const q = mul(R, a);
                for (let k = 0; k < 3; k++) {
                    nu += (q[k] - ca2[k]) * (b[k] - cb[k]);
                    de += (q[k] - ca2[k]) ** 2;
                }
            }
            const s1 = nu / de;
            s = Math.max(s * .97, Math.min(s * 1.03, s1));
            t = cb.map((x, k) => x - ca2[k] * s);
        }
        const [a, b] = bb(NV.map(v => mul(R, v.p).map((x, k) => x * s + t[k])));
        return {R, s, t, e : Math.sqrt(e / 1000) / dO, a, b};
    };
    const r1 = C.map((R, k) => ({k, ...fit(R, false)})).sort((a, b) => a.e - b.e),
          c = r1.slice(0, 5).map(x => ({k : x.k, ...fit(C[x.k], true)})).sort((a, b) => a.e - b.e);
    console.log(out.split(/[\\/]/).pop(), 'tr', NF.length, 'w', NV.length,
        '| obroty:', c.map(x => `${x.k}:${(x.e * 100).toFixed(2)}`).join(' '));
    let F = arg('--rot') !== undefined ? fit(C[+arg('--rot')], !av.includes('--axis')) : c[0];
    const sc = +arg('--scale', 1), mv = arg('--move', '0,0,0').split(',').map(Number), tn = arg('--turn');
    let X = v => mul(F.R, v).map((x, k) => x * F.s + F.t[k]);
    let D = [ [ 1, 0, 0 ], [ 0, 1, 0 ], [ 0, 0, 1 ] ];
    if (tn)
        for (const q of tn.split(';')) {
            const [o, a] = q.split(',');
            D = mm(rodr([ +(o === 'x'), +(o === 'y'), +(o === 'z') ], a * Math.PI / 180), D);
        }
    const sq = arg('--squash', '1,1,1').split(',').map(Number);
    for (const v of NV)
        v.p = mul(D, X(v.p)).map((x, k) => x * sc * sq[k] + mv[k]);
    const vol = (V, Fc) => Fc.reduce((s, f) => {
        const [a, b, c] = f.map(i => V[i].p);
        return s + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) +
               a[2] * (b[0] * c[1] - b[1] * c[0]);
    }, 0);
    const vo = vol(O.verts, O.faces), vn = vol(NV, NF);
    if (vo * vn < 0)
        NF.forEach(f => f.reverse());
    const w = writeObject({verts : NV, faces : NF}), WX = ATS.slice(1).map(j => {
        const o = OS[ATS.indexOf(j)];
        for (const v of o.verts)
            v.p = [ 0, 0, 0 ];
        return [ j, writeObject(o) ];
    }),
          res = ch.map((x, i) => {
              if (i >= at && i < at + 4)
                  return w[x.type];
              for (const [j, q] of WX)
                  if (i >= j && i < j + 4)
                      return q[x.type];
              return x.raw;
          });
    fs.writeFileSync(out, Buffer.concat(res));
    const obj = (o, m) => `usemtl t${m}\n` + o.verts.map(v => 'v ' + v.p.join(' ')).join('\n') + '\n' +
                          o.verts.map(v => `vt ${v.uv[0]} ${1 - v.uv[1]}`).join('\n') + '\n' +
                          o.faces.map(f => 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ')).join('\n') + '\n';
    fs.writeFileSync(out + '.orig.obj', obj(O, 0));
    fs.writeFileSync(out + '.obj', obj({verts : NV, faces : NF}, 1));
    const [a, b] = bb(NV.map(v => v.p));
    console.log('  oryginal', ol.map(x => x.toFixed(1)).join(), oh.map(x => x.toFixed(1)).join(), '| nowy',
        a.map(x => x.toFixed(1)).join(), b.map(x => x.toFixed(1)).join(), '| strony', vo > 0 ? '+' : '-',
        vo * vn < 0 ? 'odwrocone' : '');
})();
