// node assemble.js simplified.glb posed.glb.w.json pose.json texture.png out.msh
// The mesh stands in frame 3529. Bone weights are set from the joints of that frame, then every vertex is taken back to the rest pose with its own blend of bone matrices.
const fs = require('fs'), A = require('../../tools/anim_lib.js'),
      {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [mesh, wf, sf, tex, out] = process.argv.slice(2), FRAME = 3529;
const B = A.bfr('../_test_anim/pliki/mac_fadden.bfr'), SEG = JSON.parse(fs.readFileSync(sf, 'utf8')).segs,
      SW = JSON.parse(fs.readFileSync(wf, 'utf8')), TX = readPng(tex);
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      un = a => a.map(x => x / Math.hypot(...a)), add = (a, b) => a.map((x, k) => x + b[k]);
const sm = x => {
    const t = Math.min(1, Math.max(0, x));
    return t * t * (3 - 2 * t);
};
// 0 before the joint, 1 behind it, blended over +-h
const step = (t, h) => sm((t + h) / (2 * h));

const G = fs.readFileSync(mesh), jl = G.readUInt32LE(12), J = JSON.parse(G.toString('utf8', 20, 20 + jl));
const acc = (i, n, C) => {
    const a = J.accessors[i], p = G.byteOffset + 28 + jl + J.bufferViews[a.bufferView].byteOffset;
    return new C(G.buffer.slice(p, p + a.count * n * 4));
};
const P0 = acc(0, 3, Float32Array), T0 = acc(1, 2, Float32Array), I0 = acc(2, 1, Uint32Array);
// used vertices, and groups of vertices that share a position across the uv seams
const id = new Map(), V = [], F = [], grp = new Map(), U = [];
for (let i = 0; i < I0.length; i += 3)
    F.push([ 0, 1, 2 ].map(k => {
        const x = I0[i + k];
        if (!id.has(x)) {
            const p = [...P0.subarray(x * 3, x * 3 + 3) ], uv = [...T0.subarray(x * 2, x * 2 + 2) ], key = p.join();
            if (!grp.has(key)) {
                grp.set(key, U.length);
                U.push({p, l : SW[uv[0].toFixed(5) + ',' + uv[1].toFixed(5)], uv : [], n : new Set()});
            }
            U[grp.get(key)].uv.push(uv);
            id.set(x, V.length);
            V.push({uv, g : grp.get(key)});
        }
        return id.get(x);
    }));
if (U.some(u => !u.l))
    throw Error('brak wag odcinkow');
F.forEach(f => f.forEach((a, k) => {
    const b = f[(k + 1) % 3];
    U[V[a].g].n.add(V[b].g);
    U[V[b].g].n.add(V[a].g);
}));
const color = uv => {
    const x = Math.min(TX.w - 1, Math.max(0, Math.floor(uv[0] * TX.w))),
          y = Math.min(TX.h - 1, Math.max(0, Math.floor(uv[1] * TX.h)));
    return [...TX.rgb.subarray((y * TX.w + x) * 3, (y * TX.w + x) * 3 + 3) ];
};
for (const u of U) {
    u.c = u.uv.map(color).reduce(add).map(x => x / u.uv.length);
    u.s = {};
    u.l.forEach(([ k, w ]) => u.s[SEG[k].name] = w);
}
const to = (n, k) => SEG.find(s => s.name === n).to[k];
const JOINT = {
    ARM : {
        P : [ [ -2.77, 20.24, 1.15 ], [ -3.51, 16.14, 2.67 ], [ -3.41, 13.81, 4.79 ], [ -3.53, 13.02, 5.1 ] ],
        L : [ [ 2.12, 20.76, -.36 ], [ 2.38, 16.89, -2.48 ], [ 3.27, 13.87, -2.41 ], [ 3.51, 13.08, -2.39 ] ]
    },
    LEG : {
        P : [ [ -1.94, 14.51, .13 ], [ -1.35, 7.55, 2.51 ], [ -1.35, 1.93, .95 ] ],
        L : [ [ 1.91, 14.52, -.25 ], [ 1.24, 7.18, -.36 ], [ 1.16, 1.82, -2.67 ] ]
    }
};
const BONE = {
    ARM : {P : [ 17, 18, 19, 20 ], L : [ 9, 10, 11, 12 ]},
    LEG : {P : [ 30, 31, 32 ], L : [ 1, 2, 3 ]},
    PELVIS : {P : 29, L : 0},
    COLLAR : {P : 16, L : 8}
};
// distance behind the plane that halves the bend at joint k
const past = (p, q, k, end) => {
    const a = un(sub(q[k], q[k - 1])), b = un(sub(q[k + 1] || end, q[k]));
    return dot(sub(p, q[k]), un(add(a, b)));
};
const chain = (bones, shares) => {
    let left = 1;
    const r = [];
    for (let k = bones.length - 1; k > 0; k--) {
        r.push([ bones[k], left * shares[k - 1] ]);
        left *= 1 - shares[k - 1];
    }
    r.push([ bones[0], left ]);
    return r;
};
const arm = (h, p) => {
    const q = JOINT.ARM[h], tip = to('palce ' + h, 1), wide = h === 'P' ? [ .42, .13, .9 ] : [ .37, .06, .93 ];
    const thumb = sm((dot(sub(p, q[3]), un(wide)) - .3) / .2);
    return chain(BONE.ARM[h],
        [ step(past(p, q, 1), .75), step(past(p, q, 2), .22), step(past(p, q, 3, tip), .28) * (1 - thumb) ]);
};
const leg = (h, p) => {
    const q = JOINT.LEG[h], toe = add(q[2], [ 0, -1, .35 ]);
    return chain(BONE.LEG[h], [ step(past(p, q, 1), 1), step(past(p, q, 2, toe), .55) ]);
};
const trunk = p => {
    const [x, y, z] = p, r = [];
    const width = .2 + .8 * sm((y - 11.6) / 1.6), left = sm((x + .03 + width) / (2 * width));
    const spine = step(y - 15.9, 1.3), chest = step(y - 19, 1.5);
    for (const [h, s] of [[ 'P', 1 - left ], [ 'L', left ]]) {
        const q = JOINT.LEG[h], n = un(add([ 0, -1, 0 ], un(sub(q[1], q[0])))),
              low = 2 - 1.7 * sm((Math.abs(x) - .1) / 2.2), thigh = step(dot(sub(p, q[0]), n) - low, 1.5) * (1 - spine);
        leg(h, p).forEach(([ b, w ]) => r.push([ b, w * thigh * s ]));
        r.push([ BONE.PELVIS[h], (1 - spine - thigh) * s ]);
    }
    r.push([ 6, spine * (1 - chest) ]);
    // the shoulder line is turned by 17 degrees in this frame
    const side = (x + .33) * .956 - (z - .4) * .29, up = sm((y - 18) / 2) * spine * chest;
    const c = sm((Math.abs(side) - .4) / 1.4) * up;
    r.push([ BONE.COLLAR[side < 0 ? 'P' : 'L'], c ], [ 7, spine * chest - c ]);
    return r;
};
// head = everything that can be reached from the face over skin and hair; the collar lining is grey and the jacket dark
const flood = (seed, ok) => {
    const q = U.flatMap((u, i) => seed(u, i) ? [ i ] : []), seen = new Set(q);
    for (let a = 0; a < q.length; a++)
        for (const b of U[q[a]].n)
            if (!seen.has(b) && ok(U[b], b)) {
                seen.add(b);
                q.push(b);
            }
    return seen;
};
const tone = U.map(u => {
    const l = [ u, ...[...u.n].map(i => U[i]) ], c = [ 0, 1, 2 ].map(k => l.reduce((t, x) => t + x.c[k], 0) / l.length);
    return {l : c[0] * .299 + c[1] * .587 + c[2] * .114, r : (c[0] - c[2]) / Math.max(1, c[0])};
});
const face = flood(u => u.p[1] > 23.4 && (u.s.glowa || 0) > .5,
    (u, i) => u.p[1] > 20.9 && (u.p[1] > 22.75 || (tone[i].r > .24 && tone[i].l > 68)));
const jacket = flood(u => u.p[1] > 15 && u.p[1] < 20, (_, i) => !face.has(i)), HEAD = i => !jacket.has(i);
// distance over the skin from the bottom of the collar
const far = U.map(() => 1e9);
let wave = U.flatMap((u, i) => HEAD(i) && [...u.n ].some(k => !HEAD(k)) ? [ i ] : []);
const rim = wave.map(i => U[i].p);
wave.forEach(i => far[i] = 0);
while (wave.length) {
    const next = new Set();
    for (const a of wave)
        for (const b of U[a].n) {
            const d = far[a] + Math.hypot(...sub(U[a].p, U[b].p));
            if (HEAD(b) && d < far[b] - 1e-6) {
                far[b] = d;
                next.add(b);
            }
        }
    wave = [...next ];
}
const span = k => Math.min(...rim.map(p => p[k])).toFixed(2) + '..' + Math.max(...rim.map(p => p[k])).toFixed(2);
console.log('glowa: punktow', U.filter((_, i) => HEAD(i)).length, 'granica z kurtka', rim.length, 'x', span(0), 'y',
    span(1), 'z', span(2));
U.forEach((u, i) => {
    const w = new Map(), put = (l, s) => l.forEach(([ b, x ]) => w.set(b, (w.get(b) || 0) + x * s)), s = u.s, p = u.p;
    const sum = q => q.reduce((t, n) => t + (s[n] || 0), 0),
          aP = sum([ 'ramie P', 'przedramie P', 'dlon P', 'palce P' ]),
          aL = sum([ 'ramie L', 'przedramie L', 'dlon L', 'palce L' ]);
    const all = sum(Object.keys(s)), rest = all - aP - aL;
    put(arm('P', p), aP / all);
    put(arm('L', p), aL / all);
    const head = !HEAD(i) ? 0 : p[2] < -.2 ? 1 : sm(far[i] / .8);
    put([ [ 26, 1 ] ], head * rest / all);
    put(trunk(p), (1 - head) * rest / all);
    u.w = w;
});
const smooth = (keep, times) => {
    for (let i = 0; i < times; i++) {
        const next = U.map(u => {
            if (!keep(u))
                return u.w;
            const w = new Map();
            u.w.forEach((x, b) => w.set(b, x * .5));
            u.n.forEach(k => U[k].w.forEach((x, b) => w.set(b, (w.get(b) || 0) + x * .5 / u.n.size)));
            return w;
        });
        U.forEach((u, k) => u.w = next[k]);
    }
};
smooth(u => u.p[1] > 21.2 && u.p[1] < 22.7 && u.p[2] > -.35 && (u.s.glowa || 0) > .02, 2);
const inverse = (m, q) => {
    const [a, b, c, d, e, f, g, h, i, x, y, z] = m, v = [ q[0] - x, q[1] - y, q[2] - z ];
    const D = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e);
    return [
        ((e * i - f * h) * v[0] - (d * i - f * g) * v[1] + (d * h - e * g) * v[2]) / D,
        (-(b * i - c * h) * v[0] + (a * i - c * g) * v[1] - (a * h - b * g) * v[2]) / D,
        ((b * f - c * e) * v[0] - (a * f - c * d) * v[1] + (a * e - b * d) * v[2]) / D
    ];
};
const MAT = Array.from({length : B.nb}, (_, k) => B.mat(FRAME, k));
let worst = 0;
for (const u of U) {
    let w = [...u.w ].filter(x => x[1] > .015).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const t = w.reduce((s, x) => s + x[1], 0);
    w = w.map(([ b, x ]) => [b, Math.round(x / t * 100)]).filter(x => x[1] > 0);
    w[0][1] += 100 - w.reduce((s, x) => s + x[1], 0);
    u.w = w;
    const m = Array.from({length : 12}, (_, k) => w.reduce((s, [ b, x ]) => s + MAT[b][k] * x / 100, 0));
    // mat() holds the three images of the axes and the shift: q = x * m0..2 + y * m3..5 + z * m6..8 + m9..11
    u.r = inverse(m, u.p);
    const back = [ 0, 1, 2 ].map(k => m[k] * u.r[0] + m[3 + k] * u.r[1] + m[6 + k] * u.r[2] + m[9 + k]);
    worst = Math.max(worst, Math.hypot(...sub(back, u.p)));
}
console.log('powrot do klatki', FRAME, 'blad', worst.toFixed(5));

