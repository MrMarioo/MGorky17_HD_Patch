// node wypal.js in.glb texture.png OUT_DIR : renders the Meshy model straight on from six sides, OUT_DIR/v_<side>.png, Z pixels per GLB unit, centre of the picture = origin of the model
const fs = require('fs'), {readPng, save} = require('./lib.js'), {VIEW} = require('./uklad.js');
const [glb, tex, dir] = process.argv.slice(2), t = readPng(tex), b = fs.readFileSync(glb), jl = b.readUInt32LE(12),
                 j = JSON.parse(b.toString('utf8', 20, 20 + jl)), B0 = 28 + jl;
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
const {W, H, Z, A} = VIEW, c = Math.cos(A), s = Math.sin(A);
const SIDES = {
    front : [ [ 1, 0, 0 ], [ 0, -1, 0 ], [ 0, 0, 1 ] ],
    slope : [ [ 1, 0, 0 ], [ 0, -c, s ], [ 0, s, c ] ],
    right : [ [ 0, 0, -1 ], [ 0, -1, 0 ], [ 1, 0, 0 ] ],
    left : [ [ 0, 0, 1 ], [ 0, -1, 0 ], [ -1, 0, 0 ] ],
    back : [ [ -1, 0, 0 ], [ 0, -1, 0 ], [ 0, 0, -1 ] ],
    top : [ [ 1, 0, 0 ], [ 0, 0, 1 ], [ 0, 1, 0 ] ]
};
for (const [name, [ U, V, D ]] of Object.entries(SIDES)) {
    const im = Buffer.alloc(W * H * 3), dep = new Float32Array(W * H).fill(-9),
          dot = (a, i) => a[0] * P[i * 3] + a[1] * P[i * 3 + 1] + a[2] * P[i * 3 + 2];
    for (let i = 0; i < I.length; i += 3) {
        const id = [ I[i], I[i + 1], I[i + 2] ], x = id.map(k => W / 2 + dot(U, k) * Z - .5),
              y = id.map(k => H / 2 + dot(V, k) * Z - .5), d = id.map(k => dot(D, k)),
              Q = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2]);
        if (Math.abs(Q) < 1e-12)
            continue;
        for (let yy = Math.max(0, Math.ceil(Math.min(...y))); yy <= Math.min(H - 1, Math.floor(Math.max(...y))); yy++)
            for (let xx = Math.max(0, Math.ceil(Math.min(...x))); xx <= Math.min(W - 1, Math.floor(Math.max(...x)));
                 xx++) {
                const a = ((y[1] - y[2]) * (xx - x[2]) + (x[2] - x[1]) * (yy - y[2])) / Q,
                      e = ((y[2] - y[0]) * (xx - x[2]) + (x[0] - x[2]) * (yy - y[2])) / Q, g = 1 - a - e;
                if (a < 0 || e < 0 || g < 0)
                    continue;
                const z = a * d[0] + e * d[1] + g * d[2], k = yy * W + xx;
                if (z <= dep[k])
                    continue;
                dep[k] = z;
                const uu = a * T[id[0] * 2] + e * T[id[1] * 2] + g * T[id[2] * 2],
                      vv = a * T[id[0] * 2 + 1] + e * T[id[1] * 2 + 1] + g * T[id[2] * 2 + 1],
                      o = (Math.min(t.h - 1, Math.floor(vv * t.h)) * t.w + Math.min(t.w - 1, Math.floor(uu * t.w))) * 3;
                for (let h = 0; h < 3; h++)
                    im[k * 3 + h] = t.rgb[o + h];
            }
    }
    save(dir + '/v_' + name + '.png', W, H, im);
}
console.log('rzuty', Object.keys(SIDES).join(' '), W + 'x' + H);
