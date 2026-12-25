// node uv_shrink.js in.msh out.msh 0.9  -> scales all UVs toward (0,0), freeing a strip on the right/bottom of the atlas
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [a, b, s] = process.argv.slice(2), c = readChunks(fs.readFileSync(a)), r = [];
let lo = 9, hi = -9;
for (let i = 0; i < c.length; i++) {
    if (c[i].type !== 4) {
        r.push(c[i].raw);
        continue;
    }
    const o = parseObject(c[i].raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
    if (o.verts.length > 1000)
        for (const v of o.verts) {
            lo = Math.min(lo, ...v.uv);
            hi = Math.max(hi, ...v.uv);
            v.uv = v.uv.map(x => x * s);
        }
    const w = writeObject(o);
    for (const q of [4, 5, 6, 7])
        r.push(w[q]);
    i += 3;
}
console.log('uv', lo, hi);
fs.writeFileSync(b, Buffer.concat(r));
