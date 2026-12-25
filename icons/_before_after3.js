const fs = require('fs'), L = require('../tools/spr_lib.js');
const N = [ 'rewolwer', 'karabinico', 'riffle', 'dartgun', 'liquidthrower', 'shotgun' ], Z = 3, cw = 240 * Z,
      ch = 100 * Z;
for (const [d, o] of [[ 'nowe_spr_v1', '_przed.png' ], [ 'nowe_spr', '_po.png' ]]) {
    const b = {w : cw * 3, h : ch * 2};
    b.rgb = Buffer.alloc(b.w * b.h * 3, 40);
    b.a = Buffer.alloc(b.w * b.h, 255);
    N.forEach((n, k) => {
        const m = L.img(L.read(fs.readFileSync(d + '/icons__' + n + '.spr')).fr[0]);
        for (let y = 0; y < Math.min(ch - 4, m.h * Z); y++)
            for (let x = 0; x < Math.min(cw - 6, m.w * Z); x++) {
                const i = (y / Z | 0) * m.w + (x / Z | 0);
                if (m.a[i])
                    m.rgb.copy(b.rgb, (((k / 3 | 0) * ch + y + 2) * b.w + k % 3 * cw + x + 3) * 3, i * 3, i * 3 + 3);
            }
    });
    fs.writeFileSync(o, L.png(b));
}
