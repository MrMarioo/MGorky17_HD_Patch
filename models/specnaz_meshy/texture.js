// node texture.js marks.json layout.glb texture.png model.msh game_model.msh game_texture.png out_A.png out_B.png : A = Meshy colours with two separate eye holes, B = every zone matched to the colours of the game texture (never brighter)
const fs = require('fs'), {readPng} = require('../../tools/pngread.js'), SL = require('../../tools/spr_lib.js'),
      {zones, sm} = require('./zones.js'), {measure} = require('./measure_colour.js');
const [mf, glb, tf, model, game, gameTex, outA, outB] = process.argv.slice(2), marks = JSON.parse(fs.readFileSync(mf));
const t = readPng(tf), W = t.w, H = t.h, px = Buffer.from(t.px), lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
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

// strip between the eyes: knitting copied from the forehead above it, with the dark rim of the holes
let painted = 0;
if (marks.bridge) {
    const {x : BX, y : [ y0, y1 ]} = marks.bridge, UP = .85, C = .04, cell = new Map(),
                                key = (x, y) => Math.round(x / C) * 4096 + Math.round(y / C);
    const inFace = i => has[i] && pos[i * 3 + 2] > -.2 && Math.abs(pos[i * 3]) < BX + .3;
    const src = Buffer.from(px);
    for (let i = 0; i < W * H; i++)
        if (real[i] && inFace(i) && pos[i * 3 + 1] > y0 + UP - .1 && pos[i * 3 + 1] < y1 + UP + .1) {
            const k = key(pos[i * 3], pos[i * 3 + 1]);
            (cell.get(k) || cell.set(k, []).get(k)).push(i);
        }
    for (let i = 0; i < W * H; i++) {
        const [x, y] = [ pos[i * 3], pos[i * 3 + 1] ];
        if (!inFace(i) || y < y0 || y > y1 || Math.abs(x) > BX + .05)
            continue;
        let best = -1, d = 1e9;
        for (let u = -1; u <= 1; u++)
            for (let v = -1; v <= 1; v++)
                for (const q of cell.get(key(x + u * C, y + UP + v * C)) || []) {
                    const e = Math.hypot(pos[q * 3] - x, pos[q * 3 + 1] - y - UP);
                    if (e < d) {
                        d = e;
                        best = q;
                    }
                }
        // only skin is painted over, the knitting above and below stays
        const c = [...src.subarray(i * 3, i * 3 + 3) ], skin = sm(lum(c), 60, 85);
        if (best < 0 || !skin)
            continue;
        const w = (1 - sm(Math.abs(x), BX, BX + .05)) * skin, rim = 1 - .75 * sm(Math.abs(x), BX - .06, BX);
        for (let k = 0; k < 3; k++)
            px[i * 3 + k] = Math.round(c[k] * (1 - w) + src[best * 3 + k] * rim * w);
        painted++;
    }
}
save(outA, px);

const O = measure(game, gameTex, marks.original), M = measure(model, outA, marks.new), K = {};
for (const z of ['glowa', 'kamizelka', 'mundur', 'buty', 'dlonie']) {
    // skin takes only a half of the difference in hue; the knitting is darkened by a half at most, so that it stays visible
    const hue = z === 'dlonie' ? .5 : 1, L = Math.max(z === 'glowa' ? .5 : 0, Math.min(1, O[z].lum / M[z].lum));
    const c = M[z].rgb.map((x, k) => x * (O[z].rgb[k] / x / (O[z].lum / M[z].lum)) ** hue), s = M[z].lum * L / lum(c);
    K[z] = {
        k : c.map((x, k) => x * s / M[z].rgb[k]),
        gain : Math.max(1, Math.min(1.3, O[z].dev / M[z].dev / L)),
        mid : M[z].lum
    };
}
// around the lower edge of the balaclava the zone is chosen by hue: brown knitting or green collar (mean of a small window)
const hood = (i, p) => {
    const [n0, n1] = marks.new.neck, edge = n0 + (n1 - n0) * sm(p[2], -2.4, .4);
    if (!marks.hoodByHue || Math.abs(p[1] - edge) > .75 || Math.abs(p[0]) > 1.9)
        return -1;
    let r = 0, g = 0;
    for (let y = -4; y <= 4; y += 2)
        for (let x = -4; x <= 4; x += 2) {
            const m = i + y * W + x;
            if (m >= 0 && m < W * H && has[m]) {
                r += px[m * 3];
                g += px[m * 3 + 1];
            }
        }
    return sm(r / Math.max(1, g), 1.1, 1.2);
};
const q = Buffer.from(px);
for (let i = 0; i < W * H; i++) {
    if (!has[i])
        continue;
    const p = [...pos.subarray(i * 3, i * 3 + 3) ], c = [...px.subarray(i * 3, i * 3 + 3) ], l = lum(c),
          Z = zones(p, marks.new), h = hood(i, p);
    if (h >= 0) {
        Z.kamizelka += Z.glowa - h;
        Z.glowa = h;
    }
    // skin of the face and of the neck goes with the hands, the striped shirt stays as it is
    const chest = Math.abs(p[0]) < 1.9 && p[1] > 11.8 && p[2] > -1.2, warm = sm(c[0] - c[2], 34, 56) * sm(l, 70, 95),
          skin = p[1] > 13.2 && chest || p[1] > 16 && Math.abs(p[0]) < 1.4 && p[2] > -.6 ? warm : 0,
          shirt =
              chest && p[1] < 15 && p[1] > 11.8 ? Math.max(sm(c[2] - c[0], 4, 16), sm(l, 118, 150)) * (1 - skin) : 0;
    const r = [ 0, 0, 0 ];
    for (const z of Object.keys(K)) {
        const w = z === 'dlonie' ? Math.max(Z.dlonie, skin) : Z[z] * (1 - skin), {k, gain, mid} = K[z];
        const g = l > 1 ? Math.max(0, mid + (l - mid) * gain) / l : 1;
        for (let m = 0; m < 3; m++)
            r[m] += w * c[m] * k[m] * g;
    }
    // no texel becomes brighter than it was
    const e = r.map((x, k) => x * (1 - shirt) + c[k] * shirt), lim = Math.min(1, l / Math.max(1, lum(e)));
    for (let k = 0; k < 3; k++)
        q[i * 3 + k] = Math.min(255, Math.round(e[k] * lim));
}
save(outB, q);
console.log(
    'miedzy oczami, punktow', painted, 'pokrycie', (real.reduce((s, v) => s + v, 0) / W / H * 100).toFixed(1) + '%');
for (const z of Object.keys(K))
    console.log(z.padEnd(10), 'mnoznik RGB', K[z].k.map(x => x.toFixed(2)).join(' '), 'kontrast', K[z].gain.toFixed(2));
