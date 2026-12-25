// node full_level.js file.g17l hd.png frame.bin|- out.png - composes the whole level as in the game
const {execFileSync : X} = require('child_process'), fs = require('fs'), L = require('../../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [, , lv, hd, kl, out] = process.argv, H = rd(hd), W = 1920, Hh = 1440, o = Buffer.alloc(W * Hh * 3);
process.chdir(__dirname);
for (const sx of [0, 320])
    for (const sy of [0, 240]) {
        const run = fig => {
            const e = {...process.env};
            delete e.FIG;
            if (fig)
                e.FIG = '1';
            const a = [ lv, 'a_320_120.raw', sx, sy, '_pl.raw' ].map(String);
            if (kl !== '-')
                a.push(kl);
            const t = X('./test.exe', a, {env : e}).toString();
            if (!fig)
                console.log(sx, sy, t.trim().split('\n').pop());
            return fs.readFileSync('_pl.raw');
        };
        const r0 = run(0), kg = fs.readFileSync('_pl.raw.kg'), r1 = kl !== '-' ? run(1) : r0;
        const K = (x, y, c, off) => kg[off + (Math.min(479, y) * 640 + Math.min(639, x)) * 4 + 2 - c];
        for (let y = 0; y < 480; y++)
            for (let x = 0; x < 640; x++) {
                if ((sx && x < 320 && sx === 320 && x + 320 < 480) || (sx === 0 && x >= 480) ||
                    (sy === 240 && y + 240 < 360) || (sy === 0 && y >= 360))
                    continue;
                const i = y * 640 + x, a = r0.readUInt16LE(i * 2), b = r1.readUInt16LE(i * 2);
                for (let j = 0; j < 2; j++)
                    for (let k = 0; k < 2; k++) {
                        const X0 = (x + sx) * 2 + k, Y0 = (y + sy) * 2 + j, q = (Y0 * W + X0) * 3;
                        if (a !== b) {
                            o[q] = (b >> 11) * 8;
                            o[q + 1] = (b >> 5 & 63) * 4;
                            o[q + 2] = (b & 31) * 8;
                            continue;
                        }
                        const hx = Math.floor((X0 + .5) * 1.5), hy = Math.floor((Y0 + .5) * 1.5),
                              h = (hy * 2880 + hx) * 3;
                        for (let c = 0; c < 3; c++)
                            o[q + c] = Math.min(255, H.rgb[h + c] * K(x, y, c, 0) / 127.5 + K(x, y, c, 640 * 480 * 4));
                    }
            }
    }
fs.writeFileSync(out, L.png({w : W, h : Hh, rgb : o, a : Buffer.alloc(W * Hh, 255)}));
