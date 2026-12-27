// node check_fit.js ICON : old icon | original model in the fitted pose | new model in the same pose -> check/ICON.png
'use strict';
const fs = require('fs'), S = require('./scene.js'), D = require('./draw.js');
const icon = process.argv[2], K = 3, q = JSON.parse(fs.readFileSync(`${__dirname}/poses/${icon}.json`, 'utf8'));
const old = S.SL.img(S.SL.read(fs.readFileSync(`${S.ROOT}icons/orig/icons__${icon}.spr`)).fr[0]);
const om = S.load(icon, 'old', 512), nm = S.load(icon, 'new', 2048), ref = D.frameOf(om, q.frames);
const im = [ D.render(om, q, ref, K, 2, D.LIGHT), D.render(nm, q, ref, K, 3, D.LIGHT) ];
const w = D.W * K, h = D.H * K, out = {
    w : w * 3,
    h,
    rgb : Buffer.alloc(w * 3 * h * 3, 48),
    a : Buffer.alloc(w * 3 * h, 255)
};
for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
        const i = Math.floor(y / K) * D.W + Math.floor(x / K);
        for (let k = 0; k < 3; k++) {
            if (old.a[i])
                out.rgb[(y * w * 3 + x) * 3 + k] = old.rgb[i * 3 + k];
            im.forEach((m, n) => {
                const a = m.p[(y * w + x) * 4 + 3];
                out.rgb[(y * w * 3 + x + w * (n + 1)) * 3 + k] =
                    Math.min(255, 48 * (1 - a) + 255 * m.p[(y * w + x) * 4 + k]);
            });
        }
    }
fs.mkdirSync(__dirname + '/check', {recursive : true});
fs.writeFileSync(`${__dirname}/check/${icon}.png`, S.SL.png(out));
console.log(icon, 'new box', im[1].box.map(v => v.toFixed(0)).join());
