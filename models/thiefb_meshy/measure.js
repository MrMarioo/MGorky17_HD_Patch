// node measure.js [model.msh] : bones, weights, height, soles, hands and the gaps of the backpack and the holster against the original in all frames
const A = require('../../tools/anim_lib.js'), B = A.bfr('../_test_anim/pliki/thiefb.bfr'),
      O = A.load('../orig/thiefb.msh'), N = A.load(process.argv[2] || '_z_cap.msh');
const ANIM = {
    idle : [ 1, 61 ],
    walk : [ 62, 99 ]
},
      f2 = x => x.toFixed(2), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const flat = M => M.flatMap(o => o.verts), real = M => M.filter(o => new Set(o.verts.map(v => v.p.join())).size > 1),
      VO = flat(O), VN = flat(real(N));
const share = (v, L) => v.w.reduce((s, [ b, w ]) => s + (L.includes(b) ? w : 0), 0),
      bones = V => [...new Set(V.flatMap(v => v.w.map(q => q[0])))].sort((a, b) => a - b);
console.log('objects', O.map(o => o.faces.length).join(), '->', N.map(o => o.faces.length).join(), '| collapsed',
    N.length - real(N).length);
console.log('bones missing', bones(VO).filter(b => !bones(VN).includes(b)).join(),
    '| weight sums other than 100:', VN.filter(v => Math.abs(v.w.reduce((s, q) => s + q[1], 0) - 100) > .01).length);
const lim = (P, k) => P.reduce(([ l, h ], p) => [Math.min(l, p[k]), Math.max(h, p[k])], [ 1e9, -1e9 ]);
[0, 1, 2].forEach(k => console.log('xyz'[k], lim(VO.map(v => v.p), k).map(f2).join(' .. '), ' -> ',
                      lim(VN.map(v => v.p), k).map(f2).join(' .. ')));
const pose = (V, k) => V.map(v => [0, 1, 2].map(i => v.w.reduce((s, [ b, w ]) => {
    const m = MAT[k][b];
    return s + (m[i] * v.p[0] + m[3 + i] * v.p[1] + m[6 + i] * v.p[2] + m[9 + i]) * w / 100;
}, 0)));
const MAT = Array.from({length : B.n}, (_, k) => Array.from({length : B.nb}, (_, j) => B.mat(k, j)));
const pick = (V, f) => V.map((v, i) => f(v) ? i : -1).filter(i => i >= 0),
      mid = (P, I) => [0, 1, 2].map(k => lim(I.map(i => P[i]), k).reduce((a, b) => a + b) / 2);
const SETS = {
    'left hand' : [ [ 16, 17 ], 13.9 ],
    'right hand' : [ [ 21, 22 ], 13.9 ],
    'left sole' : [ [ 7 ], 9 ],
    'right sole' : [ [ 3 ], 9 ]
};
for (const [n, [ L, top ]] of Object.entries(SETS)) {
    const io = pick(VO, v => share(v, L) > 50 && v.p[1] < top), ia = pick(VN, v => share(v, L) > 50 && v.p[1] < top);
    console.log(n.padEnd(11), 'model pose', mid(VO.map(v => v.p), io).map(f2).join(' '), '->',
        mid(VN.map(v => v.p), ia).map(f2).join(' '));
    for (const [an, [ a, b ]] of Object.entries(ANIM)) {
        let d = 0, y = 0, lo = [ 1e9, 1e9 ];
        for (let k = a; k <= b; k++) {
            const p = pose(io.map(i => VO[i]), k), q = pose(ia.map(i => VN[i]), k), all = x => x.map((_, i) => i);
            d = Math.max(d, dist(mid(p, all(p)), mid(q, all(q))));
            const l = [ lim(p, 1)[0], lim(q, 1)[0] ];
            y = Math.max(y, Math.abs(l[0] - l[1]));
            lo = lo.map((x, i) => Math.min(x, l[i]));
        }
        console.log('   ', an, 'centre off by at most', f2(d), '| lowest point differs by at most', f2(y), '| lowest',
            lo.map(f2).join(' -> '));
    }
}
// rigid parts: every point on one bone; depth = how far the right hand sinks into the box of the holster measured in the frame of the thigh
const holster = pick(VN, v => v.w.length === 1 && v.w[0][0] === 1 && v.p[0] < -2.2 && v.p[1] > 9.2),
      box = [ 0, 1, 2 ].map(k => lim(holster.map(i => VN[i].p), k));
const HO = O[2].verts, boxO = [ 0, 1, 2 ].map(k => lim(HO.map(v => v.p), k));
console.log(
    'holster box', boxO.map(q => q.map(f2).join('..')).join(' '), '->', box.map(q => q.map(f2).join('..')).join(' '));
const inv = (m, p) => {
    const d = p.map((x, i) => x - m[9 + i]);
    return [ 0, 1, 2 ].map(i => m[3 * i] * d[0] + m[3 * i + 1] * d[1] + m[3 * i + 2] * d[2]);
};
for (const [n, V, bx] of [[ 'original', VO, boxO ], [ 'new', VN, box ]]) {
    const I = pick(V, v => share(v, [ 21, 22 ]) > 50 && v.p[1] < 13.9).map(i => V[i]);
    let deep = 0, at = 0, cnt = 0;
    for (let k = 1; k < B.n; k++) {
        const D = pose(
            I, k).map(p => inv(MAT[k][1], p))
                      .map(p => Math.min(...[0, 1, 2].map(i => Math.min(p[i] - bx[i][0], bx[i][1] - p[i]))));
        const m = Math.max(...D);
        cnt += m > 0;
        if (m > deep)
            deep = m, at = k;
    }
    console.log('right hand inside the holster box:', n, 'frames', cnt, 'deepest', f2(deep), 'frame', at);
}
