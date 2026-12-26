// node assemble.js posed.glb pose.json texture.png out.msh : simplifies the posed model part by part, computes the bone weights from the joints of the original and writes it as object 5; the five hair strips of the original stay hidden inside the body
const fs = require('fs'), {MeshoptSimplifier : MS} = require('../../tools/node_modules/meshoptimizer');
const {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const [glb, specFile, texFile, out] = process.argv.slice(2), ORIG = '../orig_all/hutchens.msh';
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const tex = readPng(texFile), spec = JSON.parse(fs.readFileSync(specFile, 'utf8')), names = spec.segs.map(s => s.name);
const b = fs.readFileSync(glb), jl = b.readUInt32LE(12), J = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const view = (i, C, n) => {
    const a = J.accessors[i], o = b.byteOffset + B0 + J.bufferViews[a.bufferView].byteOffset;
    return new C(b.buffer.slice(o, o + a.count * n * 4));
};
const P = view(0, Float32Array, 3), T = view(1, Float32Array, 2), I = view(2, Uint32Array, 1), N = P.length / 3;
const pos = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]],
      uvKey = i => T[i * 2].toFixed(5) + ',' + T[i * 2 + 1].toFixed(5);
const W = JSON.parse(fs.readFileSync(glb + '.w.json', 'utf8'));
const seg = Array.from({length : N}, (_, i) => {
    const r = {};
    for (const [k, w] of W[uvKey(i)])
        r[names[k]] = w;
    return r;
});
const sum = (s, ...l) => l.reduce((a, n) => a + (s[n] || 0), 0);
const ss = (x, a, c) => {
    const t = Math.max(0, Math.min(1, (x - a) / (c - a)));
    return t * t * (3 - 2 * t);
};
const bump = (x, a, m, c) => Math.min(ss(x, a, m), 1 - ss(x, m, c));

// ---- welded topology and material of every point (hair, skin, cloth)
const weld = new Map(), wid = Array.from({length : N}, (_, i) => {
    const k = pos(i).join();
    if (!weld.has(k))
        weld.set(k, weld.size);
    return weld.get(k);
});
const near = Array.from({length : weld.size}, () => new Set());
for (let i = 0; i < I.length; i += 3)
    for (let k = 0; k < 3; k++) {
        const x = wid[I[i + k]], y = wid[I[i + (k + 1) % 3]];
        near[x].add(y);
        near[y].add(x);
    }
const vote = new Float32Array(weld.size * 2), count = new Uint16Array(weld.size);
for (let i = 0; i < N; i++) {
    const x = Math.min(tex.w - 1, Math.floor(T[i * 2] * tex.w)),
          y = Math.min(tex.h - 1, Math.floor(T[i * 2 + 1] * tex.h));
    const [r, g, c] = [ 0, 1, 2 ].map(k => tex.rgb[(y * tex.w + x) * 3 + k]);
    count[wid[i]]++;
    if (P[i * 3 + 1] > 17 && r - c > 55 && r > 2.1 * c)
        vote[wid[i] * 2]++;
    if (r > 105 && r < 2.1 * c)
        vote[wid[i] * 2 + 1]++;
}
let mat = vote.map((x, i) => x / count[i >> 1]);
for (let it = 0; it < 6; it++)
    mat = mat.map((x, i) => {
        let s = 0;
        for (const n of near[i >> 1])
            s += mat[n * 2 + i % 2];
        return x * .5 + s / (near[i >> 1].size || 1) * .5;
    });
const isHair = i => mat[wid[i] * 2] > .5, isSkin = i => mat[wid[i] * 2 + 1] > .5;

