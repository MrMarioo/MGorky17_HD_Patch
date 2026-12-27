// node picture.js in.glb out.jpg : the colour picture stored in the file from Meshy
const fs = require('fs'), [ input, output ] = process.argv.slice(2), b = fs.readFileSync(input), n = b.readUInt32LE(12);
const J = JSON.parse(b.toString('utf8', 20, 20 + n)), base = J.materials[0].pbrMetallicRoughness.baseColorTexture.index;
const v = J.bufferViews[J.images[J.textures[base].source].bufferView], from = 28 + n + (v.byteOffset || 0);
fs.writeFileSync(output, b.subarray(from, from + v.byteLength));
