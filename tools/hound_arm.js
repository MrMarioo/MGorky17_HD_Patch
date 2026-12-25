const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js'),
      {key} = require('./anim_lib.js');
const [inp, out] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp)), objs = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        objs.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const o = objs.reduce((a, b) => a.verts.length > b.verts.length ? a : b), V = o.verts;
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nor = a => {
          const l = Math.hypot(...a) || 1;
          return a.map(x => x / l);
      };
const Y0 = +(process.env.Y0 || 2.5), K = +(process.env.K || .5), Z0 = .95,
      S = p => p[1] - Y0 - (p[2] > Z0 ? K : +(process.env.K2 || 1.8)) * (p[2] - Z0),
      arm = v => v.p[0] < -3 && v.w.reduce((m, y) => y[1] > m[1] ? y : m)[0] >= 14 &&
                 v.w.reduce((m, y) => y[1] > m[1] ? y : m)[0] <= 17;
{
    const mid = new Map(), nf = [];
    const M = (a, b) => {
        const ka = key(V[a]), kb = key(V[b]);
        if (ka > kb)
            [a, b] = [ b, a ];
        const e = a + ',' + b;
        if (!mid.has(e)) {
            const A = V[a], B = V[b], t = S(A.p) / (S(A.p) - S(B.p)), m = new Map();
            A.w.forEach(([ q, x ]) => m.set(q, (m.get(q) || 0) + x * (1 - t)));
            B.w.forEach(([ q, x ]) => m.set(q, (m.get(q) || 0) + x * t));
            let w = [...m ].sort((x, y) => y[1] - x[1]).slice(0, 4);
            const s = w.reduce((z, x) => z + x[1], 0);
            w = w.map(([ q, x ]) => [q, x * 100 / s]);
            mid.set(e, V.length);
            V.push(
                {...A, p : A.p.map((x, k) => x + (B.p[k] - x) * t), uv : A.uv.map((x, k) => x + (B.uv[k] - x) * t), w});
        }
        return mid.get(e);
    };
    for (const f of o.faces) {
        const d = f.map(a => S(V[a].p));
        if (!f.every(a => arm(V[a])) || f.some(a => V[a].p[2] < .2) || d.every(x => x >= 0) || d.every(x => x < 0)) {
            nf.push(f);
            continue;
        }
        for (let k = 0; k < 3; k++) {
            const a = f[k], b = f[(k + 1) % 3], c = f[(k + 2) % 3];
            if ((d[k] >= 0) !== (d[(k + 1) % 3] >= 0) && (d[k] >= 0) !== (d[(k + 2) % 3] >= 0)) {
                const x = M(a, b), y = M(a, c);
                nf.push([ a, x, y ], [ x, b, c ], [ x, c, y ]);
                break;
            }
        }
    }
    o.faces = nf;
}
const id = new Map(), P = [], w = V.map(v => {
    const k = key(v);
    if (!id.has(k)) {
        id.set(k, P.length);
        P.push(v.p);
    }
    return id.get(k);
});
let vol = 0;
o.faces.forEach(f => {
    const p = f.map(a => P[w[a]]);
    vol += dot(p[0], cr(p[1], p[2]));
});
const sg = Math.sign(vol);
const L = new Int8Array(o.faces.length), em = new Map(),
      cen = o.faces.map(f => [0, 1, 2].map(k => f.reduce((s, a) => s + V[a].p[k], 0) / 3));
