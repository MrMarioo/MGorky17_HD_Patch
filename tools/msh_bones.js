// node msh_bones.js in.msh - centroid and size of every bone's dominant region
const {readChunks, parseObject} = require('./msh_smooth.js');
const c = readChunks(require('fs').readFileSync(process.argv[2]));
c.forEach((x, i) => {
    if (x.type === 4 && c[i + 3]?.type === 7) {
        const o = parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw), m = {};
        for (const v of o.verts) {
            const b = [...v.w ].sort((a, b) => b[1] - a[1])[0][0];
            (m[b] ??= []).push(v.p)
        }
        console.log('obiekt', o.verts.length);
        for (const b in m)
            console.log(' ', b, m[b].length,
                [ 0, 1, 2 ].map(k => (m[b].reduce((s, p) => s + p[k], 0) / m[b].length).toFixed(1)).join(' '));
    }
});
