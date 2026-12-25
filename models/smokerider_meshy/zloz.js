// node zloz.js POSED_PREFIX WEIGHT_PREFIX rifle.glb rifle.png : joins the posed parts into _z_{smokerider,smokepilot,smokestrzelec}.msh; bone weights come from <WEIGHT_PREFIX><part>.glb.w.json (glb_pose.js), rifles are rigid and use the right column of the atlas (atlas.ps1)
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const [pf, wf, gf, tf] = process.argv.slice(2);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, k) => x - b[k]),
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      in01 = x => Math.min(.998, Math.max(.002, x));
const glb = f => {
    const G = fs.readFileSync(f), jl = G.readUInt32LE(12), J = JSON.parse(G.toString('utf8', 20, 20 + jl)),
          B0 = 28 + jl;
    const ac = (i, n, C) => {
        const a = J.accessors[i], p = G.byteOffset + B0 + J.bufferViews[a.bufferView].byteOffset;
        return new C(G.buffer.slice(p, p + a.count * n * 4));
    };
    return {P : [...ac(0, 3, Float32Array) ], T : [...ac(1, 2, Float32Array) ], I : [...ac(2, 1, Uint32Array) ]};
};
const vol = (V, f) => {
    const q = V[f[0][0]].p;
    return f.reduce((s, t) => {
        const [x, y, z] = t.map(i => sub(V[i].p, q));
        return s + dot(x, cr(y, z));
    }, 0);
};
// integer weights summing to 100
const pack = W => {
    const m = new Map(), t = W.reduce((s, x) => s + x[1], 0);
    W.forEach(([ k, x ]) => m.set(k, (m.get(k) || 0) + x / t));
    const w = [...m ].map(([ k, x ]) => [k, Math.round(x * 100)]).filter(x => x[1] > 1),
          d = 100 - w.reduce((s, x) => s + x[1], 0);
    w.sort((x, y) => y[1] - x[1])[0][1] += d;
    return w;
};
const push = (B, sg, M, pos, uv, wt) => {
    const n = B.verts.length, F = [];
    for (let i = 0; i < M.P.length / 3; i++) {
        const q = [ M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2] ], u = M.T[i * 2], v = M.T[i * 2 + 1];
        B.verts.push({p : pos(q), uv : uv(in01(u), in01(v)), w : wt(u, v, q)});
    }
    for (let i = 0; i < M.I.length; i += 3)
        F.push([ n + M.I[i], n + M.I[i + 1], n + M.I[i + 2] ]);
    if (Math.sign(vol(B.verts, F)) !== sg)
        F.forEach(t => t.reverse());
    B.faces = B.faces.concat(F);
    return F;
};
const part = (B, sg, g, uv) => {
    const W = JSON.parse(fs.readFileSync(wf + g + '.glb.w.json', 'utf8')),
          b = JSON.parse(fs.readFileSync('poza_' + g + '.json', 'utf8')).segs.map(s => s.bones[0]);
    let miss = 0;
    const F =
        push(B, sg, glb(pf + g + '.glb'), p => [p[0], Math.max(p[1], g === 'cialo' ? .02 : -99), p[2]], uv, (u, v) => {
            const l = W[Math.fround(u).toFixed(5) + ',' + Math.fround(v).toFixed(5)];
            if (!l)
                miss++;
            return pack((l || [ [ 0, 1 ] ]).map(([ k, x ]) => [b[k], x]));
        });
    if (miss)
        throw Error(g + ': brak wag ' + miss);
    return g + ' ' + F.length;
};

// rifle: the Meshy barrel points to -x; height and thickness are scaled separately to the box of the original
const FR = JSON.parse(fs.readFileSync('bron_uklad.json', 'utf8')), RIFLE = glb(gf),
      column = (u, v) => [.75 + .25 * u, v];
