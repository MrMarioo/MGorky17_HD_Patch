const fs = require('fs'), L = require('../../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [mf, tf, sf, out, pv, ry = '0', gain = '1'] = process.argv.slice(2), K = 3, SS = 4;
const V = [], T = [], F = [];
for (const l of fs.readFileSync(mf, 'utf8').split('\n')) {
    const a = l.split(/\s+/);
    if (a[0] === 'v')
        V.push(a.slice(1, 4).map(Number));
    else if (a[0] === 'vt')
        T.push(a.slice(1, 3).map(Number));
    else if (a[0] === 'f')
        F.push(a.slice(1, 4).map(x => x.split('/').slice(0, 2).map(n => n - 1)));
}
const t = readPng(tf), c = Math.cos(ry * Math.PI / 180), q = Math.sin(ry * Math.PI / 180),
      P = V.map(([ x, y, z ]) => [x * c + z * q, y, -x * q + z * c]);
let lo = [ 1e9, 1e9 ], hi = [ -1e9, -1e9 ];
for (const p of P)
    for (let k = 0; k < 2; k++) {
        lo[k] = Math.min(lo[k], p[k]);
        hi[k] = Math.max(hi[k], p[k]);
    }
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], N = new Map(),
      key = i => V[i].map(x => x.toFixed(4)).join();
