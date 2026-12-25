// node msh_arm_guard.js in.msh out.msh "20,21,22;26,27,28" [upperArmBones "19;25"]
// Walks the mesh surface from each hand: forearm/hand bones are only allowed near the hand (<8), and the forearm/hand
// itself may use only its own arm bones. Stops spikes ("wings") where a hand hangs close to a thigh or pouch.
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, low, up] = process.argv.slice(2);
const ch = readChunks(fs.readFileSync(inp)), L = low.split(';').map(s => new Set(s.split(',').map(Number))),
      U = up.split(';').map(Number), res = [];
for (let i = 0; i < ch.length; i++) {
    if (!(ch[i].type === 4 && ch[i + 3]?.type === 7)) {
        res.push(ch[i].raw);
        continue;
    }
    const o = parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw);
    if (o.verts.length < 1000) {
        for (let k = 0; k < 4; k++)
            res.push(ch[i + k].raw);
        i += 3;
        continue;
    }
    const id = new Map(), w = o.verts.map(v => {
        const k = v.p.map(x => x.toFixed(4)).join();
        if (!id.has(k))
            id.set(k, id.size);
        return id.get(k);
    }),
          N = id.size, pos = [];
    o.verts.forEach((v, k) => pos[w[k]] = v.p);
    const adj = Array.from({length : N}, () => new Set());
    for (const f of o.faces)
        for (let k = 0; k < 3; k++) {
            const a = w[f[k]], b = w[f[(k + 1) % 3]];
            if (a !== b) {
                adj[a].add(b);
                adj[b].add(a);
            }
        }
    L.forEach((set, s) => {
        const dom = o.verts.map(v => [...v.w].sort((a, b) => b[1] - a[1])[0][0]);
        const hand = Math.max(...set), hv = o.verts.map((v, k) => k).filter(k => dom[k] === hand);
        const c = [ 0, 1, 2 ].map(k => hv.map(j => o.verts[j].p[k]).sort((a, b) => a - b)[hv.length >> 1]);
        let seed = hv[0], bd = 1e9;
        for (const j of hv) {
            const d = Math.hypot(...o.verts[j].p.map((x, k) => x - c[k]));
            if (d < bd) {
                bd = d;
                seed = j;
            }
        }
        const D = new Float64Array(N).fill(Infinity), B = [];
        D[w[seed]] = 0;
        const push = (d, v) => { (B[Math.floor(d * 20)] ??= []).push([ d, v ]); };
        push(0, w[seed]);
        for (let b = 0; b < B.length; b++)
            for (let q = 0; B[b] && q < B[b].length; q++) {
                const [d, v] = B[b][q];
                if (d > D[v])
                    continue;
                for (const n of adj[v]) {
                    const e = d + Math.hypot(...pos[v].map((x, k) => x - pos[n][k]));
                    if (e < D[n]) {
                        D[n] = e;
                        push(e, n);
                    }
                }
            }
        let a = 0, z = 0;
        o.verts.forEach((v, k) => {
            const d = D[w[k]];
            if (d > 9 && v.w.some(x => set.has(x[0]))) {
                a++;
                const r = v.w.filter(x => !set.has(x[0]));
                v.fix = !r.length;
                v.w = r.length ? r : v.w;
            } else if (d < 5 && v.w.some(x => !set.has(x[0]) && x[0] !== U[s])) {
                z++;
                const r = v.w.filter(x => set.has(x[0]) || x[0] === U[s]);
                v.w = r.length ? r : [ [ hand, 100 ] ];
            }
        });
        // vertices that had only arm weights far from the arm: copy from the nearest clean neighbour vertex
        const bad = o.verts.filter(v => v.fix);
        for (const v of bad) {
            let b = null, m = 1e9;
            for (const [k, u] of o.verts.entries()) {
                if (u.fix || D[w[k]] < 9 || u.w.some(x => set.has(x[0])))
                    continue;
                const d = Math.hypot(...u.p.map((x, j) => x - v.p[j]));
                if (d < m) {
                    m = d;
                    b = u;
                }
            }
            v.w = b.w.map(x => [...x]);
        }
        bad.forEach(v => delete v.fix);
        console.log(`reka ${hand}: poza reka z wagami dloni/przedramienia ${a} (w tym calkiem blednych ${
            bad.length}), w rece z obcymi koscmi ${z}`);
    });
    for (const v of o.verts) {
        const s = v.w.reduce((a, x) => a + x[1], 0);
        v.w = v.w.map(([ b, x ]) => [b, x * 100 / s]);
    }
    const r = writeObject(o);
    for (const k of [4, 5, 6, 7])
        res.push(r[k]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
