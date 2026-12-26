// node texture.js posed.glb model.msh source.png out.png [match] : replaces the brand-like shoe stripe with a plain slanted bar, gives texels that the simplified triangles use outside their island the colour of the nearest place of the source, fills the gaps between islands; match = legs, hands and shoes as dark as in the original texture (gains from brightness.js, face and hair untouched)
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const [glb, msh, srcFile, out, match] = process.argv.slice(2), g17 = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    g17.slice(0, g17.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const tex = readPng(srcFile), S = tex.w, rgb = Float32Array.from(tex.rgb);
const b = fs.readFileSync(glb), jl = b.readUInt32LE(12), J = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const view = (i, C, n) => {
    const a = J.accessors[i], o = b.byteOffset + B0 + J.bufferViews[a.bufferView].byteOffset;
    return new C(b.buffer.slice(o, o + a.count * n * 4));
};
const P = view(0, Float32Array, 3), T = view(1, Float32Array, 2), I = view(2, Uint32Array, 1),
      at = new Float32Array(S * S * 3).fill(NaN);
const raster = (uv, put, grow = 0) => {
    const [a, c, d] = uv.map(q => [q[0] * S - .5, q[1] * S - .5]);
    const D = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]);
    if (!D)
        return;
    const X = [ a[0], c[0], d[0] ], Y = [ a[1], c[1], d[1] ],
          len = Math.max(Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(d[0] - a[0], d[1] - a[1]),
              Math.hypot(d[0] - c[0], d[1] - c[1]));
    const slack = Math.min(.5, grow * len / Math.abs(D));
    for (let y = Math.max(0, Math.floor(Math.min(...Y) - grow)); y <= Math.min(S - 1, Math.max(...Y) + grow); y++)
        for (let x = Math.max(0, Math.floor(Math.min(...X) - grow)); x <= Math.min(S - 1, Math.max(...X) + grow); x++) {
            const v = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / D,
                  w = ((c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0])) / D;
            if (v >= -slack && w >= -slack && v + w <= 1 + slack)
                put(x, y, 1 - v - w, v, w);
        }
};
for (let i = 0; i < I.length; i += 3) {
    const t = [ I[i], I[i + 1], I[i + 2] ];
    raster(t.map(k => [T[k * 2], T[k * 2 + 1]]), (x, y, ...g) => {
        for (let c = 0; c < 3; c++)
            at[(y * S + x) * 3 + c] = t.reduce((s, k, n) => s + P[k * 3 + c] * g[n], 0);
    });
}
const known = i => !isNaN(at[i * 3]);

// fills the masked texels from the ones around them, coarse to fine
const fill = (ok, limit) => {
    const L = [ {w : S, c : Float32Array.from(rgb), n : Float32Array.from(ok)} ];
    for (let i = 0; i < S * S; i++)
        for (let c = 0; c < 3; c++)
            L[0].c[i * 3 + c] *= L[0].n[i];
    while (L.at(-1).w > 1) {
        const p = L.at(-1), w = p.w / 2, c = new Float32Array(w * w * 3), n = new Float32Array(w * w);
        for (let y = 0; y < p.w; y++)
            for (let x = 0; x < p.w; x++) {
                const k = (y >> 1) * w + (x >> 1), i = y * p.w + x;
                n[k] += p.n[i];
                for (let j = 0; j < 3; j++)
                    c[k * 3 + j] += p.c[i * 3 + j];
            }
        for (let k = 0; k < w * w; k++) {
            const m = Math.min(1, n[k]) / (n[k] || 1);
            n[k] *= m;
            for (let j = 0; j < 3; j++)
                c[k * 3 + j] *= m;
        }
        L.push({w, c, n});
    }
    for (let l = L.length - 2; l >= 0; l--) {
        const p = L[l], q = L[l + 1];
        for (let y = 0; y < p.w; y++)
            for (let x = 0; x < p.w; x++) {
                const i = y * p.w + x, r = 1 - p.n[i];
                if (r <= 0)
                    continue;
                const fx = Math.max(0, Math.min(q.w - 1, x / 2 - .25)),
                      fy = Math.max(0, Math.min(q.w - 1, y / 2 - .25));
                const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(q.w - 1, x0 + 1),
                      y1 = Math.min(q.w - 1, y0 + 1), u = fx - x0, v = fy - y0;
                for (let j = 0; j < 3; j++) {
                    const s = (a, c) => q.c[(c * q.w + a) * 3 + j];
                    p.c[i * 3 + j] += r * ((s(x0, y0) * (1 - u) + s(x1, y0) * u) * (1 - v) +
                                              (s(x0, y1) * (1 - u) + s(x1, y1) * u) * v);
                }
                p.n[i] = 1;
            }
    }
    for (let i = 0; i < S * S; i++)
        if (!ok[i] && limit(i))
            for (let j = 0; j < 3; j++)
                rgb[i * 3 + j] = L[0].c[i * 3 + j];
};

