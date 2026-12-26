// node mirror.js in.glb out.glb : mirrors a single-mesh GLB at x = 0 (positions and winding, normals are recomputed later)
const fs = require('fs'), [ inp, out ] = process.argv.slice(2), b = fs.readFileSync(inp), jl = b.readUInt32LE(12);
const J = JSON.parse(b.toString('utf8', 20, 20 + jl)), p = J.meshes[0].primitives[0];
const at = a => 28 + jl + (J.bufferViews[a.bufferView].byteOffset || 0) + (a.byteOffset || 0);
const V = J.accessors[p.attributes.POSITION], I = J.accessors[p.indices], s = I.componentType === 5125 ? 4 : 2;
for (let k = 0, q = at(V); k < V.count; k++, q += 12)
    b.writeFloatLE(-b.readFloatLE(q), q);
for (let k = 0, q = at(I); k < I.count; k += 3, q += 3 * s) {
    const t = Buffer.from(b.subarray(q + s, q + 2 * s));
    b.copy(b, q + s, q + 2 * s, q + 3 * s);
    t.copy(b, q + 2 * s);
}
fs.writeFileSync(out, b);
