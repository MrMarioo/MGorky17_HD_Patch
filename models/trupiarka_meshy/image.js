const fs = require('fs'), SL = require('../../tools/spr_lib.js');
const lib = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
exports.readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
exports.writePng = (file, w, h, rgb) => fs.writeFileSync(file, SL.png({w, h, rgb, a : Buffer.alloc(w * h, 255)}));
exports.lum = (r, g, b) => .299 * r + .587 * g + .114 * b;