// ---- shoes
const FOOT = [ [ [ .745, -3.43 ], [ 1.92, -.13 ] ], [ [ -2.12, .87 ], [ -4.19, 3.57 ] ] ];
const shoe = i => {
    if (!known(i) || at[i * 3 + 1] > 1.95 || at[i * 3 + 1] < .25)
        return null;
    const [x, y, z] = at.subarray(i * 3, i * 3 + 3);
    for (const [h, t] of FOOT) {
        const l = Math.hypot(t[0] - h[0], t[1] - h[1]), d = [ (t[0] - h[0]) / l, (t[1] - h[1]) / l ];
        const u = (x - h[0]) * d[0] + (z - h[1]) * d[1], v = (x - h[0]) * d[1] - (z - h[1]) * d[0];
        if (u > -.4 && u < l + .6 && Math.abs(v) < 1)
            return {u, v, y};
    }
    return null;
};
const lum = i => .299 * rgb[i * 3] + .587 * rgb[i * 3 + 1] + .114 * rgb[i * 3 + 2];
let stripe = new Uint8Array(S * S);
for (let i = 0; i < S * S; i++)
    if (rgb[i * 3 + 2] - rgb[i * 3] > 12 && lum(i) < 78) {
        const q = shoe(i);
        stripe[i] = q && q.u < 2.35 && q.y < 1.42 && !(q.u < .5 && q.y > 1.25) ? 1 : 0;
    }
// four texels in every direction, then only along dark seams
const seam = i => lum(i) < 105 && rgb[i * 3] - rgb[i * 3 + 2] < 14;
for (let it = 0; it < 18; it++)
    stripe = stripe.map((m, i) => m || (stripe[i - 1] || stripe[i + 1] || stripe[i - S] || stripe[i + S]) &&
                                              (it < 4 || seam(i)) && (shoe(i)?.y < 1.45)
                                      ? 1
                                      : 0);
// fill only from light leather, so that the brown sole and the skin do not bleed in
const leather = new Uint8Array(S * S);
for (let i = 0; i < S * S; i++) {
    const s = shoe(i);
    if (s && !stripe[i] && s.y > .5 && lum(i) > 110 && Math.abs(rgb[i * 3] - rgb[i * 3 + 2]) < 45)
        leather[i] = 1;
}
const grain = i => .94 + .09 * (((Math.imul(i ^ 0x5bd1e995, 0x9e3779b1) >>> 12) & 255) / 255);
fill(leather, i => stripe[i]);
let bar = 0;
for (let i = 0; i < S * S; i++) {
    const s = shoe(i);
    if (!s)
        continue;
    if (stripe[i])
        for (let j = 0; j < 3; j++)
            rgb[i * 3 + j] *= grain(i);
    const e = Math.abs(s.u - .95 + .5 * (s.y - .85)) - .15, k = Math.max(0, Math.min(1, .5 - e / .025));
    if (Math.abs(s.v) > .22 && s.y > .5 && s.y < 1.08 && k && lum(i) > 70) {
        bar++;
        [27, 40, 70].forEach((x, j) => rgb[i * 3 + j] = rgb[i * 3 + j] * (1 - k) + x * grain(i) * k);
    }
}
// stray dots: hair or skin colour on the dress, dark colour on the legs
const dot = new Uint8Array(S * S), clean = new Uint8Array(S * S);
for (let i = 0; i < S * S; i++) {
    if (!known(i))
        continue;
    const y = at[i * 3 + 1], leg = y > 2.6 && y < 10.2;
    if (!leg && !(y > 13.9 && y < 17))
        continue;
    dot[i] = leg ? lum(i) < 78 : rgb[i * 3] > 100;
    clean[i] = !dot[i];
}
let wide = dot;
for (let it = 0; it < 2; it++)
    wide = wide.map((m, i) => m || clean[i] && (wide[i - 1] || wide[i + 1] || wide[i - S] || wide[i + S]) ? 1 : 0);
