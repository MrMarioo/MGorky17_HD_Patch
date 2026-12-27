const fs = require('fs');
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => times(a, 1 / (len(a) || 1));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ramp = x => {
    x = clamp(x, 0, 1);
    return x * x * (3 - 2 * x);
};
Object.assign(exports, {sub, add, times, dot, cross, len, unit, clamp, ramp});

exports.loadGlb = file => {
    const b = fs.readFileSync(file), n = b.readUInt32LE(12), J = JSON.parse(b.toString('utf8', 20, 20 + n));
    const read = (i, w) => {
        const a = J.accessors[i], v = J.bufferViews[a.bufferView];
        const C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
        const o = b.byteOffset + 28 + n + (v.byteOffset || 0) + (a.byteOffset || 0);
        return new C(b.buffer.slice(o, o + a.count * w * C.BYTES_PER_ELEMENT));
    };
    const prim = J.meshes[0].primitives[0];
    return {
        P : read(prim.attributes.POSITION, 3),
        T : read(prim.attributes.TEXCOORD_0, 2),
        I : Uint32Array.from(read(prim.indices, 1))
    };
};

// .mb = u32 vertices, u32 triangles, positions, texture coordinates, triangles
exports.saveMb = (file, m) => {
    const h = Buffer.alloc(8), raw = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    h.writeUInt32LE(m.P.length / 3, 0);
    h.writeUInt32LE(m.I.length / 3, 4);
    fs.writeFileSync(file, Buffer.concat([ h, raw(m.P), raw(m.T), raw(m.I) ]));
};
exports.loadMb = file => {
    const b = fs.readFileSync(file), v = b.readUInt32LE(0), t = b.readUInt32LE(4);
    const cut = (o, n) => b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * 4);
    return {
        P : new Float32Array(cut(8, v * 3)),
        T : new Float32Array(cut(8 + v * 12, v * 2)),
        I : new Uint32Array(cut(8 + v * 20, t * 3))
    };
};

// drops unused vertices
exports.compact = m => {
    const id = new Int32Array(m.P.length / 3).fill(-1), I = new Uint32Array(m.I.length);
    let n = 0;
    m.I.forEach((v, k) => {
        if (id[v] < 0)
            id[v] = n++;
        I[k] = id[v];
    });
    const P = new Float32Array(n * 3), T = new Float32Array(n * 2);
    id.forEach((k, v) => {
        if (k < 0)
            return;
        P.set(m.P.subarray(v * 3, v * 3 + 3), k * 3);
        T.set(m.T.subarray(v * 2, v * 2 + 2), k * 2);
    });
    return {P, T, I};
};

// number of the first vertex with the same place
exports.weld = P => {
    const seen = new Map(), W = new Int32Array(P.length / 3);
    for (let i = 0; i < W.length; i++) {
        const k = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2], v = seen.get(k);
        if (v === undefined)
            seen.set(k, i);
        W[i] = v === undefined ? i : v;
    }
    return W;
};

// edges that do not join exactly two triangles facing the same way
exports.edges = I => {
    const E = new Map(), N = 4194304, bad = [];
    for (let i = 0; i < I.length; i += 3)
        for (let e = 0; e < 3; e++) {
            const k = I[i + e] * N + I[i + (e + 1) % 3];
            E.set(k, (E.get(k) || 0) + 1);
        }
    for (const [k, n] of E) {
        const a = Math.floor(k / N), b = k % N;
        if (n !== 1 || E.get(b * N + a) !== 1)
            bad.push([ a, b ]);
    }
    return {open : bad.length, bad};
};

exports.normals = (P, I) => {
    const N = new Float32Array(P.length);
    for (let i = 0; i < I.length; i += 3) {
        const [a, b, c] = [ 0, 1, 2 ].map(e => P.subarray(I[i + e] * 3, I[i + e] * 3 + 3));
        const x = unit(cross(sub(b, a), sub(c, a)));
        for (let e = 0; e < 3; e++)
            for (let k = 0; k < 3; k++)
                N[I[i + e] * 3 + k] += x[k];
    }
    for (let i = 0; i < N.length; i += 3)
        N.set(unit(N.subarray(i, i + 3)), i);
    return N;
};

// Meshy stands the body up: this lays it on its back at the scale and place of the original
const SCALE = 21.2, SHIFT = [ .87, 4.685, -.4 ];
exports.layDown = P => {
    for (let i = 0; i < P.length; i += 3) {
        const [x, y, z] = P.subarray(i, i + 3);
        P[i] = x * SCALE + SHIFT[0];
        P[i + 1] = z * SCALE + SHIFT[1];
        P[i + 2] = -y * SCALE + SHIFT[2];
    }
};
