// node wypal.js in.glb texture.png out.png shape.json : unrolls the Meshy barrel (side wall, lid, bottom) into a new texture and measures its profile and bolts; zloz.js builds the clean mesh from them
const fs = require('fs'), SL = require('../../tools/spr_lib.js'),
      {W, SS, SIDE, LID, BOT, RL, TURN} = require('./uklad.js');
const lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [src, tex, out, shape] = process.argv.slice(2), t = readPng(tex);
const b = fs.readFileSync(src), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type],
          C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
    if (v.byteStride && v.byteStride !== n * C.BYTES_PER_ELEMENT)
        throw Error('przeplatany bufor');
    const p = B0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(b.buffer.slice(b.byteOffset + p, b.byteOffset + p + a.count * n * C.BYTES_PER_ELEMENT));
};
if (j.meshes.length > 1 || j.meshes[0].primitives.length > 1 ||
    j.nodes.some(
        n => n.rotation || n.scale || n.translation || (n.matrix && n.matrix.some((x, i) => x !== (i % 5 ? 0 : 1)))))
    throw Error('wiecej niz jedna siatka albo przeksztalcenie w wezle');
const q = j.meshes[0].primitives[0], P = acc(q.attributes.POSITION), T = acc(q.attributes.TEXCOORD_0),
      I = acc(q.indices), n = P.length / 3;

const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
for (let i = 0; i < P.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], P[i]);
    hi[i % 3] = Math.max(hi[i % 3], P[i]);
}
const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, X = new Float64Array(n), Z = new Float64Array(n),
      R = new Float64Array(n), A = new Float64Array(n);
let rad = 0;
for (let i = 0; i < n; i++) {
    const x = P[i * 3] - cx, z = P[i * 3 + 2] - cz, a = Math.atan2(x, z) + TURN;
    R[i] = Math.hypot(x, z);
    A[i] = a;
    X[i] = R[i] * Math.sin(a);
    Z[i] = R[i] * Math.cos(a);
    rad = Math.max(rad, R[i]);
}

const w = W * SS, im = new Uint8Array(w * w * 3), dep = new Float32Array(w * w).fill(-1e9), TAU = 2 * Math.PI;
const tri = (x, y, d, id, box) => {
    const D = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
    if (Math.abs(D) < 1e-12)
        return;
    const x0 = Math.max(box[0], Math.ceil(Math.min(...x))), x1 = Math.min(box[2] - 1, Math.floor(Math.max(...x))),
          y0 = Math.max(box[1], Math.ceil(Math.min(...y))), y1 = Math.min(box[3] - 1, Math.floor(Math.max(...y)));
    for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
            const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / D,
                  c = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / D, e = 1 - a - c;
            if (a < 0 || c < 0 || e < 0)
                continue;
            const k = yy * w + xx, z = a * d[0] + c * d[1] + e * d[2];
            if (z <= dep[k])
                continue;
            dep[k] = z;
            const u = a * T[id[0] * 2] + c * T[id[1] * 2] + e * T[id[2] * 2],
                  v = a * T[id[0] * 2 + 1] + c * T[id[1] * 2 + 1] + e * T[id[2] * 2 + 1];
            const s = (Math.min(t.h - 1, Math.floor(v * t.h)) * t.w + Math.min(t.w - 1, Math.floor(u * t.w))) * 3;
            for (let g = 0; g < 3; g++)
                im[k * 3 + g] = t.rgb[s + g];
        }
};
const H = hi[1] - lo[1], sideY = y => (SIDE.y0 + (hi[1] - y) / H * (SIDE.y1 - SIDE.y0)) * SS - .5,
      sideX = a => (SIDE.x0 + a / TAU * (SIDE.x1 - SIDE.x0)) * SS - .5;
const disc = (C, x) => (C + x / rad * RL) * SS - .5,
      sq = C => [C[0] - RL - 6, C[1] - RL - 6, C[0] + RL + 6, C[1] + RL + 6].map(x => x * SS);
const boxS = [ 0, SIDE.y0 * SS, w, SIDE.y1 * SS ], boxL = sq(LID), boxB = sq(BOT);
for (let i = 0; i < I.length; i += 3) {
    const id = [ I[i], I[i + 1], I[i + 2] ], y = id.map(k => P[k * 3 + 1]);
    if (Math.min(...id.map(k => R[k])) > rad * .9) {
        const a = id.map(k => A[k]);
        for (const k of [1, 2])
            a[k] -= Math.round((a[k] - a[0]) / TAU) * TAU;
        for (const k of [-2, -1, 0, 1, 2])
            tri(a.map(x => sideX(x + k * TAU)), y.map(sideY), id.map(k => R[k]), id, boxS);
    }
    if (Math.max(...y) > hi[1] - H * .06)
        tri(id.map(k => disc(LID[0], X[k])), id.map(k => disc(LID[1], Z[k])), y, id, boxL);
    if (Math.min(...y) < lo[1] + H * .06)
        tri(id.map(k => disc(BOT[0], X[k])), id.map(k => disc(BOT[1], Z[k])), y.map(x => -x), id, boxB);
}

