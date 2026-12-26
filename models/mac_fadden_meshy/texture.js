// node texture.js posed.glb pose.json model.msh in.png out.png matched.png : tones down the fine weave Meshy put on every surface, paints over the dark specks on the hands and turns the brown pocket lining into denim; nothing gets brighter than its surroundings. matched.png also takes the hues of the original texture, still without brightening
const fs = require('fs'), SL = require('../../tools/spr_lib.js'),
      src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [mesh, spec, small, inp, out, matched] = process.argv.slice(2), T = readPng(inp), N = T.w, D = T.rgb;
const SEG = JSON.parse(fs.readFileSync(spec, 'utf8')).segs, W = JSON.parse(fs.readFileSync(mesh + '.w.json', 'utf8'));
const load = f => {
    const G = fs.readFileSync(f), jl = G.readUInt32LE(12), J = JSON.parse(G.toString('utf8', 20, 20 + jl));
    return [ [ 3, Float32Array ], [ 2, Float32Array ], [ 1, Uint32Array ] ].map(([ n, C ], i) => {
        const a = J.accessors[i], p = G.byteOffset + 28 + jl + J.bufferViews[a.bufferView].byteOffset;
        return new C(G.buffer.slice(p, p + a.count * n * 4));
    });
};
const [P, UV, I] = load(mesh), MODEL = require('../../tools/anim_lib.js').load(small);
// calls f(texel, barycentric weights) for the texels of a triangle grown by e
const raster = (uv, t, e, f) => {
    const [a, b, c] = Array.from(t, k => [uv[k * 2] * N - .5, uv[k * 2 + 1] * N - .5]),
                 d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (!d)
        return;
    const lo = [ 0, 1 ].map(k => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k])))),
          hi = [ 0, 1 ].map(k => Math.min(N - 1, Math.ceil(Math.max(a[k], b[k], c[k]))));
    for (let y = lo[1]; y <= hi[1]; y++)
        for (let x = lo[0]; x <= hi[0]; x++) {
            const p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d,
                  q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, r = 1 - p - q;
            if (Math.min(p, q, r) >= -e)
                f(y * N + x, [ p, q, r ]);
        }
};
const SUV = MODEL.flatMap(o => o.verts.flatMap(v => v.uv)), SI = [];
MODEL.reduce((n, o) => {
    o.faces.forEach(f => SI.push(...f.map(i => i + n)));
    return n + o.verts.length;
}, 0);
const seg = new Uint8Array(P.length / 3), at = new Float32Array(N * N * 3), zone = new Uint8Array(N * N),
      covered = new Uint8Array(N * N);
for (let i = 0; i < seg.length; i++)
    seg[i] = W[UV[i * 2].toFixed(5) + ',' + UV[i * 2 + 1].toFixed(5)].reduce((a, b) => b[1] > a[1] ? b : a)[0];
for (let i = 0; i < I.length; i += 3) {
    const t = I.subarray(i, i + 3);
    raster(UV, t, .6, (k, w) => {
        if (zone[k] && Math.min(...w) < 0)
            return;
        for (let e = 0; e < 3; e++)
            at[k * 3 + e] = w[0] * P[t[0] * 3 + e] + w[1] * P[t[1] * 3 + e] + w[2] * P[t[2] * 3 + e];
        zone[k] = seg[t[0]] + 1;
        covered[k] |= Math.min(...w) >= 0;
    });
}
const lum = (a, k) => a[k * 3] * .299 + a[k * 3 + 1] * .587 + a[k * 3 + 2] * .114;
// blur that does not mix neighbouring uv islands: only texels close to each other on the body count
const blur = (from, use, sig, reach) => {
    const R = Math.ceil(sig * 2.5), o = Float32Array.from(from), g = [];
    for (let y = -R; y <= R; y++)
        for (let x = -R; x <= R; x++)
            g.push([ y * N + x, Math.exp(-(x * x + y * y) / (2 * sig * sig)), x, y ]);
    for (let k = 0; k < N * N; k++) {
        if (!use(k))
            continue;
        const X = k % N, Y = (k - X) / N, s = [ 0, 0, 0 ];
        let t = 0;
        for (const [d, w, x, y] of g) {
            if (X + x < 0 || X + x >= N || Y + y < 0 || Y + y >= N || !use(k + d))
                continue;
            const q = (k + d) * 3, e = k * 3;
            if (Math.abs(at[q] - at[e]) + Math.abs(at[q + 1] - at[e + 1]) + Math.abs(at[q + 2] - at[e + 2]) > reach)
                continue;
            t += w;
            for (let c = 0; c < 3; c++)
                s[c] += from[q + c] * w;
        }
        for (let c = 0; c < 3; c++)
            o[k * 3 + c] = s[c] / t;
    }
    return o;
};
const C = Float32Array.from(D), name = k => zone[k] ? SEG[zone[k] - 1].name : '';
const isHand = k => /dlon|palce/.test(name(k)) && D[k * 3] - D[k * 3 + 2] > 18;
// hands: specks clearly darker than the skin around them
// below the cuffs; the forearm part reaches a little out of the left one
const onHand = k => at[k * 3 + 1] < (/P$/.test(name(k)) ? 13.75 : 13.88) && /dlon|palce|przedramie L/.test(name(k));
const wide = blur(C, isHand, 14, 1.2);
let specks = 0;
const speck = new Uint8Array(N * N);
for (let k = 0; k < N * N; k++)
    if (onHand(k) && (lum(D, k) < 88 || (isHand(k) && lum(D, k) < lum(wide, k) - 38)))
        speck[k] = 1;
