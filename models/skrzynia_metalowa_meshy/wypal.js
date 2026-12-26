// node wypal.js in.glb texture.png out.png shape.json : projects the faces of the Meshy crate onto flat fields of a new texture and measures the panels, the diagonal bars and the rivets; zloz.js builds the clean mesh from them
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), {W, CELL, PAD, BOX, FACES} = require('./uklad.js');
const lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [src, tex, out, shape] = process.argv.slice(2), t = readPng(tex), SS = 2;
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
      I = acc(q.indices);

const img = Buffer.alloc(W * W * 3), S = {}, w = CELL * SS, IN = (CELL - 2 * PAD) * SS;
for (const [name, f] of Object.entries(FACES)) {
    const dot = (A, i) => A[0] * P[i * 3] + A[1] * P[i * 3 + 1] + A[2] * P[i * 3 + 2], wall = !f.D[1];
    const v0 = wall ? -BOX.y1 : -BOX.x, v1 = wall ? -BOX.y0 : BOX.x, im = new Uint8Array(w * w * 3),
          dep = new Float32Array(w * w).fill(-9);
    for (let i = 0; i < I.length; i += 3) {
        const id = [ I[i], I[i + 1], I[i + 2] ], d = id.map(k => dot(f.D, k));
        if (Math.max(...d) < .85)
            continue;
        const x = id.map(k => PAD * SS + (dot(f.U, k) + BOX.x) / 2 / BOX.x * IN - .5),
              y = id.map(k => PAD * SS + (dot(f.V, k) - v0) / (v1 - v0) * IN - .5),
              A = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
        if (Math.abs(A) < 1e-12)
            continue;
        for (let yy = Math.max(0, Math.ceil(Math.min(...y))); yy <= Math.min(w - 1, Math.floor(Math.max(...y))); yy++)
            for (let xx = Math.max(0, Math.ceil(Math.min(...x))); xx <= Math.min(w - 1, Math.floor(Math.max(...x)));
                 xx++) {
                const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / A,
                      c = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / A, e = 1 - a - c;
                if (a < 0 || c < 0 || e < 0)
                    continue;
                const z = a * d[0] + c * d[1] + e * d[2], k = yy * w + xx;
                if (z <= dep[k])
                    continue;
                dep[k] = z;
                const uu = a * T[id[0] * 2] + c * T[id[1] * 2] + e * T[id[2] * 2],
                      vv = a * T[id[0] * 2 + 1] + c * T[id[1] * 2 + 1] + e * T[id[2] * 2 + 1],
                      s = (Math.min(t.h - 1, Math.floor(vv * t.h)) * t.w + Math.min(t.w - 1, Math.floor(uu * t.w))) * 3;
                for (let g = 0; g < 3; g++)
                    im[k * 3 + g] = t.rgb[s + g];
            }
    }
    // outside the crate and in gaps the nearest inner pixel is repeated
    const lim = x => Math.max(PAD * SS + 4, Math.min(w - PAD * SS - 5, x));
    let holes = 0;
    for (let y = 0; y < CELL; y++)
        for (let x = 0; x < CELL; x++) {
            const s = [ 0, 0, 0 ];
            for (let e = 0; e < SS * SS; e++) {
                let k = lim(y * SS + (e / SS | 0)) * w + lim(x * SS + e % SS);
                if (dep[k] < -8)
                    holes++;
                for (let r = 1; dep[k] < -8 && r < 40; r++)
                    for (const n of [k + r, k - r, k + r * w, k - r * w])
                        if (dep[n] > -8)
                            k = n;
                for (let g = 0; g < 3; g++)
                    s[g] += im[k * 3 + g];
            }
            for (let g = 0; g < 3; g++)
                img[((f.at[1] * CELL + y) * W + f.at[0] * CELL + x) * 3 + g] = Math.round(s[g] / SS / SS);
        }
    // measurements in 0..1 across the face
    const at = (x, y) => dep[Math.round(PAD * SS + y * IN) * w + Math.round(PAD * SS + x * IN)],
          med = l => Float64Array.from(l).sort()[l.length >> 1], N = 900;
    const edge = (g, a, b2, lvl) => {
        const l = [];
        for (let k = 0; k < 60; k++) {
            const e = .3 + k * .4 / 60;
            for (let i = 0; i < N; i++) {
                const p = a + (b2 - a) * i / N;
                if (g(p, e) * (wall ? -1 : 1) > lvl * (wall ? -1 : 1)) {
                    l.push(p);
                    break;
                }
            }
        }
        return med(l);
    };
    const lvl = wall ? .918 : .926, panel = [
        edge((p, e) => at(p, e), .02, .3, lvl), edge((p, e) => at(p, e), .98, .7, lvl),
        edge((p, e) => at(e, p), .02, .3, lvl), edge((p, e) => at(e, p), .98, .7, lvl)
    ];
    const bars = [];
    if (wall)
        for (const s of [1, -1]) {
            const L = [];
            for (let k = 0; k < 200; k++) {
                const x = .13 + .74 * k / 200;
                if (Math.abs(x - .5) < .06)
                    continue;
                const m = (panel[2] + panel[3]) / 2,
                      y0 = m + s * (x - .5) * (panel[3] - panel[2]) / (panel[1] - panel[0]);
                let sw = 0, sy = 0;
                for (let e = -50; e <= 50; e++) {
                    const y = y0 + e * .001, h = Math.max(0, at(x, y) - .925);
                    sw += h;
                    sy += h * y;
                }
                if (sw > .02)
                    L.push([ x, sy / sw ]);
            }
            const mx = L.reduce((a, p) => a + p[0], 0) / L.length, my = L.reduce((a, p) => a + p[1], 0) / L.length,
                  k = L.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) /
                      L.reduce((a, p) => a + (p[0] - mx) ** 2, 0),
                  err = Math.max(...L.map(p => Math.abs(p[1] - my - k * (p[0] - mx))));
            const Y = x => my + k * (x - mx);
            let x0 = .5, x1 = .5;
            while (at(x0, Y(x0)) > .92 && x0 > panel[0])
                x0 -= .001;
            while (at(x1, Y(x1)) > .92 && x1 < panel[1])
                x1 += .001;
            bars.push({a : [ x0, Y(x0) ], b : [ x1, Y(x1) ], err});
        }
    const rivets = [], seen = new Uint8Array(w * w);
    if (wall)
        for (let y = PAD * SS; y < w - PAD * SS; y++)
            for (let x = PAD * SS; x < w - PAD * SS; x++) {
                const isR = (x, y) => {
                    const u = (x - PAD * SS) / IN, v = (y - PAD * SS) / IN;
                    return (u < panel[0] - .008 || u > panel[1] + .008 || v < panel[2] - .008 || v > panel[3] + .008) &&
                           u > 0 && v > 0 && u < 1 && v < 1 && dep[y * w + x] > .9405;
                };
                if (seen[y * w + x] || !isR(x, y))
                    continue;
                const st = [ [ x, y ] ], l = [];
                seen[y * w + x] = 1;
                while (st.length) {
                    const p = st.pop();
                    l.push(p);
                    for (const [dx, dy] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                        const e = [ p[0] + dx, p[1] + dy ], k = e[1] * w + e[0];
                        if (!seen[k] && isR(...e)) {
                            seen[k] = 1;
                            st.push(e);
                        }
                    }
                }
                const lo = [ 0, 1 ].map(e => l.reduce((r, p) => Math.min(r, p[e]), 1e9)),
                      hi = [ 0, 1 ].map(e => l.reduce((r, p) => Math.max(r, p[e]), 0)),
                      sz = hi.map((x, e) => x - lo[e]);
                if (Math.min(...sz) > 16 && Math.max(...sz) < 60)
                    rivets.push({
                        x : ((lo[0] + hi[0]) / 2 - PAD * SS) / IN,
                        y : ((lo[1] + hi[1]) / 2 - PAD * SS) / IN,
                        r : (sz[0] + sz[1]) / 4 / IN
                    });
            }
    S[name] = {panel, bars, rivets};
    console.log(name, 'dziury', holes, 'panel', panel.map(x => x.toFixed(3)).join(' '), 'listwy',
        bars.map(b => [...b.a, ...b.b].map(x => x.toFixed(3)).join('/') + ' blad ' + b.err.toFixed(4)).join(' | '),
        'nity', rivets.length, rivets.map(r => [r.x, r.y, r.r].map(x => x.toFixed(3)).join('/')).join(' '));
}
fs.writeFileSync(shape, JSON.stringify(S));
fs.writeFileSync(out, SL.png({w : W, h : W, rgb : img, a : Buffer.alloc(W * W, 255)}));
