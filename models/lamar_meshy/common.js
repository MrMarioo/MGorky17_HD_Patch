const fs = require('fs'), tool = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
module.exports = {
    dot,
    sub,
    add : (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    times : (a, k) => a.map(x => x * k),
    cross : (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len : a => Math.hypot(a[0], a[1], a[2]),
    clamp : (x, a, b) => Math.min(b, Math.max(a, x)),
    ramp : x => {
        x = Math.min(1, Math.max(0, x));
        return x * x * (3 - 2 * x);
    },
    readPng : new Function('require',
        tool.slice(0, tool.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require),
    // reads the Meshy model, scaled to the height of the original, set on its ground and moved by back along z
    loadGlb : (file, low, high, back = 0) => {
        const G = fs.readFileSync(file), n = G.readUInt32LE(12), J = JSON.parse(G.toString('utf8', 20, 20 + n));
        const read = (i, w) => {
            const a = J.accessors[i], v = J.bufferViews[a.bufferView];
            const C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
            const o = G.byteOffset + 28 + n + (v.byteOffset || 0) + (a.byteOffset || 0);
            return new C(G.buffer.slice(o, o + a.count * w * C.BYTES_PER_ELEMENT));
        };
        const prim = J.meshes[0].primitives[0], P = read(prim.attributes.POSITION, 3),
              T = read(prim.attributes.TEXCOORD_0, 2), I = read(prim.indices, 1);
        let y0 = 1e9, y1 = -1e9;
        for (let i = 1; i < P.length; i += 3) {
            y0 = Math.min(y0, P[i]);
            y1 = Math.max(y1, P[i]);
        }
        const s = (high - low) / (y1 - y0);
        return {
            P : Array.from({length : P.length / 3},
                (_, i) => [P[i * 3] * s, (P[i * 3 + 1] - y0) * s + low, P[i * 3 + 2] * s + back].map(Math.fround)),
            T : Array.from({length : T.length / 2}, (_, i) => [T[i * 2], T[i * 2 + 1]]),
            F : Array.from({length : I.length / 3}, (_, i) => [I[i * 3], I[i * 3 + 1], I[i * 3 + 2]])
        };
    }
};