for (let k = N; k < N * N - N; k++) {
    if (!onHand(k))
        continue;
    let hit = 0;
    for (let y = -4; y <= 4 && !hit; y++)
        for (let x = -4; x <= 4 && !hit; x++)
            hit = speck[k + y * N + x];
    if (!hit)
        continue;
    // average of the clean skin around, from the nearest ring that has enough of it
    for (let R = 8; R <= 64; R *= 2) {
        const s = [ 0, 0, 0 ];
        let n = 0;
        for (let y = -R; y <= R; y += 2)
            for (let x = -R; x <= R; x += 2) {
                const q = k + y * N + x;
                if (q >= 0 && q < N * N && isHand(q) && !speck[q] && lum(D, q) > 105) {
                    n++;
                    for (let c = 0; c < 3; c++)
                        s[c] += D[q * 3 + c];
                }
            }
        if (n > 20 || R === 64) {
            if (n)
                for (let c = 0; c < 3; c++)
                    C[k * 3 + c] = s[c] / n;
            break;
        }
    }
    specks++;
}
// pocket lining: brown cloth at the hips, below the jacket
let lining = 0;
for (let k = 0; k < N * N; k++) {
    const y = at[k * 3 + 1], n = name(k), [ r, g, b ] = [ 0, 1, 2 ].map(c => D[k * 3 + c]);
    if (!/miednica|udo/.test(n) || y > (lum(D, k) > 66 ? 14.2 : 13.98) || y < 13.1 || at[k * 3 + 2] < 0 ||
        Math.abs(at[k * 3]) < 1.2 || r - b < 6)
        continue;
    const l = lum(D, k) * .7;
    [.86, 1, 1.24].forEach((f, c) => C[k * 3 + c] = l * f);
    lining++;
}
const KEEP = k => {
    const n = name(k), y = at[k * 3 + 1];
    if (n === 'glowa')
        return C[k * 3] - C[k * 3 + 2] > .43 * C[k * 3] && !(at[k * 3 + 2] > 1.7 && y < 24.5) ? .45
               : y > 22.3 && at[k * 3 + 2] > .9                                               ? .9
                                                                                              : .6;
    return /dlon|palce/.test(n) ? .7 : /udo|lydka/.test(n) ? .5 : /stopa/.test(n) ? .7 : .45;
};
const soft = blur(C, k => zone[k] > 0, 2.2, .25), res = Buffer.from(D);
for (let k = 0; k < N * N; k++)
    if (zone[k]) {
        const f = KEEP(k);
        for (let c = 0; c < 3; c++)
            res[k * 3 + c] =
                Math.max(0, Math.min(255, Math.round(soft[k * 3 + c] + f * (C[k * 3 + c] - soft[k * 3 + c]))));
    }
