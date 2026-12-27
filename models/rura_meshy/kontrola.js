// node kontrola.js : compares _z_cap.msh with the original pipes (chunks, bone, weights, boxes, closed surface, normals, roundness, position and depth of every notch) and the brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
const {measure, TAU} = require('./rim.js'), {readPng} = require('./lib.js'), {used} = require('./mask.js');
const files = [ '../orig_all/rura.msh', '_z_cap.msh' ], C = files.map(f => readChunks(fs.readFileSync(f)));
const M = files.map(f => A.load(f)), DEG = 360 / TAU;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, k) => x - b[k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const range =
    o => [0, 1, 2].flatMap(k => [Math.min(...o.verts.map(v => v.p[k])), Math.max(...o.verts.map(v => v.p[k]))]);
const volume = o => o.faces.reduce((s, t) => s + dot(o.verts[t[0]].p, cross(o.verts[t[1]].p, o.verts[t[2]].p)), 0) / 6;
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    [...new Set(C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '')) ].join());

// upper edge of the outer or inner wall as [azimuth, height], found as the border between that wall and the break
const edge = (o, frame, want, slack) => {
    const local = o.verts.map(v => {
        const d = sub(v.p, frame.c), x = dot(d, frame.ex), z = dot(d, frame.ez);
        return [ (Math.atan2(x, z) + TAU) % TAU, dot(d, frame.up), Math.hypot(x, z) ];
    });
    const big = Math.max(...local.map(p => p[2])), small = Math.min(...local.map(p => p[2]));
    const on = i => want === 'o' ? local[i][2] > big - slack : local[i][2] < small + slack;
    const E = new Map();
    for (const t of o.faces) {
        const wall = t.every(on);
        for (let k = 0; k < 3; k++) {
            const [a, b] = [ t[k], t[(k + 1) % 3] ].sort((x, y) => A.key(o.verts[x]) < A.key(o.verts[y]) ? -1 : 1);
            const key = A.key(o.verts[a]) + '|' + A.key(o.verts[b]), e = E.get(key) || {n : 0, ids : [ a, b ]};
            e.n += wall;
            E.set(key, e);
        }
    }
    const seen = new Set(), l = [];
    for (const e of E.values())
        if (e.n === 1 && e.ids.every(i => local[i][1] > 1))
            for (const i of e.ids)
                if (!seen.has(A.key(o.verts[i]))) {
                    seen.add(A.key(o.verts[i]));
                    l.push(local[i]);
                }
    return l.sort((a, b) => a[0] - b[0]);
};
const heightAt = (l, a) => {
    const n = l.length;
    for (let i = 0; i < n; i++) {
        const p = l[i], q = l[(i + 1) % n], w = ((q[0] - p[0]) % TAU + TAU) % TAU, d = ((a - p[0]) % TAU + TAU) % TAU;
        if (d <= w + 1e-9)
            return p[1] + (q[1] - p[1]) * d / w;
    }
};

