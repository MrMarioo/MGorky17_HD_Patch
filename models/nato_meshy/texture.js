// node texture.js layout.glb texture.png model.msh out_A.png out_B.png : A = Meshy colours without blemishes, B = every part matched to the colours of the game texture (never brighter); prints the mean brightness of both
const fs = require('fs'), {readPng} = require('../../tools/pngread.js'), SL = require('../../tools/spr_lib.js'),
      A = require('../../tools/anim_lib.js'), GAME = require('../specnaz_meshy/measure_colour.js'),
      {pouches, sm} = require('./pouch.js');
const [glb, tf, model, outA, outB] = process.argv.slice(2), t = readPng(tf), W = t.w, H = t.h, px = Buffer.from(t.px);
const lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
const save = (f, rgb) => fs.writeFileSync(f, SL.png({w : W, h : H, rgb, a : Buffer.alloc(W * H, 255)}));

// position on the model for every texel, taken from the full Meshy mesh and spread into the gutters
const b = fs.readFileSync(glb), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)),
      pr = j.meshes[0].primitives[0];
const at = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], wide = a.componentType === 5123 ? 2 : 4,
          n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type], st = v.byteStride || n * wide,
          o = 28 + jl + (v.byteOffset || 0) + (a.byteOffset || 0);
    return (q, k) => a.componentType === 5126 ? b.readFloatLE(o + q * st + k * 4)
                     : wide === 2             ? b.readUInt16LE(o + q * st)
                                              : b.readUInt32LE(o + q * st);
};
const P = at(pr.attributes.POSITION), T = at(pr.attributes.TEXCOORD_0), I = at(pr.indices),
      N = j.accessors[pr.indices].count, pos = new Float32Array(W * H * 3), has = new Uint8Array(W * H);
for (let f = 0; f < N; f += 3) {
    const v = [ 0, 1, 2 ].map(k => I(f + k, 0)), U = v.map(q => [T(q, 0) * W, T(q, 1) * H]),
          Q = v.map(q => [P(q, 0), P(q, 1), P(q, 2)]);
    const ar = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]);
    if (Math.abs(ar) < 1e-9)
        continue;
    const lim = k => [Math.floor(Math.min(U[0][k], U[1][k], U[2][k])), Math.ceil(Math.max(U[0][k], U[1][k], U[2][k]))];
    const [x0, x1] = lim(0), [ y0, y1 ] = lim(1);
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++)
        for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
            const X = x + .5 - U[0][0], Y = y + .5 - U[0][1],
                  q = (X * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * Y) / ar,
                  r = ((U[1][0] - U[0][0]) * Y - X * (U[1][1] - U[0][1])) / ar;
            if (q < -.02 || r < -.02 || q + r > 1.02)
                continue;
            for (let k = 0; k < 3; k++)
                pos[(y * W + x) * 3 + k] = Q[0][k] * (1 - q - r) + Q[1][k] * q + Q[2][k] * r;
            has[y * W + x] = 1;
        }
}
let front = [];
for (let i = 0; i < W * H; i++)
    if (has[i])
        front.push(i);
for (let step = 0; front.length && step < 24; step++) {
    const next = [];
    for (const i of front) {
        const x = i % W, y = (i - x) / W;
        for (const q of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y ? i - W : -1, y < H - 1 ? i + W : -1])
            if (q >= 0 && !has[q]) {
                has[q] = 1;
                pos.copyWithin(q * 3, i * 3, i * 3 + 3);
                next.push(q);
            }
    }
    front = next;
}
const place = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]],
      colour = (B, i) => [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]];

// a texel is replaced by the colour found next to it on the model, moved by the given distance
const patch = (where, bad, move) => {
    const C = .03, cell = new Map(),
          key = p => Math.round(p[0] / C) * 4194304 + Math.round(p[1] / C) * 2048 + Math.round(p[2] / C),
          src = Buffer.from(px), hit = [];
    for (let i = 0; i < W * H; i++) {
        if (!has[i])
            continue;
        const p = place(i);
        if (where(p, 0) && bad(colour(src, i)))
            hit.push(i);
        if (where(p, 1)) {
            const k = key(p);
            (cell.get(k) || cell.set(k, []).get(k)).push(i);
        }
    }
    const grown = new Set(hit);
    for (const i of hit)
        for (let y = -3; y <= 3; y++)
            for (let x = -3; x <= 3; x++) {
                const q = i + y * W + x;
                if (q >= 0 && q < W * H && has[q] && where(place(q), 0))
                    grown.add(q);
            }
    for (const i of grown) {
        const p = place(i).map((x, k) => x + move[k]);
        let best = -1, d = 1e9;
        for (let u = -2; u <= 2; u++)
            for (let v = -2; v <= 2; v++)
                for (let w = -4; w <= 4; w++)
                    for (const q of cell.get(key([ p[0] + u * C, p[1] + v * C, p[2] + w * C ])) || []) {
                        const e = Math.hypot(...place(q).map((x, k) => (x - p[k]) * (k === 2 ? .3 : 1)));
                        if (!grown.has(q) && e < d) {
                            d = e;
                            best = q;
                        }
                    }
        if (best >= 0)
            for (let k = 0; k < 3; k++)
                px[i * 3 + k] = src[best * 3 + k];
    }
    return grown.size;
};
// dark hole in the front of the helmet cover
const hole = patch((p, far) => p[2] > 0 && Math.abs(p[0] + .05) < (far ? .6 : .2) && p[1] > 17.02 && p[1] < 17.36,
    c => lum(c) < 62, [ .3, 0, 0 ]);
