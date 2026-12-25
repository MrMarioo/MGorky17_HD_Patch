// node sleeve_patch.js tex.png mesh.after.obj out.png  - T-pose model: replaces patches split by the sleeve-top seam
// with ONE Canadian flag (+X arm) and ONE round unit badge (-X arm), mapped around the sleeve (angle about the arm axis).
const fs = require('fs'), zlib = require('zlib');
const [, , texF, objF, outF] = process.argv;
const src = fs.readFileSync(require.resolve('./obj_preview_tex.js'), 'utf8');
eval(src.slice(src.indexOf('function readPng'), src.indexOf('function load(')));
const t = readPng(texF), W = t.w, H = t.h, ch = t.ch, px = t.px;
const V = [], T = [], F = [];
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
    if (w.some(v => Math.abs(v[0]) < 4.2 || Math.abs(v[0]) > 10))
        continue;
    const [a, b, c] = f.map(q => [T[q[1]][0] * W, (1 - T[q[1]][1]) * H]),
                 den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9)
        continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 2);
         y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) + 2); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 2);
             x <= Math.min(W - 1, Math.max(a[0], b[0], c[0]) + 2); x++) {
            const X = x + .5, Y = y + .5, w1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den,
                  w2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den, w3 = 1 - w1 - w2,
                  m = Math.min(w1, w2, w3), i = y * W + x;
            const inn = m >= -1e-4, h = Math.sqrt(Math.abs(den));
            if (!inn && (own[i] || m * h < -3))
                continue;
            if (inn)
                own[i] = 1;
            for (let k = 0; k < 3; k++)
                P[i * 3 + k] = w1 * w[0][k] + w2 * w[1][k] + w3 * w[2][k];
        }
}
const leaf = [
    [ -90, 2030 ], [ -45, 1167 ], [ -156, 1069 ], [ -1015, 1220 ], [ -899, 900 ], [ -919, 827 ], [ -1860, 65 ],
    [ -1648, -34 ], [ -1614, -113 ], [ -1800, -685 ], [ -1258, -570 ], [ -1185, -608 ], [ -1080, -855 ], [ -657, -401 ],
    [ -546, -458 ], [ -750, -1510 ], [ -423, -1321 ], [ -332, -1348 ], [ 0, -2000 ]
];
const poly =
    leaf.concat(leaf.slice(0, -1).reverse().map(([ x, y ]) => [-x, y])).map(([ x, y ]) => [x / 2400, y / 2400]);
const inside = (x, y) => {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [a, b] = poly[i], [ c, d ] = poly[j];
        if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a)
            r = !r;
    }
    return r;
};
const col = i => [px[i * ch], px[i * ch + 1], px[i * ch + 2]];
for (const sg of [1, -1]) {
    // mark old patch texels: flag = strong red / white, badge = black or light grey
    const pt = [];
    for (let i = 0; i < W * H; i++) {
        if (!own[i] || P[i * 3] * sg < 4.2)
            continue;
        const [r, g, b] = col(i), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (sg > 0 ? (r > 130 && r > g * 2.2 || mn > 140) : (mn > 120 && mx - mn < 40))
            pt.push(i);
    }
    const q = (k, f) => {
        const s = pt.map(k).sort((a, b) => a - b);
        return s[Math.floor(f * (s.length - 1))];
    };
    const x0 = q(i => P[i * 3] * sg, .02), x1 = q(i => P[i * 3] * sg, .98), xc = (x0 + x1) / 2;
    const vs = V.filter(v => v[0] * sg > x0 && v[0] * sg < x1 && v[1] > 16);
    const mid = k => (Math.min(...vs.map(v => v[k])) + Math.max(...vs.map(v => v[k]))) / 2;
    const yc = mid(1), zc = mid(2),
          R = (Math.max(...vs.map(v => v[1])) - Math.min(...vs.map(v => v[1])) + Math.max(...vs.map(v => v[2])) -
                  Math.min(...vs.map(v => v[2]))) /
              4;
    const arc = i => Math.atan2(P[i * 3 + 2] - zc, P[i * 3 + 1] - yc) * R;
    const a0 = q(arc, .02), a1 = q(arc, .98);
    console.log(sg > 0 ? 'flaga' : 'naszywka', pt.length, 'px; x', x0.toFixed(2), x1.toFixed(2), 'luk', a0.toFixed(2),
        a1.toFixed(2), 'R', R.toFixed(2));
    const ac = (a0 + a1) / 2, hh = (x1 - x0) / 2 * 1.06, hw = sg > 0 ? Math.max((a1 - a0) / 2 * 1.04, hh * 1.45) : 0,
          rad = Math.max(hh, (a1 - a0) / 2) * 1.04;
    // leather samples just beyond the patch, for erasing leftovers
    const lea = [];
    for (let i = 0; i < W * H; i++)
        if (own[i]) {
            const x = P[i * 3] * sg;
            if (x > x1 + .35 && x < x1 + 1.2) {
                const c = col(i);
                if (c[0] > c[2] && c[0] < 110)
                    lea.push(c);
            }
        }
    let n = 0, e = 0;
    for (let i = 0; i < W * H; i++) {
        if (isNaN(P[i * 3]) || P[i * 3] * sg < x0 - 1 || P[i * 3] * sg > x1 + 1)
            continue;
        const v = (P[i * 3] * sg - xc), u = arc(i) - ac;
        let c = null;
        const sh = .86 + .14 * Math.sin(i * 12.9898) ** 2;
        if (sg > 0) {
            if (Math.abs(u) < hw && Math.abs(v) < hh) {
                const U = -u / hw, Q = v / hh; // front (+z) = hoist side
                if (Math.abs(U) > .95 || Math.abs(Q) > .93)
                    c = [ 70, 16, 18 ];
                else if (Math.abs(U) > .55)
                    c = [ 176, 24, 30 ];
                else {
                    const k = hh / hw;
                    c = inside(U / k * 1.08, Q * 1.08) ? [ 176, 24, 30 ] : [ 214, 210, 200 ];
                }
            }
        } else {
            const d = Math.hypot(u, v) / rad;
            if (d < 1) {
                const an = Math.atan2(v, u), st = .28 + .42 * Math.pow(Math.abs(Math.cos(2 * an)), 6);
                c = d > .86 ? [ 120, 120, 116 ] : d < st ? [ 196, 196, 190 ] : [ 24, 25, 28 ];
            }
        }
        if (c) {
            for (let k = 0; k < 3; k++)
                px[i * ch + k] = Math.round(c[k] * sh);
            n++;
        } else {
            const [r, g, b] = col(i), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
            if ((r > 95 && r > g * 2 || mn > 95 || (sg < 0 && mx < 34 && Math.hypot(u, v) < rad * 1.5)) && lea.length) {
                const s = lea[(i * 7919) % lea.length];
                for (let k = 0; k < 3; k++)
                    px[i * ch + k] = s[k];
                e++;
            }
        }
    }
    console.log(' namalowano', n, 'wymazano', e);
}
const rgb = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++)
    for (let k = 0; k < 3; k++)
        rgb[i * 3 + k] = px[i * ch + k];
fs.writeFileSync(outF, png(W, H, rgb));
