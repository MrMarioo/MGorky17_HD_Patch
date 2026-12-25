// node arm_repose.js in.msh out.msh JSON  - moves limb segments to new joint positions (rotation + stretch along the bone), blended by skin weights
// JSON: [{"bones":[9],"from":[[x,y,z],[x,y,z]],"to":[[..],[..]],"thick":0.85}, ...]; bones not listed stay in place
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, js] = process.argv.slice(2);
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      len = a => Math.hypot(...a),
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const M = new Map();
for (const s of JSON.parse(js)) {
    const d0 = sub(s.from[1], s.from[0]), d1 = sub(s.to[1], s.to[0]), l0 = len(d0), l1 = len(d1),
          a = d0.map(x => x / l0), b = d1.map(x => x / l1), ax = cr(a, b), c = dot(a, b), th = s.thick || 1,
          st = l1 / l0;
    const f = p => {
        const v = sub(p, s.from[0]), t = dot(v, a), q = v.map((x, k) => (x - a[k] * t) * th + a[k] * t * st),
              cx = cr(ax, q), d = dot(ax, q);
        return q.map((x, k) => x * c + cx[k] + ax[k] * d / (1 + c) + s.to[0][k]);
    };
    for (const k of s.bones)
        M.set(k, f);
}
const ch = readChunks(fs.readFileSync(inp)), res = [];
for (let i = 0; i < ch.length; i++) {
    if (!(ch[i].type === 4 && ch[i + 3]?.type === 7)) {
        res.push(ch[i].raw);
        continue;
    }
    const o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
    let n = 0;
    if (o.verts.length >= 1000)
        for (const v of o.verts) {
            if (!v.w.some(e => M.has(e[0])))
                continue;
            n++;
            const s = v.w.reduce((t, e) => t + e[1], 0), q = [ 0, 0, 0 ];
            for (const [b, w] of v.w) {
                const p = M.has(b) ? M.get(b)(v.p) : v.p;
                for (let k = 0; k < 3; k++)
                    q[k] += p[k] * w / s;
            }
            v.p = q;
        }
    const r = writeObject(o);
    for (const q of [4, 5, 6, 7])
        res.push(r[q]);
    i += 3;
    console.log('przesuniete', n);
}
fs.writeFileSync(out, Buffer.concat(res));
