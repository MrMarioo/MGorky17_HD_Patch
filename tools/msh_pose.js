// pose.js in.msh out.obj joints.msh JSON[{bones,joint,axis,deg}] [boxBone x y z]  (rotations applied in order = child first)
const {readChunks, parseObject} = require('./msh_smooth.js'), fs = require('fs');
const [i, o, jf, js, bb, ...bc] = process.argv.slice(2);
const c = readChunks(fs.readFileSync(i)), j = readChunks(fs.readFileSync(jf)).find(x => x.type === 1).raw,
      J = k => [0, 1, 2].map(q => j.readFloatLE(12 + k * 12 + q * 4)), R = JSON.parse(js);
const rot = (p, o, a, d) => {
    const t = d * Math.PI / 180, l = Math.hypot(...a), u = a.map(x => x / l), v = p.map((x, k) => x - o[k]),
          C = Math.cos(t), s = Math.sin(t), dt = u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
          x = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
    return v.map((q, k) => q * C + x[k] * s + u[k] * dt * (1 - C) + o[k]);
};
const T = (b, p) => {
    for (const r of R)
        if (r.bones.includes(b))
            p = rot(p, r.at || J(r.joint), r.axis, r.deg);
    return p;
};
let V = '', U = '', F = '', n = 0;
c.forEach((x, k) => {
    if (x.type !== 4)
        return;
    const m = parseObject(x.raw, c[k + 1].raw, c[k + 2].raw, c[k + 3].raw);
    if (m.verts.length < 1000)
        return;
    for (const v of m.verts) {
        const q = [ 0, 0, 0 ], s = v.w.reduce((a, e) => a + e[1], 0);
        for (const [b, w] of v.w) {
            const t = T(b, v.p);
            for (let k = 0; k < 3; k++)
                q[k] += t[k] * w / s;
        }
        V += 'v ' + q.join(' ') + '\n';
        U += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
    }
    for (const f of m.faces)
        F += 'f ' + f.map(q => `${q + n + 1}/${q + n + 1}`).join(' ') + '\n';
    n += m.verts.length;
});
if (bb) {
    const h = bc.map(Number), B = [];
    for (const x of [-.3, .3])
        for (const y of [-5, 2.2])
            for (const z of [-.35, .35])
                B.push(T(+bb, [ h[0] + x, h[1] + y, h[2] + z ]));
    B.forEach(p => {
        V += 'v ' + p.join(' ') + '\n';
        U += 'vt 0.001 0.001\n';
    });
    for (const q of [[ 0, 1, 3, 2 ], [ 4, 6, 7, 5 ], [ 0, 4, 5, 1 ], [ 2, 3, 7, 6 ], [ 0, 2, 6, 4 ], [ 1, 5, 7, 3 ]])
        for (const t of [[ q[0], q[1], q[2] ], [ q[0], q[2], q[3] ]])
            F += 'f ' + t.map(e => `${e + n + 1}/${e + n + 1}`).join(' ') + '\n';
}
fs.writeFileSync(o, V + U + F);
