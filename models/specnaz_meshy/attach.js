// Weapon placement as in 0x428FF0: point = bone * (pivot + offset), rotation = bone * Rx * Ry * Rz of the angles stored in chunk 13.
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readChunks} = require('../../tools/msh_smooth.js');
exports.points = f => {
    const c = readChunks(fs.readFileSync(f)), a = c.find(x => x.type === 13).raw, v = c.find(x => x.type === 1).raw,
          r = {};
    let p = 12;
    for (let i = a.readUInt32LE(8); i--;) {
        const l = a.readUInt32LE(p), q = p + 4 + l, g = k => a.readFloatLE(q + k * 4), b = a.readUInt32LE(q + 24);
        const pivot = [ 0, 1, 2 ].map(k => v.readFloatLE(12 + b * 12 + k * 4));
        r[a.toString('latin1', p + 4, q)] = {bone : b, at : pivot.map((x, k) => x + g(k)), rot : [ g(3), g(4), g(5) ]};
        p = q + 28;
    }
    return r;
};
const mul = (a, b) => a.map((r, i) => r.map((_, j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j]));
exports.frame = (pt, B, k) => {
    const [x, y, z] = pt.rot, c = Math.cos, s = Math.sin,
                 m = k ? B.mat(k, pt.bone) : [ 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0 ];
    const M = [ 0, 1, 2 ].map(i => [m[i], m[3 + i], m[6 + i]]),
          R = mul(M, mul([ [ 1, 0, 0 ], [ 0, c(x), -s(x) ], [ 0, s(x), c(x) ] ],
                         mul([ [ c(y), 0, -s(y) ], [ 0, 1, 0 ], [ s(y), 0, c(y) ] ],
                             [ [ c(z), -s(z), 0 ], [ s(z), c(z), 0 ], [ 0, 0, 1 ] ])));
    return {R, at : M.map((r, i) => r[0] * pt.at[0] + r[1] * pt.at[1] + r[2] * pt.at[2] + m[9 + i])};
};
exports.place = (fr, v) => fr.R.map((r, i) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2] + fr.at[i]);
// k = relative scale (chunk 12 holds the drawing size of every model)
exports.weapon = (n, model) => {
    const
        f = '../raw_all/gfx_3d/' + n + '.msh',
        size = f => readChunks(fs.readFileSync(f)).find(x => x.type === 12).raw.readFloatLE(8),
        t = readChunks(fs.readFileSync(f)).find(x => x.type === 9).raw.toString('latin1', 12).replace(/\.3df.*$/s, '');
    return {o : A.load(f), tex : t, k : size(f) / size('../orig_all/' + model + '.msh')};
};
// animations of a model: [name, first frame, last frame]
exports.anims = f => {
    const a = fs.readFileSync(f), an = [];
    for (let i = 0, p = 4; i < a.readUInt32LE(0); i++) {
        const l = a.readUInt32LE(p), q = p + 4 + l;
        an.push([ a.toString('latin1', p + 4, q), a.readUInt32LE(q), a.readUInt32LE(q + 4) ]);
        p = q + 16;
        for (let k = a.readUInt32LE(q + 12); k > 0; k--)
            p += 9 + a.readUInt32LE(p);
    }
    return an;
};