fill(clean.map((c, i) => c && !wide[i] ? 1 : 0), i => wide[i]);
console.log(
    'kropki', dot.reduce((a, x) => a + x, 0), 'pas usuniety', stripe.reduce((a, x) => a + x, 0), 'nowy pasek', bar);

if (match) {
    const ss = (x, a, c) => {
        const t = Math.max(0, Math.min(1, (x - a) / (c - a)));
        return t * t * (3 - 2 * t);
    };
    const GAIN = {leg : [ .87, .78, .67 ], hand : [ 1, .91, .8 ], shoe : [ .87, .87, .866 ]};
    for (let i = 0; i < S * S; i++) {
        const [x, y] = at.subarray(i * 3, i * 3 + 2);
        if (!known(i) || y > 14.2)
            continue;
        const skin = ss(rgb[i * 3] - rgb[i * 3 + 2], 18, 40) * ss(lum(i), 48, 75) * ss(y, .9, 1.3);
        const hand = Math.abs(x) > 2.55 && y > 10.8, other = y < 2.2 ? 1 - skin : 0, g = GAIN[hand ? 'hand' : 'leg'];
        for (let j = 0; j < 3; j++)
            rgb[i * 3 + j] *= 1 + skin * (g[j] - 1) + other * (GAIN.shoe[j] - 1);
    }
}

// ---- texels used by the simplified model
const ok = new Uint8Array(S * S), use = new Uint8Array(S * S), o = A.load(msh).at(-1), want = new Map();
for (let i = 0; i < S * S; i++)
    ok[i] = known(i) ? 1 : 0;
for (const f of o.faces)
    raster(f.map(i => o.verts[i].uv), (x, y) => use[y * S + x]++);
const cell = p => p.map(x => Math.floor(x / .25)).join(), grid = new Map();
for (let i = 0; i < S * S; i++)
    if (ok[i]) {
        const k = cell([...at.subarray(i * 3, i * 3 + 3) ]);
        if (!grid.has(k))
            grid.set(k, []);
        grid.get(k).push(i);
    }
const dist = (i, p) => Math.hypot(at[i * 3] - p[0], at[i * 3 + 1] - p[1], at[i * 3 + 2] - p[2]);
for (const f of o.faces) {
    const v = f.map(i => o.verts[i]);
    raster(v.map(q => q.uv), (x, y, ...g) => {
        const i = y * S + x, p = [ 0, 1, 2 ].map(c => v.reduce((s, q, n) => s + q.p[c] * g[n], 0));
        if (want.has(i) || ok[i] && (use[i] > 1 || dist(i, p) < .6))
            return;
        let best = -1, d = 9;
        for (let r = 1; r <= 10 && d > .12; r++)
            for (let yy = -r; yy <= r; yy++)
                for (let xx = -r; xx <= r; xx += Math.abs(yy) === r ? 1 : 2 * r) {
                    const k = (y + yy) * S + x + xx;
                    if (x + xx >= 0 && x + xx < S && y + yy >= 0 && y + yy < S && ok[k] &&
                        dist(k, p) < Math.min(d, .4)) {
                        d = dist(k, p);
                        best = k;
                    }
                }
        if (best < 0) {
            const c = p.map(q => Math.floor(q / .25));
            for (let a = 0; a < 27; a++)
                for (const k of grid.get(
                         [ c[0] + a % 3 - 1, c[1] + Math.floor(a / 3) % 3 - 1, c[2] + Math.floor(a / 9) - 1 ].join()) ||
                     [])
                    if (dist(k, p) < d) {
                        d = dist(k, p);
                        best = k;
                    }
        }
        if (best >= 0)
            want.set(i, best);
    }, .75);
}
const old = Float32Array.from(rgb);
for (const [i, k] of want) {
    for (let j = 0; j < 3; j++)
        rgb[i * 3 + j] = old[k * 3 + j];
    ok[i] = 1;
}
fill(ok, () => true);
console.log('przemalowane przy brzegach', want.size, 'nieuzywane', ok.reduce((a, x) => a + !x, 0));
fs.writeFileSync(out, SL.png({
    w : S,
    h : S,
    rgb : Buffer.from(Uint8Array.from(rgb, x => Math.max(0, Math.min(255, Math.round(x))))),
    a : Buffer.alloc(S * S, 255)
}));
