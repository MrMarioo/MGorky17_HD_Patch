// node hd_tlo.js obraz.png(2880x2160, powiekszony obraz tla x3) wyj.g17h  -> plik tla HD dla hdtlo.h
const fs = require('fs'); const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
const readPng = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const im = readPng(process.argv[2]), W = im.w, H = im.h, k = 3; if (W % k || H % k) throw 'zly rozmiar';
const o = Buffer.alloc(16 + W * H * 4); o.write('G17H', 0); o.writeInt32LE(W, 4); o.writeInt32LE(H, 8); o.writeInt32LE(k, 12);
for (let i = 0; i < W * H; i++) { o[16 + i * 4] = im.rgb[i * 3 + 2]; o[17 + i * 4] = im.rgb[i * 3 + 1]; o[18 + i * 4] = im.rgb[i * 3]; o[19 + i * 4] = 255; }
fs.writeFileSync(process.argv[3], o); console.log(process.argv[3], W, 'x', H, 'skala', k, o.length, 'B');
