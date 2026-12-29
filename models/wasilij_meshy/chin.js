// node chin.js in.msh out.msh - pulls the chin of bt back to the size without a beard; collar, weights and UV stay
const fs = require('fs'), H = require('./head_view.js'),
      {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const [a, b] = process.argv.slice(2), c = readChunks(fs.readFileSync(a)), res = [];
const PULL = +(process.env.PULL || .04), ITER = +(process.env.ITER || 2);
const smooth = (a, b, x) => {
    const q = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return q * q * (3 - 2 * q);
};
for (let i = 0; i < c.length; i++) {
    if (c[i].type !== 4) {
        res.push(c[i].raw);
        continue;
    }
    const q = parseObject(c[i].raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw), set = H.headFaces(q), id = new Map(),
          P = [];
    const w = q.verts.map(v => {
        const k = v.p.map(x => Math.round(x * 1e4)).join();
        if (!id.has(k)) {
            id.set(k, P.length);
            P.push(v.p.slice());
        }
        return id.get(k);
    });
    const inside = new Uint8Array(P.length), out = new Uint8Array(P.length), N = P.map(() => new Set());
    q.faces.forEach((f, j) => {
        for (let k = 0; k < 3; k++) {
            (set.has(j) ? inside : out)[w[f[k]]] = 1;
            N[w[f[k]]].add(w[f[(k + 1) % 3]]).add(w[f[(k + 2) % 3]]);
        }
    });
    const g = P.map((p, k) => inside[k] && !out[k] ? smooth(15.02, 14.8, p[1]) * smooth(-1.25, -.7, p[2]) : 0);
    let R = P.map(p => p.slice());
    for (let t = 0; t < ITER; t++)
        R = R.map((p, k) => {
            if (!g[k])
                return p;
            const m = [ 0, 0, 0 ];
            for (const n of N[k])
                R[n].forEach((x, e) => m[e] += x / N[k].size);
            return p.map((x, e) => x + (m[e] - x) * .5 * g[k]);
        });
    let mv = 0, n = 0;
    R.forEach((p, k) => {
        if (!g[k])
            return;
        const f = g[k] * smooth(-.8, -.2, p[2]);
        p[2] -= PULL * f;
        p[1] += .05 * f * smooth(14.6, 14.2, p[1]);
        n++;
        mv = Math.max(mv, Math.hypot(...p.map((x, e) => x - P[k][e])));
    });
    q.verts.forEach((v, k) => v.p = R[w[k]].slice());
    console.log('points moved', n, 'at most', mv.toFixed(2));
    const o = writeObject(q);
    for (const t of [4, 5, 6, 7])
        res.push(o[t]);
    i += 3;
}
fs.writeFileSync(b, Buffer.concat(res));
