// node gear.js in.msh layout.glb out.msh : every pouch keeps its shape, its weights depend only on the direction from the middle of the body and not on the height
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {readGlb, waist, sm} = require('./waist.js');
const [inp, glb, out] = process.argv.slice(2), ch = readChunks(fs.readFileSync(inp));
const i = ch.findIndex(c => c.type === 4), o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
const W = waist(readGlb(glb).P), SIG = .3;
const L = o.verts
              .map(v => {
                  const w = W(v.p);
                  return {v, a : w.angle, k : w.part * sm(w.radius - w.jacket, .06, .22)};
              })
              .filter(x => x.k > 0);
const mean = (a, side) => {
    const m = new Map();
    let s = 0;
    for (const x of L) {
        if (Math.sign(x.v.p[0]) !== side || Math.abs(x.a - a) > 3 * SIG)
            continue;
        const g = x.k * Math.exp(-((x.a - a) ** 2) / 2 / SIG ** 2);
        s += g;
        for (const [b, w] of x.v.w)
            m.set(b, (m.get(b) || 0) + w * g);
    }
    return [...m ].map(([ b, w ]) => [b, w / s]);
};
const next = L.map(({v, a, k}) => {
    const m = new Map(v.w.map(([ b, w ]) => [b, w * (1 - k)]));
    for (const [b, w] of mean(a, Math.sign(v.p[0])))
        m.set(b, (m.get(b) || 0) + w * k);
    const E = [...m ].filter(e => e[1] > 1).sort((p, q) => q[1] - p[1]).slice(0, 6),
          s = E.reduce((t, e) => t + e[1], 0);
    return E.map(([ b, w ]) => [b, w * 100 / s]);
});
L.forEach((x, k) => x.v.w = next[k]);
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= i && k < i + 4 ? r[4 + k - i] : c.raw)));
console.log('punktow ladownic', L.length);