save(outA, px);

// parts: weights of every texel; skin is told from cloth by hue (mean of a small window), eyes and brows by their place
const PARTS = [ 'helm', 'kamizelka', 'mundur', 'buty', 'dlonie', 'twarz' ],
      Z = PARTS.map(() => new Float32Array(W * H));
const om = A.load(model)[0], dense = [];
for (const f of om.faces) {
    const V = f.map(k => om.verts[k].p);
    if (V.some(p => p[1] < 5.6) && V.some(p => p[1] > 5.3))
        for (let u = 0; u <= 12; u++)
            for (let v = 0; v <= 12 - u; v++)
                dense.push([ 0, 1, 2 ].map(k => (V[0][k] * u + V[1][k] * v + V[2][k] * (12 - u - v)) / 12));
}
const pouch = pouches(dense);
const around = (i, step) => {
    const s = [ 0, 0, 0, 0 ];
    for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++) {
            const m = i + (y * W + x) * step;
            if (m >= 0 && m < W * H && has[m]) {
                s[3]++;
                for (let k = 0; k < 3; k++)
                    s[k] += px[m * 3 + k];
            }
        }
    return s.slice(0, 3).map(x => x / s[3]);
};
const hue = i => {
    const [r, g] = around(i, 2);
    return sm(r / Math.max(1, g), 1.17, 1.25) * sm(r, 95, 112);
};
// dark olive cloth of the vest under the collar
const olive = i => {
    const [r, g, b] = around(i, 3);
    return (1 - sm(b / Math.max(1, r), .6, .68)) * (1 - sm(r / Math.max(1, g), 1.12, 1.18));
};
for (let i = 0; i < W * H; i++) {
    if (!has[i])
        continue;
    const p = place(i), [ x, y, z ] = p, ax = Math.abs(x);
    const boots = 1 - sm(y, -4.58, -4.44), hand = ax > 11.4 ? hue(i) : 0;
    const face =
        ax < 1.8 && y > 13 && y < 17.2 && z > -2.6
            ? Math.max(hue(i), z > -.4 ? sm(y, 14.64, 14.75) * (1 - sm(y, 16.75, 16.9)) * (1 - sm(ax, .8, .95)) : 0)
            : 0;
    const cloth = 1 - Math.max(boots, hand, face);
    const helmet = ax < 2.2 && y > 14.3 ? sm(y, z > -.6 ? 14.35 : 15.2, z > -.6 ? 14.5 : 15.35) : 0;
    const torso = y > 5.5 && y < 14.45 && ax < 4.4 ? Math.max(pouch(p), sm(y, 5.98, 6.1) * (1 - sleeve(p, i))) : 0;
    Z[0][i] = cloth * helmet;
    Z[1][i] = cloth * (1 - helmet) * torso;
    Z[2][i] = cloth * (1 - helmet) * (1 - torso);
    Z[3][i] = boots;
    Z[4][i] = hand;
    Z[5][i] = face;
}

// sleeves, the collar and the shirt against the vest and the straps
function sleeve([ x, y, z ], i) {
    const ax = Math.abs(x);
    return Math.max(y > 9 ? sm(ax, 3.35, 3.55) : 0,
        y > (z > -1 ? 12.1 : 13.9) && ax < 1.42 + Math.max(0, y - 13) * .25 ? 1 - olive(i) : 0);
}

