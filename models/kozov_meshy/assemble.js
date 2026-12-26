// node assemble.js body.msh orig.msh parts.json labels.json out.msh : the seven objects of the original (0 cap = one point inside the head, 1 collar, 2-3 pouches, 4-5 bags, 6 body)
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js');
const [inp, orig, partsF, labelsF, out] = process.argv.slice(2), read = f => {
    const ch = readChunks(fs.readFileSync(f)), at = ch.flatMap((c, i) => c.type === 4 ? [ i ] : []);
    return {ch, at, ob : at.map(i => parseObject(ch[i].raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw))};
};
const B = read(inp).ob[6], O = read(orig), parts = JSON.parse(fs.readFileSync(partsF)),
      label = new Set(JSON.parse(fs.readFileSync(labelsF)));

const pick = take => {
    const id = new Map(), verts = [], faces = [];
    for (const f of B.faces)
        if (take(f))
            faces.push(f.map(i => {
                if (!id.has(i)) {
                    id.set(i, verts.length);
                    verts.push(B.verts[i]);
                }
                return id.get(i);
            }));
    return {verts, faces};
};
const inCollar = f => f.every(i => label.has(B.verts[i].uv.map(Math.fround).join()));
// the game welds points at the same place, so a rigid part is drawn in by 0.2% to share none with the body
const rigid = (name, bone) => {
    const {uv, F} = parts[name], C = [ 0, 1, 2 ].map(k => parts[name].V.reduce((t, p) => t + p[k], 0) / uv.length),
               V = parts[name].V.map(p => p.map((x, k) => x + (C[k] - x) * .002));
    return {
        verts : V.map((p, i) => ({p, uv : uv[i], w : [ [ bone, 100 ] ]})),
        faces : Array.from({length : F.length / 3}, (_, i) => F.slice(i * 3, i * 3 + 3))
    };
};
const cap = {
    verts : O.ob[0].verts.map(v => ({p : [ 0, 26, -1.2 ], uv : v.uv, w : [ [ 15, 100 ] ]})),
    faces : O.ob[0].faces
};
const all = [
    cap, pick(inCollar), rigid('pouchR', 30), rigid('pouchL', 29), rigid('bagTop', 12), rigid('bagLow', 11),
    pick(f => !inCollar(f))
];

const res = [];
let k = 0;
for (let i = 0; i < O.ch.length; i++) {
    if (O.ch[i].type !== 4) {
        res.push(O.ch[i].raw);
        continue;
    }
    const r = writeObject(all[k++]);
    res.push(r[4], r[5], r[6], r[7]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
console.log('obiekty', all.map(x => x.faces.length).join(' '), 'razem', all.reduce((t, x) => t + x.faces.length, 0));
