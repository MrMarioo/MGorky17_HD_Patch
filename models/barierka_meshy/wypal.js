// node wypal.js in.glb texture.png out.png shape.json [DEPTH_DIR] : projects every wall of the Meshy barrier onto its field of the new texture and measures the rivets for zloz.js
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), {W, PAD, FIELDS, across} = require('./uklad.js');
const lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [src, tex, out, shape, debug] = process.argv.slice(2), t = readPng(tex), SS = 3;
const b = fs.readFileSync(src), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type];
    const C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
    if (v.byteStride && v.byteStride !== n * C.BYTES_PER_ELEMENT)
        throw Error('przeplatany bufor');
    const p = B0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(b.buffer.slice(b.byteOffset + p, b.byteOffset + p + a.count * n * C.BYTES_PER_ELEMENT));
};
if (j.meshes.length > 1 || j.meshes[0].primitives.length > 1 ||
    j.nodes.some(
        n => n.rotation || n.scale || n.translation || (n.matrix && n.matrix.some((x, i) => x !== (i % 5 ? 0 : 1)))))
    throw Error('wiecej niz jedna siatka albo przeksztalcenie w wezle');
const q = j.meshes[0].primitives[0], P = acc(q.attributes.POSITION), T = acc(q.attributes.TEXCOORD_0);
const I = acc(q.indices);

