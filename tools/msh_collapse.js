// node msh_collapse.js in.msh out.msh OBJ  - collapses object OBJ into the centre of the other object (so weapon2msh.js --multi fits only the other one)
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [i, o, n] = process.argv.slice(2), c = readChunks(fs.readFileSync(i)),
             at = c.map((x, k) => x.type === 4 ? k : -1).filter(k => k >= 0),
             P = k => parseObject(c[k].raw, c[k + 1].raw, c[k + 2].raw, c[k + 3].raw);
const r = P(at.find((_, k) => k != n)).verts, m = [ 0, 1, 2 ].map(k => {
    const a = r.map(v => v.p[k]);
    return (Math.min(...a) + Math.max(...a)) / 2;
}),
      q = P(at[n]);
q.verts.forEach(v => v.p = m.slice());
const w = writeObject(q);
fs.writeFileSync(o, Buffer.concat(c.map((x, k) => k >= at[n] && k < at[n] + 4 ? w[x.type] : x.raw)));
