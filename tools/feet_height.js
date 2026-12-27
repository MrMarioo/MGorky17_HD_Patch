// node ../../tools/feet_height.js NAME.msh [new.msh] [animations] : lowest point per animation, original and new model (run in models/_test_anim)
const fs = require('fs'), A = require('./anim_lib.js');
const [f, file, only] = process.argv.slice(2), n = f.replace(/\.msh$/i, '').toLowerCase();
const L = fs.readdirSync('pliki'), find = e => L.find(x => x.toLowerCase() === n + e);
if (!find('.bfr')) {
    console.log(f, 'no motion file');
    process.exit();
}
const B = A.bfr('pliki/' + find('.bfr')), a = fs.readFileSync('pliki/' + find('.ani')), an = [];
let p = 4;
for (let c = a.readUInt32LE(0); c--;) {
    const l = a.readUInt32LE(p), nm = a.toString('latin1', p + 4, p + 4 + l);
    p += 4 + l;
    an.push([ nm.replace(/\0/g, ''), a.readUInt32LE(p), a.readUInt32LE(p + 4) ]);
    const k = a.readUInt32LE(p + 12);
    p += 16;
    for (let j = 0; j < k; j++)
        p += a.readUInt32LE(p) + 9;
}
const M = [ '../orig_all/' + f, file || '../raw_all/gfx_3d/' + f ].map(x => A.load(x));
const low = (O, k) => Math.min(...O.map(o => A.poseG(o, B, k).reduce((m, q) => Math.min(m, q[1]), 1e9)));
const top = O => Math.max(...O.map(o => o.verts.reduce((m, v) => Math.max(m, v.p[1]), -1e9)));
const rest = O => Math.min(...O.map(o => o.verts.reduce((m, v) => Math.min(m, v.p[1]), 1e9)));
console.log(f, 'at rest', M.map(O => rest(O).toFixed(2) + '..' + top(O).toFixed(2)).join('  new '));
for (const [nm, s, e] of an) {
    if (only && !only.split(',').includes(nm))
        continue;
    const v = [];
    for (let i = 0; i < 5; i++) {
        const k = Math.min(B.n - 1, Math.round(s + (e - s) * i / 4));
        v.push(M.map(O => low(O, k)));
    }
    const m = i => v.reduce((t, x) => t + x[i], 0) / v.length;
    console.log(nm.padEnd(18), 'original', m(0).toFixed(2), 'new', m(1).toFixed(2), 'difference', (m(1) - m(0)).toFixed(2));
}