M[1].forEach((o, i) => {
    const old = M[0][i], r0 = range(old), r1 = range(o), E = new Map(), sign = Math.sign(volume(old));
    let empty = 0, open = 0, turned = 0;
    const F = measure(old), kinds = {o : 0, i : 0, break : 0, bottom : 0};
    for (const t of o.faces) {
        const p = t.map(k => o.verts[k].p), n = cross(sub(p[1], p[0]), sub(p[2], p[0])).map(x => x * sign);
        const l = Math.hypot(...n), m = sub([ 0, 1, 2 ].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3), F.c);
        empty += l < 1e-6;
        const h = dot(m, F.up), radial = sub(m, F.up.map(x => x * h)), r = Math.hypot(...radial);
        const hs = p.map(q => dot(sub(q, F.c), F.up)), rs = p.map(q => {
            const d = sub(q, F.c), e = dot(d, F.up);
            return Math.hypot(...sub(d, F.up.map(x => x * e)));
        });
        const side = dot(n, radial) / l / r, kind = Math.max(...rs) - Math.min(...rs) < 1e-3 ? r > 4.4 ? 'o' : 'i'
                                                    : Math.max(...hs) < .01                  ? 'bottom'
                                                                                             : 'break';
        kinds[kind]++;
        turned += kind === 'o'        ? side < .99
                  : kind === 'i'      ? side > -.99
                  : kind === 'bottom' ? dot(n, F.up) > 0
                                      : dot(n, F.up) / l < 0;
        for (let e = 0; e < 3; e++) {
            const s = A.key(o.verts[t[e]]) + '|' + A.key(o.verts[t[(e + 1) % 3]]);
            E.set(s, (E.get(s) || 0) + 1);
        }
    }
    for (const [e, n] of E)
        open += n !== 1 || E.get(e.split('|').reverse().join('|')) !== 1;
    const R = o.verts.map(v => {
        const d = sub(v.p, F.c), h = dot(d, F.up);
        return Math.hypot(...sub(d, F.up.map(x => x * h)));
    }),
          big = R.filter(r => r > 4.8), small = R.filter(r => r < 3.98);
    console.log(`\nobiekt ${i} | trojkaty ${old.faces.length} -> ${o.faces.length} (sciana ${kinds.o}, wnetrze ${
                    kinds.i}, przelom ${kinds.break}, spod ${kinds.bottom}), punkty ${o.verts.length} | kosci`,
        [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'sumy wag',
        [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), '| krawedzie bez pary',
        open, 'puste trojkaty', empty, 'odwrocone', turned, '| objetosc', volume(old).toFixed(1), volume(o).toFixed(1));
    console.log('  zakres oryginal', r0.map(x => x.toFixed(3)).join(' '), '| nowy', r1.map(x => x.toFixed(3)).join(' '),
        '| najwieksza roznica', Math.max(...r0.map((x, k) => Math.abs(x - r1[k]))).toFixed(4));
    console.log('  promien zewnetrzny', Math.min(...big).toFixed(4), Math.max(...big).toFixed(4), 'wewnetrzny',
        Math.min(...small).toFixed(4), Math.max(...small).toFixed(4), '| uv',
        [ 0, 1 ]
            .map(k => [Math.min, Math.max].map(f => f(...o.verts.map(v => v.uv[k])).toFixed(4)).join('..'))
            .join(' '));
    for (const w of ['o', 'i']) {
        const a = edge(old, F, w, .5), b = edge(o, F, w, .01), full = Math.max(...a.map(p => p[1]));
        const line = a.map((p, k) => {
            const lo = Math.min(a[(k + 1) % a.length][1], a[(k + a.length - 1) % a.length][1]);
            const notch = p[1] < full - .4 && p[1] <= lo + .01;
            const near = b.filter(q => Math.abs(((q[0] - p[0] + TAU * 1.5) % TAU) - TAU / 2) < .2);
            const m = near.reduce((x, q) => q[1] < x[1] ? q : x);
            return `${(p[0] * DEG).toFixed(0)}: ${(full - p[1]).toFixed(2)}/${(full - heightAt(b, p[0])).toFixed(2)}` +
                   (notch ? ` [dno ${(full - m[1]).toFixed(2)} przy ${(m[0] * DEG).toFixed(0)}]` : '');
        });
        console.log(`  glebokosc ${w === 'o' ? 'na zewnatrz' : 'od srodka'} (kat: oryginal/nowy)`, line.join(' | '));
    }
});
const keys = M[1].map(o => new Set(o.verts.map(A.key)));
let gap = 1e9;
for (const a of M[1][0].verts)
    for (const b of M[1][1].verts)
        gap = Math.min(gap, Math.hypot(...sub(a.p, b.p)));
console.log('\nrazem trojkatow', M[1].reduce((s, o) => s + o.faces.length, 0), '| punkty wspolne miedzy obiektami',
    [...keys[0] ].filter(k => keys[1].has(k)).length, '| najmniejszy odstep miedzy obiektami', gap.toFixed(3));

const stat = (f, O) => {
    const t = readPng(f), m = used(O, t.w, t.h), s = [ 0, 0, 0 ];
    let n = 0;
    for (let i = 0; i < t.w * t.h; i++)
        if (m[i]) {
            n++;
            for (let k = 0; k < 3; k++)
                s[k] += t.rgb[i * 3 + k];
        }
    console.log(f, t.w + 'x' + t.h, 'uzywane', (n / t.w / t.h * 100).toFixed(0) + '%', 'srednia RGB',
        s.map(x => (x / n).toFixed(1)).join(' '), 'jasnosc',
        ((.299 * s[0] + .587 * s[1] + .114 * s[2]) / n).toFixed(1));
};
stat('../../textures/out_all/duza_rura.png', M[0]);
for (const f of ['rura_tex.png', 'rura_tex_B.png'])
    if (fs.existsSync(f))
        stat(f, M[1]);
