// node kontrola.js [model.msh] : compares the new morgue table with the original part by part (chunks, bone, weights, box, closed solids, winding, texture range, shared points), looks for walls passing through each other and prints the brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
const {readPng, lum} = require('./image.js'), model = process.argv[2] || '_z_cap.msh', BOARD = 12.75;
const files = [ '../orig_all/trupiarka.msh', model ], C = files.map(f => readChunks(fs.readFileSync(f))),
      M = files.map(f => A.load(f));
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const key = v => v.p.map(x => Math.fround(x)).join();
const range = o => [0, 1, 2].map(k => [Math.min(...o.verts.map(v => v.p[k])), Math.max(...o.verts.map(v => v.p[k]))]);
const sense = o => {
    const m = range(o).map(r => (r[0] + r[1]) / 2);
    return Math.sign(o.faces.reduce((s, t) => {
        const [a, b, d] = t.map(k => sub(o.verts[k].p, m));
        return s + dot(a, cross(b, d));
    }, 0));
};
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    [...new Set(C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '')) ].join());

const owner = new Map();
let shared = 0;
M[1].forEach((o, i) => {
    const E = new Map(), up = new Map();
    const root = k => {
        while (up.get(k) !== k)
            k = up.get(k);
        return k;
    };
    let empty = 0, open = 0;
    for (const v of o.verts) {
        const k = key(v);
        up.set(k, k);
        shared += owner.has(k) && owner.get(k) !== i;
        owner.set(k, i);
    }
    for (const t of o.faces) {
        const [a, b, d] = t.map(k => o.verts[k].p), k = t.map(q => key(o.verts[q]));
        empty += Math.hypot(...cross(sub(b, a), sub(d, a))) / 2 < 1e-6 || new Set(k).size < 3;
        for (let e = 0; e < 3; e++) {
            const s = k[e] + '|' + k[(e + 1) % 3];
            E.set(s, (E.get(s) || 0) + 1);
            up.set(root(k[e]), root(k[0]));
        }
    }
    for (const [e, n] of E)
        open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
    const volume = new Map();
    for (const t of o.faces) {
        const [a, b, d] = t.map(k => o.verts[k].p), r = root(key(o.verts[t[0]]));
        volume.set(r, (volume.get(r) || 0) + dot(a, cross(b, d)) / 6);
    }
    const r0 = range(M[0][i]), r1 = range(o), uv = [ 0, 1 ].map(q => o.verts.map(v => v.uv[q]));
    console.log('obiekt', i, '| trojkaty', M[0][i].faces.length, '->', o.faces.length, 'punkty', o.verts.length,
        '| kosci', [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag',
        [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), '| strona',
        sense(M[0][i]), sense(o), '| bryl', volume.size, 'odwroconych',
        [...volume.values() ].filter(v => Math.sign(v) !== sense(M[0][i])).length, '| krawedzie bez pary', open,
        'puste trojkaty', empty, '| uv',
        uv.map(l => Math.min(...l).toFixed(3) + '..' + Math.max(...l).toFixed(3)).join(' '));
    console.log('   zakres',
        'xyz'.split('')
            .map((n, k) => n + ' ' + r0[k].map(x => x.toFixed(2)).join('..') + ' -> ' +
                           r1[k].map(x => x.toFixed(2)).join('..'))
            .join(' | '),
        '| najdalej poza oryginal',
        Math.max(...r0.map((r, k) => Math.max(r[0] - r1[k][0], r1[k][1] - r[1]))).toFixed(3));
});
console.log(
    'razem trojkatow', M[1].reduce((s, o) => s + o.faces.length, 0), '| punkty wspolne miedzy obiektami', shared);

// Edges of one list of triangles that go through triangles of another list.
const triangles = o => o.faces.map(t => {
    const p = t.map(k => o.verts[k].p);
    return {
        p,
        k : t.map(q => key(o.verts[q])),
        box : [ 0, 1, 2 ].map(c => [Math.min(...p.map(q => q[c])), Math.max(...p.map(q => q[c]))])
    };
});
const pierced = (P, Q) => {
    const hits = [];
    for (const a of P)
        for (const b of Q) {
            if (a === b || a.box.some((r, k) => r[0] > b.box[k][1] || r[1] < b.box[k][0]) ||
                a.k.some(x => b.k.includes(x)))
                continue;
            const n = cross(sub(b.p[1], b.p[0]), sub(b.p[2], b.p[0])), d = a.p.map(q => dot(n, sub(q, b.p[0])));
            for (let e = 0; e < 3; e++) {
                const f = (e + 1) % 3;
                if (d[e] * d[f] >= 0)
                    continue;
                const u = d[e] / (d[e] - d[f]), h = a.p[e].map((x, k) => x + (a.p[f][k] - x) * u);
                if ([ 0, 1, 2 ].every(i => dot(n, cross(sub(b.p[(i + 1) % 3], b.p[i]), sub(h, b.p[i]))) >= 0))
                    hits.push(h);
            }
        }
    return hits;
};
const T = M[1].map(triangles), cloth = T[4], outer = cloth.filter(t => t.p.some(q => Math.abs(q[1] - BOARD) > 1e-3));
const legs = T.slice(0, 4).map(l => [...pierced(l, outer), ...pierced(outer, l)].length);
console.log('nogi przez material (poza plaskim spodem)', legs.join(), '| material sam przez siebie',
    pierced(cloth, cloth).length);
const gap = T.slice(0, 4).map((l, i) => {
    let best = 99;
    const top = [];
    for (const t of l)
        for (const q of [...t.p, ...t.p.map((p, e) => p.map((x, k) => (x + t.p[(e + 1) % 3][k]) / 2))])
            if (q[1] > 7)
                top.push(q);
    for (const t of outer)
        for (let a = 0; a <= 6; a++)
            for (let b = 0; a + b <= 6; b++) {
                const p = t.p[0].map((x, k) => (x * a + t.p[1][k] * b + t.p[2][k] * (6 - a - b)) / 6);
                for (const q of p[1] < BOARD - .3 ? top : [])
                    best =
                        Math.min(best, Math.hypot(p[0] - q[0], p[2] - q[2]) + Math.max(0, Math.abs(p[1] - q[1]) - 1.5));
            }
    return best;
});
console.log('najmniejszy odstep nogi od wiszacego materialu', gap.map(x => x.toFixed(2)).join());

const mask = (objects, w, h) => {
    const m = new Uint8Array(w * h);
    for (const o of objects)
        for (const f of o.faces) {
            const p = f.map(i => [o.verts[i].uv[0] * w, o.verts[i].uv[1] * h]);
            const D = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
            if (Math.abs(D) < 1e-9)
                continue;
            const lo = [ 0, 1 ].map(k => Math.max(0, Math.floor(Math.min(...p.map(q => q[k])))));
            const hi = [ w, h ].map((s, k) => Math.min(s - 1, Math.ceil(Math.max(...p.map(q => q[k])))));
            for (let y = lo[1]; y <= hi[1]; y++)
                for (let x = lo[0]; x <= hi[0]; x++) {
                    const X = x + .5 - p[2][0], Y = y + .5 - p[2][1];
                    const a = ((p[1][1] - p[2][1]) * X + (p[2][0] - p[1][0]) * Y) / D,
                          b = ((p[2][1] - p[0][1]) * X + (p[0][0] - p[2][0]) * Y) / D;
                    if (a >= 0 && b >= 0 && a + b <= 1)
                        m[y * w + x] = 1;
                }
        }
    return m;
};
const report = (name, file, m) => {
    if (!fs.existsSync(file))
        return;
    const t = readPng(file), line = [ name, t.w + 'x' + t.h ];
    for (const [part, objects] of [[ 'przescieradlo', [ m[4] ] ], [ 'nogi', m.slice(0, 4) ]]) {
        const k = mask(objects, t.w, t.h), s = [ 0, 0, 0 ];
        let n = 0, l = 0, burnt = 0;
        for (let i = 0; i < k.length; i++) {
            if (!k[i])
                continue;
            const p = [ t.rgb[i * 3], t.rgb[i * 3 + 1], t.rgb[i * 3 + 2] ], v = lum(...p);
            n++;
            l += v;
            burnt += v >= 250;
            p.forEach((x, e) => s[e] += x);
        }
        line.push('| ' + part, 'jasnosc', (l / n).toFixed(1), 'rgb', s.map(x => (x / n).toFixed(0)).join('/'),
            'od 250 w gore', (burnt / n * 100).toFixed(2) + '%');
    }
    console.log(...line);
};
report('w grze', '../../textures/out_all/trupiarka.png', M[0]);
report('A', 'trupiarka_tex.png', M[1]);
report('B', 'trupiarka_tex_B.png', M[1]);