// objects of the original: hair, ponytail, body
const mean = (f, g) => [0, 1, 2].map(k => f.reduce((s, i) => s + g(U[V[i].g])[k], 0) / 3);
const kind = F.map(f => {
    const p = mean(f, u => u.p), c = f.map(i => color(V[i].uv)).concat([ color(
                                     [ 0, 1 ].map(k => f.reduce((s, i) => s + V[i].uv[k], 0) / 3)) ]);
    if (f.some(i => !U[V[i].g].w.every(x => x[0] === 26)))
        return 2;
    if (p[2] < -.22 && p[1] < 23.15)
        return 1;
    const m = c.reduce(add).map(x => x / c.length);
    return p[1] > 22.3 && (m[0] - m[2]) / m[0] > .43 ? 0 : 2;
});
const edge = new Map();
F.forEach((f, i) => f.forEach((a, k) => {
    const e = [ V[a].g, V[f[(k + 1) % 3]].g ].sort((x, y) => x - y).join();
    edge.has(e) ? edge.get(e).push(i) : edge.set(e, [ i ]);
}));
const near = F.map(() => []);
edge.forEach(l => l.forEach(a => l.forEach(b => a !== b && near[a].push(b))));
// one patch per object, the small ones join their surroundings
for (const k of [0, 1, 2]) {
    const seen = new Set(), parts = [];
    F.forEach((_, i) => {
        if (kind[i] !== k || seen.has(i))
            return;
        const q = [ i ];
        seen.add(i);
        for (let a = 0; a < q.length; a++)
            near[q[a]].forEach(b => {
                if (kind[b] === k && !seen.has(b)) {
                    seen.add(b);
                    q.push(b);
                }
            });
        parts.push(q);
    });
    parts.sort((a, b) => b.length - a.length).slice(1).forEach(q => {
        const n = [ 0, 0, 0 ];
        q.forEach(a => near[a].forEach(b => kind[b] !== k && n[kind[b]]++));
        const best = n.indexOf(Math.max(...n));
        if (n[best])
            q.forEach(a => kind[a] = best);
    });
}
const c = readChunks(fs.readFileSync('../orig_all/mac_fadden.msh')),
      at = c.flatMap((x, i) => x.type === 4 ? [ i ] : []);
