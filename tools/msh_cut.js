// node msh_cut.js in.msh out.msh "condition(x,y,z)" - drops triangles of object 0 whose centre meets the condition
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, cond] = process.argv.slice(2), cut = new Function('x', 'y', 'z', 'return ' + cond);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const keep = o.faces.filter(f => {
    const c = [ 0, 1, 2 ].map(k => f.reduce((s, i) => s + o.verts[i].p[k], 0) / 3);
    return !cut(...c);
}),
      m = new Map(), V = [];
const F = keep.map(f => f.map(i => {
    if (!m.has(i)) {
        m.set(i, V.length);
        V.push(o.verts[i]);
    }
    return m.get(i);
}));
const w = writeObject({verts : V, faces : F});
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('usunieto', o.faces.length - F.length, 'trojkatow, zostalo', F.length, 'wierzch', V.length);
