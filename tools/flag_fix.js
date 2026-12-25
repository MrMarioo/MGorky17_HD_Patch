// node flag_fix.js tex.png mesh.obj out.png [--dump mask.png]
// finds strongly red patches on the texture and paints the upper half (by 3D height on the model) white -> Polish flag
const fs = require('fs'), zlib = require('zlib');
const [, , texF, objF, outF] = process.argv;
const src = fs.readFileSync(require.resolve('./obj_preview_tex.js'), 'utf8');
eval(src.slice(src.indexOf('function readPng'), src.indexOf('function load('))); // readPng, png
const t = readPng(texF), W = t.w, H = t.h, ch = t.ch, px = t.px;
const red = i => {
    const r = px[i * ch], g = px[i * ch + 1], b = px[i * ch + 2];
    return r > 110 && r > g * 1.9 && r > b * 1.9;
};
// texel -> world y via mesh UV triangles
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
const Y = new Float32Array(W * H).fill(NaN);
for (const f of F) {
    const uv = f.map(q => [T[q[1]][0] * W, (1 - T[q[1]][1]) * H]), y = f.map(q => V[q[0]][1]);
    const x0 = Math.max(0, Math.floor(Math.min(...uv.map(p => p[0])))),
          x1 = Math.min(W - 1, Math.ceil(Math.max(...uv.map(p => p[0])))),
          y0 = Math.max(0, Math.floor(Math.min(...uv.map(p => p[1])))),
          y1 = Math.min(H - 1, Math.ceil(Math.max(...uv.map(p => p[1]))));
    if ((x1 - x0) * (y1 - y0) > 40000)
        continue;
    const [a, b, c] = uv, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9)
        continue;
    for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
            const X = xx + .5, YY = yy + .5, w1 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (YY - c[1])) / den,
                  w2 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (YY - c[1])) / den, w3 = 1 - w1 - w2;
            if (w1 < -.01 || w2 < -.01 || w3 < -.01)
                continue;
            if (red(yy * W + xx))
                Y[yy * W + xx] = w1 * y[0] + w2 * y[1] + w3 * y[2];
        }
}
// connected red components
const lab = new Int32Array(W * H).fill(-1), comps = [];
for (let i = 0; i < W * H; i++) {
    if (lab[i] >= 0 || !red(i))
        continue;
    const st = [ i ], m = [];
    lab[i] = comps.length;
    while (st.length) {
        const p = st.pop();
        m.push(p);
        const x = p % W, y = (p / W) | 0;
        for (const [dx, dy] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H)
                continue;
            const q = ny * W + nx;
            if (lab[q] < 0 && red(q)) {
                lab[q] = comps.length;
                st.push(q);
            }
        }
    }
    comps.push(m);
}
let painted = 0;
for (const m of comps) {
    if (m.length < 150)
        continue;
    const ys = m.map(p => Y[p]).filter(v => !isNaN(v)).sort((a, b) => a - b);
    if (ys.length < m.length * 0.5) {
        console.log('pomijam plame', m.length, '(nie na modelu)');
        continue;
    }
    const mid = ys[ys.length >> 1];
    let n = 0;
    for (const p of m) {
        if (isNaN(Y[p]) || Y[p] < mid)
            continue;
        const r = px[p * ch], sh = Math.min(1, r / 200);
        for (let k = 0; k < 3; k++)
            px[p * ch + k] = Math.round(235 * sh + 10);
        n++;
    }
    painted += n;
    console.log(`plama ${m.length} px, wysokosc ${ys[0].toFixed(1)}..${ys.at(-1).toFixed(1)} -> bialych ${n}`);
}
const rgb = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++)
    for (let k = 0; k < 3; k++)
        rgb[i * 3 + k] = px[i * ch + k];
fs.writeFileSync(outF, png(W, H, rgb));
console.log('zapisano', outF, 'przemalowano', painted);
