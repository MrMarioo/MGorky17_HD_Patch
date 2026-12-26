// node barwa.js in.png out.png [CONTRAST 0..1] [TINT 0..1] : gives each kind of part (beam, posts, feet) the brightness distribution and the colour of the same walls of the original barrier; the beam is matched separately for its yellow and its dark stripes
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const {PAD, PARTS, FIELDS} = require('./uklad.js');
const lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, out, contrast = '.85', tint = '.8'] = process.argv.slice(2), K = +contrast, Q = +tint;
const a = readPng(inp), b = readPng('../../textures/out_all/barierka.png'), O = A.load('../orig_all/barierka.msh');
const lum = (r, g, b) => .299 * r + .587 * g + .114 * b;
const smooth = (x, lo, hi) => {
    const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
};
const yellow = (r, g, b) => smooth((r + g) / 2 - b, 22, 60);

// average over a square that never leaves the band of the atlas the wall uses
const blur = (R, y0, y1) => [0, 1, 2].map(c => {
    let s = Float32Array.from({length : b.w * b.h}, (_, i) => b.rgb[i * 3 + c]);
    for (const [dx, len, step, lines] of [[ 1, b.w, b.w, b.h ], [ b.w, b.h, 1, b.w ]]) {
        const d = new Float32Array(b.w * b.h), lo = dx === 1 ? 0 : y0, hi = dx === 1 ? len - 1 : y1;
        for (let l = 0; l < lines; l++)
            for (let i = lo; i <= hi; i++) {
                let sum = 0, n = 0;
                for (let j = Math.max(lo, i - R); j <= Math.min(hi, i + R); j++) {
                    sum += s[l * step + j * dx];
                    n++;
                }
                d[l * step + i * dx] = sum / n;
            }
        s = d;
    }
    return s;
});
const SOFT = {
    post : blur(24, 276, 728),
    foot : blur(6, 740, 1023)
};

// pixel of the original texture for a place on a wall
const original = f => {
    const o = O[f.part], [ n, sn ] = f.N, box = [ 0, 1, 2 ].map(k => {
        const l = o.verts.map(v => v.p[k]);
        return [ Math.min(...l), Math.max(...l) ];
    });
    const top = box[n][sn > 0 ? 1 : 0], [ u ] = f.U, [ v ] = f.V;
    const T = o.faces.map(t => t.map(i => o.verts[i])).filter(t => t.every(x => Math.abs(x.p[n] - top) < 1e-3));
    return (s, t) => {
        const at = ([ k, sign ], x) =>
            sign > 0 ? f.box[k][0] + x * (f.box[k][1] - f.box[k][0]) : f.box[k][1] - x * (f.box[k][1] - f.box[k][0]);
        const x = at(f.U, s), y = at(f.V, t);
        let best = null, err = -1e9;
        for (const [p, q, r] of T) {
            const D = (q.p[v] - r.p[v]) * (p.p[u] - r.p[u]) + (r.p[u] - q.p[u]) * (p.p[v] - r.p[v]);
            const i = ((q.p[v] - r.p[v]) * (x - r.p[u]) + (r.p[u] - q.p[u]) * (y - r.p[v])) / D;
            const j = ((r.p[v] - p.p[v]) * (x - r.p[u]) + (p.p[u] - r.p[u]) * (y - r.p[v])) / D;
            const m = Math.min(i, j, 1 - i - j);
            if (m > err) {
                err = m;
                best = [ 0, 1 ].map(c => i * p.uv[c] + j * q.uv[c] + (1 - i - j) * r.uv[c]);
            }
        }
        const wrap = z => z - Math.floor(z);
        return Math.min(b.h - 1, Math.floor(wrap(best[1]) * b.h)) * b.w +
               Math.min(b.w - 1, Math.floor(wrap(best[0]) * b.w));
    };
};
const each = (f, pad, fn) => {
    const w = Math.round(f.w), h = Math.round(f.h);
    for (let y = -pad; y < h + pad; y++)
        for (let x = -pad; x < w + pad; x++) {
            const X = f.x + PAD + (f.swap ? y : x), Y = f.y + PAD + (f.swap ? x : y);
            if (X < a.w && Y < a.h)
                fn(Y * a.w + X, Math.max(0, Math.min(1, (x + .5) / w)), Math.max(0, Math.min(1, (y + .5) / h)));
        }
};