const finish = (res, soft, file) => {
    // long edges of the simplified mesh cut across small gaps, these texels take the colours of the corners
    const seen = Uint8Array.from(zone, x => x ? 1 : 0), corner = k => {
        const x = Math.min(N - 1, Math.floor(SUV[k * 2] * N)), y = Math.min(N - 1, Math.floor(SUV[k * 2 + 1] * N));
        return (y * N + x) * 3;
    };
    for (let i = 0; i < SI.length; i += 3) {
        const t = SI.slice(i, i + 3), q = Array.from(t, corner);
        raster(SUV, t, .05, (k, w) => {
            if (covered[k])
                return;
            for (let c = 0; c < 3; c++)
                res[k * 3 + c] =
                    Math.max(0, Math.min(255, w[0] * soft[q[0] + c] + w[1] * soft[q[1] + c] + w[2] * soft[q[2] + c]));
            seen[k] = 1;
        });
    }
    // the gaps between the islands take the colour of the nearest island, otherwise dark lines show on the seams
    let front = [];
    for (let k = 0; k < N * N; k++)
        if (seen[k])
            front.push(k);
    while (front.length) {
        const next = [];
        for (const k of front)
            for (const q
                     of [k % N ? k - 1 : k, k % N < N - 1 ? k + 1 : k, k >= N ? k - N : k, k < N * N - N ? k + N : k])
                if (!seen[q]) {
                    seen[q] = 1;
                    res.copy(res, q * 3, k * 3, k * 3 + 3);
                    next.push(q);
                }
        front = next;
    }
    fs.writeFileSync(file, SL.png({w : N, h : N, rgb : res, a : Buffer.alloc(N * N, 255)}));
};
finish(res, soft, out);
// channel gains = original / new colour of the part (measure.js), kept a little below the full difference
const ramp = x => Math.min(1, Math.max(0, x)), GAIN = {
    hair : [ 1.04, .62, .42 ],
    skin : [ .95, .92, .88 ],
    hand : [ .98, .97, .95 ],
    jeans : [ .8, 1.01, 1.3 ],
    boots : [ .95, .72, .5 ]
};
// objects 0 and 1 are the hair; strands painted on the skin next to them follow by colour, the ears and the face do not
const near = new Uint8Array(N * N);
{
    let front = [];
    for (let i = 0; i < (MODEL[0].faces.length + MODEL[1].faces.length) * 3; i += 3)
        raster(SUV, SI.slice(i, i + 3), .02, k => {
            if (!near[k])
                front.push(k);
            near[k] = 60;
        });
    while (front.length) {
        const next = [];
        for (const k of front)
            for (const q of [k - 1, k + 1, k - N, k + N])
                if (q >= 0 && q < N * N && zone[q] && near[k] > 1 && !near[q] && name(q) === 'glowa') {
                    near[q] = near[k] - 1;
                    next.push(q);
                }
        front = next;
    }
}
const paint = (from, to) => {
    for (let k = 0; k < N * N; k++) {
        if (!zone[k])
            continue;
        const n = name(k), [ x, y, z ] = at.subarray(k * 3, k * 3 + 3), [ r, , b ] = soft.subarray(k * 3, k * 3 + 3);
        const l = [];
        if (n === 'glowa' || (n === 'klatka' && y > 21.3)) {
            const face = z > 1.75 && y < 24.4 && Math.abs(x + .28) < .85, brown = (r - b) / Math.max(r, 1),
                  ear = Math.abs(x + .28) > .8 && y > 22.9 && y < 24 && z > .7 && z < 1.5;
            const inside = near[k] === 60,
                  sure = inside && !ear && (z < -.35 || (z < .7 && y > 23.1) || y > 25.15 || (z < 1.5 && y > 24.6));
            const hair = sure                           ? 1
                         : !near[k] || face || y < 22.3 ? 0
                         : ear                          ? inside * ramp((brown - .52) / .06)
                                                        : ramp((brown - .41) / .08);
            l.push([ 'hair', hair ], [ 'skin', (1 - hair) * ramp((r - b - 25) / 15) * ramp((r - 70) / 40) ]);
        } else if (/dlon|palce/.test(n))
            l.push([ 'hand', ramp((r - b - 25) / 15) ]);
        else if (/udo|lydka|miednica|stopa/.test(n) && y < 14.2) {
            // worn grey patches are jeans too: bright, unlike the hem of the jacket and the boots
            const g = soft[k * 3 + 1], light = r * .299 + g * .587 + b * .114,
                  jeans = n.startsWith('stopa')
                              ? 0
                              : Math.max(ramp((b - r + 4) / 10), y > 3.3 ? ramp((light - 62) / 22) : 0);
            l.push([ 'jeans', jeans ], [ 'boots', y < 4 ? (1 - jeans) * ramp((r - b + 2) / 8) : 0 ]);
        }
        for (let c = 0; c < 3; c++)
            to[k * 3 + c] = Math.min(255, from[k * 3 + c] * l.reduce((s, [ g, w ]) => s + w * (GAIN[g][c] - 1), 1));
    }
    return to;
};
if (matched)
    finish(paint(res, Buffer.from(res)), paint(soft, Float32Array.from(soft)), matched);
console.log('zajete', (zone.reduce((s, x) => s + (x > 0), 0) / N / N * 100).toFixed(0) + '%', 'plamki', specks,
    'kieszenie', lining);
