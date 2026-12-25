// node glb2obj.js in.glb out.obj tex_out(.jpg/.png)  - single-mesh GLB -> OBJ (v, vt, f) + embedded base color texture
const fs = require('fs');
const [, , inp, out, texOut] = process.argv;
const b = fs.readFileSync(inp);
const jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), binOff = 20 + jl + 8;
const view = i => {
    const v = j.bufferViews[i];
    return b.subarray(binOff + (v.byteOffset || 0), binOff + (v.byteOffset || 0) + v.byteLength);
};
const acc = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], buf = view(a.bufferView).subarray(a.byteOffset || 0),
          n = {SCALAR : 1, VEC2 : 2, VEC3 : 3, VEC4 : 4}[a.type];
    const cs = {5126 : 4, 5125 : 4, 5123 : 2, 5121 : 1}[a.componentType], st = v.byteStride || cs * n,
          rd = {5126 : 'readFloatLE',
              5125 : 'readUInt32LE',
              5123 : 'readUInt16LE',
              5121 : 'readUInt8'}[a.componentType];
    const o = new (a.componentType === 5126 ? Float32Array : Uint32Array)(a.count * n);
    for (let k = 0; k < a.count; k++)
        for (let c = 0; c < n; c++)
            o[k * n + c] = buf[rd](k * st + c * cs);
    return o;
};
const p = j.meshes[0].primitives[0], P = acc(p.attributes.POSITION), T = acc(p.attributes.TEXCOORD_0),
      I = acc(p.indices);
const L = [];
for (let i = 0; i < P.length; i += 3)
    L.push(`v ${P[i]} ${P[i + 1]} ${P[i + 2]}`);
for (let i = 0; i < T.length; i += 2)
    L.push(`vt ${T[i]} ${1 - T[i + 1]}`);
for (let i = 0; i < I.length; i += 3) {
    const a = I[i] + 1, c = I[i + 1] + 1, d = I[i + 2] + 1;
    L.push(`f ${a}/${a} ${c}/${c} ${d}/${d}`);
}
fs.writeFileSync(out, L.join('\n'));
if (texOut && j.images) {
    fs.writeFileSync(texOut, view(j.images[0].bufferView));
}
console.log('wierzch', P.length / 3, 'tr', I.length / 3);