// ---- simplification with a budget per part
const PARTS = {
    head : [ i => seg[i].head > .5, 9700 ],
    Lhand : [ i => sum(seg[i], 'Lhand', 'Lfinger', 'Lmiddle', 'Ltip') > .5, 1500 ],
    Rhand : [ i => sum(seg[i], 'Rhand', 'Rfinger', 'Rmiddle', 'Rtip') > .5, 1500 ],
    Lfoot : [ i => seg[i].Lfoot > .5, 1250 ],
    Rfoot : [ i => seg[i].Rfoot > .5, 1250 ],
    legs : [ i => sum(seg[i], 'Lthigh', 'Lshin', 'Rthigh', 'Rshin') > .5 && P[i * 3 + 1] < 11.6, 3500 ],
    body : [ () => true, 6300 ],
};
const simplify = async () => {
    await MS.ready;
    MS.useExperimentalFeatures = true;
    const lists = Object.values(PARTS).map(() => []);
    for (let i = 0; i < I.length; i += 3) {
        const t = [ I[i], I[i + 1], I[i + 2] ];
        lists[Object.values(PARTS).findIndex(([ f ]) => t.filter(f).length > 1)].push(...t);
    }
    const nrm = new Float32Array(N * 3), acc = Array.from({length : weld.size}, () => [0, 0, 0]);
    for (let i = 0; i < I.length; i += 3) {
        const [p, q, r] = [ 0, 1, 2 ].map(k => pos(I[i + k])), u = q.map((x, k) => x - p[k]),
                     v = r.map((x, k) => x - p[k]);
        const n = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
        for (let k = 0; k < 3; k++)
            n.forEach((x, c) => acc[wid[I[i + k]]][c] += x);
    }
    for (let i = 0; i < N; i++) {
        const n = acc[wid[i]], l = Math.hypot(...n) || 1;
        n.forEach((x, c) => nrm[i * 3 + c] = x / l);
    }
    const all = [];
    Object.entries(PARTS).forEach(([ name, [, budget ] ], k) => {
        const [r, e] = MS.simplifyWithAttributes(
            Uint32Array.from(lists[k]), P, 3, nrm, 3, [ .25, .25, .25 ], null, budget * 3, 1, [ 'LockBorder' ]);
        console.log(name.padEnd(6), lists[k].length / 3, '->', r.length / 3, 'blad', e.toFixed(4));
        all.push(...r);
    });
    return all;
};

// ---- a simplified triangle whose texture crosses another island moves to a free place, texture.js paints it there
const R = 2048;
const raster = (t, put) => {
    const [a, c, d] = t.map(q => [q[0] * R - .5, q[1] * R - .5]);
    const D = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
    if (!D)
        return;
    const X = [ a[0], c[0], d[0] ], Y = [ a[1], c[1], d[1] ];
    for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(R - 1, Math.max(...Y) + 1); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(R - 1, Math.max(...X) + 1); x++) {
            const v = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / D;
            const w = ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / D;
            if (v >= 0 && w >= 0 && v + w <= 1)
                put(x, y, [ 1 - v - w, v, w ]);
        }
};
const repair = (from, uv, faces) => {
    const at = new Float32Array(R * R * 3).fill(NaN);
    for (let i = 0; i < I.length; i += 3) {
        const t = [ I[i], I[i + 1], I[i + 2] ];
        raster(t.map(k => [T[k * 2], T[k * 2 + 1]]), (x, y, g) => {
            for (let c = 0; c < 3; c++)
                at[(y * R + x) * 3 + c] = t.reduce((a, k, n) => a + P[k * 3 + c] * g[n], 0);
        });
    }
    const taken = new Uint8Array(R * R), PAD = 2;
    for (let i = 0; i < R * R; i++)
        taken[i] = isNaN(at[i * 3]) ? 0 : 1;
    const list = [];
    for (const f of faces) {
        const q = f.map(i => pos(from[i]));
        let bad = 0;
        raster(f.map(i => uv[i]), (x, y, g) => {
            const k = (y * R + x) * 3;
            taken[y * R + x] = 1;
            bad += Math.hypot(...[0, 1, 2].map(c => q.reduce((a, p, n) => a + p[c] * g[n], 0) - at[k + c])) > .35;
        });
        if (bad)
            list.push(f);
    }
    // free rectangle in the texture, first fit; smaller when the full size does not fit
    const place = (w, h) => {
        for (let y = PAD; y + h + PAD < R; y += 2)
            for (let x = PAD; x + w + PAD < R; x += 2) {
                let ok = true;
                for (let v = y - PAD; ok && v < y + h + PAD; v++)
                    for (let u = x - PAD; ok && u < x + w + PAD; u++)
                        ok = !taken[v * R + u];
                if (!ok)
                    continue;
                for (let v = y; v < y + h; v++)
                    taken.fill(1, v * R + x, v * R + x + w);
                return [ x, y ];
            }
        return null;
    };
    let missing = 0;
    const span = f => [0, 1]
                          .map(c => f.map(i => uv[i][c] * R))
                          .map(l => [Math.floor(Math.min(...l)), Math.ceil(Math.max(...l)) + 1]);
    const area = f => span(f).reduce((a, [ p, q ]) => a * (q - p), 1);
    for (const f of list.sort((p, q) => area(q) - area(p))) {
        const [X, Y] = span(f);
        let at = null, k = 1.4;
        while (!at && k > .06) {
            k *= .7;
            at = place(Math.ceil((X[1] - X[0]) * k) + 1, Math.ceil((Y[1] - Y[0]) * k) + 1);
        }
        if (!at) {
            missing++;
            continue;
        }
        for (let n = 0; n < 3; n++) {
            const t = uv[f[n]];
            uv.push([ (at[0] + (t[0] * R - X[0]) * k) / R, (at[1] + (t[1] * R - Y[0]) * k) / R ]);
            from.push(from[f[n]]);
            f[n] = from.length - 1;
        }
    }
    return list.length + ', bez miejsca ' + missing;
};