const at = new Int32Array(a.w * a.h).fill(-1), stat = {};
const group = (kind, y) => kind === 'board' ? (y > .5 ? 'yellow' : 'dark') : kind;
const note = (side, name, r, g, b) => {
    const s = (stat[name] = stat[name] || {})[side] ||
              (stat[name][side] = {h : new Float64Array(256), n : 0, sum : [ 0, 0, 0 ]});
    s.h[Math.round(lum(r, g, b))]++;
    s.n++;
    [r, g, b].forEach((x, i) => s.sum[i] += x);
};
const mean = {
    now : [ 0, 0 ],
    was : [ 0, 0 ]
};
for (const f of Object.values(FIELDS)) {
    const find = original(f), main = f.kind !== 'board' || f.side === 'front' || f.side === 'back';
    each(f, PAD, (i, s, t) => at[i] = find(s, t));
    each(f, 0, i => {
        const p = [ 0, 1, 2 ].map(c => a.rgb[i * 3 + c]), q = [ 0, 1, 2 ].map(c => b.rgb[at[i] * 3 + c]);
        mean.now[0] += lum(...p);
        mean.was[0] += lum(...q);
        mean.now[1]++;
        mean.was[1]++;
        if (main) {
            note('now', group(f.kind, yellow(...p)), ...p);
            note('was', group(f.kind, yellow(...q)), ...q);
        }
    });
}
for (const s of Object.values(stat)) {
    const cdf = h => {
        const n = h.reduce((x, y) => x + y);
        let e = 0;
        return h.map(x => (e += x) / n);
    };
    const ca = cdf(s.now.h), cb = cdf(s.was.h), map = new Float64Array(256);
    for (let k = 0, j = 0; k < 256; k++) {
        while (j < 255 && cb[j] < ca[k])
            j++;
        map[k] = j;
    }
    s.curve = map.map((_, k) => {
        const w = map.slice(Math.max(0, k - 5), k + 6);
        return w.reduce((x, y) => x + y) / w.length;
    });
    s.gain = [ 0, 1, 2 ].map(c => s.was.sum[c] / lum(...s.was.sum) / (s.now.sum[c] / lum(...s.now.sum)));
}

const px = Buffer.from(a.rgb);
let after = 0;
for (const f of Object.values(FIELDS)) {
    each(f, PAD, i => {
        const p = [ 0, 1, 2 ].map(c => a.rgb[i * 3 + c]), l = lum(...p), y = yellow(...p);
        const tone = s => l * (1 - K) + s.curve[Math.round(l)] * K;
        let r;
        if (f.kind === 'board') {
            const v = c => (s => p[c] * tone(s) / Math.max(1, l) * (1 - Q + Q * s.gain[c]));
            r = p.map((_, c) => v(c)(stat.yellow) * y + v(c)(stat.dark) * (1 - y));
        } else {
            const t = tone(stat[f.kind]), soft = SOFT[f.kind].map(s => s[at[i]]), g = Math.max(1, lum(...soft));
            r = p.map((x, c) => x * t / Math.max(1, l) * (1 - Q) + soft[c] * t / g * Q);
        }
        r.forEach((x, c) => px[i * 3 + c] = Math.max(0, Math.min(255, Math.round(x))));
    });
    each(f, 0, i => after += lum(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]));
}
fs.writeFileSync(out, SL.png({w : a.w, h : a.h, rgb : px, a : Buffer.alloc(a.w * a.h, 255)}));
const old = mean.was[0] / mean.was[1], now = mean.now[0] / mean.now[1];
console.log('jasnosc scian: oryginal', old.toFixed(1), '|', inp, now.toFixed(1), 'mnoznik wersji B',
    (old / now).toFixed(3), '|', out, (after / mean.now[1]).toFixed(1));
for (const [k, s] of Object.entries(stat))
    console.log(' ', k, 'oryginal', s.was.sum.map(x => (x / s.was.n).toFixed(0)).join(' '), '| Meshy',
        s.now.sum.map(x => (x / s.now.n).toFixed(0)).join(' '), '| udzial', (s.was.n / mean.was[1]).toFixed(3),
        (s.now.n / mean.now[1]).toFixed(3));