// boxes of the same parts in the Meshy file; depth of the post is that of its walls, without rivets
const SRC = {
    0 : [ [ .6683, .7818 ], [ -.517, .366 ], [ -.0281, .0256 ] ],
    3 : [ [ -.7823, -.6688 ], [ -.517, .366 ], [ -.0281, .0256 ] ],
    1 : [ [ -.8405, -.6144 ], [ -.583, -.5175 ], [ -.268, .2677 ] ],
    2 : [ [ .6141, .8387 ], [ -.583, -.5175 ], [ -.268, .2677 ] ],
    4 : [ [ -.952, .951 ], [ .3665, .5818 ], [ -.0334, .0317 ] ]
};
// Removes the regular dots (5 to 8 px) that Meshy puts on every surface: a rolling guidance filter drops everything
// smaller than SIG and then restores the outlines of the larger shapes; KEEP of the removed detail comes back.
const SIG = 3.2, RANGE = 20, ROUNDS = 3, KEEP = .25;
const unweave = (m, w, h) => {
    const R = Math.ceil(SIG * 2), near = [];
    for (let y = -R; y <= R; y++)
        for (let x = -R; x <= R; x++)
            near.push([ x, y, Math.exp(-(x * x + y * y) / 2 / SIG / SIG) ]);
    let guide = new Float32Array(m.length);
    for (let n = 0; n <= ROUNDS; n++) {
        const o = new Float32Array(m.length);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const k = (y * w + x) * 3;
                let sw = 0, r = 0, g = 0, b = 0;
                for (const [dx, dy, ws] of near) {
                    const q = (Math.max(0, Math.min(h - 1, y + dy)) * w + Math.max(0, Math.min(w - 1, x + dx))) * 3;
                    const d = (guide[q] - guide[k]) ** 2 + (guide[q + 1] - guide[k + 1]) ** 2 +
                              (guide[q + 2] - guide[k + 2]) ** 2;
                    const e = ws * Math.exp(-d / 6 / RANGE / RANGE);
                    sw += e;
                    r += m[q] * e;
                    g += m[q + 1] * e;
                    b += m[q + 2] * e;
                }
                o[k] = r / sw;
                o[k + 1] = g / sw;
                o[k + 2] = b / sw;
            }
        guide = o;
    }
    return guide.map((x, i) => x + KEEP * (m[i] - x));
};
// centres of the painted rivets on a wall, in 0..1: bright grey discs away from the edges
const heads = (m, w, h) => {
    const seen = new Uint8Array(w * h), r = [];
    const grey = k => {
        const p = [ m[k * 3], m[k * 3 + 1], m[k * 3 + 2] ];
        return Math.min(...p) > 88 && Math.max(...p) - Math.min(...p) < 45;
    };
    for (let i = 0; i < w * h; i++) {
        if (seen[i] || !grey(i))
            continue;
        const st = [ i ], x = [ w, 0 ], y = [ h, 0 ];
        let n = 0;
        seen[i] = 1;
        while (st.length) {
            const k = st.pop(), px = k % w, py = k / w | 0;
            n++;
            x[0] = Math.min(x[0], px);
            x[1] = Math.max(x[1], px);
            y[0] = Math.min(y[0], py);
            y[1] = Math.max(y[1], py);
            for (const e of [px + 1 < w ? 1 : 0, px ? -1 : 0, w, -w])
                if (k + e >= 0 && k + e < w * h && !seen[k + e] && grey(k + e)) {
                    seen[k + e] = 1;
                    st.push(k + e);
                }
        }
        const dx = x[1] - x[0], dy = y[1] - y[0];
        if (dx > 20 && dy > 40 && dy < 90 && n > .45 * dx * dy)
            r.push([ (x[0] + x[1] + 1) / 2 / w, (y[0] + y[1] + 1) / 2 / h, dx / 2, dy / 2 ]);
    }
    return r;
};
const NEAR = .035, img = Buffer.alloc(W * W * 3), rivets = {}, walls = {}, EDGE = 4;
for (const f of Object.values(FIELDS)) {
    const box = SRC[f.part].map(x => x.slice());
    if (f.half)
        box[0][f.half === 'L' ? 1 : 0] = 0;
    const cw = Math.round(f.w), ch = Math.round(f.h), w = cw * SS, h = ch * SS, im = new Uint8Array(w * h * 3);
    const dep = new Float32Array(w * h).fill(-9), full = SRC[f.part];
    for (let i = 0; i < I.length; i += 3) {
        const p = [ 0, 1, 2 ].map(k => [0, 1, 2].map(c => P[I[i + k] * 3 + c]));
        if (full.some((r, c) => {
                const m = (p[0][c] + p[1][c] + p[2][c]) / 3;
                return m < r[0] - NEAR || m > r[1] + NEAR;
            }))
            continue;
        const x = p.map(v => across(box, f.U, v) * w - .5), y = p.map(v => across(box, f.V, v) * h - .5);
        const d = p.map(v => v[f.N[0]] * f.N[1]);
        const A = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
        if (Math.abs(A) < 1e-12)
            continue;
        const id = [ I[i], I[i + 1], I[i + 2] ];
        for (let yy = Math.max(0, Math.ceil(Math.min(...y))); yy <= Math.min(h - 1, Math.floor(Math.max(...y))); yy++)
            for (let xx = Math.max(0, Math.ceil(Math.min(...x))); xx <= Math.min(w - 1, Math.floor(Math.max(...x)));
                 xx++) {
                const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / A;
                const c = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / A, e = 1 - a - c;
                if (a < 0 || c < 0 || e < 0)
                    continue;
                const z = a * d[0] + c * d[1] + e * d[2], k = yy * w + xx;
                if (z <= dep[k])
                    continue;
                dep[k] = z;
                const uu = a * T[id[0] * 2] + c * T[id[1] * 2] + e * T[id[2] * 2];
                const vv = a * T[id[0] * 2 + 1] + c * T[id[1] * 2 + 1] + e * T[id[2] * 2 + 1];
                const s = (Math.min(t.h - 1, Math.floor(vv * t.h)) * t.w + Math.min(t.w - 1, Math.floor(uu * t.w))) * 3;
                for (let g = 0; g < 3; g++)
                    im[k * 3 + g] = t.rgb[s + g];
            }
    }
    let holes = 0;
    const at = (x, y) => {
        const k = Math.max(EDGE, Math.min(h - 1 - EDGE, y)) * w + Math.max(EDGE, Math.min(w - 1 - EDGE, x));
        if (dep[k] > -8)
            return k;
        holes++;
        for (let r = 1; r < 60; r++)
            for (const n of [k + r, k - r, k + r * w, k - r * w])
                if (dep[n] > -8)
                    return n;
        return k;
    };
    const flat = new Float32Array(cw * ch * 3);
    for (let y = 0; y < ch; y++)
        for (let x = 0; x < cw; x++)
            for (let e = 0; e < SS * SS; e++) {
                const k = at(x * SS + e % SS, y * SS + (e / SS | 0));
                for (let g = 0; g < 3; g++)
                    flat[(y * cw + x) * 3 + g] += im[k * 3 + g] / SS / SS;
            }
    const clean = unweave(flat, cw, ch);
    walls[f.name] = clean;
    if (f.kind === 'post')
        rivets[f.name] = heads(clean, cw, ch);
    if (debug) {
        const base = SRC[f.part][f.N[0]][f.N[1] > 0 ? 1 : 0] * f.N[1], g = Buffer.alloc(w * h * 3);
        for (let k = 0; k < w * h; k++)
            g.fill(Math.max(0, Math.min(255, 60 + (dep[k] - base) * 4500)), k * 3, k * 3 + 3);
        fs.writeFileSync(`${debug}/d_${f.name}.png`, SL.png({w, h, rgb : g, a : Buffer.alloc(w * h, 255)}));
    }
    console.log(f.name, cw, ch, 'dziury', (holes / cw / ch / SS / SS * 100).toFixed(2) + '%',
        (rivets[f.name] || []).map(r => r.map(x => x.toFixed(3)).join('/')).join(' '));
}
// The paint low on the outer sides is chopped into a grid; the inner side of the other post has the same strip clean.
for (const [to, from] of [[ 'post0_right', 'post3_right' ], [ 'post3_left', 'post0_left' ]]) {
    const w = Math.round(FIELDS[to].w), h = Math.round(FIELDS[to].h);
    for (let i = 0; i < w * h * 3; i++) {
        const k = Math.max(0, Math.min(1, ((i / 3 / w | 0) / h - .64) / .04));
        walls[to][i] += (walls[from][i] - walls[to][i]) * k;
    }
}
for (const f of Object.values(FIELDS)) {
    const cw = Math.round(f.w), ch = Math.round(f.h);
    for (let y = -PAD; y < ch + PAD; y++)
        for (let x = -PAD; x < cw + PAD; x++) {
            const k = (Math.max(0, Math.min(ch - 1, y)) * cw + Math.max(0, Math.min(cw - 1, x))) * 3;
            const [X, Y] = f.swap ? [ f.x + PAD + y, f.y + PAD + x ] : [ f.x + PAD + x, f.y + PAD + y ];
            if (X < W && Y < W)
                for (let g = 0; g < 3; g++)
                    img[(Y * W + X) * 3 + g] = Math.max(0, Math.min(255, Math.round(walls[f.name][k + g])));
        }
}
fs.writeFileSync(shape, JSON.stringify(rivets));
fs.writeFileSync(out, SL.png({w : W, h : W, rgb : img, a : Buffer.alloc(W * W, 255)}));
