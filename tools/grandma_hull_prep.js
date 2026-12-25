'use strict';
const fs = require('fs'), zlib = require('zlib'), {readChunks, parseObject} = require('./msh_smooth.js');
const [inp, ji, texf, out, zm = '7.5'] = process.argv.slice(2), ZM = +zm;
const ps = fs.readFileSync(__dirname + '/obj_preview_tex.js', 'utf8');
const rp = new Function('fs', 'zlib',
          ps.slice(ps.indexOf('function readPng'), ps.indexOf('const crcT')) + ';return readPng;')(fs, zlib),
      T = rp(texf);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const isW = v => v.w.some(x => x[0] >= 22), col = uv => {
    const u = Math.min(T.w - 1, Math.max(0, Math.floor(uv[0] * T.w))),
          v = Math.min(T.h - 1, Math.max(0, Math.floor(uv[1] * T.h))), k = (v * T.w + u) * T.ch;
    return [ T.px[k], T.px[k + 1], T.px[k + 2] ];
};
const BODY = new Set([ 0, 1, 2, 9 ]), P = [];
for (const v of o.verts) {
    if (isW(v) || v.p[2] > ZM)
        continue;
    const dm = v.w.reduce((a, x) => x[1] > a[1] ? x : a)[0];
    if (!BODY.has(dm))
        continue;
    const c = col(v.uv);
    if (c[1] > c[0] * 0.93 && c[1] > c[2] * 1.25 && v.p[1] > 14)
        continue;
    P.push(v.p);
}
fs.writeFileSync(out, JSON.stringify({P}));
console.log('punkty otoczki', P.length);
