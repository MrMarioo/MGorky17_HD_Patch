// node bake.js in.glb texture.png OUT_DIR : flat views of the four walls of the Meshy basin (s_*.png), 1000 px per GLB unit, without the dot pattern that Meshy puts on every surface
const fs = require('fs'), {readPng, writePng, clamp, unweave} = require('./lib.js');
const [src, tex, dir] = process.argv.slice(2), t = readPng(tex), D = 1000, SS = 2;
const b = fs.readFileSync(src), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type];
    const C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
    if (v.byteStride && v.byteStride !== n * C.BYTES_PER_ELEMENT)
        throw Error('przeplatany bufor');
    const p = B0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(b.buffer.slice(b.byteOffset + p, b.byteOffset + p + a.count * n * C.BYTES_PER_ELEMENT));
};
if (j.meshes.length > 1 || j.meshes[0].primitives.length > 1 ||
    j.nodes.some(
        n => n.rotation || n.scale || n.translation || (n.matrix && n.matrix.some((x, i) => x !== (i % 5 ? 0 : 1)))))
    throw Error('wiecej niz jedna siatka albo przeksztalcenie w wezle');
const q = j.meshes[0].primitives[0], P = acc(q.attributes.POSITION), T = acc(q.attributes.TEXCOORD_0);
const I = acc(q.indices);
const VIEWS = {
    front : {U : [ 1, 0, 0 ], N : [ 0, 0, 1 ], near : .26, w : 1910},
    right : {U : [ 0, 0, -1 ], N : [ 1, 0, 0 ], near : .85, w : 740},
    back : {U : [ -1, 0, 0 ], N : [ 0, 0, -1 ], near : .27, w : 1910},
    left : {U : [ 0, 0, 1 ], N : [ -1, 0, 0 ], near : .85, w : 740}
};
const h = 730;

for (const [name, f] of Object.entries(VIEWS)) {
    const w = f.w, W = w * SS, H = h * SS, S = D * SS, im = new Uint8Array(W * H * 3);
    const dep = new Float32Array(W * H).fill(-9);
    const dot = (A, i) => A[0] * P[i * 3] + A[1] * P[i * 3 + 1] + A[2] * P[i * 3 + 2];
    for (let i = 0; i < I.length; i += 3) {
        const id = [ I[i], I[i + 1], I[i + 2] ], d = id.map(k => dot(f.N, k));
        if (Math.max(...d) < f.near)
            continue;
        const x = id.map(k => dot(f.U, k) * S + W / 2 - .5), y = id.map(k => H / 2 - P[k * 3 + 1] * S - .5);
        const A = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
        if (Math.abs(A) < 1e-12)
            continue;
        const y1 = Math.min(H - 1, Math.floor(Math.max(...y))), x1 = Math.min(W - 1, Math.floor(Math.max(...x)));
        for (let yy = Math.max(0, Math.ceil(Math.min(...y))); yy <= y1; yy++)
            for (let xx = Math.max(0, Math.ceil(Math.min(...x))); xx <= x1; xx++) {
                const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / A;
                const c = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / A, e = 1 - a - c;
                if (a < 0 || c < 0 || e < 0)
                    continue;
                const z = a * d[0] + c * d[1] + e * d[2], k = yy * W + xx;
                if (z <= dep[k])
                    continue;
                dep[k] = z;
                const uu = a * T[id[0] * 2] + c * T[id[1] * 2] + e * T[id[2] * 2];
                const vv = a * T[id[0] * 2 + 1] + c * T[id[1] * 2 + 1] + e * T[id[2] * 2 + 1];
                const s = (clamp(Math.floor(vv * t.h), 0, t.h - 1) * t.w + clamp(Math.floor(uu * t.w), 0, t.w - 1)) * 3;
                for (let g = 0; g < 3; g++)
                    im[k * 3 + g] = t.rgb[s + g];
            }
    }
    const flat = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            for (let e = 0; e < SS * SS; e++)
                for (let g = 0; g < 3; g++)
                    flat[(y * w + x) * 3 + g] += im[((y * SS + (e / SS | 0)) * W + x * SS + e % SS) * 3 + g] / SS / SS;
    writePng(`${dir}/s_${name}.png`, w, h, unweave(flat, w, h, 3.4, 20, .1));
    console.log(name, w, h);
}
