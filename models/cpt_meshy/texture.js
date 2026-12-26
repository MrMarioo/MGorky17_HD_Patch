// node texture.js marks.json layout.glb texture.png model.msh game_model.msh game_texture.png out_A.png out_B.png : A = Meshy colours with stains removed and both eyes painted alike, B = every zone matched to the colours of the game texture (never brighter)
const fs = require('fs'), {readPng} = require('../../tools/pngread.js'), SL = require('../../tools/spr_lib.js'),
      {zones, sm, lum, NAMES} = require('./zones.js'), {measure} = require('./measure_colour.js');
const [mf, glb, tf, model, game, gameTex, outA, outB] = process.argv.slice(2), marks = JSON.parse(fs.readFileSync(mf));
const t = readPng(tf), W = t.w, H = t.h, px = Buffer.from(t.px);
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
const real = Uint8Array.from(has);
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

// a stain is replaced with the cloth lying next to it
const C = .06, cell = new Map(), key = p => p.map(x => Math.floor(x / C)).join(), src = Buffer.from(px);
const point = i => [...pos.subarray(i * 3, i * 3 + 3)],
      ell = (p, q, r) => Math.hypot(...p.map((x, k) => (x - q[k]) / r[k]));
const PA = marks.patches || [], done = PA.map(() => 0);
for (let i = 0; i < W * H; i++) {
    if (!real[i])
        continue;
    const p = point(i);
    if (PA.some(a => ell(p, a.at.map((x, k) => x + a.from[k]), a.r) < 1.4))
        (cell.get(key(p)) || cell.set(key(p), []).get(key(p))).push(i);
}
const near = p => {
    const c = p.map(x => Math.floor(x / C));
    for (let r = 1, best = -1, d = 1e9; r <= 5; r++) {
        for (let x = -r; x <= r; x++)
            for (let y = -r; y <= r; y++)
                for (let z = -r; z <= r; z++)
                    for (const q of cell.get([ c[0] + x, c[1] + y, c[2] + z ].join()) || []) {
                        const e = Math.hypot(...p.map((v, k) => v - pos[q * 3 + k]));
                        if (e < d) {
                            d = e;
                            best = q;
                        }
                    }
        if (best >= 0)
            return best;
    }
    return -1;
};
for (let i = 0; i < W * H; i++) {
    if (!has[i])
        continue;
    const p = point(i);
    PA.forEach((a, n) => {
        const c = [...src.subarray(i * 3, i * 3 + 3) ],
              w = (1 - sm(ell(p, a.at, a.r), .75, 1)) * (a.darker ? 1 - sm(lum(c), ...a.darker) : 1);
        if (w < .02)
            return;
        const q = near(p.map((x, k) => x + a.from[k]));
        if (q < 0)
            return;
        for (let k = 0; k < 3; k++)
            px[i * 3 + k] = Math.round(px[i * 3 + k] * (1 - w) + src[q * 3 + k] * w);
        done[n]++;
    });
}

// both eyes: white, iris with a dark rim, pupil, shadow of the upper lid
let painted = 0;
for (const [ex, ey] of marks.eyes ? marks.eyes.at : []) {
    const {open : [ rx, ry ], iris, pupil, white, colour} = marks.eyes;
    for (let i = 0; i < W * H; i++) {
        const [x, y, z] = pos.subarray(i * 3, i * 3 + 3), dx = x - ex, dy = y - ey;
        if (!has[i] || z < -1.2 || Math.abs(dx) > rx || Math.abs(dy) > ry)
            continue;
        const w = 1 - sm(Math.hypot(dx / rx, dy / ry), .7, 1), d = Math.hypot(dx, dy - .008),
              shade = 1 - .45 * sm(dy, -.01, ry), a = 1 - sm(d, iris - .012, iris + .006),
              rim = 1 - .55 * sm(d, iris * .6, iris), b = 1 - sm(d, pupil - .008, pupil + .01);
        for (let k = 0; k < 3; k++) {
            const e = (white[k] * (1 - a) + colour[k] * rim * a) * (1 - b) + 16 * b;
            px[i * 3 + k] = Math.round(px[i * 3 + k] * (1 - w) + e * shade * w);
        }
        painted++;
    }
}
save(outA, px);

const O = measure(game, gameTex, marks.original), M = measure(model, outA, marks.new), K = {};
for (const z of NAMES) {
    // skin, hair and boots take only a part of the difference in hue
    const hue = {skora : .5, wlosy : .4, buty : .7}[z] || 1, L = Math.min(1, O[z].lum / M[z].lum);
    const c = M[z].rgb.map((x, k) => x * (O[z].rgb[k] / x / (O[z].lum / M[z].lum)) ** hue), s = M[z].lum * L / lum(c);
    K[z] = {
        k : c.map((x, k) => x * s / M[z].rgb[k]),
        gain : Math.max(1, Math.min(1.3, O[z].dev / M[z].dev / L)),
        mid : M[z].lum
    };
}
const q = Buffer.from(px);
for (let i = 0; i < W * H; i++) {
    if (!has[i])
        continue;
    const p = point(i), c = [...px.subarray(i * 3, i * 3 + 3) ], l = lum(c), Z = zones(p, c, marks.new);
    const r = [ 0, 0, 0 ];
    for (const z of Object.keys(K)) {
        const w = Z[z], {k, gain, mid} = K[z];
        const g = l > 1 ? Math.max(0, mid + (l - mid) * gain) / l : 1;
        for (let m = 0; m < 3; m++)
            r[m] += w * c[m] * k[m] * g;
    }
    // no texel becomes brighter than it was
    const lim = Math.min(1, l / Math.max(1, lum(r)));
    for (let k = 0; k < 3; k++)
        q[i * 3 + k] = Math.min(255, Math.round(r[k] * lim));
}
save(outB, q);
console.log('latki', done.join(' '), 'oczy', painted, 'pokrycie',
    (real.reduce((s, v) => s + v, 0) / W / H * 100).toFixed(1) + '%');
for (const z of Object.keys(K))
    console.log(z.padEnd(10), 'mnoznik RGB', K[z].k.map(x => x.toFixed(2)).join(' '), 'kontrast', K[z].gain.toFixed(2));
