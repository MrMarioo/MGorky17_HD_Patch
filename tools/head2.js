// head.js in.msh out.obj mode(all|noface|face|bones) ymin zmin
const fs = require('fs');
const {readChunks, parseObject} = require('./msh_smooth.js');
const [, , a, b, mode, y0, z0] = process.argv, c = readChunks(fs.readFileSync(a)), o = [];
c.forEach((x, i) => {
    if (x.type === 4)
        o.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
});
const n = o.reduce((p, q) => p.verts.length > q.verts.length ? p : q), V = n.verts,
      dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
const isF = f => f.filter(i => dom(V[i].w) === 99).length >= 2;
const k = n.faces.filter(f => f.every(i => V[i].p[1] > +y0 && V[i].p[2] > +z0) && (mode === 'noface'    ? !isF(f)
                                                                                      : mode === 'face' ? isF(f)
                                                                                                        : true));
const m = new Map();
let s = '', t = '';
for (const f of k)
    for (const i of f)
        if (!m.has(i)) {
            m.set(i, m.size + 1);
            s += 'v ' + V[i].p.join(' ') + '\n';
            const d = dom(V[i].w),
                  u = mode === 'bones' ? [ ((d * 7) % 16 + .5) / 16, (((d * 7) >> 4) % 16 + .5) / 16 ] : V[i].uv;
            t += 'vt ' + u[0] + ' ' + (1 - u[1]) + '\n';
        }
fs.writeFileSync(b, s + t + k.map(f => 'f ' + f.map(i => m.get(i) + '/' + m.get(i)).join(' ')).join('\n') + '\n');
