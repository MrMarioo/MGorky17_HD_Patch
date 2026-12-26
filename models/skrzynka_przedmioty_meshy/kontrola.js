// node kontrola.js boards.json : compares _z_cap.msh with the original box (chunks, bones, weights, extremes of both parts, closed boards, positions shared by both parts, lid motion) and the brightness of the textures
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js'),
      {readPng} = require('./obraz.js'), {D, PANELS} = require('./uklad.js');
const files = [ '../orig_all/skrzynia.msh', '_z_cap.msh' ], C = files.map(f => readChunks(fs.readFileSync(f))),
      M = A.bfr('skrzynia.bfr'), O = files.map(f => A.load(f));
console.log('kolejnosc blokow zgodna', C[0].map(x => x.type).join() === C[1].map(x => x.type).join(), '| rozne bloki',
    C[0].map((x, i) => x.raw.equals(C[1][i].raw) ? '' : x.type).filter(x => x !== '').join(), '| obiekty',
    O.map(o => o.length).join(' '));
const range = P => [0, 1, 2].map(k => [Math.min(...P.map(p => p[k])), Math.max(...P.map(p => p[k]))]),
      show = r => r.map(b => b.map(x => x.toFixed(3)).join('..')).join(' ');
O.forEach(([ o ], q) => {
    console.log('\n' + files[q], 'trojkaty', o.faces.length, 'punkty', o.verts.length, 'kosci',
        [...new Set(o.verts.flatMap(v => v.w.map(w => w[0]))) ].join(), 'wplywow na punkt',
        Math.max(...o.verts.map(v => v.w.length)), 'sumy wag',
        [...new Set(o.verts.map(v => v.w.reduce((s, w) => s + w[1], 0).toFixed(3))) ].join(), 'uv',
        [ 0, 1 ].map(k => range(o.verts.map(v => [...v.uv, 0]))[k].map(x => x.toFixed(3)).join('..')).join(' '));
    for (const k of [0, 10, 20, 30]) {
        const G = A.poseG(o, M, k);
        console.log('klatka', k,
            [ 0, 1 ]
                .map(b => 'kosc ' + b + ': ' + show(range(G.filter((_, i) => o.verts[i].w[0][0] === b))))
                .join(' | '));
    }
    const pos = new Map();
    o.verts.forEach(v => {
        const k = A.key(v);
        pos.set(k, (pos.get(k) || new Set()).add(v.w[0][0]));
    });
    console.log(
        'polozenia wspolne dla spodu i wieka', [...pos.values() ].filter(s => s.size > 1).length, 'z', pos.size);
});

const [o] = O[1], part = o.verts.map((_, i) => i), root = i => part[i] === i ? i : part[i] = root(part[i]);
o.faces.forEach(f => f.forEach(i => part[root(i)] = root(f[0])));
const faces = new Map();
o.verts.forEach((_, i) => faces.set(root(i), (faces.get(root(i)) || []).concat(i)));
const tri = new Map();
o.faces.forEach(f => tri.set(root(f[0]), (tri.get(root(f[0])) || []).concat([ f ])));
const sub = (a, b) => a.map((x, i) => x - b[i]),
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => a.map(x => x / Math.hypot(...a));
let thin = 0, small = 1e9;
for (const f of o.faces) {
    const [a, b, c] = f.map(i => o.verts[i].p), s = Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
    thin += s < 1e-6;
    small = Math.min(small, s);
}
const orig = O[0][0].faces.reduce((s, f) => {
    const [a, b, c] = f.map(i => O[0][0].verts[i].p);
    return s + dot(a, cross(b, c));
}, 0) > 0;
// boards.json lists the first point of every board
const starts = JSON.parse(fs.readFileSync(process.argv[2])), boards = starts.map(() => ({f : []}));
for (const [r, v] of faces) {
    const [a, b, c] = tri.get(r)[0].map(i => o.verts[i].p),
                 n = unit(cross(sub(b, a), sub(c, a))).map(x => orig ? x : -x);
    boards[starts.filter(s => s <= v[0]).length - 1].f.push({v, n, d : dot(n, a)});
}
// area vectors of a closed solid add up to zero, and every edge of a face must be met by an edge of another face
let open = 0;
for (const b of boards) {
    const s = b.f.map(g => tri.get(root(g.v[0])).reduce((t, x) => {
        const [a, e, c] = x.map(i => o.verts[i].p);
        return t.map((y, k) => y + cross(sub(e, a), sub(c, a))[k] / 2);
    }, [ 0, 0, 0 ]));
    b.gap = Math.hypot(...[0, 1, 2].map(k => s.reduce((t, x) => t + x[k], 0))) /
            s.reduce((t, x) => t + Math.hypot(...x), 0);
    for (const f of b.f)
        for (const i of f.v)
            open +=
                b.f.filter(g => g !== f && g.v.some(j => Math.hypot(...sub(o.verts[i].p, o.verts[j].p)) < .02)).length <
                2;
}
let outside = 0, wrong = 0;
for (const b of boards) {
    const P = b.f.flatMap(f => f.v.map(i => o.verts[i].p)),
          mid = [ 0, 1, 2 ].map(k => P.reduce((s, p) => s + p[k], 0) / P.length);
    for (const f of b.f) {
        wrong += dot(f.n, mid) - f.d >= 0;
        outside = Math.max(outside, ...P.map(p => dot(f.n, p) - f.d));
    }
}
console.log('\ndeski', boards.length, 'narozniki bez dwoch sasiednich scian', open, 'najwiekszy blad domkniecia',
    Math.max(...boards.map(b => b.gap)).toExponential(1), '| sciany odwrocone do srodka deski', wrong,
    '| najwiecej wystaje poza sciane', outside.toFixed(4), '| puste trojkaty', thin, 'najmniejszy', small.toFixed(5));
