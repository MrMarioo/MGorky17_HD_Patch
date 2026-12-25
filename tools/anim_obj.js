// node anim_obj.js model.msh anim.bfr frame out.obj
const A = require('./anim_lib.js'), [ m, b, k, o ] = process.argv.slice(2), B = A.bfr(b);
let V = '', T = '', F = '', n = 0;
for (const q of A.load(m)) {
    A.poseG(q, B, +k).forEach((p, i) => {
        V += 'v ' + p.join(' ') + '\n';
        T += `vt ${q.verts[i].uv[0]} ${1 - q.verts[i].uv[1]}\n`;
    });
    for (const f of q.faces)
        F += 'f ' + f.map(i => `${i + n + 1}/${i + n + 1}`).join(' ') + '\n';
    n += q.verts.length;
}
require('fs').writeFileSync(o, V + T + F);
