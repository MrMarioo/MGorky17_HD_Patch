// node kit_weights.js in.msh out.msh : the crotch is smoothed, the belt with its pouches is one rigid ring, the helmet with the chin strap and the face are rigid on the head bone
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {pouches, sm} = require('./pouch.js');
const [inp, out] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp)), i = ch.findIndex(c => c.type === 4),
            o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
// the original weights of the waist: pelvis and lower spine
const RING = [ [ 0, 30 ], [ 11, 70 ] ], HEAD = [ [ 15, 100 ] ];
const dense = o.faces.flatMap(f => {
    const P = f.map(k => o.verts[k].p), r = [];
    if (P.every(p => p[1] > 5.6) || P.every(p => p[1] < 5.3))
        return r;
    for (let u = 0; u <= 12; u++)
        for (let v = 0; v <= 12 - u; v++)
            r.push([ 0, 1, 2 ].map(k => (P[0][k] * u + P[1][k] * v + P[2][k] * (12 - u - v)) / 12));
    return r;
});
const pouch = pouches(dense);
const mix = (w, to, t) => {
    const m = new Map();
    for (const [L, k] of [[ w, 1 - t ], [ to, t ]])
        for (const [b, x] of L)
            m.set(b, (m.get(b) || 0) + x * k);
    const L = [...m ].filter(e => e[1] > .5).sort((a, b) => b[1] - a[1]).slice(0, 4),
          s = L.reduce((q, e) => q + e[1], 0);
    return L.map(([ b, x ]) => [b, x * 100 / s]);
};
// crotch: both sides of the seam between the legs share their weights, otherwise it tears apart
const OTHER = {
    1 : 6,
    2 : 7,
    3 : 8,
    6 : 1,
    7 : 2,
    8 : 3
};
for (const v of o.verts) {
    const [x, y] = v.p, t = (1 - sm(Math.abs(x), 0, .4)) * sm(y, 2.2, 3.2) * (1 - sm(y, 4.8, 5.4)) / 2;
    if (t > .005)
        v.w = mix(v.w, v.w.map(([ n, k ]) => [OTHER[n] ?? n, k]), t);
}
let ring = 0, bag = 0, head = 0;
for (const v of o.verts) {
    const [x, y, z] = v.p;
    if (Math.abs(x) < 4.5 && y > 5 && y < 10) {
        const p = pouch(v.p), t = Math.max(p, sm(y, 5.7, 6.4) * (1 - sm(y, 8.5, 9.7)));
        if (t > .01)
            v.w = mix(v.w, RING, t);
        ring += t > .99;
        bag += p > .5;
    }
    // under the jaw the border climbs from the chin to the back of the strap
    if (Math.abs(x) < 2.2 && y > 13.8) {
        const edge = 14.4 + .85 * Math.min(1, Math.max(0, (-.25 - z) / .45)), t = sm(y, edge - .5, edge - .05);
        if (t > .01)
            v.w = mix(v.w, HEAD, t);
        head += t > .99;
    }
}
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= i && k < i + 4 ? r[4 + k - i] : c.raw)));
console.log('sztywny pas, punktow', ring, 'w tym ladownice', bag, '| glowa z helmem', head);
