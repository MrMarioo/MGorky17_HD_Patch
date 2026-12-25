const fs = require('fs'), s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'), L = require('./spr_lib.js');
const d = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return decode3df;')(require)(fs.readFileSync(process.argv[2]));
fs.writeFileSync(process.argv[3], L.png({w : d.w, h : d.h, rgb : d.rgb, a : Buffer.alloc(d.w * d.h, 255)}));
console.log(d.w, d.h);
