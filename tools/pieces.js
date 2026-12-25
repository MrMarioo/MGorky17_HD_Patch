// node pieces.js in.msh  - objects, loose pieces of each object, bones used, bounds, and faces that join different bones
const fs = require('fs');
const {readChunks, parseObject} = require('./msh_smooth.js');
const c = readChunks(fs.readFileSync(process.argv[2]));
const j = c.find(x => x.type === 1);
if (j) {
    const r = j.raw, off = 8;
    const n = r.readUInt32LE(8);
    console.log('stawy', n);
    for (let i = 0; i < n && i < 60; i++)
        console.log(' ', i, [ 0, 1, 2 ].map(k => r.readFloatLE(12 + i * 12 + k * 4).toFixed(1)).join(' '));
}
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
let oi = 0;
c.forEach((x, i) => {
    if (x.type !== 4)
        return;
    const n = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw), V = n.verts, id = new Map(),
          w = V.map(v => {
              const k = v.p.map(q => q.toFixed(3)).join();
              if (!id.has(k))
                  id.set(k, id.size);
              return id.get(k);
          }),
          p = [...Array(id.size).keys() ], f = a => {
              while (p[a] !== a)
                  a = p[a] = p[p[a]];
              return a;
          };
    console.log('OBIEKT', oi++, 'wierzch', V.length, 'tr', n.faces.length);
    for (const t of n.faces) {
        p[f(w[t[0]])] = f(w[t[1]]);
        p[f(w[t[1]])] = f(w[t[2]]);
    }
    const C = new Map();
    for (const t of n.faces) {
        const r = f(w[t[0]]);
        if (!C.has(r))
            C.set(r, {t : 0, v : new Set(), b : {}});
        const q = C.get(r);
        q.t++;
        t.forEach(a => {
            if (!q.v.has(w[a])) {
                const d = dom(V[a].w);
                q.b[d] = (q.b[d] || 0) + 1;
            }
            q.v.add(w[a]);
        });
    }
    for (const q of [...C.values()].sort((a, b) => b.t - a.t).slice(0, 14))
        console.log('  kawalek tr', q.t, 'pkt', q.v.size, 'kosci', JSON.stringify(q.b));
    const e = {};
    for (const t of n.faces) {
        const d = [...new Set(t.map(a => dom(V[a].w))) ].sort((a, b) => a - b);
        if (d.length > 1)
            e[d.join('-')] = (e[d.join('-')] || 0) + 1;
    }
    console.log('  laczenia', JSON.stringify(e));
});
