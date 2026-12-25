// .bfr = u32 frame count, then per frame a 4x3 matrix (48 B) per bone, then 24 B of bounds per frame. Skinning as in 0x4C65B0.
// poseG = pose after the vertex welding the game does on load (0x4C6A90).
const fs = require('fs'), {readChunks, parseObject} = require('./msh_smooth.js');
exports.load = f => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
    });
    return r;
};
exports.bfr = f => {
    const b = fs.readFileSync(f), n = b.readUInt32LE(0), st = (b.length - 4) / n, nb = Math.floor(st / 48);
    return {
        n,
        nb,
        st,
        mat : (k, j) => {
            const o = 4 + k * nb * 48 + j * 48;
            return Array.from({length : 12}, (_, i) => b.readFloatLE(o + i * 4));
        }
    };
};
exports.pose = (o, B, k) => {
    const M = Array.from({length : B.nb}, (_, j) => B.mat(k, j));
    return o.verts.map(v => {
        const q = [ 0, 0, 0 ], [ x, y, z ] = v.p;
        for (const [b, w] of v.w) {
            const m = M[b], g = w / 100;
            for (let i = 0; i < 3; i++)
                q[i] += (m[i] * x + m[3 + i] * y + m[6 + i] * z + m[9 + i]) * g;
        }
        return q;
    });
};
const key = v => v.p.map(x => Math.fround(x) + 0).join();
exports.key = key;
exports.poseG = (o, B, k) => {
    const P = exports.pose(o, B, k), m = new Map();
    o.verts.forEach((v, i) => m.set(key(v), P[i]));
    return o.verts.map(v => m.get(key(v)));
};
