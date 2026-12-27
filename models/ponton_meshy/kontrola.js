// node kontrola.js [model.msh] [A.png B.png] : compares the new dinghy with the original: file blocks, attachment points, boxes of the parts, heights of floor, benches and tube, closed solids, winding, texture range and brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
const {load} = require('./lib.js'), L = require('./layout.js'), O = require('./original.js');
const [model = '_z_cap.msh', texA = 'ponton_tex.png', texB = 'ponton_tex_B.png'] = process.argv.slice(2),
                                                             files = [ '../orig_all/ponton.msh', model ];
const C = files.map(f => readChunks(fs.readFileSync(f))), M = files.map(f => A.load(f)[0]);
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cross = L.cross;
const key = v => v.p.map(x => Math.fround(x)).join(), fix = (x, n = 2) => x.toFixed(n);

console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(),
    C[0].map(x => x.type).join(' '));
console.log('bloki inne niz w oryginale',
    C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '').join(' '),
    '(4 punkty, 5 zakresy wag, 6 trojkaty)');
C.forEach((c, n) => {
    const b = c.find(x => x.type === 13).raw;
    let p = 12;
    console.log(n ? 'nowy    ' : 'oryginal', 'blok 13, bajtow', b.length, b.toString('hex'));
    for (let i = 0; i < b.readUInt32LE(8); i++) {
        const len = b.readUInt32LE(p), name = b.toString('latin1', p + 4, p + 4 + len);
        p += 4 + len;
        console.log('   ', name, 'punkt', [ 0, 4, 8 ].map(k => b.readFloatLE(p + k)).join(' '), 'obrot',
            [ 12, 16, 20 ].map(k => b.readFloatLE(p + k)).join(' '), 'kosc', b.readInt32LE(p + 24));
        p += 28;
    }
    const w = c.find(x => x.type === 7).raw, r = c.find(x => x.type === 5).raw.subarray(12);
    console.log('    wag', w.readUInt32LE(8), 'dlugosc bloku 7', w.length, 'blok 5 same zera', r.every(x => x === 0));
});

const o = M[1], up = new Map(), root = k => {
    while (up.get(k) !== k)
        k = up.get(k);
    return k;
};
o.verts.forEach(v => up.set(key(v), key(v)));
const E = new Map(), solids = new Map();
let empty = 0, open = 0;
for (const t of o.faces) {
    const [a, b, d] = t.map(i => o.verts[i].p), k = t.map(i => key(o.verts[i]));
    empty += Math.hypot(...cross(sub(b, a), sub(d, a))) / 2 < 1e-6 || new Set(k).size < 3;
    for (let e = 0; e < 3; e++) {
        const s = k[e] + '|' + k[(e + 1) % 3];
        E.set(s, (E.get(s) || 0) + 1);
        up.set(root(k[e]), root(k[0]));
    }
}
for (const [e, n] of E)
    open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
for (const t of o.faces) {
    const r = root(key(o.verts[t[0]])), s = solids.get(r) || {volume : 0, faces : []},
          [ a, b, d ] = t.map(i => o.verts[i].p);
    s.volume += dot(a, cross(b, d)) / 6;
    s.faces.push(t);
    solids.set(r, s);
}
// Faces of the tube and the bands that look towards the middle line of the tube.
const mid = Array.from({length : 400}, (_, i) => {
    const s = i / 400 * L.LOOP, a = L.tube(s, 0), b = L.tube(s, Math.PI);
    return a.map((v, k) => (v + b[k]) / 2);
});
let inward = 0;
for (const s of solids.values())
    if (s.faces.length > 2000)
        for (const t of s.faces) {
            const [a, b, d] = t.map(i => o.verts[i].p), m = a.map((v, k) => (v + b[k] + d[k]) / 3);
            const near = mid.reduce((x, y) => Math.hypot(...sub(m, y)) < Math.hypot(...sub(m, x)) ? y : x);
            inward += dot(cross(sub(b, a), sub(d, a)), sub(m, near)) <= 0;
        }
const uv = [ 0, 1 ].map(q => o.verts.map(v => v.uv[q])), unique = new Set(o.verts.map(key)).size;
console.log('trojkaty', M[0].faces.length, '->', o.faces.length, '| punkty', M[0].verts.length, '->', o.verts.length,
    'roznych miejsc', unique, '| bryl', solids.size, 'odwroconych',
    [...solids.values() ].filter(s => s.volume <= 0).length, 'scian burty do srodka', inward, '| krawedzie bez pary',
    open, 'puste trojkaty', empty, '| uv',
    uv.map(l => fix(Math.min(...l), 4) + '..' + fix(Math.max(...l), 4)).join(' '));

const range = p => [0, 1, 2].map(k => [Math.min(...p.map(q => q[k])), Math.max(...p.map(q => q[k]))]);
const show = r => r.map((x, k) => 'xyz'[k] + ' ' + x.map(v => fix(v)).join('..')).join('  ');
const all = M.map(m => range(m.verts.map(v => v.p)));
console.log('calosc   oryginal', show(all[0]), '\n         nowy    ', show(all[1]), '\n         najdalej poza oryginal',
    fix(Math.max(...all[0].map((r, k) => Math.max(r[0] - all[1][k][0], all[1][k][1] - r[1]))), 3), 'najwiekszy brak',
    fix(Math.max(...all[0].map((r, k) => Math.max(all[1][k][0] - r[0], r[1] - all[1][k][1]))), 3));
