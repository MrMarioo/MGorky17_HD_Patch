// node msh_weld_split.js in.msh out.msh bones [offset=0.02]
// Nudges the vertices a detachable part shares with the rest, because the game welds equal positions on load (0x4C6A90).
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js'),
      {key} = require('./anim_lib.js');
const [i, o, bs, e = '0.02'] = process.argv.slice(2), S = new Set(bs.split(',').map(Number)),
                     ch = readChunks(fs.readFileSync(i)), res = [];
for (let q = 0; q < ch.length; q++) {
    if (ch[q].type !== 4) {
        res.push(ch[q].raw);
        continue;
    }
    const ob = parseObject(ch[q].raw, ch[q + 1].raw, ch[q + 2].raw, ch[q + 3].raw),
          inS = v => v.w.every(x => S.has(x[0])), H = ob.verts.filter(inS),
          R = new Set(ob.verts.filter(v => !inS(v)).map(key));
    if (H.length) {
        const c = [ 0, 1, 2 ].map(k => H.reduce((s, v) => s + v.p[k], 0) / H.length);
        let n = 0;
        for (const v of H)
            if (R.has(key(v))) {
                const d = v.p.map((x, k) => c[k] - x), l = Math.hypot(...d) || 1;
                v.p = v.p.map((x, k) => x + d[k] / l * e);
                n++;
            }
        console.log('przesuniete', n, 'zostalo wspolnych', H.filter(v => R.has(key(v))).length);
    }
    const r = writeObject(ob);
    for (const z of [4, 5, 6, 7])
        res.push(r[z]);
    q += 3;
}
fs.writeFileSync(o, Buffer.concat(res));
