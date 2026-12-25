// node msh_cut_cap.js in.msh tex.png out.msh "seed" "area" minG-R u,v
// Same selection as msh_cut_grow, then closes the new holes with fans; every cap vertex gets UV u,v.
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, tex, out, seed, area, mg, uvs] = process.argv.slice(2), S = new Function('x', 'y', 'z', 'return ' + seed),
                                      A = new Function('x', 'y', 'z', 'return ' + area), T = readPng(tex),
                                      UV = uvs.split(',').map(Number);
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
const cen = f => [0, 1, 2].map(k => f.reduce((s, i) => s + o.verts[i].p[k], 0) / 3),
      key = i => o.verts[i].p.map(x => x.toFixed(4)).join(','), vf = new Map();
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
while (q.length) {
    const j = q.pop();
    for (const i of o.faces[j])
        for (const k of vf.get(key(i))) {
            if (del[k])
                continue;
            if (A(...cen(o.faces[k])) && col(o.faces[k]) > +mg) {
                del[k] = 1;
                q.push(k);
            }
        }
}
const edges = fs_ => {
    const E = new Map();
    for (const f of fs_)
        for (let a = 0; a < 3; a++) {
            const p = key(f[a]), r = key(f[(a + 1) % 3]), k = p < r ? p + '|' + r : r + '|' + p;
            E.set(k, (E.get(k) || 0) + 1);
        }
    return E;
};
const E0 = edges(o.faces), keepF = o.faces.filter((f, j) => !del[j]), E1 = edges(keepF);
const firstV = new Map();
o.verts.forEach((v, i) => {
    const k = key(i);
    if (!firstV.has(k))
        firstV.set(k, i);
});
const nxt = new Map();
for (const f of keepF)
    for (let a = 0; a < 3; a++) {
        const p = key(f[a]), r = key(f[(a + 1) % 3]), k = p < r ? p + '|' + r : r + '|' + p;
        if (E1.get(k) === 1 && E0.get(k) === 2)
            nxt.set(r, p);
    }
const V = o.verts.slice(), F = keepF.slice(), seen = new Set();
let loops = 0;
for (const st of nxt.keys()) {
    if (seen.has(st))
        continue;
    const L = [];
    let c = st;
    while (c && !seen.has(c)) {
        seen.add(c);
        L.push(c);
        c = nxt.get(c);
    }
    if (L.length < 3)
        continue;
    loops++;
    const P = L.map(k => o.verts[firstV.get(k)].p),
          m = [ 0, 1, 2 ].map(d => P.reduce((s, p) => s + p[d], 0) / P.length), ci = V.length;
    V.push({p : m, uv : UV.slice(), w : o.verts[firstV.get(L[0])].w});
    const ids = L.map(k => {
        const i = V.length;
        const s0 = o.verts[firstV.get(k)];
        V.push({p : s0.p.slice(), uv : UV.slice(), w : s0.w});
        return i;
    });
    for (let a = 0; a < ids.length; a++)
        F.push([ ids[a], ids[(a + 1) % ids.length], ci ]);
}
const mp = new Map(), V2 = [], F2 = F.map(f => f.map(i => {
    if (!mp.has(i)) {
        mp.set(i, V2.length);
        V2.push(V[i]);
    }
    return mp.get(i);
}));
const w = writeObject({verts : V2, faces : F2});
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
console.log('usunieto', o.faces.length - keepF.length, 'latek', loops, 'trojkatow', F2.length);
