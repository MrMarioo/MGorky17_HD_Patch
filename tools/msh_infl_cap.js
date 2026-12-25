// Limit total bone influences per object (engine keeps at most 65536 per object).
// node msh_infl_cap.js in.msh out.msh [cap=60000]
// Drops the weakest influences (globally, never the last one of a vertex) and renormalizes to 100.
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, capS] = process.argv.slice(2), CAP = +(capS || 60000);
const ch = readChunks(fs.readFileSync(inp)), res = [];
for (let i = 0; i < ch.length; i++) {
    if (!(ch[i].type === 4 && ch[i + 1]?.type === 5 && ch[i + 2]?.type === 6 && ch[i + 3]?.type === 7)) {
        res.push(ch[i].raw);
        continue;
    }
    const o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
    let total = o.verts.reduce((a, v) => a + v.w.length, 0);
    const before = total;
    if (total > CAP) {
        const cand = [];
        o.verts.forEach((v, vi) => v.w.forEach((w, k) => cand.push([ w[1], vi, w[0] ])));
        cand.sort((a, b) => a[0] - b[0]);
        const drop = new Set();
        for (const [w, vi, bone] of cand) {
            if (total <= CAP)
                break;
            const v = o.verts[vi];
            if (v.w.length <= 1)
                continue;
            v.w = v.w.filter(x => x[0] !== bone);
            total--;
        }
        for (const v of o.verts) {
            const s = v.w.reduce((a, x) => a + x[1], 0);
            v.w = v.w.map(([ b, x ]) => [b, x * 100 / s]);
        }
    }
    const w = writeObject(o);
    res.push(w[4].raw || w[4], w[5].raw || w[5], w[6].raw || w[6], w[7].raw || w[7]);
    i += 3;
    console.log(`obiekt ${o.verts.length} wierzch.: wplywy ${before} -> ${total}`);
}
fs.writeFileSync(out, Buffer.concat(res));