for (const f of F) {
    const [a, b, d] = f.map(g => P[g[0]]), n = cr(b.map((x, i) => x - a[i]), d.map((x, i) => x - a[i]));
    for (const g of f) {
        const k = key(g[0]), m = N.get(k) || [ 0, 0, 0 ];
        N.set(k, m.map((x, i) => x + n[i]));
    }
}
const li = [ -.25, .75, .6 ], ll = Math.hypot(...li), sh = V.map((_, i) => {
    const n = N.get(key(i)) || [ 0, 0, 1 ], l = Math.hypot(...n) || 1,
          d = (n[0] * li[0] + n[1] * li[1] + n[2] * li[2]) / ll / l, h = Math.max(0, (n[1] * .6 + n[2] * .8) / l);
    return [ .42 + .75 * Math.max(0, d), .10 * Math.pow(h, 24) ];
});
const spr = fs.readFileSync(sf), S = L.read(spr), parts = [ Buffer.from('HDI1'), Buffer.alloc(4), spr.subarray(0, 32) ];
parts[1].writeUInt32LE(S.fr.length);
const prev = [];
for (const f of S.fr) {
    const m = L.img(f);
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < m.h; y++)
        for (let x = 0; x < m.w; x++)
            if (m.a[y * m.w + x]) {
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x + 1);
                y0 = Math.min(y0, y);
                y1 = Math.max(y1, y + 1);
            }
    const W = m.w * K * SS, H = m.h * K * SS,
          z = Math.min((x1 - x0) / (hi[0] - lo[0]), (y1 - y0) / (hi[1] - lo[1])) * K * SS, cx = (x0 + x1) / 2 * K * SS,
          cy = (y0 + y1) / 2 * K * SS, B = new Float32Array(W * H).fill(-1e9), C = new Float32Array(W * H * 3),
          mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2,
          Q = P.map(p => [cx + (p[0] - mx) * z, cy - (p[1] - my) * z, p[2]]);
    for (const g of F) {
        const [a, b, d] = g.map(i => Q[i[0]]), u = g.map(i => T[i[1]]), r = g.map(i => sh[i[0]]),
                     D = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]);
        if (Math.abs(D) < 1e-9)
            continue;
        for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1])));
             y <= Math.min(H - 1, Math.max(a[1], b[1], d[1])); y++)
            for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0])));
                 x <= Math.min(W - 1, Math.max(a[0], b[0], d[0])); x++) {
                const p = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / D,
                      v = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / D, w = 1 - p - v;
                if (p < 0 || v < 0 || w < 0)
                    continue;
                const e = p * a[2] + v * b[2] + w * d[2], i = y * W + x;
                if (e <= B[i])
                    continue;
                B[i] = e;
                const cl = n => Math.max(0, Math.min(.9999, n)),
                      k = (Math.floor(cl(1 - (p * u[0][1] + v * u[1][1] + w * u[2][1])) * t.h) * t.w +
                              Math.floor(cl(p * u[0][0] + v * u[1][0] + w * u[2][0]) * t.w)) *
                          3,
                      l = (p * r[0][0] + v * r[1][0] + w * r[2][0]) * gain,
                      sp = (p * r[0][1] + v * r[1][1] + w * r[2][1]) * 255;
                for (let h = 0; h < 3; h++)
                    C[i * 3 + h] = t.rgb[k + h] * l + sp;
            }
    }
    const w = m.w * K, h = m.h * K, o = Buffer.alloc(w * h * 4);
    let sa = 0, na = 0;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            let n = 0, g = [ 0, 0, 0 ];
            for (let j = 0; j < SS; j++)
                for (let i = 0; i < SS; i++) {
                    const k = (y * SS + j) * W + x * SS + i;
                    if (B[k] > -1e8) {
                        n++;
                        for (let e = 0; e < 3; e++)
                            g[e] += C[k * 3 + e];
                    }
                }
            if (!n)
                continue;
            const i = (y * w + x) * 4;
            for (let e = 0; e < 3; e++)
                o[i + 2 - e] = Math.min(255, g[e] / n);
            o[i + 3] = Math.round(n * 255 / SS / SS);
            sa += (g[0] + g[1] + g[2]) / 3 / n;
            na++;
        }
    let sm = 0, nm = 0;
    for (let i = 0; i < m.w * m.h; i++)
        if (m.a[i]) {
            sm += (m.rgb[i * 3] + m.rgb[i * 3 + 1] + m.rgb[i * 3 + 2]) / 3;
            nm++;
        }
    console.log(`klatka ${m.w}x${m.h}: obrys ${x0},${y0}..${x1},${y1} jasnosc mala ${(sm / nm).toFixed(0)} ostra ${
        (sa / na).toFixed(0)}`);
    for (let r = 0; r < 2; r++)
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const i = (y * w + x) * 4;
                if (o[i + 3])
                    continue;
                let g = [ 0, 0, 0 ], n = 0;
                for (let dy = -1; dy < 2; dy++)
                    for (let dx = -1; dx < 2; dx++) {
                        const X = x + dx, Y = y + dy;
                        if (X < 0 || Y < 0 || X >= w || Y >= h)
                            continue;
                        const j = (Y * w + X) * 4;
                        if (o[j + 3] > 0) {
                            for (let e = 0; e < 3; e++)
                                g[e] += o[j + e];
                            n++;
                        }
                    }
                if (n && r === 0)
                    for (let e = 0; e < 3; e++)
                        o[i + e] = g[e] / n;
            }
    const hd = Buffer.alloc(12);
    hd.writeUInt32LE(m.w);
    hd.writeUInt32LE(m.h, 4);
    hd.writeUInt32LE(K, 8);
    parts.push(hd, o);
    prev.push([ m, o ]);
}
fs.writeFileSync(out, Buffer.concat(parts));
const PW = prev.reduce((a, [ m ]) => a + m.w * K + 20, 0), PH = Math.max(...prev.map(([ m ]) => m.h)) * K * 2 + 30,
      R = Buffer.alloc(PW * PH * 3, 62);
let X = 10;
for (const [m, o] of prev) {
    for (let y = 0; y < m.h * K; y++)
        for (let x = 0; x < m.w * K; x++) {
            const i = (y / K | 0) * m.w + (x / K | 0);
            if (m.a[i])
                m.rgb.copy(R, ((y + 10) * PW + X + x) * 3, i * 3, i * 3 + 3);
            const j = (y * m.w * K + x) * 4, k = ((y + PH / 2 + 5 | 0) * PW + X + x) * 3, a = o[j + 3] / 255;
            for (let e = 0; e < 3; e++)
                R[k + e] = R[k + e] * (1 - a) + o[j + 2 - e] * a;
        }
    X += m.w * K + 20;
}
fs.writeFileSync(pv, L.png({w : PW, h : PH, rgb : R, a : Buffer.alloc(PW * PH, 255)}));