o.faces.forEach((f, i) => {
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]], e = a < b ? a + ',' + b : b + ',' + a;
        (em.get(e) || em.set(e, []).get(e)).push(i);
    }
});
{
    const st = [];
    o.faces.forEach((f, i) => {
        if (f.every(a => arm(V[a])) && cen[i][1] < 1 && cen[i][2] > .4) {
            L[i] = 1;
            st.push(i);
        }
    });
    while (st.length) {
        const i = st.pop(), f = o.faces[i];
        for (let k = 0; k < 3; k++) {
            const a = w[f[k]], b = w[f[(k + 1) % 3]];
            for (const j of em.get(a < b ? a + ',' + b : b + ',' + a))
                if (!L[j] && S(cen[j]) < 0) {
                    L[j] = 1;
                    st.push(j);
                }
        }
    }
    {
        const seen = new Uint8Array(L.length);
        for (let i = 0; i < L.length; i++)
            if (!L[i] && !seen[i]) {
                const st = [ i ], q = [];
                seen[i] = 1;
                while (st.length) {
                    const c = st.pop(), f = o.faces[c];
                    q.push(c);
                    for (let k = 0; k < 3; k++) {
                        const a = w[f[k]], b = w[f[(k + 1) % 3]];
                        for (const j of em.get(a < b ? a + ',' + b : b + ',' + a))
                            if (!L[j] && !seen[j]) {
                                seen[j] = 1;
                                st.push(j);
                            }
                    }
                }
                if (q.length < 200) {
                    console.log('luzny odlamek', q.length);
                    for (const c of q)
                        L[c] = 1;
                }
            }
    }
    {
        let m = 0;
        o.faces.forEach((f, i) => {
            if (L[i] || !f.every(a => arm(V[a])) || cen[i][1] < 1.2 || cen[i][1] > 4)
                return;
            const u = f.map(a => V[a].uv),
                  A = Math.abs((u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1]));
            if (A > m) {
                m = A;
                global.UV0 = [ 0, 1 ].map(k => (u[0][k] + u[1][k] + u[2][k]) / 3);
                global.UR = Math.sqrt(A) * .3;
            }
        });
        console.log('uv', UV0, UR);
    }
    console.log('usuwane tr.', L.reduce((a, b) => a + b, 0), 'min z',
        Math.min(...cen.filter((c, i) => L[i]).map(c => c[2])).toFixed(2));
}
const keep = [], he = new Map(), cut = new Set();
o.faces.forEach((f, i) => {
    for (let k = 0; k < 3; k++) {
        const e = w[f[k]] + ',' + w[f[(k + 1) % 3]];
        if (L[i])
            cut.add(e);
        else
            he.set(e, f[k]);
    }
    if (!L[i])
        keep.push(f);
});
const nx = new Map(), src = new Map();
for (const [e, a] of he) {
    const [x, y] = e.split(',').map(Number);
    if (!he.has(y + ',' + x) && cut.has(y + ',' + x)) {
        nx.set(y, x);
        src.set(x, a);
    }
}
const loops = [];
while (nx.size) {
    const s = [...nx.keys() ][0], q = [];
    let c = s;
    while (nx.has(c)) {
        q.push(c);
        const n = nx.get(c);
        nx.delete(c);
        c = n;
    }
    loops.push(q);
    console.log('petla', q.length, c === s ? 'zamknieta' : 'OTWARTA',
        q.map(i => P[i])
            .reduce((a, p) => a.map((x, k) => x + p[k] / q.length), [ 0, 0, 0 ])
            .map(x => x.toFixed(2))
            .join(' '));
}
o.faces = keep;
const add = (p, ref) => {
    V.push({...ref, p, uv : ref.uv.slice(), w : ref.w.map(x => x.slice())});
    return V.length - 1;
};
for (const q of loops) {
    if (q.length < 3)
        continue;
    const R = q.map(i => V[src.get(i)]), n = q.length, c = [ 0, 1, 2 ].map(k => R.reduce((s, v) => s + v.p[k], 0) / n);
    let nn = [ 0, 0, 0 ];
    for (let i = 0; i < n; i++)
        nn = nn.map((x, k) => x + cr(sub(R[i].p, c), sub(R[(i + 1) % n].p, c))[k]);
    nn = nor(nn).map(x => x * sg);
    if (nn[1] > 0)
        nn = nn.map(x => -x);
    const rad = R.reduce((s, v) => s + Math.hypot(...sub(v.p, c)), 0) / n, bulge = +(process.env.H || .35) * rad,
          E = q.map(i => src.get(i));
    const uvs = R.map(v => v.uv), uc = [ 0, 1 ].map(k => uvs.reduce((s, u) => s + u[k], 0) / n);
    const a1 = nor(sub(R[0].p, c)), a2 = nor(cr(nn, a1));
    const best = (process.env.UV || '').split(',').map(Number), u0 = UV0, sc = UR / rad;
    const ring = [ E.map((a) => add(V[a].p.slice(), V[a])) ];
    const uvAt = p => {
        const d = sub(p, c);
        return [ u0[0] + dot(d, a1) * sc, u0[1] + dot(d, a2) * sc ];
    };
    const RN = 4;
    ring[0].forEach(a => V[a].uv = uvAt(V[a].p));
    for (let r = 1; r < RN; r++) {
        const t = r / RN;
        ring.push(E.map((a) => {
            const v = V[a], p = v.p.map((x, k) => x * (1 - t) + c[k] * t + nn[k] * bulge * Math.sin(t * Math.PI / 2)),
                  z = add(p, v);
            V[z].uv = uvAt(p);
            return z;
        }));
    }
    const m = new Map();
    R.forEach(v => v.w.forEach(([ b, x ]) => m.set(b, (m.get(b) || 0) + x)));
    const a = [...m ].sort((x, y) => y[1] - x[1]).slice(0, 4), s = a.reduce((z, x) => z + x[1], 0),
          top = add(c.map((x, k) => x + nn[k] * bulge), R[0]);
    V[top].w = a.map(([ b, x ]) => [b, x * 100 / s]);
    V[top].uv = uvAt(V[top].p);
    for (let r = 0; r < RN - 1; r++)
        for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            o.faces.push([ ring[r][i], ring[r][j], ring[r + 1][j] ], [ ring[r][i], ring[r + 1][j], ring[r + 1][i] ]);
        }
    for (let i = 0; i < n; i++)
        o.faces.push([ ring[RN - 1][i], ring[RN - 1][(i + 1) % n], top ]);
}
{
    const m = new Map(), nv = [];
    for (const t of o.faces)
        for (let k = 0; k < 3; k++) {
            if (!m.has(t[k])) {
                m.set(t[k], nv.length);
                nv.push(V[t[k]]);
            }
            t[k] = m.get(t[k]);
        }
    o.verts = nv;
    console.log('po:', nv.length, 'wierzch.', o.faces.length, 'tr.');
}
const res = [];
let k = 0;
for (let i = 0; i < ch.length; i++) {
    if (ch[i].type !== 4) {
        res.push(ch[i].raw);
        continue;
    }
    const r = writeObject(objs[k++]);
    for (const z of [4, 5, 6, 7])
        res.push(r[z]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