// ---- weights
const sub = (a, c) => a.map((x, k) => x - c[k]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
const unit = v => v.map(x => x / Math.hypot(...v)), S = Object.fromEntries(spec.segs.map(s => [s.name, s.to]));
const bend = (a, c) => {
    const d = unit(unit(sub(S[a][1], S[a][0])).map((x, k) => x + unit(sub(S[c][1], S[c][0]))[k]));
    return p => dot(sub(p, S[c][0]), d);
};
const LIMB = {
    L : {
        arm : [ 9, 10, 11, 12, 14 ],
        leg : [ 1, 2, 3 ],
        clavicle : 8,
        elbow : bend('Lupper', 'Lfore'),
        wrist : bend('Lfore', 'Lhand'),
        knuckle : bend('Lhand', 'Lfinger'),
        knee : bend('Lthigh', 'Lshin')
    },
    R : {
        arm : [ 16, 17, 18, 19, 21 ],
        leg : [ 28, 29, 30 ],
        clavicle : 15,
        elbow : bend('Rupper', 'Rfore'),
        wrist : bend('Rfore', 'Rhand'),
        knuckle : bend('Rhand', 'Rfinger'),
        knee : bend('Rthigh', 'Rshin')
    },
};
const weights = i => {
    const p = pos(i), [ x, y, z ] = p, s = seg[i], w = new Map(),
          put = (bone, v) => v > 0 && w.set(bone, (w.get(bone) || 0) + v);
    const hair = isHair(i), skin = isSkin(i);
    let left = 1;
    if (!hair)
        for (const n of ['L', 'R']) {
            const a = LIMB[n],
                  share = sum(s, n + 'upper', n + 'fore', n + 'hand', n + 'finger', n + 'middle', n + 'tip');
            if (!share)
                continue;
            const fore = ss(a.elbow(p), -.75, .75), hand = ss(a.wrist(p), -.1, .45), tip = ss(a.knuckle(p), -.3, .35);
            const axis = (S[n + 'fore'][0][2] + S[n + 'fore'][1][2]) / 2,
                  back = .4 * bump(y, 13.8, 15.6, 17.6) * ss(axis - z, -.2, .5) * (1 - hand);
            put(a.arm[0], share * (1 - fore) * (1 - back));
            put(a.arm[4], share * back);
            put(a.arm[1], share * fore * (1 - hand) * (1 - back));
            put(a.arm[2], share * hand * (1 - tip));
            put(a.arm[3], share * hand * tip);
            left -= share;
        }
    const mid = -.03 - .075 * (14.6 - y), leg = y > 16 ? 0 : ss(15.9 - y, 0, 3.2);
    const side = skin || y < 10.5 ? +(x > mid) : ss(x - mid, -1.8, 1.8);
    for (const [n, g] of [[ 'L', side ], [ 'R', 1 - side ]]) {
        const a = LIMB[n].leg, shin = ss(LIMB[n].knee(p), -.9, .9), foot = 1 - ss(y, 1.75, 2.85);
        put(a[0], left * leg * g * (1 - shin));
        put(a[1], left * leg * g * shin * (1 - foot));
        put(a[2], left * leg * g * foot);
    }
    left *= 1 - leg;
    const head = hair ? ss(y, 20.9, 22.9) : y < 21 ? 0 : ss(y + .5 * (z + .6), 21.9, 22.95);
    put(24, left * head);
    left *= 1 - head;
    const waist = ss(y, 14.9, 17.6), chest = ss(y, 18.6, 21.2),
          breath = hair ? 0 : .63 * ss(z, -.1, .9) * bump(y, 17.6, 19.4, 21.2);
    put(x > 0 ? 25 : 26, left * waist * breath);
    put(6, left * waist * (1 - chest) * (1 - breath));
    const c = [ ss(x, .3, 1.7), ss(-x, .3, 1.7) ].map(v => v * ss(y, 19.2, 20.4));
    put(8, left * waist * chest * (1 - breath) * c[0]);
    put(15, left * waist * chest * (1 - breath) * c[1]);
    put(7, left * waist * chest * (1 - breath) * (1 - c[0] - c[1]));
    const front = .5 * ss(z, 0, 1) * bump(y, 11.4, 13.2, 15.2), right = ss(-x, -.9, .9);
    put(33, left * (1 - waist) * front);
    put(0, left * (1 - waist) * (1 - front) * (1 - right));
    put(27, left * (1 - waist) * (1 - front) * right);
    return w;
};
// Bones that move exactly together in every animation: use the one the original has at that place.
const TWIN = [
    [ 2, 4, p => p[1] > 6 && p[2] > .1 ],
    [ 29, 31, p => p[1] > 6.8 && p[2] > 1.5 ],
    [ 0, 5, p => p[1] < 14.5 && p[2] < -.6 ],
    [ 27, 32, p => p[1] < 14.5 && p[2] < -.6 ],
    [ 19, 20, p => p[2] > -.6 ],
    [ 24, 23, p => p[1] < 22.5 ],
    [ 7, 22, p => p[1] > 21.3 && p[2] < -1.2 ],
];

simplify().then(idx => {
    const map = new Map(), from = [], faces = [];
    for (let i = 0; i < idx.length; i += 3) {
        const t = [ idx[i], idx[i + 1], idx[i + 2] ];
        if (new Set(t.map(x => wid[x])).size < 3)
            continue;
        faces.push(t.map(x => {
            if (!map.has(x)) {
                map.set(x, from.length);
                from.push(x);
            }
            return map.get(x);
        }));
    }
    const uv = from.map(i => [T[i * 2], T[i * 2 + 1]]), fixed = repair(from, uv, faces);
    console.log('trojkaty zahaczajace o obca wyspe', fixed);
    const ring = new Map(), cur = new Map();
    for (const i of from)
        if (!cur.has(wid[i])) {
            cur.set(wid[i], weights(i));
            ring.set(wid[i], new Set());
        }
    for (const f of faces)
        for (let k = 0; k < 3; k++) {
            const x = wid[from[f[k]]], y = wid[from[f[(k + 1) % 3]]];
            ring.get(x).add(y);
            ring.get(y).add(x);
        }
    let now = cur;
    for (let it = 0; it < 3; it++) {
        const next = new Map();
        for (const [i, w] of now) {
            const r = new Map(), n = ring.get(i);
            for (const [bone, v] of w)
                r.set(bone, v * .6);
            for (const j of n)
                for (const [bone, v] of now.get(j))
                    r.set(bone, (r.get(bone) || 0) + v * .4 / n.size);
            next.set(i, r);
        }
        now = next;
    }
    const verts = from.map((i, n) => {
        const p = pos(i), top = [...now.get(wid[i]) ].sort((x, y) => y[1] - x[1]).filter(e => e[1] > .015).slice(0, 4);
        const s = top.reduce((a, e) => a + e[1], 0);
        const w = top.map(([ bone, v ]) => [(TWIN.find(t => t[0] === bone && t[2](p)) || [ 0, bone ])[1], v * 100 / s]);
        return {p, uv : uv[n], w};
    });
    const ch = readChunks(fs.readFileSync(ORIG)), at = ch.map((c, i) => c.type === 4 ? i : -1).filter(i => i >= 0),
          res = [];
    for (let i = 0; i < ch.length; i++) {
        const k = at.indexOf(i);
        if (k < 0) {
            res.push(ch[i].raw);
            continue;
        }
        const o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
        const r = writeObject(
            k === at.length - 1
                ? {verts, faces}
                : {verts : o.verts.map(v => ({p : [ 0, 19, -.5 ], uv : v.uv, w : [ [ 7, 100 ] ]})), faces : o.faces});
        res.push(r[4], r[5], r[6], r[7]);
        i += 3;
    }
    fs.writeFileSync(out, Buffer.concat(res));
    console.log('trojkaty', faces.length, 'wierzcholki', verts.length, 'wplywy',
        verts.reduce((a, v) => a + v.w.length, 0), 'kosci',
        [...new Set(verts.flatMap(v => v.w.map(w => w[0]))) ].sort((x, y) => x - y).join(' '));
});
