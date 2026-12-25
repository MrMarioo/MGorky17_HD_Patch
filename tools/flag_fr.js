// node flag_fr.js tex.png mesh.after.obj out.png - arms-down model: repaints the flag patch on both upper arms as a French flag
// (blue, white, red from left to right as seen by someone looking at the sleeve).
const fs = require('fs'), zlib = require('zlib');
const [, , texF, objF, outF] = process.argv;
const src = fs.readFileSync(require.resolve('./obj_preview_tex.js'), 'utf8');
eval(src.slice(src.indexOf('function readPng'), src.indexOf('function load(')));
const t = readPng(texF), W = t.w, H = t.h, ch = t.ch, px = t.px, V = [], T = [], F = [];
for (const l of fs.readFileSync(objF, 'utf8').split('\n')) {
    const s = l.trim().split(/\s+/);
    if (s[0] === 'v')
        V.push(s.slice(1).map(Number));
    else if (s[0] === 'vt')
        T.push(s.slice(1).map(Number));
    else if (s[0] === 'f')
        F.push(s.slice(1).map(q => q.split('/').map(x => parseInt(x) - 1)));
}
const P = new Float32Array(W * H * 3).fill(NaN), own = new Uint8Array(W * H);
for (const f of F) {
    const w = f.map(q => V[q[0]]);
    if (w.some(v => Math.abs(v[0]) < 2.8 || v[1] < 7 || v[1] > 14))
        continue;
    const [a, b, c] = f.map(q => [T[q[1]][0] * W, (1 - T[q[1]][1]) * H]),
                 den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9)
        continue;
    const h = Math.sqrt(Math.abs(den));
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 2);
         y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) + 2); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 2);
             x <= Math.min(W - 1, Math.max(a[0], b[0], c[0]) + 2); x++) {
            const X = x + .5, Y = y + .5, w1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den,
                  w2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den, w3 = 1 - w1 - w2,
                  m = Math.min(w1, w2, w3), i = y * W + x, inn = m >= -1e-4;
            if (!inn && (own[i] || m * h < -3))
                continue;
            if (inn)
                own[i] = 1;
            for (let k = 0; k < 3; k++)
                P[i * 3 + k] = w1 * w[0][k] + w2 * w[1][k] + w3 * w[2][k];
        }
}
for (const sg of [1, -1]) {
    const dx = .32, dy = -.947, pt = [], S = i => P[i * 3] * sg * dx + P[i * 3 + 1] * dy,
          O = i => P[i * 3] * sg * -dy + P[i * 3 + 1] * dx; // S along the arm, O outward
    for (let i = 0; i < W * H; i++) {
        if (!own[i] || P[i * 3] * sg < 2.8)
            continue;
        const r = px[i * ch], g = px[i * ch + 1], b = px[i * ch + 2];
        if ((r > 120 && r > g * 2.2 && r > b * 1.8) || (b > 70 && b > r * 1.35 && b > g * 1.1) ||
            (Math.min(r, g, b) > 135 && Math.max(r, g, b) - Math.min(r, g, b) < 45))
            pt.push(i);
    }
    const q = (f, k) => {
        const s = pt.map(f).sort((a, b) => a - b);
        return s[Math.floor(k * (s.length - 1))];
    }, Z = i => P[i * 3 + 2];
    const s0 = q(S, .01) - .05, s1 = q(S, .99) + .05, z0 = q(Z, .005) - .05, z1 = q(Z, .995) + .05,
          o0 = q(O, .01) - .35;
    let n = 0;
    for (let i = 0; i < W * H; i++) {
        if (isNaN(P[i * 3]) || P[i * 3] * sg < 2.8)
            continue;
        const s = S(i), z = Z(i);
        if (s < s0 || s > s1 || z < z0 || z > z1 || O(i) < o0)
            continue;
        let u = (z1 - z) / (z1 - z0);
        if (sg < 0)
            u = 1 - u;
        const e = Math.min(u, 1 - u) < .03 || Math.min(s - s0, s1 - s) / (s1 - s0) < .05,
              c = e           ? [ 60, 50, 40 ]
                  : u < 1 / 3 ? [ 34, 58, 140 ]
                  : u < 2 / 3 ? [ 212, 208, 198 ]
                              : [ 176, 28, 34 ],
              k = .88 + .12 * Math.sin(i * 12.9898) ** 2;
        for (let j = 0; j < 3; j++)
            px[i * ch + j] = Math.round(c[j] * k);
        n++;
    }
    console.log(sg > 0 ? 'lewe ramie' : 'prawe ramie', 'znalezione', pt.length, 'namalowane', n, 'wzdluz',
        s0.toFixed(2), s1.toFixed(2), 'z', z0.toFixed(2), z1.toFixed(2));
}
const rgb = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++)
    for (let k = 0; k < 3; k++)
        rgb[i * 3 + k] = px[i * ch + k];
fs.writeFileSync(outF, png(W, H, rgb));
