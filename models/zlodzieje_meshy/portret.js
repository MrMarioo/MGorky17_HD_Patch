// node portret.js : cuts both portraits out of the dialogue sheet onto the grey background of the model sheets
const fs = require('fs'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const t = readPng('../../assets/2_ikony/nowe/portrety_3.png'), W = 440, H = 420, Z = 2, GREY = 60;
[[ 'thiefa', 36 ], [ 'thiefb', 548 ]].forEach(([ name, x0 ]) => {
    const px = Buffer.alloc(W * Z * H * Z * 3);
    const at = (x, y, c) => {
        const k = ((60 + Math.min(H - 1, y)) * t.w + x0 + Math.min(W - 1, x)) * 3;
        const m = y > 412 ? 255 : Math.max(0, Math.min(t.rgb[k], t.rgb[k + 2]) - t.rgb[k + 1]);
        return y > 412 ? GREY : Math.max(0, t.rgb[k + c] - (c === 1 ? 0 : m)) + m / 255 * GREY;
    };
    for (let y = 0; y < H * Z; y++)
        for (let x = 0; x < W * Z; x++)
            for (let c = 0; c < 3; c++) {
                const u = x / Z, v = y / Z, i = u | 0, j = v | 0, f = u - i, g = v - j;
                px[(y * W * Z + x) * 3 + c] = (at(i, j, c) * (1 - f) + at(i + 1, j, c) * f) * (1 - g) +
                                              (at(i, j + 1, c) * (1 - f) + at(i + 1, j + 1, c) * f) * g;
            }
    fs.writeFileSync(
        name + '_portret.png', SL.png({w : W * Z, h : H * Z, rgb : px, a : Buffer.alloc(W * Z * H * Z, 255)}));
});