const place = (L, s, up) => p => {
    const q = [ p[2] * s[0], p[1] * s[1] + up, -p[0] * s[2] ];
    return [ 0, 1, 2 ].map(k => L.c[k] + q[0] * L.x[k] + q[1] * L.y[k] + q[2] * L.z[k]);
};
// triangles crossing the plane x = c are split on it
const clip = (M, c) => {
    const P = [...M.P ], T = [...M.T ], I = [], C = new Map(), d = i => P[i * 3] - c;
    const mid = (a, b) => {
        const k = a < b ? a + ',' + b : b + ',' + a;
        if (!C.has(k)) {
            const u = d(a) / (d(a) - d(b));
            C.set(k, P.length / 3);
            for (let e = 0; e < 3; e++)
                P.push(e ? P[a * 3 + e] + (P[b * 3 + e] - P[a * 3 + e]) * u : c);
            for (let e = 0; e < 2; e++)
                T.push(T[a * 2 + e] + (T[b * 2 + e] - T[a * 2 + e]) * u);
        }
        return C.get(k);
    };
    for (let i = 0; i < M.I.length; i += 3) {
        let t = [ M.I[i], M.I[i + 1], M.I[i + 2] ];
        const n = t.filter(k => d(k) < 0).length;
        if (!n || n === 3 || t.some(k => Math.abs(d(k)) < 1e-6)) {
            I.push(...t);
            continue;
        }
        const one = t.findIndex(k => (d(k) < 0) === (n === 1));
        t = [ t[one], t[(one + 1) % 3], t[(one + 2) % 3] ];
        const p = mid(t[0], t[1]), q = mid(t[0], t[2]);
        I.push(t[0], p, q, p, t[1], t[2], p, t[2], q);
    }
    return {P, T, I};
};
const CUT = -.83, AXIS = [ .1, 0 ], isMuzzle = p => p[0] < CUT + 1e-6 && p[1] < .178;
const darkUv = () => {
    const s = fs.readFileSync('../../tools/g17tex.js', 'utf8'),
          t = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                          ';return readPng;')(require)(tf);
    let best = 1e9, uv = null;
    for (let i = 0; i < RIFLE.P.length / 3; i++) {
        const u = RIFLE.T[i * 2], v = RIFLE.T[i * 2 + 1], k = ((in01(v) * t.h | 0) * t.w + (in01(u) * t.w | 0)) * 3,
              c = t.rgb[k] + t.rgb[k + 1] + t.rgb[k + 2];
        if (RIFLE.P[i * 3] < -.8 && c < best) {
            best = c;
            uv = [ u, v ];
        }
    }
    return uv;
};
// the muzzle slides back 8 units in the shot (bone 28): it gets its own, slightly thinner vertices, so the game does not weld it, and the barrel behind it is closed with a dark disc
const slidingRifle = (B, sg, at) => {
    const G = clip(RIFLE, CUT), n0 = B.verts.length, F = push(B, sg, G, at, column, () => [[ 27, 100 ]]),
          raw = i => [0, 1, 2].map(k => G.P[(i - n0) * 3 + k]);
    const own = new Map(), E = new Map(), at0 = i => raw(i).map(x => x.toFixed(6)).join();
    let muzzle = 0;
    for (const t of F) {
        if (!t.every(i => isMuzzle(raw(i))))
            continue;
        for (let k = 0; k < 3; k++)
            E.set(at0(t[k]) + '|' + at0(t[(k + 1) % 3]), [ raw(t[k]), raw(t[(k + 1) % 3]) ]);
        muzzle++;
        t.forEach((i, k) => {
            if (!own.has(i)) {
                const p = raw(i);
                own.set(i, B.verts.length);
                B.verts.push({
                    p : at([ p[0], AXIS[0] + (p[1] - AXIS[0]) * .96, AXIS[1] + (p[2] - AXIS[1]) * .96 ]),
                    uv : [...B.verts[i].uv ],
                    w : [ [ 28, 100 ] ]
                });
            }
            t[k] = own.get(i);
        });
    }
    const edge = [...E ].filter(([ k ]) => !E.has(k.split('|').reverse().join('|'))).map(x => x[1]),
          uv = column(...darkUv());
    for (const [a, b] of edge) {
        const n = B.verts.length;
        for (const p of [a, b, [ CUT, ...AXIS ]])
            B.verts.push({p : at(p), uv, w : [ [ 27, 100 ] ]});
        B.faces.push([ n, n + 1, n + 2 ]);
    }
    return 'karabin ' + F.length + ' w tym wylot ' + muzzle + ', brzeg ' + edge.length;
};

const build = (name, body, rifle, uv) => {
    const c = readChunks(fs.readFileSync('../orig/' + name + '.msh')),
          at = c.map((x, i) => x.type === 4 ? i : -1).filter(i => i >= 0),
          O = at.map(i => parseObject(c[i].raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw)),
          sg = Math.sign(vol(O[O.length - 1].verts, O[O.length - 1].faces)), log = [];
    O.forEach((B, k) => {
        B.verts = [];
        B.faces = [];
        log.push(k === O.length - 1 ? body.map(g => part(B, sg, g, uv)).join(', ') : rifle(B, sg));
        const w = writeObject(B), q = {};
        for (let e = 0; e < 4; e++)
            c[at[k] + e] = {type : c[at[k] + e].type, raw : w[c[at[k] + e].type]};
        B.verts.forEach(v => v.w.forEach(([ b, x ]) => q[b] = (q[b] || 0) + x / 100));
        log.push('tr ' + B.faces.length + ' kosci ' +
                 Object.entries(q).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' ') + ' zle sumy ' +
                 B.verts.filter(v => v.w.reduce((s, x) => s + x[1], 0) !== 100).length);
    });
    fs.writeFileSync('_z_' + name + '.msh', Buffer.concat(c.map(x => x.raw)));
    console.log(name + '\n  ' + log.join('\n  '));
};
const left = (u, v) => [u * .75, v];
build('smokerider', [ 'cialo', 'rekaL', 'rekaP' ],
    (B, sg) => slidingRifle(B, sg, place(FR.wierzchowiec, [ 10, 10.6, 12.9 ], .3)), (u, v) => [u, v]);
build('smokepilot', [ 'pilot' ], null, left);
build('smokestrzelec', [ 'strzelec' ],
    (B, sg) =>
        'karabin ' + push(B, sg, RIFLE, place(FR.strzelec, [ 8.3, 8.3, 8.53 ], 0), column, () => [[ 12, 100 ]]).length,
    left);
