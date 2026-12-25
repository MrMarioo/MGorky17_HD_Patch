const fs = require('fs');
const {readChunks, parseObject} = require('./msh_smooth.js');
const c = readChunks(fs.readFileSync(process.argv[2])), o = [];
c.forEach((x, i) => {
    if (x.type === 4)
        o.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
});
const n = o.reduce((a, b) => a.verts.length > b.verts.length ? a : b), V = n.verts,
      dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
const k = n.faces.filter(f => f.every(i => {
    const d = dom(V[i].w);
    return !(d >= 11 && d <= 16) && V[i].p[1] > 1.8 && V[i].p[1] < 7.6;
})),
      m = new Map();
let s = '', t = '';
for (const f of k)
    for (const i of f)
        if (!m.has(i)) {
            m.set(i, m.size + 1);
            s += 'v ' + V[i].p.join(' ') + '\n';
            t += 'vt ' + V[i].uv[0] + ' ' + (1 - V[i].uv[1]) + '\n';
        }
fs.writeFileSync(
    process.argv[3], s + t + k.map(f => 'f ' + f.map(i => m.get(i) + '/' + m.get(i)).join(' ')).join('\n') + '\n');