const vol = (Q, f) => f.reduce((s, t) => {
    const [a, b, d] = t.map(i => sub(Q[i].p, Q[f[0][0]].p));
    return s + a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) +
           a[2] * (b[0] * d[1] - b[1] * d[0]);
}, 0);
const body = parseObject(...[0, 1, 2, 3].map(k => c[at[2] + k].raw)), whole = V.map(v => ({p : U[v.g].r}));
const flip = Math.sign(vol(body.verts, body.faces)) !== Math.sign(vol(whole, F));
const used = {};
at.forEach((a, k) => {
    const m = new Map(), o = {verts : [], faces : []};
    F.forEach((f, i) => {
        if (kind[i] !== k)
            return;
        const t = f.map(x => {
            if (!m.has(x)) {
                m.set(x, o.verts.length);
                o.verts.push({p : U[V[x].g].r, uv : V[x].uv, w : U[V[x].g].w});
            }
            return m.get(x);
        });
        o.faces.push(flip ? t.reverse() : t);
    });
    o.verts.forEach(v => v.w.forEach(([ b, x ]) => used[b] = (used[b] || 0) + x / 100));
    const w = writeObject(o);
    for (let e = 0; e < 4; e++)
        c[a + e] = {type : c[a + e].type, raw : w[c[a + e].type]};
    console.log('obiekt', k, 'tr', o.faces.length, 'punkty', o.verts.length, 'wplywy',
        o.verts.reduce((s, v) => s + v.w.length, 0));
});
console.log('kosci', Object.entries(used).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' '));
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
