// node nasada.js in.msh out.msh : anchors the root of each arm inside the trunk (bone 5) and hands over to the arm bone within REACH, so the arm grows out of the body in every pose; has to run after smooth_weights.js, which would spread bone 5 away
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const B = require('../../tools/anim_lib.js').bfr('../_test_anim/pliki/sinner3.bfr');
const FRAME = 476, REACH = 1.5, WIDE = 1.4, THIN = .35, PULL = .85;
// inward = from the joint to the anchor, in frame 476
const ARMS = [
    {part : 'rekaL', bone : 7, own : [ 8, 9, 11 ], inward : [ -.95, .1, -.8 ]},
    {part : 'rekaP', bone : 12, own : [ 13, 14, 16 ], inward : [ .6, .2, -1.1 ]}
];
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const world = (b, p) => {
    const m = B.mat(FRAME, b);
    return [ 0, 1, 2 ].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2] + m[9 + i]);
};
const rest = (b, p) => {
    const m = B.mat(FRAME, b), v = sub(p, m.slice(9, 12));
    return [ 0, 1, 2 ].map(i => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
};
const c = readChunks(fs.readFileSync(process.argv[2])), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw);

const ids = new Map(), key = O.verts.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    return ids.has(k) ? ids.get(k) : (ids.set(k, ids.size), ids.size - 1);
});
const up = [...Array(ids.size).keys() ];
const find = x => {
    while (up[x] !== x)
        x = up[x] = up[up[x]];
    return x;
};
O.faces.forEach(t => {
    up[find(key[t[0]])] = find(key[t[1]]);
    up[find(key[t[1]])] = find(key[t[2]]);
});

for (const A of ARMS) {
    const parts = new Set();
    O.verts.forEach((v, i) => v.w.some(([ b, x ]) => A.own.includes(b) && x > 60) && parts.add(find(key[i])));
    if (parts.size !== 1)
        throw Error(A.part + ': czesci ' + parts.size);
    const seg = JSON.parse(fs.readFileSync('poza_' + A.part + '.json', 'utf8')).segs[0],
          [ a, b ] = seg.to.map(p => world(A.bone, p)), d = sub(b, a), ax = d.map(x => x / Math.hypot(...d));
    let n = 0, full = 0;
    O.verts.forEach((v, i) => {
        if (!parts.has(find(key[i])))
            return;
        const q = sub(world(A.bone, v.p), a), t = dot(q, ax), side = q.map((x, k) => x - ax[k] * t),
              e = Math.max(0, Math.min(1, 1 - t / REACH)), u = e * e * (3 - 2 * e);
        if (u < .01 || Math.hypot(...side) > WIDE)
            return;
        const to = a.map((x, k) => x + ax[k] * t * (1 - PULL * u) + side[k] * (1 - THIN * u) + A.inward[k] * u),
              p5 = rest(5, to);
        v.p = v.p.map((x, k) => x * (1 - u) + p5[k] * u);
        const m = new Map([ [ 5, u ] ]);
        v.w.forEach(([ b, x ]) => m.set(b, (m.get(b) || 0) + x / 100 * (1 - u)));
        v.w = [...m ].map(([ b, x ]) => [b, Math.round(x * 100)]).filter(x => x[1] > 1).sort((x, y) => y[1] - x[1]);
        v.w[0][1] += 100 - v.w.reduce((s, x) => s + x[1], 0);
        n++;
        full += v.w[0][0] === 5 && v.w[0][1] > 97;
    });
    console.log(A.part, 'punkty nasady', n, 'w calosci na tulowiu', full);
}
const w = writeObject(O);
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
console.log('zle sumy', O.verts.filter(v => Math.abs(v.w.reduce((s, x) => s + x[1], 0) - 100) > .01).length);
fs.writeFileSync(process.argv[3], Buffer.concat(c.map(x => x.raw)));