const measure = img => {
    const S = PARTS.map(() => [0, 0, 0, 0, 0]), all = [ 0, 0, 0, 0, 0 ];
    for (const f of om.faces) {
        const [p, q, r] = f.map(k => om.verts[k]), e = q.p.map((x, k) => x - p.p[k]), g = r.p.map((x, k) => x - p.p[k]);
        const ar = Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]) / 2,
              n = Math.max(1, Math.ceil(Math.sqrt(ar / .002)));
        for (let u = 0; u < n; u++)
            for (let v = 0; v < n - u; v++) {
                const c = (u + 1 / 3) / n, d = (v + 1 / 3) / n, a = 1 - c - d, [ X, Y ] = [ 0, 1 ].map(k => {
                    const w = p.uv[k] * a + q.uv[k] * c + r.uv[k] * d, s = k ? H : W;
                    return Math.min(s - 1, Math.max(0, Math.floor(w * s)));
                });
                const i = Y * W + X, col = colour(img, i), w = ar / (n * (n + 1) / 2);
                [...S, all].forEach((s, k) => {
                    const z = w * (k < PARTS.length ? Z[k][i] : 1);
                    s[0] += z;
                    col.forEach((x, m) => s[m + 1] += x * z);
                    s[4] += lum(col) ** 2 * z;
                });
            }
    }
    return Object.fromEntries([...S, all ].map((s, k) => {
        const rgb = s.slice(1, 4).map(x => x / s[0]);
        return [
            PARTS[k] || 'calosc',
            {share : s[0] / all[0], rgb, lum : lum(rgb), dev : Math.sqrt(Math.max(0, s[4] / s[0] - lum(rgb) ** 2))}
        ];
    }));
};
const O = GAME.measure('../orig_all/nato.msh', '../../textures/out_all/nato.png',
    {boot : -5.45, hem : 5.85, arm : 3.6, neck : [ 15.1, 15.1 ], eyes : [ 16.2, 17.6 ]});
// part: [part of the game model, share of the difference in hue, darkest factor]; the game model has a balaclava instead of the helmet and the face
const HUE = +(process.env.HUE || .5), MATCH = {
    helm : [ 'mundur', HUE, 0 ],
    kamizelka : [ 'kamizelka', HUE, .5 ],
    mundur : [ 'mundur', HUE, 0 ],
    buty : [ 'buty', 0, 0 ],
    dlonie : [ 'dlonie', .5, 0 ],
    twarz : [ 'dlonie', .5, 0 ]
};
const M = measure(px), DIM = [], K = PARTS.map((z, n) => {
    const [from, h, least] = MATCH[z], o = O[from],
                    m = M[z === 'helm'    ? 'mundur'
                          : z === 'twarz' ? 'dlonie'
                                          : z],
                    L = Math.max(least, Math.min(1, o.lum / m.lum));
    DIM[n] = L;
    const c = m.rgb.map((x, k) => x * (o.rgb[k] / x / (o.lum / m.lum)) ** h), s = m.lum * L / lum(c);
    return c.map((x, k) => x * s / m.rgb[k]);
});
const q = Buffer.from(px);
for (let i = 0; i < W * H; i++) {
    if (!has[i])
        continue;
    // grey metal and black keep their own hue
    const c = colour(px, i), top = Math.max(...c), e = [ 0, 0, 0 ],
          tint = sm((top - Math.min(...c)) / Math.max(1, top), .1, .24);
    K.forEach((f, z) => f.forEach((x, k) => e[k] += Z[z][i] * (DIM[z] + (x - DIM[z]) * tint) * c[k]));
    // no texel becomes brighter than it was
    const lim = Math.min(1, lum(c) / Math.max(1, lum(e)));
    for (let k = 0; k < 3; k++)
        q[i * 3 + k] = Math.min(255, Math.round(e[k] * lim));
}
save(outB, q);
const Q = measure(q);
console.log('plama na helmie, punktow', hole);
console.log('czesc       udzial   gra     A      B    mnoznik RGB');
for (const z of [...PARTS, 'calosc']) {
    const o = z === 'calosc' ? O.calosc : MATCH[z] && O[MATCH[z][0]];
    console.log(z.padEnd(10), (M[z].share * 100).toFixed(1).padStart(5) + '%', o.lum.toFixed(1).padStart(6),
        M[z].lum.toFixed(1).padStart(6), Q[z].lum.toFixed(1).padStart(6), '  ',
        K[PARTS.indexOf(z)]?.map(x => x.toFixed(2)).join(' ') || '', ' RGB B',
        Q[z].rgb.map(x => x.toFixed(0)).join(' '));
}
if (process.env.MAP) {
    const C =
              [
                  [ 60, 90, 255 ], [ 60, 200, 60 ], [ 150, 150, 150 ], [ 90, 50, 20 ], [ 255, 160, 60 ],
                  [ 255, 60, 200 ]
              ],
          m = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H * 3; i++)
        m[i] = C.reduce((s, c, z) => s + c[i % 3] * Z[z][(i - i % 3) / 3], 0);
    save(process.env.MAP, m);
}
