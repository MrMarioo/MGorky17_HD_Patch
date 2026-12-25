const fs = require('fs'), zlib = require('zlib'),
      b = fs.readFileSync('D:/Steam/steamapps/common/Gorky 17/dat/common/sprite.dat'), n = b.readUInt32LE(0);
fs.writeFileSync('header.txt', '');
const out = {};
for (let i = 0; i < n; i++) {
    const o = 32 + i * 128, nm = b.toString('latin1', o + 16, o + 128).replace(/\0.*$/s, ''), a = b.readUInt32LE(o),
          l = b.readUInt32LE(o + 4);
    if (!nm)
        continue;
    const f = 'orig/' + nm.replace(/\\/g, '__');
    fs.writeFileSync(f, b.subarray(a, a + l));
}
for (const x of ['icons__sullivan.spr', 'icons__garcia.spr', 'icons__riffle.spr'])
    console.log(x, fs.readFileSync('orig/' + x).subarray(0, 96).toString('hex').replace(/(.{8})/g, '$1 '));
console.log(b.subarray(32, 32 + 256).toString('hex').replace(/(.{8})/g, '$1 '));
