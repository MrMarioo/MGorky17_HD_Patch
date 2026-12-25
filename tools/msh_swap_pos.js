// node msh_swap_pos.js weights.msh positions.msh out.msh - same mesh aligned two ways: weights/faces from the first, vertices from the second
const fs = require('fs');
const {readChunks, parseObject} = require('./msh_smooth.js');
const [a, b, out] = process.argv.slice(2);
const A = readChunks(fs.readFileSync(a)), B = readChunks(fs.readFileSync(b));
if (A.length !== B.length)
    throw new Error('chunk count');
const objs = x => x.map((c, i) => i).filter(i => x[i].type === 4 && x[i + 3]?.type === 7);
const get = (x, i) => parseObject(x[i].raw, x[i + 1].raw, x[i + 2].raw, x[i + 3].raw);
for (const i of objs(A)) {
    const p = get(A, i), q = get(B, i);
    if (p.verts.length !== q.verts.length ||
        p.verts.some((v, k) => v.uv[0] !== q.verts[k].uv[0] || v.uv[1] !== q.verts[k].uv[1]) ||
        JSON.stringify(p.faces) !== JSON.stringify(q.faces))
        throw new Error('different mesh in object at ' + i);
    let m = 0;
    p.verts.forEach((v, k) => { m = Math.max(m, Math.hypot(...v.p.map((x, j) => x - q.verts[k].p[j]))); });
    console.log('obiekt', p.verts.length, 'max przesuniecie', m.toFixed(2));
    A[i].raw = B[i].raw;
}
fs.writeFileSync(out, Buffer.concat(A.map(c => c.raw)));
