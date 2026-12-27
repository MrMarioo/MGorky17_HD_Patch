// node assemble.js low.mb low.uv out.msh : puts the new mesh into the original file; every other block stays byte for byte
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {loadMb} = require('./mesh.js');
const [lowFile, uvFile, out] = process.argv.slice(2), low = loadMb(lowFile), raw = fs.readFileSync(uvFile);
const uv = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const C = readChunks(fs.readFileSync(__dirname + '/../orig_all/denat.msh')), first = C.findIndex(c => c.type === 4);
const o = parseObject(...C.slice(first, first + 4).map(c => c.raw)), known = new Map(), verts = [], faces = [];
for (let i = 0; i < low.I.length; i += 3)
    faces.push([ 0, 1, 2 ].map(e => {
        const v = low.I[i + e], t = [ uv[(i + e) * 2], uv[(i + e) * 2 + 1] ],
              k = v + ' ' + t.map(x => x.toFixed(6)).join(' ');
        if (!known.has(k)) {
            known.set(k, verts.length);
            verts.push({p : Array.from(low.P.subarray(v * 3, v * 3 + 3)), uv : t, w : []});
        }
        return known.get(k);
    }));
const w = writeObject({...o, verts, faces});
fs.writeFileSync(out, Buffer.concat(C.map((c, i) => i >= first && i < first + 4 ? w[c.type] : c.raw)));
console.log('trojkaty', faces.length, 'punkty', verts.length);
