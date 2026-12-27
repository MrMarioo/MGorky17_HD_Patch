// node crew.js model.msh FOLDER : puts the three heroes on the dinghy in the first frame of their pose from the game (animation "pont*still"), writes FOLDER/crew_<name>.json and counts their points inside each part of the dinghy
const fs = require('fs'), A = require('../../tools/anim_lib.js');
const {cross} = require('./layout.js'), [ model, folder ] = process.argv.slice(2), FILES = '../_test_anim/pliki/';
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ranges = f => {
    const b = fs.readFileSync(f), list = [];
    let p = 4;
    const int = () => b.readUInt32LE((p += 4) - 4), text = () => {
        const n = int();
        return b.toString('latin1', p, p += n);
    };
    for (let i = b.readUInt32LE(0); i--;) {
        const name = text(), start = int();
        p += 8;
        for (let k = int(); k--;)
            p += b.readUInt32LE(p) + 9;
        list.push([ name, start ]);
    }
    return list;
};
// closed solids of the dinghy
const o = A.load(model)[0], up = new Map(), key = v => v.p.map(x => Math.fround(x)).join(), root = k => {
    while (up.get(k) !== k)
        k = up.get(k);
    return k;
};
o.verts.forEach(v => up.set(key(v), key(v)));
o.faces.forEach(t => t.forEach(i => up.set(root(key(o.verts[i])), root(key(o.verts[t[0]])))));
const solids = new Map();
for (const t of o.faces) {
    const r = root(key(o.verts[t[0]])), P = t.map(i => o.verts[i].p);
    solids.has(r) || solids.set(r, []);
    solids.get(r).push(P);
}
const list = [...solids.values() ].map(f => {
    const p = f.flat(), box = [ 0, 1, 2 ].map(k => [Math.min(...p.map(q => q[k])), Math.max(...p.map(q => q[k]))]);
    return {f, box, mid : box.map(b => ((b[0] + b[1]) / 2).toFixed(1)).join(' ')};
});
const inside = (s, p) => {
    if (s.box.some((b, k) => p[k] < b[0] || p[k] > b[1]))
        return false;
    let sum = 0;
    for (const [a, b, c] of s.f) {
        const x = sub(a, p), y = sub(b, p), z = sub(c, p), l = [ x, y, z ].map(q => Math.hypot(...q));
        sum += 2 * Math.atan2(dot(x, cross(y, z)),
                       l[0] * l[1] * l[2] + dot(x, y) * l[2] + dot(y, z) * l[0] + dot(z, x) * l[1]);
    }
    return Math.abs(sum) > 6;
};
for (const name of ['owicz', 'sulivan', 'trantin']) {
    const [anim, start] = ranges(FILES + name + '.ani').find(x => /^pont.*still/i.test(x[0])),
                 B = A.bfr(FILES + name + '.bfr');
    const pose = file => A.load(file).map(m => {
        const p = A.poseG(m, B, start);
        return {verts : m.verts.map((v, i) => ({p : p[i], uv : v.uv})), faces : m.faces};
    });
    const now = pose('../raw_all/gfx_3d/' + name + '.msh'), was = pose('../orig_all/' + name + '.msh');
    fs.writeFileSync(folder + '/crew_' + name + '.json', JSON.stringify(now));
    fs.writeFileSync(folder + '/crew_' + name + '_orig.json', JSON.stringify(was));
    const pts = now.flatMap(m => m.verts.map(v => v.p)),
          low = m => Math.min(...m.flatMap(x => x.verts.map(v => v.p[1])));
    console.log(name, anim, 'klatka', start, '| punktow', pts.length, '| najnizej', low(was).toFixed(2),
        'model oryginalny,', low(now).toFixed(2), 'obecny');
    for (const s of list) {
        const n = pts.filter(p => inside(s, p)).length;
        if (n)
            console.log('    w bryle ze srodkiem', s.mid, 'punktow', n);
    }
}
