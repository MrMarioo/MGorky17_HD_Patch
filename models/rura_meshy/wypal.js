// node wypal.js in.glb texture.png OUTDIR : unrolls the Meshy pipe into wall.png (outer wall, one row of pixels = one height, 0 deg = +z in the middle), disc.png (closed bottom) and rim.png (broken top edge: angle x radius); the *_ok.png masks hold the cover by the model in green and the raised scrap of paper in red
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), {readPng} = require('./lib.js'),
      {WALL} = require('./uklad.js');
const [src, tex, dir] = process.argv.slice(2), t = readPng(tex), SS = 2, TAU = 2 * Math.PI;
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
// centre from the lowest part of the wall: the scrap of paper sticks out of the bounding box
const low = [];
for (let i = 0; i < n; i++)
    if (P[i * 3 + 1] < lo[1] + (hi[1] - lo[1]) * .2)
        low.push([ P[i * 3], P[i * 3 + 2] ]);
const ext = k => [low.reduce((m, p) => Math.min(m, p[k]), 1e9), low.reduce((m, p) => Math.max(m, p[k]), -1e9)];
const [x0, x1] = ext(0), [ z0, z1 ] = ext(1), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rad = (x1 - x0 + z1 - z0) / 4;
const R = new Float64Array(n), A = new Float64Array(n);
for (let i = 0; i < n; i++) {
    const x = P[i * 3] - cx, z = P[i * 3 + 2] - cz;
    R[i] = Math.hypot(x, z);
    A[i] = Math.atan2(x, z);
}
const H = hi[1] - lo[1], tall = Math.round(WALL * H / (TAU * rad));

const map = (w, h) => ({
    w : w * SS,
    h : h * SS,
    im : new Uint8Array(w * h * SS * SS * 3),
    dep : new Float32Array(w * h * SS * SS).fill(-1e9)
});
const wall = map(WALL, tall), disc = map(1024, 1024), rim = map(WALL, 128);
const tri = (m, x, y, d, id) => {
    const D = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
    if (Math.abs(D) < 1e-12)
        return;
    const u0 = Math.max(0, Math.ceil(Math.min(...x))), u1 = Math.min(m.w - 1, Math.floor(Math.max(...x))),
          v0 = Math.max(0, Math.ceil(Math.min(...y))), v1 = Math.min(m.h - 1, Math.floor(Math.max(...y)));
    for (let yy = v0; yy <= v1; yy++)
        for (let xx = u0; xx <= u1; xx++) {
            const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / D,
                  c = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / D, e = 1 - a - c;
            if (a < 0 || c < 0 || e < 0)
                continue;
            const k = yy * m.w + xx, z = a * d[0] + c * d[1] + e * d[2];
            if (z <= m.dep[k])
                continue;
            m.dep[k] = z;
            const u = a * T[id[0] * 2] + c * T[id[1] * 2] + e * T[id[2] * 2],
                  v = a * T[id[0] * 2 + 1] + c * T[id[1] * 2 + 1] + e * T[id[2] * 2 + 1];
            const s = (Math.min(t.h - 1, Math.floor(v * t.h)) * t.w + Math.min(t.w - 1, Math.floor(u * t.w))) * 3;
            for (let g = 0; g < 3; g++)
                m.im[k * 3 + g] = t.rgb[s + g];
        }
};
const sideX = a => (a / TAU + .5) * wall.w - .5, sideY = y => (hi[1] - y) / H * wall.h - .5;
const inner = [];
for (let i = 0; i < I.length; i += 3) {
    const id = [ I[i], I[i + 1], I[i + 2] ], p = id.map(k => [P[k * 3] - cx, P[k * 3 + 1], P[k * 3 + 2] - cz]);
    const e = p[1].map((x, k) => x - p[0][k]), f = p[2].map((x, k) => x - p[0][k]);
    const nn = [ e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0] ],
          l = Math.hypot(...nn);
    if (l < 1e-14)
        continue;
    const m = [ 0, 1, 2 ].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3), r = Math.hypot(m[0], m[2]);
    const out = (nn[0] * m[0] + nn[2] * m[2]) / l / r, up = nn[1] / l, a = id.map(k => A[k]);
    for (const k of [1, 2])
        a[k] -= Math.round((a[k] - a[0]) / TAU) * TAU;
    if (out < -.7)
        inner.push([ r, m[1] ]);
    if (out > .6 && r > rad * .93)
        for (const k of [-1, 0, 1])
            tri(wall, a.map(x => sideX(x + k * TAU)), p.map(x => sideY(x[1])), id.map(k => R[k]), id);
    if (up < -.8 && m[1] < lo[1] + H * .02)
        tri(disc, p.map(x => (x[0] / rad * .5 + .5) * disc.w), p.map(x => (x[2] / rad * .5 + .5) * disc.h),
            p.map(x => -x[1]), id);
    if (out < .6 && out > -.7 && up > .15 && m[1] > lo[1] + H * .55 && r > rad * .7)
        for (const k of [-1, 0, 1])
            tri(rim, a.map(x => ((x + k * TAU) / TAU + .5) * rim.w - .5),
                id.map(k => (1 - R[k] / rad) / .25 * rim.h - .5), p.map(x => x[1]), id);
}
const save = (m, name) => {
    const w = m.w / SS, h = m.h / SS, o = Buffer.alloc(w * h * 3), ok = Buffer.alloc(w * h * 3);
    let miss = 0;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const s = [ 0, 0, 0 ];
            let c = 0, good = 0, raised = 0;
            for (let e = 0; e < SS * SS; e++) {
                const k = (y * SS + (e / SS | 0)) * m.w + x * SS + e % SS;
                good += m.dep[k] > -9;
                raised += m === wall && m.dep[k] > rad * 1.0035;
                if (m.dep[k] < -9)
                    continue;
                c++;
                for (let g = 0; g < 3; g++)
                    s[g] += m.im[k * 3 + g];
            }
            for (let g = 0; g < 3; g++) {
                o[(y * w + x) * 3 + g] = c ? Math.round(s[g] / c) : 0;
                ok[(y * w + x) * 3 + g] = Math.round((g ? good : raised) / SS / SS * 255);
            }
            miss += c < SS * SS;
        }
    fs.writeFileSync(`${dir}/${name}.png`, SL.png({w, h, rgb : o, a : Buffer.alloc(w * h, 255)}));
    fs.writeFileSync(`${dir}/${name}_ok.png`, SL.png({w, h, rgb : ok, a : Buffer.alloc(w * h, 255)}));
    return `${name} ${w}x${h} bez pokrycia ${(miss / w / h * 100).toFixed(1)}%`;
};
inner.sort((a, b) => a[0] - b[0]);
console.log('trojkaty', I.length / 3, 'promien', rad.toFixed(4), 'wysokosc', H.toFixed(4), 'wysokosc/srednica',
    (H / rad / 2).toFixed(3), 'grubosc scianki / srednica', ((1 - inner[inner.length >> 1][0] / rad) / 2).toFixed(3));
console.log(save(wall, 'wall'), '|', save(disc, 'disc'), '|', save(rim, 'rim'));