// The part of a new triangle is told by the field of the texture.
const FIELD = {
    tube : 'burta',
    band : 'pasy',
    floor : 'podloga',
    plank : 'deski',
    valve : 'zawory',
    grip : 'zawory'
};
const partOf = v => {
    const x = v.uv[0] * L.W, y = v.uv[1] * L.W;
    const [name] = Object.entries(L.F).find(
                       ([, [ a, b, w, h ] ]) => x >= a - .6 && y >= b - .6 && x <= a + w + .6 && y <= b + h + .6) ||
                   [ '?' ];
    return FIELD[name.replace(/\d$/, '')] || (name === '?' ? '?' : 'silnik');
};
const parts = {}, kind = o.verts.map(partOf);
for (const t of o.faces)
    (parts[kind[t[0]]] ??= []).push(t);
const was = {};
for (const p of O.pieces())
    (was[p.part] ??= []).push(...p.faces);
for (const k of Object.keys(parts)) {
    const r = [ was[k], parts[k] ].map((f, n) => f && range(f.flat().map(i => M[n].verts[i].p)));
    console.log(k.padEnd(8), 'trojkaty', (was[k] || []).length, '->', parts[k].length,
        r[0] ? '| oryginal ' + show(r[0]) : '', '| nowy', show(r[1]));
}

// Highest surface at a point of the plan.
const height = (m, faces, x, z) => {
    let best = -99;
    for (const f of faces) {
        const [a, b, d] = f.map(i => m.verts[i].p), D = (b[2] - d[2]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[2] - d[2]);
        if (Math.abs(D) < 1e-9)
            continue;
        const u = ((b[2] - d[2]) * (x - d[0]) + (d[0] - b[0]) * (z - d[2])) / D,
              v = ((d[2] - a[2]) * (x - d[0]) + (a[0] - d[0]) * (z - d[2])) / D;
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6)
            best = Math.max(best, u * a[1] + v * b[1] + (1 - u - v) * d[1]);
    }
    return best;
};
const worst = (name, part, points) => {
    const h = points.map(([ x, z ]) => [height(M[0], was[part], x, z), height(o, parts[part], x, z)]);
    console.log(name.padEnd(22), 'oryginal', h.map(q => fix(q[0])).join(' '), '| nowy', h.map(q => fix(q[1])).join(' '),
        '| najwieksza roznica', fix(Math.max(...h.map(q => Math.abs(q[0] - q[1]))), 3));
};
worst('podloga', 'podloga', [ [ 0, -20 ], [ -5, -11 ], [ 5, -11 ], [ 0, 2 ], [ -5, 5 ], [ 5, 5 ] ]);
[[ 'lawka przednia', -17.6 ], [ 'lawka srodkowa', -5.1 ], [ 'lawka tylna', 8.5 ]].forEach(
    ([ n, z ]) => worst(n, 'deski', [ -5, -2.5, 0, 2.5, 5 ].map(x => [x, z])));
worst('gora burty', 'burta', [
    [ 10.64, -5.05 ], [ -10.64, -5.05 ], [ 9.21, 9.86 ], [ 9.21, -19.19 ], [ -9.21, 9.86 ], [ 5.32, -25 ],
    [ 5.32, 15.68 ], [ 0, -27.13 ]
]);
worst('gora pasow', 'pasy', [ [ 10.56, -5.05 ], [ -10.56, -5.05 ], [ 8.69, -19.48 ], [ 8.69, 10.43 ], [ 0, -25.94 ] ]);

const report = (name, file, masks) => {
    if (!fs.existsSync(file))
        return;
    const t = load(file);
    console.log(name.padEnd(7), t.w + 'x' + t.h,
        [ 'burta', 'pasy', 'deski', 'podloga', 'silnik' ]
            .map(k => {
                const s = O.stats(t, masks(t.w, t.h)[k]);
                return k + ' ' + fix(s.l, 1) + ' (' + s.rgb.map(x => fix(x, 0)).join('/') + ', najjasniej ' +
                       fix(s.top, 0) + ')';
            })
            .join(' | '));
};
// Only triangles that can be seen from above count.
const seen = () => {
    let last = null, size = 0;
    return (w, h) => {
        if (size !== w) {
            last = Object.fromEntries(Object.entries(parts).map(([ k, f ]) => [k, O.cover(o.verts, f.filter(t => {
                const [a, b, d] = t.map(i => o.verts[i].p);
                return cross(sub(b, a), sub(d, a))[1] > 0;
            }),
                                                                                      w, h)]));
            // of the floor only the part between the inner walls of the tube
            const edge = Array.from({length : 200}, (_, i) => L.inner(i / 200 * L.LOOP)),
                  [ fx, fy, fw, fh ] = L.F.floor;
            last.podloga = last.podloga.map((q, i) => {
                const u = (i % w + .5) / w * L.W, v = ((i / w | 0) + .5) / h * L.W, {x, z} = L.FLOOR_BOX;
                const pz = z[0] + (z[1] - z[0]) * (u - fx) / fw, px = x[0] + (x[1] - x[0]) * (v - fy) / fh;
                let inner = false;
                edge.forEach((a, k) => {
                    const b = edge[(k + 1) % edge.length];
                    if (a[1] > pz !== b[1] > pz && px < (b[0] - a[0]) * (pz - a[1]) / (b[1] - a[1]) + a[0])
                        inner = !inner;
                });
                return q && inner ? 1 : 0;
            });
            size = w;
        }
        return last;
    };
};
const now = seen();
report('w grze', '../../textures/out_all/ponton.png', O.masks);
report('A', texA, now);
report('B', texB, now);