// closed pose: boxes around the boards of the lid and of the base must not overlap
const boxes =
    boards.map(b => ({bone : o.verts[b.f[0].v[0]].w[0][0], r : range(b.f.flatMap(f => f.v.map(i => o.verts[i].p)))}));
let deep = -1e9;
for (const l of boxes.filter(b => b.bone === 1))
    for (const q of boxes.filter(b => b.bone === 0))
        deep = Math.max(deep, Math.min(...l.r.map((x, k) => Math.min(x[1], q.r[k][1]) - Math.max(x[0], q.r[k][0]))));
console.log('zamknieta: wieko i spod', deep > 0 ? 'przenikaja sie o' : 'dzieli najmniej', Math.abs(deep).toFixed(4));
const clash = new Map();
boards.forEach((b, i) => b.f.forEach(f => f.v.forEach(j => {
    const k = A.key(o.verts[j]);
    clash.set(k, (clash.get(k) || new Set()).add(i));
})));
console.log('polozenia wspolne dla roznych desek', [...clash.values() ].filter(s => s.size > 1).length);

const light = (t, boxes) => {
    const s = [ 0, 0, 0 ];
    let n = 0;
    for (const [x0, y0, x1, y1] of boxes)
        for (let y = Math.round(y0); y < y1; y++)
            for (let x = Math.round(x0); x < x1; x++, n++)
                for (let g = 0; g < 3; g++)
                    s[g] += t.rgb[(y * t.w + x) * 3 + g];
    return s.map(x => x / n);
};
const old = readPng('../../textures/out_all/crate2.png'),
      used = Object.entries(PANELS).filter(([ n ]) => n !== 'dark' && n !== 'rim').map(([,
          p ]) => [p.x, p.y, p.x + p.w * D, p.y + p.h * D]),
      lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2], a = light(old, [ [ 0, 0, old.w, old.h ] ]);
console.log('\ntekstura w grze', old.w + 'x' + old.h, 'srednia RGB', a.map(x => x.toFixed(1)).join(' '), 'jasnosc',
    lum(a).toFixed(1));
for (const f of ['skrzynka_tex.png', 'skrzynka_tex_ciemna.png'].filter(f => fs.existsSync(f))) {
    const t = readPng(f), b = light(t, used);
    console.log(f, t.w + 'x' + t.h, 'srednia RGB', b.map(x => x.toFixed(1)).join(' '), 'jasnosc', lum(b).toFixed(1),
        'mnoznik do tekstury w grze', (lum(a) / lum(b)).toFixed(3), 'na kanal',
        a.map((x, i) => (x / b[i]).toFixed(3)).join(' '));
}
