// node msh_cut_grow.js in.msh tex.png out.msh "seed(x,y,z)" "area(x,y,z)" [minG-R]
// Removes seed triangles and grows over neighbours inside the area while the texture is not pink (G-R > minG-R).
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, tex, out, seed, area, mg = '-12'] = process.argv.slice(2),
                                       S = new Function('x', 'y', 'z', 'return ' + seed),
                                       A = new Function('x', 'y', 'z', 'return ' + area), T = readPng(tex);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const col = f => {
    let r = 0, g = 0;
    for (const i of f) {
        const [u, v] = o.verts[i].uv, x = Math.min(T.w - 1, Math.max(0, Math.floor(u * T.w))),
                  y = Math.min(T.h - 1, Math.max(0, Math.floor(v * T.h))), k = (y * T.w + x) * 3;
        r += T.rgb[k];
        g += T.rgb[k + 1];
    }
    return (g - r) / 3;
};
const cen = f => [0, 1, 2].map(k => f.reduce((s, i) => s + o.verts[i].p[k], 0) / 3);
const key = i => o.verts[i].p.map(x => x.toFixed(4)).join(','), vf = new Map();
o.faces.forEach((f, j) => f.forEach(i => {
    const k = key(i);
    if (!vf.has(k))
        vf.set(k, []);
    vf.get(k).push(j);
}));
const del = new Uint8Array(o.faces.length), q = [];
o.faces.forEach((f, j) => {
    if (S(...cen(f))) {
        del[j] = 1;
        q.push(j);
    }
});
const n0 = q.length;
while (q.length) {
    const j = q.pop();
    for (const i of o.faces[j])
        for (const k of vf.get(key(i))) {
            if (del[k])
                continue;
            const c = cen(o.faces[k]);
            if (A(...c) && col(o.faces[k]) > +mg) {
                del[k] = 1;
                q.push(k);
            }
        }
}
const m = new Map(), V = [], F = [];
o.faces.forEach((f, j) => {
    if (!del[j])
        F.push(f.map(i => {
            if (!m.has(i)) {
                m.set(i, V.length);
                V.push(o.verts[i]);
            }
            return m.get(i);
        }));
});
const w = writeObject({verts : V, faces : F});
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('nasiono', n0, 'razem usunieto', o.faces.length - F.length, 'zostalo', F.length);
