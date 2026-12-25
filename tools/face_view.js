// node face_view.js model.msh texture.png out.png cx cy cz halfHeight [angles=-0.75,0,0.75] - unlit head renders; writes out.png.json with the camera
const fs = require('fs'), {readChunks, parseObject} = require('./msh_smooth.js'), L = require('./spr_lib.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [mf, tf, out, cx, cy, cz, hh, ks] = process.argv.slice(2), c = [ +cx, +cy, +cz ], H = +hh,
                                    ang = (ks || '-0.75,0,0.75').split(',').map(Number);
const ch = readChunks(fs.readFileSync(mf)), V = [], F = [];
ch.forEach((x, i) => {
    if (x.type === 4) {
        const o = parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw), n = V.length;
        V.push(...o.verts);
        for (const f of o.faces)
            F.push(f.map(k => k + n));
    }
});
const img = readPng(tf), T = img.rgb || img.px, tw = img.w, th = img.h;
if (T.length !== tw * th * 3)
    throw Error('format tekstury');
const SS = 2, W = 512 * SS, HH = 1024 * SS, k = HH / 2 / H, O = Buffer.alloc(1536 * 1024 * 3), mir = {};
ang.forEach((a, q) => {
    const ca = Math.cos(a), sa = Math.sin(a), B = new Float32Array(W * HH).fill(-1e9), C = Buffer.alloc(W * HH * 3, 60);
    const P = V.map(v => {
        const x = v.p[0] - c[0], y = v.p[1] - c[1], z = v.p[2] - c[2];
        return [ W / 2 + (x * ca - z * sa) * k, HH / 2 - y * k, x * sa + z * ca ];
    });
    for (const f of F) {
        const [A, b, d] = f.map(i => P[i]), U = f.map(i => V[i].uv),
                     den = (b[1] - d[1]) * (A[0] - d[0]) + (d[0] - b[0]) * (A[1] - d[1]);
        if (Math.abs(den) < 1e-9)
            continue;
        const x0 = Math.max(0, Math.floor(Math.min(A[0], b[0], d[0]))),
              x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], b[0], d[0]))),
              y0 = Math.max(0, Math.floor(Math.min(A[1], b[1], d[1]))),
              y1 = Math.min(HH - 1, Math.ceil(Math.max(A[1], b[1], d[1])));
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                const r = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den,
                      t = ((d[1] - A[1]) * (x - d[0]) + (A[0] - d[0]) * (y - d[1])) / den, w = 1 - r - t;
                if (r < 0 || t < 0 || w < 0)
                    continue;
                const z = r * A[2] + t * b[2] + w * d[2], i = y * W + x;
                if (z <= B[i])
                    continue;
                B[i] = z;
                const u = (r * U[0][0] + t * U[1][0] + w * U[2][0]) * tw - .5,
                      v = (r * U[0][1] + t * U[1][1] + w * U[2][1]) * th - .5,
                      ux = Math.max(0, Math.min(tw - 2, Math.floor(u))),
                      vy = Math.max(0, Math.min(th - 2, Math.floor(v))), fx = Math.max(0, Math.min(1, u - ux)),
                      fy = Math.max(0, Math.min(1, v - vy)), j = (vy * tw + ux) * 3;
                for (let e = 0; e < 3; e++)
                    C[i * 3 + e] = (T[j + e] * (1 - fx) + T[j + 3 + e] * fx) * (1 - fy) +
                                   (T[j + tw * 3 + e] * (1 - fx) + T[j + tw * 3 + 3 + e] * fx) * fy;
            }
    }
    for (let y = 0; y < 1024; y++)
        for (let x = 0; x < 512; x++)
            for (let e = 0; e < 3; e++) {
                let n = 0;
                for (let yy = 0; yy < SS; yy++)
                    for (let xx = 0; xx < SS; xx++)
                        n += C[((y * SS + yy) * W + x * SS + xx) * 3 + e];
                O[(y * 1536 + q * 512 + x) * 3 + e] = n / SS / SS;
            }
});
fs.writeFileSync(out, L.png({w : 1536, h : 1024, rgb : O, a : Buffer.alloc(1536 * 1024, 255)}));
fs.writeFileSync(out + '.json', JSON.stringify({model : mf, tex : tf, c, H, ang}));
const G = 512, l = new Uint8Array(G * G);
let on = 0;
for (const f of F) {
    const m = [ 0, 1, 2 ].map(e => f.reduce((n, i) => n + V[i].p[e], 0) / 3);
    if (Math.abs(m[1] - c[1]) > H * .6 || m[2] < c[2] || Math.abs(m[0] - c[0]) < .15)
        continue;
    const bit = m[0] > c[0] ? 1 : 2, U = f.map(i => V[i].uv.map(z => z * G)),
          den = (U[1][1] - U[2][1]) * (U[0][0] - U[2][0]) + (U[2][0] - U[1][0]) * (U[0][1] - U[2][1]);
    if (!den)
        continue;
    for (let y = Math.floor(Math.min(...U.map(u => u[1]))); y <= Math.max(...U.map(u => u[1])); y++)
        for (let x = Math.floor(Math.min(...U.map(u => u[0]))); x <= Math.max(...U.map(u => u[0])); x++) {
            const r = ((U[1][1] - U[2][1]) * (x + .5 - U[2][0]) + (U[2][0] - U[1][0]) * (y + .5 - U[2][1])) / den,
                  t = ((U[2][1] - U[0][1]) * (x + .5 - U[2][0]) + (U[0][0] - U[2][0]) * (y + .5 - U[2][1])) / den;
            if (r >= 0 && t >= 0 && r + t <= 1 && x >= 0 && y >= 0 && x < G && y < G)
                l[y * G + x] |= bit;
        }
}
let both = 0;
for (const b of l) {
    if (b)
        on++;
    if (b === 3)
        both++;
}
console.log('tekstura twarzy: pola', on, 'wspolne dla obu stron', both);