const med = a => a.length ? Float64Array.from(a).sort()[a.length >> 1] : null;
const side = [], lid = [], bot = [],
      near = Array.from({length : 2}, () => Array.from({length : RL * SS + 1}, () => []));
for (let y = boxS[1]; y < boxS[3]; y++) {
    const l = [];
    for (let x = SIDE.x0 * SS; x < SIDE.x1 * SS; x += 3)
        if (dep[y * w + x] > 0)
            l.push(dep[y * w + x]);
    side.push([ med(l), hi[1] - ((y + .5) / SS - SIDE.y0) / (SIDE.y1 - SIDE.y0) * H, l.length ]);
}
[LID, BOT].forEach((C, e) => {
    for (let y = -RL * SS; y < RL * SS; y++)
        for (let x = -RL * SS; x < RL * SS; x++) {
            const r = Math.round(Math.hypot(x + .5, y + .5)), k = (C[1] * SS + y) * w + C[0] * SS + x;
            if (r <= RL * SS && dep[k] > -9)
                near[e][r].push(dep[k]);
        }
    near[e].forEach((l, r) => (e ? bot : lid).push([ r / RL / SS * rad, e ? -med(l) : med(l), l.length ]));
});

const bolts = [], seen = new Uint8Array(w * w), base = med(lid.filter(l => l[0] < rad * .6).map(l => l[1]));
for (let y = -RL * SS; y < RL * SS; y++)
    for (let x = -RL * SS; x < RL * SS; x++) {
        const isB = (x, y) => Math.hypot(x, y) < rad * .87 / rad * RL * SS &&
                              dep[(LID[1] * SS + y) * w + LID[0] * SS + x] > base + H * .006,
              k0 = (LID[1] * SS + y) * w + LID[0] * SS + x;
        if (seen[k0] || !isB(x, y))
            continue;
        const st = [ [ x, y ] ], l = [];
        seen[k0] = 1;
        while (st.length) {
            const p = st.pop();
            l.push([...p, dep[(LID[1] * SS + p[1]) * w + LID[0] * SS + p[0]] ]);
            for (const [dx, dy] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                const e = [ p[0] + dx, p[1] + dy ], k = (LID[1] * SS + e[1]) * w + LID[0] * SS + e[0];
                if (!seen[k] && isB(...e)) {
                    seen[k] = 1;
                    st.push(e);
                }
            }
        }
        if (l.length > 200) {
            const f = rad / RL / SS,
                  m = [ 0, 1 ].map(e => (Math.min(...l.map(p => p[e])) + Math.max(...l.map(p => p[e])) + 1) / 2 * f);
            bolts.push({
                x : m[0],
                z : m[1],
                r : Math.sqrt(l.length / Math.PI) * f,
                top : med(l.map(p => p[2])),
                max : l.reduce((r, p) => Math.max(r, p[2]), -9)
            });
        }
    }
fs.writeFileSync(shape, JSON.stringify({rad, lo : lo[1], hi : hi[1], base, side, lid, bot, bolts}));

const o = Buffer.alloc(W * W * 3), ok = new Uint8Array(W * W);
for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
        const s = [ 0, 0, 0 ];
        let c = 0;
        for (let e = 0; e < SS * SS; e++) {
            const k = (y * SS + (e / SS | 0)) * w + x * SS + e % SS;
            if (dep[k] < -9)
                continue;
            c++;
            for (let g = 0; g < 3; g++)
                s[g] += im[k * 3 + g];
        }
        if (c) {
            ok[y * W + x] = 1;
            for (let g = 0; g < 3; g++)
                o[(y * W + x) * 3 + g] = Math.round(s[g] / c);
        }
    }
let holes = 0;
for (let y = SIDE.y0; y < SIDE.y1; y++)
    for (let x = 0; x < W; x++)
        holes += !ok[y * W + x];
// spreads the border colours outwards, so mipmaps do not pull in black
for (let r = 0; r < 24; r++) {
    const add = [];
    for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
            if (ok[y * W + x])
                continue;
            const s = [ 0, 0, 0 ];
            let c = 0;
            for (let dy = -1; dy < 2; dy++)
                for (let dx = -1; dx < 2; dx++) {
                    const a = x + dx, d = y + dy;
                    if (a < 0 || d < 0 || a >= W || d >= W || !ok[d * W + a])
                        continue;
                    c++;
                    for (let g = 0; g < 3; g++)
                        s[g] += o[(d * W + a) * 3 + g];
                }
            if (c)
                add.push([ y * W + x, s.map(x => Math.round(x / c)) ]);
        }
    for (const [k, c] of add) {
        ok[k] = 1;
        for (let g = 0; g < 3; g++)
            o[k * 3 + g] = c[g];
    }
}
fs.writeFileSync(out, SL.png({w : W, h : W, rgb : o, a : Buffer.alloc(W * W, 255)}));
console.log('promien', rad.toFixed(4), 'dziury w pasie bocznym', holes, 'sruby', bolts.length,
    bolts
        .map(b => [b.x, b.z, b.r, b.top].map(x => x.toFixed(3)).join('/') + ' kat ' +
                  (Math.atan2(b.x, b.z) * 180 / Math.PI).toFixed(0))
        .join(' | '));
