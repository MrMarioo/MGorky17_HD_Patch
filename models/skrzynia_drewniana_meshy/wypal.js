// node wypal.js in.glb texture.png OUTDIR : flat colour and depth views (front, back, right, left, top, bottom) of the Meshy panel, 1312 pixels per unit; atlas.js cuts the boards out of them
const fs = require('fs'), SL = require('../../tools/spr_lib.js');
const lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [src, tex, dir] = process.argv.slice(2), t = readPng(tex), S = 1312;
const b = fs.readFileSync(src), jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type],
          C = {5126 : Float32Array, 5125 : Uint32Array, 5123 : Uint16Array}[a.componentType];
    if (v.byteStride && v.byteStride !== n * C.BYTES_PER_ELEMENT)
        throw Error('przeplatany bufor');
    const p = B0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    return new C(b.buffer.slice(b.byteOffset + p, b.byteOffset + p + a.count * n * C.BYTES_PER_ELEMENT));
};
if (j.meshes.length > 1 || j.meshes[0].primitives.length > 1 ||
    j.nodes.some(
        n => n.rotation || n.scale || n.translation || (n.matrix && n.matrix.some((x, i) => x !== (i % 5 ? 0 : 1)))))
    throw Error('wiecej niz jedna siatka albo przeksztalcenie w wezle');
const q = j.meshes[0].primitives[0], P = acc(q.attributes.POSITION), T = acc(q.attributes.TEXCOORD_0),
      I = acc(q.indices);
const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
for (let i = 0; i < P.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], P[i]);
    hi[i % 3] = Math.max(hi[i % 3], P[i]);
}
// [axis to the right, axis down, axis towards the camera], sign of each
const VIEWS = {
    front : [ [ 0, 1 ], [ 1, -1 ], [ 2, 1 ] ],
    back : [ [ 0, -1 ], [ 1, -1 ], [ 2, -1 ] ],
    right : [ [ 2, -1 ], [ 1, -1 ], [ 0, 1 ] ],
    left : [ [ 2, 1 ], [ 1, -1 ], [ 0, -1 ] ],
    top : [ [ 0, 1 ], [ 2, 1 ], [ 1, 1 ] ],
    bottom : [ [ 0, 1 ], [ 2, -1 ], [ 1, -1 ] ]
};
for (const [name, [ X, Y, Z ]] of Object.entries(VIEWS)) {
    const from = ([ a, s ]) => s > 0 ? lo[a] : -hi[a], w = Math.ceil((hi[X[0]] - lo[X[0]]) * S),
          h = Math.ceil((hi[Y[0]] - lo[Y[0]]) * S), im = Buffer.alloc(w * h * 3),
          dep = new Float32Array(w * h).fill(-9), x0 = from(X), y0 = from(Y);
    for (let i = 0; i < I.length; i += 3) {
        const id = [ I[i], I[i + 1], I[i + 2] ], x = id.map(k => (P[k * 3 + X[0]] * X[1] - x0) * S - .5),
              y = id.map(k => (P[k * 3 + Y[0]] * Y[1] - y0) * S - .5), d = id.map(k => P[k * 3 + Z[0]] * Z[1]),
              D = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
        if (Math.abs(D) < 1e-12)
            continue;
        for (let yy = Math.max(0, Math.ceil(Math.min(...y))); yy <= Math.min(h - 1, Math.floor(Math.max(...y))); yy++)
            for (let xx = Math.max(0, Math.ceil(Math.min(...x))); xx <= Math.min(w - 1, Math.floor(Math.max(...x)));
                 xx++) {
                const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / D,
                      c = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / D, e = 1 - a - c;
                if (a < 0 || c < 0 || e < 0)
                    continue;
                const k = yy * w + xx, z = a * d[0] + c * d[1] + e * d[2];
                if (z <= dep[k])
                    continue;
                dep[k] = z;
                const u = a * T[id[0] * 2] + c * T[id[1] * 2] + e * T[id[2] * 2],
                      v = a * T[id[0] * 2 + 1] + c * T[id[1] * 2 + 1] + e * T[id[2] * 2 + 1],
                      s = (Math.min(t.h - 1, Math.floor(v * t.h)) * t.w + Math.min(t.w - 1, Math.floor(u * t.w))) * 3;
                for (let g = 0; g < 3; g++)
                    im[k * 3 + g] = t.rgb[s + g];
            }
    }
    let holes = 0;
    for (const z of dep)
        holes += z < -8;
    fs.writeFileSync(dir + '/w_' + name + '.png', SL.png({w, h, rgb : im, a : Buffer.alloc(w * h, 255)}));
    fs.writeFileSync(dir + '/w_' + name + '.dep', Buffer.from(dep.buffer));
    console.log(name, w, h, 'puste piksele', holes);
}
