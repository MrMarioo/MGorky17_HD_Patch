// node view.js out.png WIDTH HEIGHT "model.msh,texture.png,yaw,pitch,zoom,x,y,z|..." [COLUMNS] : one cell per entry, normals averaged as in the game, faces seen from behind are left out (BACK=1 paints them magenta and counts them); model and texture may be lists joined with +, a .json model comes from crew.js
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readPng, writePng} = require('./lib.js');
const [out, width, height, list, columns] = process.argv.slice(2), CW = +width, CH = +height, SS = 2, w = CW * SS,
                                 h = CH * SS;
const cells = list.split('|').map(x => x.split(',')), COLS = +columns || cells.length,
      ROWS = Math.ceil(cells.length / COLS);
const px = Buffer.alloc(CW * COLS * CH * ROWS * 3), files = new Map(),
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const once = (f, load) => files.get(f) || files.set(f, load(f)).get(f);
const sub = (a, b) => a.map((x, k) => x - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(x => x / l);
};
const load = f => (f.endsWith('.json') ? JSON.parse(fs.readFileSync(f)) : A.load(f)).map(o => {
    const N = new Map(), key = v => v.p.map(x => Math.fround(x)).join();
    for (const t of o.faces) {
        const [a, b, c] = t.map(i => o.verts[i].p), n = unit(cross(sub(b, a), sub(c, a)));
        for (const i of t) {
            const k = key(o.verts[i]), s = N.get(k) || [ 0, 0, 0 ];
            N.set(k, s.map((x, e) => x + n[e]));
        }
    }
    return {faces : o.faces, verts : o.verts.map(v => ({p : v.p, uv : v.uv, n : unit(N.get(key(v)) || [ 0, 1, 0 ])}))};
});
const sample = (t, u, v) => {
    const x = (u - Math.floor(u)) * t.w - .5, y = (v - Math.floor(v)) * t.h - .5, i = Math.floor(x), j = Math.floor(y),
          a = x - i, b = y - j;
    const at = (p, q, k) => t.rgb[((q + t.h) % t.h * t.w + (p + t.w) % t.w) * 3 + k];
    return [ 0, 1, 2 ].map(k => (at(i, j, k) * (1 - a) + at(i + 1, j, k) * a) * (1 - b) +
                                (at(i, j + 1, k) * (1 - a) + at(i + 1, j + 1, k) * a) * b);
};
cells.forEach(([ model, texture, yaw, pitch, zoom, cx, cy, cz ], cell) => {
    const pictures = texture.split('+').map(f => once(f, readPng)), y = +yaw, e = +pitch, z = +zoom * SS,
          mid = [ +cx, +cy, +cz ];
    const O = model.split('+').flatMap((f, i) => once(f, load).map(o => ({...o, t : pictures[i]})));
    const F = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
          X = [ Math.cos(y), 0, -Math.sin(y) ], U = cross(F, X);
    const light = unit(X.map((x, k) => -.55 * x + .6 * U[k] + .6 * F[k])), depth = new Float32Array(w * h).fill(-1e9),
          im = new Float32Array(w * h * 3).fill(52);
    let behind = 0, seen = 0;
    const back = new Uint8Array(w * h);
    for (const o of O) {
        const P = o.verts.map(v => {
            const p = sub(v.p, mid);
            return [ w / 2 + dot(p, X) * z, h / 2 - dot(p, U) * z, dot(p, F) ];
        });
        for (const f of o.faces) {
            const [a, b, c] = f.map(i => P[i]), V = f.map(i => o.verts[i]),
                         D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
            const away = D > 0;
            if (Math.abs(D) < 1e-9 || (away && !process.env.BACK))
                continue;
            for (let yy = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
                 yy <= Math.min(h - 1, Math.max(a[1], b[1], c[1])); yy++)
                for (let xx = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
                     xx <= Math.min(w - 1, Math.max(a[0], b[0], c[0])); xx++) {
                    const i = ((b[1] - c[1]) * (xx - c[0]) + (c[0] - b[0]) * (yy - c[1])) / D,
                          j = ((c[1] - a[1]) * (xx - c[0]) + (a[0] - c[0]) * (yy - c[1])) / D, k = 1 - i - j;
                    if (i < 0 || j < 0 || k < 0)
                        continue;
                    const Z = i * a[2] + j * b[2] + k * c[2], at = yy * w + xx;
                    if (Z <= depth[at])
                        continue;
                    depth[at] = Z;
                    back[at] = away;
                    const n = unit([ 0, 1, 2 ].map(q => i * V[0].n[q] + j * V[1].n[q] + k * V[2].n[q])),
                          s = .42 + .72 * Math.max(0, dot(n, light));
                    const q = away ? [ 255, 0, 255 ]
                                   : sample(o.t, i * V[0].uv[0] + j * V[1].uv[0] + k * V[2].uv[0],
                                         i * V[0].uv[1] + j * V[1].uv[1] + k * V[2].uv[1]);
                    for (let g = 0; g < 3; g++)
                        im[at * 3 + g] = process.env.GRAY ? 200 * s : Math.min(255, 255 * (q[g] / 255) ** .85 * s);
                }
        }
    }
    if (process.env.BACK) {
        depth.forEach((d, i) => {
            seen += d > -1e8;
            behind += back[i];
        });
        console.log('kat', yaw, pitch, 'piksele modelu', seen, 'widziane od tylu', behind);
    }
    const ox = cell % COLS * CW, oy = (cell / COLS | 0) * CH;
    for (let yy = 0; yy < CH; yy++)
        for (let xx = 0; xx < CW; xx++)
            for (let g = 0; g < 3; g++) {
                let s = 0;
                for (let q = 0; q < SS * SS; q++)
                    s += im[((yy * SS + (q / SS | 0)) * w + xx * SS + q % SS) * 3 + g];
                px[((oy + yy) * CW * COLS + ox + xx) * 3 + g] = s / SS / SS;
            }
});
writePng(out, CW * COLS, CH * ROWS, px);
