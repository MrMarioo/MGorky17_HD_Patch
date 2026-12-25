// node zloz.js POSED_PREFIX WEIGHT_PREFIX disc.glb out.msh : joins the posed parts and the rigid toothed disc (bone 17) into one object; bone weights come from <WEIGHT_PREFIX><part>.glb.w.json (glb_pose.js), the disc uses the right column of the atlas (atlas.ps1)
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const [pf, wf, df, out] = process.argv.slice(2);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, k) => x - b[k]),
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      in01 = x => Math.min(.998, Math.max(.002, x));
const glb = f => {
    const G = fs.readFileSync(f), jl = G.readUInt32LE(12), J = JSON.parse(G.toString('utf8', 20, 20 + jl)),
          B0 = 28 + jl;
    const ac = (i, n, C) => {
        const a = J.accessors[i], p = G.byteOffset + B0 + J.bufferViews[a.bufferView].byteOffset;
        return new C(G.buffer.slice(p, p + a.count * n * 4));
    };
    return {P : ac(0, 3, Float32Array), T : ac(1, 2, Float32Array), I : ac(2, 1, Uint32Array)};
};
const vol = (V, f) => {
    const q = V[f[0][0]].p;
    return f.reduce((s, t) => {
        const [x, y, z] = t.map(i => sub(V[i].p, q));
        return s + dot(x, cr(y, z));
    }, 0);
};
// integer weights summing to 100
const pack = W => {
    const m = new Map(), t = W.reduce((s, x) => s + x[1], 0);
    W.forEach(([ k, x ]) => m.set(k, (m.get(k) || 0) + x / t));
    const w = [...m ].map(([ k, x ]) => [k, Math.round(x * 100)]).filter(x => x[1] > 1),
          d = 100 - w.reduce((s, x) => s + x[1], 0);
    w.sort((x, y) => y[1] - x[1])[0][1] += d;
    return w;
};
const c = readChunks(fs.readFileSync('../orig/sinner3.msh')), at = c.findIndex(x => x.type === 4),
      O = parseObject(c[at].raw, c[at + 1].raw, c[at + 2].raw, c[at + 3].raw), sg = Math.sign(vol(O.verts, O.faces));
O.verts = [];
O.faces = [];
const push = (g, M, pos, uv, wt) => {
    const n = O.verts.length, F = [];
    for (let i = 0; i < M.P.length / 3; i++) {
        const u = M.T[i * 2], v = M.T[i * 2 + 1];
        O.verts.push(
            {p : pos([ M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2] ]), uv : uv(in01(u), in01(v)), w : wt(u, v)});
    }
    for (let i = 0; i < M.I.length; i += 3)
        F.push([ n + M.I[i], n + M.I[i + 1], n + M.I[i + 2] ]);
    if (Math.sign(vol(O.verts, F)) !== sg)
        F.forEach(t => t.reverse());
    O.faces = O.faces.concat(F);
    console.log(g, 'tr', F.length);
};
for (const g of ['cialo', 'rekaL', 'rekaP']) {
    const W = JSON.parse(fs.readFileSync(wf + g + '.glb.w.json', 'utf8')),
          b = JSON.parse(fs.readFileSync('poza_' + g + '.json', 'utf8')).segs.map(s => s.bones[0]);
    let miss = 0;
    push(g, glb(pf + g + '.glb'), p => p, (u, v) => [u * .75, v], (u, v) => {
        const l = W[Math.fround(u).toFixed(5) + ',' + Math.fround(v).toFixed(5)];
        if (!l)
            miss++;
        return pack((l || [ [ 0, 1 ] ]).map(([ k, x ]) => [b[k], x]));
    });
    if (miss)
        throw Error(g + ': brak wag ' + miss);
}
// the Meshy teeth lean the other way, so the disc is turned round its upright axis; thinner than the slot
const D = JSON.parse(fs.readFileSync('tarcza_uklad.json', 'utf8')), K = 3.45 / .955, FLAT = .8;
push('tarcza', glb(df),
    p => [0, 1, 2].map(k => D.c[k] - D.x[k] * p[0] * K + D.y[k] * p[1] * K - D.z[k] * p[2] * K * FLAT),
    (u, v) => [.75 + .25 * u, v], () => [[ 17, 100 ]]);
const w = writeObject(O), q = {};
for (let e = 0; e < 4; e++)
    c[at + e] = {type : c[at + e].type, raw : w[c[at + e].type]};
O.verts.forEach(v => v.w.forEach(([ b, x ]) => q[b] = (q[b] || 0) + x / 100));
console.log('razem tr', O.faces.length, 'kosci', Object.entries(q).map(([ b, x ]) => b + ':' + x.toFixed(0)).join(' '),
    'zle sumy', O.verts.filter(v => v.w.reduce((s, x) => s + x[1], 0) !== 100).length);
fs.writeFileSync(out, Buffer.concat(c.map(x => x.raw)));
